package net.barnflix.proxic.hall

import java.time.Duration
import java.time.Instant
import java.util.UUID

// The Hall's records: some from the games' results, some from each game's
// numbers.
//
// Each player's best for each record is kept as the walk goes (HallWalk);
// the record is the best of the players still on the boards. A tie goes to
// whoever set it first: a player's best only moves when it is beaten, not
// equalled, and between players the earlier date wins. (Longest win streak
// and Most decks won with keep their own tie rule, by player.) Only
// played-out games set a record.
//
// Five records cannot be shared by both kinds of game (the owner's choice):
// Commander starts at 40 life, so its games run longer, deal more damage and
// begin above most of Open Format's highest lives. It keeps its own best for
// those; every other record counts both.

/** A player's best for one record. */
class Best(
    val value: Int,
    val at: Instant?,
    val detail: String = "",
    val from: Instant? = null,
)

class RecordCounts {
    /** Each record's best per player; [LOWEST] records keep the lowest. */
    private val bests = HashMap<String, HashMap<UUID, Best>>()
    private val seasonWins = HashMap<UUID, Int>()

    /** Each player's bests from the games' numbers, by [NUMBER_KEYS]' order. */
    private val numberBests = HashMap<UUID, Array<Best?>>()

    fun newSeason() = seasonWins.clear()

    private fun offer(
        key: String,
        userId: UUID,
        best: Best,
    ) {
        val mine = bests.getOrPut(key) { HashMap() }
        val before = mine[userId]
        val better =
            before == null ||
                if (key in LOWEST) best.value < before.value else best.value > before.value
        if (better) mine[userId] = best
    }

    /** A played-out game finished: [count] is the player's played-out games so far. */
    fun played(
        userId: UUID,
        count: Int,
        at: Instant,
    ) = offer(MOST_GAMES, userId, Best(count, at))

    /**
     * A played-out win: its turn, time, the rating gap it beat, the rating it
     * reached, and its season ("2026-11", or "2026-12/2027-01" for a longer
     * one).
     */
    fun win(
        game: HallGame,
        gap: Int,
        rating: Int,
        month: String,
    ) {
        val winner = game.winner!!.userId
        val beaten = game.losers.ids()
        val at = game.endedAt
        game.turn?.let {
            offer(game.own(FASTEST_WIN), winner, Best(it, at, game.winner!!.deck.name))
            offer(game.own(LONGEST_GAME), winner, Best(it, at, beaten))
        }
        val wins = (seasonWins[winner] ?: 0) + 1
        seasonWins[winner] = wins
        offer(SEASON_WINS, winner, Best(wins, at, month))
        offer(PEAK_RATING, winner, Best(rating, at))
        if (gap > 0) offer(BIGGEST_UPSET, winner, Best(gap, at, beaten))
        game.startedAt?.let { started ->
            val minutes = Duration.between(started, at).toMinutes().toInt()
            if (minutes > 0) offer(game.own(LONGEST_TIME), winner, Best(minutes, at, beaten, started))
        }
    }

    /**
     * A played-out game's numbers (none for a game from before):
     * the most damage in a game and in a turn (detail: the opponent), the
     * highest life, the most life gained, the most spells in a turn and the
     * most tokens (detail: the deck), and Closest call, the lowest life a
     * winner finished on (detail: who was beaten). A zero sets nothing.
     */
    fun numbers(game: HallGame) {
        for (seat in game.playedBy) {
            val n = seat.numbers ?: continue
            val who = seat.userId
            // One look-up per player and game (the walk reads every
            // game's numbers); the opponent's id and the deck's name
            // are made only for a new best.
            val mine = numberBests.getOrPut(who) { arrayOfNulls(NUMBER_KEYS.size) }
            val opponent = {
                game.seats.filter { it.userId != who }.ids()
            }
            val deck = { seat.deck.name }
            mine.most(
                if (game.commander) COMMANDER_DAMAGE_AT else DAMAGE_GAME_AT,
                n.damageDealt,
                game.endedAt,
                opponent,
            )
            mine.most(DAMAGE_TURN_AT, n.mostDamageInTurn, game.endedAt, opponent)
            mine.most(if (game.commander) COMMANDER_LIFE_AT else HIGHEST_LIFE_AT, n.highestLife, game.endedAt, deck)
            mine.most(LIFE_GAINED_AT, n.lifeGained, game.endedAt, deck)
            mine.most(SPELLS_TURN_AT, n.mostSpellsInTurn, game.endedAt, deck)
            mine.most(ARMY_AT, n.tokensCreated, game.endedAt, deck)
            if (game.winnerSeat == seat.seat) {
                val before = mine[CLOSEST_CALL_AT]
                if (before == null || n.lifeAtEnd < before.value) {
                    mine[CLOSEST_CALL_AT] = Best(n.lifeAtEnd, game.endedAt, opponent())
                }
            }
        }
    }

    /** A "most" record: kept when it beats this player's best; a zero sets none. */
    private fun Array<Best?>.most(
        at: Int,
        value: Int,
        ended: Instant,
        detail: () -> String,
    ) {
        if (value <= 0) return
        val before = this[at]
        if (before == null || value > before.value) this[at] = Best(value, ended, detail())
    }

    /** The Belt's records from its reigns: the most days held, and the most played-out defences in one. */
    fun belt(
        reigns: List<Reign>,
        now: Instant,
    ) {
        for (reign in reigns) {
            val days = Duration.between(reign.from, reign.to ?: now).toDays().toInt()
            // Set when the reign reached that many days.
            val reached = reign.from.plus(Duration.ofDays(days.toLong()))
            if (days > 0) {
                offer(BELT_REIGN, reign.holder, Best(days, reached, if (reign.to == null) "now" else "", reign.from))
            }
            if (reign.defences.isNotEmpty()) {
                offer(BELT_DEFENCES, reign.holder, Best(reign.defences.size, reign.defences.last(), "", reign.from))
            }
        }
    }

    /** The record holder among [counted] players: the best value, then the earliest. */
    private fun holder(
        key: String,
        counted: (UUID) -> Boolean,
    ): Pair<UUID, Best>? {
        val byValue =
            if (key in
                LOWEST
            ) {
                compareBy<Map.Entry<UUID, Best>> { it.value.value }
            } else {
                compareByDescending { it.value.value }
            }
        return bests[key]
            ?.entries
            ?.filter { counted(it.key) }
            ?.minWithOrNull(byValue.thenBy { it.value.at ?: Instant.MAX }.thenBy { it.key })
            ?.let { it.key to it.value }
    }

    /** Every record that has a holder, today's four first, in the spec's order. */
    fun records(
        counts: PlayerCounts,
        counted: (UUID) -> Boolean,
    ): List<HallRecord> =
        buildList {
            fun add(
                key: String,
                label: String,
                commander: Boolean = false,
            ) = holder(if (commander) COMMANDER + key else key, counted)?.let { (who, best) ->
                add(HallRecord(key, label, who, best.value, best.detail, best.at, best.from, commander))
            }
            add(FASTEST_WIN, "Fastest win")
            counts.bestRun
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
            add(LONGEST_GAME, "Longest game")
            counts.deckWins
                .filter { counted(it.key) }
                .maxWithOrNull(
                    compareBy<Map.Entry<UUID, HashMap<String, Int>>> { it.value.size }.thenByDescending { it.key },
                )?.let { add(HallRecord("deck-count", "Most decks won with", it.key, it.value.size, "")) }
            add(MOST_GAMES, "Most games played")
            add(SEASON_WINS, "Most wins in a season")
            add(PEAK_RATING, "Highest rating ever")
            add(BIGGEST_UPSET, "Biggest upset")
            add(BELT_REIGN, "Longest Belt reign")
            add(BELT_DEFENCES, "Most Belt defences")
            add(LONGEST_TIME, "Longest game (time)")
            NUMBER_KEYS.forEachIndexed { index, key ->
                val holders = HashMap<UUID, Best>()
                numberBests.forEach { (who, mine) -> mine[index]?.let { holders[who] = it } }
                bests[key] = holders
            }
            add(DAMAGE_GAME, "Most damage in one game")
            add(DAMAGE_TURN, "Most damage in one turn")
            add(HIGHEST_LIFE, "Highest life total")
            add(CLOSEST_CALL, "Closest call")
            add(LIFE_GAINED, "Most life gained in a game")
            add(SPELLS_TURN, "Most spells in one turn")
            add(ARMY, "Biggest army")
            add(FASTEST_WIN, "Fastest win", commander = true)
            add(LONGEST_GAME, "Longest game", commander = true)
            add(LONGEST_TIME, "Longest game (time)", commander = true)
            add(DAMAGE_GAME, "Most damage in one game", commander = true)
            add(HIGHEST_LIFE, "Highest life total", commander = true)
        }

    companion object {
        const val FASTEST_WIN = "fastest-win"
        const val LONGEST_GAME = "longest-game"
        const val MOST_GAMES = "most-games"
        const val SEASON_WINS = "season-wins"
        const val PEAK_RATING = "peak-rating"
        const val BIGGEST_UPSET = "biggest-upset"
        const val BELT_REIGN = "belt-reign"
        const val BELT_DEFENCES = "belt-defences"
        const val LONGEST_TIME = "longest-time"
        const val DAMAGE_GAME = "damage-game"
        const val DAMAGE_TURN = "damage-turn"
        const val HIGHEST_LIFE = "highest-life"
        const val CLOSEST_CALL = "closest-call"
        const val LIFE_GAINED = "life-gained"
        const val SPELLS_TURN = "spells-turn"
        const val ARMY = "biggest-army"

        /** Before the key of a record Commander keeps apart. */
        private const val COMMANDER = "commander:"

        private fun HallGame.own(key: String) = if (commander) COMMANDER + key else key

        /** The players a record's line names: 1 id, or a game for 3 or 4's others with spaces between. */
        private fun List<HallSeat>.ids() = joinToString(" ") { it.userId.toString() }

        private val LOWEST = setOf(FASTEST_WIN, COMMANDER + FASTEST_WIN, CLOSEST_CALL)

        /** The records from a game's numbers, in the order [numberBests] keeps them. */
        private val NUMBER_KEYS =
            listOf(DAMAGE_GAME, DAMAGE_TURN, HIGHEST_LIFE, LIFE_GAINED, SPELLS_TURN, ARMY, CLOSEST_CALL) +
                listOf(COMMANDER + DAMAGE_GAME, COMMANDER + HIGHEST_LIFE)
        private const val DAMAGE_GAME_AT = 0
        private const val DAMAGE_TURN_AT = 1
        private const val HIGHEST_LIFE_AT = 2
        private const val LIFE_GAINED_AT = 3
        private const val SPELLS_TURN_AT = 4
        private const val ARMY_AT = 5
        private const val CLOSEST_CALL_AT = 6
        private const val COMMANDER_DAMAGE_AT = 7
        private const val COMMANDER_LIFE_AT = 8
    }
}
