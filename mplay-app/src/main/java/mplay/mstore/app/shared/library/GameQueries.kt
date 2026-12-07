package mplay.mstore.app.shared.library

import android.database.Cursor
import androidx.sqlite.db.SimpleSQLiteQuery
import mplay.mstore.lib.library.db.MplayLibDatabase
import mplay.mstore.lib.library.db.entity.Game

/** Plain (non-paged) game queries for the Mplay screens. */
object GameQueries {
    fun query(
        db: MplayLibDatabase,
        sql: String,
        args: Array<Any?> = emptyArray(),
    ): List<Game> =
        db.openHelper.readableDatabase.query(SimpleSQLiteQuery(sql, args)).use { c ->
            val result = mutableListOf<Game>()
            while (c.moveToNext()) result.add(c.toGame())
            result
        }

    private fun Cursor.toGame(): Game {
        fun col(name: String) = getColumnIndexOrThrow(name)

        fun strOrNull(name: String) = col(name).let { if (isNull(it)) null else getString(it) }
        return Game(
            id = getInt(col("id")),
            fileName = getString(col("fileName")),
            fileUri = getString(col("fileUri")),
            title = getString(col("title")),
            systemId = getString(col("systemId")),
            developer = strOrNull("developer"),
            coverFrontUrl = strOrNull("coverFrontUrl"),
            lastIndexedAt = getLong(col("lastIndexedAt")),
            lastPlayedAt = col("lastPlayedAt").let { if (isNull(it)) null else getLong(it) },
            isFavorite = getInt(col("isFavorite")) != 0,
        )
    }
}
