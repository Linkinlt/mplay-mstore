package mplay.mstore.app.shared.input.mplaydevice

import android.content.Context
import android.view.InputDevice
import mplay.mstore.app.shared.input.InputKey
import mplay.mstore.app.shared.input.RetroKey
import mplay.mstore.app.shared.settings.GameShortcutType

interface MplayInputDevice {
    fun getCustomizableKeys(): List<RetroKey>

    fun getDefaultBindings(): Map<InputKey, RetroKey>

    fun isSupported(): Boolean

    fun isEnabledByDefault(appContext: Context): Boolean

    fun getSupportedShortcuts(): List<GameShortcutType>
}

fun InputDevice?.getMplayInputDevice(): MplayInputDevice {
    return when {
        this == null -> MplayInputDeviceUnknown
        (sources and InputDevice.SOURCE_GAMEPAD) == InputDevice.SOURCE_GAMEPAD -> MplayInputDeviceGamePad(this)
        (sources and InputDevice.SOURCE_JOYSTICK) == InputDevice.SOURCE_JOYSTICK -> MplayInputDeviceGamePad(this)
        (sources and InputDevice.SOURCE_KEYBOARD) == InputDevice.SOURCE_KEYBOARD -> MplayInputDeviceKeyboard(this)
        else -> MplayInputDeviceUnknown
    }
}
