package net.barnflix.proxic.hall

import net.barnflix.proxic.PlayerWords
import java.time.Instant
import java.util.UUID

// Badges, records and rivalries — spec 0018 H4.
//
// All from the finished games, all time unless a badge says "this
// season". Only what the games record: badges that need more (life
// totals, say) wait until the games keep it.
//
// Spec 0134 (owner decision 2, "only played-out games"): a game ended by
// a concession ("(seat S conceded)", parsed into HallGame.concededSeat)
// counts for no record and no badge. It still counts for the rating,
// wins, form, the leaderboard, the Belt and Latest (Hall.kt), and for
// the rivalries. In a run of wins (On Fire, Longest win streak) a
// conceded win is passed over, neither adding to the run nor ending it;
// a conceded loss is still a loss and ends it. Never Conceded is about
// the player's own concessions, so it reads every game, as before.

/** A badge on the leaderboard: a key the page styles, and its words. */
data class Badge(
    val key: String,
    val label: String,
)

/** A record: what, who, the figure, a line of detail, and when (spec 0134: the card's date). */
data class HallRecord(
    val key: String,
    val label: String,
    val userId: UUID,
    val value: Int,
    val detail: String,
    /** When it was set: the game's end, or a run's last game. */
    val at: Instant? = null,
    /** A run's first game (Longest win streak). */
    val from: Instant? = null,
)

/** Two players and their score; [a] has played more or is first by id. */
data class Rivalry(
    val a: UUID,
    val b: UUID,
    val aWins: Int,
    val bWins: Int,
    val draws: Int,
) {
    val games get() = aWins + bWins + draws
}

class Highlights(
    private val all: List<HallGame>,
    private val season: List<HallGame>,
) {
    /** A run of wins: how many, and its first and last game's end. */
    private class Run(
        val count: Int,
        val from: Instant?,
        val to: Instant?,
    )

    /**
     * Each player's current run (On Fire) and best run (Longest win streak),
     * all time, in one pass. A draw or a loss ends a run; a conceded win is
     * passed over (spec 0134).
     */
    private val runs: Pair<Map<UUID, Run>, Map<UUID, Run>> by lazy {
        val run = HashMap<UUID, Run>()
        val best = HashMap<UUID, Run>()
        for (game in all) {
            for (seat in game.seats) {
                val won = game.winner?.userId == seat.userId
                if (won && !game.playedOut) continue
                val before = run[seat.userId]
                val now =
                    if (won) {
                        Run(
                            (before?.count ?: 0) + 1,
                            before?.from?.takeIf { before.count > 0 } ?: game.endedAt,
                            game.endedAt,
                        )
                    } else {
                        Run(0, null, null)
                    }
                run[seat.userId] = now
                if (now.count > (best[seat.userId]?.count ?: 0)) best[seat.userId] = now
            }
        }
        run to best
    }

    /** Distinct decks each player has won a played-out game with, all time. */
    private val decksWonWith: Map<UUID, Int> by lazy {
        all
            .filter { it.playedOut }
            .mapNotNull { it.winner }
            .groupBy { it.userId }
            .mapValues { (_, seats) -> seats.map { it.deck.key }.distinct().size }
    }

    /** Players who beat the season's leader (as it stood just before) this season. */
    private val giantSlayers: Set<UUID> by lazy {
        val table = RatingTable()
        val slayers = HashSet<UUID>()
        for (game in season) {
            val leader = table.ranked(Seasons.RANKED).firstOrNull()?.userId
            if (leader != null && game.playedOut &&
                game.loser?.userId == leader
            ) {
                game.winner?.let { slayers += it.userId }
            }
            table.play(game)
        }
        slayers
    }

    fun badges(
        userId: UUID,
        beltHolder: UUID?,
    ): List<Badge> =
        buildList {
            if (userId == beltHolder) add(Badge("belt", "Belt Holder"))
            val streak = runs.first[userId]?.count ?: 0
            if (streak >= ON_FIRE) add(Badge("on-fire", "On Fire: ${PlayerWords.number(streak)} wins in a row"))
            if (userId in giantSlayers) add(Badge("giant-slayer", "Giant Slayer"))
            if (season.any {
                    it.playedOut && it.winner?.userId == userId && (it.turn ?: Int.MAX_VALUE) <= SPEED_TURN
                }
            ) {
                add(Badge("speed-demon", "Speed Demon"))
            }
            val played = all.filter { it.seatOf(userId) != null }
            if (played.size >= NEVER_CONCEDED_GAMES && played.none { it.concededSeat == it.seatOf(userId)?.seat }) {
                add(Badge("never-conceded", "Never Conceded"))
            }
            if ((decksWonWith[userId] ?: 0) >= DECK_MASTER) add(Badge("deck-master", "Deck Master"))
        }

    fun records(counted: (UUID) -> Boolean): List<HallRecord> =
        buildList {
            val wins = all.filter { it.playedOut && it.turn != null && it.winner?.userId?.let(counted) == true }
            wins
                .minWithOrNull(compareBy<HallGame> { it.turn }.thenBy { it.endedAt })
                ?.let { game ->
                    val winner = game.winner!!
                    add(
                        HallRecord(
                            "fastest-win",
                            "Fastest win",
                            winner.userId,
                            game.turn!!,
                            winner.deck.name,
                            game.endedAt,
                        ),
                    )
                }
            runs.second
                .filter { counted(it.key) && it.value.count > 0 }
                .maxWithOrNull(compareBy<Map.Entry<UUID, Run>> { it.value.count }.thenByDescending { it.key })
                ?.let {
                    add(
                        HallRecord(
                            "win-streak",
                            "Longest win streak",
                            it.key,
                            it.value.count,
                            "",
                            it.value.to,
                            it.value.from,
                        ),
                    )
                }
            wins
                .maxWithOrNull(compareBy<HallGame> { it.turn }.thenByDescending { it.endedAt })
                ?.let { game ->
                    val beaten = game.loser!!.userId.toString()
                    add(
                        HallRecord(
                            "longest-game",
                            "Longest game",
                            game.winner!!.userId,
                            game.turn!!,
                            beaten,
                            game.endedAt,
                        ),
                    )
                }
            decksWonWith
                .filter { counted(it.key) }
                .maxWithOrNull(compareBy<Map.Entry<UUID, Int>> { it.value }.thenByDescending { it.key })
                ?.let { add(HallRecord("deck-count", "Most decks won with", it.key, it.value, "")) }
        }

    /** Every pairing that has played, most games first. */
    fun rivalries(counted: (UUID) -> Boolean): List<Rivalry> =
        all
            .filter { game -> game.seats.all { counted(it.userId) } }
            .groupBy { game -> game.seats.map { it.userId }.sorted() }
            .map { (pair, games) ->
                val (a, b) = pair
                Rivalry(
                    a = a,
                    b = b,
                    aWins = games.count { it.winner?.userId == a },
                    bWins = games.count { it.winner?.userId == b },
                    draws = games.count { it.winnerSeat == null },
                )
            }.sortedWith(compareByDescending<Rivalry> { it.games }.thenBy { it.a })

    companion object {
        const val ON_FIRE = 3
        const val SPEED_TURN = 5
        const val NEVER_CONCEDED_GAMES = 10
        const val DECK_MASTER = 5
    }
}
