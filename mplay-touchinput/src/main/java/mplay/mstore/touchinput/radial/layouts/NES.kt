package mplay.mstore.touchinput.radial.layouts

import android.view.KeyEvent
import androidx.compose.runtime.Composable
import androidx.compose.runtime.State
import androidx.compose.ui.Modifier
import mplay.mstore.touchinput.radial.controls.MplayControlCross
import mplay.mstore.touchinput.radial.controls.MplayControlFaceButtons
import mplay.mstore.touchinput.radial.layouts.shared.ComposeTouchLayouts
import mplay.mstore.touchinput.radial.layouts.shared.SecondaryButtonMenu
import mplay.mstore.touchinput.radial.layouts.shared.SecondaryButtonMenuPlaceholder
import mplay.mstore.touchinput.radial.layouts.shared.SecondaryButtonSelect
import mplay.mstore.touchinput.radial.layouts.shared.SecondaryButtonStart
import mplay.mstore.touchinput.radial.settings.TouchControllerSettingsManager
import mplay.mstore.touchinput.radial.ui.MplayButtonForeground
import gg.padkit.PadKitScope
import gg.padkit.ids.Id
import kotlinx.collections.immutable.persistentListOf
import kotlinx.collections.immutable.persistentMapOf

@Composable
fun PadKitScope.NESLeft(
    modifier: Modifier = Modifier,
    settings: TouchControllerSettingsManager.Settings,
) {
    BaseLayoutLeft(
        settings = settings,
        modifier = modifier,
        primaryDial = { MplayControlCross(id = Id.DiscreteDirection(ComposeTouchLayouts.MOTION_SOURCE_DPAD)) },
        secondaryDials = {
            // Like a real NES pad: Select sits low, towards the middle of the screen.
            SecondaryButtonSelect(angle = -40f)
            SecondaryButtonMenuPlaceholder(settings)
        },
    )
}

/**
 * Mplay NES pad, laid out like a PS1 pad: O (right) = A, X (bottom) = B, and the Auto (turbo)
 * buttons where the triangle (top = Auto A) and square (left = Auto B) are. A / B can be
 * swapped in the settings ([NesPadOptions.swapAB]).
 */
@Composable
fun PadKitScope.NESRight(
    modifier: Modifier = Modifier,
    settings: TouchControllerSettingsManager.Settings,
) {
    val swap = NesPadOptions.swapAB
    BaseLayoutRight(
        settings = settings,
        modifier = modifier,
        primaryDial = {
            MplayControlFaceButtons(
                ids =
                    persistentListOf(
                        Id.Key(KeyEvent.KEYCODE_BUTTON_A),
                        Id.Key(KeyEvent.KEYCODE_BUTTON_B),
                        Id.Key(KeyEvent.KEYCODE_BUTTON_Y),
                        Id.Key(KeyEvent.KEYCODE_BUTTON_X),
                    ),
                idsForegrounds =
                    persistentMapOf<Id.Key, @Composable (State<Boolean>) -> Unit>(
                        Id.Key(KeyEvent.KEYCODE_BUTTON_A) to { MplayButtonForeground(pressed = it, label = if (swap) "B" else "A") },
                        Id.Key(KeyEvent.KEYCODE_BUTTON_B) to { MplayButtonForeground(pressed = it, label = if (swap) "A" else "B") },
                        Id.Key(KeyEvent.KEYCODE_BUTTON_Y) to { MplayButtonForeground(pressed = it, label = if (swap) "TA" else "TB") },
                        Id.Key(KeyEvent.KEYCODE_BUTTON_X) to { MplayButtonForeground(pressed = it, label = if (swap) "TB" else "TA") },
                    ),
            )
        },
        secondaryDials = {
            // Start sits low, towards the middle (next to Select), away from the A / B buttons.
            SecondaryButtonStart(angle = -140f)
            SecondaryButtonMenu(settings)
        },
    )
}
