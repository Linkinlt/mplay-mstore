package mplay.mstore.app.shared.input.mplaydevice

import android.content.Context
import mplay.mstore.app.shared.input.InputKey
import mplay.mstore.app.shared.input.RetroKey
import mplay.mstore.app.shared.settings.GameShortcutType

object MplayInputDeviceUnknown : MplayInputDevice {
    override fun getDefaultBindings(): Map<InputKey, RetroKey> = emptyMap()

    override fun isSupported(): Boolean = false

    override fun isEnabledByDefault(appContext: Context): Boolean = false

    override fun getSupportedShortcuts(): List<GameShortcutType> = emptyList()

    override fun getCustomizableKeys(): List<RetroKey> = emptyList()
}
