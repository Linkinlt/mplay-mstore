package mplay.mstore.app.shared.minigame

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.speech.tts.TextToSpeech
import android.view.KeyEvent
import android.view.View
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebView
import android.webkit.WebViewClient
import mplay.mstore.app.shared.netplay.NetplayPending
import mplay.mstore.lib.preferences.SharedPreferencesHelper
import java.util.Locale

/**
 * Mplay "Khu game": a web game from the Mplay server (Cờ tướng…) on the whole screen.
 * Arrows / OK / Back of the remote or gamepad go to the game; touch works too.
 */
class MiniGameActivity : Activity() {
    private lateinit var web: WebView
    private var tts: TextToSpeech? = null
    private var ttsReady = false
    @Volatile private var ttsInfo = "Chưa mở giọng đọc"

    /**
     * Lets web games read text aloud with the device's own text-to-speech (Google TTS on most TVs):
     * window.MplayTTS.speak("Ba cộng hai bằng mấy?"). Each sentence starts after a short silence, so weak
     * TVs that wake their audio slowly don't swallow the first word.
     */
    inner class TtsBridge {
        @JavascriptInterface
        fun available(): Boolean = ttsReady

        @JavascriptInterface
        fun speak(text: String) {
            val t = tts ?: return
            if (!ttsReady) return
            runOnUiThread {
                val p = android.os.Bundle()
                p.putInt(TextToSpeech.Engine.KEY_PARAM_STREAM, android.media.AudioManager.STREAM_MUSIC)
                t.playSilentUtterance(450, TextToSpeech.QUEUE_FLUSH, "mplay_pad")
                t.speak(text.take(300), TextToSpeech.QUEUE_ADD, p, "mplay_say")
            }
        }

        @JavascriptInterface
        fun speaking(): Boolean = tts?.isSpeaking == true

        // what the device's speech engine is doing, for the in-game voice test
        @JavascriptInterface
        fun info(): String = ttsInfo

        @JavascriptInterface
        fun stop() {
            runOnUiThread { tts?.stop() }
        }
    }

    private fun startTts(useDefault: Boolean = false) {
        try {
            // Google's engine speaks Vietnamese; many TV boxes default to another engine that does not
            val google = "com.google.android.tts"
            val hasGoogle =
                try {
                    packageManager.getPackageInfo(google, 0)
                    true
                } catch (e: Exception) {
                    false
                }
            val engine = if (hasGoogle && !useDefault) google else null
            ttsInfo = "Đang mở giọng đọc…"
            tts =
                TextToSpeech(this, { status ->
                    val t = tts
                    if (status == TextToSpeech.SUCCESS && t != null) {
                        val r = t.setLanguage(Locale("vi", "VN"))
                        val viOk = r != TextToSpeech.LANG_MISSING_DATA && r != TextToSpeech.LANG_NOT_SUPPORTED
                        t.setSpeechRate(0.9f)
                        ttsReady = true
                        ttsInfo = (engine ?: (t.defaultEngine ?: "mặc định")) + if (viOk) " · tiếng Việt OK" else " · thiếu tiếng Việt"
                    } else if (engine != null) {
                        // Google engine failed to start: try the device default
                        try { t?.shutdown() } catch (e: Exception) { }
                        startTts(true)
                    } else {
                        ttsInfo = "Máy không mở được giọng đọc (lỗi $status)"
                    }
                }, engine)
        } catch (e: Exception) {
            ttsInfo = "Máy không có giọng đọc"
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        @Suppress("DEPRECATION")
        window.decorView.systemUiVisibility =
            View.SYSTEM_UI_FLAG_FULLSCREEN or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION or View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY

        web =
            WebView(this).apply {
                setBackgroundColor(Color.parseColor("#120d22"))
                settings.javaScriptEnabled = true
                settings.domStorageEnabled = true
                settings.mediaPlaybackRequiresUserGesture = false
                webViewClient = WebViewClient()
                webChromeClient = WebChromeClient()
                isFocusable = true
                isFocusableInTouchMode = true
            }
        web.addJavascriptInterface(TtsBridge(), "MplayTTS")
        setContentView(web)
        clearCacheOnNewVersion()
        startTts()

        val url = intent.getStringExtra(EXTRA_URL) ?: return finish()
        val name = NetplayPending.playerName(SharedPreferencesHelper.getSharedPreferences(this))
        web.loadUrl(Uri.parse(url).buildUpon().appendQueryParameter("name", name).build().toString())
        web.requestFocus()
    }

    /**
     * Each new Mplay version starts the games with an empty web cache, so the newest game files from the
     * server are used even on TVs whose settings have no "clear cache" button.
     */
    private fun clearCacheOnNewVersion() {
        try {
            @Suppress("DEPRECATION")
            val version = packageManager.getPackageInfo(packageName, 0).versionCode
            val prefs = getSharedPreferences("mplay_minigame", Context.MODE_PRIVATE)
            if (prefs.getInt("cache_version", -1) != version) {
                web.clearCache(true)
                prefs.edit().putInt("cache_version", version).apply()
            }
        } catch (e: Exception) {
            // never block the game for this
        }
    }

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        // Gamepad A = OK, B = Back; Start / Select open the game menu.
        val mapped =
            when (event.keyCode) {
                KeyEvent.KEYCODE_BUTTON_A -> KeyEvent.KEYCODE_ENTER
                KeyEvent.KEYCODE_DPAD_CENTER -> KeyEvent.KEYCODE_ENTER
                KeyEvent.KEYCODE_BUTTON_B, KeyEvent.KEYCODE_BUTTON_START, KeyEvent.KEYCODE_BUTTON_SELECT,
                -> KeyEvent.KEYCODE_BACK
                // Remote Menu / gamepad X Y reach the game as F1 (e.g. Xe tăng: special shell); games that don't use it treat it as Back.
                KeyEvent.KEYCODE_MENU, KeyEvent.KEYCODE_BUTTON_X, KeyEvent.KEYCODE_BUTTON_Y -> KeyEvent.KEYCODE_F1
                else -> event.keyCode
            }
        if (mapped == KeyEvent.KEYCODE_BACK) {
            if (event.action == KeyEvent.ACTION_UP) onBackPressedCompat()
            return true
        }
        if (mapped != event.keyCode) {
            return web.dispatchKeyEvent(KeyEvent(event.downTime, event.eventTime, event.action, mapped, event.repeatCount))
        }
        return super.dispatchKeyEvent(event)
    }

    @Deprecated("Back is handled by dispatchKeyEvent; kept for gesture navigation.")
    override fun onBackPressed() {
        onBackPressedCompat()
    }

    /** Lets the game close its own menus first; leaves the game when it says it didn't. */
    private fun onBackPressedCompat() {
        web.evaluateJavascript("(window.mplayBack && window.mplayBack()) ? 'yes' : 'no'") { result ->
            if (result == null || !result.contains("yes")) finish()
        }
    }

    override fun onPause() {
        web.onPause()
        super.onPause()
    }

    override fun onResume() {
        super.onResume()
        web.onResume()
    }

    override fun onDestroy() {
        try {
            tts?.stop()
            tts?.shutdown()
        } catch (e: Exception) {
            // ignore
        }
        web.destroy()
        super.onDestroy()
    }

    companion object {
        private const val EXTRA_URL = "mplay_minigame_url"
        const val CO_TUONG_PATH = "/games/cotuong/"

        /** Mplay's own web games on the server (name, path, cover picture). */
        data class WebGame(val name: String, val path: String, val cover: Int)

        val WEB_GAMES =
            listOf(
                WebGame("Biệt Đội Bùm", "/games/phaothu/", mplay.mstore.R.drawable.game_phaothu),
                WebGame("Cây và Ma", "/games/vuon/", mplay.mstore.R.drawable.game_vuon),
                WebGame("Xe tăng", "/games/tank/", mplay.mstore.R.drawable.game_tank),
                WebGame("Thú Vương Ký", "/games/thuvuong/", mplay.mstore.R.drawable.game_thuvuong),
                WebGame("Thẻ Hồn Việt", "/games/thehon/", mplay.mstore.R.drawable.game_thehon),
                WebGame("Bé Na Học Toán", "/games/toan/", mplay.mstore.R.drawable.game_toan),
                WebGame("Cờ tướng", CO_TUONG_PATH, mplay.mstore.R.drawable.game_cotuong),
                WebGame("Cờ vua", "/games/covua/", mplay.mstore.R.drawable.game_covua),
                WebGame("Cờ caro", "/games/caro/", mplay.mstore.R.drawable.game_caro),
                WebGame("Tiến lên", "/games/tienlen/", mplay.mstore.R.drawable.game_tienlen),
                WebGame("Tá lả", "/games/tala/", mplay.mstore.R.drawable.game_tala),
                WebGame("Sâm lốc", "/games/sam/", mplay.mstore.R.drawable.game_sam),
                WebGame("Chắn", "/games/chan/", mplay.mstore.R.drawable.game_chan),
                WebGame("Rubik", "/games/rubik/", mplay.mstore.R.drawable.game_rubik),
            )

        fun launch(
            context: Context,
            path: String,
        ) {
            val server = NetplayPending.serverAddress(SharedPreferencesHelper.getSharedPreferences(context))
            val host = server.substringBeforeLast(':').ifBlank { NetplayPending.DEFAULT_SERVER }
            val intent = Intent(context, MiniGameActivity::class.java).putExtra(EXTRA_URL, "http://$host$path")
            if (context !is Activity) intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(intent)
        }
    }
}
