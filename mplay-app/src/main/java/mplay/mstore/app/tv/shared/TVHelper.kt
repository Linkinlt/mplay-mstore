package mplay.mstore.app.tv.shared

import android.content.Context
import android.os.Build
import android.os.Environment

object TVHelper {
    fun isSAFSupported(context: Context): Boolean {
        val packageManager = context.packageManager

        val isStandardHardware =
            listOf(
                !packageManager.hasSystemFeature("android.hardware.type.television"),
                !packageManager.hasSystemFeature("android.hardware.type.watch"),
                !packageManager.hasSystemFeature("android.hardware.type.automotive"),
            ).all { it }

        val isNotLegacyStorage =
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && !Environment.isExternalStorageLegacy()

        return isStandardHardware || isNotLegacyStorage
    }

    /**
     * Mplay: true on TVs, boxes and projectors (remote / gamepad only). A device with a finger
     * touch screen is never treated as a TV, even if it claims TV features (some phones do),
     * so phones always get the on-screen gamepad.
     */
    fun isTVScreen(context: Context): Boolean {
        val touch = context.resources.configuration.touchscreen
        if (touch == android.content.res.Configuration.TOUCHSCREEN_FINGER) return false
        val uiMode = context.getSystemService(Context.UI_MODE_SERVICE) as? android.app.UiModeManager
        return isTV(context) ||
            uiMode?.currentModeType == android.content.res.Configuration.UI_MODE_TYPE_TELEVISION ||
            touch == android.content.res.Configuration.TOUCHSCREEN_NOTOUCH
    }

    fun isTV(context: Context): Boolean {
        val packageManager = context.packageManager
        return packageManager.hasSystemFeature("android.hardware.type.television")
    }
}
