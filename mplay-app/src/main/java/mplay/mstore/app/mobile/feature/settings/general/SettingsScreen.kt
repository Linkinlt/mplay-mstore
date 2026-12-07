package mplay.mstore.app.mobile.feature.settings.general

import android.net.Uri
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.documentfile.provider.DocumentFile
import androidx.navigation.NavController
import mplay.mstore.R
import mplay.mstore.app.mobile.feature.main.MainRoute
import mplay.mstore.app.mobile.feature.main.navigateToRoute
import mplay.mstore.app.shared.library.LibraryIndexScheduler
import mplay.mstore.app.utils.android.settings.MplayCardSettingsGroup
import mplay.mstore.app.utils.android.settings.MplaySettingsList
import mplay.mstore.app.utils.android.settings.MplaySettingsMenuLink
import mplay.mstore.app.utils.android.settings.MplaySettingsPage
import mplay.mstore.app.utils.android.settings.MplaySettingsSlider
import mplay.mstore.app.utils.android.settings.MplaySettingsSwitch
import mplay.mstore.app.utils.android.settings.booleanPreferenceState
import mplay.mstore.app.utils.android.settings.indexPreferenceState
import mplay.mstore.app.utils.android.settings.intPreferenceState
import mplay.mstore.app.utils.android.stringListResource

@Composable
fun SettingsScreen(
    modifier: Modifier = Modifier,
    viewModel: SettingsViewModel,
    navController: NavController,
) {
    val state =
        viewModel.uiState
            .collectAsState(SettingsViewModel.State())
            .value

    val scanInProgress =
        viewModel.directoryScanInProgress
            .collectAsState(false)
            .value

    val indexingInProgress =
        viewModel.indexingInProgress
            .collectAsState(false)
            .value

    MplaySettingsPage(modifier = modifier) {
        RomsSettings(
            state = state,
            onChangeFolder = { viewModel.changeLocalStorageFolder() },
            indexingInProgress = indexingInProgress,
            scanInProgress = scanInProgress,
        )
        GeneralSettings()
        InputSettings(navController = navController)
        MiscSettings(
            indexingInProgress = indexingInProgress,
            isSaveSyncSupported = state.isSaveSyncSupported,
            navController = navController,
        )
    }
}

@Composable
private fun MiscSettings(
    indexingInProgress: Boolean,
    isSaveSyncSupported: Boolean,
    navController: NavController,
) {
    MplayCardSettingsGroup(
        title = { Text(text = stringResource(id = R.string.settings_category_misc)) },
    ) {
        if (isSaveSyncSupported) {
            MplaySettingsMenuLink(
                title = { Text(text = stringResource(id = R.string.settings_title_save_sync)) },
                subtitle = {
                    Text(text = stringResource(id = R.string.settings_description_save_sync))
                },
                onClick = { navController.navigateToRoute(MainRoute.SETTINGS_SAVE_SYNC) },
            )
        }
        MplaySettingsMenuLink(
            title = { Text(text = stringResource(id = R.string.settings_title_open_cores_selection)) },
            subtitle = {
                Text(text = stringResource(id = R.string.settings_description_open_cores_selection))
            },
            onClick = { navController.navigateToRoute(MainRoute.SETTINGS_CORES_SELECTION) },
        )
        MplaySettingsMenuLink(
            title = { Text(text = stringResource(id = R.string.settings_title_display_bios_info)) },
            subtitle = {
                Text(text = stringResource(id = R.string.settings_description_display_bios_info))
            },
            enabled = !indexingInProgress,
            onClick = { navController.navigateToRoute(MainRoute.SETTINGS_BIOS) },
        )
        MplaySettingsMenuLink(
            title = { Text(text = stringResource(id = R.string.settings_title_advanced_settings)) },
            subtitle = {
                Text(text = stringResource(id = R.string.settings_description_advanced_settings))
            },
            onClick = { navController.navigateToRoute(MainRoute.SETTINGS_ADVANCED) },
        )
    }
}

@Composable
private fun InputSettings(navController: NavController) {
    MplayCardSettingsGroup(
        title = { Text(text = stringResource(id = R.string.settings_category_input)) },
    ) {
        MplaySettingsList(
            state =
                indexPreferenceState(
                    R.string.pref_key_haptic_feedback_mode,
                    "press",
                    stringListResource(R.array.pref_key_haptic_feedback_mode_values),
                ),
            title = {
                Text(text = stringResource(id = R.string.settings_title_enable_touch_feedback))
            },
            items = stringListResource(R.array.pref_key_haptic_feedback_mode_display_names),
        )
        MplaySettingsList(
            state =
                indexPreferenceState(
                    "mplay_card_size",
                    "small",
                    listOf("small", "medium", "large"),
                ),
            title = { Text(text = "Kích thước ô game / hệ máy") },
            items = listOf("Nhỏ", "Vừa", "To"),
        )
        MplaySettingsList(
            state =
                indexPreferenceState(
                    "mplay_touch_mode",
                    "show",
                    listOf("show", "auto", "hide"),
                ),
            title = { Text(text = "Bàn phím ảo trên màn hình") },
            items = listOf("Luôn hiện", "Tự ẩn khi có tay cầm", "Luôn ẩn"),
        )
        MplaySettingsList(
            state =
                indexPreferenceState(
                    "mplay_touch_landscape_pos",
                    "low",
                    listOf("low", "middle"),
                ),
            title = { Text(text = "Vị trí tay ảo khi xoay ngang") },
            items = listOf("Dưới thấp", "Giữa màn hình"),
        )
        MplaySettingsList(
            state =
                indexPreferenceState(
                    "mplay_nes_pad_ab",
                    "normal",
                    listOf("normal", "swap"),
                ),
            title = { Text(text = "Tay ảo NES (kiểu tay PS1)") },
            items = listOf("O = A, X = B (Auto A trên, Auto B trái)", "O = B, X = A (Auto B trên, Auto A trái)"),
        )
        MplaySettingsSwitch(
            state = booleanPreferenceState("mplay_auto_room", true),
            title = { Text(text = "Tự mở phòng online khi chơi") },
            subtitle = { Text(text = "Người khác xin vào, bạn được hỏi. Đồng ý thì cả 2 chơi lại từ đầu.") },
        )
        MplaySettingsMenuLink(
            title = { Text(text = stringResource(id = R.string.settings_title_gamepad_settings)) },
            subtitle = {
                Text(text = stringResource(id = R.string.settings_description_gamepad_settings))
            },
            onClick = { navController.navigateToRoute(MainRoute.SETTINGS_INPUT_DEVICES) },
        )
    }
}

@Composable
private fun GeneralSettings() {
    val hdMode = booleanPreferenceState(R.string.pref_key_hd_mode, false)
    val immersiveMode = booleanPreferenceState(R.string.pref_key_enable_immersive_mode, false)

    MplayCardSettingsGroup(
        title = { Text(text = stringResource(id = R.string.settings_category_general)) },
    ) {
        MplaySettingsSwitch(
            state = booleanPreferenceState(R.string.pref_key_autosave, true),
            title = { Text(text = stringResource(id = R.string.settings_title_enable_autosave)) },
            subtitle = { Text(text = stringResource(id = R.string.settings_description_enable_autosave)) },
        )
        MplaySettingsSwitch(
            state = immersiveMode,
            title = { Text(text = stringResource(id = R.string.settings_title_immersive_mode)) },
            subtitle = { Text(text = stringResource(id = R.string.settings_description_immersive_mode)) },
        )
        MplaySettingsSwitch(
            state = booleanPreferenceState(R.string.mplay_pref_key_show_fps, false),
            title = { Text(text = "Hiện FPS") },
            subtitle = { Text(text = "Hiện số khung hình mỗi giây ở góc màn hình khi chơi") },
        )
        MplaySettingsSwitch(
            state = booleanPreferenceState(R.string.mplay_pref_key_force_60hz, true),
            title = { Text(text = "Màn hình 60Hz khi chơi") },
            subtitle = { Text(text = "Chuyển màn hình về 60Hz lúc chơi (điện thoại 90/120Hz) để game mượt, đúng tốc độ và chơi online không bị lệch") },
        )
        MplaySettingsSwitch(
            state = hdMode,
            title = { Text(text = stringResource(id = R.string.settings_title_hd_mode)) },
            subtitle = { Text(text = stringResource(id = R.string.settings_description_hd_mode)) },
        )
        MplaySettingsSlider(
            enabled = hdMode.value,
            state =
                intPreferenceState(
                    key = stringResource(id = R.string.pref_key_hd_mode_quality),
                    default = 2,
                ),
            steps = 1,
            valueRange = 0f..2f,
            title = { Text(text = stringResource(R.string.settings_title_hd_quality)) },
            subtitle = { Text(text = stringResource(id = R.string.settings_description_hd_quality)) },
        )
        MplaySettingsList(
            enabled = !hdMode.value,
            state =
                indexPreferenceState(
                    R.string.pref_key_shader_filter,
                    "auto",
                    stringListResource(R.array.pref_key_shader_filter_values).toList(),
                ),
            title = { Text(text = stringResource(id = R.string.display_filter)) },
            items = stringListResource(R.array.pref_key_shader_filter_display_names),
        )
    }
}

@Composable
private fun RomsSettings(
    state: SettingsViewModel.State,
    onChangeFolder: () -> Unit,
    indexingInProgress: Boolean,
    scanInProgress: Boolean,
) {
    val context = LocalContext.current

    val currentDirectory = state.currentDirectory
    val emptyDirectory = stringResource(R.string.none)

    val currentDirectoryName =
        remember(state.currentDirectory) {
            runCatching {
                DocumentFile.fromTreeUri(context, Uri.parse(currentDirectory))?.name
            }.getOrNull() ?: emptyDirectory
        }

    MplayCardSettingsGroup(title = { Text(text = stringResource(id = R.string.roms)) }) {
        MplaySettingsMenuLink(
            title = { Text(text = stringResource(id = R.string.directory)) },
            subtitle = { Text(text = currentDirectoryName) },
            onClick = { onChangeFolder() },
            enabled = !indexingInProgress,
        )
        if (scanInProgress) {
            MplaySettingsMenuLink(
                title = { Text(text = stringResource(id = R.string.stop)) },
                onClick = { LibraryIndexScheduler.cancelLibrarySync(context) },
            )
        } else {
            MplaySettingsMenuLink(
                title = { Text(text = stringResource(id = R.string.rescan)) },
                onClick = { LibraryIndexScheduler.scheduleLibrarySync(context) },
                enabled = !indexingInProgress,
            )
        }
    }
}
