package mplay.mstore.touchinput.radial.layouts

import android.view.KeyEvent
import androidx.compose.runtime.Composable
import androidx.compose.runtime.State
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import mplay.mstore.touchinput.radial.controls.MplayControlButton
import mplay.mstore.touchinput.radial.controls.MplayControlCross
import mplay.mstore.touchinput.radial.controls.MplayControlFaceButtons
import mplay.mstore.touchinput.radial.layouts.shared.ComposeTouchLayouts
import mplay.mstore.touchinput.radial.layouts.shared.SecondaryButtonCoin
import mplay.mstore.touchinput.radial.layouts.shared.SecondaryButtonMenu
import mplay.mstore.touchinput.radial.layouts.shared.SecondaryButtonMenuPlaceholder
import mplay.mstore.touchinput.radial.layouts.shared.SecondaryButtonStart
import mplay.mstore.touchinput.radial.settings.TouchControllerSettingsManager
import mplay.mstore.touchinput.radial.ui.MplayCentralButton
import mplay.mstore.touchinput.radial.utils.buildCentral6ButtonsAnchors
import gg.padkit.PadKitScope
import gg.padkit.anchors.Anchor
import gg.padkit.ids.Id
import kotlinx.collections.immutable.PersistentList
import kotlinx.collections.immutable.persistentMapOf

@Composable
fun PadKitScope.Arcade6Left(
    modifier: Modifier = Modifier,
    settings: TouchControllerSettingsManager.Settings,
) {
    BaseLayoutLeft(
        settings = settings,
        modifier = modifier,
        primaryDial = {
            MplayControlCross(id = Id.DiscreteDirection(ComposeTouchLayouts.MOTION_SOURCE_DPAD_AND_LEFT_STICK))
        },
        secondaryDials = {
            SecondaryButtonCoin()
            SecondaryButtonStart(position = 1)
            SecondaryButtonMenuPlaceholder(settings)
        },
    )
}

@Composable
fun PadKitScope.Arcade6Right(
    modifier: Modifier = Modifier,
    settings: TouchControllerSettingsManager.Settings,
) {
    val centralAnchors = rememberCentralAnchorsForSixButtons(settings.rotation)

    BaseLayoutRight(
        settings = settings,
        modifier = modifier,
        primaryDial = {
            MplayControlFaceButtons(
                primaryAnchors = centralAnchors,
                background = { },
                applyPadding = false,
                trackPointers = false,
                idsForegrounds =
                    persistentMapOf<Id.Key, @Composable (State<Boolean>) -> Unit>(
                        Id.Key(KeyEvent.KEYCODE_BUTTON_X) to { MplayCentralButton(pressedState = it) },
                        Id.Key(KeyEvent.KEYCODE_BUTTON_A) to { MplayCentralButton(pressedState = it) },
                        Id.Key(KeyEvent.KEYCODE_BUTTON_B) to { MplayCentralButton(pressedState = it) },
                        Id.Key(KeyEvent.KEYCODE_BUTTON_Y) to { MplayCentralButton(pressedState = it) },
                    ),
            )
        },
        secondaryDials = {
            MplayControlButton(
                modifier = Modifier.radialPosition(90f),
                id = Id.Key(KeyEvent.KEYCODE_BUTTON_L1),
            )
            MplayControlButton(
                modifier = Modifier.radialPosition(60f),
                id = Id.Key(KeyEvent.KEYCODE_BUTTON_R1),
            )
            SecondaryButtonMenu(settings)
        },
    )
}

@Composable
private fun rememberCentralAnchorsForSixButtons(rotation: Float): PersistentList<Anchor<Id.Key>> {
    return remember(rotation) {
        buildCentral6ButtonsAnchors(
            rotation,
            KeyEvent.KEYCODE_BUTTON_X,
            KeyEvent.KEYCODE_BUTTON_Y,
            KeyEvent.KEYCODE_BUTTON_A,
            KeyEvent.KEYCODE_BUTTON_B,
        )
    }
}
