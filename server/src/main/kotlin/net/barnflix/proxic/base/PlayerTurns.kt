package net.barnflix.proxic.base

import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap

/** Heavy work one player may have under way at once: the next waits its turn, holding no thread. */
class PlayerTurns(
    private val atOnce: Int,
) {
    private val turns = ConcurrentHashMap<UUID, Semaphore>()

    suspend fun <T> inTurn(
        player: UUID,
        work: suspend () -> T,
    ): T = turns.computeIfAbsent(player) { Semaphore(atOnce) }.withPermit { work() }
}
