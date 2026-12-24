package net.barnflix.proxic.cards

import java.io.File
import java.time.Duration
import java.time.Instant
import kotlin.test.AfterTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertTrue

/** Spec 0268 (AGENTS CARD-002) -- how the server talks to Scryfall, against a stand-in. */
class ScryfallTest {
    private val standIn = ScryfallStandIn()
    private var now = Instant.parse("2026-12-23T12:00:00Z")
    private val slept = mutableListOf<Duration>()
    private val gate =
        ScryfallGate(clock = { now }, sleep = { d ->
            slept += d
            now = now.plus(d)
        })
    private val scryfall = Scryfall(api = standIn.url, userAgent = "ProxicArena/9.9.9", gate = gate)

    @AfterTest
    fun stop() = standIn.close()

    @Test
    fun `every request carries Arena's name and version and an Accept header`() {
        scryfall.bulkFile()
        scryfall.catalog("card-types")
        scryfall.download(scryfall.bulkFile().downloadUri, File("build/test-card-list/headers.json"))
        scryfall.text("${standIn.url}/rules")
        assertEquals(5, standIn.seen.size)
        assertTrue(
            standIn.seen.all { it.userAgent == "ProxicArena/9.9.9" && it.accept == Scryfall.ACCEPT },
            "${standIn.seen}",
        )
    }

    @Test
    fun `requests to the API are at least 100 ms apart`() {
        repeat(3) { scryfall.catalog("land-types") }
        assertEquals(listOf(Duration.ofMillis(100), Duration.ofMillis(100)), slept)
    }

    @Test
    fun `a 429 stops every request for 30 seconds, then the request is tried again`() {
        standIn.override["/bulk-data/default_cards"] = ArrayDeque(listOf(429))
        assertEquals(standIn.date, scryfall.bulkFile().date)
        assertEquals(2, standIn.requests("/bulk-data/default_cards"))
        assertTrue(slept.any { it >= Duration.ofSeconds(30) }, "slept $slept")
    }

    @Test
    fun `after a 429 the file hosts wait too`() {
        gate.tooMany(null)
        scryfall.text("${standIn.url}/rules")
        assertEquals(listOf(Duration.ofSeconds(30)), slept)
    }

    @Test
    fun `Scryfall answering 429 every time is a failure, not an answer`() {
        standIn.override["/bulk-data/default_cards"] = ArrayDeque(List(Scryfall.TRIES) { 429 })
        assertFailsWith<SourceFailed> { scryfall.bulkFile() }
    }

    @Test
    fun `a bulk file anywhere but https or the same address is not downloaded`() {
        standIn.downloadUri = "http://example.com/default-cards.json"
        assertFailsWith<SourceFailed> { scryfall.bulkFile() }
    }
}
