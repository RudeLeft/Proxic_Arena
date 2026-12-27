package net.barnflix.proxic.deck.pictures

import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.auth.accounts.Accounts
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.base.Database
import net.barnflix.proxic.createUser
import net.barnflix.proxic.findByName
import net.barnflix.proxic.start.ServerConfig
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.slf4j.LoggerFactory
import org.testcontainers.DockerClientFactory
import java.io.File
import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.time.ZoneOffset
import java.util.UUID
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

/**
 * Spec 0052, F-0052-D and F-0052-E — the weekly picture clean-up keeps what
 * a deck or a running game uses, marks the rest unused, deletes it only
 * after 30 unused days, and deletes old files no picture row knows.
 */
class PictureCleanupTest {
    private var container: FreshDatabase? = null
    private lateinit var db: Database
    private val root = File("build/test-data/pictures-" + UUID.randomUUID())
    private lateinit var owner: UUID
    private val start: Instant = Instant.parse("2026-11-02T12:00:00Z")

    @BeforeTest
    fun setUp() {
        assumeTrue(
            runCatching { DockerClientFactory.instance().isDockerAvailable }.getOrDefault(false),
            "SKIPPED: Docker is not available (ADR 0001)",
        )
        val c = TestPostgres.fresh().also { container = it }
        db =
            Database
                .connect(
                    ServerConfig(
                        host = "0.0.0.0",
                        port = 0,
                        databaseUrl = c.jdbcUrl,
                        forgeWorkerJar = null,
                        dataRoot = root.path,
                        databasePasswordValue = c.password,
                        databaseUserValue = c.username,
                    ),
                )!!
                .also { it.migrate() }
        val accounts = Accounts(db.dataSource())
        accounts.createUser("RudeLeft", "a password long enough", Role.ADMIN)
        owner = accounts.findByName("RudeLeft")!!.userId
    }

    @AfterTest
    fun tearDown() {
        if (::db.isInitialized) db.close()
        container?.stop()
        root.deleteRecursively()
    }

    private fun sha(n: Int) = n.toString().padStart(64, '0')

    /** A stored picture: its row and its files (original, table copy, close-up), [age] old on disk. */
    private fun picture(
        n: Int,
        age: Duration = Duration.ofDays(60),
    ): String {
        val hash = sha(n)
        db.dataSource().connection.use { connection ->
            connection.prepareStatement("INSERT INTO art_asset (content_sha256, byte_size) VALUES (?, 3)").use {
                it.setString(1, hash)
                it.executeUpdate()
            }
        }
        files(hash, age)
        return hash
    }

    private fun files(
        hash: String,
        age: Duration,
    ) {
        for ((folder, ext) in listOf("original" to "png", "display" to "jpg", "zoom" to "jpg")) {
            val file = File(root, "art/$folder/${hash.substring(0, 2)}/$hash.$ext")
            file.parentFile.mkdirs()
            file.writeBytes(byteArrayOf(1, 2, 3))
            file.setLastModified(start.minus(age).toEpochMilli())
        }
    }

    private fun stored(hash: String) = File(root, "art/original/${hash.substring(0, 2)}/$hash.png").isFile

    private fun rowExists(hash: String): Boolean =
        db.dataSource().connection.use { connection ->
            connection.prepareStatement("SELECT 1 FROM art_asset WHERE content_sha256 = ?").use {
                it.setString(1, hash)
                it.executeQuery().use { rows -> rows.next() }
            }
        }

    /** A deck using [hash] as a card picture (or, with [crop], as an art crop). */
    private fun deckUsing(
        hash: String,
        crop: Boolean = false,
    ): UUID {
        val deckId = UUID.randomUUID()
        db.dataSource().connection.use { connection ->
            connection
                .prepareStatement(
                    """
                    INSERT INTO imported_deck
                        (deck_id, display_name, source_filename, package_sha256, total_cards,
                         distinct_cards, import_schema_version, owner_user_id)
                    VALUES (?, ?, 'd.zip', ?, 60, 1, 1, ?)
                    """.trimIndent(),
                ).use {
                    it.setObject(1, deckId)
                    it.setString(2, "Deck $deckId")
                    it.setString(
                        3,
                        UUID
                            .randomUUID()
                            .toString()
                            .replace("-", "")
                            .repeat(2),
                    )
                    it.setObject(4, owner)
                    it.executeUpdate()
                }
            val sql =
                if (crop) {
                    "INSERT INTO deck_crop_art (deck_id, face_name, art_sha256) VALUES (?, 'mountain', ?)"
                } else {
                    """
                    INSERT INTO deck_entry (deck_id, line_number, quantity, card_name, source_text,
                                            resolution_status, art_sha256)
                    VALUES (?, 1, 60, 'Mountain', '60 Mountain', 'RESOLVED', ?)
                    """.trimIndent()
                }
            connection.prepareStatement(sql).use {
                it.setObject(1, deckId)
                it.setString(2, hash)
                it.executeUpdate()
            }
        }
        return deckId
    }

    private fun deleteDeck(deckId: UUID) {
        db.dataSource().connection.use { connection ->
            connection.prepareStatement("DELETE FROM imported_deck WHERE deck_id = ?").use {
                it.setObject(1, deckId)
                it.executeUpdate()
            }
        }
    }

    private fun cleanupAt(
        day: Long,
        inPlay: Set<String> = emptySet(),
    ) = PictureCleanup(
        db.dataSource(),
        root,
        { inPlay },
        Clock.fixed(start.plus(Duration.ofDays(day)), ZoneOffset.UTC),
    )

    /** Spec 0270 -- the picture copy holds [full] (and [crop]) for a printing. */
    private fun copyHolds(
        full: String,
        crop: String? = null,
    ) = db.dataSource().connection.use { connection ->
        connection
            .prepareStatement(
                """
                INSERT INTO card_picture (printing_id, face, full_sha256, crop_sha256, source, byte_size,
                                          copied_at, copied_by)
                VALUES (?, 0, ?, ?, 'https://cards.scryfall.io/png/front/x.png?1', 3, now(), 'FILL')
                """.trimIndent(),
            ).use {
                it.setObject(1, UUID.randomUUID())
                it.setString(2, full)
                it.setString(3, crop)
                it.executeUpdate()
            }
    }

    /**
     * Spec 0270, F-0270-I: the weekly clean-up never deletes a picture the
     * copy holds (close-up or art crop), however long no deck uses it; once
     * the copy lets one go (Scryfall replaced it), it goes like any other.
     */
    @Test
    fun `F-0270-I the picture copy's pictures are kept, and one it lets go is cleaned up`() {
        val full = picture(21)
        val crop = picture(22)
        val loose = picture(23)
        copyHolds(full, crop)
        assertEquals(1, cleanupAt(0).run().markedUnused, "only the picture nothing holds is marked")
        cleanupAt(40).run()
        assertTrue(stored(full) && rowExists(full), "the copy's close-up stays")
        assertTrue(stored(crop) && rowExists(crop), "the copy's art crop stays")
        assertFalse(stored(loose) || rowExists(loose), "a picture nothing holds goes after 30 days")
        db.dataSource().connection.use { c -> c.createStatement().use { it.execute("DELETE FROM card_picture") } }
        cleanupAt(41).run()
        assertTrue(stored(full), "let go today: kept 30 days from now")
        cleanupAt(72).run()
        assertFalse(stored(full) || rowExists(full), "let go 31 days ago, used by no deck: deleted")
    }

    /**
     * Spec 0161 ("Keep 30 days"): the files the WebP job retired are deleted
     * once they have been retired 30 days, the younger ones kept; a live
     * picture's files, however old, are never touched by it.
     */
    @Test
    fun `F-0161-D retired files go after 30 days, younger ones stay, and live pictures are untouched`() {
        val used = picture(4, age = Duration.ofDays(400))
        deckUsing(used)
        val retired = File(root, "art/retired")

        fun retiredFile(
            name: String,
            days: Long,
        ) = File(retired, "original/${used.substring(0, 2)}/$name").apply {
            parentFile.mkdirs()
            writeBytes(ByteArray(1_000))
            setLastModified(start.minus(Duration.ofDays(days)).toEpochMilli())
        }
        val old = retiredFile("$used.png", 31)
        val oldCopy =
            File(retired, "zoom/${used.substring(0, 2)}/$used.webp").apply {
                parentFile.mkdirs()
                writeBytes(ByteArray(500))
                setLastModified(start.minus(Duration.ofDays(45)).toEpochMilli())
            }
        val young = retiredFile("$used.jpg", 29)

        val report = cleanupAt(0).run()

        assertEquals(2, report.retiredFiles)
        assertFalse(old.exists() || oldCopy.exists(), "retired more than 30 days ago: deleted")
        assertTrue(young.isFile, "retired 29 days ago: kept")
        assertTrue(report.bytesFreed >= 1_500)
        assertTrue(stored(used) && rowExists(used), "a live picture is untouched, however old its files")
        assertEquals(0, cleanupAt(1).run().retiredFiles, "nothing more until the young one is past 30 days")
        assertEquals(1, cleanupAt(2).run().retiredFiles)
        assertFalse(young.exists())
    }

    @Test
    fun `a picture a deck uses is never touched, and an unused one goes after 30 days`() {
        val used = picture(1)
        val crop = picture(2)
        val dropped = picture(3)
        deckUsing(used)
        deckUsing(crop, crop = true)
        val gone = deckUsing(dropped)
        deleteDeck(gone)

        val first = cleanupAt(0).run()
        assertEquals(1, first.markedUnused, "only the dropped deck's picture is unused")
        assertEquals(0, first.deleted, "unused today is not unused for 30 days")
        assertTrue(stored(dropped))

        assertEquals(0, cleanupAt(29).run().deleted)
        val later = cleanupAt(31).run()
        assertEquals(1, later.deleted)
        assertFalse(stored(dropped) || rowExists(dropped), "row and files go")
        assertTrue(stored(used) && stored(crop), "a card picture and an art crop a deck uses stay")
        assertTrue(rowExists(used) && rowExists(crop))
        assertTrue(later.bytesFreed > 0)
    }

    @Test
    fun `a picture used again loses its mark`() {
        val picture = picture(4)
        cleanupAt(0).run()
        deckUsing(picture)
        val report = cleanupAt(31).run()
        assertEquals(1, report.inUseAgain)
        assertEquals(0, report.deleted)
        assertTrue(stored(picture))
    }

    @Test
    fun `a running game's picture is kept, and so is one stored again lately`() {
        val playing = picture(5)
        val resent = picture(6)
        cleanupAt(0).run()
        files(resent, Duration.ofDays(-30))
        val report = cleanupAt(31, inPlay = setOf(playing)).run()
        assertEquals(0, report.deleted)
        assertTrue(stored(playing) && stored(resent))
    }

    @Test
    fun `old files no picture row knows are deleted, new ones kept`() {
        val failedOld = sha(7)
        val failedNew = sha(8)
        files(failedOld, Duration.ofDays(40))
        files(failedNew, Duration.ofDays(2))
        val report = cleanupAt(0).run()
        assertEquals(3, report.orphanFiles, "the old one's original, table copy and close-up")
        assertFalse(stored(failedOld))
        assertTrue(stored(failedNew))
    }

    /** Spec 0121's files: both WebP copies and the mark that one was no lighter. */
    private fun webpFiles(
        hash: String,
        age: Duration,
    ): List<File> =
        listOf("display" to "webp", "zoom" to "webp", "zoom" to PictureCopies.NO_WEBP).map { (folder, ext) ->
            File(root, "art/$folder/${hash.substring(0, 2)}/$hash.$ext").apply {
                parentFile.mkdirs()
                writeBytes(byteArrayOf(4, 5))
                setLastModified(start.minus(age).toEpochMilli())
            }
        }

    @Test
    fun `F-0121-E a picture's WebP files go with its row, old orphan WebP files go, and used ones stay`() {
        val used = picture(10)
        val dropped = picture(11)
        val playing = picture(12)
        val usedWebp = webpFiles(used, Duration.ofDays(60))
        val droppedWebp = webpFiles(dropped, Duration.ofDays(60))
        val playingWebp = webpFiles(playing, Duration.ofDays(60))
        deckUsing(used)
        cleanupAt(0).run()
        val later = cleanupAt(31, inPlay = setOf(playing)).run()
        assertEquals(1, later.deleted, "only the unused picture no game shows")
        assertTrue(droppedWebp.none { it.isFile }, "its WebP copies and mark go with its row")
        assertEquals(0, later.orphanFiles, "with its row, not swept up afterwards as strays")
        assertTrue(usedWebp.all { it.isFile }, "a deck's picture keeps its WebP copies")
        assertTrue(playingWebp.all { it.isFile }, "a running game's picture keeps them")

        // Ages from `start`; this run is on day 31: 40 and 2 days old then.
        val orphanOld = webpFiles(sha(13), Duration.ofDays(9))
        val orphanNew = webpFiles(sha(14), Duration.ofDays(-29))
        val swept = cleanupAt(31).run()
        assertTrue(swept.orphanFiles >= orphanOld.size)
        assertTrue(orphanOld.none { it.isFile }, "WebP files no row knows, past the 30 days (40 here), are deleted")
        assertTrue(orphanNew.all { it.isFile }, "newer ones are kept")
    }

    @Test
    fun `the weekly schedule runs it and says what it did`() {
        val unused = picture(9)
        val schedule = PictureCleanupSchedule(cleanupAt(0), LoggerFactory.getLogger("test"))
        schedule.runQuietly()
        db.dataSource().connection.use { connection ->
            connection.prepareStatement("SELECT unused_since FROM art_asset WHERE content_sha256 = ?").use {
                it.setString(1, unused)
                it.executeQuery().use { rows ->
                    assertTrue(rows.next() && rows.getTimestamp(1) != null, "marked by a scheduled run")
                }
            }
        }
    }
}
