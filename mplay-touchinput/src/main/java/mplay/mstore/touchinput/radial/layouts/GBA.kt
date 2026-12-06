package mplay.mstore.touchinput.radial.layouts

import android.view.KeyEvent
import androidx.compose.runtime.Composable
import androidx.compose.runtime.State
import androidx.compose.ui.Modifier
import mplay.mstore.touchinput.radial.controls.MplayControlCross
import mplay.mstore.touchinput.radial.controls.MplayControlFaceButtons
import mplay.mstore.touchinput.radial.layouts.shared.ComposeTouchLayouts
import mplay.mstore.touchinput.radial.layouts.shared.SecondaryButtonL
import mplay.mstore.touchinput.radial.layouts.shared.SecondaryButtonMenu
import mplay.mstore.touchinput.radial.layouts.shared.SecondaryButtonMenuPlaceholder
import mplay.mstore.touchinput.radial.layouts.shared.SecondaryButtonR
import mplay.mstore.touchinput.radial.layouts.shared.SecondaryButtonSelect
import mplay.mstore.touchinput.radial.layouts.shared.SecondaryButtonStart
import mplay.mstore.touchinput.radial.settings.TouchControllerSettingsManager
import mplay.mstore.touchinput.radial.ui.MplayButtonForeground
import gg.padkit.PadKitScope
import gg.padkit.ids.Id
import kotlinx.collections.immutable.persistentListOf
import kotlinx.collections.immutable.persistentMapOf

@Composable
fun PadKitScope.GBALeft(
    modifier: Modifier = Modifier,
    settings: TouchControllerSettingsManager.Settings,
) {
    BaseLayoutLeft(
        settings = settings,
        modifier = modifier,
        primaryDial = { MplayControlCross(id = Id.DiscreteDirection(ComposeTouchLayouts.MOTION_SOURCE_DPAD)) },
        secondaryDials = {
            SecondaryButtonL()
            SecondaryButtonSelect(position = 2)
            SecondaryButtonMenuPlaceholder(settings)
        },
    )
}

@Composable
fun PadKitScope.GBARight(
    modifier: Modifier = Modifier,
    settings: TouchControllerSettingsManager.Settings,
) {
    BaseLayoutRight(
        settings = settings,
        modifier = modifier,
        primaryDial = {
            MplayControlFaceButtons(
                rotationInDegrees = -30f,
                ids =
                    persistentListOf(
                        Id.Key(KeyEvent.KEYCODE_BUTTON_A),
                        Id.Key(KeyEvent.KEYCODE_BUTTON_B),
                    ),
                idsForegrounds =
                    persistentMapOf<Id.Key, @Composable (State<Boolean>) -> Unit>(
                        Id.Key(KeyEvent.KEYCODE_BUTTON_A) to { MplayButtonForeground(pressed = it, label = "A") },
                        Id.Key(KeyEvent.KEYCODE_BUTTON_B) to { MplayButtonForeground(pressed = it, label = "B") },
                    ),
            )
        },
        secondaryDials = {
            SecondaryButtonR()
            SecondaryButtonStart(position = 2)
            SecondaryButtonMenu(settings)
        },
    )
}
