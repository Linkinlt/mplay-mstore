package mplay.mstore.app.shared.update

import android.app.Activity
import android.app.AlertDialog
import android.app.DownloadManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.Uri
import android.os.Build
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import android.widget.Toast
import androidx.core.content.FileProvider
import androidx.lifecycle.LifecycleOwner
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

/**
 * Mplay: checks http://<server>/version.json when the main screen opens.
 *
 * version.json example (edit it on the VPS in /var/www/mplay/version.json):
 * {"versionCode": 285, "versionName": "1.17.0-mplay30", "force": true,
 *  "url": "http://103.77.172.160/files/Mplay.apk",
 *  "message": "Bản mới: sửa lỗi PS1, thêm …"}
 *
 * force=true: the dialog cannot be closed, the app is usable only after updating.
 */
object UpdateChecker {
    private const val VERSION_URL = "http://103.77.172.160/version.json"
    private var checkedThisRun = false

    private data class Info(
        val code: Long,
        val name: String,
        val url: String,
        val force: Boolean,
        val message: String,
    )

    fun check(activity: Activity) {
        val owner = activity as? LifecycleOwner ?: return
        if (checkedThisRun) return
        checkedThisRun = true
        owner.lifecycleScope.launch {
            val info = withContext(Dispatchers.IO) { fetch() } ?: return@launch
            if (info.code <= currentVersionCode(activity) || activity.isFinishing) return@launch
            showDialog(activity, info)
        }
    }

    private fun fetch(): Info? =
        runCatching {
            val c = URL(VERSION_URL).openConnection() as HttpURLConnection
            c.connectTimeout = 8000
            c.readTimeout = 8000
            c.useCaches = false
            c.setRequestProperty("Cache-Control", "no-cache")
            val json = JSONObject(c.inputStream.bufferedReader().use { it.readText() })
            Info(
                code = json.optLong("versionCode"),
                name = json.optString("versionName"),
                url = json.optString("url"),
                force = json.optBoolean("force", false),
                message = json.optString("message"),
            ).takeIf { it.code > 0 && it.url.startsWith("http") }
        }.getOrNull()

    private fun currentVersionCode(context: Context): Long {
        val info = context.packageManager.getPackageInfo(context.packageName, 0)
        @Suppress("DEPRECATION")
        return if (Build.VERSION.SDK_INT >= 28) info.longVersionCode else info.versionCode.toLong()
    }

    private fun showDialog(
        activity: Activity,
        info: Info,
    ) {
        val text =
            buildString {
                append("Đã có Mplay bản mới ${info.name}.")
                if (info.message.isNotBlank()) append("\n\n").append(info.message)
                if (info.force) append("\n\nBản này bắt buộc cập nhật để tiếp tục dùng Mplay.")
            }
        val builder =
            AlertDialog.Builder(activity)
                .setTitle("⬆  Cập nhật Mplay")
                .setMessage(text)
                .setCancelable(!info.force)
                .setPositiveButton("Cập nhật ngay") { _, _ -> download(activity, info) }
        if (info.force) {
            builder.setNegativeButton("Thoát app") { _, _ -> activity.finishAffinity() }
        } else {
            builder.setNegativeButton("Để sau", null)
        }
        runCatching { builder.show() }
    }

    private fun download(
        activity: Activity,
        info: Info,
    ) {
        val dir = File(activity.getExternalFilesDir(null), "updates").apply { mkdirs() }
        val target = File(dir, "Mplay-${info.code}.apk")
        dir.listFiles()?.forEach { it.delete() }
        val manager = activity.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
        val id =
            manager.enqueue(
                DownloadManager.Request(Uri.parse(info.url))
                    .setTitle("Mplay ${info.name}")
                    .setDestinationUri(Uri.fromFile(target))
                    .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE),
            )

        val bar = ProgressBar(activity, null, android.R.attr.progressBarStyleHorizontal).apply { max = 100 }
        val label = TextView(activity).apply { text = "Đang tải bản mới…" }
        val box =
            LinearLayout(activity).apply {
                orientation = LinearLayout.VERTICAL
                val pad = (20 * resources.displayMetrics.density).toInt()
                setPadding(pad, pad, pad, pad)
                addView(label)
                addView(bar)
            }
        val progress =
            AlertDialog.Builder(activity)
                .setTitle("Đang tải Mplay ${info.name}")
                .setView(box)
                .setCancelable(false)
                .show()

        val owner = activity as LifecycleOwner
        owner.lifecycleScope.launch {
            while (isActive) {
                val (status, done, total) =
                    withContext(Dispatchers.IO) {
                        manager.query(DownloadManager.Query().setFilterById(id)).use { c ->
                            if (!c.moveToFirst()) {
                                Triple(DownloadManager.STATUS_FAILED, 0L, 0L)
                            } else {
                                Triple(
                                    c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS)),
                                    c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR)),
                                    c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES)),
                                )
                            }
                        }
                    }
                if (total > 0) {
                    val percent = (done * 100 / total).toInt()
                    bar.progress = percent
                    label.text = "Đang tải bản mới… $percent%"
                }
                when (status) {
                    DownloadManager.STATUS_SUCCESSFUL -> {
                        runCatching { progress.dismiss() }
                        install(activity, target)
                        // Forced update: keep asking until the new version is installed.
                        if (info.force) showDialog(activity, info)
                        return@launch
                    }
                    DownloadManager.STATUS_FAILED -> {
                        runCatching { progress.dismiss() }
                        Toast.makeText(activity, "Tải bản mới lỗi, thử lại sau", Toast.LENGTH_LONG).show()
                        if (info.force) showDialog(activity, info)
                        return@launch
                    }
                }
                delay(500)
            }
        }
    }

    private fun install(
        activity: Activity,
        apk: File,
    ) {
        val uri = FileProvider.getUriForFile(activity, "${activity.packageName}.updates", apk)
        val intent =
            Intent(Intent.ACTION_VIEW)
                .setDataAndType(uri, "application/vnd.android.package-archive")
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
        runCatching { activity.startActivity(intent) }
            .onFailure { Toast.makeText(activity, "Không mở được trình cài đặt: ${it.message}", Toast.LENGTH_LONG).show() }
    }
}
