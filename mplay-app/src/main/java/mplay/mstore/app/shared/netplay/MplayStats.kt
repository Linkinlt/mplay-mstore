package mplay.mstore.app.shared.netplay

import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import mplay.mstore.lib.preferences.SharedPreferencesHelper
import org.json.JSONObject
import java.io.DataInputStream
import java.io.DataOutputStream
import java.net.InetSocketAddress
import java.net.Socket
import java.util.UUID
import kotlin.concurrent.thread

/**
 * Mplay: tells the Mplay server, at most once a day, that this device uses the app, so the owner
 * can see how many devices have it installed. Sends only: a random install id, the device model,
 * Android version, app version, TV or phone and the online player name. No files, no contacts.
 */
object MplayStats {
    private const val ID_KEY = "mplay_install_id"
    private const val LAST_DAY_KEY = "mplay_stats_last_day"

    fun report(context: Context) {
        val app = context.applicationContext
        thread(name = "mplay-stats", isDaemon = true) {
            runCatching {
                val prefs = SharedPreferencesHelper.getSharedPreferences(app)
                val today = (System.currentTimeMillis() / 86_400_000L).toString()
                if (prefs.getString(LAST_DAY_KEY, "") == today) return@thread
                val id =
                    prefs.getString(ID_KEY, null) ?: UUID.randomUUID().toString().also {
                        prefs.edit().putString(ID_KEY, it).apply()
                    }
                val version =
                    runCatching { app.packageManager.getPackageInfo(app.packageName, 0).versionName }.getOrNull() ?: ""
                val isTv = app.packageManager.hasSystemFeature(PackageManager.FEATURE_LEANBACK)
                val json =
                    JSONObject()
                        .put("op", "stats")
                        .put("id", id)
                        .put("model", "${Build.MANUFACTURER} ${Build.MODEL}".trim())
                        .put("android", Build.VERSION.RELEASE ?: "")
                        .put("app", version)
                        .put("tv", isTv)
                        .put("name", prefs.getString(NetplayPending.PLAYER_NAME_KEY, "") ?: "")
                val address = NetplayPending.serverAddress(prefs)
                val host = address.substringBefore(':')
                val port = address.substringAfter(':', "").toIntOrNull() ?: 7777
                Socket().use { socket ->
                    socket.connect(InetSocketAddress(host, port), 8000)
                    socket.soTimeout = 8000
                    val bytes = json.toString().toByteArray()
                    DataOutputStream(socket.getOutputStream()).apply {
                        writeInt(bytes.size)
                        write(bytes)
                        flush()
                    }
                    DataInputStream(socket.getInputStream()).readInt() // server answered
                }
                prefs.edit().putString(LAST_DAY_KEY, today).apply()
            }
        }
    }
}
