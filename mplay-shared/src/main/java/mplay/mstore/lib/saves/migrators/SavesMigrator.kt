package mplay.mstore.lib.saves.migrators

import mplay.mstore.lib.library.CoreID
import mplay.mstore.lib.library.SystemCoreConfig
import mplay.mstore.lib.library.db.entity.Game
import mplay.mstore.lib.storage.DirectoriesManager

interface SavesMigrator {
    fun loadPreviousSaveForGame(
        game: Game,
        directoriesManager: DirectoriesManager,
    ): ByteArray?
}

fun SystemCoreConfig.getSavesMigrator(): SavesMigrator? {
    return when (this.coreID) {
        CoreID.MELONDS -> MelonDsSavesMigrator
        else -> null
    }
}
