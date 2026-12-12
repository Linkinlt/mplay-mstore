package mplay.mstore.app.tv.home

import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.Outline
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.text.TextUtils
import android.view.Gravity
import android.view.KeyEvent
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.view.ViewOutlineProvider
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.view.ViewCompat
import androidx.core.widget.NestedScrollView
import androidx.fragment.app.Fragment
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.ViewModelProvider
import androidx.navigation.fragment.findNavController
import androidx.recyclerview.widget.DiffUtil
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.ListAdapter
import androidx.recyclerview.widget.RecyclerView
import dagger.android.support.AndroidSupportInjection
import mplay.mstore.R
import mplay.mstore.app.shared.GameContextMenuListener
import mplay.mstore.app.shared.GameInteractor
import mplay.mstore.app.shared.library.LibraryIndexScheduler
import mplay.mstore.app.shared.covers.CoverUtils
import mplay.mstore.app.shared.covers.CustomCovers
import mplay.mstore.app.shared.library.GameQueries
import mplay.mstore.app.shared.library.MultiplayerGames
import mplay.mstore.app.shared.netplay.LobbyActivity
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.launch
import mplay.mstore.app.shared.netplay.NetplayPending
import mplay.mstore.app.shared.netplay.NetplaySession
import mplay.mstore.lib.preferences.SharedPreferencesHelper
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import mplay.mstore.app.shared.savesync.SaveSyncWork
import mplay.mstore.app.shared.settings.StorageFrameworkPickerLauncher
import mplay.mstore.app.shared.settings.StorageScanHelper
import mplay.mstore.app.shared.store.GuideActivity
import mplay.mstore.app.shared.store.WebGamesActivity
import mplay.mstore.app.shared.systems.MetaSystemInfo
import mplay.mstore.app.tv.folderpicker.TVFolderPickerLauncher
import mplay.mstore.app.tv.settings.TVSettingsActivity
import mplay.mstore.app.tv.shared.TVHelper
import mplay.mstore.common.coroutines.launchOnState
import mplay.mstore.lib.library.GameSystem
import mplay.mstore.lib.library.metaSystemID
import androidx.core.graphics.ColorUtils
import mplay.mstore.lib.library.db.MplayLibDatabase
import mplay.mstore.lib.library.db.entity.Game
import mplay.mstore.lib.savesync.SaveSyncManager
import javax.inject.Inject

/**
 * Mplay TV home: tab bar on top (Chơi online / Gần đây / Hệ thống / Cài đặt), a blurred picture
 * of the focused game behind everything, big "Chơi gần đây" cards with a "Chơi tiếp" chip,
 * console tiles, settings tiles and a hint bar for the gamepad buttons at the bottom.
 */
class TVHomeFragment : Fragment() {
    @Inject
    lateinit var mplaylibDb: MplayLibDatabase

    @Inject
    lateinit var gameInteractor: GameInteractor

    @Inject
    lateinit var saveSyncManager: SaveSyncManager

    private lateinit var background: ImageView
    private lateinit var scroll: NestedScrollView
    private lateinit var tabsRow: LinearLayout

    private lateinit var roomSection: LinearLayout
    private lateinit var roomList: RecyclerView
    private val roomAdapter = RoomAdapter()

    private lateinit var recentSection: LinearLayout
    private lateinit var favoriteSection: LinearLayout
    private lateinit var systemSection: LinearLayout
    private lateinit var settingSection: LinearLayout
    private lateinit var emptyText: TextView

    private lateinit var recentList: RecyclerView
    private lateinit var favoriteList: RecyclerView
    private lateinit var systemList: RecyclerView
    private lateinit var settingList: RecyclerView

    private val recentAdapter = GameCardAdapter()
    private val multiAdapter = GameCardAdapter()
    private lateinit var multiSection: LinearLayout
    private lateinit var multiList: RecyclerView
    private var multiKey = ""
    private val favoriteAdapter = GameCardAdapter()
    private val systemAdapter = SystemAdapter()
    private val settingAdapter = SettingAdapter()

    private var backgroundGameId = -1
    private var initialFocusDone = false

    override fun onAttach(context: Context) {
        AndroidSupportInjection.inject(this)
        super.onAttach(context)
    }

    override fun onCreateView(
        inflater: LayoutInflater,
        container: ViewGroup?,
        savedInstanceState: Bundle?,
    ): View {
        val context = requireContext()
        val root = FrameLayout(context)
        root.setBackgroundColor(Color.parseColor("#0B0915"))

        // Blurred picture of the focused game: a tiny bitmap stretched to full screen.
        background =
            ImageView(context).apply {
                scaleType = ImageView.ScaleType.CENTER_CROP
                setImageResource(R.drawable.mplay_home_bg)
            }
        root.addView(background, FrameLayout.LayoutParams(MATCH, MATCH))
        root.addView(
            View(context).apply {
                background =
                    GradientDrawable(
                        GradientDrawable.Orientation.TOP_BOTTOM,
                        intArrayOf(0x660B0915, 0x990B0915.toInt(), 0xE60B0915.toInt()),
                    )
            },
            FrameLayout.LayoutParams(MATCH, MATCH),
        )

        val page = LinearLayout(context).apply { orientation = LinearLayout.VERTICAL }
        root.addView(page, FrameLayout.LayoutParams(MATCH, MATCH))

        page.addView(buildTopBar(context), LinearLayout.LayoutParams(MATCH, WRAP))

        scroll =
            NestedScrollView(context).apply {
                isFillViewport = true
                isVerticalScrollBarEnabled = false
                clipToPadding = false
            }
        val content =
            LinearLayout(context).apply {
                orientation = LinearLayout.VERTICAL
                setPadding(0, 0, 0, dp(16))
            }
        scroll.addView(content, FrameLayout.LayoutParams(MATCH, WRAP))
        page.addView(scroll, LinearLayout.LayoutParams(MATCH, 0, 1f))

        // Open online rooms, refreshed every few seconds while the home screen is shown.
        // "Chơi online" on top: name, create/join/refresh buttons, the newest rooms, "Xem thêm".
        roomList = horizontalList(context, roomAdapter)
        roomSection = buildOnlineSection(context)
        content.addView(roomSection)

        recentList = horizontalList(context, recentAdapter)
        recentSection = section(context, "Chơi gần đây", recentList)
        content.addView(recentSection)

        content.addView(buildMiniGamesSection(context))

        multiList = horizontalList(context, multiAdapter)
        multiSection = section(context, "👥 Chơi 2 người", multiList)
        multiSection.visibility = View.GONE // row removed from the page (kept for later use)

        favoriteList = horizontalList(context, favoriteAdapter)
        favoriteSection = section(context, "Yêu thích", favoriteList)
        content.addView(favoriteSection)

        systemList = horizontalList(context, systemAdapter)
        systemSection = section(context, "🕹 Game tay cầm", systemList)
        content.addView(systemSection)

        emptyText =
            TextView(context).apply {
                text = "Máy chưa có game nào.\nVào mục \"Tải game\" hoặc \"Quét game trên máy\" ở dưới để thêm game."
                setTextColor(Color.parseColor("#D0C8F0"))
                setTextSize(android.util.TypedValue.COMPLEX_UNIT_DIP, 16f)
                setPadding(side + dp(8), dp(24), side + dp(8), dp(8))
                visibility = View.GONE
            }
        content.addView(emptyText)

        settingList = horizontalList(context, settingAdapter)
        settingSection = section(context, "Cài đặt", settingList)
        content.addView(settingSection)

        recentSection.visibility = View.GONE
        favoriteSection.visibility = View.GONE
        systemAdapter.submitList(systemTiles(emptyList()))

        // Button hints only make sense with a remote or gamepad, not on a touch screen alone.
        if (hasRemoteOrGamepad(context)) page.addView(buildHintBar(context), LinearLayout.LayoutParams(MATCH, WRAP))

        // Gamepad shortcuts: X = search, Y = settings (A selects and B goes back by themselves).
        ViewCompat.addOnUnhandledKeyEventListener(root) { _, event ->
            val action =
                when (event.keyCode) {
                    KeyEvent.KEYCODE_BUTTON_X, KeyEvent.KEYCODE_SEARCH -> ::openSearch
                    KeyEvent.KEYCODE_BUTTON_Y, KeyEvent.KEYCODE_MENU -> ::launchTVSettings
                    else -> null
                } ?: return@addOnUnhandledKeyEventListener false
            if (event.action == KeyEvent.ACTION_DOWN && event.repeatCount == 0) action()
            true
        }
        return root
    }

    override fun onResume() {
        super.onResume()
        if (::nameButton.isInitialized) updateNameButton()
        CustomCovers.onChanged = {
            recentAdapter.notifyDataSetChanged()
            multiAdapter.notifyDataSetChanged()
            favoriteAdapter.notifyDataSetChanged()
        }
    }

    override fun onPause() {
        CustomCovers.onChanged = null
        super.onPause()
    }

    override fun onViewCreated(
        view: View,
        savedInstanceState: Bundle?,
    ) {
        super.onViewCreated(view, savedInstanceState)
        settingAdapter.submitList(buildSettingsRowItems(indexInProgress = false, scanInProgress = false, moreFavorites = false))

        val factory = TVHomeViewModel.Factory(mplaylibDb, requireContext().applicationContext)
        val homeViewModel = ViewModelProvider(this, factory)[TVHomeViewModel::class.java]

        launchOnState(Lifecycle.State.RESUMED) {
            homeViewModel.getViewStates()
                .collect { update(it) }
        }

        launchOnState(Lifecycle.State.RESUMED) {
            while (true) {
                refreshRooms()
                delay(ROOMS_REFRESH_MS)
            }
        }
    }

    /** Games for 2 players or more in the library: last played first. */
    private fun loadMultiplayerGames() {
        val appContext = requireContext().applicationContext
        viewLifecycleOwner.lifecycleScope.launch {
            val games =
                withContext(Dispatchers.IO) {
                    runCatching {
                        GameQueries.query(
                            mplaylibDb,
                            "SELECT * FROM games ORDER BY lastPlayedAt IS NULL, lastPlayedAt DESC, title COLLATE NOCASE",
                        ).filter { MultiplayerGames.isMultiplayer(appContext, it.title) }
                            .take(30)
                    }.getOrDefault(emptyList())
                }
            multiAdapter.submitList(games)
            multiSection.visibility = if (games.isEmpty()) View.GONE else View.VISIBLE
        }
    }

    private lateinit var nameButton: TextView

    private fun buildOnlineSection(context: Context): LinearLayout {
        val sectionView =
            LinearLayout(context).apply { orientation = LinearLayout.VERTICAL }
        sectionView.addView(
            TextView(context).apply {
                text = "🎮 Chơi online"
                setTextColor(Color.WHITE)
                setTextSize(android.util.TypedValue.COMPLEX_UNIT_DIP, 16f)
                typeface = Typeface.DEFAULT_BOLD
                setPadding(side + dp(8), dp(8), side + dp(8), 0)
            },
        )
        val buttons =
            LinearLayout(context).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
                setPadding(side + dp(4), dp(8), side, dp(2))
            }
        nameButton = pill(context, "") { askPlayerName() }
        buttons.addView(nameButton)
        buttons.addView(pill(context, "➕ Tạo phòng") { LobbyActivity.launchCreate(requireContext()) })
        buttons.addView(pill(context, "⟳ Làm mới") { viewLifecycleOwner.lifecycleScope.launch { refreshRooms() } })
        sectionView.addView(
            android.widget.HorizontalScrollView(context).apply {
                isHorizontalScrollBarEnabled = false
                clipToPadding = false
                addView(buttons)
            },
        )
        sectionView.addView(roomList, LinearLayout.LayoutParams(MATCH, WRAP))
        updateNameButton()
        roomAdapter.submitList(listOf(EMPTY_ROOM, MORE_ROOMS))
        return sectionView
    }

    private fun pill(
        context: Context,
        label: String,
        onClick: () -> Unit,
    ): TextView =
        TextView(context).apply {
            text = label
            setTextSize(android.util.TypedValue.COMPLEX_UNIT_DIP, 14f)
            setTextColor(Color.WHITE)
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setPadding(dp(16), dp(8), dp(16), dp(8))
            isFocusable = true
            isClickable = true
            background =
                android.graphics.drawable.StateListDrawable().apply {
                    val active = rounded(Color.WHITE, dp(18).toFloat())
                    addState(intArrayOf(android.R.attr.state_pressed), active)
                    addState(intArrayOf(android.R.attr.state_focused), active)
                    addState(intArrayOf(), rounded(0x33FFFFFF, dp(18).toFloat()))
                }
            setOnFocusChangeListener { _, hasFocus -> setTextColor(if (hasFocus) Color.parseColor("#1A1430") else Color.WHITE) }
            setOnClickListener { onClick() }
            layoutParams =
                LinearLayout.LayoutParams(WRAP, WRAP).apply { marginStart = dp(8) }
        }

    private fun playerPrefs() = SharedPreferencesHelper.getSharedPreferences(requireContext())

    private fun updateNameButton() {
        val saved = playerPrefs().getString(NetplayPending.PLAYER_NAME_KEY, null)
        nameButton.text = if (saved.isNullOrBlank()) "👋 Chào bạn! Đặt tên" else "👋 Chào, $saved"
    }

    private fun askPlayerName() {
        val input =
            android.widget.EditText(requireContext()).apply {
                hint = "Ví dụ: Tùng Sơn La"
                setSingleLine()
                setText(playerPrefs().getString(NetplayPending.PLAYER_NAME_KEY, "") ?: "")
                imeOptions = android.view.inputmethod.EditorInfo.IME_FLAG_NO_EXTRACT_UI
            }
        android.app.AlertDialog.Builder(requireContext())
            .setTitle("Tên chơi online")
            .setMessage("Tên này hiện ở phòng chờ và cho người chơi cùng thấy.")
            .setView(input)
            .setNegativeButton("Huỷ", null)
            .setPositiveButton("Lưu") { _, _ ->
                val name = input.text.toString().trim().take(24)
                if (name.isNotEmpty()) playerPrefs().edit().putString(NetplayPending.PLAYER_NAME_KEY, name).apply()
                updateNameButton()
            }
            .show()
    }

    /** Recent / favourite game: continue, start again, or open an online room with it. */
    private fun askHowToPlay(game: Game) {
        val options = mutableListOf<Pair<String, () -> Unit>>()
        val autoRoom =
            NetplayPending.autoRoomEnabled(requireContext()) &&
                game.systemId in mplay.mstore.app.shared.netplay.NetplayActivity.SUPPORTED_SYSTEMS
        if (game.lastPlayedAt != null) {
            options += "▶  Chơi tiếp" to { gameInteractor.onGameContinue(game) }
            options += "⟲  Chơi lại từ đầu" to { gameInteractor.onGameRestart(game) }
        } else {
            options += "▶  Chơi" to { gameInteractor.onGameRestart(game) }
        }
        if (!autoRoom && game.systemId in mplay.mstore.app.shared.netplay.NetplayActivity.SUPPORTED_SYSTEMS) {
            options += "🎮  Chơi online (tạo phòng)" to { LobbyActivity.launchHost(requireContext(), game.id) }
        }
        android.app.AlertDialog.Builder(requireContext())
            .setTitle(game.title)
            .setItems(options.map { it.first }.toTypedArray()) { _, which -> options[which].second() }
            .setNegativeButton("Huỷ", null)
            .show()
    }

    /** One tiny request to the Mplay server; shows the rooms still waiting for a player. */
    private suspend fun refreshRooms() {
        val appContext = requireContext().applicationContext
        val rooms =
            withContext(Dispatchers.IO) {
                runCatching {
                    val server = NetplayPending.serverAddress(SharedPreferencesHelper.getSharedPreferences(appContext))
                    NetplaySession.listRooms(server).filter { !it.playing }
                }.getOrDefault(emptyList())
            }
        val shown = rooms.take(4).ifEmpty { listOf(EMPTY_ROOM) }
        roomAdapter.submitList(shown + MORE_ROOMS)
    }

    private fun update(state: TVHomeViewModel.HomeViewState) {
        // The same game can be in the library twice (copied to two folders): show it once.
        val viewState =
            state.copy(
                recentGames = state.recentGames.distinctBy { it.systemId to it.title.lowercase() },
                favoritesGames = state.favoritesGames.distinctBy { it.systemId to it.title.lowercase() },
            )
        val favorites = viewState.favoritesGames.take(TVHomeViewModel.CAROUSEL_MAX_ITEMS)
        recentAdapter.submitList(viewState.recentGames)
        favoriteAdapter.submitList(favorites)
        lastSystems = viewState.metaSystems
        systemAdapter.submitList(systemTiles(viewState.metaSystems))
        settingAdapter.submitList(
            buildSettingsRowItems(
                viewState.indexInProgress,
                viewState.scanInProgress,
                viewState.favoritesGames.size > TVHomeViewModel.CAROUSEL_MAX_ITEMS,
            ),
        )

        recentSection.visibility = if (viewState.recentGames.isEmpty()) View.GONE else View.VISIBLE
        favoriteSection.visibility = if (favorites.isEmpty()) View.GONE else View.VISIBLE
        // Always shown: consoles without games are dimmed and explain how to get games.
        systemSection.visibility = View.VISIBLE
        emptyText.visibility = View.GONE


        if (backgroundGameId == -1) {
            (viewState.recentGames.firstOrNull() ?: favorites.firstOrNull())?.let { showBackground(it) }
        }

        if (!initialFocusDone) {
            initialFocusDone = true
            view?.post {
                val target =
                    when {
                        viewState.recentGames.isNotEmpty() -> recentList
                        favorites.isNotEmpty() -> favoriteList
                        else -> tabsRow
                    }
                focusFirst(target)
            }
        }
    }

    // ======================================================================================
    // Top bar and hint bar

    private fun buildTopBar(context: Context): View {
        val bar =
            LinearLayout(context).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
                setPadding(side, dp(14), side, dp(2))
            }
        tabsRow =
            LinearLayout(context).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
                setPadding(dp(6), dp(4), dp(6), dp(4))
                background = rounded(0x26FFFFFF, dp(22).toFloat())
            }
        tabsRow.addView(tab(context, "🔍", ::openSearch))
        tabsRow.addView(tab(context, "Chơi online") { jumpTo(roomSection, roomList) })
        tabsRow.addView(tab(context, "Gần đây") { jumpTo(recentSection, recentList) })
        tabsRow.addView(tab(context, "Game tay cầm") { jumpTo(systemSection, systemList) })
        tabsRow.addView(tab(context, "Tải game") { WebGamesActivity.launch(requireContext()) })
        tabsRow.addView(tab(context, "Cài đặt") { jumpTo(settingSection, settingList) })
        // The tab bar scrolls sideways when the screen is narrow (phones held upright).
        bar.addView(
            android.widget.HorizontalScrollView(context).apply {
                isHorizontalScrollBarEnabled = false
                addView(tabsRow)
            },
            LinearLayout.LayoutParams(0, WRAP, 1f),
        )
        if (!compact) {
            bar.addView(
                TextView(context).apply {
                    text = "Mplay"
                    setTextColor(Color.WHITE)
                    setTextSize(android.util.TypedValue.COMPLEX_UNIT_DIP, 20f)
                    typeface = Typeface.DEFAULT_BOLD
                    setPadding(dp(16), 0, 0, 0)
                },
            )
        }
        return bar
    }

    private fun tab(
        context: Context,
        label: String,
        onClick: () -> Unit,
    ): TextView =
        TextView(context).apply {
            text = label
            setTextSize(android.util.TypedValue.COMPLEX_UNIT_DIP, 14f)
            setTextColor(Color.parseColor("#E6E1F5"))
            gravity = Gravity.CENTER
            setPadding(dp(14), dp(6), dp(14), dp(6))
            isFocusable = true
            isClickable = true
            background = selector(rounded(Color.WHITE, dp(18).toFloat()), null)
            setOnFocusChangeListener { _, hasFocus ->
                setTextColor(if (hasFocus) Color.parseColor("#1A1430") else Color.parseColor("#E6E1F5"))
                typeface = if (hasFocus) Typeface.DEFAULT_BOLD else Typeface.DEFAULT
            }
            setOnClickListener { onClick() }
        }

    private fun buildHintBar(context: Context): View {
        val bar =
            LinearLayout(context).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
                setPadding(side, dp(4), side, dp(10))
            }
        listOf(
            Triple("A", "Chọn", 0xFF4CD964.toInt()),
            Triple("B", "Quay lại", 0xFFFF5A5F.toInt()),
            Triple("X", "Tìm kiếm", 0xFF4DA3FF.toInt()),
            Triple("Y", "Cài đặt", 0xFFFFC93C.toInt()),
        ).forEach { (button, label, color) ->
            bar.addView(
                TextView(context).apply {
                    text = button
                    setTextColor(color)
                    setTextSize(android.util.TypedValue.COMPLEX_UNIT_DIP, 11f)
                    typeface = Typeface.DEFAULT_BOLD
                    gravity = Gravity.CENTER
                    background =
                        GradientDrawable().apply {
                            shape = GradientDrawable.OVAL
                            setStroke(dp(2), color)
                        }
                },
                LinearLayout.LayoutParams(dp(20), dp(20)).apply { marginEnd = dp(6) },
            )
            bar.addView(
                TextView(context).apply {
                    text = label
                    setTextColor(Color.parseColor("#D0C8F0"))
                    setTextSize(android.util.TypedValue.COMPLEX_UNIT_DIP, 13f)
                },
                LinearLayout.LayoutParams(WRAP, WRAP).apply { marginEnd = dp(26) },
            )
        }
        return bar
    }

    // ======================================================================================
    // Sections

    private var lastSystems: List<MetaSystemInfo> = emptyList()

    /** The three everyday consoles always come first (dimmed without games), then the others, then "+". */
    private fun systemTiles(present: List<MetaSystemInfo>): List<MetaSystemInfo> {
        val counts = present.associate { it.metaSystem to it.count }
        val main = MAIN_SYSTEMS.map { MetaSystemInfo(it, counts[it] ?: 0) }
        val others = present.filter { it.metaSystem !in MAIN_SYSTEMS }
        return main + others + MetaSystemInfo(mplay.mstore.lib.library.MetaSystemID.NES, -1)
    }

    private fun systemLabel(
        system: mplay.mstore.lib.library.MetaSystemID,
        context: Context,
    ): String =
        when (system) {
            mplay.mstore.lib.library.MetaSystemID.NES -> "Game 4 nút"
            mplay.mstore.lib.library.MetaSystemID.GENESIS -> "Game 6 nút"
            mplay.mstore.lib.library.MetaSystemID.PSX -> "PS1"
            else -> context.getString(system.titleResId)
        }

    private fun openSystem(system: mplay.mstore.lib.library.MetaSystemID) {
        val count = lastSystems.firstOrNull { it.metaSystem == system }?.count ?: 0
        if (count == 0) {
            noGamesDialog(systemLabel(system, requireContext()))
            return
        }
        findNavController().navigate(TVHomeFragmentDirections.actionNavigationSystemsToNavigationGames(system.name))
    }

    /** Same message as online play: no game yet, with a shortcut to "Tải game". */
    private fun noGamesDialog(name: String) {
        android.app.AlertDialog.Builder(requireContext())
            .setTitle("Máy bạn chưa có game $name")
            .setMessage("Bấm \"Tải game\" để tìm và tải game về máy. Tải xong game tự hiện ở đây.")
            .setPositiveButton("Tải game") { _, _ -> WebGamesActivity.launch(requireContext()) }
            .setNegativeButton("Đã hiểu", null)
            .show()
    }

    /** "+": all consoles Mplay plays, with how many games this device has for each. */
    private fun showSupportedSystems() {
        val context = requireContext()
        val counts = lastSystems.associate { it.metaSystem to it.count }
        val systems = mplay.mstore.lib.library.MetaSystemID.values().toList()
        val names =
            systems.map {
                val n = counts[it] ?: 0
                systemLabel(it, context).let { label ->
                    val full = context.getString(it.titleResId)
                    (if (label != full) "$label ($full)" else label) + if (n > 0) "  ·  $n game" else "  ·  chưa có"
                }
            }
        android.app.AlertDialog.Builder(context)
            .setTitle("Máy Mplay chơi được")
            .setItems(names.toTypedArray()) { _, which -> openSystem(systems[which]) }
            .setNegativeButton("Đóng", null)
            .show()
    }

    /** "Khu game": Mplay's own games (web games from the Mplay server), remote and touch. */
    private fun buildMiniGamesSection(context: Context): LinearLayout {
        // icon, name, path on the Mplay server ("" = coming soon), cover picture (0 = none)
        data class MiniGame(val icon: String, val name: String, val path: String, val cover: Int)
        val games =
            mplay.mstore.app.shared.minigame.MiniGameActivity.WEB_GAMES.map { MiniGame("🎮", it.name, it.path, it.cover) } +
                // Coming soon (dimmed until it is on the Mplay server).
                listOf(MiniGame("🧩", "Xếp hình", "", 0))
        val row =
            LinearLayout(context).apply {
                orientation = LinearLayout.HORIZONTAL
                setPadding(side, dp(8), side, dp(8))
                clipChildren = false
                clipToPadding = false
            }
        games.forEach { game ->
            val (icon, name, path, cover) = game
            val card = focusCard(context, sz(212), sz(119))
            card.background =
                GradientDrawable(
                    GradientDrawable.Orientation.TL_BR,
                    intArrayOf(0xFFE0533D.toInt(), 0xFF8E1F2C.toInt()),
                ).apply { cornerRadius = dp(14).toFloat() }
            if (cover != 0) {
                card.addView(
                    ImageView(context).apply {
                        scaleType = ImageView.ScaleType.CENTER_CROP
                        setImageResource(cover)
                    },
                    FrameLayout.LayoutParams(MATCH, MATCH),
                )
            } else {
                val line =
                    LinearLayout(context).apply {
                        orientation = LinearLayout.HORIZONTAL
                        gravity = Gravity.CENTER_VERTICAL
                        setPadding(dp(14), 0, dp(10), 0)
                    }
                line.addView(
                    TextView(context).apply {
                        text = icon
                        setTextSize(android.util.TypedValue.COMPLEX_UNIT_DIP, 30f)
                        setTextColor(Color.WHITE)
                    },
                )
                line.addView(
                    TextView(context).apply {
                        text = if (path.isEmpty()) "$name\nSắp có" else name
                        setTextColor(Color.WHITE)
                        setTextSize(android.util.TypedValue.COMPLEX_UNIT_DIP, 14f)
                        typeface = Typeface.DEFAULT_BOLD
                        setPadding(dp(10), 0, 0, 0)
                    },
                )
                card.addView(line, FrameLayout.LayoutParams(MATCH, MATCH))
            }
            if (path.isEmpty()) card.alpha = 0.45f
            card.setOnClickListener {
                if (path.isEmpty()) {
                    android.app.AlertDialog.Builder(requireContext())
                        .setTitle("$name: sắp có")
                        .setMessage("Game này Mplay đang làm, có bản mới là chơi được ngay.")
                        .setPositiveButton("Đã hiểu", null)
                        .show()
                } else {
                    // Like the emulator games: open a room right away, play the computer while waiting.
                    val auto = mplay.mstore.app.shared.netplay.NetplayPending.autoRoomEnabled(requireContext())
                    mplay.mstore.app.shared.minigame.MiniGameActivity.launch(requireContext(), if (auto) "$path?online=create" else path)
                }
            }
            card.onFocusChangeListener = View.OnFocusChangeListener { v, hasFocus -> animateFocus(v, hasFocus) }
            row.addView(card, LinearLayout.LayoutParams(sz(212), sz(119)).apply { marginEnd = dp(16) })
        }
        return LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            addView(
                TextView(context).apply {
                    text = "🎮 Game cho điều khiển"
                    setTextColor(Color.WHITE)
                    setTextSize(android.util.TypedValue.COMPLEX_UNIT_DIP, 16f)
                    typeface = Typeface.DEFAULT_BOLD
                    setPadding(side + dp(8), dp(8), side + dp(8), 0)
                },
            )
            // Phones: the row is wider than the screen, so it must scroll sideways.
            addView(
                android.widget.HorizontalScrollView(context).apply {
                    isHorizontalScrollBarEnabled = false
                    clipChildren = false
                    clipToPadding = false
                    isFillViewport = false
                    addView(row, ViewGroup.LayoutParams(WRAP, WRAP))
                },
                LinearLayout.LayoutParams(MATCH, WRAP),
            )
        }
    }

    private fun section(
        context: Context,
        title: String,
        list: RecyclerView,
    ): LinearLayout =
        LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            addView(
                TextView(context).apply {
                    text = title
                    setTextColor(Color.WHITE)
                    setTextSize(android.util.TypedValue.COMPLEX_UNIT_DIP, 16f)
                    typeface = Typeface.DEFAULT_BOLD
                    setPadding(side + dp(8), dp(8), side + dp(8), 0)
                },
            )
            addView(list, LinearLayout.LayoutParams(MATCH, WRAP))
        }

    private fun horizontalList(
        context: Context,
        adapter: RecyclerView.Adapter<*>,
    ): RecyclerView =
        RecyclerView(context).apply {
            layoutManager = LinearLayoutManager(context, LinearLayoutManager.HORIZONTAL, false)
            this.adapter = adapter
            clipToPadding = false
            clipChildren = false
            setPadding(side, dp(8), side, dp(8))
            itemAnimator = null
            isFocusable = false
            descendantFocusability = ViewGroup.FOCUS_AFTER_DESCENDANTS
        }

    private fun jumpTo(
        section: View,
        list: RecyclerView,
    ) {
        if (section.visibility != View.VISIBLE) return
        scroll.smoothScrollTo(0, section.top)
        focusFirst(list)
    }

    private fun focusFirst(target: ViewGroup) {
        if (target is RecyclerView) {
            target.scrollToPosition(0)
            target.post { target.getChildAt(0)?.requestFocus() }
        } else {
            target.getChildAt(1)?.requestFocus() ?: target.requestFocus()
        }
    }

    private fun showBackground(game: Game) {
        if (game.id == backgroundGameId) return
        backgroundGameId = game.id
        // A tiny picture stretched to the whole screen looks blurred.
        CoverUtils.loadFirstWorking(
            background,
            CoverUtils.allCoverUrls(requireContext(), game, wide = true),
            null,
            smallSize = 64,
            onAllFailed = { showDefaultBackground() },
            onSuccess = { background.alpha = 0.6f },
        )
    }

    /** Games without a picture: Mplay's own neon background. */
    private fun showDefaultBackground() {
        background.alpha = 1f
        background.setImageResource(R.drawable.mplay_home_bg)
    }

    // ======================================================================================
    // Cards

    /** Big 16:9 card: screenshot of the game (box art if there is none), title and "Chơi tiếp". */
    private inner class GameCardAdapter : ListAdapter<Game, GameCardAdapter.Holder>(GAME_DIFF) {
        inner class Holder(
            val card: FrameLayout,
            val image: ImageView,
            val placeholder: ImageView,
            val title: TextView,
            val chip: TextView,
        ) : RecyclerView.ViewHolder(card)

        override fun onCreateViewHolder(
            parent: ViewGroup,
            viewType: Int,
        ): Holder {
            val context = parent.context
            val card = focusCard(context, sz(212), sz(119))
            val placeholder =
                ImageView(context).apply {
                    scaleType = ImageView.ScaleType.FIT_CENTER
                    alpha = 0.35f
                }
            card.addView(
                placeholder,
                FrameLayout.LayoutParams(dp(72), dp(72), Gravity.CENTER).apply { bottomMargin = dp(14) },
            )
            val image = ImageView(context).apply { scaleType = ImageView.ScaleType.CENTER_CROP }
            card.addView(image, FrameLayout.LayoutParams(MATCH, MATCH))
            card.addView(
                View(context).apply {
                    background =
                        GradientDrawable(
                            GradientDrawable.Orientation.TOP_BOTTOM,
                            intArrayOf(0x00000000, 0x00000000, 0xCC000000.toInt()),
                        )
                },
                FrameLayout.LayoutParams(MATCH, MATCH),
            )
            val title =
                TextView(context).apply {
                    setTextColor(Color.WHITE)
                    setTextSize(android.util.TypedValue.COMPLEX_UNIT_DIP, 14f)
                    typeface = Typeface.DEFAULT_BOLD
                    maxLines = 1
                    ellipsize = TextUtils.TruncateAt.END
                    setShadowLayer(4f, 0f, 1f, Color.BLACK)
                }
            card.addView(
                title,
                FrameLayout.LayoutParams(MATCH, WRAP, Gravity.BOTTOM).apply {
                    setMargins(dp(12), 0, dp(12), dp(10))
                },
            )
            val chip =
                TextView(context).apply {
                    text = "▶ Chơi tiếp"
                    setTextColor(Color.WHITE)
                    setTextSize(android.util.TypedValue.COMPLEX_UNIT_DIP, 12f)
                    typeface = Typeface.DEFAULT_BOLD
                    setPadding(dp(10), dp(4), dp(10), dp(4))
                    background = rounded(0xCC3A3550.toInt(), dp(12).toFloat())
                    visibility = View.GONE
                }
            card.addView(
                chip,
                FrameLayout.LayoutParams(WRAP, WRAP, Gravity.BOTTOM or Gravity.START).apply {
                    setMargins(dp(10), 0, 0, dp(34))
                },
            )
            val holder = Holder(card, image, placeholder, title, chip)
            card.setOnClickListener {
                holder.bindingAdapterPosition.takeIf { it != RecyclerView.NO_POSITION }?.let {
                    askHowToPlay(getItem(it))
                }
            }
            card.onFocusChangeListener =
                View.OnFocusChangeListener { v, hasFocus ->
                    animateFocus(v, hasFocus)
                    chip.visibility = if (hasFocus) View.VISIBLE else View.GONE
                    if (hasFocus) {
                        holder.bindingAdapterPosition.takeIf { it != RecyclerView.NO_POSITION }?.let {
                            showBackground(getItem(it))
                        }
                    }
                }
            return holder
        }

        override fun onBindViewHolder(
            holder: Holder,
            position: Int,
        ) {
            val game = getItem(position)
            holder.title.text = game.title
            holder.card.setOnCreateContextMenuListener(GameContextMenuListener(gameInteractor, game))
            // Until (or unless) a picture loads: a dark card in the console's colour with its icon.
            val system = runCatching { GameSystem.findById(game.systemId).metaSystemID() }.getOrNull()
            val accent = system?.color() ?: 0xFF5E4B9C.toInt()
            holder.card.background =
                GradientDrawable(
                    GradientDrawable.Orientation.TL_BR,
                    intArrayOf(ColorUtils.blendARGB(accent, Color.BLACK, 0.35f), ColorUtils.blendARGB(accent, Color.BLACK, 0.8f)),
                ).apply { cornerRadius = dp(14).toFloat() }
            holder.placeholder.setImageResource(system?.imageResId ?: R.drawable.ic_mplay_online)
            holder.placeholder.visibility = View.VISIBLE
            holder.image.setImageDrawable(null)
            CoverUtils.loadFirstWorking(
                holder.image,
                CoverUtils.allCoverUrls(holder.image.context, game, wide = true),
                null,
                onAllFailed = {},
                onSuccess = { holder.placeholder.visibility = View.GONE },
            )
        }
    }

    /** Console tile: console picture on a glass card tinted with the console's colour. */
    private inner class SystemAdapter : ListAdapter<MetaSystemInfo, SystemAdapter.Holder>(SYSTEM_DIFF) {
        inner class Holder(
            val card: FrameLayout,
            val image: ImageView,
            val name: TextView,
            val count: TextView,
        ) : RecyclerView.ViewHolder(card)

        override fun onCreateViewHolder(
            parent: ViewGroup,
            viewType: Int,
        ): Holder {
            val context = parent.context
            val card = focusCard(context, sz(128), sz(96))
            val column =
                LinearLayout(context).apply {
                    orientation = LinearLayout.VERTICAL
                    gravity = Gravity.CENTER
                    setPadding(dp(6), dp(6), dp(6), dp(6))
                }
            val image = ImageView(context).apply { scaleType = ImageView.ScaleType.FIT_CENTER }
            column.addView(image, LinearLayout.LayoutParams(dp(52), dp(38)))
            val name =
                TextView(context).apply {
                    setTextColor(Color.WHITE)
                    setTextSize(android.util.TypedValue.COMPLEX_UNIT_DIP, 12f)
                    typeface = Typeface.DEFAULT_BOLD
                    gravity = Gravity.CENTER
                    maxLines = 1
                    ellipsize = TextUtils.TruncateAt.END
                    setPadding(0, dp(5), 0, 0)
                }
            column.addView(name, LinearLayout.LayoutParams(MATCH, WRAP))
            val count =
                TextView(context).apply {
                    setTextColor(Color.parseColor("#B8B0D8"))
                    setTextSize(android.util.TypedValue.COMPLEX_UNIT_DIP, 11f)
                    gravity = Gravity.CENTER
                }
            column.addView(count, LinearLayout.LayoutParams(MATCH, WRAP))
            card.addView(column, FrameLayout.LayoutParams(MATCH, MATCH))
            val holder = Holder(card, image, name, count)
            card.setOnClickListener {
                holder.bindingAdapterPosition.takeIf { it != RecyclerView.NO_POSITION }?.let {
                    val info = getItem(it)
                    when {
                        info.count < 0 -> showSupportedSystems()
                        else -> openSystem(info.metaSystem)
                    }
                }
            }
            card.onFocusChangeListener = View.OnFocusChangeListener { v, hasFocus -> animateFocus(v, hasFocus) }
            return holder
        }

        override fun onBindViewHolder(
            holder: Holder,
            position: Int,
        ) {
            val info = getItem(position)
            if (info.count < 0) {
                // "+": every console Mplay can play.
                holder.card.alpha = 1f
                holder.card.background =
                    rounded(0x1FFFFFFF, dp(14).toFloat()).apply { setStroke(dp(2), 0x55FFFFFF) }
                holder.image.setImageDrawable(null)
                holder.name.text = "＋  Thêm hệ máy"
                holder.count.text = "Máy Mplay chơi được"
                return
            }
            holder.card.alpha = if (info.count == 0) 0.45f else 1f
            val accent = info.metaSystem.color()
            holder.card.background =
                GradientDrawable(
                    GradientDrawable.Orientation.TOP_BOTTOM,
                    intArrayOf(ColorUtils.setAlphaComponent(accent, 0x66), 0x33FFFFFF),
                ).apply {
                    cornerRadius = dp(14).toFloat()
                    setStroke(dp(1), 0x33FFFFFF)
                }
            holder.image.setImageResource(info.metaSystem.imageResId)
            holder.name.text = systemLabel(info.metaSystem, holder.card.context)
            holder.count.text = if (info.count == 0) "Chưa có game" else "${info.count} game"
        }
    }

    /** Settings tiles: glass card, icon in a coloured circle, name centred below. */
    private inner class SettingAdapter : ListAdapter<TVSetting, SettingAdapter.Holder>(SETTING_DIFF) {
        inner class Holder(val card: FrameLayout, val icon: ImageView, val label: TextView) :
            RecyclerView.ViewHolder(card)

        override fun onCreateViewHolder(
            parent: ViewGroup,
            viewType: Int,
        ): Holder {
            val context = parent.context
            val card = focusCard(context, sz(112), sz(84))
            card.background =
                rounded(0x26FFFFFF, dp(14).toFloat()).apply { setStroke(dp(1), 0x33FFFFFF) }
            val column =
                LinearLayout(context).apply {
                    orientation = LinearLayout.VERTICAL
                    gravity = Gravity.CENTER
                    setPadding(dp(6), dp(6), dp(6), dp(6))
                }
            val icon =
                ImageView(context).apply {
                    scaleType = ImageView.ScaleType.CENTER_INSIDE
                    setPadding(dp(9), dp(9), dp(9), dp(9))
                }
            column.addView(icon, LinearLayout.LayoutParams(dp(40), dp(40)))
            val label =
                TextView(context).apply {
                    setTextColor(Color.WHITE)
                    setTextSize(android.util.TypedValue.COMPLEX_UNIT_DIP, 11f)
                    typeface = Typeface.DEFAULT_BOLD
                    gravity = Gravity.CENTER
                    maxLines = 2
                    ellipsize = TextUtils.TruncateAt.END
                    setPadding(0, dp(5), 0, 0)
                }
            column.addView(label, LinearLayout.LayoutParams(MATCH, WRAP))
            card.addView(column, FrameLayout.LayoutParams(MATCH, MATCH))
            val holder = Holder(card, icon, label)
            card.setOnClickListener {
                holder.bindingAdapterPosition.takeIf { it != RecyclerView.NO_POSITION }?.let {
                    val item = getItem(it)
                    if (item.enabled) onSettingClicked(item.type)
                }
            }
            card.onFocusChangeListener = View.OnFocusChangeListener { v, hasFocus -> animateFocus(v, hasFocus) }
            return holder
        }

        override fun onBindViewHolder(
            holder: Holder,
            position: Int,
        ) {
            val item = getItem(position)
            val (top, bottom) = item.type.colors
            holder.icon.background =
                GradientDrawable(GradientDrawable.Orientation.TL_BR, intArrayOf(top.toInt(), bottom.toInt())).apply {
                    shape = GradientDrawable.OVAL
                }
            holder.icon.setImageResource(item.type.icon)
            holder.label.text = holder.card.context.getString(item.type.text)
            holder.card.alpha = if (item.enabled) 1f else 0.5f
        }
    }

    /** Room tile: game, console, host name; a lock when it has a password. */
    private inner class RoomAdapter : ListAdapter<NetplaySession.RoomInfo, RoomAdapter.Holder>(ROOM_DIFF) {
        inner class Holder(val card: FrameLayout, val title: TextView, val detail: TextView) :
            RecyclerView.ViewHolder(card)

        override fun onCreateViewHolder(
            parent: ViewGroup,
            viewType: Int,
        ): Holder {
            val context = parent.context
            val card = focusCard(context, sz(200), sz(80))
            val column =
                LinearLayout(context).apply {
                    orientation = LinearLayout.VERTICAL
                    gravity = Gravity.CENTER_VERTICAL
                    setPadding(dp(14), dp(8), dp(14), dp(8))
                }
            val title =
                TextView(context).apply {
                    setTextColor(Color.WHITE)
                    setTextSize(android.util.TypedValue.COMPLEX_UNIT_DIP, 15f)
                    typeface = Typeface.DEFAULT_BOLD
                    maxLines = 1
                    ellipsize = TextUtils.TruncateAt.END
                }
            column.addView(title)
            val detail =
                TextView(context).apply {
                    setTextColor(Color.parseColor("#E0D8FF"))
                    setTextSize(android.util.TypedValue.COMPLEX_UNIT_DIP, 12f)
                    maxLines = 2
                    ellipsize = TextUtils.TruncateAt.END
                    setPadding(0, dp(4), 0, 0)
                }
            column.addView(detail)
            card.addView(column, FrameLayout.LayoutParams(MATCH, MATCH))
            val holder = Holder(card, title, detail)
            card.setOnClickListener {
                holder.bindingAdapterPosition.takeIf { it != RecyclerView.NO_POSITION }?.let {
                    when (val room = getItem(it)) {
                        MORE_ROOMS -> LobbyActivity.launch(requireContext())
                        EMPTY_ROOM -> LobbyActivity.launchCreate(requireContext())
                        else -> if (room.isWeb) room.openWeb(requireContext()) else LobbyActivity.launchJoin(requireContext(), room.room)
                    }
                }
            }
            card.onFocusChangeListener = View.OnFocusChangeListener { v, hasFocus -> animateFocus(v, hasFocus) }
            return holder
        }

        override fun onBindViewHolder(
            holder: Holder,
            position: Int,
        ) {
            val room = getItem(position)
            if (room == MORE_ROOMS || room == EMPTY_ROOM) {
                val more = room == MORE_ROOMS
                holder.card.background = rounded(0x26FFFFFF, dp(14).toFloat()).apply { setStroke(dp(1), 0x55FFFFFF) }
                holder.title.text = if (more) "Xem thêm ›" else "Chưa có phòng nào"
                holder.detail.text = if (more) "Tất cả phòng, mật khẩu, máy chủ" else "Bấm để tạo phòng mới"
                return
            }
            holder.card.background =
                GradientDrawable(
                    GradientDrawable.Orientation.TL_BR,
                    intArrayOf(0xFF7C4DFF.toInt(), 0xFF3A1F8C.toInt()),
                ).apply { cornerRadius = dp(14).toFloat() }
            val lock = if (room.locked) "🔒 " else ""
            holder.title.text = lock + room.gameName.ifBlank { room.game }
            val host = room.host.ifBlank { "?" }
            holder.detail.text =
                if (room.isWeb) "🎮 ${room.count}/${room.max} người · Phòng ${room.room}\nChủ phòng: $host"
                else "${room.system.uppercase()} · Phòng ${room.room}\nChủ phòng: $host"
        }
    }

    private fun focusCard(
        context: Context,
        width: Int,
        height: Int,
    ): FrameLayout =
        FrameLayout(context).apply {
            layoutParams =
                RecyclerView.LayoutParams(width, height).apply {
                    setMargins(dp(8), 0, dp(8), 0)
                }
            isFocusable = true
            isClickable = true
            background = rounded(0x33FFFFFF, dp(14).toFloat())
            foreground =
                android.graphics.drawable.StateListDrawable().apply {
                    addState(intArrayOf(android.R.attr.state_pressed), strokeOnly())
                    addState(intArrayOf(android.R.attr.state_focused), strokeOnly())
                    addState(intArrayOf(), android.graphics.drawable.ColorDrawable(Color.TRANSPARENT))
                }
            outlineProvider =
                object : ViewOutlineProvider() {
                    override fun getOutline(
                        view: View,
                        outline: Outline,
                    ) {
                        outline.setRoundRect(0, 0, view.width, view.height, dp(14).toFloat())
                    }
                }
            clipToOutline = true
        }

    private fun animateFocus(
        view: View,
        hasFocus: Boolean,
    ) {
        val scale = if (hasFocus) 1.08f else 1f
        view.animate().scaleX(scale).scaleY(scale).setDuration(150).start()
        ViewCompat.setElevation(view, if (hasFocus) dp(8).toFloat() else 0f)
    }

    // ======================================================================================
    // Actions

    private fun onSettingClicked(type: TVSettingType) {
        when (type) {
            TVSettingType.STOP_RESCAN ->
                LibraryIndexScheduler.cancelLibrarySync(requireContext().applicationContext)
            TVSettingType.RESCAN ->
                LibraryIndexScheduler.scheduleLibrarySync(requireContext().applicationContext)
            TVSettingType.CHOOSE_DIRECTORY ->
                if (!StorageScanHelper.scanNow(requireActivity())) launchFolderPicker()
            TVSettingType.SETTINGS -> launchTVSettings()
            TVSettingType.ONLINE -> LobbyActivity.launch(requireContext())
            TVSettingType.WEB_GAMES -> WebGamesActivity.launch(requireContext())
            TVSettingType.GUIDE -> GuideActivity.launch(requireContext())
            TVSettingType.SHOW_ALL_FAVORITES -> launchFavorites()
            TVSettingType.SAVE_SYNC -> SaveSyncWork.enqueueManualWork(requireContext().applicationContext)
        }
    }

    private fun buildSettingsRowItems(
        indexInProgress: Boolean,
        scanInProgress: Boolean,
        moreFavorites: Boolean,
    ): List<TVSetting> {
        return mutableListOf<TVSetting>().apply {
            add(TVSetting(TVSettingType.WEB_GAMES, true))
            add(TVSetting(TVSettingType.CHOOSE_DIRECTORY, !indexInProgress))
            if (moreFavorites) add(TVSetting(TVSettingType.SHOW_ALL_FAVORITES, true))
            if (saveSyncManager.isSupported() && saveSyncManager.isConfigured()) {
                add(TVSetting(TVSettingType.SAVE_SYNC, !indexInProgress))
            }
            if (scanInProgress) {
                add(TVSetting(TVSettingType.STOP_RESCAN, true))
            } else {
                add(TVSetting(TVSettingType.RESCAN, !indexInProgress))
            }
            add(TVSetting(TVSettingType.SETTINGS, !indexInProgress))
            add(TVSetting(TVSettingType.GUIDE, true))
        }
    }

    private fun openSearch() {
        if (findNavController().currentDestination?.id == R.id.navigation_home) {
            findNavController().navigate(R.id.navigation_search)
        }
    }

    private fun launchFolderPicker() {
        if (TVHelper.isSAFSupported(requireContext())) {
            StorageFrameworkPickerLauncher.pickFolder(requireContext())
        } else {
            TVFolderPickerLauncher.pickFolder(requireContext())
        }
    }

    private fun launchTVSettings() {
        startActivity(Intent(requireContext(), TVSettingsActivity::class.java))
    }

    private fun launchFavorites() {
        findNavController().navigate(R.id.navigation_favorites)
    }

    // ======================================================================================
    // Small helpers

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()

    /** Narrow screen (phone held upright): smaller cards and side margins. */
    private val compact get() = resources.configuration.screenWidthDp < 600

    private val side get() = if (compact) dp(12) else dp(40)

    /** Card sizes: full on TVs and landscape tablets/phones, 85 % on narrow screens. */
    private fun sz(value: Int): Int = dp(if (compact) (value * 0.85f).toInt() else value)

    private fun hasRemoteOrGamepad(context: Context): Boolean {
        if (mplay.mstore.app.tv.shared.TVHelper.isTVScreen(context)) return true
        return android.view.InputDevice.getDeviceIds().any { id ->
            val sources = android.view.InputDevice.getDevice(id)?.sources ?: 0
            sources and android.view.InputDevice.SOURCE_GAMEPAD == android.view.InputDevice.SOURCE_GAMEPAD
        }
    }

    private fun rounded(
        color: Int,
        radius: Float,
    ) = GradientDrawable().apply {
        setColor(color)
        cornerRadius = radius
    }

    private fun strokeOnly() =
        GradientDrawable().apply {
            setColor(Color.TRANSPARENT)
            cornerRadius = dp(14).toFloat()
            setStroke(dp(3), Color.WHITE)
        }

    private fun selector(
        focused: android.graphics.drawable.Drawable,
        normal: android.graphics.drawable.Drawable?,
    ) = android.graphics.drawable.StateListDrawable().apply {
        addState(intArrayOf(android.R.attr.state_pressed), focused)
        addState(intArrayOf(android.R.attr.state_focused), focused)
        addState(intArrayOf(), normal ?: android.graphics.drawable.ColorDrawable(Color.TRANSPARENT))
    }

    companion object {
        private const val MATCH = ViewGroup.LayoutParams.MATCH_PARENT
        private const val WRAP = ViewGroup.LayoutParams.WRAP_CONTENT

        /** libretro keeps screenshots next to the box art: wide pictures for the big cards. */
        fun snapUrl(coverUrl: String) = coverUrl.replace("/Named_Boxarts/", "/Named_Snaps/")

        private const val ROOMS_REFRESH_MS = 8000L

        /** Pseudo rooms for the "Chưa có phòng" and "Xem thêm" tiles. */
        private val EMPTY_ROOM = NetplaySession.RoomInfo("__empty__", "", "", "", "", false, false)
        private val MORE_ROOMS = NetplaySession.RoomInfo("__more__", "", "", "", "", false, false)

        private val ROOM_DIFF =
            object : DiffUtil.ItemCallback<NetplaySession.RoomInfo>() {
                override fun areItemsTheSame(
                    oldItem: NetplaySession.RoomInfo,
                    newItem: NetplaySession.RoomInfo,
                ) = oldItem.room == newItem.room

                override fun areContentsTheSame(
                    oldItem: NetplaySession.RoomInfo,
                    newItem: NetplaySession.RoomInfo,
                ) = oldItem == newItem
            }

        private val GAME_DIFF =
            object : DiffUtil.ItemCallback<Game>() {
                override fun areItemsTheSame(
                    oldItem: Game,
                    newItem: Game,
                ) = oldItem.id == newItem.id

                override fun areContentsTheSame(
                    oldItem: Game,
                    newItem: Game,
                ) = oldItem == newItem
            }

        private val MAIN_SYSTEMS =
            listOf(
                mplay.mstore.lib.library.MetaSystemID.NES,
                mplay.mstore.lib.library.MetaSystemID.GENESIS,
                mplay.mstore.lib.library.MetaSystemID.PSX,
            )

        private val SYSTEM_DIFF =
            object : DiffUtil.ItemCallback<MetaSystemInfo>() {
                override fun areItemsTheSame(
                    oldItem: MetaSystemInfo,
                    newItem: MetaSystemInfo,
                ) = oldItem.metaSystem == newItem.metaSystem && (oldItem.count < 0) == (newItem.count < 0)

                override fun areContentsTheSame(
                    oldItem: MetaSystemInfo,
                    newItem: MetaSystemInfo,
                ) = oldItem == newItem
            }

        private val SETTING_DIFF =
            object : DiffUtil.ItemCallback<TVSetting>() {
                override fun areItemsTheSame(
                    oldItem: TVSetting,
                    newItem: TVSetting,
                ) = oldItem.type == newItem.type

                override fun areContentsTheSame(
                    oldItem: TVSetting,
                    newItem: TVSetting,
                ) = oldItem == newItem
            }
    }

    @dagger.Module
    class Module
}
