package mplay.mstore.app.shared.store

import mplay.mstore.app.shared.padContentForSystemBars
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.StateListDrawable
import android.os.Bundle
import android.util.TypedValue
import android.view.ViewGroup
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import mplay.mstore.lib.preferences.SharedPreferencesHelper
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

/**
 * Mplay: "Thông báo & hướng dẫn". Notices and how-to guides read from news.json in the
 * mplay-games repository, so they can be updated without a new app version. The last
 * copy is kept for offline use, and a built-in guide is shown when nothing was loaded yet.
 */
class GuideActivity : AppCompatActivity() {
    data class Item(val title: String, val date: String, val body: String)

    private lateinit var list: LinearLayout
    private lateinit var status: TextView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val root =
            LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                setBackgroundColor(Color.parseColor("#17132A"))
                setPadding(dp(24f), dp(16f), dp(24f), dp(16f))
            }
        root.addView(
            TextView(this).apply {
                text = "Thông báo & hướng dẫn"
                setTextColor(Color.WHITE)
                textSize = 24f
                typeface = Typeface.DEFAULT_BOLD
            },
        )
        status =
            TextView(this).apply {
                setTextColor(Color.parseColor("#C9C2E6"))
                textSize = 14f
                setPadding(0, dp(4f), 0, dp(10f))
                text = "Đang cập nhật…"
            }
        root.addView(status)
        list = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        root.addView(ScrollView(this).apply { addView(list) }, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))
        setContentView(root)
        padContentForSystemBars()

        val cached = SharedPreferencesHelper.getSharedPreferences(this).getString(CACHE_KEY, null)
        show(cached?.let { runCatching { parse(it) }.getOrNull() } ?: BUILT_IN)

        lifecycleScope.launch {
            val text = withContext(Dispatchers.IO) { runCatching { download(NEWS_URL) }.getOrNull() }
            val items = text?.let { runCatching { parse(it) }.getOrNull() }
            if (items != null && items.isNotEmpty()) {
                SharedPreferencesHelper.getSharedPreferences(this@GuideActivity).edit().putString(CACHE_KEY, text).apply()
                show(items)
                status.text = "Đã cập nhật mới nhất"
            } else {
                status.text = "Không có mạng: đang xem bản đã lưu"
            }
        }
    }

    private fun dp(value: Float): Int = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, value, resources.displayMetrics).toInt()

    private fun cardBackground(): StateListDrawable {
        fun shape(
            color: String,
            stroke: String,
        ) = GradientDrawable().apply {
            cornerRadius = dp(12f).toFloat()
            setColor(Color.parseColor(color))
            setStroke(dp(2f), Color.parseColor(stroke))
        }
        return StateListDrawable().apply {
            addState(intArrayOf(android.R.attr.state_focused), shape("#2F2752", "#FFD23F"))
            addState(intArrayOf(), shape("#2A2440", "#3A3358"))
        }
    }

    private fun show(items: List<Item>) {
        list.removeAllViews()
        items.forEach { item ->
            // Focusable cards, so a TV remote can scroll through them one by one.
            val card =
                TextView(this).apply {
                    val date = if (item.date.isNotBlank()) "   ·   ${item.date}" else ""
                    text = "${item.title}$date\n\n${item.body}"
                    setTextColor(Color.WHITE)
                    textSize = 16f
                    setLineSpacing(0f, 1.15f)
                    background = cardBackground()
                    isFocusable = true
                    setPadding(dp(18f), dp(14f), dp(18f), dp(14f))
                }
            list.addView(
                card,
                LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { bottomMargin = dp(10f) },
            )
        }
        list.getChildAt(0)?.requestFocus()
    }

    private fun parse(text: String): List<Item> {
        val array = JSONObject(text).getJSONArray("items")
        return (0 until array.length()).map {
            val o = array.getJSONObject(it)
            Item(o.optString("title"), o.optString("date"), o.optString("body"))
        }.filter { it.title.isNotBlank() || it.body.isNotBlank() }
    }

    private fun download(url: String): String {
        val connection = URL(url).openConnection() as HttpURLConnection
        connection.connectTimeout = 10000
        connection.readTimeout = 15000
        connection.useCaches = false
        return connection.inputStream.use { it.readBytes().toString(Charsets.UTF_8) }
    }

    companion object {
        private const val NEWS_URL = "https://raw.githubusercontent.com/Linkinlt/mplay-games/main/news.json"
        private const val CACHE_KEY = "mplay_news_cache"

        private val BUILT_IN =
            listOf(
                Item(
                    "Bắt đầu",
                    "",
                    "Mplay tự tìm game có trong máy: bộ nhớ trong, USB, thẻ nhớ. Chỉ cần chép game vào máy, mở Mplay là game hiện ra.",
                ),
                Item(
                    "Menu trong game",
                    "",
                    "Bấm L3 + R3 (hai cần analog) để mở menu: lưu / tải game, cài nút tay cầm, Auto A/B, cài đặt của máy.",
                ),
            )

        fun launch(context: Context) {
            val intent = Intent(context, GuideActivity::class.java)
            if (context !is android.app.Activity) intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(intent)
        }
    }
}
