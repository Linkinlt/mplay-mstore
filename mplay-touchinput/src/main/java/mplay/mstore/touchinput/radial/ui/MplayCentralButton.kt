package mplay.mstore.touchinput.radial.ui

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.State
import androidx.compose.ui.Modifier
import mplay.mstore.touchinput.radial.LocalMplayPadTheme

@Composable
fun MplayCentralButton(
    pressedState: State<Boolean>,
    label: String? = null,
) {
    val theme = LocalMplayPadTheme.current
    Box(modifier = Modifier.padding(theme.padding)) {
        MplayControlBackground()
        MplayButtonForeground(
            pressed = pressedState,
            label = label,
        )
    }
}
