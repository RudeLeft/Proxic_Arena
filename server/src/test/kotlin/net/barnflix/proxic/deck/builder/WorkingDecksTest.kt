package net.barnflix.proxic.deck.builder

import kotlinx.coroutines.runBlocking
import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.auth.accounts.Accounts
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.base.inTransaction
import net.barnflix.proxic.cards.CardFixtures
import net.barnflix.proxic.cards.CardListStore
import net.barnflix.proxic.cards.CardRow
import net.barnflix.proxic.createUser
import net.barnflix.proxic.deck.check.CardResolver
import net.barnflix.proxic.deck.check.fakeChecker
import net.barnflix.proxic.deck.depot.DepotReprint
import net.barnflix.proxic.deck.depot.Reprint
import net.barnflix.proxic.deck.depot.ReprintResult
import net.barnflix.proxic.deck.pictures.StoredArt
import net.barnflix.proxic.deck.print.LeftOutView
import net.barnflix.proxic.deck.print.NoPictureView
import net.barnflix.proxic.deck.print.PrintBroughtView
import net.barnflix.proxic.deck.print.PrintCards
import net.barnflix.proxic.deck.print.PrintCount
import net.barnflix.proxic.deck.saveArtRows
import net.barnflix.proxic.findByName
import net.barnflix.proxic.hall.DeckRecords
import net.barnflix.proxic.hall.HallGameSource
import net.barnflix.proxic.hall.HallSeed
import net.barnflix.proxic.start.ServerConfig
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.postgresql.ds.PGSimpleDataSource
import org.testcontainers.DockerClientFactory
import java.io.File
import java.util.UUID
import java.util.concurrent.CompletableFuture
import java.util.concurrent.TimeUnit
import javax.sql.DataSource
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertIs
import kotlin.test.assertNotEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

/**
 * The owner's choice: working decks and Put in
 * Deck Depot against a real PostgreSQL, the test card file as the live card
 * list, copied pictures recorded as the picture copy records them, and a
 * stand-in card checker (FakeChecker) as the engine's resolve. What the
 * server stored is read back from its own tables.
 */
class WorkingDecksTest {
    private var database: FreshDatabase? = null
    private lateinit var dataSource: DataSource
    private val dir = File("build/test-working-decks/" + UUID.randomUUID())
    private lateinit var rude: UUID
    private lateinit var pat: UUID
    private val decks by lazy { WorkingDecks(dataSource) }
    private val tabs by lazy { WorkingDeckTabs(dataSource) }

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

    /** A Depot deck's list as one fingerprint. */
    private fun cardsOf(deck: UUID) =
        query(
            "SELECT md5(string_agg(card_name || quantity, ',' ORDER BY line_number)) " +
                "FROM deck_entry WHERE deck_id = '$deck'",
        ) { it.getString(1) }.single()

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

    /** [meanwhile] is done as the engine is asked, while Put in Deck Depot or a new printing waits for it. */
    private fun checker(
        script: String,
        meanwhile: () -> Unit = {},
    ): CardResolver {
        val start = fakeChecker(File(dir, "checker-${UUID.randomUUID()}"), script)
        return CardResolver(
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
        ) { jar ->
            meanwhile()
            start(jar)
        }
    }

    private fun put(
        script: String = List(10) { "words" }.joinToString(","),
        meanwhile: () -> Unit = {},
    ) = WorkingDeckPut(dataSource, checker(script, meanwhile), pictures = null)

    private fun reprints(meanwhile: () -> Unit = {}) =
        DepotReprint(dataSource, checker(List(10) { "words" }.joinToString(","), meanwhile), pictures = null)

    /** A card of [sixty] with another English printing, its picture copied: its line, and that set and number. */
    private fun otherPrinting(): Pair<WorkingLine, Pair<String, String>> {
        val (i, other) =
            cards.indices
                .take(15)
                .firstNotNullOf { at ->
                    val (name, set, number) = cards[at]
                    query(
                        "SELECT set_code, collector_number FROM card_printing WHERE name = '${name.replace(
                            "'",
                            "''",
                        )}' " +
                            "AND lang = 'en' AND image_png IS NOT NULL " +
                            "AND NOT (set_code = '$set' AND collector_number = '$number') " +
                            "ORDER BY set_code, collector_number LIMIT 1",
                    ) { it.getString(1) to it.getString(2) }.firstOrNull()?.let { at to it }
                }
        copied(other.first, other.second)
        return line(i) to (other.first.uppercase() to other.second)
    }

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

    @Test
    fun `refusals come back in the import's own words, every reason named`() {
        val lines = listOf(line(0, quantity = 5)) + (1 until 10).map { line(it) }
        val result = runBlocking { put().put(rude, working(lines), update = false, name = null) }
        assertIs<PutResult.Refused>(result)
        assertEquals("DECK_NOT_LEGAL", result.code)
        assertEquals(
            listOf(
                "Open Format requires at least 60 cards. This deck has 41.",
                "Open Format allows at most 4 copies of \"${cards[0].first}\". This deck has 5.",
            ),
            result.problems,
        )
        assertEquals(0, int("SELECT count(*) FROM imported_deck"), "nothing reached Deck Depot")
        assertEquals(
            10,
            decks
                .get(
                    rude,
                    decks
                        .list(rude)
                        .single()
                        .workingDeckId
                        .let(UUID::fromString),
                )!!
                .lines.size,
            "it stays, saved",
        )
    }

    @Test
    fun `the engine's refusal names the card, as an import's does`() {
        val result = runBlocking { put("notfound").put(rude, working(sixty()), update = false, name = null) }
        assertIs<PutResult.Refused>(result)
        assertEquals("CARDS_NOT_RESOLVED", result.code)
        assertEquals(listOf("Line 1, ${cards[0].first}: Arena doesn't know this card yet."), result.problems)
    }

    @Test
    fun `a name already used by a deck, working or in Deck Depot, gets the next free one offered`() {
        val first = working(sixty())
        assertIs<PutResult.Put>(runBlocking { put().put(rude, first, update = false, name = "Goblins") })
        val second = decks.create(rude)
        assertEquals(WorkingRename.Taken("GOBLINS 2"), decks.rename(rude, second, "GOBLINS"))
        assertEquals(WorkingRename.Renamed, decks.rename(rude, second, "Goblins 2"))
        assertEquals(WorkingRename.Taken("Goblins 3"), decks.rename(rude, decks.create(rude), "Goblins 2"))
        val taken = runBlocking { put().put(rude, working(sixty()), update = false, name = "Goblins") }
        assertEquals(PutResult.NameTaken("Goblins", "Goblins 3"), taken)
        // New Decks are named "New Deck", "New Deck 2"...
        assertEquals(listOf("Goblins", "Goblins 2", "New Deck", "New Deck 2"), decks.list(rude).map { it.displayName })
    }

    @Test
    fun `a card with no picture on any printing waits for it, named`() {
        val name = cards[3].first
        sql("UPDATE card_printing SET image_status = 'missing' WHERE name = '${name.replace("'", "''")}'")
        val id = working(sixty())
        val put = put()
        assertEquals(listOf(name), put.waits(decks.get(rude, id)!!.lines))
        val result = runBlocking { put.put(rude, id, update = false, name = null) }
        assertIs<PutResult.Refused>(result)
        assertEquals(listOf("Waits for the picture of $name"), result.problems)
    }

    @Test
    fun `a printing with no picture is refused by name when another printing has one`() {
        val (name, set, number) =
            query(
                """
                SELECT p.name, p.set_code, p.collector_number FROM card_printing p
                 WHERE p.content_kind = 'card' AND p.name NOT LIKE '%//%' AND p.type_line NOT LIKE 'Basic%'
                   AND (SELECT count(*) FROM card_printing o WHERE o.name = p.name AND o.image_png IS NOT NULL) > 1
                 ORDER BY p.name, p.set_code
                """.trimIndent(),
            ) { Triple(it.getString(1), it.getString(2), it.getString(3)) }.first { c ->
                cards.none {
                    it.first ==
                        c.first
                }
            }
        sql(
            "UPDATE card_printing SET image_status = 'placeholder' " +
                "WHERE set_code = '$set' AND collector_number = '$number'",
        )
        val lines = (0 until 14).map { line(it) } + WorkingLine(4, name, set.uppercase(), number)
        val result = runBlocking { put().put(rude, working(lines), update = false, name = null) }
        assertIs<PutResult.Refused>(result)
        assertEquals("PICTURE_MISSING", result.code)
        assertEquals(
            listOf("$name (${set.uppercase()} $number) has no picture: choose a printing that has one"),
            result.problems,
        )
    }

    @Test
    fun `Update keeps the deck and its shares, a card change restarts the record, a rename keeps it`() {
        val id = working(sixty(), name = "Red Burn")
        val first = runBlocking { put().put(rude, id, update = false, name = null) }
        assertIs<PutResult.Put>(first)
        val deck = first.deckId
        assertNull(
            query("SELECT package_sha256 FROM imported_deck WHERE deck_id = '$deck'") { it.getString(1) }.single(),
        )
        assertEquals(15, int("SELECT count(*) FROM deck_entry WHERE deck_id = '$deck' AND art_sha256 IS NOT NULL"))
        assertEquals(deck, decks.get(rude, id)!!.originDeckId, "the working deck now belongs with it")
        sql(
            """
            UPDATE imported_deck SET icon = 'dragon' WHERE deck_id = '$deck';
            INSERT INTO deck_share (share_id, deck_id, shared_with_user_id, created_by_user_id)
              VALUES ('${UUID.randomUUID()}', '$deck', '$pat', '$rude');
            """.trimIndent(),
        )
        val patDeck = HallSeed.decks(dataSource, listOf(pat), 1)
        HallSeed.games(dataSource, listOf(rude, pat), listOf(deck) + patDeck, 12, numbers = false)
        val before = record(deck)
        assertTrue(before.first + before.second > 0, "the deck has a record: $before")

        // A new name only: the same deck, the record stays.
        assertEquals(WorkingRename.Renamed, decks.rename(rude, id, "Red Burn Mk II"))
        val renamed = runBlocking { put().put(rude, id, update = true, name = null) }
        assertEquals(PutResult.Put(deck, "Red Burn Mk II", updated = true), renamed)
        assertEquals(1, int("SELECT version FROM imported_deck WHERE deck_id = '$deck'"))
        assertEquals(before, record(deck))

        // Two cards swapped: version 2, the record starts again at 0-0.
        val swapped = sixty().dropLast(1) + line(14, quantity = 2) + line(15, quantity = 2)
        assertIs<SaveResult.Saved>(decks.save(rude, id, decks.get(rude, id)!!.revision, swapped))
        val updated = runBlocking { put().put(rude, id, update = true, name = null) }
        assertEquals(PutResult.Put(deck, "Red Burn Mk II", updated = true, otherCards = true), updated)
        assertEquals(
            listOf("Red Burn Mk II|dragon|2|60"),
            query("SELECT display_name, icon, version, total_cards FROM imported_deck WHERE deck_id = '$deck'") {
                "${it.getString(1)}|${it.getString(2)}|${it.getInt(3)}|${it.getInt(4)}"
            },
        )
        assertEquals(1, int("SELECT count(*) FROM deck_share WHERE deck_id = '$deck'"), "still shared")
        assertEquals(
            2,
            int(
                "SELECT quantity FROM deck_entry WHERE deck_id = '$deck' AND card_name = '${cards[15].first.replace(
                    "'",
                    "''",
                )}'",
            ),
        )
        assertEquals(0 to 0, record(deck))

        // Add as a new deck: two decks; the original keeps its version and record.
        val added = runBlocking { put().put(rude, id, update = false, name = "Red Burn Mk III") }
        assertIs<PutResult.Put>(added)
        assertNotEquals(deck, added.deckId)
        assertEquals(2, int("SELECT count(*) FROM imported_deck WHERE owner_user_id = '$rude'"))
        assertEquals(2, int("SELECT version FROM imported_deck WHERE deck_id = '$deck'"))
        assertEquals(0 to 0, record(deck))
        assertEquals(added.deckId, decks.get(rude, id)!!.originDeckId)
    }

    @Test
    fun `Edit reopens the deck's own working deck, Edit a copy leaves the owner's deck untouched`() {
        val pats = working(sixty())
        sql("UPDATE working_deck SET owner_user_id = '$pat' WHERE working_deck_id = '$pats'")
        val shared = runBlocking { put().put(pat, pats, update = false, name = "Red Burn") }
        assertIs<PutResult.Put>(shared)
        val before = cardsOf(shared.deckId)

        assertNull(decks.editOwn(rude, shared.deckId), "not RudeLeft's deck")
        assertNull(decks.editCopy(rude, shared.deckId), "not shared with RudeLeft (or no longer)")
        sql(
            "INSERT INTO deck_share (share_id, deck_id, shared_with_user_id, created_by_user_id) " +
                "VALUES ('${UUID.randomUUID()}', '${shared.deckId}', '$rude', '$pat')",
        )
        val copy = decks.editCopy(rude, shared.deckId)!!
        val made = decks.get(rude, copy)!!
        assertEquals("Red Burn", made.displayName)
        assertNull(made.originDeckId, "not linked for Update")
        assertEquals(sixty(), made.lines)
        assertEquals("Red Burn 2", decks.get(rude, decks.editCopy(rude, shared.deckId)!!)!!.displayName)
        assertEquals(
            before,
            cardsOf(shared.deckId),
        )
        assertEquals(1, int("SELECT version FROM imported_deck WHERE deck_id = '${shared.deckId}'"))

        assertEquals(pats, decks.editOwn(pat, shared.deckId), "Edit reopens the one it has")
    }

    @Test
    fun `open tabs keep their order, a closed tab keeps its deck, and a copy stands on its own`() {
        val burn = working(sixty())
        assertIs<PutResult.Put>(runBlocking { put().put(rude, burn, update = false, name = "Red Burn") })
        val fresh = decks.create(rude)
        val pats = decks.create(pat)
        tabs.open(pat, listOf(pats))

        fun opened(owner: UUID) =
            decks
                .list(owner)
                .filter { it.tab != null }
                .sortedBy { it.tab }
                .map { it.workingDeckId }
        // Another player's deck is never a tab of yours, nor moved among theirs.
        tabs.open(rude, listOf(fresh, pats, burn))
        assertEquals(listOf(fresh.toString(), burn.toString()), opened(rude))
        assertEquals(listOf(pats.toString()), opened(pat))

        fun shown(id: UUID) = decks.list(rude).single { it.workingDeckId == id.toString() }
        assertEquals(true to 0, shown(burn).let { it.inDepot to it.changed })
        assertEquals(false, shown(fresh).inDepot)
        val cut = decks.get(rude, burn)!!
        decks.save(rude, burn, cut.revision, cut.lines.drop(1))
        assertEquals(cut.lines.first().quantity, shown(burn).changed)

        val copy = tabs.copy(rude, burn)!!
        val made = decks.get(rude, copy)!!
        assertEquals(cut.lines.drop(1), made.lines)
        assertEquals("${cut.displayName} 2", made.displayName)
        assertNull(made.originDeckId, "a copy came from no Deck Depot deck")
        assertNull(tabs.copy(pat, burn), "another player's deck")

        tabs.open(rude, emptyList())
        assertEquals(emptyList(), opened(rude))
        assertEquals(3, decks.list(rude).size, "closing a tab deletes nothing")
    }

    @Test
    fun `an older save never overwrites a newer one`() {
        val id = decks.create(rude)
        assertEquals(SaveResult.Saved(2), decks.save(rude, id, 1, listOf(line(0))))
        assertEquals(SaveResult.Stale, decks.save(rude, id, 1, listOf(line(1))))
        assertEquals(listOf(line(0)), decks.get(rude, id)!!.lines)
        assertEquals(SaveResult.Gone, decks.save(pat, id, 2, listOf(line(1))), "another player's save")
        assertNull(decks.get(pat, id))
        assertEquals(false, decks.delete(pat, id))
    }

    @Test
    fun `changed since counts each card swapped, added or taken out once`() {
        val red = listOf(WorkingLine(2, "Searing Blaze", "WWK", "90"), WorkingLine(20, "Mountain", "M10", "242"))
        val swapped = listOf(WorkingLine(2, "Fireblast", "VIS", "79"), WorkingLine(20, "Mountain", "M10", "242"))
        assertEquals(2, WorkingDecks.changed(red, swapped))
        assertEquals(1, WorkingDecks.changed(red, red + WorkingLine(1, "Lava Spike", "CHK", "178")))
        assertEquals(3, WorkingDecks.changed(red, listOf(WorkingLine(17, "Mountain", "M10", "242"), red[0])))
        assertEquals(0, WorkingDecks.changed(red, red))
    }

    @Test
    fun `a printing picked to print from Deck Depot keeps the deck's version and its wins and losses`() {
        val (was, other) = otherPrinting()
        val id = working(sixty())
        val deck = (runBlocking { put().put(rude, id, update = false, name = null) } as PutResult.Put).deckId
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
        val before = record(deck)
        assertTrue(before.first + before.second > 0, "the deck has a record: $before")

        assertEquals(
            ReprintResult.NotOwner,
            reprints().reprint(pat, false, Reprint(deck, was, other.first, other.second)),
        )
        assertEquals(
            ReprintResult.Saved,
            reprints().reprint(rude, false, Reprint(deck, was, other.first, other.second)),
        )

        assertEquals(1, int("SELECT version FROM imported_deck WHERE deck_id = '$deck'"), "no new version")
        assertEquals(before, record(deck), "the wins and losses stay")
        assertEquals(
            listOf("${other.first} ${other.second} 4"),
            query(
                "SELECT set_code, collector_number, quantity FROM deck_entry WHERE deck_id = '$deck' " +
                    "AND card_name = '${was.cardName.replace("'", "''")}'",
            ) { "${it.getString(1)} ${it.getString(2)} ${it.getInt(3)}" },
        )
        assertEquals(15, int("SELECT count(*) FROM deck_entry WHERE deck_id = '$deck' AND art_sha256 IS NOT NULL"))
        assertEquals(
            0,
            WorkingDecks.changed(
                dataSource.connection.use {
                    WorkingDecks.depotLines(it, deck)
                },
                decks.get(rude, id)!!.lines,
            ),
            "its working deck follows",
        )
    }

    @Test
    fun `a page that had the deck open cannot put the old printing back`() {
        val (was, other) = otherPrinting()
        val id = working(sixty())
        val deck = assertIs<PutResult.Put>(runBlocking { put().put(rude, id, update = false, name = null) }).deckId
        val open = decks.get(rude, id)!!
        val pick = Reprint(deck, was, other.first, other.second)
        assertEquals(ReprintResult.Saved, reprints().reprint(rude, false, pick))
        assertEquals(SaveResult.Stale, decks.save(rude, id, open.revision, open.lines))
        val now = decks.get(rude, id)!!.lines.single { it.cardName == was.cardName }
        assertEquals(other, now.setCode to now.collectorNumber)
    }

    @Test
    fun `a printing changed by an Update while the engine is asked is not said to be saved`() {
        val (was, other) = otherPrinting()
        val id = working(sixty())
        val deck = assertIs<PutResult.Put>(runBlocking { put().put(rude, id, update = false, name = null) }).deckId
        val without =
            reprints {
                val open = decks.get(rude, id)!!
                val lines = open.lines.filter { it.cardName != was.cardName } + line(15)
                assertIs<SaveResult.Saved>(decks.save(rude, id, open.revision, lines))
                assertIs<PutResult.Put>(runBlocking { put().put(rude, id, update = true, name = null) })
            }
        assertEquals(ReprintResult.Gone, without.reprint(rude, false, Reprint(deck, was, other.first, other.second)))
        assertEquals(0, int("SELECT count(*) FROM deck_entry WHERE deck_id = '$deck' AND set_code = '${other.first}'"))
    }

    @Test
    fun `a deck renamed while it is put in Deck Depot keeps its new name`() {
        val id = working(sixty(), name = "Red Burn")

        fun putRenamed(
            update: Boolean,
            to: String,
        ) = runBlocking {
            put { assertEquals(WorkingRename.Renamed, decks.rename(rude, id, to)) }.put(rude, id, update, name = null)
        }

        fun names() =
            query("SELECT display_name FROM imported_deck UNION ALL SELECT display_name FROM working_deck") {
                it.getString(1)
            }
        assertEquals("Goblins", assertIs<PutResult.Put>(putRenamed(update = false, "Goblins")).displayName)
        assertEquals(listOf("Goblins", "Goblins"), names())
        assertEquals("Elves", assertIs<PutResult.Put>(putRenamed(update = true, "Elves")).displayName)
        assertEquals(listOf("Elves", "Elves"), names())
    }

    @Test
    fun `a deck deleted while it is put in Deck Depot is not added`() {
        val id = working(sixty())
        val result =
            runBlocking { put { assertTrue(decks.delete(rude, id)) }.put(rude, id, update = false, name = null) }
        assertEquals(PutResult.Gone, result)
        assertEquals(0, int("SELECT count(*) FROM imported_deck"))
    }

    @Test
    fun `two decks with the same new pictures in opposite order are both saved`() {
        val (low, high) = listOf("a", "b").map { StoredArt(it.repeat(64), 10, 1, 1) }
        dataSource.connection.use { other ->
            other.autoCommit = false
            saveArtRows(other, listOf(low))
            val second =
                CompletableFuture.supplyAsync {
                    dataSource.inTransaction { c ->
                        saveArtRows(c, listOf(high, low))
                    }
                }
            val waits =
                "SELECT count(*) FROM pg_stat_activity " +
                    "WHERE wait_event_type = 'Lock' AND datname = current_database()"
            until("the second deck waits for the first") { int(waits) == 1 }
            saveArtRows(other, listOf(high))
            other.commit()
            second.get(20, TimeUnit.SECONDS)
        }
        assertEquals(2, int("SELECT count(*) FROM art_asset WHERE byte_size = 10"))
    }

    private fun until(
        what: String,
        seen: () -> Boolean,
    ) {
        val deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(20)
        while (!seen()) {
            check(System.nanoTime() < deadline) { "never: $what" }
            Thread.sleep(10)
        }
    }

    @Test
    fun `the print plan reads two faces, brought tokens, and printings with no picture`() {
        val dfc =
            query(
                "SELECT set_code, collector_number FROM card_printing " +
                    "WHERE name = 'Skyclave Cleric // Skyclave Basilica' AND lang = 'en'",
            ) {
                it.getString(1) to it.getString(2)
            }.first()
        val krenko = WorkingLine(2, "Krenko, Mob Boss", "PLST", "DDT-52")
        // A printing of a card with another printing that has a picture: its picture taken away.
        val (gone, goneSet, goneNumber) =
            query(
                """
                SELECT p.name, p.set_code, p.collector_number FROM card_printing p
                 WHERE p.content_kind = 'card' AND p.name NOT LIKE '%//%' AND p.lang = 'en' AND p.image_png IS NOT NULL
                   AND (SELECT count(*) FROM card_printing o WHERE o.name = p.name AND o.image_png IS NOT NULL) > 1
                 ORDER BY p.name, p.set_code LIMIT 1
                """.trimIndent(),
            ) { Triple(it.getString(1), it.getString(2), it.getString(3)) }.single()
        sql(
            "UPDATE card_printing SET image_status = 'missing' " +
                "WHERE set_code = '$goneSet' AND collector_number = '$goneNumber'",
        )
        val lonely = cards[3].first
        sql("UPDATE card_printing SET image_status = 'missing' WHERE name = '${lonely.replace("'", "''")}'")
        val lines =
            listOf(
                WorkingLine(2, "Skyclave Cleric // Skyclave Basilica", dfc.first.uppercase(), dfc.second),
                krenko,
                WorkingLine(3, gone, goneSet.uppercase(), goneNumber),
                line(3, quantity = 1),
                WorkingLine(1, "Zzyzx Not A Card"),
                line(0, quantity = 2).copy(sideboard = true),
            )
        val plan = PrintCards(dataSource).plan(lines)
        val view = plan.view("Test")
        assertEquals(2 * 2 + 2 + 3, view.mainProxies, "two faces each, the picture-less printing one a copy")
        assertEquals(listOf(PrintCount("Skyclave Cleric // Skyclave Basilica", 2)), view.twoFaced)
        assertEquals(listOf(PrintCount(cards[0].first, 2)), view.sideCards)
        assertEquals(listOf(PrintBroughtView("Goblin", "Krenko, Mob Boss", 1)), view.brought)
        assertEquals(
            listOf(
                NoPictureView(gone, goneSet.uppercase(), goneNumber, 3, canPick = true),
                NoPictureView(lonely, cards[3].second.uppercase(), cards[3].third, 1, canPick = false),
            ),
            view.noPicture,
        )
        assertTrue(plan.waitsForPick)
        assertEquals(
            listOf(
                LeftOutView(lonely, "no printing of it has a picture yet"),
                LeftOutView("Zzyzx Not A Card", "Arena's card list doesn't have it"),
            ),
            view.leftOut,
        )
        val faces = plan.main.first().faces
        assertEquals(listOf(0, 1), faces.map { it.face })
        assertEquals(listOf("Skyclave Cleric", "Skyclave Basilica"), faces.map { it.name })
        assertEquals(8, view.layouts.size)
    }

    @Test
    fun `a card never takes another card's picture`() {
        val name = cards[14].first
        val (other, set, number) = cards[0]
        val lines = (0 until 14).map { line(it) } + WorkingLine(4, name, set.uppercase(), number)
        val result = runBlocking { put().put(rude, working(lines), update = false, name = null) }
        assertIs<PutResult.Refused>(result, "$name asked for $other's picture")
        assertEquals(
            listOf("$name (${set.uppercase()} $number) has no picture: choose a printing that has one"),
            result.problems,
        )
    }

    @Test
    fun `a player keeps 500 decks at most in each place, each new one under the next free name`() {
        sql(
            "INSERT INTO working_deck (working_deck_id, owner_user_id, display_name) " +
                "SELECT gen_random_uuid(), '$pat', 'New Deck' || CASE n WHEN 1 THEN '' ELSE ' ' || n END " +
                "FROM generate_series(1, 499) n",
        )
        assertEquals("New Deck 500", decks.get(pat, decks.create(pat))!!.displayName)
        assertFailsWith<TooManyDecks> { decks.create(pat) }
        decks.create(rude) // another player's decks are not counted with them
        sql(fullDepot(rude))
        val full = runBlocking { put().put(rude, working(sixty()), update = false, name = null) }
        assertEquals("You have 500 decks in Deck Depot. Delete one first.", assertIs<PutResult.Refused>(full).detail)
    }
}

/** 500 decks in Deck Depot. */
private fun fullDepot(owner: UUID) =
    """
    INSERT INTO imported_deck (deck_id, display_name, source_filename, package_sha256, total_cards,
                               distinct_cards, import_schema_version, owner_user_id)
    SELECT gen_random_uuid(), 'Deck ' || n, 'x', lpad(n::text, 64, '0'), 60, 1, 1, '$owner' FROM generate_series(1, 500) n
    """.trimIndent()
