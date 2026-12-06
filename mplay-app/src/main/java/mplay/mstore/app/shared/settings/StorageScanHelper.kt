package mplay.mstore.app.shared.settings

import android.Manifest
import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.widget.Toast
import mplay.mstore.app.shared.library.LibraryIndexScheduler
import mplay.mstore.lib.preferences.SharedPreferencesHelper
import mplay.mstore.lib.storage.local.LocalStorageProvider
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import timber.log.Timber

/**
 * Mplay: asks once per app start for access to the whole storage, so games are found
 * anywhere on the device (internal storage, USB, SD card), and rescans the library.
 */
object StorageScanHelper {
    private var askedThisRun = false
    private var noGamesChecked = false
    private var lastKnownAccess: Boolean? = null

    /** Call from onCreate of the main screens (TV and phone). */
    fun onMainScreenCreated(
        activity: Activity,
        requestLegacyPermission: Boolean,
    ) {
        val prefs = SharedPreferencesHelper.getSharedPreferences(activity)
        if (!prefs.getBoolean(WELCOME_SHOWN_KEY, false)) {
            // First start after install: explain the app, then ask for storage access.
            showWelcome(activity) {
                prefs.edit().putBoolean(WELCOME_SHOWN_KEY, true).apply()
                checkAccess(activity, requestLegacyPermission)
            }
            return
        }
        checkAccess(activity, requestLegacyPermission)
    }

    /**
     * Mplay: when the library is still empty after the first scan, offer to download games.
     * Call from onResume of the main screens; runs at most once per app start.
     */
    fun maybeSuggestDownloads(activity: Activity) {
        if (noGamesChecked) return
        val prefs = SharedPreferencesHelper.getSharedPreferences(activity)
        if (!prefs.getBoolean(WELCOME_SHOWN_KEY, false)) return
        val owner = activity as? androidx.lifecycle.LifecycleOwner ?: return
        noGamesChecked = true
        val context = activity.applicationContext
        owner.lifecycleScope.launch {
            kotlinx.coroutines.delay(4000)
            // Wait (up to ~2 minutes) for the storage scan to finish before deciding.
            var waited = 0
            while (waited < 60 && withContext(Dispatchers.IO) { isIndexing(context) }) {
                kotlinx.coroutines.delay(2000)
                waited++
            }
            val count = withContext(Dispatchers.IO) { gameCount(context) }
            if (count != 0 || activity.isFinishing) return@launch
            if (!owner.lifecycle.currentState.isAtLeast(androidx.lifecycle.Lifecycle.State.RESUMED)) {
                noGamesChecked = false // try again next time the screen opens
                return@launch
            }
            runCatching {
                AlertDialog.Builder(activity)
                    .setTitle("Máy chưa có game nào")
                    .setMessage(
                        "Mplay chưa tìm thấy game nào trong máy.\n\n" +
                            "Bấm \"Tải game\" để tải game về bằng link trực tiếp hoặc mã AFTVnews. " +
                            "Tải xong game sẽ tự hiện ở màn hình chính.",
                    )
                    .setPositiveButton("⬇  Tải game") { _, _ ->
                        mplay.mstore.app.shared.store.WebGamesActivity.launch(activity)
                    }
                    .setNegativeButton("Để sau", null)
                    .show()
            }
        }
    }

    private fun isIndexing(context: android.content.Context): Boolean =
        runCatching {
            androidx.work.WorkManager.getInstance(context)
                .getWorkInfosForUniqueWork(LibraryIndexScheduler.LIBRARY_INDEX_WORK_ID)
                .get()
                .any { it.state == androidx.work.WorkInfo.State.RUNNING || it.state == androidx.work.WorkInfo.State.ENQUEUED }
        }.getOrDefault(false)

    private fun gameCount(context: android.content.Context): Int =
        runCatching {
            val file = context.getDatabasePath("mplaylib")
            if (!file.exists()) return 0
            android.database.sqlite.SQLiteDatabase.openDatabase(
                file.path,
                null,
                android.database.sqlite.SQLiteDatabase.OPEN_READONLY,
            ).use { db ->
                db.rawQuery("SELECT COUNT(*) FROM games", null).use { c -> if (c.moveToFirst()) c.getInt(0) else 0 }
            }
        }.getOrDefault(-1)

    private fun showWelcome(
        activity: Activity,
        onDone: () -> Unit,
    ) {
        val message =
            """
            • Mplay tự tìm game có trong máy: bộ nhớ trong, USB, thẻ nhớ. Ở bước tiếp theo hãy bấm cho phép truy cập tệp.

            • Mplay gửi về máy chủ dòng máy, phiên bản Android, phiên bản app và tên chơi online (không gửi file hay dữ liệu cá nhân khác) để thống kê số máy đang dùng.

            • Chưa có game? Vào "Tải game" (biểu tượng mũi tên đi xuống) để tải game bằng link hoặc mã AFTVnews.

            • Game PS1: phần lớn chơi được ngay. Một số game cần file BIOS của máy PS1 thật (ví dụ SCPH1001.BIN). Nếu bạn có file này, chép vào máy ở thư mục nào cũng được, Mplay sẽ tự nhận. Đừng xoá file sau khi chép.

            • Trong game bấm L3 + R3 để mở menu: lưu game, cài nút tay cầm, Auto A/B.
            """.trimIndent()
        runCatching {
            AlertDialog.Builder(activity)
                .setTitle("Chào mừng đến với Mplay")
                .setMessage(message)
                .setPositiveButton("Đã hiểu") { _, _ -> }
                .setOnDismissListener { onDone() }
                .show()
        }.onFailure {
            Timber.w(it, "Cannot show welcome")
            onDone()
        }
    }

    private fun checkAccess(
        activity: Activity,
        requestLegacyPermission: Boolean,
    ) {
        val hasAccess = LocalStorageProvider.hasFullStorageAccess(activity)
        if (hasAccess) {
            // Pick up games copied since the last start.
            LibraryIndexScheduler.scheduleLibrarySync(activity.applicationContext)
        } else {
            requestAccess(activity, requestLegacyPermission)
        }
        lastKnownAccess = hasAccess
    }

    /** Call from onResume: rescans right after the user grants access in system settings. */
    fun onMainScreenResumed(activity: Activity) {
        val hasAccess = LocalStorageProvider.hasFullStorageAccess(activity)
        if (hasAccess && lastKnownAccess == false) {
            LibraryIndexScheduler.scheduleLibrarySync(activity.applicationContext)
        }
        lastKnownAccess = hasAccess
    }

    /**
     * "Quét game trên máy": rescans the whole storage, asking for access first if needed.
     * Returns false when this device has no all-files access screen (old TVs): use a folder picker.
     */
    fun scanNow(activity: Activity): Boolean {
        if (LocalStorageProvider.hasFullStorageAccess(activity)) {
            LibraryIndexScheduler.scheduleLibrarySync(activity.applicationContext)
            Toast.makeText(activity, "Đang quét game trên máy…", Toast.LENGTH_LONG).show()
            return true
        }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) {
            askedThisRun = false
            requestAccess(activity, true)
            return true
        }
        val intent =
            Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION)
                .setData(Uri.parse("package:${activity.packageName}"))
        return runCatching { activity.startActivity(intent) }.isSuccess
    }

    private fun requestAccess(
        activity: Activity,
        requestLegacyPermission: Boolean,
    ) {
        if (askedThisRun) return
        askedThisRun = true

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            Toast.makeText(
                activity,
                "Hãy bật \"Cho phép quản lý tất cả tệp\" để Mplay tự tìm game trong máy",
                Toast.LENGTH_LONG,
            ).show()
            val appIntent =
                Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION)
                    .setData(Uri.parse("package:${activity.packageName}"))
            val generalIntent = Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION)
            val opened =
                listOf(appIntent, generalIntent).any { intent ->
                    runCatching { activity.startActivity(intent) }
                        .onFailure { Timber.w(it, "Cannot open all-files settings") }
                        .isSuccess
                }
            if (!opened) Timber.w("No all-files access screen on this device")
        } else if (requestLegacyPermission) {
            runCatching {
                activity.requestPermissions(arrayOf(Manifest.permission.READ_EXTERNAL_STORAGE), REQUEST_CODE)
            }.onFailure { Timber.w(it, "Cannot request storage permission") }
        }
    }

    private const val REQUEST_CODE = 4711
    private const val WELCOME_SHOWN_KEY = "mplay_welcome_shown_v1"
}
