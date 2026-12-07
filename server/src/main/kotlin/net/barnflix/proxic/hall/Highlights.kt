package net.barnflix.proxic.hall

import net.barnflix.proxic.PlayerWords
import java.time.Instant
import java.util.UUID

// Badges, records and rivalries — spec 0018 H4, spec 0135.
//
// All from the finished games, all time unless a badge says "this
// season". Only what the games record: badges that need more (life
// totals, say) read each game's kept numbers (spec 0136), and a game
// from before they were kept earns none of them.
//
// Spec 0135: the badges and records are counted in the Hall's one walk over
// the games (HallWalk: per-player running counts, never a filter over all
// games per player); this class puts each player's badges together from it.
//
// Spec 0134 (owner decision 2, "only played-out games"): a game ended by
// a concession ("(seat S conceded)", parsed into HallGame.concededSeat)
// counts for no record and no badge. It still counts for the rating,
// wins, form, the leaderboard, the Belt and Latest (Hall.kt), and for
// the rivalries. In a run of wins (On Fire, Longest win streak, Nemesis) a
// conceded win is passed over, neither adding to the run nor ending it;
// a conceded loss is still a loss and ends it. Never Conceded is about
// the player's own concessions, so it reads every game, as before.

/** A badge on the leaderboard: a key the page styles, its words, and its tier ("rare"). */
data class Badge(
    val key: String,
    val label: String,
    val tier: Tier = Tier.COMMON,
    val level: Int = 0,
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
    /** A run's first game (Longest win streak), a reign's first day. */
    val from: Instant? = null,
)

/** Two players and their score; [a] has played more or is first by id. */
data class Rivalry(
    val a: UUID,
    val b: UUID,
    val aWins: Int,
    val bWins: Int,
    val draws: Int,
    /** Spec 0141 -- their last game: its winner (null: a draw), turn and end. */
    val last: HallGame? = null,
) {
    val games get() = aWins + bWins + draws
}

class Highlights(
    private val all: List<HallGame>,
    private val walk: HallWalk,
    private val belt: BeltState,
) {
    private val counts get() = walk.counts

    /** Every badge [userId] has now, best tier first, then the newest (spec 0135's leaderboard order). */
    fun earned(userId: UUID): List<Earned> =
        buildList {
            addAll(counts.ledger.of(userId))
            if (userId == belt.holder) add(Earned(BadgeKind.BELT, belt.since ?: Belt.START))
            counts.run[userId]?.takeIf { it.count >= ON_FIRE }?.let {
                add(Earned(BadgeKind.ON_FIRE, it.hot ?: it.to ?: Instant.EPOCH, run = it.count))
            }
            counts.seasonal[userId]?.forEach { (kind, at) -> add(Earned(kind, at)) }
            counts.neverConceded(userId)?.let { add(Earned(BadgeKind.NEVER_CONCEDED, it)) }
        }.sortedWith(BEST_FIRST)

    /** The leaderboard's badges for [userId], best first. */
    fun badges(userId: UUID): List<Badge> = earned(userId).map { it.toBadge() }

    /** Who has each badge, newest first: for the badge wall (only players still on the boards). */
    fun wall(counted: (UUID) -> Boolean): Map<BadgeKind, List<Pair<UUID, Earned>>> {
        val players = (counts.ledger.players + listOfNotNull(belt.holder) + counts.run.keys + counts.seasonal.keys)
        val byKind = HashMap<BadgeKind, MutableList<Pair<UUID, Earned>>>()
        for (who in players.filter(counted)) {
            for (badge in earned(who)) byKind.getOrPut(badge.kind) { mutableListOf() } += who to badge
        }
        return byKind.mapValues { (_, holders) -> holders.sortedWith(NEWEST) }
    }

    /** How far [userId] is towards each badge that counts towards something ("31 / 100"). */
    fun progress(userId: UUID): List<Progress> {
        val have = earned(userId).associateBy { it.kind }
        return buildList {
            val played = counts.playedOut(userId)
            BadgeKind.GAME_LEVELS
                .firstOrNull { it > played }
                ?.let { add(Progress(BadgeKind.GAMES, played, it)) }

            fun towards(
                kind: BadgeKind,
                count: Int,
                need: Int,
            ) {
                if (kind !in have) add(Progress(kind, minOf(count, need), need))
            }
            if (!counts.hasConceded(
                    userId,
                )
            ) {
                towards(BadgeKind.NEVER_CONCEDED, counts.gamesPlayed(userId), NEVER_CONCEDED_GAMES)
            }
            val decks = counts.deckWins[userId]
            towards(BadgeKind.DECK_MASTER, decks?.size ?: 0, DECK_MASTER)
            towards(BadgeKind.LOYAL, decks?.values?.maxOrNull() ?: 0, PlayerCounts.LOYAL)
            towards(BadgeKind.NEMESIS, counts.nemesisRun(userId), PlayerCounts.NEMESIS)
            towards(BadgeKind.IRON_MAN, counts.bestDay[userId] ?: 0, PlayerCounts.IRON_MAN)
            towards(BadgeKind.ON_FIRE, counts.run[userId]?.count ?: 0, ON_FIRE)
            // Spec 0141.
            towards(BadgeKind.GRAND_SLAM, counts.monoColours[userId]?.size ?: 0, PlayerCounts.GRAND_SLAM)
            towards(BadgeKind.OLD_RIVALS, counts.mostWithOne[userId] ?: 0, PlayerCounts.OLD_RIVALS)
            towards(BadgeKind.DYNASTY, walk.seasonsWon[userId] ?: 0, HallWalk.DYNASTY)
            if (userId == belt.holder) {
                towards(
                    BadgeKind.IRON_WALL,
                    belt.reigns
                        .lastOrNull()
                        ?.defences
                        ?.size ?: 0,
                    HallWalk.IRON_WALL,
                )
            }
        }
    }

    fun records(counted: (UUID) -> Boolean): List<HallRecord> = walk.records.records(counts, counted)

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
                    last = games.last(),
                )
            }.sortedWith(compareByDescending<Rivalry> { it.games }.thenBy { it.a })

    companion object {
        private val NEWEST = compareByDescending<Pair<UUID, Earned>> { it.second.at }.thenBy { it.first }
        const val ON_FIRE = 3
        const val SPEED_TURN = 5
        const val NEVER_CONCEDED_GAMES = 10
        const val DECK_MASTER = 5
    }
}

/** A badge in the leaderboard's words: "On Fire: four wins in a row", "Veteran", "Usurper". */
fun Earned.toBadge(): Badge {
    val label =
        when (kind) {
            BadgeKind.ON_FIRE -> "On Fire: ${PlayerWords.number(run)} wins in a row"
            BadgeKind.GAMES -> BadgeKind.gamesName(level)
            else -> kind.title
        }
    return Badge(kind.key, label, tier, level)
}
