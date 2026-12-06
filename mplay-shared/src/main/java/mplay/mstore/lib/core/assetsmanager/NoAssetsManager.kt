package mplay.mstore.lib.core.assetsmanager

import android.content.SharedPreferences
import mplay.mstore.lib.core.CoreUpdater
import mplay.mstore.lib.library.CoreID
import mplay.mstore.lib.storage.DirectoriesManager

class NoAssetsManager : CoreID.AssetsManager {
    override suspend fun clearAssets(directoriesManager: DirectoriesManager) {}

    override suspend fun retrieveAssetsIfNeeded(
        coreUpdaterApi: CoreUpdater.CoreManagerApi,
        directoriesManager: DirectoriesManager,
        sharedPreferences: SharedPreferences,
    ) {
    }
}
