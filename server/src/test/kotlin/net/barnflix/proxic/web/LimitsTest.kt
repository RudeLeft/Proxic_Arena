package net.barnflix.proxic.web

import io.ktor.client.request.get
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.client.statement.bodyAsText
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.call
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.post
import io.ktor.server.routing.routing
import io.ktor.server.testing.ApplicationTestBuilder
import io.ktor.server.testing.testApplication
import net.barnflix.proxic.module
import net.barnflix.proxic.start.ServerConfig
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/**
 * Infrastructure limits
 *
 * Each limit is tested with its negative control: a request just under the
 * bound must still succeed. A limit that rejects everything passes a "too
 * large is refused" test perfectly while breaking the application, and that
 * failure would not show up until somebody imported a deck.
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
            // A player's words, the limit kept for the log.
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
     * Two probe routes on top of the real module, read the way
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

    /** No declared length, one byte over -- refused like a declared one. */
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

    /** Exactly at the limit, the route reads it all and answers as usual. */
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

    /** A declared length over the limit is still refused before the route runs. */
    @Test
    fun `a declared length over the limit is still refused first`() =
        testApplication {
            probeApp()
            val response =
                client.post("/probe/uncaught") { setBody("x".repeat((Limits.MAX_HTTP_BODY_BYTES + 1).toInt())) }
            assertEquals(HttpStatusCode.PayloadTooLarge, response.status)
            assertTrue(response.bodyAsText().contains("BODY_TOO_LARGE"))
        }

    /** Small bodies, chunked or not, are read as before. */
    @Test
    fun `small bodies are read as before`() =
        testApplication {
            probeApp()
            assertTrue(client.post("/probe/caught") { setBody("hello") }.bodyAsText().contains("\"5\""))
            assertTrue(sendChunked("/probe/uncaught", 300).bodyAsText().contains("\"300\""))
        }

    /**
     * Raised for ONE route, not globally.
     *
     * The deck importer needs 150 MB. Raising the global limit instead
     * would let every endpoint accept a deck-sized body, and is the easy
     * mistake to make when a 413 is in the way.
     */
    @Test
    fun `the raised import limit applies to that route alone`() {
        assertEquals(
            150L * 1024 * 1024,
            Limits.bodyLimitFor("/api/decks/import"),
            "deck import should accept a package",
        )
        for (path in listOf("/api/version", "/api/decks", "/api/system/status", "/", "/ws/user")) {
            assertEquals(
                Limits.MAX_HTTP_BODY_BYTES,
                Limits.bodyLimitFor(path),
                "$path must keep the global limit",
            )
        }
    }

    /**
     * A problem report has its own, bigger limit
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
        // A game sends whole game-state snapshots; a ceiling below ~256 KB
        // would start refusing legitimate frames.
        assertTrue(Limits.MAX_WS_FRAME_BYTES >= 256L * 1024)
    }

    @Test
    fun `timeouts are set and finite`() {
        assertTrue(Limits.REQUEST_READ_TIMEOUT_SECONDS in 1..120)
        assertTrue(Limits.RESPONSE_WRITE_TIMEOUT_SECONDS in 1..120)
        // The ping must be shorter than the timeout, or a healthy
        // connection is closed before it is ever asked to answer.
        assertTrue(Limits.WS_PING_SECONDS < Limits.WS_TIMEOUT_SECONDS)
    }
}
