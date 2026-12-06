package mplay.mstore.app.shared.store

import java.io.File
import java.util.zip.ZipFile
import java.util.zip.ZipInputStream

/** Mplay: unpacks downloaded .zip files that hold normal game files. */
object ZipGameExtractor {
    private val EXTRACT_EXTENSIONS =
        setOf(
            "nes", "fds", "unf", "sfc", "smc", "gba", "gb", "gbc", "md", "gen", "smd", "sms", "gg",
            "32x", "n64", "z64", "v64", "nds", "pce", "a26", "a78", "lnx", "ngp", "ngc", "ws", "wsc",
            "iso", "img", "pbp", "chd", "m3u", "ccd",
        )

    /** 7-Zip files start with 37 7A BC AF 27 1C (common for PS1 games). */
    fun isSevenZip(file: File): Boolean =
        runCatching {
            file.inputStream().use { input ->
                val head = ByteArray(6)
                input.read(head) == 6 &&
                    head.contentEquals(byteArrayOf(0x37, 0x7A, 0xBC.toByte(), 0xAF.toByte(), 0x27, 0x1C))
            }
        }.getOrDefault(false)

    /** Same rule as zips: unpack 7z files that hold normal game files, then delete the archive. */
    fun extractSevenZipIfGame(archive: File): String {
        val names =
            org.apache.commons.compress.archivers.sevenz.SevenZFile(archive).use { z ->
                z.entries.filter { !it.isDirectory }.map { it.name }
            }
        val exts = names.map { it.substringAfterLast('.', "").lowercase() }.toSet()
        val isGame = exts.any { it in EXTRACT_EXTENSIONS } || exts.contains("cue") || exts.contains("bin")
        if (!isGame) return archive.name

        val outDir = File(archive.parentFile, archive.nameWithoutExtension)
        outDir.mkdirs()
        val canonicalOut = outDir.canonicalPath + File.separator
        org.apache.commons.compress.archivers.sevenz.SevenZFile(archive).use { z ->
            val buffer = ByteArray(256 * 1024)
            var entry = z.nextEntry
            while (entry != null) {
                val out = File(outDir, entry.name)
                if (!out.canonicalPath.startsWith(canonicalOut)) throw IllegalStateException("Bad 7z")
                if (entry.isDirectory) {
                    out.mkdirs()
                } else {
                    out.parentFile?.mkdirs()
                    out.outputStream().use { output ->
                        while (true) {
                            val read = z.read(buffer)
                            if (read < 0) break
                            output.write(buffer, 0, read)
                        }
                    }
                }
                entry = z.nextEntry
            }
        }
        archive.delete()
        return outDir.name
    }

    fun isZip(file: File): Boolean =
        runCatching {
            file.inputStream().use { input ->
                val head = ByteArray(4)
                input.read(head) == 4 && head[0] == 'P'.code.toByte() && head[1] == 'K'.code.toByte() &&
                    head[2] == 3.toByte() && head[3] == 4.toByte()
            }
        }.getOrDefault(false)

    /**
     * Extracts [zip] next to itself when it holds normal game files (nes, sfc, gba, cue/bin…)
     * and deletes the zip. Arcade zips (FBNeo/MAME sets) must stay zipped, so they are left alone.
     * Returns the name to show to the user.
     */
    fun extractIfGame(zip: File): String {
        val entries =
            ZipFile(zip).use { z ->
                z.entries().asSequence().filter { !it.isDirectory }.map { it.name }.toList()
            }
        val exts = entries.map { it.substringAfterLast('.', "").lowercase() }.toSet()
        val isGameZip = exts.any { it in EXTRACT_EXTENSIONS } || exts.contains("cue")
        if (!isGameZip) return zip.name

        val outDir = File(zip.parentFile, zip.nameWithoutExtension)
        outDir.mkdirs()
        val canonicalOut = outDir.canonicalPath + File.separator
        ZipInputStream(zip.inputStream().buffered()).use { zin ->
            var entry = zin.nextEntry
            while (entry != null) {
                val out = File(outDir, entry.name)
                if (!out.canonicalPath.startsWith(canonicalOut)) throw IllegalStateException("Bad zip")
                if (entry.isDirectory) {
                    out.mkdirs()
                } else {
                    out.parentFile?.mkdirs()
                    out.outputStream().use { zin.copyTo(it) }
                }
                entry = zin.nextEntry
            }
        }
        zip.delete()
        return outDir.name
    }
}
