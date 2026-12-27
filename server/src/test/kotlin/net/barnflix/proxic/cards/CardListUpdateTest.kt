package net.barnflix.proxic.cards

import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.start.ServerConfig
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.postgresql.ds.PGSimpleDataSource
import org.testcontainers.DockerClientFactory
import java.io.File
import java.time.Duration
import java.time.Instant
import javax.sql.DataSource
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

/**
 * Spec 0268 (P13-01; AGENTS CARD-001, CARD-002) -- the daily card update,
 * against a stand-in Scryfall and a real PostgreSQL: a new date downloads and
 * switches; the same date downloads nothing; a broken, short or cut-off file
 * leaves the old list in place and says so.
 */
class CardListUpdateTest {
    private var database: FreshDatabase? = null
    private lateinit var dataSource: DataSource
    private val standIn = ScryfallStandIn()
    private var now = Instant.parse("2026-12-23T04:00:00Z")
    private val folder = File("build/test-card-list/temp/card-list")
    private val slice = CardFixtures.cards.size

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
        folder.deleteRecursively()
    }

    @AfterTest
    fun stop() {
        standIn.close()
        database?.stop()
    }

    private val store by lazy { CardListStore(dataSource) }

    private fun update(
        minimum: Int = 1_000,
        clock: () -> Instant = { now },
    ) = CardListUpdate(
        store = store,
        scryfall = Scryfall(api = standIn.url, userAgent = "ProxicArena/test", gate = ScryfallGate(sleep = {})),
        folder = folder,
        rulesPage = "${standIn.url}/rules",
        minimumPrintings = minimum,
        clock = clock,
    )

    private fun <T> sql(
        query: String,
        read: (java.sql.ResultSet) -> T,
    ): T = dataSource.connection.use { c -> c.createStatement().use { s -> s.executeQuery(query).use(read) } }

    private fun count(where: String = "TRUE") =
        sql("SELECT count(*) FROM card_printing WHERE $where") {
            it.next()
            it.getInt(1)
        }

    /** The live list's printings, read as a reader would: the slot and the rows in one statement. */
    private fun live() =
        sql("SELECT count(*) FROM card_printing p JOIN card_list_state s ON s.live_slot = p.slot") {
            it.next()
            it.getInt(1)
        }

    private fun nextDay(date: String) {
        now = now.plus(Duration.ofHours(25))
        standIn.date = date
    }

    @Test
    fun `a new date downloads the file, loads it whole and switches to it`() {
        assertEquals(CardListUpdate.NEW_LIST, update().checkOnce())
        val view = store.record.view()
        assertEquals(standIn.date, view.listDate)
        assertEquals(slice, view.printings)
        val counts = CardFixtures.expectedCounts
        assertEquals(
            listOf(counts["card"], counts["token"], counts["emblem"], counts["art"]),
            listOf(view.cards, view.tokens, view.emblems, view.artSeries),
        )
        assertEquals("September 25, 2026", view.rulesDate)
        assertEquals(CardListUpdate.NEW_LIST, view.lastCheck)
        assertNull(view.problem)
        assertEquals(slice, live())
        // The catalogs and the supertypes came with it.
        val catalogs =
            sql("SELECT catalog, count(*) FROM card_catalog GROUP BY catalog") { r ->
                buildMap {
                    while (r.next()) put(r.getString(1), r.getInt(2))
                }
            }
        assertEquals(CardFixtures.catalogs.mapValues { it.value.size } + ("supertypes" to 5), catalogs)
        // The file is gone.
        assertTrue(folder.listFiles().isNullOrEmpty(), "left behind: ${folder.listFiles()?.toList()}")
    }

    @Test
    fun `the crossover mark is set set-wide, as the Windows Deck Builder sets it`() {
        update().checkOnce()
        val ours =
            sql("SELECT id::text, universes_beyond FROM card_printing") { r ->
                buildMap {
                    while (r.next()) put(r.getString(1), r.getBoolean(2))
                }
            }
        val theirs = CardFixtures.expectedRows.mapValues { (_, row) -> row.string("universes_beyond") == "true" }
        assertEquals(theirs, ours)
        assertTrue(ours.values.count { it } > 0)
    }

    @Test
    fun `Scryfall's old answer and its array file still load`() {
        standIn.oldKey = true
        standIn.file = CardFixtures.sliceGz
        assertEquals(CardListUpdate.NEW_LIST, update().checkOnce())
        assertEquals(slice, live())
    }

    @Test
    fun `the same date downloads nothing`() {
        val update = update()
        update.checkOnce()
        nextDay(standIn.date)
        assertEquals(CardListUpdate.UNCHANGED, update.checkOnce())
        assertEquals(1, standIn.requests("/file/default-cards.json"))
        assertEquals(2, standIn.requests("/bulk-data/default_cards"))
        assertEquals(CardListUpdate.UNCHANGED, store.record.view().lastCheck)
    }

    @Test
    fun `a new date under a day after the last download waits for tomorrow`() {
        val update = update()
        update.checkOnce()
        now = now.plus(Duration.ofHours(22))
        standIn.date = "2026-12-23T22:00:00.000+00:00"
        assertEquals(CardListUpdate.NOT_YET, update.checkOnce())
        assertEquals(
            now.minus(Duration.ofHours(22)).plus(CardListUpdate.DOWNLOAD_GAP).toString(),
            update.view().downloadAgainAt,
        )
        assertEquals(1, standIn.requests("/file/default-cards.json"))
        now = now.plus(Duration.ofHours(2))
        assertEquals(CardListUpdate.NEW_LIST, update.checkOnce())
    }

    @Test
    fun `the next day's 04 00 check downloads, though a few seconds short of 24 hours`() {
        now = Instant.parse("2026-12-23T04:00:05Z")
        update().checkOnce()
        now = Instant.parse("2026-12-24T04:00:00Z")
        standIn.date = "2026-12-23T22:00:00.000+00:00"
        assertEquals(CardListUpdate.NEW_LIST, update().checkOnce())
    }

    @Test
    fun `the next list goes into the other slot, and the old one is emptied after the switch`() {
        val update = update()
        update.checkOnce()
        assertEquals(1, store.record.liveSlot())
        nextDay("2026-12-24T21:05:53.875+00:00")
        assertEquals(CardListUpdate.NEW_LIST, update.checkOnce())
        assertEquals(2, store.record.liveSlot())
        assertEquals(0, count("slot = 1"))
        assertEquals(slice, count("slot = 2"))
        assertEquals("2026-12-24T21:05:53.875+00:00", store.record.view().listDate)
    }

    private fun refused(
        file: ByteArray,
        words: String,
        minimum: Int = 1_000,
    ) {
        update().checkOnce()
        val before = store.record.view()
        nextDay("2026-12-24T21:05:53.875+00:00")
        standIn.file = file
        assertEquals(CardListUpdate.FAILED, update(minimum).checkOnce())
        val after = store.record.view()
        assertEquals(before.listDate, after.listDate)
        assertEquals(1, store.record.liveSlot())
        assertEquals(slice, live())
        assertEquals(CardListUpdate.FAILED, after.lastCheck)
        assertTrue(after.problem!!.contains(words), after.problem)
        assertTrue(folder.listFiles().isNullOrEmpty())
    }

    @Test
    fun `a broken file leaves the old list in place and says so`() =
        refused("<html>Service unavailable</html>".toByteArray(), "the card file could not be read")

    @Test
    fun `a cut-off file leaves the old list in place`() =
        refused(CardFixtures.sliceJson.copyOf(CardFixtures.sliceJson.size / 2), "the card file could not be read")

    @Test
    fun `a cut-off gzip file leaves the old list in place`() =
        refused(CardFixtures.sliceGz.copyOf(CardFixtures.sliceGz.size / 2), "the card file could not be read")

    @Test
    fun `a short file leaves the old list in place`() =
        refused(
            CardFixtures.sliceGz,
            "the new list held %,d printings, fewer than the %,d expected".format(
                java.util.Locale.US,
                slice,
                slice + 1,
            ),
            minimum = slice + 1,
        )

    @Test
    fun `a printing with no name leaves the old list in place`() {
        val text = String(CardFixtures.sliceJson, Charsets.UTF_8)
        refused(text.replaceFirst(Regex("\"name\":\"[^\"]*\","), "").toByteArray(), "has no name")
    }

    @Test
    fun `a catalog that will not come leaves the old list in place`() {
        update().checkOnce()
        nextDay("2026-12-24T21:05:53.875+00:00")
        standIn.catalogs = CardFixtures.catalogs - "battle-types"
        assertEquals(CardListUpdate.FAILED, update().checkOnce())
        assertEquals(1, store.record.liveSlot())
        assertTrue(
            store.record
                .view()
                .problem!!
                .contains("HTTP 404"),
            store.record.view().problem,
        )
    }

    @Test
    fun `a failed check of Scryfall is could not check, never nothing new`() {
        update().checkOnce()
        nextDay(standIn.date)
        standIn.override["/bulk-data/default_cards"] = ArrayDeque(listOf(500))
        assertEquals(CardListUpdate.FAILED, update().checkOnce())
        val view = store.record.view()
        assertEquals(CardListUpdate.FAILED, view.lastCheck)
        assertEquals("Scryfall answered with an error (HTTP 500)", view.problem)
        assertEquals(1, standIn.requests("/file/default-cards.json"))
    }

    @Test
    fun `rules that cannot be read keep the last list's supertypes and say so`() {
        update().checkOnce()
        nextDay("2026-12-24T21:05:53.875+00:00")
        standIn.rules = "These rules are being rewritten."
        assertEquals(CardListUpdate.NEW_LIST, update().checkOnce())
        val view = store.record.view()
        assertEquals(2, store.record.liveSlot())
        assertEquals("September 25, 2026", view.rulesDate)
        assertTrue(view.problem!!.contains("the last list's were kept"), view.problem)
        val kept =
            sql(
                "SELECT value FROM card_catalog WHERE slot = 2 AND catalog = 'supertypes' ORDER BY position",
            ) { r ->
                buildList {
                    while (r.next()) add(r.getString(1))
                }
            }
        assertEquals(listOf("basic", "legendary", "ongoing", "snow", "world"), kept)
    }

    @Test
    fun `while a new list loads, readers see the old list whole, and then the new one whole`() {
        update().checkOnce()
        val spare = store.emptySpare()
        val seenWhileLoading = mutableListOf<Int>()
        val next =
            CardFixtures.cards.asSequence().mapIndexed { i, card ->
                if (i == slice / 2) seenWhileLoading += live()
                CardRow.from(card)
            }
        store.load(spare, next)
        assertEquals(listOf(slice), seenWhileLoading)
        assertEquals(slice, live())
        assertEquals(1, store.record.liveSlot())
        store.saveCatalogs(spare, CardFixtures.catalogs)
        store.switchTo(spare, "2026-12-24", null, 1_000, now)
        assertEquals(spare, store.record.liveSlot())
        assertEquals(slice, live())
        assertFalse(count("slot = 1") > 0)
    }

    @Test
    fun `a download that breaks off says how far it got, and the old list stays`() {
        update().checkOnce()
        nextDay("2026-12-24T21:05:53.875+00:00")
        standIn.breakFileAt = standIn.file.size * 615 / 1000
        assertEquals(CardListUpdate.FAILED, update().checkOnce())
        val view = store.record.view()
        assertEquals("the download stopped at 61%", view.problem)
        assertEquals("2026-10-02T21:05:53.875+00:00", view.listDate)
        assertEquals(slice, live())
        assertTrue(folder.listFiles().isNullOrEmpty())
    }

    @Test
    fun `failed checks are counted from the first, and a good check ends the run`() {
        update().checkOnce()
        val first = now.plus(Duration.ofHours(24))
        now = first
        standIn.override["/bulk-data/default_cards"] = ArrayDeque(listOf(503))
        assertEquals(CardListUpdate.FAILED, update().checkOnce())
        now = now.plus(Duration.ofHours(24))
        standIn.override["/bulk-data/default_cards"] = ArrayDeque(listOf(503))
        assertEquals(CardListUpdate.FAILED, update().checkOnce())
        var view = store.record.view()
        assertEquals(first.toString(), view.failingSince)
        assertEquals(now.toString(), view.failedAt)
        assertEquals("Scryfall answered with an error (HTTP 503)", view.problem)

        now = now.plus(Duration.ofHours(24))
        assertEquals(CardListUpdate.UNCHANGED, update().checkOnce())
        view = store.record.view()
        assertNull(view.failingSince)
        assertNull(view.failedAt)
        assertNull(view.problem)
    }

    @Test
    fun `a check that waits for tomorrow keeps the failure it follows`() {
        update().checkOnce()
        nextDay("2026-12-24T21:05:53.875+00:00")
        standIn.breakFileAt = 10
        assertEquals(CardListUpdate.FAILED, update().checkOnce())
        standIn.breakFileAt = null
        now = now.plus(Duration.ofHours(2))
        assertEquals(CardListUpdate.NOT_YET, update().checkOnce())
        val view = store.record.view()
        assertEquals(CardListUpdate.NOT_YET, view.lastCheck)
        assertEquals("the download stopped at 0%", view.problem)
        assertTrue(view.failingSince != null && view.failedAt != null)
    }

    @Test
    fun `Check now runs on the job's thread, says what it is doing, and refuses a second press`() {
        val gate = java.util.concurrent.CountDownLatch(1)
        val update =
            update(clock = {
                gate.await()
                now
            })
        val list = CardList(store, update)
        assertEquals(CardList.CheckNow.STARTED, list.checkNow())
        assertEquals(CardList.CheckNow.RUNNING, list.checkNow())
        val running = list.view()
        assertTrue(running.on && running.updating, running.toString())
        assertEquals(CardListUpdate.ASKING, running.step)
        gate.countDown()
        val until = System.nanoTime() + Duration.ofMinutes(2).toNanos()
        while (list.view().updating && System.nanoTime() < until) Thread.sleep(50)
        val done = list.view()
        assertFalse(done.updating)
        assertNull(done.step)
        assertEquals(CardListUpdate.NEW_LIST, done.lastCheck)
        update.stop()
    }

    @Test
    fun `with checks off, Check now says so`() {
        assertEquals(CardList.CheckNow.OFF, CardList(store, null).checkNow())
        assertFalse(CardList(store, null).view().on)
    }

    @Test
    fun `the daily check is at 4 AM server time, the next one after now`() {
        val utc = java.time.ZoneOffset.UTC

        fun next(
            after: String,
            hours: Long = 24,
            zone: java.time.ZoneId = utc,
        ) = CardListUpdate.nextCheckAt(Instant.parse(after), zone, hours).toString()
        assertEquals("2026-12-23T04:00:00Z", next("2026-12-23T03:59:00Z"))
        assertEquals("2026-12-24T04:00:00Z", next("2026-12-23T04:00:00Z"))
        assertEquals("2026-12-24T04:00:00Z", next("2026-12-23T23:30:00Z"))
        assertEquals("2026-12-23T10:00:00Z", next("2026-12-23T04:00:00Z", hours = 6))
        assertEquals("2026-12-24T02:00:00Z", next("2026-12-23T23:30:00Z", hours = 22))
        // 04:00 on the clock, across a change of the clocks (Chicago, 8 March 2026).
        val chicago = java.time.ZoneId.of("America/Chicago")
        assertEquals("2026-03-07T10:00:00Z", next("2026-03-07T03:00:00Z", zone = chicago))
        assertEquals("2026-03-08T09:00:00Z", next("2026-03-07T10:00:00Z", zone = chicago))
    }

    @Test
    fun `the daily check runs at 4 AM Denver time by default, across the clock changes`() {
        val zone =
            checkZone(
                ServerConfig
                    .fromEnvironment { null },
            )

        fun next(after: String) = CardListUpdate.nextCheckAt(Instant.parse(after), zone, 24).toString()
        // Winter (MST, UTC-7): 04:00 is 11:00 UTC.
        assertEquals("2026-12-24T11:00:00Z", next("2026-12-23T22:00:00Z"))
        // The clocks go forward on 14 March 2027: 04:00 MDT is 10:00 UTC from that morning.
        assertEquals("2027-03-13T11:00:00Z", next("2027-03-12T12:00:00Z"))
        assertEquals("2027-03-14T10:00:00Z", next("2027-03-13T11:00:00Z"))
        // And back on 7 November 2027.
        assertEquals("2027-11-07T11:00:00Z", next("2027-11-06T10:00:00Z"))
        // Another zone can be named.
        val utc =
            checkZone(
                ServerConfig.fromEnvironment {
                    if (it ==
                        "PROXIC_CARD_LIST_ZONE"
                    ) {
                        "UTC"
                    } else {
                        null
                    }
                },
            )
        assertEquals(
            "2026-12-24T04:00:00Z",
            CardListUpdate.nextCheckAt(Instant.parse("2026-12-23T22:00:00Z"), utc, 24).toString(),
        )
    }
}
