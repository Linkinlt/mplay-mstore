package mplay.mstore.app.tv.search

import android.content.Context
import android.database.Cursor
import android.graphics.Color
import android.graphics.Outline
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.text.Editable
import android.text.TextUtils
import android.text.TextWatcher
import android.view.Gravity
import android.view.KeyEvent
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.view.ViewOutlineProvider
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputMethodManager
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.graphics.ColorUtils
import androidx.fragment.app.Fragment
import androidx.lifecycle.lifecycleScope
import androidx.recyclerview.widget.DiffUtil
import androidx.recyclerview.widget.GridLayoutManager
import androidx.recyclerview.widget.ListAdapter
import androidx.recyclerview.widget.RecyclerView
import androidx.sqlite.db.SimpleSQLiteQuery
import coil.imageLoader
import coil.load
import dagger.android.support.AndroidSupportInjection
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import mplay.mstore.R
import mplay.mstore.app.shared.GameContextMenuListener
import mplay.mstore.app.shared.GameInteractor
import mplay.mstore.lib.library.GameSystem
import mplay.mstore.lib.library.db.MplayLibDatabase
import mplay.mstore.lib.library.db.entity.Game
import mplay.mstore.lib.library.metaSystemID
import javax.inject.Inject

/**
 * Mplay search: the keyboard opens at once and results appear while typing. Any part of the
 * name or file name matches ("con" finds "Contra"). With an empty box all games are listed.
 */
class TVSearchFragment : Fragment() {
    @Inject
    lateinit var mplaylibDb: MplayLibDatabase

    @Inject
    lateinit var gameInteractor: GameInteractor

    private lateinit var input: EditText
    private lateinit var info: TextView
    private lateinit var grid: RecyclerView
    private val adapter = ResultAdapter()
    private val handler = Handler(Looper.getMainLooper())
    private var pendingSearch: Runnable? = null
    private var keyboardShown = false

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
        root.addView(
            ImageView(context).apply {
                scaleType = ImageView.ScaleType.CENTER_CROP
                setImageResource(R.drawable.mplay_home_bg)
            },
            FrameLayout.LayoutParams(MATCH, MATCH),
        )
        root.addView(View(context).apply { setBackgroundColor(0xB30B0915.toInt()) }, FrameLayout.LayoutParams(MATCH, MATCH))

        val page =
            LinearLayout(context).apply {
                orientation = LinearLayout.VERTICAL
                setPadding(dp(40), dp(20), dp(40), 0)
            }
        root.addView(page, FrameLayout.LayoutParams(MATCH, MATCH))

        input =
            EditText(context).apply {
                hint = "🔍  Gõ tên game (ví dụ: contra, mario…)"
                setHintTextColor(Color.parseColor("#9C94C0"))
                setTextColor(Color.WHITE)
                textSize = 18f
                setSingleLine()
                setPadding(dp(20), dp(12), dp(20), dp(12))
                background =
                    android.graphics.drawable.StateListDrawable().apply {
                        addState(
                            intArrayOf(android.R.attr.state_focused),
                            GradientDrawable().apply {
                                setColor(0x33FFFFFF)
                                cornerRadius = dp(26).toFloat()
                                setStroke(dp(2), Color.WHITE)
                            },
                        )
                        addState(
                            intArrayOf(),
                            GradientDrawable().apply {
                                setColor(0x26FFFFFF)
                                cornerRadius = dp(26).toFloat()
                            },
                        )
                    }
                imeOptions = EditorInfo.IME_ACTION_SEARCH or EditorInfo.IME_FLAG_NO_EXTRACT_UI
                setOnEditorActionListener { _, _, _ ->
                    runSearch(text.toString())
                    hideKeyboard()
                    grid.post { grid.getChildAt(0)?.requestFocus() }
                    true
                }
                setOnClickListener { showKeyboard() }
                addTextChangedListener(
                    object : TextWatcher {
                        override fun beforeTextChanged(
                            s: CharSequence?,
                            start: Int,
                            count: Int,
                            after: Int,
                        ) {}

                        override fun onTextChanged(
                            s: CharSequence?,
                            start: Int,
                            before: Int,
                            count: Int,
                        ) {}

                        override fun afterTextChanged(s: Editable?) {
                            pendingSearch?.let { handler.removeCallbacks(it) }
                            val text = s?.toString().orEmpty()
                            pendingSearch = Runnable { runSearch(text) }.also { handler.postDelayed(it, 250) }
                        }
                    },
                )
            }
        page.addView(input, LinearLayout.LayoutParams(MATCH, WRAP))

        info =
            TextView(context).apply {
                setTextColor(Color.parseColor("#D0C8F0"))
                textSize = 14f
                setPadding(dp(6), dp(12), 0, dp(4))
            }
        page.addView(info)

        grid =
            RecyclerView(context).apply {
                val columns = ((resources.displayMetrics.widthPixels - dp(80)) / dp(150)).coerceIn(2, 8)
                layoutManager = GridLayoutManager(context, columns)
                adapter = this@TVSearchFragment.adapter
                clipToPadding = false
                setPadding(0, dp(8), 0, dp(24))
                itemAnimator = null
            }
        page.addView(grid, LinearLayout.LayoutParams(MATCH, 0, 1f))
        return root
    }

    override fun onViewCreated(
        view: View,
        savedInstanceState: Bundle?,
    ) {
        super.onViewCreated(view, savedInstanceState)
        runSearch("")
    }

    override fun onResume() {
        super.onResume()
        if (keyboardShown) return
        keyboardShown = true
        input.requestFocus()
        input.postDelayed({ if (isResumed) showKeyboard() }, 250)
    }

    override fun onDestroyView() {
        pendingSearch?.let { handler.removeCallbacks(it) }
        super.onDestroyView()
    }

    private fun showKeyboard() {
        input.requestFocus()
        val imm = requireContext().getSystemService(Context.INPUT_METHOD_SERVICE) as InputMethodManager
        imm.showSoftInput(input, InputMethodManager.SHOW_IMPLICIT)
    }

    private fun hideKeyboard() {
        val imm = requireContext().getSystemService(Context.INPUT_METHOD_SERVICE) as InputMethodManager
        imm.hideSoftInputFromWindow(input.windowToken, 0)
    }

    private fun runSearch(text: String) {
        viewLifecycleOwnerLiveData.value ?: return
        viewLifecycleOwner.lifecycleScope.launch {
            val games = withContext(Dispatchers.IO) { runCatching { query(text) }.getOrDefault(emptyList()) }
            if (input.text.toString() != text) return@launch // the user kept typing
            adapter.submitList(games)
            info.text =
                when {
                    text.isBlank() -> "Tất cả game (${games.size})"
                    games.isEmpty() -> "Không tìm thấy game nào có chữ \"${text.trim()}\""
                    else -> "Tìm thấy ${games.size} game"
                }
        }
    }

    /** Every word typed must appear somewhere in the game name or the file name. */
    private fun query(text: String): List<Game> {
        val words = text.trim().split(Regex("\\s+")).filter { it.isNotEmpty() }.take(5)
        val where =
            if (words.isEmpty()) {
                "1"
            } else {
                words.joinToString(" AND ") { "(title LIKE ? ESCAPE '\\' OR fileName LIKE ? ESCAPE '\\')" }
            }
        val args =
            words.flatMap { word ->
                val like = "%" + word.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
                listOf(like, like)
            }
        val sql = "SELECT * FROM games WHERE $where ORDER BY title COLLATE NOCASE LIMIT 300"
        return mplaylibDb.openHelper.readableDatabase.query(SimpleSQLiteQuery(sql, args.toTypedArray())).use { c ->
            val result = mutableListOf<Game>()
            while (c.moveToNext()) result.add(c.toGame())
            result
        }
    }

    private fun Cursor.toGame(): Game {
        fun col(name: String) = getColumnIndexOrThrow(name)

        fun strOrNull(name: String) = col(name).let { if (isNull(it)) null else getString(it) }
        return Game(
            id = getInt(col("id")),
            fileName = getString(col("fileName")),
            fileUri = getString(col("fileUri")),
            title = getString(col("title")),
            systemId = getString(col("systemId")),
            developer = strOrNull("developer"),
            coverFrontUrl = strOrNull("coverFrontUrl"),
            lastIndexedAt = getLong(col("lastIndexedAt")),
            lastPlayedAt = col("lastPlayedAt").let { if (isNull(it)) null else getLong(it) },
            isFavorite = getInt(col("isFavorite")) != 0,
        )
    }

    /** Box-art card with the name under it. */
    private inner class ResultAdapter : ListAdapter<Game, ResultAdapter.Holder>(GAME_DIFF) {
        inner class Holder(
            val item: LinearLayout,
            val cover: FrameLayout,
            val image: ImageView,
            val placeholder: ImageView,
            val title: TextView,
        ) : RecyclerView.ViewHolder(item)

        override fun onCreateViewHolder(
            parent: ViewGroup,
            viewType: Int,
        ): Holder {
            val context = parent.context
            val item =
                LinearLayout(context).apply {
                    orientation = LinearLayout.VERTICAL
                    gravity = Gravity.CENTER_HORIZONTAL
                    isFocusable = true
                    isClickable = true
                    setPadding(dp(6), dp(6), dp(6), dp(10))
                    layoutParams = RecyclerView.LayoutParams(MATCH, WRAP)
                }
            val cover =
                FrameLayout(context).apply {
                    outlineProvider =
                        object : ViewOutlineProvider() {
                            override fun getOutline(
                                view: View,
                                outline: Outline,
                            ) {
                                outline.setRoundRect(0, 0, view.width, view.height, dp(12).toFloat())
                            }
                        }
                    clipToOutline = true
                }
            val placeholder = ImageView(context).apply { alpha = 0.4f }
            cover.addView(placeholder, FrameLayout.LayoutParams(dp(64), dp(64), Gravity.CENTER))
            val image = ImageView(context).apply { scaleType = ImageView.ScaleType.CENTER_CROP }
            cover.addView(image, FrameLayout.LayoutParams(MATCH, MATCH))
            item.addView(cover, LinearLayout.LayoutParams(dp(120), dp(150)))
            val title =
                TextView(context).apply {
                    setTextColor(Color.WHITE)
                    textSize = 12f
                    gravity = Gravity.CENTER
                    maxLines = 2
                    ellipsize = TextUtils.TruncateAt.END
                    setPadding(0, dp(6), 0, 0)
                }
            item.addView(title, LinearLayout.LayoutParams(dp(130), WRAP))
            val holder = Holder(item, cover, image, placeholder, title)
            item.setOnClickListener {
                holder.bindingAdapterPosition.takeIf { it != RecyclerView.NO_POSITION }?.let {
                    gameInteractor.onGamePlay(getItem(it))
                }
            }
            item.setOnFocusChangeListener { v, hasFocus ->
                val scale = if (hasFocus) 1.08f else 1f
                v.animate().scaleX(scale).scaleY(scale).setDuration(150).start()
                cover.foreground =
                    if (hasFocus) {
                        GradientDrawable().apply {
                            cornerRadius = dp(12).toFloat()
                            setStroke(dp(3), Color.WHITE)
                        }
                    } else {
                        null
                    }
                title.typeface = if (hasFocus) Typeface.DEFAULT_BOLD else Typeface.DEFAULT
            }
            // Up from the first row goes back to the search box.
            item.setOnKeyListener { _, keyCode, event ->
                if (keyCode == KeyEvent.KEYCODE_DPAD_UP && event.action == KeyEvent.ACTION_DOWN) {
                    val position = holder.bindingAdapterPosition
                    val columns = (grid.layoutManager as GridLayoutManager).spanCount
                    if (position in 0 until columns) {
                        input.requestFocus()
                        return@setOnKeyListener true
                    }
                }
                false
            }
            return holder
        }

        override fun onBindViewHolder(
            holder: Holder,
            position: Int,
        ) {
            val game = getItem(position)
            holder.title.text = game.title
            holder.item.setOnCreateContextMenuListener(GameContextMenuListener(gameInteractor, game))
            val system = runCatching { GameSystem.findById(game.systemId).metaSystemID() }.getOrNull()
            val accent = system?.color() ?: 0xFF5E4B9C.toInt()
            holder.cover.background =
                GradientDrawable(
                    GradientDrawable.Orientation.TL_BR,
                    intArrayOf(ColorUtils.blendARGB(accent, Color.BLACK, 0.35f), ColorUtils.blendARGB(accent, Color.BLACK, 0.8f)),
                )
            holder.placeholder.setImageResource(system?.imageResId ?: R.drawable.ic_mplay_online)
            holder.placeholder.visibility = View.VISIBLE
            holder.image.setImageDrawable(null)
            val url = game.coverFrontUrl ?: return
            holder.image.load(url, holder.image.context.imageLoader) {
                listener(onSuccess = { _, _ -> holder.placeholder.visibility = View.GONE })
            }
        }
    }

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()

    companion object {
        private const val MATCH = ViewGroup.LayoutParams.MATCH_PARENT
        private const val WRAP = ViewGroup.LayoutParams.WRAP_CONTENT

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
    }

    @dagger.Module
    class Module
}
