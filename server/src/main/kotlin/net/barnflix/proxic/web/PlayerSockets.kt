package net.barnflix.proxic.web

import io.ktor.server.websocket.DefaultWebSocketServerSession
import io.ktor.websocket.CloseReason
import io.ktor.websocket.close
import net.barnflix.proxic.base.PlayerLimit
import java.time.Duration
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap

/**
 * What one player's connections of one kind may take of the server: so many
 * open at once, and opened and heard no faster than this. All far above what
 * a person's tabs do; past it a connection waits its turn, or is closed when
 * [MOST] are open.
 */
class PlayerSockets(
    private val opens: PlayerLimit = PlayerLimit(burst = 20, refillEvery = Duration.ofSeconds(1)),
    private val messages: PlayerLimit = PlayerLimit(burst = 100, refillEvery = Duration.ofMillis(50)),
) {
    private val open = ConcurrentHashMap<UUID, Int>()

    /** [work] for a connection of [player]'s that just opened on [session]. */
    suspend fun hold(
        session: DefaultWebSocketServerSession,
        player: UUID,
        work: suspend () -> Unit,
    ) {
        opens.waitTurn(player)
        try {
            if (open.merge(player, 1, Int::plus)!! > MOST) {
                return session.close(CloseReason(CloseReason.Codes.TRY_AGAIN_LATER, "too many open pages"))
            }
            work()
        } finally {
            open.computeIfPresent(player) { _, n -> (n - 1).takeIf { it > 0 } }
        }
    }

    /** Before each message of [player]'s is read. */
    suspend fun heard(player: UUID) = messages.waitTurn(player)

    companion object {
        const val MOST = 20
    }
}
