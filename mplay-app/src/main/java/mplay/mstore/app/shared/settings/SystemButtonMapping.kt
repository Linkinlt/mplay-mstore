package mplay.mstore.app.shared.settings

import android.content.Context
import android.view.KeyEvent
import mplay.mstore.lib.library.SystemID
import mplay.mstore.lib.preferences.SharedPreferencesHelper
import java.io.File
import java.util.Properties

/**
 * Per-system button layout (NES, SNES, Mega Drive, PS1) with "Auto" (turbo) buttons,
 * like the red turbo A/B buttons on old famiclone controllers.
 *
 * The mapping works on the RetroPad button that a physical key produces (after the
 * normal gamepad bindings). For each such button the user picks what it does in a
 * given system: one of that system's buttons, its Auto version, or nothing.
 *
 * Mplay: the choices are kept in a small file per system (not SharedPreferences), so the
 * game process sees a change made in the button setup screen right away.
 */
object SystemButtonMapping {
    const val VALUE_DEFAULT = "default"
    const val VALUE_NONE = "none"
    const val AUTO_PREFIX = "auto_"

    /** Half period of the turbo: 40 ms pressed, 40 ms released (~12 presses per second). */
    const val TURBO_HALF_PERIOD_MS = 40L

    /**
     * A button on the emulated console, the RetroPad keycode that sends it to the core,
     * and where it sits on the drawn controller (0..1 of the drawing's width / height).
     */
    data class ConsoleButton(
        val id: String,
        val label: String,
        val keyCode: Int,
        val x: Float = 0.5f,
        val y: Float = 0.5f,
        val turbo: Boolean = true,
    )

    enum class PadShape { NES, SNES, GENESIS, PSX }

    data class SystemLayout(
        val systemId: SystemID,
        val title: String,
        val shape: PadShape,
        val buttons: List<ConsoleButton>,
        val allowTurbo: Boolean,
    )

    /** Physical (RetroPad) buttons that can be remapped. */
    val physicalButtons: List<Pair<Int, String>> =
        listOf(
            KeyEvent.KEYCODE_BUTTON_A to "A",
            KeyEvent.KEYCODE_BUTTON_B to "B",
            KeyEvent.KEYCODE_BUTTON_X to "X",
            KeyEvent.KEYCODE_BUTTON_Y to "Y",
            KeyEvent.KEYCODE_BUTTON_L1 to "L1 / LB",
            KeyEvent.KEYCODE_BUTTON_R1 to "R1 / RB",
            KeyEvent.KEYCODE_BUTTON_L2 to "L2 / LT",
            KeyEvent.KEYCODE_BUTTON_R2 to "R2 / RT",
            KeyEvent.KEYCODE_BUTTON_THUMBL to "L3",
            KeyEvent.KEYCODE_BUTTON_THUMBR to "R3",
            KeyEvent.KEYCODE_BUTTON_START to "Start",
            KeyEvent.KEYCODE_BUTTON_SELECT to "Select",
            KeyEvent.KEYCODE_DPAD_UP to "Lên",
            KeyEvent.KEYCODE_DPAD_DOWN to "Xuống",
            KeyEvent.KEYCODE_DPAD_LEFT to "Trái",
            KeyEvent.KEYCODE_DPAD_RIGHT to "Phải",
        )

    /** Buttons drawn by the controller picture itself (no extra dot on top). */
    val shapeDrawnIds = setOf("up", "down", "left", "right", "start", "select")

    /** D-pad and Start / Select for a pad: d-pad centre (x, y), arm offsets, and Select / Start spots. */
    private fun commonButtons(
        dpadX: Float,
        dpadY: Float,
        armX: Float,
        armY: Float,
        select: Pair<Float, Float>?,
        start: Pair<Float, Float>,
    ): List<ConsoleButton> =
        listOfNotNull(
            ConsoleButton("up", "Lên", KeyEvent.KEYCODE_DPAD_UP, dpadX, dpadY - armY, turbo = false),
            ConsoleButton("down", "Xuống", KeyEvent.KEYCODE_DPAD_DOWN, dpadX, dpadY + armY, turbo = false),
            ConsoleButton("left", "Trái", KeyEvent.KEYCODE_DPAD_LEFT, dpadX - armX, dpadY, turbo = false),
            ConsoleButton("right", "Phải", KeyEvent.KEYCODE_DPAD_RIGHT, dpadX + armX, dpadY, turbo = false),
            select?.let { ConsoleButton("select", "Select", KeyEvent.KEYCODE_BUTTON_SELECT, it.first, it.second, turbo = false) },
            ConsoleButton("start", "Start", KeyEvent.KEYCODE_BUTTON_START, start.first, start.second, turbo = false),
        )

    fun physicalLabel(keyCode: Int): String =
        physicalButtons.firstOrNull { it.first == keyCode }?.second ?: "?"

    // The keycodes below match how Mplay's own on-screen pads talk to each core.
    val layouts: List<SystemLayout> =
        listOf(
            SystemLayout(
                SystemID.NES,
                "NES / Điện tử băng",
                PadShape.NES,
                listOf(
                    ConsoleButton("b", "B", KeyEvent.KEYCODE_BUTTON_B, 0.70f, 0.60f),
                    ConsoleButton("a", "A", KeyEvent.KEYCODE_BUTTON_A, 0.84f, 0.60f),
                ) + commonButtons(0.17f, 0.60f, 0.06f, 0.14f, 0.40f to 0.66f, 0.52f to 0.66f),
                allowTurbo = true,
            ),
            SystemLayout(
                SystemID.SNES,
                "Super Nintendo (SNES)",
                PadShape.SNES,
                listOf(
                    ConsoleButton("x", "X", KeyEvent.KEYCODE_BUTTON_X, 0.78f, 0.36f),
                    ConsoleButton("a", "A", KeyEvent.KEYCODE_BUTTON_A, 0.86f, 0.52f),
                    ConsoleButton("y", "Y", KeyEvent.KEYCODE_BUTTON_Y, 0.70f, 0.52f),
                    ConsoleButton("b", "B", KeyEvent.KEYCODE_BUTTON_B, 0.78f, 0.68f),
                    ConsoleButton("l", "L", KeyEvent.KEYCODE_BUTTON_L1, 0.20f, 0.12f),
                    ConsoleButton("r", "R", KeyEvent.KEYCODE_BUTTON_R1, 0.80f, 0.12f),
                ) + commonButtons(0.255f, 0.55f, 0.075f, 0.15f, 0.42f to 0.58f, 0.54f to 0.58f),
                allowTurbo = true,
            ),
            SystemLayout(
                SystemID.GENESIS,
                "Sega Mega Drive",
                PadShape.GENESIS,
                listOf(
                    ConsoleButton("x", "X", KeyEvent.KEYCODE_BUTTON_L1, 0.66f, 0.40f),
                    ConsoleButton("y", "Y", KeyEvent.KEYCODE_BUTTON_X, 0.76f, 0.36f),
                    ConsoleButton("z", "Z", KeyEvent.KEYCODE_BUTTON_R1, 0.86f, 0.32f),
                    ConsoleButton("a", "A", KeyEvent.KEYCODE_BUTTON_Y, 0.66f, 0.62f),
                    ConsoleButton("b", "B", KeyEvent.KEYCODE_BUTTON_B, 0.76f, 0.58f),
                    ConsoleButton("c", "C", KeyEvent.KEYCODE_BUTTON_A, 0.86f, 0.54f),
                    ConsoleButton("mode", "Mode", KeyEvent.KEYCODE_BUTTON_SELECT, 0.40f, 0.78f, turbo = false),
                ) + commonButtons(0.22f, 0.50f, 0.07f, 0.14f, null, 0.50f to 0.62f),
                allowTurbo = true,
            ),
            SystemLayout(
                SystemID.PSX,
                "PlayStation 1",
                PadShape.PSX,
                listOf(
                    ConsoleButton("triangle", "△ Tam giác", KeyEvent.KEYCODE_BUTTON_X, 0.78f, 0.30f),
                    ConsoleButton("circle", "○ Tròn", KeyEvent.KEYCODE_BUTTON_A, 0.86f, 0.44f),
                    ConsoleButton("cross", "✕ Chéo", KeyEvent.KEYCODE_BUTTON_B, 0.78f, 0.58f),
                    ConsoleButton("square", "□ Vuông", KeyEvent.KEYCODE_BUTTON_Y, 0.70f, 0.44f),
                    ConsoleButton("l1", "L1", KeyEvent.KEYCODE_BUTTON_L1, 0.22f, 0.12f),
                    ConsoleButton("l2", "L2", KeyEvent.KEYCODE_BUTTON_L2, 0.22f, 0.03f),
                    ConsoleButton("r1", "R1", KeyEvent.KEYCODE_BUTTON_R1, 0.78f, 0.12f),
                    ConsoleButton("r2", "R2", KeyEvent.KEYCODE_BUTTON_R2, 0.78f, 0.03f),
                    ConsoleButton("l3", "L3", KeyEvent.KEYCODE_BUTTON_THUMBL, 0.36f, 0.66f, turbo = false),
                    ConsoleButton("r3", "R3", KeyEvent.KEYCODE_BUTTON_THUMBR, 0.64f, 0.66f, turbo = false),
                ) + commonButtons(0.20f, 0.44f, 0.06f, 0.11f, 0.43f to 0.44f, 0.56f to 0.44f),
                // PS1 games rarely need turbo: keep the list short.
                allowTurbo = false,
            ),
        )

    fun findLayout(systemId: SystemID): SystemLayout? = layouts.firstOrNull { it.systemId == systemId }

    fun findLayout(systemDbName: String): SystemLayout? = layouts.firstOrNull { it.systemId.dbname == systemDbName }

    /** Old (Mplay Nut) preference key, still read when no file exists yet. */
    private fun prefKey(
        systemId: SystemID,
        physicalKeyCode: Int,
    ): String = "pref_key_system_button_map_${systemId.dbname}_$physicalKeyCode"

    private fun mappingFile(
        context: Context,
        systemId: SystemID,
    ): File = File(context.filesDir, "mplay_buttons_${systemId.dbname}.properties")

    fun mappingFileLastModified(
        context: Context,
        systemId: SystemID,
    ): Long = mappingFile(context, systemId).lastModified()

    /** Physical keycode -> stored value ("default", "none", "a", "auto_a", ...). */
    fun loadValues(
        context: Context,
        systemId: SystemID,
    ): Map<Int, String> {
        val file = mappingFile(context, systemId)
        if (file.exists()) {
            val properties = Properties()
            runCatching { file.inputStream().use { properties.load(it) } }
            return physicalButtons.associate { (physical, _) ->
                physical to (properties.getProperty(physical.toString()) ?: VALUE_DEFAULT)
            }
        }
        val prefs = SharedPreferencesHelper.getSharedPreferences(context)
        return physicalButtons.associate { (physical, _) ->
            physical to (prefs.getString(prefKey(systemId, physical), VALUE_DEFAULT) ?: VALUE_DEFAULT)
        }
    }

    fun saveValues(
        context: Context,
        systemId: SystemID,
        values: Map<Int, String>,
    ) {
        val properties = Properties()
        values.forEach { (physical, value) -> properties.setProperty(physical.toString(), value) }
        val file = mappingFile(context, systemId)
        val temp = File(file.parentFile, file.name + ".tmp")
        temp.outputStream().use { properties.store(it, "Mplay button mapping") }
        if (!temp.renameTo(file)) {
            file.delete()
            temp.renameTo(file)
        }
    }

    fun resetValues(
        context: Context,
        systemId: SystemID,
    ) {
        saveValues(context, systemId, physicalButtons.associate { it.first to VALUE_DEFAULT })
    }

    /** What a physical button does in a game, after the per-system layout is applied. */
    sealed class Action {
        /** Leave the button as it is (normal Mplay behaviour). */
        object Default : Action()

        /** The button does nothing. */
        object None : Action()

        data class Press(val keyCode: Int, val turbo: Boolean) : Action()
    }

    /** Reads the layout chosen for a system: physical keycode -> action. Empty if unsupported. */
    fun loadActions(
        context: Context,
        systemId: SystemID,
    ): Map<Int, Action> {
        val layout = findLayout(systemId) ?: return emptyMap()
        return loadValues(context, systemId).mapValues { (_, value) -> parseValue(layout, value) }
    }

    fun parseValue(
        layout: SystemLayout,
        value: String,
    ): Action {
        if (value == VALUE_DEFAULT) return Action.Default
        if (value == VALUE_NONE) return Action.None
        val turbo = value.startsWith(AUTO_PREFIX) && layout.allowTurbo
        val buttonId = value.removePrefix(AUTO_PREFIX)
        val button = layout.buttons.firstOrNull { it.id == buttonId } ?: return Action.Default
        return Action.Press(button.keyCode, turbo)
    }

    /**
     * Physical buttons that currently send [button] (normal or Auto) in this layout,
     * including buttons left on "default" that already produce it.
     */
    fun physicalsFor(
        layout: SystemLayout,
        values: Map<Int, String>,
        button: ConsoleButton,
        turbo: Boolean,
    ): List<Int> {
        val wanted = if (turbo) AUTO_PREFIX + button.id else button.id
        return physicalButtons.map { it.first }.filter { physical ->
            val value = values[physical] ?: VALUE_DEFAULT
            value == wanted || (!turbo && value == VALUE_DEFAULT && physical == button.keyCode)
        }
    }

    /** Key of the TV settings entry for a system (declared in tv_settings.xml). */
    fun screenKey(systemId: SystemID): String = "system_buttons_${systemId.dbname}"
}
