package net.barnflix.proxic

import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpMethod
import io.ktor.http.HttpStatusCode
import io.ktor.http.content.OutgoingContent
import io.ktor.http.withCharset
import io.ktor.server.application.ApplicationCall
import io.ktor.server.application.call
import io.ktor.server.application.createApplicationPlugin
import io.ktor.server.application.hooks.ReceiveRequestBytes
import io.ktor.server.application.hooks.ResponseSent
import io.ktor.server.plugins.callid.callId
import io.ktor.server.request.httpMethod
import io.ktor.server.request.path
import io.ktor.server.response.ApplicationSendPipeline
import io.ktor.server.response.respond
import io.ktor.util.AttributeKey
import io.ktor.utils.io.ByteReadChannel
import io.ktor.utils.io.WriterScope
import io.ktor.utils.io.readAvailable
import io.ktor.utils.io.writeFully
import io.ktor.utils.io.writer
import kotlinx.coroutines.Job
import kotlinx.serialization.json.Json
import org.slf4j.LoggerFactory
import java.io.IOException
import kotlin.coroutines.cancellation.CancellationException

/**
 * Infrastructure limits — PHASE_01 §1.99, §1.100.
 *
 * §1.100 asks for "reasonable infrastructure limits", explicitly not
 * sophisticated public-service rate limiting. These are the four it
 * names, sized against the stated ceiling of five concurrent matches
 * on one host.
 *
 * The reasoning behind each number matters more than the number: an
 * unexplained limit is one nobody dares change, so it either blocks
 * legitimate work forever or gets raised to infinity the first time
 * it fires.
 */
object Limits {
    /**
     * Largest accepted HTTP request body.
     *
     * Phase 1 accepts no uploads at all, so this is deliberately
     * small. Phase 2 imports deck packages — a ZIP with artwork,
     * hundreds of megabytes — and must raise it FOR THAT ROUTE
     * rather than globally. A single global limit wide enough for a
     * deck package would let any endpoint accept one.
     */
    const val MAX_HTTP_BODY_BYTES: Long = 1L * 1024 * 1024

    /**
     * Largest accepted WebSocket frame.
     *
     * Phase 6 sends full game-state snapshots, which are the biggest
     * legitimate frames this protocol will carry. A 130-card board
     * with stack and zones is tens of kilobytes of JSON; 1 MB leaves
     * a wide margin while still bounding a hostile client.
     */
    const val MAX_WS_FRAME_BYTES: Long = 1L * 1024 * 1024

    /**
     * Concurrent /ws/system connections.
     *
     * Five matches, two players each, plus reconnects and a spare
     * browser tab per person. 64 is far above any honest use and far
     * below what would exhaust the host.
     */
    const val MAX_SYSTEM_CONNECTIONS: Int = 64

    /** Seconds a request may take to arrive before Netty drops it. */
    const val REQUEST_READ_TIMEOUT_SECONDS: Int = 30

    /** Seconds a response may take to write. */
    const val RESPONSE_WRITE_TIMEOUT_SECONDS: Int = 30

    /** How often an idle socket is pinged, and how long it may not answer. */
    const val WS_PING_SECONDS: Long = 15
    const val WS_TIMEOUT_SECONDS: Long = 30

    /**
     * Spec 0120 (owner Q7 B) -- a PLAYER's game connection is pinged this
     * often, and closed when a ping has had no pong for this long: at least
     * 5 s of real silence is a drop, and the game pauses. Ktor sends a ping 2 s
     * after the last pong and waits 5 s for its answer, so a line that dies
     * pauses the game 5 to 7 s later (RUN: spec 0120's As built). A pong wait
     * of 3 s (the first build) let a 3 s stall on a 300 ms link count as a drop
     * when a ping was on its way as it began (CI run 46026863141): spec 0119's
     * poor link is never cut. Answered by the browser itself, never by the
     * page's script (a hidden or frozen tab keeps answering: Amendment 2).
     * Spectators' connections and the lobby keep the above.
     */
    const val MATCH_PING_MS: Long = 2_000
    const val MATCH_PONG_WAIT_MS: Long = 5_000

    /**
     * The report route's limit: 32 MiB (33,554,432 bytes). Spec 0086
     * Amendment 2 set 5 MB; raised 2026-12-06 (owner, by prompt) so that
     * every report the page lets a player send is read, and a picture or a
     * log over what a report takes gets the report's own words
     * (Reports.PICTURE_TOO_LARGE, "The page's log is too large to send."),
     * never a 413.
     *
     * The page sends one JSON body (ReportDialog.tsx `send`): the picture as
     * a base64 data URL, at most 13,333,336 characters for the
     * 10,000,000-byte picture the page lets through (`MAX_PICTURE_BYTES`);
     * the log, as JSON lines escaped once more inside the body; the answers
     * (each box at most 4,000 characters) and the context. The page's log
     * is at most 4,000 lines of 400 characters (reportLog.ts): about 1.9 MB
     * of ordinary text, 4.8 MB in three-byte UTF-8, and at worst about
     * 11.4 MB when every character is one JSON writes as a six-character escape (7 bytes
     * once escaped twice). 13.4 + 11.4 MB and the answers is about 25 MB;
     * 32 MiB keeps that with room to spare. A real report with a 10 MB
     * picture is about 15-16 MB.
     */
    const val REPORT_BODY_BYTES: Long = 32L * 1024 * 1024

    /**
     * Routes that accept more than [MAX_HTTP_BODY_BYTES], and how
     * much (PHASE_02 carry-forward C1).
     *
     * Deck import accepts a package of up to 150 MB. The GLOBAL
     * limit stays at 1 MB: raising it instead would let every
     * endpoint accept a deck-sized body, which is the opposite of
     * what PHASE_02 §2.30 asks for.
     *
     * Found by running it — the first version of the import endpoint
     * was refused by this plugin before the route ever saw the
     * upload, with a 413 naming the global limit.
     */
    private val ROUTE_LIMITS: List<Pair<String, Long>> =
        listOf(
            "/api/decks/import" to 150L * 1024 * 1024,
            // Spec 0022 -- the same package, sent by a linked computer.
            "/api/deck-builder/decks" to 150L * 1024 * 1024,
            // Spec 0086, Amendment 2 (owner 2026-11-14) -- a problem report:
            // its screen picture (now a JPEG) and its log, with room to spare;
            // 32 MiB since 2026-12-06 (a picture of up to 10 MB).
            "/api/reports" to REPORT_BODY_BYTES,
        )

    fun bodyLimitFor(path: String): Long =
        ROUTE_LIMITS.firstOrNull { (prefix, _) -> path.startsWith(prefix) }?.second
            ?: MAX_HTTP_BODY_BYTES
}

/** Spec 0118 -- what a body that passed its route's limit is failed with, mid-read. */
class BodyTooLargeException(
    val limit: Long,
) : IOException("request body over $limit bytes")

/** Set on a call whose body passed its limit while it was read: how many bytes had been read. */
private val BODY_LIMIT_PASSED = AttributeKey<Long>("proxic.body-limit-passed")

/** The coroutine counting a call's body, stopped when the answer has gone (ResponseSent). */
private val BODY_COUNTER = AttributeKey<Job>("proxic.body-counter")

/** Bytes moved per read while counting; the body is never held whole. */
private const val COUNT_BUFFER_BYTES = 8 * 1024

private val BODY_LOG = LoggerFactory.getLogger("net.barnflix.proxic.Limits")

private val REFUSAL_JSON = Json { encodeDefaults = true }

/** True when this call's body passed its route's limit while being read (spec 0118). */
internal fun ApplicationCall.bodyLimitPassed(): Boolean = attributes.contains(BODY_LIMIT_PASSED)

/** The one 413 answer, both for a declared length and for a counted body. */
internal fun ApplicationCall.bodyTooLarge(): ErrorResponse =
    ErrorResponse(
        errorCode = "BODY_TOO_LARGE",
        // Spec 0114 (W2-138): a player's words; the limit is
        // in the log line, not the sentence.
        detail = "That was too much to send at once.",
        requestId = callId,
    )

/**
 * Bound every HTTP request body by its route's limit (`Limits.bodyLimitFor`).
 *
 * Two gates, one answer (413 `BODY_TOO_LARGE`):
 *
 * 1. **A declared `Content-Length` over the limit** is refused before a
 *    byte is read, as it always was.
 * 2. **Every body is counted as it is read** (spec 0118). The first gate
 *    alone let a body with no declared length (chunked) through whole:
 *    Netty bounds each chunk, not the body. Now the channel a route reads
 *    from is a counted copy of the request's (`ReceiveRequestBytes`):
 *    bytes are passed on as they arrive, never collected first, and the
 *    moment the count passes the limit the copy stops reading and fails
 *    with [BodyTooLargeException]. The route never sees a byte past the
 *    limit. Most routes read with `runCatching { call.receive<T>() }`, so
 *    the failure would turn into their own "could not read that" answer;
 *    instead, whatever the call answers after that is replaced, here in
 *    the send pipeline, by the same 413 the first gate gives.
 *
 * No request decompression is installed (Ktor's Compression plugin is
 * configured to encode answers only; HttpEfficiency.kt), so the bytes counted are the bytes the route reads.
 * WebSocket frames are bounded by `MAX_WS_FRAME_BYTES`, not here.
 */
val BodySizeLimit =
    createApplicationPlugin(name = "BodySizeLimit") {
        onCall { call ->
            val declared = call.request.headers[HttpHeaders.ContentLength]?.toLongOrNull() ?: return@onCall
            // Per-route, not global (carry-forward C1): deck import
            // accepts a package, every other endpoint does not.
            val limit = Limits.bodyLimitFor(call.request.path())
            if (declared > limit) {
                BODY_LOG.info("body of {} bytes refused at {}; the limit is {}", declared, call.request.path(), limit)
                call.respond(HttpStatusCode.PayloadTooLarge, call.bodyTooLarge())
            }
        }

        on(ReceiveRequestBytes) { call, body ->
            // A WebSocket's stream is its frames, bounded by MAX_WS_FRAME_BYTES;
            // counting it would end the socket after a megabyte of play.
            if (call.isWebSocketUpgrade()) return@on body
            val limit = Limits.bodyLimitFor(call.request.path())
            val counter = call.application.writer(autoFlush = true) { countInto(call, body, limit) }
            // Ktor 3: a WriterJob is no longer a Job; it carries one.
            call.attributes.put(BODY_COUNTER, counter.job)
            counter.channel
        }

        // A route that stopped reading early must not leave the copy waiting.
        on(ResponseSent) { call -> call.attributes.getOrNull(BODY_COUNTER)?.cancel() }

        application.sendPipeline.intercept(ApplicationSendPipeline.Before) { message ->
            if (!call.bodyLimitPassed() || message is BodyTooLargeAnswer) return@intercept
            call.response.status(HttpStatusCode.PayloadTooLarge)
            val json = REFUSAL_JSON.encodeToString(ErrorResponse.serializer(), call.bodyTooLarge())
            proceedWith(BodyTooLargeAnswer(json))
        }
    }

/** A GET asking for a WebSocket: the only request whose stream is not counted. */
private fun ApplicationCall.isWebSocketUpgrade(): Boolean =
    request.httpMethod == HttpMethod.Get &&
        request.headers[HttpHeaders.Upgrade].equals("websocket", ignoreCase = true)

/** The 413 as JSON, already encoded, so it replaces any answer whatever that answer's type. */
private class BodyTooLargeAnswer(
    json: String,
) : OutgoingContent.ByteArrayContent() {
    private val bytes = json.toByteArray(Charsets.UTF_8)
    override val contentType = ContentType.Application.Json.withCharset(Charsets.UTF_8)
    override val contentLength = bytes.size.toLong()
    override val status = HttpStatusCode.PayloadTooLarge

    override fun bytes(): ByteArray = bytes
}

/** Copy [body] into this writer's channel, counting; fail it once [limit] is passed. */
@Suppress("TooGenericExceptionCaught") // any read failure is handed on to the reader, as unwrapped it was
private suspend fun WriterScope.countInto(
    call: ApplicationCall,
    body: ByteReadChannel,
    limit: Long,
) {
    val buffer = ByteArray(COUNT_BUFFER_BYTES)
    var total = 0L
    try {
        while (true) {
            val read = body.readAvailable(buffer, 0, buffer.size)
            if (read < 0) break
            total += read
            if (total > limit) {
                call.attributes.put(BODY_LIMIT_PASSED, total)
                BODY_LOG.info(
                    "body of at least {} bytes refused at {}; the limit is {}",
                    total,
                    call.request.path(),
                    limit,
                )
                // Ktor 3: cancel(cause) is what Ktor 2's close(cause) did.
                channel.cancel(BodyTooLargeException(limit))
                return
            }
            channel.writeFully(buffer, 0, read)
        }
    } catch (cancelled: CancellationException) {
        throw cancelled
    } catch (failed: Throwable) {
        channel.cancel(failed)
    }
}
