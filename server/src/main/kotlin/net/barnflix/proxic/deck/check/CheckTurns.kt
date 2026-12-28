package net.barnflix.proxic.deck.check

import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap

/**
 * Card checks one player may have under way at once: each starts a checker
 * process (~611 MB), and an upload waiting for one keeps its file. The next
 * waits its turn, holding no thread.
 */
object CheckTurns {
    const val AT_ONCE = 2
    private val turns = ConcurrentHashMap<UUID, Semaphore>()

    suspend fun <T> inTurn(
        player: UUID,
        work: suspend () -> T,
    ): T = turns.computeIfAbsent(player) { Semaphore(AT_ONCE) }.withPermit { work() }
}
