package net.barnflix.proxic.cards

import org.junit.jupiter.api.Assertions.assertTimeoutPreemptively
import java.io.File
import java.net.InetAddress
import java.net.ServerSocket
import java.time.Duration
import java.time.Instant
import kotlin.concurrent.thread
import kotlin.test.AfterTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertTrue

/** (AGENTS CARD-002) how the server talks to Scryfall, against a stand-in. */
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
    fun `a bulk file anywhere but on Scryfall's own addresses over https is not downloaded`() {
        for (elsewhere in listOf("http://data.scryfall.io", "https://example.com", "https://notscryfall.io")) {
            standIn.downloadUri = "$elsewhere/default-cards.json"
            assertFailsWith<SourceFailed>(elsewhere) { scryfall.bulkFile() }
        }
        standIn.downloadUri = "https://data.scryfall.io/default-cards.json"
        assertEquals(standIn.downloadUri, scryfall.bulkFile().downloadUri)
    }

    @Test
    fun `a very long Retry-After holds everything up for ten minutes at most`() {
        gate.tooMany(Long.MAX_VALUE)
        scryfall.text("${standIn.url}/rules")
        assertEquals(listOf(Duration.ofMinutes(10)), slept)
    }

    /** What [ask] comes to at a site that sends [part] and then nothing more, its connection left open. */
    private fun silentAfter(
        part: String,
        ask: (Scryfall, String) -> Unit,
    ) = ServerSocket(0, 5, InetAddress.getLoopbackAddress()).use { site ->
        thread(isDaemon = true) {
            runCatching {
                while (true) {
                    val socket = site.accept()
                    socket.getInputStream().read(ByteArray(8_192))
                    socket.getOutputStream().write(part.replace("|", CRLF).toByteArray())
                }
            }
        }
        val short = Duration.ofMillis(300)
        val impatient =
            Scryfall(
                api = "http://127.0.0.1:${site.localPort}",
                userAgent = "ProxicArena/9.9.9",
                gate = gate,
                patience = Patience(text = short, silence = short),
            )
        assertTimeoutPreemptively(Duration.ofSeconds(20)) {
            assertFailsWith<SourceFailed> { ask(impatient, "http://127.0.0.1:${site.localPort}/file") }
        }
    }

    @Test
    fun `a download that goes silent half way is given up`() {
        val into = File("build/test-card-list/silent.json")
        silentAfter("HTTP/1.1 200 OK|Content-Length: 1000||half of it") { site, url -> site.download(url, into) }
        silentAfter("HTTP/1.1 200 OK|Transfer-Encoding: chunked||4|half|") { site, url -> site.download(url, into) }
    }

    @Test
    fun `a text that goes silent half way is given up`() {
        silentAfter("HTTP/1.1 200 OK|Content-Length: 1000||half of it") { site, url -> site.text(url) }
    }

    private companion object {
        val CRLF = String(charArrayOf(Char(13), Char(10)))
    }
}
