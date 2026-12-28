package net.barnflix.proxic.web

import ch.qos.logback.classic.Level
import ch.qos.logback.classic.Logger
import ch.qos.logback.classic.LoggerContext
import ch.qos.logback.classic.turbo.TurboFilter
import ch.qos.logback.core.spi.FilterReply
import io.ktor.client.plugins.websocket.webSocket
import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.client.statement.bodyAsText
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.call
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.post
import io.ktor.server.routing.routing
import io.ktor.server.testing.ApplicationTestBuilder
import io.ktor.server.testing.testApplication
import io.ktor.websocket.Frame
import io.ktor.websocket.readText
import kotlinx.coroutines.withTimeoutOrNull
import net.barnflix.proxic.module
import net.barnflix.proxic.start.ServerConfig
import org.slf4j.LoggerFactory
import org.slf4j.Marker
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue
import io.ktor.client.plugins.websocket.WebSockets as ClientWebSockets

/**
 * Infrastructure limits — PHASE_01 §1.99, §1.100.
 *
 * Each limit is tested with its negative control: a request just
 * under the bound must still succeed. A limit that rejects everything
 * passes a "too large is refused" test perfectly while breaking the
 * application, and that failure would not show up until Phase 2 tried
 * to import a deck.
 */
class LimitsTest {
    private fun config() = ServerConfig("0.0.0.0", 0, null, null, "build/test-data")

    @Test
    fun `an oversized body is refused before it is read`() =
        testApplication {
            application { module(config()) }

            val tooBig = "x".repeat((Limits.MAX_HTTP_BODY_BYTES + 1).toInt())
            val response = client.post("/api/does-not-exist") { setBody(tooBig) }

            assertEquals(HttpStatusCode.PayloadTooLarge, response.status)
            val body = response.bodyAsText()
            assertTrue(body.contains("BODY_TOO_LARGE"), body)
            // Spec 0114 (W2-138): a player's words, the limit kept for the log.
            assertTrue(body.contains("\"That was too much to send at once.\""), body)
            assertTrue(!body.contains(Limits.MAX_HTTP_BODY_BYTES.toString()), body)
        }

    @Test
    fun `a body under the limit is not refused`() =
        testApplication {
            application { module(config()) }
            // Negative control. The route does not exist, so a 404 is the
            // correct answer -- the point is that it is NOT 413.
            val response = client.post("/api/does-not-exist") { setBody("x".repeat(1024)) }
            assertEquals(HttpStatusCode.NotFound, response.status)
        }

    /**
     * Spec 0118 -- two probe routes on top of the real module, read the way
     * the real routes read: `runCatching { receive }` (most of them), and an
     * uncaught receive (the admin purge routes).
     */
    private fun ApplicationTestBuilder.probeApp() {
        application {
            module(config())
            routing {
                post("/probe/caught") {
                    val read = runCatching { call.receive<ByteArray>() }.getOrNull()
                    call.respond(HttpStatusCode.OK, ErrorResponse("READ", "${read?.size ?: -1}"))
                }
                post("/probe/uncaught") {
                    val read = call.receive<ByteArray>()
                    call.respond(HttpStatusCode.OK, ErrorResponse("READ", "${read.size}"))
                }
            }
        }
    }

    private suspend fun ApplicationTestBuilder.sendChunked(
        path: String,
        size: Long,
    ) = client.post(path) { setBody(ChunkedBody(ChunkedBody.padded("{}", size))) }

    /** Spec 0118 (F-0118-A): no declared length, one byte over -- refused like a declared one. */
    @Test
    fun `a chunked body one byte over the limit is refused`() =
        testApplication {
            probeApp()
            for (path in listOf("/probe/caught", "/probe/uncaught")) {
                val response = sendChunked(path, Limits.MAX_HTTP_BODY_BYTES + 1)
                assertEquals(HttpStatusCode.PayloadTooLarge, response.status, path)
                val body = response.bodyAsText()
                assertTrue(body.contains("\"errorCode\":\"BODY_TOO_LARGE\""), body)
                assertTrue(body.contains("\"That was too much to send at once.\""), body)
                assertTrue(!body.contains(Limits.MAX_HTTP_BODY_BYTES.toString()), body)
            }
        }

    /** Spec 0118 (F-0118-B): exactly at the limit, the route reads it all and answers as usual. */
    @Test
    fun `a chunked body exactly at the limit is read whole`() =
        testApplication {
            probeApp()
            for (path in listOf("/probe/caught", "/probe/uncaught")) {
                val response = sendChunked(path, Limits.MAX_HTTP_BODY_BYTES)
                assertEquals(HttpStatusCode.OK, response.status, path)
                assertTrue(response.bodyAsText().contains("\"${Limits.MAX_HTTP_BODY_BYTES}\""), path)
            }
        }

    /** Spec 0118: a declared length over the limit is still refused before the route runs. */
    @Test
    fun `a declared length over the limit is still refused first`() =
        testApplication {
            probeApp()
            val response =
                client.post("/probe/uncaught") { setBody("x".repeat((Limits.MAX_HTTP_BODY_BYTES + 1).toInt())) }
            assertEquals(HttpStatusCode.PayloadTooLarge, response.status)
            assertTrue(response.bodyAsText().contains("BODY_TOO_LARGE"))
        }

    /** Spec 0118: small bodies, chunked or not, are read as before. */
    @Test
    fun `small bodies are read as before`() =
        testApplication {
            probeApp()
            assertTrue(client.post("/probe/caught") { setBody("hello") }.bodyAsText().contains("\"5\""))
            assertTrue(sendChunked("/probe/uncaught", 300).bodyAsText().contains("\"300\""))
        }

    /**
     * PHASE_02 carry-forward C1 — raised for ONE route, not globally.
     *
     * The deck importer needs 150 MB. Raising the global limit
     * instead would let every endpoint accept a deck-sized body,
     * which is the opposite of what PHASE_02 §2.30 asks for, and is
     * the easy mistake to make when a 413 is in the way.
     */
    @Test
    fun `the raised import limit applies to that route alone`() {
        assertEquals(
            150L * 1024 * 1024,
            Limits.bodyLimitFor("/api/decks/import"),
            "deck import should accept a package",
        )
        for (path in listOf("/api/version", "/api/decks", "/api/system/status", "/", "/ws/system")) {
            assertEquals(
                Limits.MAX_HTTP_BODY_BYTES,
                Limits.bodyLimitFor(path),
                "$path must keep the global limit",
            )
        }
    }

    /**
     * Spec 0086, Amendment 2 -- a problem report has its own, bigger limit
     * (5 MB, then 32 MiB from 2026-12-06); its neighbours keep 1 MB.
     */
    @Test
    fun `the report limit is raised for the report route alone`() {
        assertEquals(32L * 1024 * 1024, Limits.bodyLimitFor("/api/reports"))
        for (path in listOf("/api/admin/reports", "/api/rooms", "/api/matches")) {
            assertEquals(Limits.MAX_HTTP_BODY_BYTES, Limits.bodyLimitFor(path), "$path must keep the global limit")
        }
    }

    @Test
    fun `ordinary GET requests are unaffected`() =
        testApplication {
            application { module(config()) }
            assertEquals(HttpStatusCode.OK, client.get("/api/health/live").status)
        }

    /**
     * The frame ceiling is configured on the server's WebSockets
     * plugin. This asserts the CONFIGURED value rather than driving a
     * 1 MB frame through the test engine: the limit that matters is
     * the one the plugin holds, and a megabyte of test traffic proves
     * the same thing far more slowly.
     */
    @Test
    fun `the websocket frame ceiling is bounded`() {
        assertTrue(Limits.MAX_WS_FRAME_BYTES in 1..(4L * 1024 * 1024))
        // Phase 6 sends whole game-state snapshots; a ceiling below
        // ~256 KB would start refusing legitimate frames.
        assertTrue(Limits.MAX_WS_FRAME_BYTES >= 256L * 1024)
    }

    @Test
    fun `a normal websocket session still works with the limits in place`() =
        testApplication {
            application { module(config()) }
            val client = createClient { install(ClientWebSockets) }

            client.webSocket("/ws/system") {
                val hello = withTimeoutOrNull(5_000) { (incoming.receive() as Frame.Text).readText() }
                assertTrue(hello != null && hello.contains("HELLO"), "got: $hello")
            }
        }

    /**
     * The ceiling must RELEASE slots.
     *
     * A counter incremented on open and not decremented on close
     * looks perfect until the server has been up for a day, and then
     * refuses every connection forever. Opening and closing more
     * sessions than the ceiling allows, sequentially, proves the
     * slot comes back.
     */
    @Test
    fun `connection slots are released when a session ends`() =
        testApplication {
            application { module(config()) }
            val client = createClient { install(ClientWebSockets) }

            repeat(Limits.MAX_SYSTEM_CONNECTIONS + 4) { attempt ->
                client.webSocket("/ws/system") {
                    val hello = withTimeoutOrNull(5_000) { (incoming.receive() as Frame.Text).readText() }
                    assertTrue(
                        hello != null && hello.contains("HELLO"),
                        "connection $attempt was refused: a slot leaked",
                    )
                }
            }
        }

    /**
     * The ceiling actually refuses.
     *
     * The sequential test above proves slots are RELEASED, but it
     * would pass just as happily if the counter were never
     * incremented at all. This holds connections open past a ceiling
     * of two and asserts the next one is turned away -- the guard
     * firing, observed, rather than assumed.
     */
    @Test
    fun `an extra connection past the ceiling is refused`() =
        testApplication {
            application { module(config().copy(maxSystemConnections = 2)) }
            val client = createClient { install(ClientWebSockets) }

            client.webSocket("/ws/system") {
                assertTrue((incoming.receive() as Frame.Text).readText().contains("HELLO"))
                client.webSocket("/ws/system") {
                    assertTrue((incoming.receive() as Frame.Text).readText().contains("HELLO"))

                    // Third, while two are held open.
                    client.webSocket("/ws/system") {
                        // A refusal closes the session, so receive()
                        // THROWS rather than returning a close frame.
                        // runCatching, because an exception here is the
                        // success case and the first version of this
                        // test failed for the right reason.
                        val first =
                            runCatching {
                                withTimeoutOrNull(5_000) { incoming.receive() }
                            }.getOrNull()

                        val refused =
                            first == null ||
                                first is Frame.Close ||
                                (first is Frame.Text && !first.readText().contains("HELLO"))
                        assertTrue(refused, "a third connection was accepted past a ceiling of two")
                    }
                }
            }
        }

    /** Every connection fails after it is counted and before its first message; the next one is still served. */
    @Test
    fun `a connection that fails before its first message gives its place back`() {
        val context = LoggerFactory.getILoggerFactory() as LoggerContext
        val breaks =
            object : TurboFilter() {
                override fun decide(
                    marker: Marker?,
                    logger: Logger,
                    level: Level,
                    format: String?,
                    params: Array<out Any?>?,
                    t: Throwable?,
                ): FilterReply {
                    check(format != "ws open") { "this connection fails, on purpose" }
                    return FilterReply.NEUTRAL
                }
            }
        testApplication {
            application { module(config().copy(maxSystemConnections = 2)) }
            val client = createClient { install(ClientWebSockets) }
            startApplication()
            context.addTurboFilter(breaks)
            try {
                repeat(3) {
                    client.webSocket("/ws/system") {
                        runCatching { withTimeoutOrNull(5_000) { incoming.receive() } }
                    }
                }
            } finally {
                context.turboFilterList.remove(breaks)
            }
            client.webSocket("/ws/system") {
                val first = runCatching { withTimeoutOrNull(5_000) { incoming.receive() } }.getOrNull()
                assertTrue(first is Frame.Text && "HELLO" in first.readText(), "a place was never given back")
            }
        }
    }

    @Test
    fun `the connection ceiling is sized for the stated workload`() {
        // Five matches, two players, plus reconnects and spare tabs.
        // Far above honest use, far below exhausting the host.
        assertTrue(Limits.MAX_SYSTEM_CONNECTIONS >= 20, "too low for 5 concurrent matches")
        assertTrue(Limits.MAX_SYSTEM_CONNECTIONS <= 1024, "not a limit at all")
    }

    @Test
    fun `timeouts are set and finite`() {
        assertTrue(Limits.REQUEST_READ_TIMEOUT_SECONDS in 1..120)
        assertTrue(Limits.RESPONSE_WRITE_TIMEOUT_SECONDS in 1..120)
        // The ping must be shorter than the timeout, or a healthy
        // connection is closed before it is ever asked to answer.
        assertTrue(Limits.WS_PING_SECONDS < Limits.WS_TIMEOUT_SECONDS)
    }

    @Test
    fun `another site's page is not let into the system socket, our own is`() =
        testApplication {
            application { module(config()) }
            val client = createClient { install(ClientWebSockets) }

            suspend fun first(origin: String): String? {
                var got: String? = null
                client.webSocket("/ws/system", request = { header(HttpHeaders.Origin, origin) }) {
                    val frame = withTimeoutOrNull(5_000) { incoming.receiveCatching().getOrNull() }
                    got = (frame as? Frame.Text)?.readText()
                }
                return got
            }
            assertEquals(null, first("https://elsewhere.example"))
            assertTrue("HELLO" in first(config().publicOrigin).orEmpty())
        }
}
