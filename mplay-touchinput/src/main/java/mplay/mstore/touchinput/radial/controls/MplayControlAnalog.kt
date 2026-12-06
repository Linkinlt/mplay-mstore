package mplay.mstore.touchinput.radial.controls

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import mplay.mstore.touchinput.radial.LocalMplayPadTheme
import mplay.mstore.touchinput.radial.ui.MplayButtonForeground
import mplay.mstore.touchinput.radial.ui.MplayControlBackground
import gg.padkit.PadKitScope
import gg.padkit.controls.ControlAnalog
import gg.padkit.ids.Id

context(PadKitScope)
@Composable
fun MplayControlAnalog(
    modifier: Modifier = Modifier,
    analogPressId: Id.Key? = null,
    id: Id.ContinuousDirection,
) {
    val theme = LocalMplayPadTheme.current
    Box(
        modifier = modifier.padding(theme.padding),
        contentAlignment = Alignment.Center,
    ) {
        ControlAnalog(
            id = id,
            analogPressId = analogPressId,
            background = {
                Box(
                    modifier = Modifier.fillMaxSize(),
                    contentAlignment = Alignment.Center,
                ) { MplayControlBackground(Modifier.fillMaxSize(0.8f)) }
            },
            foreground = { MplayButtonForeground(pressed = it) },
        )
    }
}
