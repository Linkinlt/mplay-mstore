package mplay.mstore.app.shared

import android.Manifest
import android.app.AlertDialog
import android.net.Uri
import android.provider.DocumentsContract
import android.widget.Toast
import java.io.File
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.content.ContextCompat
import mplay.mstore.R
import mplay.mstore.app.mobile.feature.shortcuts.ShortcutsGenerator
import mplay.mstore.app.shared.game.GameLauncher
import mplay.mstore.app.shared.main.BusyActivity
import mplay.mstore.common.displayToast
import mplay.mstore.lib.library.db.MplayLibDatabase
import mplay.mstore.lib.library.db.entity.Game
import kotlinx.coroutines.GlobalScope
import kotlinx.coroutines.launch

class GameInteractor(
    private val activity: BusyActivity,
    private val mplaylibDb: MplayLibDatabase,
    private val useLeanback: Boolean,
    private val shortcutsGenerator: ShortcutsGenerator,
    private val gameLauncher: GameLauncher,
) {
    fun onGamePlay(game: Game) {
        if (!ensureNotBusy()) {
            return
        }
        if (!ensureNotificationsPermissionAvailable()) {
            return
        }
        if (game.lastPlayedAt == null) {
            // Never played: nothing to continue.
            gameLauncher.launchGameAsync(activity.activity(), game, false, useLeanback)
            return
        }
        // Mplay: let the player choose instead of always continuing from the last auto save.
        val items = arrayOf("▶  Chơi tiếp (từ lần chơi trước)", "⟲  Chơi lại từ đầu")
        AlertDialog.Builder(activity.activity())
            .setTitle(game.title)
            .setItems(items) { _, which ->
                gameLauncher.launchGameAsync(activity.activity(), game, which == 0, useLeanback)
            }
            .setNegativeButton("Huỷ", null)
            .show()
    }

    /** Mplay: continue from the last auto save, without asking. */
    fun onGameContinue(game: Game) {
        if (!ensureNotBusy()) {
            return
        }
        if (!ensureNotificationsPermissionAvailable()) {
            return
        }
        gameLauncher.launchGameAsync(activity.activity(), game, game.lastPlayedAt != null, useLeanback)
    }

    fun onGameRestart(game: Game) {
        if (!ensureNotBusy()) {
            return
        }
        if (!ensureNotificationsPermissionAvailable()) {
            return
        }
        gameLauncher.launchGameAsync(activity.activity(), game, false, useLeanback)
    }

    fun onFavoriteToggle(
        game: Game,
        isFavorite: Boolean,
    ) {
        GlobalScope.launch {
            mplaylibDb.gameDao().update(game.copy(isFavorite = isFavorite))
        }
    }

    fun onCreateShortcut(game: Game) {
        GlobalScope.launch {
            shortcutsGenerator.pinShortcutForGame(game)
        }
    }

    /** Mplay: asks for confirmation, then deletes the game files from the device and the library. */
    fun onGameDelete(game: Game) {
        val context = activity.activity()
        AlertDialog.Builder(context)
            .setTitle("Xoá game?")
            .setMessage("Xoá \"${game.title}\" khỏi máy để giải phóng bộ nhớ. File game sẽ bị xoá hẳn, không khôi phục được.")
            .setNegativeButton("Huỷ", null)
            .setPositiveButton("Xoá") { _, _ ->
                GlobalScope.launch {
                    val deleted = withContext(Dispatchers.IO) { deleteGameFiles(game) }
                    withContext(Dispatchers.Main) {
                        Toast.makeText(
                            context,
                            if (deleted) "Đã xoá ${game.title}" else "Không xoá được file, game chỉ được gỡ khỏi danh sách",
                            Toast.LENGTH_LONG,
                        ).show()
                    }
                }
            }
            .show()
    }

    private fun deleteGameFiles(game: Game): Boolean {
        val dataFiles = mplaylibDb.dataFileDao().selectDataFilesForGame(game.id)
        val uris = listOf(game.fileUri) + dataFiles.map { it.fileUri }
        val allDeleted = uris.map { deleteUri(it) }.all { it }
        mplaylibDb.dataFileDao().delete(dataFiles)
        mplaylibDb.gameDao().delete(listOf(game))
        return allDeleted
    }

    private fun deleteUri(uriString: String): Boolean {
        return runCatching {
            val uri = Uri.parse(uriString)
            when (uri.scheme) {
                "file" -> uri.path?.let { File(it) }?.let { !it.exists() || it.delete() } ?: false
                "content" -> DocumentsContract.deleteDocument(activity.activity().contentResolver, uri)
                else -> false
            }
        }.getOrDefault(false)
    }

    fun supportShortcuts(): Boolean {
        return shortcutsGenerator.supportShortcuts()
    }

    private fun ensureNotificationsPermissionAvailable(): Boolean {
        if (useLeanback || Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            return true
        }

        val permissionResult =
            ContextCompat.checkSelfPermission(
                activity.activity(),
                Manifest.permission.POST_NOTIFICATIONS,
            )

        if (permissionResult == PackageManager.PERMISSION_GRANTED) {
            return true
        }

        activity.activity().displayToast(R.string.game_interactor_notification_permission_required)
        return false
    }

    private fun ensureNotBusy(): Boolean {
        if (activity.isBusy()) {
            activity.activity().displayToast(R.string.game_interactory_busy)
            return false
        }
        return true
    }
}
