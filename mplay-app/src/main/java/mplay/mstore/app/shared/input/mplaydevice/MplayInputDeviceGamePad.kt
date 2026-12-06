package mplay.mstore.app.shared.input.mplaydevice

import android.content.Context
import android.view.InputDevice
import android.view.KeyEvent
import android.view.MotionEvent
import mplay.mstore.app.shared.input.InputDeviceManager
import mplay.mstore.app.shared.input.InputKey
import mplay.mstore.app.shared.input.RetroKey
import mplay.mstore.app.shared.input.bindingsOf
import mplay.mstore.app.shared.input.inputKeysOf
import mplay.mstore.app.shared.input.inputclass.getInputClass
import mplay.mstore.app.shared.input.retroKeysOf
import mplay.mstore.app.shared.input.supportsAllKeys
import mplay.mstore.app.shared.settings.GameShortcutType

class MplayInputDeviceGamePad(private val device: InputDevice) : MplayInputDevice {
    override fun getDefaultBindings(): Map<InputKey, RetroKey> {
        val allAvailableInputs =
            InputDeviceManager.OUTPUT_KEYS
                .associate {
                    InputKey(it.keyCode) to getDefaultBindingForKey(device, it)
                }

        val defaultOverride =
            bindingsOf(
                KeyEvent.KEYCODE_BUTTON_A to KeyEvent.KEYCODE_BUTTON_B,
                KeyEvent.KEYCODE_BUTTON_B to KeyEvent.KEYCODE_BUTTON_A,
                KeyEvent.KEYCODE_BUTTON_X to KeyEvent.KEYCODE_BUTTON_Y,
                KeyEvent.KEYCODE_BUTTON_Y to KeyEvent.KEYCODE_BUTTON_X,
            )

        return allAvailableInputs + defaultOverride
    }

    private fun getDefaultBindingForKey(
        device: InputDevice,
        it: RetroKey,
    ): RetroKey {
        val defaultBinding =
            if (device.hasKeys(it.keyCode).first()) {
                RetroKey(it.keyCode)
            } else {
                RetroKey(KeyEvent.KEYCODE_UNKNOWN)
            }
        return defaultBinding
    }

    // Always turn on every controller that is plugged in (cheap controllers often
    // report missing buttons and were left switched off).
    override fun isEnabledByDefault(appContext: Context): Boolean = true

    override fun getSupportedShortcuts(): List<GameShortcutType> = GameShortcutType.values().toList()

    override fun isSupported(): Boolean {
        // Accept any real controller: gamepad or joystick, even if it does not report
        // all of A/B/X/Y or has no controller number (common on projector ROMs).
        val isGamePad = device.sources and InputDevice.SOURCE_GAMEPAD == InputDevice.SOURCE_GAMEPAD
        val isJoystick = device.sources and InputDevice.SOURCE_JOYSTICK == InputDevice.SOURCE_JOYSTICK
        // Skip TV remotes: a real controller has an A/B button or an analog stick.
        val hasFaceButton =
            device.hasKeys(KeyEvent.KEYCODE_BUTTON_A, KeyEvent.KEYCODE_BUTTON_B).any { it }
        val hasStick = device.getMotionRange(MotionEvent.AXIS_X) != null
        return (isGamePad || isJoystick) && device.isVirtual.not() && (hasFaceButton || hasStick)
    }

    override fun getCustomizableKeys(): List<RetroKey> {
        val deviceAxis =
            device.motionRanges
                .map { it.axis }
                .toSet()

        val keysMappedToAxis =
            device.getInputClass().getAxesMap()
                .filter { it.key in deviceAxis }
                .map { it.value }
                .toSet()

        return CUSTOMIZABLE_KEYS
            .filter { it.keyCode !in keysMappedToAxis }
    }

    companion object {
        private val MINIMAL_SUPPORTED_KEYS =
            inputKeysOf(
                KeyEvent.KEYCODE_BUTTON_A,
                KeyEvent.KEYCODE_BUTTON_B,
                KeyEvent.KEYCODE_BUTTON_X,
                KeyEvent.KEYCODE_BUTTON_Y,
            )

        private val MINIMAL_KEYS_DEFAULT_ENABLED =
            MINIMAL_SUPPORTED_KEYS +
                inputKeysOf(
                    KeyEvent.KEYCODE_BUTTON_START,
                    KeyEvent.KEYCODE_BUTTON_SELECT,
                )

        private val CUSTOMIZABLE_KEYS: List<RetroKey> =
            retroKeysOf(
                KeyEvent.KEYCODE_BUTTON_A,
                KeyEvent.KEYCODE_BUTTON_B,
                KeyEvent.KEYCODE_BUTTON_X,
                KeyEvent.KEYCODE_BUTTON_Y,
                KeyEvent.KEYCODE_BUTTON_START,
                KeyEvent.KEYCODE_BUTTON_SELECT,
                KeyEvent.KEYCODE_BUTTON_L1,
                KeyEvent.KEYCODE_BUTTON_L2,
                KeyEvent.KEYCODE_BUTTON_R1,
                KeyEvent.KEYCODE_BUTTON_R2,
                KeyEvent.KEYCODE_BUTTON_THUMBL,
                KeyEvent.KEYCODE_BUTTON_THUMBR,
                KeyEvent.KEYCODE_BUTTON_MODE,
            )
    }
}
