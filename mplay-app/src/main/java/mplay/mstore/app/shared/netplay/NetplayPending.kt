package mplay.mstore.app.shared.netplay

import android.content.Context
import mplay.mstore.lib.preferences.SharedPreferencesHelper
import org.json.JSONObject

/**
 * Mplay: the lobby runs in the main process but the game runs in its own process, so the
 * "create / join this room" request is passed through (multi-process) preferences and
 * picked up when the game screen opens.
 */
object NetplayPending {
    private const val KEY = "mplay_netplay_pending"
    private const val MAX_AGE_MS = 2 * 60 * 1000L

    const val SERVER_KEY = "mplay_netplay_server"

    /** Mplay's own online server (VPS). Used when the player has not typed another address. */
    const val DEFAULT_SERVER = "103.77.172.160"

    const val PLAYER_NAME_KEY = "mplay_player_name"

    /** Setting: every game started (systems that play online) opens a room others can ask to join. */
    const val AUTO_ROOM_KEY = "mplay_auto_room"

    fun autoRoomEnabled(context: Context): Boolean =
        SharedPreferencesHelper.getSharedPreferences(context).getBoolean(AUTO_ROOM_KEY, true)

    /**
     * Called for every game started from the library: the player plays alone as usual, and the
     * game is also an open room. Someone asking to join is asked about first (knock), and on yes
     * both start the game from the beginning. Does nothing when the lobby already asked for a room.
     */
    fun autoHost(
        context: Context,
        gameFile: String,
        gameName: String,
        system: String,
    ) {
        if (!autoRoomEnabled(context) || system !in NetplayActivity.SUPPORTED_SYSTEMS) return
        val prefs = SharedPreferencesHelper.getSharedPreferences(context)
        val existing = prefs.getString(KEY, null)?.let { runCatching { JSONObject(it) }.getOrNull() }
        if (existing != null && !existing.optBoolean("auto") &&
            System.currentTimeMillis() - existing.optLong("time") <= MAX_AGE_MS
        ) {
            return
        }
        save(
            context,
            JSONObject().put("op", "host").put("server", serverAddress(prefs)).put("game", gameFile)
                .put("gameName", gameName).put("system", system).put("password", "").put("auto", true),
        )
    }

    fun playerName(prefs: android.content.SharedPreferences): String =
        prefs.getString(PLAYER_NAME_KEY, null)?.trim()?.takeIf { it.isNotEmpty() }
            ?: (android.os.Build.MODEL ?: "Người chơi")

    private const val MIGRATED_KEY = "mplay_netplay_server_migrated_v1"

    fun serverAddress(prefs: android.content.SharedPreferences): String {
        // Test builds saved the home PC (192.168.x.x). Once, move those players to the VPS.
        if (!prefs.getBoolean(MIGRATED_KEY, false)) {
            val saved = prefs.getString(SERVER_KEY, null)?.trim().orEmpty()
            val editor = prefs.edit().putBoolean(MIGRATED_KEY, true)
            if (isLocalAddress(saved)) editor.putString(SERVER_KEY, "")
            editor.apply()
            if (isLocalAddress(saved)) return DEFAULT_SERVER
        }
        return prefs.getString(SERVER_KEY, null)?.trim()?.takeIf { it.isNotEmpty() } ?: DEFAULT_SERVER
    }

    private fun isLocalAddress(address: String): Boolean {
        val host = address.substringBefore(':')
        if (host.startsWith("192.168.") || host.startsWith("10.")) return true
        val parts = host.split('.')
        return parts.size == 4 && parts[0] == "172" && (parts[1].toIntOrNull() ?: 0) in 16..31
    }

    fun saveHost(
        context: Context,
        server: String,
        gameFile: String,
        gameName: String,
        system: String,
        password: String,
    ) = save(
        context,
        JSONObject().put("op", "host").put("server", server).put("game", gameFile)
            .put("gameName", gameName).put("system", system).put("password", password),
    )

    fun saveJoin(
        context: Context,
        server: String,
        room: String,
        gameFile: String,
        password: String,
    ) = save(
        context,
        JSONObject().put("op", "join").put("server", server).put("room", room)
            .put("game", gameFile).put("password", password),
    )

    private fun save(
        context: Context,
        json: JSONObject,
    ) {
        json.put("time", System.currentTimeMillis())
        SharedPreferencesHelper.getSharedPreferences(context).edit().putString(KEY, json.toString()).commit()
    }

    /** True when the lobby just asked to host / join with [gameFile] (the game then starts fresh). */
    fun isPending(
        context: Context,
        gameFile: String,
    ): Boolean {
        val raw = SharedPreferencesHelper.getSharedPreferences(context).getString(KEY, null) ?: return false
        val json = runCatching { JSONObject(raw) }.getOrNull() ?: return false
        if (json.optBoolean("auto")) return false // auto room: continue / restart as the player chose
        return json.optString("game") == gameFile && System.currentTimeMillis() - json.optLong("time") <= MAX_AGE_MS
    }

    /** Called when a game opens: starts hosting / joining if the lobby asked for it for this game. */
    fun consume(
        context: Context,
        gameFile: String,
    ) {
        val prefs = SharedPreferencesHelper.getSharedPreferences(context)
        val raw = prefs.getString(KEY, null) ?: return
        prefs.edit().remove(KEY).commit()
        val json = runCatching { JSONObject(raw) }.getOrNull() ?: return
        if (System.currentTimeMillis() - json.optLong("time") > MAX_AGE_MS) return
        if (json.optString("game") != gameFile) return
        val server = json.optString("server")
        val name = playerName(prefs)
        NetplaySession.keepWifiAwake(context)
        when (json.optString("op")) {
            "host" ->
                NetplaySession.host(
                    server,
                    gameFile,
                    json.optString("gameName"),
                    json.optString("system"),
                    json.optString("password"),
                    name,
                    quiet = json.optBoolean("auto"),
                )
            "join" -> NetplaySession.join(server, json.optString("room"), gameFile, json.optString("password"), name)
        }
    }
}
