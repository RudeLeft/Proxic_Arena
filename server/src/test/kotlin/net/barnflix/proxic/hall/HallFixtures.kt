package net.barnflix.proxic.hall

import java.time.Duration
import java.time.Instant
import java.util.UUID

/** Players by name and finished games between them, for the Hall's rule tests. */
internal object HallFixtures {
    fun id(name: String): UUID = UUID.nameUUIDFromBytes(name.toByteArray())

    /** [winner] beat [loser] at [at]; with [draw], nobody won. */
    fun game(
        winner: String,
        loser: String,
        at: String,
        draw: Boolean = false,
    ): HallGame {
        val seats =
            listOf(winner, loser).mapIndexed { index, who ->
                HallSeat(id(who), index + 1, HallDeck("$who deck", "$who deck", null, null))
            }
        return HallGame(UUID.randomUUID(), Instant.parse(at), seats, if (draw) null else 1, 10, null)
    }

    /** [count] wins of [winner] over [loser], an hour apart from [from]. */
    fun wins(
        winner: String,
        loser: String,
        from: String,
        count: Int = 5,
    ): List<HallGame> {
        val start = Instant.parse(from)
        return (0 until count).map { game(winner, loser, start.plus(Duration.ofHours(it.toLong())).toString()) }
    }
}
