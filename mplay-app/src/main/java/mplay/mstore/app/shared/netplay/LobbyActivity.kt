package mplay.mstore.app.shared.netplay

import mplay.mstore.app.shared.padContentForSystemBars
import android.app.AlertDialog
import android.content.Context
import android.content.Intent
import android.database.sqlite.SQLiteDatabase
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.StateListDrawable
import android.net.Uri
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
import coil.load
import mplay.mstore.lib.library.db.MplayLibDatabase
import mplay.mstore.lib.preferences.SharedPreferencesHelper
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/**
 * Mplay online lobby: shows the rooms open on the server (game, waiting / playing, password),
 * creates a room (optional password) for one of your games, or joins a room. The chosen game
 * then opens by itself and the online match starts when both players are in.
 */
class LobbyActivity : AppCompatActivity() {
    data class LocalGame(
        val id: Int,
        val title: String,
        val fileName: String,
        val systemId: String,
        val cover: String?,
        val lastPlayedAt: Long = 0,
    )

    private lateinit var serverLine: TextView
    private lateinit var status: TextView
    private lateinit var list: LinearLayout
    private lateinit var notice: TextView
    private lateinit var quickHost: TextView
    private lateinit var nameButton: TextView

    private fun prefs() = SharedPreferencesHelper.getSharedPreferences(this)

    private fun server(): String = NetplayPending.serverAddress(prefs())

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val column =
            LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                setPadding(dp(24f), dp(16f), dp(24f), dp(16f))
            }
        column.addView(
            TextView(this).apply {
                text = "Chơi online"
                setTextColor(Color.WHITE)
                textSize = 24f
                typeface = Typeface.DEFAULT_BOLD
            },
        )
        serverLine =
            TextView(this).apply {
                setTextColor(Color.parseColor("#C9C2E6"))
                textSize = 14f
                setPadding(0, dp(4f), 0, dp(6f))
            }
        column.addView(serverLine)

        // Message from the server owner (sanh.txt on the server): news, donations…
        notice =
            TextView(this).apply {
                setTextColor(Color.parseColor("#FFF4C2"))
                textSize = 15f
                setPadding(dp(12f), dp(10f), dp(12f), dp(10f))
                background =
                    GradientDrawable().apply {
                        cornerRadius = dp(10f).toFloat()
                        setColor(Color.parseColor("#3A2E10"))
                        setStroke(dp(1f), Color.parseColor("#FFD23F"))
                    }
                visibility = android.view.View.GONE
                setTextIsSelectable(false)
            }
        column.addView(
            notice,
            LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                bottomMargin = dp(6f)
            },
        )

        // Top menu in one row (scrolls sideways on narrow phones).
        val menu =
            LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
            }
        nameButton = menuButton("") { askName(first = false) }
        menu.addView(nameButton)
        menu.addView(menuButton("➕  Tạo phòng") { createRoom() })
        menu.addView(menuButton("🔑  Vào phòng") { askRoomCode() })
        quickHost =
            menuButton("") { lastGame()?.let { askPasswordAndHost(server(), it) } }.apply {
                visibility = android.view.View.GONE
            }
        menu.addView(menuButton("⟳  Làm mới") { refresh() })
        menu.addView(menuButton("⚙  Máy chủ") { askServer() })
        column.addView(
            android.widget.HorizontalScrollView(this).apply {
                isHorizontalScrollBarEnabled = false
                clipToPadding = false
                setPadding(0, dp(4f), 0, dp(4f))
                addView(menu)
            },
            LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT),
        )

        status =
            TextView(this).apply {
                setTextColor(Color.parseColor("#FFD23F"))
                textSize = 15f
                setPadding(0, dp(10f), 0, dp(6f))
            }
        column.addView(status)

        list = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        column.addView(list)

        setContentView(
            ScrollView(this).apply {
                setBackgroundColor(Color.parseColor("#17132A"))
                addView(column)
            },
        )
        padContentForSystemBars()
        updateServerLine()
        loadNotice()
        updateQuickHost()
        updateNameButton()
        if (prefs().getString(NetplayPending.PLAYER_NAME_KEY, null).isNullOrBlank()) {
            askName(first = true)
        } else {
            intent.getStringExtra(EXTRA_JOIN_ROOM)?.let { joinByCode(it) }
            if (intent.getBooleanExtra(EXTRA_CREATE_ROOM, false)) createRoom()
            intent.getIntExtra(EXTRA_CREATE_GAME_ID, -1).takeIf { it >= 0 }?.let { hostGameNow(it) }
        }

        // Refresh the room list every few seconds while the screen is open.
        lifecycleScope.launch {
            repeatOnLifecycle(Lifecycle.State.STARTED) {
                while (true) {
                    refresh()
                    delay(5000)
                }
            }
        }
    }

    // --- player name ----------------------------------------------------------------------

    private fun updateNameButton() {
        nameButton.text = "👤  ${NetplayPending.playerName(prefs())}"
    }

    private fun askName(first: Boolean) {
        val input =
            editText("Ví dụ: Tùng Sơn La").apply {
                setText(prefs().getString(NetplayPending.PLAYER_NAME_KEY, "") ?: "")
                inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_WORDS
            }
        AlertDialog.Builder(this)
            .setTitle(if (first) "Chào bạn! Đặt tên chơi online" else "Đổi tên chơi online")
            .setMessage("Tên này hiện ở phòng chờ và cho người chơi cùng thấy.")
            .setView(input)
            .setCancelable(!first)
            .setPositiveButton("Lưu") { _, _ ->
                val name = input.text.toString().trim().take(24)
                if (name.isNotEmpty()) prefs().edit().putString(NetplayPending.PLAYER_NAME_KEY, name).apply()
                updateNameButton()
            }
            .apply { if (!first) setNegativeButton("Huỷ", null) }
            .show()
    }

    private fun updateServerLine() {
        val address = server()
        serverLine.text =
            if (address == NetplayPending.DEFAULT_SERVER) "Máy chủ: Mplay (mặc định)" else "Máy chủ riêng: $address"
    }

    private fun loadNotice() {
        val host = server().substringBeforeLast(':').ifBlank { NetplayPending.DEFAULT_SERVER }
        lifecycleScope.launch {
            val text =
                withContext(Dispatchers.IO) {
                    runCatching {
                        val c = java.net.URL("http://$host/sanh.txt").openConnection() as java.net.HttpURLConnection
                        c.connectTimeout = 5000
                        c.readTimeout = 5000
                        c.useCaches = false
                        if (c.responseCode != 200) return@runCatching ""
                        c.inputStream.use { it.readBytes().toString(Charsets.UTF_8) }.trim()
                    }.getOrDefault("")
                }
            notice.text = noticeText(text)
            notice.visibility = if (text.isEmpty()) android.view.View.GONE else android.view.View.VISIBLE
        }
    }

    private fun lastGame(): LocalGame? {
        val id = prefs().getInt(LAST_GAME_KEY, -1)
        if (id < 0) return null
        return localGames(NetplayActivity.SUPPORTED_SYSTEMS).firstOrNull { it.id == id }
    }

    private fun updateQuickHost() {
        lifecycleScope.launch {
            val game = withContext(Dispatchers.IO) { lastGame() }
            if (game == null) {
                quickHost.visibility = android.view.View.GONE
            } else {
                quickHost.text = "⭐  Nhanh: ${game.title.take(22)}"
                quickHost.visibility = android.view.View.VISIBLE
            }
        }
    }

    private fun rememberGame(game: LocalGame) {
        prefs().edit().putInt(LAST_GAME_KEY, game.id).apply()
    }

    private fun askServer() {
        val input =
            editText("Để trống = máy chủ Mplay mặc định").apply {
                setText(server().takeIf { it != NetplayPending.DEFAULT_SERVER } ?: "")
                inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI
            }
        AlertDialog.Builder(this)
            .setTitle("Địa chỉ máy chủ")
            .setView(input)
            .setNegativeButton("Huỷ", null)
            .setPositiveButton("Lưu") { _, _ ->
                prefs().edit().putString(NetplayPending.SERVER_KEY, input.text.toString().trim()).apply()
                updateServerLine()
                loadNotice()
                refresh()
            }
            .show()
    }

    private fun refresh() {
        val address = server()
        if (address.isBlank()) {
            status.text = "Bấm \"Đổi máy chủ\" để nhập địa chỉ máy chủ"
            return
        }
        lifecycleScope.launch {
            val result = withContext(Dispatchers.IO) { runCatching { NetplaySession.listRooms(address) } }
            result.onSuccess { rooms ->
                lastRooms = rooms
                status.text = if (rooms.isEmpty()) "Chưa có phòng nào. Bấm \"Tạo phòng\" để mở phòng mới." else "${rooms.size} phòng đang mở"
                val covers =
                    withContext(Dispatchers.IO) {
                        localGames(NetplayActivity.SUPPORTED_SYSTEMS).associate {
                            it.fileName to (mplay.mstore.app.shared.covers.CustomCovers.urlFor(this@LobbyActivity, it.fileName, it.title) ?: it.cover)
                        }
                    }
                showRooms(rooms, covers)
            }.onFailure {
                status.text = "Không kết nối được máy chủ. Kiểm tra mạng. Nếu mạng vẫn tốt mà lỗi kéo dài, hãy cài lại Mplay bản mới nhất từ Mstore."
                showRooms(emptyList(), emptyMap())
            }
        }
    }

    private var lastRooms: List<NetplaySession.RoomInfo> = emptyList()

    /** "Vào phòng": type the 4-digit room number a friend gave you. */
    private fun askRoomCode() {
        val input =
            editText("Ví dụ: 1234").apply {
                inputType = InputType.TYPE_CLASS_NUMBER
            }
        AlertDialog.Builder(this)
            .setTitle("Vào phòng bằng số phòng")
            .setMessage("Nhập số phòng (4 chữ số) mà bạn bè đọc cho bạn.")
            .setView(input)
            .setNegativeButton("Huỷ", null)
            .setPositiveButton("Vào phòng") { _, _ -> joinByCode(input.text.toString().trim()) }
            .show()
    }

    private fun joinByCode(code: String) {
        if (code.isEmpty()) return
        lastRooms.firstOrNull { it.room == code }?.let {
            joinRoom(it)
            return
        }
        val address = server()
        lifecycleScope.launch {
            val rooms = withContext(Dispatchers.IO) { runCatching { NetplaySession.listRooms(address) }.getOrDefault(emptyList()) }
            val room = rooms.firstOrNull { it.room == code }
            if (room == null) {
                Toast.makeText(this@LobbyActivity, "Không thấy phòng $code (phòng đã đóng hoặc sai số)", Toast.LENGTH_LONG).show()
            } else {
                joinRoom(room)
            }
        }
    }

    /** Pill button for the top menu. */
    private fun menuButton(
        text: String,
        onClick: () -> Unit,
    ) = button(text, onClick).apply {
        textSize = 15f
        setPadding(dp(16f), dp(10f), dp(16f), dp(10f))
        layoutParams =
            LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                marginEnd = dp(8f)
            }
    }

    private fun showRooms(
        rooms: List<NetplaySession.RoomInfo>,
        covers: Map<String, String?>,
    ) {
        val focused = currentFocus
        val hadFocusInList = focused != null && focused.parent == list
        list.removeAllViews()
        rooms.forEach { room ->
            val state = if (room.playing) "Đang chơi" else "Đang chờ người chơi"
            val lock = if (room.locked) "  🔒" else ""
            val host = if (room.host.isNotBlank()) " · chủ phòng: ${room.host}" else ""
            val title = room.gameName.ifBlank { room.game }
            val row =
                LinearLayout(this).apply {
                    orientation = LinearLayout.HORIZONTAL
                    gravity = Gravity.CENTER_VERTICAL
                    isFocusable = true
                    isClickable = true
                    background = focusBackground()
                    setPadding(dp(10f), dp(8f), dp(12f), dp(8f))
                    alpha = if (room.playing) 0.6f else 1f
                    setOnClickListener { joinRoom(room) }
                    layoutParams =
                        LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                            topMargin = dp(8f)
                        }
                }
            row.addView(coverView(covers[room.game], title, 64f), LinearLayout.LayoutParams(dp(64f), dp(64f)))
            row.addView(
                TextView(this).apply {
                    text =
                        if (room.isWeb) "$title  ·  ${room.count}/${room.max} người\n$state  ·  Phòng ${room.room}$host"
                        else "$title  ·  ${room.system.uppercase()}\n$state$lock  ·  Phòng ${room.room}$host"
                    setTextColor(Color.WHITE)
                    textSize = 16f
                    setPadding(dp(12f), 0, 0, 0)
                },
                LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f),
            )
            list.addView(row)
        }
        if (hadFocusInList) list.getChildAt(0)?.requestFocus()
    }

    /** Game cover from the library (or the first letters of the title when there is none). */
    private fun coverView(
        url: String?,
        title: String,
        sizeDp: Float,
    ): android.view.View {
        val frame = android.widget.FrameLayout(this)
        frame.background =
            GradientDrawable().apply {
                cornerRadius = dp(8f).toFloat()
                setColor(Color.parseColor("#4A3A7A"))
            }
        frame.clipToOutline = true
        frame.addView(
            TextView(this).apply {
                text = title.split(" ").filter { it.isNotBlank() }.take(2).joinToString("") { it.take(1).uppercase() }
                setTextColor(Color.WHITE)
                textSize = sizeDp / 4
                typeface = Typeface.DEFAULT_BOLD
                gravity = Gravity.CENTER
            },
            android.widget.FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT),
        )
        if (!url.isNullOrBlank()) {
            val image =
                android.widget.ImageView(this).apply {
                    scaleType = android.widget.ImageView.ScaleType.CENTER_CROP
                }
            frame.addView(
                image,
                android.widget.FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT),
            )
            image.load(url) { crossfade(true) }
        }
        return frame
    }

    private fun focusBackground() =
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

    /** App-drawer style grid of games; the last game played online comes first. */
    /** Step 1 of "Tạo phòng": pick the console, then the game. */
    private fun showSystemPicker(
        games: List<LocalGame>,
        onPickGame: ((LocalGame) -> Unit)? = null,
        onPick: (List<LocalGame>) -> Unit,
    ) {
        val bySystem = games.groupBy { it.systemId }
        val systems = NetplayActivity.SYSTEM_NAMES.keys.filter { bySystem.containsKey(it) }
        val grid =
            android.widget.GridLayout(this).apply {
                columnCount = if (resources.displayMetrics.widthPixels > dp(700f)) 3 else 2
                setPadding(dp(12f), dp(8f), dp(12f), dp(8f))
            }
        // Tiles must fit the dialog width (phones in portrait are narrow).
        val available = resources.displayMetrics.widthPixels * 0.85f - dp(36f)
        val tileWidth = minOf(dp(200f), (available / grid.columnCount).toInt() - dp(12f))
        var dialog: AlertDialog? = null
        val colors =
            mapOf(
                "nes" to intArrayOf(0xFFE53935.toInt(), 0xFF8E0000.toInt()),
                "snes" to intArrayOf(0xFF7E57C2.toInt(), 0xFF3F1D8A.toInt()),
                "md" to intArrayOf(0xFF1E88E5.toInt(), 0xFF0B3C91.toInt()),
                "sms" to intArrayOf(0xFF00ACC1.toInt(), 0xFF00575F.toInt()),
                "pce" to intArrayOf(0xFFFF8F00.toInt(), 0xFFB34700.toInt()),
                "psx" to intArrayOf(0xFF78909C.toInt(), 0xFF263238.toInt()),
            )
        systems.forEach { systemId ->
            val count = bySystem[systemId]?.size ?: 0
            val tile =
                TextView(this).apply {
                    text = "${NetplayActivity.SYSTEM_NAMES[systemId]}\n$count game"
                    setTextColor(Color.WHITE)
                    textSize = if (tileWidth < dp(170f)) 14f else 16f
                    typeface = Typeface.DEFAULT_BOLD
                    gravity = Gravity.CENTER
                    setPadding(dp(8f), dp(18f), dp(8f), dp(18f))
                    isFocusable = true
                    isClickable = true
                    val base = colors[systemId] ?: intArrayOf(0xFF5E4B9C.toInt(), 0xFF2E2350.toInt())
                    background =
                        StateListDrawable().apply {
                            addState(
                                intArrayOf(android.R.attr.state_focused),
                                GradientDrawable(GradientDrawable.Orientation.TL_BR, base).apply {
                                    cornerRadius = dp(14f).toFloat()
                                    setStroke(dp(3f), Color.WHITE)
                                },
                            )
                            addState(
                                intArrayOf(),
                                GradientDrawable(GradientDrawable.Orientation.TL_BR, base).apply { cornerRadius = dp(14f).toFloat() },
                            )
                        }
                    setOnClickListener {
                        dialog?.dismiss()
                        onPick(bySystem[systemId].orEmpty())
                    }
                }
            grid.addView(
                tile,
                android.widget.GridLayout.LayoutParams().apply {
                    width = tileWidth
                    setMargins(dp(6f), dp(6f), dp(6f), dp(6f))
                },
            )
        }
        // "Game vừa chơi": the last played games, one tap to create the room.
        val recent = games.filter { it.lastPlayedAt > 0 }.sortedByDescending { it.lastPlayedAt }.take(8)
        val content = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        var firstRecent: android.view.View? = null
        if (onPickGame != null) {
            // Tips for a smooth online game.
            content.addView(
                TextView(this).apply {
                    text =
                        "📶 Mạng của cả 2 người cần ổn định (nên dùng Wi‑Fi 5GHz hoặc dây mạng).\n" +
                        "🎮 Tay cầm nên cắm dây hoặc dùng loại có cục thu 2.4G. Tay Bluetooth có thể " +
                        "làm mạng chậm, giật hoặc trễ nút."
                    setTextColor(Color.parseColor("#FFD23F"))
                    textSize = 13f
                    setPadding(dp(16f), dp(8f), dp(16f), dp(4f))
                },
            )
            // Mplay's own remote-control games can be played online too.
            content.addView(sectionLabel("Game cho điều khiển"))
            val miniRow =
                LinearLayout(this).apply {
                    orientation = LinearLayout.HORIZONTAL
                    setPadding(dp(8f), 0, dp(8f), dp(4f))
                }
            var firstMini: android.view.View? = null
            mplay.mstore.app.shared.minigame.MiniGameActivity.WEB_GAMES.forEach { web ->
                val tile =
                    LinearLayout(this).apply {
                        orientation = LinearLayout.VERTICAL
                        gravity = Gravity.CENTER_HORIZONTAL
                        isFocusable = true
                        isClickable = true
                        background = focusBackground()
                        setPadding(dp(6f), dp(6f), dp(6f), dp(6f))
                        setOnClickListener {
                            dialog?.dismiss()
                            mplay.mstore.app.shared.minigame.MiniGameActivity.launch(this@LobbyActivity, web.path + "?online=create")
                        }
                    }
                tile.addView(
                    android.widget.ImageView(this).apply {
                        scaleType = android.widget.ImageView.ScaleType.CENTER_CROP
                        setImageResource(web.cover)
                    },
                    LinearLayout.LayoutParams(dp(142f), dp(80f)),
                )
                miniRow.addView(tile)
                if (firstMini == null) firstMini = tile
            }
            content.addView(
                android.widget.HorizontalScrollView(this).apply {
                    isHorizontalScrollBarEnabled = false
                    addView(miniRow)
                },
            )
            firstRecent = firstMini
        }
        if (onPickGame != null && recent.isNotEmpty()) {
            content.addView(sectionLabel("Game vừa chơi"))
            val row =
                LinearLayout(this).apply {
                    orientation = LinearLayout.HORIZONTAL
                    setPadding(dp(8f), 0, dp(8f), dp(4f))
                }
            firstRecent = null
            recent.forEach { game ->
                val item =
                    LinearLayout(this).apply {
                        orientation = LinearLayout.VERTICAL
                        gravity = Gravity.CENTER_HORIZONTAL
                        isFocusable = true
                        isClickable = true
                        background = focusBackground()
                        setPadding(dp(6f), dp(6f), dp(6f), dp(6f))
                        setOnClickListener {
                            dialog?.dismiss()
                            onPickGame(game)
                        }
                    }
                item.addView(
                    coverView(
                        mplay.mstore.app.shared.covers.CustomCovers.urlFor(this, game.fileName, game.title) ?: game.cover,
                        game.title,
                        80f,
                    ),
                    LinearLayout.LayoutParams(dp(80f), dp(80f)),
                )
                item.addView(
                    TextView(this).apply {
                        text = game.title
                        setTextColor(Color.WHITE)
                        textSize = 12f
                        gravity = Gravity.CENTER
                        maxLines = 2
                        ellipsize = android.text.TextUtils.TruncateAt.END
                        setPadding(0, dp(4f), 0, 0)
                    },
                    LinearLayout.LayoutParams(dp(88f), ViewGroup.LayoutParams.WRAP_CONTENT),
                )
                if (firstRecent == null) firstRecent = item
                row.addView(item, LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { marginEnd = dp(6f) })
            }
            content.addView(
                android.widget.HorizontalScrollView(this).apply {
                    isHorizontalScrollBarEnabled = false
                    addView(row)
                },
            )
            content.addView(sectionLabel("Hoặc chọn hệ máy"))
        }
        content.addView(grid)
        dialog =
            AlertDialog.Builder(this)
                .setCustomTitle(
                    TextView(this).apply {
                        text = if (onPickGame != null) "CHỌN GAME" else "Bước 1: Chọn hệ máy"
                        setTextColor(Color.WHITE)
                        textSize = if (onPickGame != null) 26f else 20f
                        typeface = Typeface.DEFAULT_BOLD
                        setPadding(dp(20f), dp(16f), dp(20f), dp(4f))
                        setBackgroundColor(Color.parseColor("#17132A"))
                    },
                )
                .setView(
                    ScrollView(this).apply {
                        setBackgroundColor(Color.parseColor("#17132A"))
                        addView(content)
                    },
                )
                .setNegativeButton("Huỷ", null)
                .show()
        (firstRecent ?: grid.getChildAt(0))?.requestFocus()
        // The dialog can be narrower than guessed (car screens, tablets): fit the tiles to it.
        fitGridToDialog(grid, minCell = dp(150f), maxColumns = grid.columnCount, resizeChildren = true)
    }

    /**
     * Once the dialog is on screen, uses its real width: fewer columns if they don't fit and,
     * for [resizeChildren], tiles stretched to share the width evenly.
     */
    private fun fitGridToDialog(
        grid: android.widget.GridLayout,
        minCell: Int,
        maxColumns: Int,
        resizeChildren: Boolean,
    ) {
        grid.post {
            val container = (grid.parent as? android.view.View)?.width ?: grid.width
            val usable = container - grid.paddingLeft - grid.paddingRight
            if (usable <= 0) return@post
            val margin = dp(12f)
            val columns = (usable / (minCell + margin)).coerceIn(1, maxOf(1, maxColumns))
            val width = usable / columns - margin
            runCatching {
                // GridLayout remembers each tile's column after a layout: give every tile fresh
                // parameters first, otherwise fewer columns crash ("column indices exceed").
                for (i in 0 until grid.childCount) {
                    val child = grid.getChildAt(i)
                    val old = child.layoutParams as android.widget.GridLayout.LayoutParams
                    child.layoutParams =
                        android.widget.GridLayout.LayoutParams().apply {
                            this.width = if (resizeChildren) width else old.width
                            height = old.height
                            setMargins(old.leftMargin, old.topMargin, old.rightMargin, old.bottomMargin)
                        }
                }
                grid.columnCount = columns
                grid.requestLayout()
            }
        }
    }

    private fun sectionLabel(text: String) =
        TextView(this).apply {
            this.text = text
            setTextColor(Color.parseColor("#FFD23F"))
            textSize = 14f
            typeface = Typeface.DEFAULT_BOLD
            setPadding(dp(16f), dp(10f), dp(16f), dp(4f))
        }

    private fun showGamePicker(
        games: List<LocalGame>,
        onPick: (LocalGame) -> Unit,
    ) {
        val lastId = prefs().getInt(LAST_GAME_KEY, -1)
        val ordered = games.sortedByDescending { it.id == lastId }
        val cell = dp(120f)
        val screenWidth = resources.displayMetrics.widthPixels
        val columns = ((screenWidth * 0.85f - dp(32f)) / (cell + dp(12f))).toInt().coerceIn(2, 7)
        val grid =
            android.widget.GridLayout(this).apply {
                columnCount = columns
                setPadding(dp(12f), dp(8f), dp(12f), dp(8f))
            }
        var dialog: AlertDialog? = null
        ordered.forEach { game ->
            val item =
                LinearLayout(this).apply {
                    orientation = LinearLayout.VERTICAL
                    gravity = Gravity.CENTER_HORIZONTAL
                    isFocusable = true
                    isClickable = true
                    background = focusBackground()
                    setPadding(dp(6f), dp(6f), dp(6f), dp(6f))
                    setOnClickListener {
                        dialog?.dismiss()
                        onPick(game)
                    }
                }
            item.addView(coverView(mplay.mstore.app.shared.covers.CustomCovers.urlFor(this, game.fileName, game.title) ?: game.cover, game.title, 96f), LinearLayout.LayoutParams(dp(96f), dp(96f)))
            item.addView(
                TextView(this).apply {
                    text = if (game.id == lastId) "⭐ ${game.title}" else game.title
                    setTextColor(Color.WHITE)
                    textSize = 13f
                    gravity = Gravity.CENTER
                    maxLines = 2
                    ellipsize = android.text.TextUtils.TruncateAt.END
                    setPadding(0, dp(4f), 0, 0)
                },
                LinearLayout.LayoutParams(dp(104f), ViewGroup.LayoutParams.WRAP_CONTENT),
            )
            grid.addView(
                item,
                android.widget.GridLayout.LayoutParams().apply {
                    width = cell
                    setMargins(dp(6f), dp(6f), dp(6f), dp(6f))
                },
            )
        }
        dialog =
            AlertDialog.Builder(this)
                .setTitle("Bước 2: Chọn game")
                .setView(
                    ScrollView(this).apply {
                        setBackgroundColor(Color.parseColor("#17132A"))
                        addView(grid)
                    },
                )
                .setNegativeButton("Huỷ", null)
                .show()
        grid.getChildAt(0)?.requestFocus()
        fitGridToDialog(grid, minCell = cell, maxColumns = 12, resizeChildren = false)
    }

    /**
     * sanh.txt may use simple HTML: <b>, <i>, <u>, <big>, <small>, <font color="#FF5555">, <br>.
     * Each line of the file is also shown on its own line.
     */
    private fun noticeText(text: String): CharSequence {
        if (text.isEmpty()) return text
        val html = text.replace("\r\n", "\n").replace("\n", "<br>")
        return androidx.core.text.HtmlCompat.fromHtml(html, androidx.core.text.HtmlCompat.FROM_HTML_MODE_LEGACY)
    }

    // --- local games ---------------------------------------------------------------------

    private fun localGames(systems: Set<String>): List<LocalGame> =
        runCatching {
            val file = getDatabasePath(MplayLibDatabase.DB_NAME)
            SQLiteDatabase.openDatabase(file.path, null, SQLiteDatabase.OPEN_READONLY).use { db ->
                val placeholders = systems.joinToString(",") { "?" }
                db.rawQuery(
                    "SELECT id, title, fileName, systemId, coverFrontUrl, lastPlayedAt FROM games WHERE systemId IN ($placeholders) ORDER BY title",
                    systems.toTypedArray(),
                ).use { c ->
                    val result = mutableListOf<LocalGame>()
                    while (c.moveToNext()) {
                        result.add(
                            LocalGame(
                                c.getInt(0), c.getString(1), c.getString(2), c.getString(3), c.getString(4),
                                if (c.isNull(5)) 0L else c.getLong(5),
                            ),
                        )
                    }
                    result
                }
            }
        }.getOrDefault(emptyList())

    private fun launchGame(game: LocalGame) {
        if (mplay.mstore.app.shared.game.GameProcessLock.isHeldByAnotherProcess(applicationContext)) {
            AlertDialog.Builder(this)
                .setTitle("Đang có game khác mở")
                .setMessage("Một game khác vẫn đang chạy nền. Đóng game đó để mở ${game.title}?")
                .setNegativeButton("Huỷ", null)
                .setPositiveButton("Đóng và mở game mới") { _, _ ->
                    lifecycleScope.launch {
                        withContext(Dispatchers.IO) { closeRunningGame() }
                        startGame(game)
                    }
                }
                .show()
            return
        }
        startGame(game)
    }

    /** Ends the background game process (":game") so a new game can start. */
    private fun closeRunningGame() {
        NetplaySession.stop()
        val manager = getSystemService(Context.ACTIVITY_SERVICE) as android.app.ActivityManager
        manager.runningAppProcesses
            ?.filter { it.processName == "$packageName:game" }
            ?.forEach { android.os.Process.killProcess(it.pid) }
        repeat(30) {
            if (!mplay.mstore.app.shared.game.GameProcessLock.isHeldByAnotherProcess(applicationContext)) return
            Thread.sleep(100)
        }
    }

    private fun startGame(game: LocalGame) {
        val uri = Uri.parse("mplay://$packageName/play-game/id/${game.id}")
        runCatching { startActivity(Intent(Intent.ACTION_VIEW, uri).setPackage(packageName)) }
            .onFailure { Toast.makeText(this, "Không mở được game", Toast.LENGTH_LONG).show() }
    }

    // --- create / join -------------------------------------------------------------------

    private fun createRoom() {
        val address = server()
        if (address.isBlank()) return askServer()
        lifecycleScope.launch {
            val games = withContext(Dispatchers.IO) { localGames(NetplayActivity.SUPPORTED_SYSTEMS) }
            if (games.isEmpty()) {
                AlertDialog.Builder(this@LobbyActivity)
                    .setTitle("Chưa có game")
                    .setMessage("Máy chưa có game NES, SNES, Mega Drive, Master System, PC Engine hay PS1 nào. Hãy chép hoặc tải game về trước.")
                    .setPositiveButton("Mở trang tải game") { _, _ ->
                        mplay.mstore.app.shared.store.WebGamesActivity.launch(this@LobbyActivity)
                    }
                    .setNegativeButton("Đóng", null)
                    .show()
                return@launch
            }
            showSystemPicker(games, onPickGame = { askPasswordAndHost(address, it) }) { systemGames ->
                showGamePicker(systemGames) { askPasswordAndHost(address, it) }
            }
        }
    }

    /** Opens a room right away with game [gameId] (no password). */
    private fun hostGameNow(gameId: Int) {
        val address = server()
        lifecycleScope.launch {
            val game = withContext(Dispatchers.IO) { localGames(NetplayActivity.SUPPORTED_SYSTEMS).firstOrNull { it.id == gameId } }
            if (game == null) {
                Toast.makeText(this@LobbyActivity, "Game này chưa chơi online được", Toast.LENGTH_LONG).show()
                return@launch
            }
            rememberGame(game)
            NetplayPending.saveHost(this@LobbyActivity, address, game.fileName, game.title, game.systemId, "")
            Toast.makeText(this@LobbyActivity, "Đang mở game, phòng sẽ được tạo…", Toast.LENGTH_LONG).show()
            launchGame(game)
        }
    }

    private fun askPasswordAndHost(
        address: String,
        game: LocalGame,
    ) {
        val input = editText("Mật khẩu (bỏ trống nếu không cần)")
        AlertDialog.Builder(this)
            .setTitle("Tạo phòng: ${game.title}")
            .setMessage("Đặt mật khẩu nếu chỉ muốn người quen vào phòng.")
            .setView(input)
            .setNegativeButton("Huỷ", null)
            .setPositiveButton("Tạo phòng") { _, _ ->
                rememberGame(game)
                NetplayPending.saveHost(this, address, game.fileName, game.title, game.systemId, input.text.toString().trim())
                Toast.makeText(this, "Đang mở game, phòng sẽ được tạo…", Toast.LENGTH_LONG).show()
                launchGame(game)
            }
            .show()
    }

    private fun joinRoom(room: NetplaySession.RoomInfo) {
        if (room.isWeb) {
            if (room.playing) Toast.makeText(this, "Phòng này đã đủ người", Toast.LENGTH_SHORT).show() else room.openWeb(this)
            return
        }
        if (room.playing) {
            Toast.makeText(this, "Phòng này đang chơi, đã đủ 2 người", Toast.LENGTH_SHORT).show()
            return
        }
        val address = server()
        lifecycleScope.launch {
            val game =
                withContext(Dispatchers.IO) {
                    localGames(setOf(room.system.ifBlank { "nes" })).firstOrNull { it.fileName == room.game }
                }
            if (game == null) {
                AlertDialog.Builder(this@LobbyActivity)
                    .setTitle("Máy bạn chưa có game này")
                    .setMessage(
                        "Phòng đang chơi \"${room.gameName.ifBlank { room.game }}\" (file ${room.game}).\n\n" +
                            "Hãy chép hoặc tải đúng file game này vào máy rồi vào lại phòng.",
                    )
                    .setPositiveButton("Mở trang tải game") { _, _ ->
                        mplay.mstore.app.shared.store.WebGamesActivity.launch(this@LobbyActivity)
                    }
                    .setNegativeButton("Đóng", null)
                    .show()
                return@launch
            }
            if (room.locked) {
                val input = editText("Mật khẩu phòng")
                AlertDialog.Builder(this@LobbyActivity)
                    .setTitle("Phòng ${room.room} có mật khẩu")
                    .setView(input)
                    .setNegativeButton("Huỷ", null)
                    .setPositiveButton("Vào phòng") { _, _ ->
                        rememberGame(game)
                        NetplayPending.saveJoin(this@LobbyActivity, address, room.room, game.fileName, input.text.toString().trim())
                        launchGame(game)
                    }
                    .show()
            } else {
                rememberGame(game)
                NetplayPending.saveJoin(this@LobbyActivity, address, room.room, game.fileName, "")
                launchGame(game)
            }
        }
    }

    // --- small UI helpers ---------------------------------------------------------------

    private fun dp(value: Float): Int = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, value, resources.displayMetrics).toInt()

    private fun editText(hint: String) =
        EditText(this).apply {
            this.hint = hint
            setSingleLine()
            imeOptions = EditorInfo.IME_ACTION_DONE or EditorInfo.IME_FLAG_NO_EXTRACT_UI
        }

    private fun button(
        text: String,
        onClick: () -> Unit,
    ) = TextView(this).apply {
        this.text = text
        gravity = Gravity.CENTER
        setTextColor(Color.WHITE)
        textSize = 16f
        typeface = Typeface.DEFAULT_BOLD
        isFocusable = true
        isClickable = true
        setPadding(dp(14f), dp(12f), dp(14f), dp(12f))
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

    override fun onResume() {
        super.onResume()
        if (::quickHost.isInitialized) updateQuickHost()
    }

    companion object {
        private const val LAST_GAME_KEY = "mplay_netplay_last_game_id"

        const val EXTRA_JOIN_ROOM = "mplay_join_room"
        const val EXTRA_CREATE_ROOM = "mplay_create_room"
        const val EXTRA_CREATE_GAME_ID = "mplay_create_game_id"

        /** Creates a room with this game right away (home screen "Chơi online"). */
        fun launchHost(
            context: Context,
            gameId: Int,
        ) {
            val intent = Intent(context, LobbyActivity::class.java).putExtra(EXTRA_CREATE_GAME_ID, gameId)
            if (context !is android.app.Activity) intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(intent)
        }

        /** Opens the lobby straight on "Tạo phòng" (used by the TV home). */
        fun launchCreate(context: Context) {
            val intent = Intent(context, LobbyActivity::class.java).putExtra(EXTRA_CREATE_ROOM, true)
            if (context !is android.app.Activity) intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(intent)
        }

        /** Opens the lobby and joins room [code] (used by the room tiles on the TV home). */
        fun launchJoin(
            context: Context,
            code: String,
        ) {
            val intent = Intent(context, LobbyActivity::class.java).putExtra(EXTRA_JOIN_ROOM, code)
            if (context !is android.app.Activity) intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(intent)
        }

        fun launch(context: Context) {
            val intent = Intent(context, LobbyActivity::class.java)
            if (context !is android.app.Activity) intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(intent)
        }
    }
}
