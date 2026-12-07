package mplay.mstore.app.shared.store

import mplay.mstore.app.shared.padContentForSystemBars
import android.annotation.SuppressLint
import android.app.AlertDialog
import android.app.DownloadManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.StatFs
import android.util.TypedValue
import android.view.KeyEvent
import android.view.ViewGroup
import android.view.inputmethod.EditorInfo
import android.webkit.CookieManager
import android.webkit.URLUtil
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import mplay.mstore.app.shared.library.LibraryIndexScheduler
import mplay.mstore.lib.preferences.SharedPreferencesHelper
import mplay.mstore.lib.storage.DirectoriesManager
import java.io.File

/**
 * Mplay: a simple web browser for finding games. Pages behave as they normally do.
 * Files downloaded here are saved straight into Mplay's games folder and added to the
 * library, so users don't have to look for them in Downloads. The user keeps their own
 * list of saved pages.
 */
class WebGamesActivity : AppCompatActivity() {
    private lateinit var webView: WebView
    private lateinit var address: EditText
    private lateinit var status: TextView
    private lateinit var progressBar: android.widget.ProgressBar
    private lateinit var progressLabel: TextView
    private var extracting = 0
    private val progressHandler = android.os.Handler(android.os.Looper.getMainLooper())
    private val progressTick =
        object : Runnable {
            override fun run() {
                updateProgress()
                if (pendingDownloads.isNotEmpty()) progressHandler.postDelayed(this, 500)
            }
        }
    private val pendingDownloads = mutableSetOf<Long>()

    private val downloadReceiver =
        object : BroadcastReceiver() {
            override fun onReceive(
                context: Context,
                intent: Intent,
            ) {
                val id = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1L)
                if (!pendingDownloads.remove(id)) return
                val ok = downloadSucceeded(id)
                if (!ok) {
                    Toast.makeText(this@WebGamesActivity, "Tải lỗi: ${downloadFailReason(id)}", Toast.LENGTH_LONG).show()
                    updateStatus()
                    updateProgress()
                    return
                }
                val file = downloadedFile(id)
                extracting++
                updateProgress()
                Thread {
                    // Unpack zip / 7z files that hold normal game files, then rescan.
                    val name =
                        when {
                            file == null -> null
                            ZipGameExtractor.isZip(file) ->
                                runCatching {
                                    val target =
                                        if (file.name.endsWith(".zip", true)) file else File(file.parentFile, file.nameWithoutExtension + ".zip").also { file.renameTo(it) }
                                    ZipGameExtractor.extractIfGame(target)
                                }.getOrNull()
                            ZipGameExtractor.isSevenZip(file) ->
                                runCatching {
                                    val target =
                                        if (file.name.endsWith(".7z", true)) file else File(file.parentFile, file.nameWithoutExtension + ".7z").also { file.renameTo(it) }
                                    ZipGameExtractor.extractSevenZipIfGame(target)
                                }.getOrNull()
                            else -> null
                        }
                    runOnUiThread {
                        Toast.makeText(
                            this@WebGamesActivity,
                            if (name != null) "Tải xong và đã giải nén $name" else "Tải xong, game sẽ hiện trong danh sách",
                            Toast.LENGTH_LONG,
                        ).show()
                        LibraryIndexScheduler.scheduleLibrarySync(applicationContext)
                        extracting--
                        updateStatus()
                        updateProgress()
                    }
                }.start()
            }
        }

    private fun dp(value: Float): Int =
        TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, value, resources.displayMetrics).toInt()

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val root =
            LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                setBackgroundColor(Color.parseColor("#17132A"))
            }
        val bar =
            LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                setPadding(dp(8f), dp(6f), dp(8f), dp(6f))
            }
        address =
            EditText(this).apply {
                hint = "Nhập địa chỉ trang web"
                setSingleLine()
                setTextColor(Color.WHITE)
                setHintTextColor(Color.GRAY)
                // Keep the page visible while typing on TVs (no full-screen keyboard text box).
                imeOptions = EditorInfo.IME_ACTION_GO or EditorInfo.IME_FLAG_NO_EXTRACT_UI
                setOnEditorActionListener { _, _, _ ->
                    openTyped()
                    true
                }
            }
        bar.addView(address, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        bar.addView(barButton("Đi") { openTyped() })
        bar.addView(barButton("Lưu trang") { saveCurrentPage() })
        bar.addView(barButton("Trang đã lưu") { showBookmarks() })
        root.addView(bar)

        status =
            TextView(this).apply {
                setTextColor(Color.parseColor("#C9C2E6"))
                textSize = 13f
                setPadding(dp(12f), 0, dp(12f), dp(4f))
            }
        root.addView(status)

        // Download progress: a bar with percent, shown while something is downloading.
        progressLabel =
            TextView(this).apply {
                setTextColor(Color.parseColor("#FFD23F"))
                textSize = 13f
                setPadding(dp(12f), 0, dp(12f), dp(2f))
                visibility = android.view.View.GONE
            }
        root.addView(progressLabel)
        progressBar =
            android.widget.ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply {
                max = 1000
                visibility = android.view.View.GONE
                progressTintList = android.content.res.ColorStateList.valueOf(Color.parseColor("#FFD23F"))
            }
        root.addView(
            progressBar,
            LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(8f)).apply {
                setMargins(dp(12f), 0, dp(12f), dp(6f))
            },
        )

        webView = WebView(this)
        root.addView(webView, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))
        setContentView(root)
        padContentForSystemBars()

        webView.settings.javaScriptEnabled = true
        webView.settings.domStorageEnabled = true
        webView.settings.loadWithOverviewMode = true
        webView.settings.useWideViewPort = true
        webView.webChromeClient = WebChromeClient()
        webView.webViewClient =
            object : WebViewClient() {
                override fun shouldOverrideUrlLoading(
                    view: WebView,
                    request: WebResourceRequest,
                ): Boolean {
                    // Mplay "Khu game" pages open full screen in their own player.
                    if (request.url.path?.startsWith("/games/") == true) {
                        mplay.mstore.app.shared.minigame.MiniGameActivity.launch(this@WebGamesActivity, request.url.path!!)
                        return true
                    }
                    val scheme = request.url.scheme ?: return true
                    // Stay inside the browser for web pages; ignore links that try to open other apps.
                    return scheme != "http" && scheme != "https"
                }

                override fun onPageFinished(
                    view: WebView,
                    url: String,
                ) {
                    // Only show real web addresses; the start page leaves the box empty.
                    address.setText(if (url.startsWith("http") && url != START_BASE_URL) url else "")
                    // Remote control: arrows jump between links/buttons, OK opens them.
                    if (!url.contains("/games/")) view.evaluateJavascript(REMOTE_NAV_JS, null)
                }
            }
        webView.setDownloadListener { url, userAgent, contentDisposition, mimeType, contentLength ->
            confirmDownload(url, userAgent, contentDisposition, mimeType, contentLength)
        }

        registerDownloadReceiver()
        updateStatus()

        showStartPage()
        address.requestFocus()
    }

    /**
     * Start page: trangchu.html from the Mplay server, so its owner can change the text
     * (news, donations…) without a new app version. Falls back to the built-in page offline.
     */
    private fun showStartPage() {
        webView.loadDataWithBaseURL(START_BASE_URL, START_PAGE_HTML, "text/html", "UTF-8", null)
        Thread {
            val html =
                runCatching {
                    val c = java.net.URL(START_BASE_URL + "trangchu.html").openConnection() as java.net.HttpURLConnection
                    c.connectTimeout = 5000
                    c.readTimeout = 5000
                    c.useCaches = false
                    if (c.responseCode != 200) null else c.inputStream.use { it.readBytes().toString(Charsets.UTF_8) }
                }.getOrNull()
            if (!html.isNullOrBlank()) {
                runOnUiThread {
                    val current = webView.url
                    if (!isFinishing && (current == null || current == START_BASE_URL || !current.startsWith("http"))) {
                        webView.loadDataWithBaseURL(START_BASE_URL, html, "text/html", "UTF-8", null)
                    }
                }
            }
        }.start()
    }

    private fun barButton(
        label: String,
        onClick: () -> Unit,
    ): TextView =
        TextView(this).apply {
            text = label
            setTextColor(Color.WHITE)
            textSize = 15f
            isFocusable = true
            isClickable = true
            setBackgroundColor(Color.parseColor("#2A2440"))
            setPadding(dp(12f), dp(10f), dp(12f), dp(10f))
            setOnClickListener { onClick() }
            setOnFocusChangeListener { v, hasFocus ->
                v.setBackgroundColor(Color.parseColor(if (hasFocus) "#7B4AE0" else "#2A2440"))
            }
            layoutParams =
                LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                    leftMargin = dp(6f)
                }
        }

    private fun openTyped() {
        var url = address.text.toString().trim()
        if (url.isEmpty()) return
        // A number alone is an AFTVnews short code (like the Downloader app), not an IP address.
        if (url.matches(Regex("\\d{4,8}"))) url = "aftv.news/$url"
        if (!url.startsWith("http://") && !url.startsWith("https://")) url = "https://$url"
        webView.loadUrl(url)
        webView.requestFocus()
    }

    // --- saved pages -------------------------------------------------------------------

    private fun loadBookmarks(): List<String> =
        SharedPreferencesHelper.getSharedPreferences(this)
            .getString(BOOKMARKS_KEY, "")!!
            .split('\n')
            .filter { it.isNotBlank() }

    private fun storeBookmarks(list: List<String>) {
        SharedPreferencesHelper.getSharedPreferences(this).edit()
            .putString(BOOKMARKS_KEY, list.joinToString("\n"))
            .apply()
    }

    private fun saveCurrentPage() {
        val url = webView.url?.takeIf { it.startsWith("http") } ?: return
        val list = loadBookmarks()
        if (url !in list) storeBookmarks(list + url)
        Toast.makeText(this, "Đã lưu trang", Toast.LENGTH_SHORT).show()
    }

    private fun showBookmarks() {
        val list = loadBookmarks()
        if (list.isEmpty()) {
            Toast.makeText(this, "Chưa có trang nào được lưu", Toast.LENGTH_SHORT).show()
            return
        }
        AlertDialog.Builder(this)
            .setTitle("Trang đã lưu")
            .setItems(list.toTypedArray()) { _, which ->
                webView.loadUrl(list[which])
                webView.requestFocus()
            }
            .setNeutralButton("Xoá bớt") { _, _ -> showRemoveBookmarks() }
            .setNegativeButton("Đóng", null)
            .show()
    }

    private fun showRemoveBookmarks() {
        val list = loadBookmarks()
        AlertDialog.Builder(this)
            .setTitle("Chọn trang để xoá")
            .setItems(list.toTypedArray()) { _, which -> storeBookmarks(list.filterIndexed { i, _ -> i != which }) }
            .setNegativeButton("Đóng", null)
            .show()
    }

    // --- downloads ---------------------------------------------------------------------

    private fun gamesFolder() = DirectoriesManager(applicationContext).getInternalRomsDirectory()

    private fun freeBytes(): Long =
        runCatching { StatFs(gamesFolder().path).availableBytes }.getOrDefault(Long.MAX_VALUE)

    private fun formatSize(bytes: Long): String =
        when {
            bytes >= 1024L * 1024 * 1024 -> String.format("%.1f GB", bytes / (1024.0 * 1024 * 1024))
            bytes >= 1024L * 1024 -> String.format("%.0f MB", bytes / (1024.0 * 1024))
            else -> "${bytes / 1024} KB"
        }

    private fun updateProgress() {
        if (!::progressBar.isInitialized) return
        if (pendingDownloads.isEmpty() && extracting == 0) {
            progressBar.visibility = android.view.View.GONE
            progressLabel.visibility = android.view.View.GONE
            return
        }
        progressBar.visibility = android.view.View.VISIBLE
        progressLabel.visibility = android.view.View.VISIBLE
        if (pendingDownloads.isEmpty()) {
            progressBar.isIndeterminate = true
            progressLabel.text = "Đang giải nén…"
            return
        }
        val manager = getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
        var done = 0L
        var total = 0L
        var title = ""
        runCatching {
            manager.query(DownloadManager.Query().setFilterById(*pendingDownloads.toLongArray())).use { c ->
                while (c.moveToNext()) {
                    done += c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR)).coerceAtLeast(0)
                    total += c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES)).coerceAtLeast(0)
                    if (title.isEmpty()) title = c.getString(c.getColumnIndexOrThrow(DownloadManager.COLUMN_TITLE)).orEmpty()
                }
            }
        }
        val name = if (pendingDownloads.size > 1) "${pendingDownloads.size} file" else title
        if (total > 0) {
            progressBar.isIndeterminate = false
            val permille = (done * 1000 / total).toInt().coerceIn(0, 1000)
            progressBar.progress = permille
            progressLabel.text = "⬇ Đang tải $name: ${permille / 10}%  (${formatSize(done)} / ${formatSize(total)})"
        } else {
            progressBar.isIndeterminate = true
            progressLabel.text = "⬇ Đang tải $name… ${formatSize(done)}"
        }
    }

    private fun updateStatus() {
        val downloading = if (pendingDownloads.isNotEmpty()) "  ·  Đang tải ${pendingDownloads.size} file" else ""
        status.text = "Bộ nhớ còn trống: ${formatSize(freeBytes())}$downloading"
    }

    private fun confirmDownload(
        url: String,
        userAgent: String?,
        contentDisposition: String?,
        mimeType: String?,
        contentLength: Long,
    ) {
        val fileName = fileNameFor(url, contentDisposition, mimeType)
        val free = freeBytes()
        if (contentLength > 0 && contentLength + 100L * 1024 * 1024 > free) {
            AlertDialog.Builder(this)
                .setTitle("Không đủ bộ nhớ")
                .setMessage(
                    "File cần ${formatSize(contentLength)} nhưng máy chỉ còn ${formatSize(free)}.\n\n" +
                        "Hãy xoá bớt game cũ (giữ nút OK trên game → Xoá game).",
                )
                .setPositiveButton("Đã hiểu", null)
                .show()
            return
        }
        val size = if (contentLength > 0) " (${formatSize(contentLength)})" else ""
        AlertDialog.Builder(this)
            .setTitle("Tải về Mplay?")
            .setMessage("$fileName$size\n\nFile sẽ được lưu vào thư mục game của Mplay và tự hiện trong danh sách.")
            .setNegativeButton("Huỷ", null)
            .setPositiveButton("Tải") { _, _ -> startDownload(url, userAgent, fileName, mimeType) }
            .show()
    }

    /** Android's guessFileName often turns "game.zip" into "game.bin"; read the real name first. */
    private fun fileNameFor(
        url: String,
        contentDisposition: String?,
        mimeType: String?,
    ): String {
        val fromHeader =
            contentDisposition?.let {
                Regex("filename\\*=UTF-8''([^;]+)", RegexOption.IGNORE_CASE).find(it)?.groupValues?.get(1)
                    ?.let { name -> java.net.URLDecoder.decode(name, "UTF-8") }
                    ?: Regex("filename=\"?([^\";]+)\"?", RegexOption.IGNORE_CASE).find(it)?.groupValues?.get(1)
            }?.trim()
        val fromUrl = Uri.parse(url).lastPathSegment?.takeIf { it.contains('.') }
        val name = fromHeader ?: fromUrl ?: URLUtil.guessFileName(url, contentDisposition, mimeType)
        return name.replace(Regex("[\\\\/:*?\"<>|]"), "_").take(120)
    }

    private fun startDownload(
        url: String,
        userAgent: String?,
        fileName: String,
        mimeType: String?,
    ) {
        runCatching {
            // A file with the same name from an earlier download makes DownloadManager fail.
            getExternalFilesDir(null)?.let { File(it, "roms/web/$fileName") }?.takeIf { it.isFile }?.delete()
            val request =
                DownloadManager.Request(Uri.parse(url))
                    .setTitle(fileName)
                    .setMimeType(mimeType)
                    .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                    .setDestinationInExternalFilesDir(this, null, "roms/web/$fileName")
            CookieManager.getInstance().getCookie(url)?.let { request.addRequestHeader("Cookie", it) }
            userAgent?.let { request.addRequestHeader("User-Agent", it) }
            webView.url?.let { request.addRequestHeader("Referer", it) }
            val manager = getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
            pendingDownloads.add(manager.enqueue(request))
            progressHandler.removeCallbacks(progressTick)
            progressHandler.post(progressTick)
            Toast.makeText(this, "Đang tải $fileName…", Toast.LENGTH_SHORT).show()
            updateStatus()
        }.onFailure {
            Toast.makeText(this, "Không tải được file này", Toast.LENGTH_LONG).show()
        }
    }

    private fun downloadFailReason(id: Long): String {
        val manager = getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
        val reason =
            manager.query(DownloadManager.Query().setFilterById(id)).use { cursor ->
                if (!cursor.moveToFirst()) return "không rõ"
                val column = cursor.getColumnIndex(DownloadManager.COLUMN_REASON)
                if (column < 0) -1 else cursor.getInt(column)
            }
        return when (reason) {
            DownloadManager.ERROR_FILE_ALREADY_EXISTS -> "file đã có sẵn (mã 1009)"
            DownloadManager.ERROR_INSUFFICIENT_SPACE -> "hết bộ nhớ (mã 1006)"
            DownloadManager.ERROR_TOO_MANY_REDIRECTS -> "trang chuyển hướng quá nhiều (mã 1005)"
            DownloadManager.ERROR_HTTP_DATA_ERROR -> "mạng bị ngắt khi tải (mã 1004)"
            DownloadManager.ERROR_CANNOT_RESUME -> "không tải tiếp được (mã 1008)"
            DownloadManager.ERROR_FILE_ERROR -> "không ghi được file (mã 1001)"
            DownloadManager.ERROR_DEVICE_NOT_FOUND -> "không thấy bộ nhớ (mã 1007)"
            DownloadManager.ERROR_UNHANDLED_HTTP_CODE -> "máy chủ trả lỗi lạ (mã 1002)"
            403 -> "máy chủ từ chối (403), link có thể đã hết hạn"
            404 -> "không tìm thấy file (404)"
            429 -> "link bị giới hạn lượt tải (429), thử lại sau"
            else -> "mã $reason"
        }
    }

    private fun downloadSucceeded(id: Long): Boolean {
        val manager = getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
        manager.query(DownloadManager.Query().setFilterById(id)).use { cursor ->
            if (!cursor.moveToFirst()) return false
            val column = cursor.getColumnIndex(DownloadManager.COLUMN_STATUS)
            return column >= 0 && cursor.getInt(column) == DownloadManager.STATUS_SUCCESSFUL
        }
    }

    private fun downloadedFile(id: Long): File? {
        val manager = getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
        return manager.query(DownloadManager.Query().setFilterById(id)).use { cursor ->
            if (!cursor.moveToFirst()) return null
            val column = cursor.getColumnIndex(DownloadManager.COLUMN_LOCAL_URI)
            if (column < 0) return null
            cursor.getString(column)?.let { Uri.parse(it).path }?.let { File(it) }
        }
    }

    @SuppressLint("UnspecifiedRegisterReceiverFlag")
    private fun registerDownloadReceiver() {
        val filter = IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            registerReceiver(downloadReceiver, filter, Context.RECEIVER_EXPORTED)
        } else {
            registerReceiver(downloadReceiver, filter)
        }
    }

    override fun onDestroy() {
        runCatching { unregisterReceiver(downloadReceiver) }
        progressHandler.removeCallbacks(progressTick)
        webView.destroy()
        super.onDestroy()
        // Games still downloading in the background are picked up by the next library scan.
        if (pendingDownloads.isNotEmpty()) LibraryIndexScheduler.scheduleLibrarySync(applicationContext)
    }

    override fun onKeyDown(
        keyCode: Int,
        event: KeyEvent,
    ): Boolean {
        if (keyCode == KeyEvent.KEYCODE_BACK && webView.canGoBack()) {
            webView.goBack()
            return true
        }
        return super.onKeyDown(keyCode, event)
    }

    companion object {
        private const val BOOKMARKS_KEY = "mplay_web_bookmarks"
        private const val START_BASE_URL = "http://103.77.172.160/"

        private val START_PAGE_HTML =
            """
            <html><body style="background:#17132A;color:#eee;font-family:sans-serif;padding:24px">
            <h2>Tìm và tải game</h2>
            <p>Gõ địa chỉ trang web ở ô phía trên rồi bấm <b>Đi</b>.</p>
            <p>Khi bấm tải một game trên trang, Mplay sẽ lưu thẳng vào thư mục game và game tự hiện trong danh sách.</p>
            <p>Bấm <b>Lưu trang</b> để lần sau mở lại nhanh từ <b>Trang đã lưu</b>.</p>
            <p>Bấm nút Back để quay lại trang trước.</p>
            </body></html>
            """.trimIndent()

        /**
         * Spatial navigation for any web page: the arrow keys move a yellow frame to the nearest
         * link/button in that direction, OK clicks it. Touch keeps working as usual. When there
         * is nothing further up at the top of the page, Up goes back to the address bar.
         */
        private val REMOTE_NAV_JS =
            """
            (function(){
              if (window.__mplayNav) return; window.__mplayNav = 1;
              var st = document.createElement('style');
              st.textContent = '.mplay-focus{outline:4px solid #FFD23F !important;outline-offset:3px !important;' +
                'box-shadow:0 0 0 8px rgba(255,210,63,.30) !important;border-radius:8px}';
              (document.head || document.documentElement).appendChild(st);
              var SEL = 'a[href],button,input,select,textarea,[onclick],[role=button],[tabindex]:not([tabindex="-1"])';
              var cur = null;
              function visible(e){ var r = e.getBoundingClientRect(); if (r.width < 4 || r.height < 4) return false;
                var cs = getComputedStyle(e); return cs.visibility != 'hidden' && cs.display != 'none'; }
              function items(){ return Array.prototype.filter.call(document.querySelectorAll(SEL), visible); }
              function setCur(e){ if (cur) cur.classList.remove('mplay-focus'); cur = e; if (!e) return;
                e.classList.add('mplay-focus');
                try { e.focus({preventScroll:true}); } catch(x) {}
                var r = e.getBoundingClientRect();
                if (r.top < 60 || r.bottom > innerHeight - 60) e.scrollIntoView({block:'center'}); }
              function mid(r){ return {x:r.left + r.width/2, y:r.top + r.height/2}; }
              function move(dir){
                var list = items();
                if (!cur || list.indexOf(cur) < 0 || !document.body.contains(cur)) {
                  var first = list.filter(function(e){ var r = e.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; })[0] || list[0];
                  if (first) { setCur(first); return true; } return false; }
                var a = cur.getBoundingClientRect(), ca = mid(a), best = null, bs = 1e12;
                list.forEach(function(e){
                  if (e === cur) return;
                  var r = e.getBoundingClientRect(), c = mid(r);
                  var ok = dir == 'down' ? c.y > a.bottom - 4 : dir == 'up' ? c.y < a.top + 4 :
                           dir == 'right' ? c.x > a.right - 4 : c.x < a.left + 4;
                  if (!ok) return;
                  var v = dir == 'down' || dir == 'up';
                  var main = v ? Math.abs(c.y - ca.y) : Math.abs(c.x - ca.x);
                  var cross = v ? Math.abs(c.x - ca.x) : Math.abs(c.y - ca.y);
                  var score = main + cross * 3;
                  if (score < bs) { bs = score; best = e; }
                });
                if (best) { setCur(best); return true; }
                return false;
              }
              document.addEventListener('keydown', function(ev){
                var t = ev.target, tag = t && t.tagName;
                var typing = (tag == 'INPUT' || tag == 'TEXTAREA') && (ev.key == 'ArrowLeft' || ev.key == 'ArrowRight');
                if (typing) return;
                var d = {ArrowDown:'down', ArrowUp:'up', ArrowLeft:'left', ArrowRight:'right'}[ev.key];
                if (d) {
                  if (move(d)) { ev.preventDefault(); ev.stopPropagation(); return; }
                  if (d == 'down') { window.scrollBy(0, innerHeight * 0.6); ev.preventDefault(); }
                  else if (d == 'up' && window.scrollY > 0) { window.scrollBy(0, -innerHeight * 0.6); ev.preventDefault(); }
                  return;
                }
                if ((ev.key == 'Enter' || ev.keyCode == 13) && cur && tag != 'INPUT' && tag != 'TEXTAREA') {
                  ev.preventDefault(); ev.stopPropagation(); cur.click();
                }
              }, true);
              document.addEventListener('click', function(e){
                var el = e.target && e.target.closest ? e.target.closest(SEL) : null;
                if (el && el !== cur) { if (cur) cur.classList.remove('mplay-focus'); cur = el; }
              }, true);
            })();
            """.trimIndent()

        fun launch(context: Context) {
            val intent = Intent(context, WebGamesActivity::class.java)
            if (context !is android.app.Activity) intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(intent)
        }
    }
}
