package mplay.mstore.touchinput.radial.ui

import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.size
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.KeyboardArrowLeft
import androidx.compose.material.icons.filled.KeyboardArrowRight
import androidx.compose.material.icons.filled.KeyboardArrowUp
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.State
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.vector.ImageVector
import mplay.mstore.touchinput.radial.LocalMplayPadTheme
import gg.padkit.ui.DefaultCrossForeground

@Composable
fun MplayCrossForeground(
    allowDiagonals: Boolean,
    directionState: State<Offset>,
) {
    DefaultCrossForeground(
        modifier = Modifier.fillMaxSize(),
        directionState = directionState,
        allowDiagonals = allowDiagonals,
        leftDial = {
            MplayCrossButton(it, Icons.Default.KeyboardArrowLeft)
        },
        rightDial = {
            MplayCrossButton(it, Icons.Default.KeyboardArrowRight)
        },
        topDial = {
            MplayCrossButton(it, Icons.Default.KeyboardArrowUp)
        },
        bottomDial = {
            MplayCrossButton(it, Icons.Default.KeyboardArrowDown)
        },
        foregroundComposite = {
            MplayCompositeForeground(it)
        },
    )
}

@Composable
private fun MplayCrossButton(
    pressedState: State<Boolean>,
    imageVector: ImageVector,
) {
    MplayButtonForeground(
        pressed = pressedState,
        label = { },
        icon = {
            Icon(
                modifier = Modifier.size(maxWidth * 0.5f, maxHeight * 0.5f),
                imageVector = imageVector,
                contentDescription = "",
                tint = LocalMplayPadTheme.current.icons(pressedState.value),
            )
        },
    )
}
