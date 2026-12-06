package mplay.mstore.app.mobile.feature.game

import androidx.compose.runtime.Composable
import mplay.mstore.app.mobile.feature.gamemenu.GameMenuActivity
import mplay.mstore.app.shared.game.BaseGameActivity
import mplay.mstore.app.shared.game.BaseGameScreenViewModel

class GameActivity : BaseGameActivity() {
    @Composable
    override fun GameScreen(viewModel: BaseGameScreenViewModel) {
        MobileGameScreen(viewModel)
    }

    override fun getDialogClass() = GameMenuActivity::class.java
}
