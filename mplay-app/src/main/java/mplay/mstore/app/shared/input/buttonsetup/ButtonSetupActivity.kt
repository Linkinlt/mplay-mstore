package mplay.mstore.app.shared.input.buttonsetup

import mplay.mstore.app.shared.padContentForSystemBars
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.content.res.Configuration
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.StateListDrawable
import android.os.Bundle
import android.util.TypedValue
import android.view.Gravity
import android.view.InputDevice
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import mplay.mstore.app.shared.input.InputDeviceManager
import mplay.mstore.app.shared.input.InputKey
import mplay.mstore.app.shared.settings.SystemButtonMapping
import mplay.mstore.lib.preferences.SharedPreferencesHelper
import kotlinx.coroutines.launch

/**
 * Mplay: button setup for one console. Left: the console's controller with a label on each
 * button. Right: the list of console buttons (and their Auto versions). Pick one, then press
 * the button on your gamepad that should send it. Works with a gamepad / TV remote and touch.
 */
class ButtonSetupActivity : AppCompatActivity() {
    private lateinit var padLayout: SystemButtonMapping.SystemLayout
    private lateinit var values: MutableMap<Int, String>
    private lateinit var diagram: ControllerDiagramView
    private lateinit var status: TextView
    private lateinit var rowsContainer: LinearLayout

    private data class Row(val button: SystemButtonMapping.ConsoleButton, val turbo: Boolean, val view: TextView)

    private val rows = mutableListOf<Row>()

    /** Row waiting for a gamepad button, or null. */
    private var listeningRow: Row? = null

    private val inputDeviceManager by lazy {
        InputDeviceManager(
            applicationContext,
            dagger.Lazy<SharedPreferences> { SharedPreferencesHelper.getSharedPreferences(applicationContext) },
        )
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val systemName = intent.getStringExtra(EXTRA_SYSTEM) ?: ""
        padLayout = SystemButtonMapping.findLayout(systemName) ?: run {
            Toast.makeText(this, "Máy này chưa có màn cài nút", Toast.LENGTH_LONG).show()
            finish()
            return
        }
        values = SystemButtonMapping.loadValues(this, padLayout.systemId).toMutableMap()
        setContentView(buildContent())
        padContentForSystemBars()
        refresh()
        rows.firstOrNull()?.view?.requestFocus()
    }

    private fun dp(value: Float): Int =
        TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, value, resources.displayMetrics).toInt()

    private fun buildContent(): View {
        val root =
            LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                setBackgroundColor(Color.parseColor("#17132A"))
                setPadding(dp(20f), dp(14f), dp(20f), dp(14f))
            }

        root.addView(
            TextView(this).apply {
                text = "Cài nút: ${padLayout.title}"
                setTextColor(Color.WHITE)
                textSize = 22f
                typeface = Typeface.DEFAULT_BOLD
            },
        )
        status =
            TextView(this).apply {
                setTextColor(Color.parseColor("#C9C2E6"))
                textSize = 15f
                setPadding(0, dp(4f), 0, dp(8f))
            }
        root.addView(status)

        val landscape = resources.configuration.orientation == Configuration.ORIENTATION_LANDSCAPE
        val body =
            LinearLayout(this).apply {
                orientation = if (landscape) LinearLayout.HORIZONTAL else LinearLayout.VERTICAL
            }
        root.addView(body, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))

        diagram = ControllerDiagramView(this).apply { this.layout = this@ButtonSetupActivity.padLayout }
        val diagramParams =
            if (landscape) {
                LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, 1.6f)
            } else {
                LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f)
            }
        body.addView(diagram, diagramParams)

        rowsContainer = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        val scroll = ScrollView(this).apply { addView(rowsContainer) }
        val listParams =
            if (landscape) {
                LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, 1f).apply { leftMargin = dp(12f) }
            } else {
                LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f).apply { topMargin = dp(8f) }
            }
        body.addView(scroll, listParams)

        padLayout.buttons.forEach { button ->
            addRow(button, false)
            if (padLayout.allowTurbo && button.turbo) addRow(button, true)
        }

        val actions = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        actions.addView(makeButton("Về mặc định") { resetAll() }, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        actions.addView(
            makeButton("Xong") { finish() },
            LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply { leftMargin = dp(8f) },
        )
        rowsContainer.addView(actions, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { topMargin = dp(10f) })

        return root
    }

    private fun rowBackground(): StateListDrawable {
        fun shape(
            color: String,
            strokeColor: String,
        ) = GradientDrawable().apply {
            cornerRadius = dp(10f).toFloat()
            setColor(Color.parseColor(color))
            setStroke(dp(2f), Color.parseColor(strokeColor))
        }
        return StateListDrawable().apply {
            addState(intArrayOf(android.R.attr.state_focused), shape("#7B4AE0", "#FFD23F"))
            addState(intArrayOf(android.R.attr.state_pressed), shape("#7B4AE0", "#FFD23F"))
            addState(intArrayOf(), shape("#2A2440", "#3A3358"))
        }
    }

    private fun makeButton(
        label: String,
        onClick: () -> Unit,
    ): TextView =
        TextView(this).apply {
            text = label
            gravity = Gravity.CENTER
            setTextColor(Color.WHITE)
            textSize = 16f
            typeface = Typeface.DEFAULT_BOLD
            background = rowBackground()
            isFocusable = true
            isClickable = true
            setPadding(dp(12f), dp(12f), dp(12f), dp(12f))
            setOnClickListener { onClick() }
            setOnFocusChangeListener { _, hasFocus -> if (hasFocus) diagram.highlightedId = null }
        }

    private fun addRow(
        button: SystemButtonMapping.ConsoleButton,
        turbo: Boolean,
    ) {
        val view =
            TextView(this).apply {
                setTextColor(Color.WHITE)
                textSize = 16f
                background = rowBackground()
                isFocusable = true
                isClickable = true
                setPadding(dp(14f), dp(10f), dp(14f), dp(10f))
            }
        val row = Row(button, turbo, view)
        view.setOnClickListener { startListening(row) }
        view.setOnFocusChangeListener { _, hasFocus -> if (hasFocus) diagram.highlightedId = button.id }
        rows.add(row)
        rowsContainer.addView(
            view,
            LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { bottomMargin = dp(6f) },
        )
    }

    private fun rowTitle(row: Row): String = if (row.turbo) "Auto ${row.button.label} (bấm liên tục)" else row.button.label

    private fun physicalsText(
        button: SystemButtonMapping.ConsoleButton,
        turbo: Boolean,
    ): String {
        val physicals = SystemButtonMapping.physicalsFor(padLayout, values, button, turbo)
        return if (physicals.isEmpty()) "chưa gán" else physicals.joinToString(", ") { SystemButtonMapping.physicalLabel(it) }
    }

    private fun refresh() {
        rows.forEach { row ->
            val waiting = row == listeningRow
            row.view.text =
                if (waiting) {
                    "${rowTitle(row)}   ←   bấm nút trên tay cầm…"
                } else {
                    "${rowTitle(row)}   ←   ${physicalsText(row.button, row.turbo)}"
                }
        }
        diagram.assignments =
            padLayout.buttons.associate { button ->
                val normal = physicalsText(button, false)
                val auto = if (padLayout.allowTurbo && button.turbo) SystemButtonMapping.physicalsFor(padLayout, values, button, true) else emptyList()
                val autoText = if (auto.isEmpty()) "" else "  ·  Auto: " + auto.joinToString(",") { SystemButtonMapping.physicalLabel(it) }
                button.id to "Tay cầm: $normal$autoText"
            }
        status.text =
            listeningRow?.let { "Bấm nút trên tay cầm cho \"${rowTitle(it)}\"  (Back để huỷ)" }
                ?: "Chọn nút bên phải, bấm OK, rồi bấm nút muốn dùng trên tay cầm."
    }

    private fun startListening(row: Row) {
        listeningRow = row
        diagram.highlightedId = row.button.id
        refresh()
    }

    private fun stopListening() {
        listeningRow = null
        refresh()
    }

    private fun resetAll() {
        SystemButtonMapping.resetValues(this, padLayout.systemId)
        values = SystemButtonMapping.loadValues(this, padLayout.systemId).toMutableMap()
        listeningRow = null
        refresh()
        Toast.makeText(this, "Đã về cách bấm mặc định", Toast.LENGTH_SHORT).show()
    }

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        val row = listeningRow ?: return super.dispatchKeyEvent(event)

        if (event.keyCode == KeyEvent.KEYCODE_BACK) {
            if (event.action == KeyEvent.ACTION_UP) stopListening()
            return true
        }
        val isDpadDirection =
            event.keyCode in
                setOf(KeyEvent.KEYCODE_DPAD_UP, KeyEvent.KEYCODE_DPAD_DOWN, KeyEvent.KEYCODE_DPAD_LEFT, KeyEvent.KEYCODE_DPAD_RIGHT)
        if (!KeyEvent.isGamepadButton(event.keyCode) && !isDpadDirection) {
            // OK / Enter and other keys cannot be assigned: ignore them while waiting.
            return true
        }
        if (event.action != KeyEvent.ACTION_DOWN || event.repeatCount > 0) return true

        val device = event.device
        val rawKeyCode = event.keyCode
        lifecycleScope.launch {
            val retroKeyCode = toRetroKey(device, rawKeyCode)
            assign(row, retroKeyCode)
        }
        return true
    }

    /** Converts the pressed key to the RetroPad button it sends, using the gamepad's bindings. */
    private suspend fun toRetroKey(
        device: InputDevice?,
        keyCode: Int,
    ): Int {
        if (device == null) return keyCode
        val bindings = runCatching { inputDeviceManager.getCurrentBindings(device) }.getOrNull() ?: return keyCode
        val bound = bindings[InputKey(keyCode)]?.keyCode ?: return keyCode
        return if (bound == KeyEvent.KEYCODE_UNKNOWN) keyCode else bound
    }

    private fun assign(
        row: Row,
        retroKeyCode: Int,
    ) {
        if (SystemButtonMapping.physicalButtons.none { it.first == retroKeyCode }) {
            Toast.makeText(this, "Nút này không gán được. Hãy bấm A, B, X, Y, L, R, Start, Select hoặc phím hướng.", Toast.LENGTH_LONG).show()
            return
        }
        val value = if (row.turbo) SystemButtonMapping.AUTO_PREFIX + row.button.id else row.button.id
        values[retroKeyCode] = value
        SystemButtonMapping.saveValues(this, padLayout.systemId, values)
        listeningRow = null
        refresh()
        row.view.requestFocus()
    }

    companion object {
        const val EXTRA_SYSTEM = "EXTRA_SYSTEM"

        fun hasSetup(systemDbName: String): Boolean = SystemButtonMapping.findLayout(systemDbName) != null

        fun launch(
            context: Context,
            systemDbName: String,
        ) {
            val intent =
                Intent(context, ButtonSetupActivity::class.java).putExtra(EXTRA_SYSTEM, systemDbName)
            if (context !is Activity) intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(intent)
        }
    }
}
