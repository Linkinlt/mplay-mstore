/*
 * LocalGameLibraryProvider.kt
 *
 * Copyright (C) 2017 MplayLib Project
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <http://www.gnu.org/licenses/>.
 */

package mplay.mstore.lib.storage.local

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Environment
import androidx.core.net.toUri
import androidx.leanback.preference.LeanbackPreferenceFragment
import mplay.mstore.common.kotlin.extractEntryToFile
import mplay.mstore.common.kotlin.isZipped
import mplay.mstore.lib.R
import mplay.mstore.lib.library.GameSystem
import mplay.mstore.lib.library.db.entity.DataFile
import mplay.mstore.lib.library.db.entity.Game
import mplay.mstore.lib.preferences.SharedPreferencesHelper
import mplay.mstore.lib.storage.BaseStorageFile
import mplay.mstore.lib.storage.DirectoriesManager
import mplay.mstore.lib.storage.RomFiles
import mplay.mstore.lib.storage.StorageFile
import mplay.mstore.lib.storage.StorageProvider
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flow
import java.io.File
import java.io.InputStream
import java.util.zip.ZipInputStream

class LocalStorageProvider(
    private val context: Context,
    private val directoriesManager: DirectoriesManager,
) : StorageProvider {
    override val id: String = "local"

    override val name: String = context.getString(R.string.local_storage)

    override val uriSchemes = listOf("file")

    override val prefsFragmentClass: Class<LeanbackPreferenceFragment>? = null

    override val enabledByDefault = true

    override fun listBaseStorageFiles(): Flow<List<BaseStorageFile>> {
        // Mplay: when we can read the whole storage, scan every folder on the device
        // (internal storage + USB / SD card), like PS1 emulators do. Otherwise keep the
        // old behaviour: only the chosen folder or the app's own roms folder.
        if (hasFullStorageAccess(context)) {
            return walkAllStorage()
        }
        return walkDirectory(getExternalFolder() ?: directoriesManager.getInternalRomsDirectory())
    }

    private fun walkAllStorage(): Flow<List<BaseStorageFile>> =
        flow {
            val roots = linkedMapOf<String, File>()
            fun addRoot(file: File?) {
                if (file == null || !file.isDirectory || !file.canRead()) return
                val key = runCatching { file.canonicalPath }.getOrDefault(file.absolutePath)
                roots.putIfAbsent(key, file)
            }

            addRoot(Environment.getExternalStorageDirectory())
            // USB drives and SD cards are mounted under /storage/<id> (and /mnt/media_rw on some TVs).
            listOf(File("/storage"), File("/mnt/usb"), File("/mnt/usb_storage"), File("/mnt/media_rw"))
                .flatMap { it.listFiles()?.toList() ?: emptyList() }
                .filterNot { it.name == "self" || it.name == "emulated" }
                .forEach { addRoot(it) }
            addRoot(getExternalFolder())
            addRoot(directoriesManager.getInternalRomsDirectory())

            val extensions = scannedExtensions()
            val visited = mutableSetOf<String>()
            val queue = ArrayDeque(roots.values.map { it to 0 })

            while (queue.isNotEmpty()) {
                val (directory, depth) = queue.removeFirst()
                val key = runCatching { directory.canonicalPath }.getOrDefault(directory.absolutePath)
                if (!visited.add(key)) continue

                val children = directory.listFiles() ?: continue
                val files = mutableListOf<BaseStorageFile>()
                for (child in children) {
                    if (child.name.startsWith(".")) continue
                    if (child.isDirectory) {
                        if (depth < MAX_SCAN_DEPTH && child.name !in SKIPPED_FOLDERS) {
                            queue.addLast(child to depth + 1)
                        }
                    } else if (child.extension.lowercase() in extensions) {
                        files.add(BaseStorageFile(child.name, child.length(), child.toUri(), child.path))
                    }
                }
                if (files.isNotEmpty()) emit(files)
            }
        }

    private fun scannedExtensions(): Set<String> =
        (GameSystem.getSupportedExtensions() + GameSystem.all().flatMap { it.uniqueExtensions } + EXTRA_EXTENSIONS)
            .map { it.lowercase() }
            .toSet()

    override fun getStorageFile(baseStorageFile: BaseStorageFile): StorageFile? {
        return DocumentFileParser.parseDocumentFile(context, baseStorageFile)
    }

    private fun getExternalFolder(): File? {
        val prefString = context.getString(R.string.pref_key_legacy_external_folder)
        val preferenceManager = SharedPreferencesHelper.getLegacySharedPreferences(context)
        return preferenceManager.getString(prefString, null)?.let { File(it) }
    }

    private fun walkDirectory(rootDirectory: File): Flow<List<BaseStorageFile>> =
        flow {
            val directories = mutableListOf(rootDirectory)

            while (directories.isNotEmpty()) {
                val directory = directories.removeAt(0)
                val groups =
                    directory.listFiles()
                        ?.filterNot { it.name.startsWith(".") }
                        ?.groupBy { it.isDirectory } ?: mapOf()

                val newDirectories = groups[true] ?: listOf()
                val newFiles = groups[false] ?: listOf()

                directories.addAll(newDirectories)
                emit((newFiles.map { BaseStorageFile(it.name, it.length(), it.toUri(), it.path) }))
            }
        }

    // There is no need to handle anything. Data file have to be in the same directory for detection we expect them
    // to still be there.
    private fun getDataFile(dataFile: DataFile): File {
        val dataFilePath = Uri.parse(dataFile.fileUri).path
        return File(dataFilePath)
    }

    private fun getGameRom(game: Game): File {
        val gamePath = Uri.parse(game.fileUri).path
        val originalFile = File(gamePath)
        if (!originalFile.isZipped() || originalFile.name == game.fileName) {
            return originalFile
        }

        val cacheFile = GameCacheUtils.getCacheFileForGame(LOCAL_STORAGE_CACHE_SUBFOLDER, context, game)
        if (cacheFile.exists()) {
            return cacheFile
        }

        if (originalFile.isZipped()) {
            val stream = ZipInputStream(originalFile.inputStream())
            stream.extractEntryToFile(game.fileName, cacheFile)
        }

        return cacheFile
    }

    override fun getGameRomFiles(
        game: Game,
        dataFiles: List<DataFile>,
        allowVirtualFiles: Boolean,
    ): RomFiles {
        return RomFiles.Standard(listOf(getGameRom(game)) + dataFiles.map { getDataFile(it) })
    }

    override fun getInputStream(uri: Uri): InputStream {
        return File(uri.path).inputStream()
    }

    companion object {
        const val LOCAL_STORAGE_CACHE_SUBFOLDER = "local-storage-games"

        private const val MAX_SCAN_DEPTH = 12

        // Folders that never hold games and can be huge or unreadable.
        private val SKIPPED_FOLDERS = setOf("Android", "LOST.DIR", "System Volume Information", "\$RECYCLE.BIN")

        // Archives, disc images, BIOS and multi-disc lists that belong with games.
        private val EXTRA_EXTENSIONS = listOf("zip", "bin", "cue", "m3u", "img", "ccd", "sub", "chd", "iso", "pbp", "rom")

        /** True when the app may read every folder (all-files access, or the old storage permission). */
        fun hasFullStorageAccess(context: Context): Boolean {
            return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                Environment.isExternalStorageManager()
            } else {
                context.checkSelfPermission(Manifest.permission.READ_EXTERNAL_STORAGE) ==
                    PackageManager.PERMISSION_GRANTED
            }
        }
    }
}
