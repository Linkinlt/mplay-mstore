package mplay.mstore.app.mobile.shared.compose.ui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import mplay.mstore.lib.preferences.SharedPreferencesHelper

/** Mplay setting "Kích thước ô game": small / medium / large cards on the phone screens. */
const val MPLAY_CARD_SIZE_KEY = "mplay_card_size"

@Composable
fun mplayCardSize(): Dp {
    val context = LocalContext.current
    return remember {
        when (SharedPreferencesHelper.getSharedPreferences(context).getString(MPLAY_CARD_SIZE_KEY, "small")) {
            "large" -> 144.dp
            "medium" -> 120.dp
            else -> 100.dp
        }
    }
}
