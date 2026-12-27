package net.barnflix.proxic.match.socket

import io.ktor.websocket.Frame
import kotlinx.coroutines.channels.SendChannel
import kotlinx.serialization.json.add
import net.barnflix.proxic.match.board.BoardStream
import net.barnflix.proxic.match.board.deliver
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap

// The connections open on each game, by person.

internal class Connection(
    val connectionId: String,
    val outgoing: SendChannel<Frame>,
    /** P11-D4 -- this connection takes MATCH_DELTA (it asked, and the server's switch allows it). */
    deltas: Boolean = false,
    /** P11-D4 (TEST ONLY, PROXIC_TEST_DELTA_CHECK) -- each delta carries the whole board too. */
    check: Boolean = false,
    limits: QueueLimits = QueueLimits(),
    clock: () -> Long = System::currentTimeMillis,
) {
    /** P11-D3 -- the history this connection's page holds; P11-D4 -- and the last board it was sent. */
    val board = BoardStream(deltas, check)

    /**
     * P11-D6 -- everything this connection is sent, in order, emptied by its
     * own coroutine (SendQueue.kt): nobody who sends to it ever waits on its
     * socket. Each board goes through [board] as it leaves.
     */
    val queue = SendQueue<Outgoing>(limits, clock) { write(it) }

    /** Queue [item] for this connection. Never suspends; false if the connection is behind or closing. */
    fun offer(item: Outgoing): Boolean = queue.offer(item)

    private suspend fun write(item: Outgoing): Boolean {
        when (item) {
            is Outgoing.Message -> {
                deliver(item.message, item.text, item.memo)
            }

            is Outgoing.Resend -> {
                board.resend(outgoing) { item.stored }
            }

            is Outgoing.Close -> {
                outgoing.send(Frame.Close(item.reason))
                return false
            }

            is Outgoing.Beat -> {
                outgoing.send(Frame.Text(beatMessage(board.lastSent()).toString()))
            }
        }
        return true
    }
}

/**
 * The connections watching each match, by user. Opening and closing change
 * a match's list in one step ([ConcurrentHashMap.compute]), so a list found
 * empty is never dropped with a connection just added to it.
 */
class MatchWatchers {
    private val watchers =
        ConcurrentHashMap<UUID, ConcurrentHashMap<UUID, MutableSet<Connection>>>()

    internal fun open(
        matchId: UUID,
        userId: UUID,
        connectionId: String,
        outgoing: SendChannel<Frame>,
        deltas: Boolean = false,
        check: Boolean = false,
        // P11-D6 -- where the connection's queue is emptied (MatchSocket: the
        // socket's own session) and who is told it fell behind.
        scope: kotlinx.coroutines.CoroutineScope = SendQueue.DIRECT,
        behind: (Connection, Int, Long) -> Unit = { _, _, _ -> },
        limits: QueueLimits = QueueLimits(),
    ): Connection {
        val connection = Connection(connectionId, outgoing, deltas, check, limits)
        connection.queue.start(scope) { waiting, oldest -> behind(connection, waiting, oldest) }
        watchers.compute(matchId) { _, known ->
            val users = known ?: ConcurrentHashMap()
            users.computeIfAbsent(userId) { ConcurrentHashMap.newKeySet() }.add(connection)
            users
        }
        return connection
    }

    fun close(
        matchId: UUID,
        userId: UUID,
        connectionId: String,
    ) {
        watchers.computeIfPresent(matchId) { _, users ->
            users.computeIfPresent(userId) { _, connections ->
                connections.removeIf { it.connectionId == connectionId }
                connections.takeIf { it.isNotEmpty() }
            }
            users.takeIf { it.isNotEmpty() }
        }
    }

    internal fun of(
        matchId: UUID,
        userId: UUID,
    ): List<Connection> = watchers[matchId]?.get(userId)?.toList().orEmpty()

    /** Spec 0047 — every connection to one match, whoever holds it. */
    internal fun all(matchId: UUID): List<Connection> = watchers[matchId]?.values?.flatten().orEmpty()

    /** Spec 0047 — how many people (not tabs) are connected to one match. */
    fun people(matchId: UUID): Int = watchers[matchId]?.size ?: 0

    /** Spec 0067 — who (not how many tabs) is connected to one match. */
    fun users(matchId: UUID): Set<UUID> = watchers[matchId]?.keys?.toSet().orEmpty()
}
