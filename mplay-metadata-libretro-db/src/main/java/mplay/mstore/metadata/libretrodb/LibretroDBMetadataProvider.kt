package mplay.mstore.metadata.libretrodb

import mplay.mstore.common.kotlin.filterNullable
import mplay.mstore.lib.library.GameSystem
import mplay.mstore.lib.library.SystemID
import mplay.mstore.lib.library.metadata.GameMetadata
import mplay.mstore.lib.library.metadata.GameMetadataProvider
import mplay.mstore.lib.storage.StorageFile
import mplay.mstore.metadata.libretrodb.db.LibretroDBManager
import mplay.mstore.metadata.libretrodb.db.LibretroDatabase
import mplay.mstore.metadata.libretrodb.db.entity.LibretroRom
import timber.log.Timber
import java.util.Locale

class LibretroDBMetadataProvider(private val ovgdbManager: LibretroDBManager) :
    GameMetadataProvider {
    companion object {
        private val THUMB_REPLACE = Regex("[&*/:`<>?\\\\|]")
        private val BAD_TAGS = Regex("\\((Beta|Proto|Demo|Sample|Pirate|Unl|Hack)", RegexOption.IGNORE_CASE)
        private val REGION_ORDER = listOf("usa", "world", "europe", "japan")
    }

    private val sortedSystemIds: List<String> by lazy {
        SystemID.values()
            .map { it.dbname }
            .sortedByDescending { it.length }
    }

    override suspend fun retrieveMetadata(storageFile: StorageFile): GameMetadata? {
        val db = ovgdbManager.dbInstance

        Timber.d("Looking metadata for file: $storageFile")

        val metadata =
            runCatching {
                findByCRC(storageFile, db)
                    ?: findBySerial(storageFile, db)
                    ?: findByFilename(db, storageFile)
                    ?: findByPathAndFilename(db, storageFile)
                    ?: findByCleanName(db, storageFile)
                    ?: findByUniqueExtension(storageFile)
                    ?: findByKnownSystem(storageFile)
                    ?: findByPathAndSupportedExtension(storageFile)
                    ?: findByDefaultDiscExtension(storageFile)
            }.getOrElse {
                Timber.e("Error in retrieving $storageFile metadata: $it... Skipping.")
                null
            }

        metadata?.let { Timber.d("Metadata retrieved for item: $it") }

        return metadata
    }

    private fun convertToGameMetadata(rom: LibretroRom): GameMetadata {
        val system = GameSystem.findById(rom.system!!)
        return GameMetadata(
            name = rom.name,
            romName = rom.romName,
            thumbnail = computeCoverUrl(system, rom.name),
            system = rom.system,
            developer = rom.developer,
        )
    }

    private suspend fun findByFilename(
        db: LibretroDatabase,
        file: StorageFile,
    ): GameMetadata? {
        return db.gameDao().findByFileName(file.name)
            .filterNullable { extractGameSystem(it).scanOptions.scanByFilename }
            ?.let { convertToGameMetadata(it) }
    }

    private suspend fun findByPathAndFilename(
        db: LibretroDatabase,
        file: StorageFile,
    ): GameMetadata? {
        return db.gameDao().findByFileName(file.name)
            .filterNullable { extractGameSystem(it).scanOptions.scanByPathAndFilename }
            .filterNullable { parentContainsSystem(file.path, extractGameSystem(it).id.dbname) }
            ?.let { convertToGameMetadata(it) }
    }

    /**
     * Mplay: files that are not the exact dumps the database knows (renamed, other sets) are
     * matched by their name without tags: "Contra (Konami) (USA).nes" -> "Contra (USA)".
     * This gives them the proper title and box art.
     */
    private suspend fun findByCleanName(
        db: LibretroDatabase,
        file: StorageFile,
    ): GameMetadata? {
        val system =
            file.systemID?.let { id -> GameSystem.all().firstOrNull { it.id == id } }
                ?: GameSystem.findByUniqueFileExtension(file.extension)
                ?: return null
        val base =
            file.extensionlessName
                .replace(Regex("\\([^)]*\\)|\\[[^\\]]*\\]"), " ")
                .replace(Regex("^\\s*\\d+\\s*[-.]\\s*"), "")
                .replace(Regex("\\s+"), " ")
                .trim()
        if (base.length < 2) return null
        val candidates =
            db.gameDao().findByBaseName(system.id.dbname, base, "$base (%")
                .filter { it.name != null && !BAD_TAGS.containsMatchIn(it.name) }
        if (candidates.isEmpty()) return null
        val ownTags = file.extensionlessName.lowercase(Locale.ROOT)
        val best =
            candidates.minByOrNull { rom ->
                val name = rom.name!!.lowercase(Locale.ROOT)
                val region = REGION_ORDER.indexOfFirst { name.contains("($it") || name.contains(", $it") }
                val sameRegion = REGION_ORDER.any { ownTags.contains(it) && name.contains(it) }
                (if (sameRegion) 0 else 100) + (if (region < 0) 50 else region) + name.length / 100
            } ?: return null
        return convertToGameMetadata(best)
    }

    private fun findByPathAndSupportedExtension(file: StorageFile): GameMetadata? {
        val system =
            sortedSystemIds
                .filter { parentContainsSystem(file.path, it) }
                .map { GameSystem.findById(it) }
                .filter { it.scanOptions.scanByPathAndSupportedExtensions }
                .firstOrNull { it.supportedExtensions.contains(file.extension) }

        return system?.let {
            GameMetadata(
                name = file.extensionlessName,
                romName = file.name,
                thumbnail = null,
                system = it.id.dbname,
                developer = null,
            )
        }
    }

    /**
     * Mplay: a .chd / .pbp / .cue / .m3u file that is not in a "psx" folder would be skipped.
     * Most of them are PlayStation games, so treat them as PS1.
     */
    private fun findByDefaultDiscExtension(file: StorageFile): GameMetadata? {
        if (file.extension.lowercase() !in setOf("chd", "pbp", "cue", "m3u")) return null
        return GameMetadata(
            name = file.extensionlessName,
            romName = file.name,
            thumbnail = null,
            system = mplay.mstore.lib.library.SystemID.PSX.dbname,
            developer = null,
        )
    }

    private fun parentContainsSystem(
        parent: String?,
        dbname: String,
    ): Boolean {
        return parent?.toLowerCase(Locale.getDefault())?.contains(dbname) == true
    }

    private suspend fun findByCRC(
        file: StorageFile,
        db: LibretroDatabase,
    ): GameMetadata? {
        if (file.crc == null || file.crc == "0") return null
        return file.crc?.let { crc32 -> db.gameDao().findByCRC(crc32) }
            ?.let { convertToGameMetadata(it) }
    }

    private suspend fun findBySerial(
        file: StorageFile,
        db: LibretroDatabase,
    ): GameMetadata? {
        if (file.serial == null) return null
        return db.gameDao().findBySerial(file.serial!!)
            ?.let { convertToGameMetadata(it) }
    }

    private fun findByKnownSystem(file: StorageFile): GameMetadata? {
        if (file.systemID == null) return null

        return GameMetadata(
            name = file.extensionlessName,
            romName = file.name,
            thumbnail = null,
            system = file.systemID!!.dbname,
            developer = null,
        )
    }

    private fun findByUniqueExtension(file: StorageFile): GameMetadata? {
        val system = GameSystem.findByUniqueFileExtension(file.extension)

        if (system?.scanOptions?.scanByUniqueExtension == false) {
            return null
        }

        val result =
            system?.let {
                GameMetadata(
                    name = file.extensionlessName,
                    romName = file.name,
                    thumbnail = null,
                    system = it.id.dbname,
                    developer = null,
                )
            }

        return result
    }

    private fun extractGameSystem(rom: LibretroRom): GameSystem {
        return GameSystem.findById(rom.system!!)
    }

    private fun computeCoverUrl(
        system: GameSystem,
        name: String?,
    ): String? {
        var systemName = system.libretroFullName

        // Specific mame version don't have any thumbnails in Libretro database
        if (system.id == SystemID.MAME2003PLUS) {
            systemName = "MAME"
        }

        if (name == null) {
            return null
        }

        val imageType = "Named_Boxarts"

        val thumbGameName = name.replace(THUMB_REPLACE, "_")

        return "http://thumbnails.libretro.com/$systemName/$imageType/$thumbGameName.png"
    }
}
