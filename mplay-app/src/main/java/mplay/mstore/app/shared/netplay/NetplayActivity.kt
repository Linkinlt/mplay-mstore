package mplay.mstore.app.shared.netplay

import mplay.mstore.app.shared.padContentForSystemBars
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.StateListDrawable
import android.os.Bundle
import android.text.InputType
import android.util.TypedValue
import android.view.Gravity
import android.view.ViewGroup
import android.view.inputmethod.EditorInfo
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import mplay.mstore.lib.preferences.SharedPreferencesHelper
import kotlinx.coroutines.launch

/**
 * Mplay: "Chơi online" screen, opened from the in-game menu. Create a room (player 1) or join
 * one with its 4-digit code (player 2), then go back to the game: it starts when both are in.
 */
class NetplayActivity : AppCompatActivity() {
    private lateinit var server: EditText
    private lateinit var code: EditText
    private lateinit var status: TextView
    private val gameId by lazy { intent.getStringExtra(EXTRA_GAME_ID) ?: "" }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val prefs = SharedPreferencesHelper.getSharedPreferences(this)

        val column =
            LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                setPadding(dp(28f), dp(20f), dp(28f), dp(20f))
            }
        column.addView(title("Chơi online (2 người)", 24f))
        column.addView(
            label(
                "Hai máy cùng mở một game. Một người bấm \"Tạo phòng\" và đọc mã 4 số cho người kia. " +
                    "Người kia nhập mã rồi bấm \"Vào phòng\". Sau đó cả hai bấm Back để quay lại game.",
            ),
        )

        column.addView(title("Máy chủ", 16f))
        server =
            input("Để trống = máy chủ Mplay mặc định").apply {
                setText(prefs.getString(PREF_SERVER, "") ?: "")
                inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI
            }
        column.addView(server)

        column.addView(
            button("Tạo phòng (người chơi 1)") {
                val address = savedServer() ?: return@button
                NetplaySession.host(
                    address,
                    gameId,
                    playerName = NetplayPending.playerName(SharedPreferencesHelper.getSharedPreferences(this)),
                )
            },
        )

        column.addView(title("Vào phòng", 16f))
        code =
            input("Mã phòng 4 số").apply {
                inputType = InputType.TYPE_CLASS_NUMBER
            }
        column.addView(code)
        column.addView(
            button("Vào phòng (người chơi 2)") {
                val address = savedServer() ?: return@button
                val room = code.text.toString().trim()
                if (room.length != 4) {
                    Toast.makeText(this, "Nhập đủ 4 số của mã phòng", Toast.LENGTH_SHORT).show()
                    return@button
                }
                NetplaySession.join(
                    address,
                    room,
                    gameId,
                    playerName = NetplayPending.playerName(SharedPreferencesHelper.getSharedPreferences(this)),
                )
            },
        )

        status =
            TextView(this).apply {
                setTextColor(Color.parseColor("#FFD23F"))
                textSize = 17f
                typeface = Typeface.DEFAULT_BOLD
                setPadding(0, dp(14f), 0, dp(8f))
            }
        column.addView(status)

        column.addView(button("Quay lại game") { finish() })
        column.addView(button("Thoát chơi online") { NetplaySession.stop() })

        setContentView(
            ScrollView(this).apply {
                setBackgroundColor(Color.parseColor("#17132A"))
                addView(column)
            },
        )
        padContentForSystemBars()

        lifecycleScope.launch {
            repeatOnLifecycle(Lifecycle.State.STARTED) {
                NetplaySession.status.collect { status.text = describe(it) }
            }
        }
    }

    private fun savedServer(): String? {
        val typed = server.text.toString().trim()
        val prefs = SharedPreferencesHelper.getSharedPreferences(this)
        prefs.edit().putString(PREF_SERVER, typed).apply()
        return NetplayPending.serverAddress(prefs)
    }

    private fun describe(s: NetplaySession.Status): String =
        when (s.phase) {
            NetplaySession.Phase.IDLE -> "Chưa kết nối"
            NetplaySession.Phase.CONNECTING -> s.message
            NetplaySession.Phase.WAITING_PLAYER -> "MÃ PHÒNG: ${s.room}\nĐọc mã này cho người chơi 2. Bấm \"Quay lại game\" để chơi tiếp trong lúc chờ."
            NetplaySession.Phase.SYNCING -> s.message + "\nBấm \"Quay lại game\" để bắt đầu."
            NetplaySession.Phase.PLAYING -> "Đang chơi online · Người chơi ${s.player} · Phòng ${s.room}" + if (s.pingMs >= 0) " · ${s.pingMs} ms" else ""
            NetplaySession.Phase.ENDED -> s.message
        }

    private fun dp(value: Float): Int = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, value, resources.displayMetrics).toInt()

    private fun title(
        text: String,
        size: Float,
    ) = TextView(this).apply {
        this.text = text
        setTextColor(Color.WHITE)
        textSize = size
        typeface = Typeface.DEFAULT_BOLD
        setPadding(0, dp(12f), 0, dp(4f))
    }

    private fun label(text: String) =
        TextView(this).apply {
            this.text = text
            setTextColor(Color.parseColor("#C9C2E6"))
            textSize = 15f
        }

    private fun input(hint: String) =
        EditText(this).apply {
            this.hint = hint
            setSingleLine()
            setTextColor(Color.WHITE)
            setHintTextColor(Color.GRAY)
            imeOptions = EditorInfo.IME_ACTION_DONE or EditorInfo.IME_FLAG_NO_EXTRACT_UI
        }

    private fun button(
        text: String,
        onClick: () -> Unit,
    ) = TextView(this).apply {
        this.text = text
        gravity = Gravity.CENTER
        setTextColor(Color.WHITE)
        textSize = 17f
        typeface = Typeface.DEFAULT_BOLD
        isFocusable = true
        isClickable = true
        setPadding(dp(12f), dp(12f), dp(12f), dp(12f))
        background =
            StateListDrawable().apply {
                fun shape(
                    color: String,
                    stroke: String,
                ) = GradientDrawable().apply {
                    cornerRadius = dp(10f).toFloat()
                    setColor(Color.parseColor(color))
                    setStroke(dp(2f), Color.parseColor(stroke))
                }
                addState(intArrayOf(android.R.attr.state_focused), shape("#7B4AE0", "#FFD23F"))
                addState(intArrayOf(android.R.attr.state_pressed), shape("#7B4AE0", "#FFD23F"))
                addState(intArrayOf(), shape("#2A2440", "#3A3358"))
            }
        setOnClickListener { onClick() }
        layoutParams =
            LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                topMargin = dp(8f)
            }
    }

    companion object {
        private const val EXTRA_GAME_ID = "EXTRA_GAME_ID"
        private const val PREF_SERVER = NetplayPending.SERVER_KEY

        /** Systems where online play is offered (deterministic cores, two-player pads). */
        val SUPPORTED_SYSTEMS = setOf("nes", "snes", "md", "sms", "pce", "psx")

        val SYSTEM_NAMES =
            linkedMapOf(
                "nes" to "NES · Famicom (4 nút)",
                "snes" to "SNES · Super Nintendo",
                "md" to "Mega Drive · Genesis",
                "sms" to "Master System",
                "pce" to "PC Engine",
                "psx" to "PS1 (thử nghiệm)",
            )

        fun launch(
            context: Context,
            gameId: String,
        ) {
            val intent = Intent(context, NetplayActivity::class.java).putExtra(EXTRA_GAME_ID, gameId)
            if (context !is android.app.Activity) intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(intent)
        }
    }
}
