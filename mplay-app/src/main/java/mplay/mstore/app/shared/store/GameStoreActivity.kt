package mplay.mstore.app.shared.store

import mplay.mstore.app.shared.padContentForSystemBars
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.StateListDrawable
import android.app.AlertDialog
import android.net.Uri
import android.os.Bundle
import android.os.StatFs
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.inputmethod.EditorInfo
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import mplay.mstore.app.shared.library.LibraryIndexScheduler
import mplay.mstore.lib.storage.DirectoriesManager
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

/**
 * Mplay: online game store. Reads a list of free games (games.json) from the Mplay games
 * repository, shows them, and downloads the chosen game into the app's own games folder,
 * where the library scan finds it. Works with a TV remote / gamepad and with touch.
 */
class GameStoreActivity : AppCompatActivity() {
    data class StoreGame(
        val id: String,
        val name: String,
        val system: String,
        val file: String,
        val url: String,
        val sizeBytes: Long,
        val author: String,
        val license: String,
        val description: String,
    )

    private lateinit var status: TextView
    private lateinit var list: LinearLayout
    private val downloading = mutableSetOf<String>()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(buildContent())
        padContentForSystemBars()
        loadCatalog()
    }

    private fun dp(value: Float): Int =
        TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, value, resources.displayMetrics).toInt()

    private fun buildContent(): View {
        val root =
            LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                setBackgroundColor(Color.parseColor("#17132A"))
                setPadding(dp(24f), dp(16f), dp(24f), dp(16f))
            }
        root.addView(
            TextView(this).apply {
                text = "Kho game Mplay"
                setTextColor(Color.WHITE)
                textSize = 24f
                typeface = Typeface.DEFAULT_BOLD
            },
        )
        status =
            TextView(this).apply {
                setTextColor(Color.parseColor("#C9C2E6"))
                textSize = 15f
                setPadding(0, dp(4f), 0, dp(10f))
                text = "Đang tải danh sách game…"
            }
        root.addView(status)
        list = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        root.addView(
            ScrollView(this).apply { addView(list) },
            LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f),
        )
        return root
    }

    private fun rowBackground(): StateListDrawable {
        fun shape(
            color: String,
            strokeColor: String,
        ) = GradientDrawable().apply {
            cornerRadius = dp(12f).toFloat()
            setColor(Color.parseColor(color))
            setStroke(dp(2f), Color.parseColor(strokeColor))
        }
        return StateListDrawable().apply {
            addState(intArrayOf(android.R.attr.state_focused), shape("#7B4AE0", "#FFD23F"))
            addState(intArrayOf(android.R.attr.state_pressed), shape("#7B4AE0", "#FFD23F"))
            addState(intArrayOf(), shape("#2A2440", "#3A3358"))
        }
    }

    private fun freeBytes(): Long =
        runCatching {
            val root = gamesRoot().apply { mkdirs() }
            StatFs(root.path).availableBytes
        }.getOrDefault(Long.MAX_VALUE)

    private fun formatSize(bytes: Long): String =
        when {
            bytes >= 1024L * 1024 * 1024 -> String.format("%.1f GB", bytes / (1024.0 * 1024 * 1024))
            bytes >= 1024L * 1024 -> String.format("%.0f MB", bytes / (1024.0 * 1024))
            else -> "${bytes / 1024} KB"
        }

    private fun storageText(): String = "Bộ nhớ còn trống: ${formatSize(freeBytes())}"

    private fun gamesRoot(): File = DirectoriesManager(applicationContext).getInternalRomsDirectory()

    private fun localFile(game: StoreGame): File = File(File(gamesRoot(), game.system), game.file)

    private fun loadCatalog() {
        lifecycleScope.launch {
            val result = withContext(Dispatchers.IO) { runCatching { fetchCatalog(CATALOG_URL) } }
            result.onSuccess { games ->
                status.text =
                    if (games.isEmpty()) {
                        "Kho chưa có game nào."
                    } else {
                        "${games.size} game miễn phí. Chọn game rồi bấm OK để tải về.  ·  ${storageText()}"
                    }
                showGames(games)
            }.onFailure {
                status.text = "Không tải được danh sách game. Kiểm tra mạng rồi mở lại."
                showGames(emptyList())
            }
        }
    }

    private fun fetchCatalog(url: String): List<StoreGame> {
        val json = JSONObject(httpGetText(url))
        val array = json.getJSONArray("games")
        return (0 until array.length()).map { index ->
            val item = array.getJSONObject(index)
            StoreGame(
                id = item.optString("id"),
                name = item.optString("name"),
                system = item.optString("system", "nes"),
                file = item.optString("file"),
                url = item.optString("url"),
                sizeBytes = item.optLong("size", 0L),
                author = item.optString("author"),
                license = item.optString("license"),
                description = item.optString("description"),
            )
        }.filter { it.file.isNotBlank() && it.url.startsWith("https://") && !it.file.contains("/") && !it.file.contains("\\") }
    }

    private fun httpGetText(url: String): String {
        val connection = openConnection(url)
        return connection.inputStream.use { it.readBytes().toString(Charsets.UTF_8) }
    }

    private fun openConnection(url: String): HttpURLConnection {
        var current = URL(url)
        repeat(10) {
            val connection = current.openConnection() as HttpURLConnection
            connection.connectTimeout = 15000
            connection.readTimeout = 30000
            connection.instanceFollowRedirects = false
            val code = connection.responseCode
            if (code in 300..399) {
                val location = connection.getHeaderField("Location") ?: throw IllegalStateException("Bad redirect")
                connection.disconnect()
                val next = URL(current, location).toString()
                // aftv.news / short links may point at Dropbox or Google Drive share pages
                current = URL(normalizeLink(next) ?: next)
            } else if (code in 200..299) {
                return connection
            } else {
                connection.disconnect()
                throw IllegalStateException("HTTP $code")
            }
        }
        throw IllegalStateException("Too many redirects")
    }

    private fun showGames(games: List<StoreGame>) {
        list.removeAllViews()
        val linkRow =
            TextView(this).apply {
                text = "➕  Tải game từ link\nDán link tải trực tiếp (Dropbox, Google Drive, trang web…), Mplay tải về và tự thêm vào danh sách"
                setTextColor(Color.WHITE)
                textSize = 16f
                background = rowBackground()
                isFocusable = true
                isClickable = true
                setPadding(dp(16f), dp(12f), dp(16f), dp(12f))
                setOnClickListener { askForLink() }
            }
        list.addView(
            linkRow,
            LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { bottomMargin = dp(14f) },
        )
        games.forEach { game ->
            val row =
                TextView(this).apply {
                    setTextColor(Color.WHITE)
                    textSize = 16f
                    background = rowBackground()
                    isFocusable = true
                    isClickable = true
                    gravity = Gravity.CENTER_VERTICAL
                    setPadding(dp(16f), dp(12f), dp(16f), dp(12f))
                }
            fun render(state: String) {
                val size = if (game.sizeBytes > 0) " · ${formatSize(game.sizeBytes)}" else ""
                val by = listOf(game.author, game.license).filter { it.isNotBlank() }.joinToString(" · ")
                row.text = "${game.name}   [${game.system.uppercase()}]$size\n$by${if (game.description.isNotBlank()) "\n" + game.description else ""}\n→ $state"
            }
            render(if (localFile(game).exists()) "Đã có trong máy" else "Bấm để tải về")
            row.setOnClickListener {
                if (localFile(game).exists()) {
                    Toast.makeText(this, "Game đã có. Mở danh sách game để chơi.", Toast.LENGTH_SHORT).show()
                } else {
                    confirmSpaceThenDownload(game) { render(it) }
                }
            }
            list.addView(
                row,
                LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { bottomMargin = dp(8f) },
            )
        }
        list.getChildAt(0)?.requestFocus()
    }

    /** Checks free space first: refuses when it cannot fit, warns when little would be left. */
    private fun confirmSpaceThenDownload(
        game: StoreGame,
        onState: (String) -> Unit,
    ) {
        val free = freeBytes()
        val needed = game.sizeBytes
        if (needed > 0 && needed + SAFETY_MARGIN_BYTES > free) {
            AlertDialog.Builder(this)
                .setTitle("Không đủ bộ nhớ")
                .setMessage(
                    "Game cần ${formatSize(needed)} nhưng máy chỉ còn ${formatSize(free)}.\n\n" +
                        "Hãy xoá bớt game cũ (giữ nút OK trên game → Xoá game) rồi thử lại.",
                )
                .setPositiveButton("Đã hiểu", null)
                .show()
            return
        }
        if (needed > 0 && free - needed < LOW_SPACE_BYTES) {
            AlertDialog.Builder(this)
                .setTitle("Bộ nhớ sắp đầy")
                .setMessage("Tải xong máy chỉ còn khoảng ${formatSize(free - needed)}. Vẫn tải?")
                .setNegativeButton("Huỷ", null)
                .setPositiveButton("Tải") { _, _ -> download(game, onState) }
                .show()
            return
        }
        download(game, onState)
    }

    private fun download(
        game: StoreGame,
        onState: (String) -> Unit,
    ) {
        if (!downloading.add(game.id)) return
        onState("Đang tải…")
        lifecycleScope.launch {
            val result =
                withContext(Dispatchers.IO) {
                    runCatching {
                        val target = localFile(game)
                        target.parentFile?.mkdirs()
                        val temp = File(target.parentFile, target.name + ".part")
                        val connection = openConnection(game.url)
                        val length = connection.getHeaderField("Content-Length")?.toLongOrNull() ?: -1L
                        if (length > 0 && length + SAFETY_MARGIN_BYTES > freeBytes()) {
                            connection.disconnect()
                            throw IllegalStateException("not enough space")
                        }
                        try {
                            connection.inputStream.use { input -> temp.outputStream().use { input.copyTo(it) } }
                        } catch (e: Exception) {
                            temp.delete()
                            throw e
                        }
                        if (!temp.renameTo(target)) throw IllegalStateException("Cannot save file")
                    }
                }
            downloading.remove(game.id)
            result.onSuccess {
                onState("Đã tải xong, đang thêm vào danh sách game")
                LibraryIndexScheduler.scheduleLibrarySync(applicationContext)
                Toast.makeText(this@GameStoreActivity, "Đã tải ${game.name}", Toast.LENGTH_SHORT).show()
                status.text = storageText()
            }.onFailure {
                onState(if (it.message == "not enough space") "Không đủ bộ nhớ để tải" else "Tải lỗi, bấm để thử lại")
            }
        }
    }

    // --- download from a link the user pastes -----------------------------------------

    private fun askForLink() {
        val input =
            EditText(this).apply {
                hint = "https://…  hoặc mã AFTVnews (vd 12345)"
                setSingleLine()
                imeOptions = EditorInfo.IME_ACTION_DONE or EditorInfo.IME_FLAG_NO_EXTRACT_UI
                clipboardLink()?.let { setText(it) }
            }
        AlertDialog.Builder(this)
            .setTitle("Tải game từ link")
            .setMessage("Dán link tải trực tiếp, link Dropbox / Google Drive, hoặc gõ mã số rút gọn AFTVnews (aftv.news). File .zip sẽ được tự giải nén.")
            .setView(input)
            .setNegativeButton("Huỷ", null)
            .setPositiveButton("Tải") { _, _ ->
                val link = normalizeLink(input.text.toString().trim())
                if (link == null) {
                    Toast.makeText(this, "Link không hợp lệ", Toast.LENGTH_LONG).show()
                } else {
                    downloadFromLink(link)
                }
            }
            .show()
    }

    private fun clipboardLink(): String? =
        runCatching {
            val clipboard = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
            clipboard.primaryClip?.getItemAt(0)?.coerceToText(this)?.toString()?.trim()
                ?.takeIf { it.startsWith("http://") || it.startsWith("https://") || it.matches(Regex("\\d{4,8}")) }
        }.getOrNull()

    /** Turns common share links into direct download links. */
    private fun normalizeLink(raw: String): String? {
        if (raw.isEmpty()) return null
        // AFTVnews short code (the same numbers used in the Downloader app) -> aftv.news/<code>
        if (raw.matches(Regex("\\d{4,8}"))) return "https://aftv.news/$raw"
        var link = if (raw.startsWith("http://") || raw.startsWith("https://")) raw else "https://$raw"
        val uri = Uri.parse(link)
        val host = uri.host ?: return null
        if (host.endsWith("dropbox.com")) {
            // Dropbox share links end with dl=0 (shows a page); dl=1 downloads the file.
            link = uri.buildUpon().clearQuery().apply {
                uri.queryParameterNames.filter { it != "dl" }.forEach { name ->
                    appendQueryParameter(name, uri.getQueryParameter(name))
                }
                appendQueryParameter("dl", "1")
            }.build().toString()
        } else if (host == "drive.google.com") {
            // https://drive.google.com/file/d/<id>/view -> direct download
            val segments = uri.pathSegments
            val id = segments.getOrNull(segments.indexOf("d") + 1)?.takeIf { segments.contains("d") }
                ?: uri.getQueryParameter("id")
            if (id != null) link = "https://drive.google.com/uc?export=download&confirm=t&id=$id"
        }
        return link
    }

    /**
     * aftv.news short links show a small info page before sending the browser on,
     * so read that page and pull the destination link out of it.
     */
    private fun resolveShortLink(link: String): String {
        val host = Uri.parse(link).host ?: return link
        if (!host.endsWith("aftv.news")) return link
        for (page in listOf(link, link.trimEnd('+') + "+")) {
            val html =
                runCatching {
                    val c = URL(page).openConnection() as HttpURLConnection
                    c.connectTimeout = 15000
                    c.readTimeout = 30000
                    c.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 11) Mplay")
                    c.instanceFollowRedirects = true
                    val finalHost = c.url.host
                    if (c.responseCode in 200..299 && !(c.contentType ?: "").startsWith("text/html") &&
                        !finalHost.endsWith("aftv.news")
                    ) {
                        // Already redirected straight to the file.
                        val direct = c.url.toString()
                        c.disconnect()
                        return normalizeLink(direct) ?: direct
                    }
                    if (!finalHost.endsWith("aftv.news") && !finalHost.contains("aftvnews")) {
                        val direct = c.url.toString()
                        c.disconnect()
                        return normalizeLink(direct) ?: direct
                    }
                    c.inputStream.use { input ->
                        val buffer = ByteArray(256 * 1024)
                        var total = 0
                        while (total < buffer.size) {
                            val read = input.read(buffer, total, buffer.size - total)
                            if (read < 0) break
                            total += read
                        }
                        String(buffer, 0, total, Charsets.UTF_8)
                    }
                }.getOrNull() ?: continue
            extractDestination(html)?.let { return normalizeLink(it) ?: it }
        }
        throw IllegalStateException("short")
    }

    private fun extractDestination(html: String): String? {
        val decoded = html.replace("&amp;", "&").replace("\\/", "/")
        val patterns =
            listOf(
                Regex("http-equiv=[\"']?refresh[\"']?[^>]*content=[\"']\\s*\\d*\\s*;\\s*url=([^\"'>]+)", RegexOption.IGNORE_CASE),
                Regex("(?:location\\.href|location\\.replace|location\\.assign|window\\.location)\\s*[=(]\\s*[\"'](https?://[^\"']+)", RegexOption.IGNORE_CASE),
                Regex("href=[\"'](https?://[^\"']+)[\"']", RegexOption.IGNORE_CASE),
            )
        for (pattern in patterns) {
            pattern.findAll(decoded).map { it.groupValues[1].trim() }.firstOrNull { candidate ->
                val h = Uri.parse(candidate).host?.lowercase() ?: return@firstOrNull false
                IGNORED_HOSTS.none { h == it || h.endsWith(".$it") }
            }?.let { return it }
        }
        return null
    }

    private fun fileNameFrom(
        connection: HttpURLConnection,
        url: String,
    ): String {
        val disposition = connection.getHeaderField("Content-Disposition")
        val fromHeader =
            disposition?.let {
                Regex("filename\\*=UTF-8''([^;]+)", RegexOption.IGNORE_CASE).find(it)?.groupValues?.get(1)
                    ?.let { name -> java.net.URLDecoder.decode(name, "UTF-8") }
                    ?: Regex("filename=\"?([^\";]+)\"?", RegexOption.IGNORE_CASE).find(it)?.groupValues?.get(1)
            }
        val fromUrl = Uri.parse(connection.url.toString()).lastPathSegment ?: Uri.parse(url).lastPathSegment
        return (fromHeader ?: fromUrl ?: "game_${System.currentTimeMillis() / 1000}")
            .replace(Regex("[\\\\/:*?\"<>|]"), "_")
            .take(120)
    }

    private fun downloadFromLink(link: String) {
        status.text = "Đang kiểm tra link…"
        lifecycleScope.launch {
            val result =
                withContext(Dispatchers.IO) {
                    runCatching {
                        val realLink = resolveShortLink(link)
                        val connection = openConnection(realLink)
                        val name = fileNameFrom(connection, realLink)
                        val length = connection.getHeaderField("Content-Length")?.toLongOrNull() ?: -1L
                        val type = connection.contentType ?: ""
                        if (type.startsWith("text/html")) {
                            connection.disconnect()
                            throw IllegalStateException("html")
                        }
                        if (length > 0 && length + SAFETY_MARGIN_BYTES > freeBytes()) {
                            connection.disconnect()
                            throw IllegalStateException("not enough space")
                        }
                        val target = File(File(gamesRoot(), "links"), name)
                        target.parentFile?.mkdirs()
                        val temp = File(target.parentFile, target.name + ".part")
                        withContext(Dispatchers.Main) { status.text = "Đang tải $name…" }
                        try {
                            connection.inputStream.use { input -> temp.outputStream().use { input.copyTo(it) } }
                        } catch (e: Exception) {
                            temp.delete()
                            throw e
                        }
                        // Look at the first bytes: servers often send a wrong name/type.
                        val head = ByteArray(16)
                        val headSize = temp.inputStream().use { it.read(head) }.coerceAtLeast(0)
                        val headText = String(head, 0, headSize, Charsets.ISO_8859_1).trimStart().lowercase()
                        if (headText.startsWith("<!doctype") || headText.startsWith("<html") || headText.startsWith("<head")) {
                            temp.delete()
                            throw IllegalStateException("html")
                        }
                        val isZip = headSize >= 4 && head[0] == 'P'.code.toByte() && head[1] == 'K'.code.toByte() &&
                            head[2] == 3.toByte() && head[3] == 4.toByte()
                        val isNes = headSize >= 4 && head[0] == 'N'.code.toByte() && head[1] == 'E'.code.toByte() &&
                            head[2] == 'S'.code.toByte() && head[3] == 0x1A.toByte()
                        val base = name.substringBeforeLast('.', name)
                        val ext = name.substringAfterLast('.', "").lowercase()
                        val finalName =
                            when {
                                isZip && ext != "zip" -> "$base.zip"
                                isNes && ext != "nes" -> "$base.nes"
                                else -> name
                            }
                        val saved = File(target.parentFile, finalName)
                        if (saved.exists()) saved.delete()
                        if (!temp.renameTo(saved)) throw IllegalStateException("Cannot save file")
                        if (isZip) {
                            withContext(Dispatchers.Main) { status.text = "Đang giải nén $finalName…" }
                            runCatching { ZipGameExtractor.extractIfGame(saved) }.getOrElse { finalName }
                        } else {
                            finalName
                        }
                    }
                }
            result.onSuccess { name ->
                LibraryIndexScheduler.scheduleLibrarySync(applicationContext)
                Toast.makeText(this@GameStoreActivity, "Đã tải $name, game sẽ hiện trong danh sách", Toast.LENGTH_LONG).show()
                status.text = storageText()
            }.onFailure {
                status.text = storageText()
                val message =
                    when (it.message) {
                        "not enough space" -> "Không đủ bộ nhớ. Hãy xoá bớt game cũ (giữ OK trên game → Xoá game)."
                        "html" -> "Link này mở ra trang web chứ không phải file. Hãy dùng link tải trực tiếp."
                        "short" -> "Không đọc được mã rút gọn này. Kiểm tra lại mã số AFTVnews."
                        else -> "Không tải được từ link này.\n\nChi tiết lỗi: ${it.javaClass.simpleName}: ${it.message}"
                    }
                AlertDialog.Builder(this@GameStoreActivity)
                    .setTitle("Tải không thành công")
                    .setMessage(message)
                    .setPositiveButton("Đã hiểu", null)
                    .show()
            }
        }
    }

    companion object {
        private val IGNORED_HOSTS =
            setOf(
                "aftv.news", "aftvnews.com", "google.com", "googleapis.com", "gstatic.com",
                "googletagmanager.com", "googlesyndication.com", "doubleclick.net", "facebook.com",
                "twitter.com", "x.com", "amazon.com", "amzn.to", "w3.org", "schema.org", "gravatar.com",
                "wp.com", "wordpress.org", "cloudflare.com", "jquery.com", "fonts.googleapis.com",
            )
        private const val SAFETY_MARGIN_BYTES = 100L * 1024 * 1024
        private const val LOW_SPACE_BYTES = 1024L * 1024 * 1024

        /** Public list of free games. Each entry: id, name, system, file, url, size, author, license. */
        const val CATALOG_URL = "https://raw.githubusercontent.com/Linkinlt/mplay-games/main/games.json"

        fun launch(context: Context) {
            val intent = Intent(context, GameStoreActivity::class.java)
            if (context !is android.app.Activity) intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(intent)
        }
    }
}
