package net.barnflix.proxic.hall

import java.util.UUID

// Spec 0137 -- a deck's record in the Deck Depot: the wins and losses a player
// had with it, from the games already saved.
//
// Worked out from the Hall's kept game list (HallCache), the same one the Hall
// and the lobby's standings read, so the Depot adds no database read and no
// query per deck: one pass over the kept games for the player asking. A game
// ended by a concession counts here as the game it was (spec 0137; the Hall's
// records and badges leave those out, spec 0134, but a deck's record is just
// its results). A draw is neither a win nor a loss. A game counts for the deck
// the player brought to it, by its id (HallDeck.key), so a deck that was
// renamed keeps its record and a deleted one's games match no deck.
//
// Spec 0272 (Decision 140 Q7) -- only games played with the deck's current
// version count: an Update that changes its cards starts its record again at
// 0-0 ("it's not the same deck anymore"); the Hall's own history is untouched.

/** Wins and losses with one deck. */
data class DeckRecord(
    val wins: Int,
    val losses: Int,
)

object DeckRecords {
    /** [userId]'s record with each deck they played, keyed by deck id; decks never played are absent. */
    fun of(
        games: List<HallGame>,
        userId: UUID,
    ): Map<String, DeckRecord> {
        val wins = HashMap<String, Int>()
        val losses = HashMap<String, Int>()
        for (game in games) {
            val seat = game.seatOf(userId) ?: continue
            if (!seat.currentDeck) continue
            val winner = game.winnerSeat ?: continue
            val into = if (winner == seat.seat) wins else losses
            into.merge(seat.deck.key, 1, Int::plus)
        }
        return (wins.keys + losses.keys).associateWith { DeckRecord(wins[it] ?: 0, losses[it] ?: 0) }
    }
}
