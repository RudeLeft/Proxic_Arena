package net.barnflix.proxic.deck

import kotlinx.coroutines.runBlocking
import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.ServerConfig
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.auth.Accounts
import net.barnflix.proxic.auth.Role
import net.barnflix.proxic.cards.CardFixtures
import net.barnflix.proxic.cards.CardListStore
import net.barnflix.proxic.cards.CardRow
import net.barnflix.proxic.createUser
import net.barnflix.proxic.findByName
import net.barnflix.proxic.hall.DeckRecords
import net.barnflix.proxic.hall.HallGameSource
import net.barnflix.proxic.hall.HallSeed
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.postgresql.ds.PGSimpleDataSource
import org.testcontainers.DockerClientFactory
import java.io.File
import java.util.UUID
import javax.sql.DataSource
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertIs
import kotlin.test.assertNotEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

/**
 * Spec 0289 (P13-02a) -- every Depot deck's pictures replaced once: a check
 * changes nothing, the replacing changes pictures only, a printing with no
 * picture is swapped and said, a deck being played waits, and the old
 * pictures come back exactly.
 */
class DeckPicturesTest {
    private var database: FreshDatabase? = null
    private lateinit var dataSource: DataSource
    private val dir = File("build/test-deck-pictures/" + UUID.randomUUID())
    private lateinit var rude: UUID
    private lateinit var pat: UUID
    private val decks by lazy { WorkingDecks(dataSource) }

    /** Fifteen cards of the test list, each one English printing with a picture: (name, set, number). */
    private lateinit var cards: List<Triple<String, String, String>>

    @BeforeTest
    fun start() {
        assumeTrue(
            runCatching { DockerClientFactory.instance().isDockerAvailable }.getOrDefault(false),
            "SKIPPED: Docker is not available (ADR 0001)",
        )
        database = TestPostgres.fresh()
        dataSource =
            PGSimpleDataSource().apply {
                setURL(database!!.jdbcUrl)
                user = database!!.username
                password = database!!.password
            }
        val accounts = Accounts(dataSource)
        accounts.createUser("RudeLeft", "a perfectly fine passphrase", Role.ADMIN)
        accounts.createUser("Pat", "a perfectly fine passphrase", Role.PLAYER)
        rude = accounts.findByName("RudeLeft")!!.userId
        pat = accounts.findByName("Pat")!!.userId
        CardListStore(dataSource).load(1, CardFixtures.cards.map(CardRow::from).asSequence())
        sql("UPDATE card_list_state SET live_slot = 1")
        cards =
            query(
                """
                SELECT name, set_code, collector_number FROM (
                  SELECT DISTINCT ON (name) name, set_code, collector_number FROM card_printing
                   WHERE content_kind = 'card' AND lang = 'en' AND image_png IS NOT NULL
                     AND coalesce(image_status, '') NOT IN ('missing', 'placeholder')
                     AND name NOT LIKE '%//%' AND type_line NOT LIKE 'Basic%' AND name NOT LIKE '%"%'
                   ORDER BY name, set_code, collector_number) n
                 ORDER BY name LIMIT 16
                """.trimIndent(),
            ) { Triple(it.getString(1), it.getString(2), it.getString(3)) }
        cards.forEach { (_, set, number) -> copied(set, number) }
    }

    @AfterTest
    fun stop() {
        database?.stop()
        dir.deleteRecursively()
    }

    private fun sql(statements: String) =
        dataSource.connection.use { c ->
            c.createStatement().use {
                it.execute(statements)
            }
        }

    private fun <T> query(
        q: String,
        row: (java.sql.ResultSet) -> T,
    ): List<T> =
        dataSource.connection.use { c ->
            c.createStatement().use { s -> s.executeQuery(q).use { r -> buildList { while (r.next()) add(row(r)) } } }
        }

    private fun int(q: String) = query(q) { it.getInt(1) }.single()

    /** The printing at [set] [number] copied, as the picture copy records it: its own picture in the store. */
    private fun copied(
        set: String,
        number: String,
    ) {
        val sha =
            "%064x".format(
                java.math.BigInteger(
                    1,
                    java.security.MessageDigest
                        .getInstance("SHA-256")
                        .digest("$set/$number".toByteArray()),
                ),
            )
        sql(
            """
            INSERT INTO art_asset (content_sha256, byte_size) VALUES ('$sha', 1000) ON CONFLICT DO NOTHING;
            INSERT INTO card_picture (printing_id, face, full_sha256, source, byte_size, copied_at, copied_by)
              SELECT id, 0, '$sha', image_png, 1000, now(), 'FILL' FROM card_printing
               WHERE set_code = '$set' AND collector_number = '$number' AND lang = 'en'
              ON CONFLICT DO NOTHING;
            """.trimIndent(),
        )
    }

    private fun line(
        i: Int,
        quantity: Int = 4,
    ) = cards[i].let { (name, set, number) -> WorkingLine(quantity, name, set.uppercase(), number) }

    /** Fifteen cards, four each: a legal 60. */
    private fun sixty() = (0 until 15).map { line(it) }

    private fun checker(script: String) =
        CardResolver(
            ServerConfig(
                "0.0.0.0",
                0,
                null,
                File(dir, "checker.jar")
                    .also {
                        it.parentFile.mkdirs()
                        it.writeText("stand-in")
                    }.path,
                dir.path,
            ),
            fakeChecker(File(dir, "checker-${UUID.randomUUID()}"), script),
        )

    private fun put(script: String = List(10) { "words" }.joinToString(",")) =
        WorkingDeckPut(dataSource, checker(script), pictures = null)

    private fun working(
        lines: List<WorkingLine>,
        name: String? = null,
    ): UUID {
        val id = decks.create(rude)
        if (name != null) assertEquals(WorkingRename.Renamed, decks.rename(rude, id, name))
        assertIs<SaveResult.Saved>(decks.save(rude, id, 1, lines))
        return id
    }

    private fun record(deckId: UUID) =
        DeckRecords.of(HallGameSource(dataSource).games(), rude)[deckId.toString()].let {
            (it?.wins ?: 0) to
                (it?.losses ?: 0)
        }

    private var playing = setOf<UUID>()

    private fun job(ready: Boolean = true) =
        DeckPictures(
            DeckPictureParts(
                dataSource,
                ArtStore(dir),
                checker(List(10) { "words" }.joinToString(",")),
                copy = null,
                turn = null,
                inPlay = { playing },
            ),
            ready = { ready },
            waitMillis = 50,
        )

    /** A deck in Deck Depot as the Windows app sent it: every line with a picture of its own. */
    private fun sent(name: String): UUID {
        val put = runBlocking { put().put(rude, working(sixty(), name), update = false, name = null) }
        val deck = assertIs<PutResult.Put>(put).deckId
        val old = OLD
        sql(
            """
            INSERT INTO art_asset (content_sha256, byte_size) VALUES ('$old', 10) ON CONFLICT DO NOTHING;
            UPDATE deck_entry SET art_sha256 = '$old' WHERE deck_id = '$deck';
            """.trimIndent(),
        )
        return deck
    }

    /** Everything a deck is, its pictures and backup apart, as one text. */
    private fun kept(deck: UUID) =
        query(
            """
            SELECT d::text || (SELECT string_agg(line_number || section || quantity || card_name, ',' ORDER BY line_number)
                                 FROM deck_entry e WHERE e.deck_id = d.deck_id)
                   || (SELECT coalesce(string_agg(s::text, ','), '-') FROM deck_share s WHERE s.deck_id = d.deck_id)
              FROM imported_deck d WHERE d.deck_id = '$deck'
            """.trimIndent(),
        ) { it.getString(1) }.single()

    /** Its lines whole, with their pictures. */
    private fun lines(deck: UUID) =
        query("SELECT e::text FROM deck_entry e WHERE deck_id = '$deck' ORDER BY line_number") { it.getString(1) }

    private fun oldPictures(deck: UUID) =
        int("SELECT count(*) FROM deck_entry WHERE deck_id = '$deck' AND art_sha256 = '$OLD'")

    private fun DeckPictures.until(state: String): DeckPicturesView {
        val end = System.nanoTime() + 60_000_000_000L
        while (view().state != state && System.nanoTime() < end) Thread.sleep(50)
        return view().also { assertEquals(state, it.state, it.problem) }
    }

    @Test
    fun `a check changes nothing, then only the pictures change, and putting them back is exact`() {
        val deck = sent("Goblins")
        sql(
            "INSERT INTO deck_share (share_id, deck_id, shared_with_user_id, created_by_user_id) " +
                "VALUES ('${UUID.randomUUID()}', '$deck', '$pat', '$rude')",
        )
        HallSeed.games(
            dataSource,
            listOf(rude, pat),
            listOf(deck) + HallSeed.decks(dataSource, listOf(pat), 1),
            12,
            numbers = false,
        )
        val was = kept(deck)
        val before = lines(deck)
        val won = record(deck)
        val job = job()

        assertTrue(job.check())
        val checked = job.view()
        assertEquals("CHECKED", checked.state)
        assertEquals(
            DeckPictureLine("Goblins", "RudeLeft", 15, 15, emptyList(), false),
            checked.decks.single { it.name == "Goblins" },
        )
        assertEquals(before, lines(deck), "a check changes nothing")

        assertTrue(job.start())
        val done = job.until("DONE")
        assertTrue(done.decks.all { it.done })
        assertEquals(0, oldPictures(deck))
        assertEquals(was, kept(deck), "its cards, name, icon, version and shares are as they were")
        assertEquals(won, record(deck))
        assertEquals(0L, done.oldBytes, "the old pictures are kept")

        assertTrue(job.putBack())
        assertEquals(before, lines(deck))
        assertEquals("NEW", job.view().state)
        assertNull(job.view().oldBytes)
        job.close()
    }

    @Test
    fun `a printing with no picture becomes the newest one that has, said by name, and comes back`() {
        val deck = sent("Goblins")
        val (name, set, number) = cards[0]
        val card = name.replace("'", "''")
        sql(
            """
            INSERT INTO card_printing SELECT (jsonb_populate_record(p, jsonb_build_object(
                'id', gen_random_uuid(), 'set_code', 'zzz', 'collector_number', '7', 'released_at', '2026-01-01'))).*
              FROM card_printing p WHERE set_code = '$set' AND collector_number = '$number' AND lang = 'en';
            UPDATE card_printing SET image_status = 'missing' WHERE name = '$card' AND set_code <> 'zzz';
            """.trimIndent(),
        )
        copied("zzz", "7")
        val before = lines(deck)
        val from = "$name (${set.uppercase()} $number) has no picture. It "
        val job = job()
        assertTrue(job.check())
        assertEquals(
            listOf("${from}becomes $name (ZZZ 7), the newest English printing that has one."),
            job
                .view()
                .decks
                .single()
                .notes,
        )
        assertEquals(1, job.view().swapped)
        assertTrue(job.start())
        assertEquals(
            listOf("${from}became $name (ZZZ 7), the newest English printing that has one."),
            job
                .until("DONE")
                .decks
                .single()
                .notes,
        )
        assertEquals(
            listOf("ZZZ 7"),
            query(
                "SELECT upper(set_code) || ' ' || collector_number FROM deck_entry " +
                    "WHERE deck_id = '$deck' AND card_name = '$card'",
            ) { it.getString(1) },
        )
        assertEquals(1, int("SELECT version FROM imported_deck WHERE deck_id = '$deck'"))
        assertTrue(job.putBack())
        assertEquals(before, lines(deck))
        job.close()
    }

    @Test
    fun `a line with no printing keeps its picture and is named`() {
        val deck = sent("Goblins")
        val first = "deck_id = '$deck' AND line_number = 1"
        sql("UPDATE deck_entry SET set_code = NULL, collector_number = NULL WHERE $first")
        val name = query("SELECT card_name FROM deck_entry WHERE $first") { it.getString(1) }
        val job = job()
        assertTrue(job.check())
        val line = job.view().decks.single()
        assertEquals(14, line.replaced)
        assertEquals(
            listOf(
                "1 card keeps the picture it has now, " +
                    "because this deck names no printing for it: ${name.single()}.",
            ),
            line.notes,
        )
        assertTrue(job.start())
        job.until("DONE")
        assertEquals(1, oldPictures(deck))
        job.close()
    }

    @Test
    fun `a deck being played waits, Stop stops, and a restart carries on`() {
        val busy = sent("Goblins")
        val free = sent("Elves")
        playing = setOf(busy)
        val first = job()
        assertTrue(first.check())
        assertTrue(first.start())
        val end = System.nanoTime() + 60_000_000_000L
        while (oldPictures(free) > 0 && System.nanoTime() < end) Thread.sleep(50)
        assertEquals(15, oldPictures(busy), "the deck in the game is untouched")
        assertEquals(listOf("Goblins"), first.view().waiting)
        first.close() // the server stops
        assertEquals("WORKING", first.view().state)

        val second = job()
        second.resume()
        assertTrue(second.stop())
        assertEquals("STOPPED", second.view().state)
        playing = emptySet()
        assertTrue(second.start())
        second.until("DONE")
        assertEquals(0, oldPictures(busy))
        assertTrue(second.deleteOld())
        assertNull(second.view().oldBytes)
        second.close()
    }

    @Test
    fun `Stop and Carry On at once never say done with a deck still waiting`() {
        val busy = sent("Goblins")
        playing = setOf(busy)
        val job = job()
        assertTrue(job.check())
        assertTrue(job.start())
        repeat(200) {
            assertTrue(job.stop(), "press $it")
            assertTrue(job.start(), "press $it")
        }
        playing = emptySet()
        job.until("DONE")
        assertEquals(0, oldPictures(busy))
        job.close()
    }

    @Test
    fun `nothing starts before the card pictures are all copied`() {
        sent("Goblins")
        assertEquals(false, job(ready = false).check())
        assertEquals("NEW", job(ready = false).view().state)
    }

    private companion object {
        /** The picture the Windows app sent. */
        val OLD = "a".repeat(64)
    }
}
