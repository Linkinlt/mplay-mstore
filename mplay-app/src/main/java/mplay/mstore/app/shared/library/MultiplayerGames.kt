package mplay.mstore.app.shared.library

import android.content.Context

/**
 * Which games can be played by 2 or more people on one machine. The list (assets/
 * multiplayer_games.txt) comes from the "maxusers" data of libretro-database plus a few
 * hand-picked PlayStation games; names are compared without the "(USA)", "[!]"… parts.
 */
object MultiplayerGames {
    @Volatile private var names: Set<String>? = null

    private val TAGS = Regex("\\s*[\\(\\[][^\\)\\]]*[\\)\\]]")

    fun baseName(title: String): String = title.replace(TAGS, "").trim().lowercase()

    fun isMultiplayer(
        context: Context,
        title: String,
    ): Boolean = baseName(title) in load(context)

    private fun load(context: Context): Set<String> {
        names?.let { return it }
        val loaded =
            runCatching {
                context.applicationContext.assets.open("multiplayer_games.txt").bufferedReader().useLines { lines ->
                    lines.map { it.trim() }.filter { it.isNotEmpty() }.toHashSet()
                }
            }.getOrDefault(hashSetOf())
        names = loaded
        return loaded
    }
}
