package mplay.mstore.touchinput.radial.controls

import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import mplay.mstore.touchinput.radial.LocalMplayPadTheme
import mplay.mstore.touchinput.radial.ui.MplayButtonForeground
import mplay.mstore.touchinput.radial.ui.MplayControlBackground
import gg.padkit.PadKitScope
import gg.padkit.controls.ControlButton
import gg.padkit.ids.Id
import gg.padkit.layouts.radial.secondarydials.LayoutRadialSecondaryDialsScope

context(PadKitScope, LayoutRadialSecondaryDialsScope)
@Composable
fun MplayControlButton(
    modifier: Modifier = Modifier,
    id: Id.Key,
    label: String? = null,
    icon: Int? = null,
) {
    val theme = LocalMplayPadTheme.current
    ControlButton(
        modifier = modifier.padding(theme.padding),
        id = id,
        foreground = { MplayButtonForeground(pressed = it, icon = icon, label = label) },
        background = { MplayControlBackground() },
    )
}
