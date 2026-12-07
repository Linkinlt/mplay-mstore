package mplay.mstore.metadata.libretrodb.db.dao

import androidx.room.Dao
import androidx.room.Query
import mplay.mstore.metadata.libretrodb.db.entity.LibretroRom

@Dao
interface GameDao {
    @Query("SELECT * FROM games WHERE romName LIKE :romName")
    suspend fun findByName(romName: String): List<LibretroRom>?

    @Query("SELECT * FROM games WHERE romName = :romName LIMIT 1")
    suspend fun findByFileName(romName: String): LibretroRom?

    @Query("SELECT * FROM games WHERE crc32 = :crc LIMIT 1")
    suspend fun findByCRC(crc: String): LibretroRom?

    /** Mplay: games of one system whose name is [base] or starts with "[base] (". */
    @Query("SELECT * FROM games WHERE system = :system AND (name = :base OR name LIKE :pattern) LIMIT 60")
    suspend fun findByBaseName(
        system: String,
        base: String,
        pattern: String,
    ): List<LibretroRom>

    @Query("SELECT * FROM games WHERE serial = :serial LIMIT 1")
    suspend fun findBySerial(serial: String): LibretroRom?
}
