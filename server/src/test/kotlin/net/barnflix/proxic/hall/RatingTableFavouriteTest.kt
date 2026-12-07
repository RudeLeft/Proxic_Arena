package net.barnflix.proxic.hall

import java.time.Instant
import java.util.UUID
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

/**
 * A player's favourite deck on the Hall (RatingLine.favourite): the deck
 * they played most, and on a tie the one they played latest. Maintenance
 * fix 2026-12-06 (owner, by prompt, "Latest played"): the code had kept
 * the first of the tied decks, the one played longest ago.
 */
class RatingTableFavouriteTest {
    private val me = UUID.fromString("00000000-0000-0000-0000-00000000000a")
    private val them = UUID.fromString("00000000-0000-0000-0000-00000000000b")
    private val theirDeck = HallDeck("their-deck", "Theirs", null, null)
    private val start = Instant.parse("2026-12-01T12:00:00Z")

    private fun deck(name: String) = HallDeck("deck-$name", name, null, null)

    /** I play [decks] in this order, one game each, a minute apart; I win them all. */
    private fun favouriteAfter(vararg decks: HallDeck): HallDeck? {
        val table = RatingTable()
        decks.forEachIndexed { i, deck ->
            table.play(
                HallGame(
                    matchId = UUID.randomUUID(),
                    endedAt = start.plusSeconds(60L * i),
                    seats = listOf(HallSeat(me, 1, deck), HallSeat(them, 2, theirDeck)),
                    winnerSeat = 1,
                    turn = 5,
                    concededSeat = null,
                ),
            )
        }
        return table.line(me).favourite
    }

    @Test
    fun `on a tie the deck played latest is the favourite`() {
        val burn = deck("Burn")
        val control = deck("Control")
        assertEquals(control, favouriteAfter(burn, control), "one game each, Control played last")
        assertEquals(burn, favouriteAfter(control, burn), "one game each, Burn played last")
        assertEquals(control, favouriteAfter(burn, control, burn, control), "two games each, Control played last")
        assertEquals(burn, favouriteAfter(burn, control, control, burn), "two games each, Burn played last")
    }

    @Test
    fun `without a tie the deck played most is the favourite, however long ago`() {
        val burn = deck("Burn")
        val control = deck("Control")
        assertEquals(burn, favouriteAfter(burn, burn, control), "Burn twice, Control once (last)")
        assertEquals(control, favouriteAfter(control, burn, control, burn, control), "Control three times")
        assertNull(RatingTable().line(me).favourite, "no games, no favourite")
    }
}
