package mplay.mstore.app.shared.covers

import android.content.Context
import android.net.Uri
import mplay.mstore.app.shared.library.MultiplayerGames
import mplay.mstore.app.shared.netplay.NetplayPending
import mplay.mstore.lib.library.db.entity.Game
import mplay.mstore.lib.preferences.SharedPreferencesHelper
import org.json.JSONArray
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread

/**
 * Mplay's own game pictures, like Mstore: put "<name>.jpg" (or .png / .webp) in the "anh"
 * folder on the Mplay server and every device shows it instead of the picture from libretro.
 *
 * The picture is matched (capital letters don't matter) with:
 *  1. the game file name without extension: Batlcity.nes -> Batlcity.jpg
 *  2. the game name without "(USA)" and similar: "Contra (Konami) (USA)" -> Contra.jpg
 *  3. the full game name: "Contra (USA)" -> Contra (USA).jpg
 *
 * The folder listing is fetched once per app start and kept in a file, so pictures show
 * right away next time, even before the server answers.
 */
object CustomCovers {
    private const val CACHE_FILE = "mplay_custom_covers.json"
    private val IMAGE_EXT = Regex("\\.(jpe?g|png|webp)$", RegexOption.IGNORE_CASE)

    /** lowercase key -> picture URL (with ?v=<date> so a replaced picture is fetched again). */
    @Volatile private var urls: Map<String, String>? = null

    @Volatile private var refreshStarted = false

    /** Called (on the main thread) when a fresh listing brought new or changed pictures. */
    @Volatile var onChanged: (() -> Unit)? = null

    fun urlFor(
        context: Context,
        fileName: String,
        title: String,
    ): String? {
        val map = load(context)
        if (map.isEmpty()) return null
        return map[fileName.substringBeforeLast('.').lowercase()]
            ?: map[MultiplayerGames.baseName(title)]
            ?: map[title.lowercase()]
    }

    fun urlFor(
        context: Context,
        game: Game,
    ): String? = urlFor(context, game.fileName, game.title)

    /** Our own picture if there is one, otherwise the libretro picture (or null). */
    fun coverUrl(
        context: Context,
        game: Game,
    ): String? = urlFor(context, game) ?: game.coverFrontUrl

    private fun load(context: Context): Map<String, String> {
        urls?.let {
            refresh(context)
            return it
        }
        val cached =
            runCatching {
                val file = File(context.applicationContext.filesDir, CACHE_FILE)
                if (file.exists()) parse(file.readText(), serverBase(context)) else emptyMap()
            }.getOrDefault(emptyMap())
        urls = cached
        refresh(context)
        return cached
    }

    private fun refresh(context: Context) {
        if (refreshStarted) return
        refreshStarted = true
        val appContext = context.applicationContext
        thread(name = "mplay-custom-covers") {
            runCatching {
                val base = serverBase(appContext)
                val c = URL(base).openConnection() as HttpURLConnection
                c.connectTimeout = 5000
                c.readTimeout = 8000
                c.useCaches = false
                if (c.responseCode != 200) return@thread
                val json = c.inputStream.use { it.readBytes().toString(Charsets.UTF_8) }
                val fresh = parse(json, base)
                File(appContext.filesDir, CACHE_FILE).writeText(json)
                if (fresh != urls) {
                    urls = fresh
                    android.os.Handler(android.os.Looper.getMainLooper()).post { onChanged?.invoke() }
                }
            }
        }
    }

    private fun serverBase(context: Context): String {
        val server = NetplayPending.serverAddress(SharedPreferencesHelper.getSharedPreferences(context))
        val host = server.substringBeforeLast(':').ifBlank { NetplayPending.DEFAULT_SERVER }
        return "http://$host/anh/"
    }

    /** nginx JSON listing: [{"name":"Contra.jpg","type":"file","mtime":"..."}, ...] */
    private fun parse(
        json: String,
        base: String,
    ): Map<String, String> {
        val array = JSONArray(json)
        val result = HashMap<String, String>()
        for (i in 0 until array.length()) {
            val o = array.getJSONObject(i)
            if (o.optString("type") != "file") continue
            val name = o.optString("name")
            if (!IMAGE_EXT.containsMatchIn(name)) continue
            val version = o.optString("mtime").filter { it.isLetterOrDigit() }.takeLast(12)
            val key = name.replace(IMAGE_EXT, "").trim().lowercase()
            result[key] = base + Uri.encode(name) + if (version.isNotEmpty()) "?v=$version" else ""
        }
        return result
    }
}
