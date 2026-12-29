package net.barnflix.proxic.deck.check

import net.barnflix.proxic.base.PlayerTurns
import java.util.UUID

/**
 * Card checks one player may have under way at once: each starts a checker
 * process (~611 MB), and an upload waiting for one keeps its file.
 */
object CheckTurns {
    const val AT_ONCE = 2
    private val turns = PlayerTurns(AT_ONCE)

    suspend fun <T> inTurn(
        player: UUID,
        work: suspend () -> T,
    ): T = turns.inTurn(player, work)
}
