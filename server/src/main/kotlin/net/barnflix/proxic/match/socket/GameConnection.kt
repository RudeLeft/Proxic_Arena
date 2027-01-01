package net.barnflix.proxic.match.socket

import io.ktor.websocket.CloseReason
import io.ktor.websocket.close
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.long
import net.barnflix.proxic.auth.signin.SESSION_COOKIE
import net.barnflix.proxic.auth.signin.Sessions
import net.barnflix.proxic.auth.signin.authCookie
import net.barnflix.proxic.auth.signin.authenticateOffLoop
import net.barnflix.proxic.base.warnCoded
import net.barnflix.proxic.match.live.MatchRuntime
import net.barnflix.proxic.match.live.awayEndMessage
import net.barnflix.proxic.match.live.concede
import net.barnflix.proxic.match.live.concedeAcceptedMessage
import net.barnflix.proxic.match.live.concedeRefusedMessage
import net.barnflix.proxic.match.live.endForAway
import net.barnflix.proxic.match.live.fightsSeen
import net.barnflix.proxic.match.live.reportsClosed
import net.barnflix.proxic.match.live.restOver
import net.barnflix.proxic.match.live.search
import net.barnflix.proxic.match.worker.DecisionRefusal
import java.util.UUID
import kotlin.time.Duration
import kotlin.time.Duration.Companion.seconds

// One open game connection: what the page sends on it, and its end when it falls behind or closes.

/**
 * [connection]'s queue fell behind (SendQueue.kt, QueueLimits):
 * nothing more is queued for it. Closed with 4002 "behind" if the close can
 * still be written within [BEHIND_CLOSE_MS], and the session ended either way,
 * so a page that stopped reading cannot hold it open. The page reconnects as
 * from any lost connection and is sent the whole board.
 */
internal fun io.ktor.server.websocket.DefaultWebSocketServerSession.fellBehind(
    matchId: UUID,
    connection: Connection,
    waiting: Int,
    oldestMillis: Long,
) {
    connection.queue.stop()
    fellBehind("match $matchId: connection ${connection.connectionId}", waiting, oldestMillis, matchId)
}

/** The same for any of the player's sockets ([who]: which, for the log): the lobby's has its own queue. */
internal fun io.ktor.server.websocket.DefaultWebSocketServerSession.fellBehind(
    who: String,
    waiting: Int,
    oldestMillis: Long,
    matchId: UUID? = null,
) {
    socketLog.warnCoded(
        "CONNECTION_BEHIND",
        "$who fell behind ($waiting waiting, the oldest for $oldestMillis ms): closed",
        match = matchId,
    )
    val session = this
    launch {
        withTimeoutOrNull(BEHIND_CLOSE_MS) {
            session.close(CloseReason(BEHIND_CODE, "behind"))
            session.closeReason.await()
        }
        session.cancel()
    }
}

/**
 * [work] on a game connection for as long as its sign-in lasts: one
 * ended meanwhile (signed out everywhere, a new password, the account
 * disabled) ends the connection within [every], as the lobby's does. A
 * database that does not answer ends nothing.
 */
internal suspend fun io.ktor.server.websocket.DefaultWebSocketServerSession.whileSignedIn(
    sessions: Sessions,
    every: Duration,
    work: suspend () -> Unit,
) {
    val session = this
    val token = call.authCookie(SESSION_COOKIE).orEmpty()
    val asking =
        launch {
            do {
                delay(every)
                val ended = runCatching { sessions.authenticateOffLoop(token) == null }.getOrDefault(false)
            } while (!ended)
            withTimeoutOrNull(BEHIND_CLOSE_MS) {
                session.close(CloseReason(CloseReason.Codes.VIOLATED_POLICY, "session ended"))
                session.closeReason.await()
            }
            session.cancel()
        }
    try {
        work()
    } finally {
        asking.cancel()
    }
}

/** How often an open game connection's sign-in is asked for again, as the lobby's is. */
internal val STILL_SIGNED_IN = 30.seconds

/** The close code of a connection that fell behind (protocol/README.md). */
const val BEHIND_CODE: Short = 4002

/** How long the close of a connection that fell behind may take to be written and answered. */
private const val BEHIND_CLOSE_MS = 2_000L

/**
 * MATCH_RESYNC on one connection. Nothing in it is acted on:
 * `have` is written to the log line only, as numbers. At most one a second is
 * answered; more are ignored, the first of them logged.
 */
internal class Resyncs(
    private val matchId: UUID,
    private val connectionId: String,
) {
    private var last = 0L
    private var ignored = false

    /** True when [text] is a MATCH_RESYNC to answer now (an answered one is logged). */
    fun asked(
        text: String,
        connection: Connection,
    ): Boolean {
        if (!text.contains("\"MATCH_RESYNC\"")) return false
        val message = runCatching { json.parseToJsonElement(text) as JsonObject }.getOrNull() ?: return false
        if (message["type"]?.jsonPrimitive?.contentOrNullSafe() != "MATCH_RESYNC") return false
        val have = message["have"] as? JsonObject

        fun number(key: String) = runCatching { have?.get(key)?.jsonPrimitive?.long }.getOrNull()?.toString() ?: "?"
        val had = "${number("gameEpoch")}/${number("stateRevision")}"
        val now = System.currentTimeMillis()
        if (now - last < RESYNC_GAP_MS) {
            if (ignored) return false
            ignored = true
            socketLog.warnCoded(
                "BOARD_ASKED_AGAIN",
                "match $matchId: connection $connectionId asked for a full board again at once: ignored",
                match = matchId,
            )
            return false
        }
        last = now
        socketLog.warnCoded(
            "BOARD_ASKED_AGAIN",
            "match $matchId: connection $connectionId asked for a full board " +
                "(had $had, sent ${connection.board.sent()})",
            match = matchId,
        )
        return true
    }
}

private const val RESYNC_GAP_MS = 1_000L

/**
 * One line per connection as it closes: its boards, as deltas and whole by
 * why (the measure counts them). And its queue: the most messages waiting at
 * once and the longest one waited.
 */
internal fun boardsSent(
    matchId: UUID,
    connection: Connection,
) {
    val queue = connection.queue.summary()
    socketLog.info(
        "match $matchId: connection ${connection.connectionId} queue: most waiting ${queue.most}, " +
            "longest wait ${queue.longestMillis} ms${if (queue.behind) ", fell behind" else ""}",
    )
    val counts = connection.board.counts.toSortedMap()
    if (counts.isEmpty()) return
    val told = counts.entries.joinToString { "${it.key} ${it.value}" }
    socketLog.info("match $matchId: connection ${connection.connectionId} boards sent: $told")
}

private val json = Json { ignoreUnknownKeys = true }

/**
 * One message from a browser.
 *
 * The ONLY things read from it are the decision id and
 * the chosen action. Not `seat`, not `userId`, not a Forge player
 * id, not a state version: those are the server's to know, and a
 * client that could supply them could answer for somebody else or
 * defeat the staleness check by naming the current version.
 */
internal fun handle(
    text: String,
    matchId: UUID,
    userId: UUID,
    runtime: MatchRuntime,
): JsonObject? {
    val message =
        runCatching { json.parseToJsonElement(text) as JsonObject }.getOrNull() ?: return null

    return when (message["type"]?.jsonPrimitive?.content) {
        "DECISION_RESPONSE" -> {
            val decisionId =
                runCatching { message.getValue("decisionId").jsonPrimitive.long }.getOrNull()
                    ?: return refusalMessage(0, DecisionRefusal.STALE_DECISION)
            // A missing actionId is a PASS, which is an answer and
            // not an absence of one.
            val actionId = message["actionId"]?.jsonPrimitive?.contentOrNullSafe()

            when (val refusal = runtime.answer(matchId, userId, decisionId, actionId)) {
                null -> decisionAcceptedMessage(decisionId)
                else -> refusalMessage(decisionId, refusal)
            }
        }

        // Search a question's options. Only the decision id
        // and the text are read; who is searching is the session's.
        // Results come back later, as DECISION_OPTIONS.
        "DECISION_SEARCH" -> {
            val decisionId =
                runCatching { message.getValue("decisionId").jsonPrimitive.long }.getOrNull()
                    ?: return searchRefusedMessage(0, DecisionRefusal.STALE_DECISION)
            val query = message["query"]?.jsonPrimitive?.contentOrNullSafe().orEmpty()
            runtime.search(matchId, userId, decisionId, query)?.let { searchRefusedMessage(decisionId, it) }
        }

        // Nothing is read from it at all: who
        // concedes is the session's, and for their own seat only.
        "CONCEDE" -> {
            when (val refusal = runtime.concede(matchId, userId)) {
                null -> concedeAcceptedMessage()
                else -> concedeRefusedMessage(refusal)
            }
        }

        // What the page has shown or its player has put away. No reply.
        "REPORTS_CLOSED", "REST_OVER", "FIGHTS_SEEN" -> {
            noted(message, matchId, userId, runtime)
            null
        }

        // The other player has been offline long enough:
        // the player still here ends the game, as the other's
        // concession, so the game names the winner. Nothing but the
        // type is read: who is away, and for how long, is the server's.
        // "away" is the GAME connection's drop.
        "END_FOR_AWAY" -> {
            val live = runtime.liveMatch(matchId) ?: return awayEndMessage("UNREACHABLE")
            awayEndMessage(live.endForAway(userId))
        }

        // A newer client saying something this server has not
        // heard of is ignored rather than disconnected.
        else -> {
            null
        }
    }
}

/** Only the number in [message] is read: whose page it is, is the session's ([userId]). */
private fun noted(
    message: JsonObject,
    matchId: UUID,
    userId: UUID,
    runtime: MatchRuntime,
) {
    fun number(key: String) = runCatching { message.getValue(key).jsonPrimitive.long }.getOrNull()
    when (message["type"]?.jsonPrimitive?.content) {
        // The player closed their report window, which showed reports up to `upTo` (a stamp the worker gave).
        "REPORTS_CLOSED" -> number("upTo")?.let { runtime.reportsClosed(matchId, userId, it) }

        // The act button clicked while stack entry `entry` rested.
        "REST_OVER" -> number("entry")?.let { runtime.restOver(matchId, userId, it.toInt()) }

        // The page has shown the attacks of damage wave `wave`.
        "FIGHTS_SEEN" -> number("wave")?.let { runtime.fightsSeen(matchId, userId, it) }
    }
}

private fun kotlinx.serialization.json.JsonPrimitive.contentOrNullSafe(): String? =
    if (this is kotlinx.serialization.json.JsonNull) null else content
