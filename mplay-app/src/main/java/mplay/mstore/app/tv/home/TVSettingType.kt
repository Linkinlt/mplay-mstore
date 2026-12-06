package mplay.mstore.app.tv.home

import mplay.mstore.R

/** [colors] = top/bottom of the card's gradient (Mplay home cards). */
enum class TVSettingType(val icon: Int, val text: Int, val colors: Pair<Long, Long>) {
    STOP_RESCAN(R.drawable.ic_stop_white_64dp, R.string.stop, 0xFF607D8B to 0xFF37474F),
    RESCAN(R.drawable.ic_refresh_white_64dp, R.string.rescan, 0xFF607D8B to 0xFF37474F),
    SHOW_ALL_FAVORITES(R.drawable.ic_more_games, R.string.show_all, 0xFFFF5C8A to 0xFFC2185B),
    CHOOSE_DIRECTORY(R.drawable.ic_mplay_scan, R.string.mplay_scan_device, 0xFFFFA726 to 0xFFEF6C00),
    ONLINE(R.drawable.ic_mplay_online, R.string.mplay_online, 0xFFB388FF to 0xFF7C4DFF),
    WEB_GAMES(R.drawable.ic_mplay_download, R.string.mplay_web_games, 0xFF26D7AE to 0xFF00897B),
    SETTINGS(R.drawable.ic_settings_white_64dp, R.string.settings, 0xFF64B5F6 to 0xFF1E63D6),
    GUIDE(R.drawable.ic_help, R.string.mplay_guide, 0xFFFFD54F to 0xFFF9A825),
    SAVE_SYNC(R.drawable.ic_cloud_sync_64dp, R.string.save_sync, 0xFF4DD0E1 to 0xFF00838F),
}
