package net.barnflix.proxic

import kotlinx.coroutines.ThreadContextElement
import kotlinx.coroutines.withContext
import org.slf4j.Logger
import org.slf4j.MDC
import java.util.UUID
import kotlin.coroutines.AbstractCoroutineContextElement
import kotlin.coroutines.CoroutineContext

/**
 * Structured log fields — PHASE_01 §1.41.
 *
 * §1.41 names ten fields. Four are supplied by the logging framework
 * itself (timestamp, level, message) or by configuration (service);
 * the rest are context that the code must attach as it becomes known:
 *
 *   request_id     Ktor CallId, per HTTP request (§1.43)
 *   connection_id  per WebSocket connection (§1.30)
 *   session_id     Phase 3
 *   match_id       Phase 6
 *   player_id      Phase 6
 *   error_code     attached when a failure is reported
 *
 * The later ones were declared here before any code set them, on
 * purpose (all are set now; match_id since 2026-12-06, owner, by
 * prompt: "Add the game number" -- [withMatch] and [MatchLogContext]
 * on a game's sockets and routes, its worker's threads and its
 * pauses). A log
 * field added after the code that should set it tends to be
 * populated in some paths and not others, and the gap is invisible
 * until the day a match misbehaves and the lines that matter have no
 * match_id on them.
 *
 * MDC is thread-local. Ktor handlers are coroutines that can resume
 * on a different thread, so a value PUT and never REMOVED can leak
 * into an unrelated request's log lines — attributing one player's
 * errors to another. [withFields] therefore always restores what it
 * found, including on an exception.
 */
object LogContext {
    const val REQUEST_ID = "requestId"
    const val CONNECTION_ID = "connectionId"
    const val SESSION_ID = "sessionId"
    const val MATCH_ID = "matchId"
    const val PLAYER_ID = "playerId"
    const val ERROR_CODE = "errorCode"

    /** Every field §1.41 expects the code to attach. */
    val ALL = listOf(REQUEST_ID, CONNECTION_ID, SESSION_ID, MATCH_ID, PLAYER_ID, ERROR_CODE)

    /**
     * Run [block] with [fields] attached, restoring the previous
     * state afterwards.
     *
     * Restores rather than clears: nesting is normal (a connection
     * inside a request, a match inside a connection), and clearing
     * would silently strip the outer context.
     */
    inline fun <T> withFields(
        vararg fields: Pair<String, String?>,
        block: () -> T,
    ): T {
        val previous = fields.map { (key, _) -> key to MDC.get(key) }
        fields.forEach { (key, value) ->
            if (value == null) MDC.remove(key) else MDC.put(key, value)
        }
        return try {
            block()
        } finally {
            previous.forEach { (key, old) ->
                if (old == null) MDC.remove(key) else MDC.put(key, old)
            }
        }
    }

    /**
     * Run [block], a coroutine's work for one game, with [matchId] on
     * every line it logs, on whatever thread it resumes ([MatchLogContext]),
     * and the field as it was afterwards. The block keeps its caller's
     * receiver (a socket session stays the scope its launches use).
     */
    suspend fun <T> withMatch(
        matchId: UUID,
        block: suspend () -> T,
    ): T = withContext(MatchLogContext(matchId)) { block() }
}

/**
 * Spec 0229 (Phase 12 Decision 99) -- a warning, with its [code] in the
 * line's `err=` field and, when given, the game in `match=` (a background
 * job has no request or socket to have put it there). The request,
 * connection, session and player fields come from the MDC as on every
 * line. A [Throwable] last in [args] is logged with its stack, as slf4j
 * does. `ErrorRepliesTest` fails a bare `warn(` or `error(` in the server.
 */
fun Logger.warnCoded(
    code: String,
    message: String,
    vararg args: Any?,
    match: Any? = null,
) = coded(code, match) { warn(message, *args) }

/** [warnCoded] at ERROR: something broke that nobody asked for. */
fun Logger.errorCoded(
    code: String,
    message: String,
    vararg args: Any?,
    match: Any? = null,
) = coded(code, match) { error(message, *args) }

/** The code, and the game when one is named; with none, the game already in the MDC stays. */
private inline fun coded(
    code: String,
    match: Any?,
    line: () -> Unit,
) = LogContext.withFields(
    LogContext.ERROR_CODE to code,
    LogContext.MATCH_ID to (match?.toString() ?: MDC.get(LogContext.MATCH_ID)),
) { line() }

/**
 * [LogContext.MATCH_ID] for a coroutine (§1.41; owner 2026-12-06).
 *
 * MDC is thread-local and a coroutine moves between threads, so a value
 * put once is lost at the first suspension, or worse, left behind for
 * whatever runs next on that thread. A context element is set again
 * each time the coroutine resumes and put back each time it suspends.
 * It touches this one field only: Ktor's CallLogging keeps the request
 * id in an MDCContext of its own, which comes earlier in the context and
 * so is applied first; this one is applied after it and undone before it.
 */
class MatchLogContext(
    matchId: UUID,
) : AbstractCoroutineContextElement(Key),
    ThreadContextElement<String?> {
    private val id = matchId.toString()

    companion object Key : CoroutineContext.Key<MatchLogContext>

    override fun updateThreadContext(context: CoroutineContext): String? {
        val old = MDC.get(LogContext.MATCH_ID)
        MDC.put(LogContext.MATCH_ID, id)
        return old
    }

    override fun restoreThreadContext(
        context: CoroutineContext,
        oldState: String?,
    ) {
        if (oldState == null) MDC.remove(LogContext.MATCH_ID) else MDC.put(LogContext.MATCH_ID, oldState)
    }
}
