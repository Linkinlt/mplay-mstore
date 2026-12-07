package mplay.mstore.app.shared.game

import android.app.Activity
import mplay.mstore.R
import mplay.mstore.app.shared.main.GameLaunchTaskHandler
import mplay.mstore.common.displayToast
import mplay.mstore.lib.core.CoresSelection
import mplay.mstore.lib.library.GameSystem
import mplay.mstore.lib.library.db.entity.Game
import kotlinx.coroutines.DelicateCoroutinesApi
import kotlinx.coroutines.GlobalScope
import kotlinx.coroutines.launch

class GameLauncher(
    private val coresSelection: CoresSelection,
    private val gameLaunchTaskHandler: GameLaunchTaskHandler,
) {
    @OptIn(DelicateCoroutinesApi::class)
    fun launchGameAsync(
        activity: Activity,
        game: Game,
        loadSave: Boolean,
        leanback: Boolean,
    ): Boolean {
        if (GameProcessLock.isHeldByAnotherProcess(activity.applicationContext)) {
            activity.displayToast(R.string.game_process_another_game_running)
            return false
        }

        // Mplay: every game is also an open room (others ask, the player decides).
        mplay.mstore.app.shared.netplay.NetplayPending.autoHost(
            activity.applicationContext,
            game.fileName,
            game.title,
            game.systemId,
        )

        GlobalScope.launch {
            val system = GameSystem.findById(game.systemId)
            val coreConfig = coresSelection.getCoreConfigForSystem(system)
            gameLaunchTaskHandler.handleGameStart(activity.applicationContext)
            BaseGameActivity.launchGame(activity, coreConfig, game, loadSave, leanback)
        }

        return true
    }
}
