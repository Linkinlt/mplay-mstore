package mplay.mstore.touchinput.radial.ui

import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import mplay.mstore.touchinput.radial.LocalMplayPadTheme

@Composable
fun MplayControlBackground(modifier: Modifier = Modifier) {
    val theme = LocalMplayPadTheme.current
    GlassSurface(
        modifier = modifier.fillMaxSize(),
        fillColor = theme.level1Fill,
        shadowColor = theme.level1Shadow,
        shadowWidth = theme.level1ShadowWidth,
    )
}
