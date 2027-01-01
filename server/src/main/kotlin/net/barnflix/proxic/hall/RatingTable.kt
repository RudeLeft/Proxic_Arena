package net.barnflix.proxic.hall

import java.time.Instant
import java.util.UUID
import kotlin.math.pow
import kotlin.math.roundToInt

// The rating.
//
// Elo: everyone starts at 1000, and a finished game moves the winner up
// and the loser down by K times how unexpected the result was. Playing
// more never raises a rating by itself; only winning does, and beating
// a stronger player is worth more than beating a weaker one. A draw
// changes nothing (owner).
//
// In a game for 3 or 4 the winner gains what a game for 2 against the
// losers' average rating gives, and the losers share that cost; who went
// out first is no matter (the owner's choice).

object Elo {
    const val START = 1000
    const val K = 32

    /** The chance [rating] beats [other], as Elo has it. */
    fun expected(
        rating: Int,
        other: Int,
    ): Double = 1.0 / (1.0 + 10.0.pow((other - rating) / 400.0))

    /** What the winner gains and the loser loses. */
    fun change(
        winner: Int,
        loser: Int,
    ): Int = (K * (1.0 - expected(winner, loser))).roundToInt()

    /** [cost] shared by [ratings]' players, in their order: evenly, an odd point to the best rated first. */
    fun shares(
        cost: Int,
        ratings: List<Int>,
    ): List<Int> {
        val odd = ratings.indices.sortedByDescending { ratings[it] }.take(cost % ratings.size)
        return ratings.indices.map { cost / ratings.size + if (it in odd) 1 else 0 }
    }
}

/** One player's line in a table: a season's, or all time. */
class RatingLine(
    val userId: UUID,
) {
    var rating = Elo.START
    var wins = 0
    var losses = 0
    var draws = 0

    /** The last change, + or -; 0 after a draw. */
    var lastChange = 0

    /** When the rating last changed (never by a draw): the tie-break goes to whoever got there first. */
    var lastAt: Instant = Instant.MIN

    /** W, L or D, oldest first. */
    val form = StringBuilder()

    /** Each deck and its games, the deck played longest ago first ([played] moves a deck to the end). */
    val deckPlays = LinkedHashMap<String, Pair<HallDeck, Int>>()

    val games get() = wins + losses + draws

    /**
     * The deck played most; on a tie, the one played latest ("Latest played": the first maximum had
     * been kept, the
     * deck played longest ago).
     */
    val favourite: HallDeck? get() {
        val most = deckPlays.values.maxOfOrNull { it.second } ?: return null
        return deckPlays.values.last { it.second == most }.first
    }

    internal fun played(
        deck: HallDeck,
        mark: Char,
        change: Int,
        at: Instant,
    ) {
        form.append(mark)
        lastChange = change
        rating += change
        if (change != 0) lastAt = at
        val before = deckPlays.remove(deck.key)?.second ?: 0
        deckPlays[deck.key] = deck to before + 1
    }
}

/** A table of ratings, fed games in the order they ended. */
class RatingTable {
    private val lines = LinkedHashMap<UUID, RatingLine>()

    fun line(userId: UUID): RatingLine = lines.getOrPut(userId) { RatingLine(userId) }

    val all: Collection<RatingLine> get() = lines.values

    /** How many games it was fed. */
    var games = 0
        private set

    /** How much higher the players [game]'s winner beat were rated, on average; 0 for a draw. */
    fun gap(game: HallGame): Int = game.winner?.let { beaten(game) - line(it.userId).rating } ?: 0

    private fun beaten(game: HallGame): Int =
        game.losers
            .map { line(it.userId).rating }
            .average()
            .roundToInt()

    /** Plays one game; returns the winner's gain (0 for a draw). */
    fun play(game: HallGame): Int {
        games++
        val winner = game.winner
        val losers = game.losers
        if (winner == null || losers.isEmpty()) {
            for (seat in game.seats) line(seat.userId).also { it.draws++ }.played(seat.deck, 'D', 0, game.endedAt)
            return 0
        }
        val w = line(winner.userId)
        val change = Elo.change(w.rating, beaten(game))
        val shares = Elo.shares(change, losers.map { line(it.userId).rating })
        w.wins++
        w.played(winner.deck, 'W', change, game.endedAt)
        losers.zip(shares).forEach { (loser, share) ->
            line(loser.userId).also { it.losses++ }.played(loser.deck, 'L', -share, game.endedAt)
        }
        return change
    }

    /** Players with [minGames] or more, best first: rating, then wins, then whoever got there first. */
    fun ranked(
        minGames: Int,
        counted: (UUID) -> Boolean = { true },
    ): List<RatingLine> =
        lines.values
            .filter { it.games >= minGames && counted(it.userId) }
            .sortedWith(BEST_FIRST)

    /** The first of the players [eligible], in the same order; null when there are none. */
    fun best(eligible: (RatingLine) -> Boolean): RatingLine? = lines.values.filter(eligible).minWithOrNull(BEST_FIRST)

    companion object {
        private val BEST_FIRST =
            compareByDescending<RatingLine> { it.rating }
                .thenByDescending { it.wins }
                .thenBy { it.lastAt }
                .thenBy { it.userId }

        /** A table from [games], in order. */
        fun of(games: List<HallGame>): RatingTable = RatingTable().also { table -> games.forEach { table.play(it) } }
    }
}
