package net.barnflix.proxic.web

import io.ktor.server.request.path
import java.io.IOException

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
     * Small on purpose. A route that takes uploads raises it for
     * itself alone.
     */
    const val MAX_HTTP_BODY_BYTES: Long = 1L * 1024 * 1024

    /**
     * Largest accepted WebSocket frame.
     *
     * A frame the server receives: a browser's answers and requests are
     * a few kilobytes. It does not limit the boards the server sends.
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
