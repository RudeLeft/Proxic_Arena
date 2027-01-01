package net.barnflix.proxic.hall

import java.time.Instant
import java.time.YearMonth
import java.time.ZoneId
import java.util.UUID

// The Hall's one walk over the finished games.
//
// Everything the Hall works out game by game is worked out here, in one pass
// over the games oldest first, with per-player running counts: each season's
// table as it was played (the gains Latest shows, the past seasons' places,
// this season's board), the all-time table, the badges and the records.
// Never one filter over all games per player or per month: that costs more
// with every game kept.

class HallWalk(
    games: List<HallGame>,
    private val seasons: Seasons,
    private val current: YearMonth,
    private val zone: ZoneId,
    /** Who is on the boards: a disabled account is not. */
    private val counted: (UUID) -> Boolean,
) {
    /** This season's table, as it stands. */
    var season = RatingTable()
        private set

    /** This season's games (oldest first). */
    val seasonGames = mutableListOf<HallGame>()

    val allTime = RatingTable()

    /** Each finished season's table (a season before this one that had a game), by its first month. */
    val finished = LinkedHashMap<YearMonth, RatingTable>()

    /** What each win was worth to the winner in its season's table (Latest). */
    val gains = HashMap<UUID, Int>()

    val counts = PlayerCounts(zone)
    val records = RecordCounts()

    /** (Clean Sweep) whom each player beat in a played-out game, this season as walked. */
    private var beaten = HashMap<UUID, HashSet<UUID>>()

    /** The same for each finished season. */
    private val beatenIn = HashMap<YearMonth, HashMap<UUID, HashSet<UUID>>>()

    init {
        var month: YearMonth? = null
        var label = ""
        var table = RatingTable()
        for (game in games) {
            // The game's season: one month up to November 2026, two months from December 2026.
            val at = seasons.seasonOf(game.endedAt)
            if (at != month) {
                month?.let { finish(it, table) }
                month = at
                label = Seasons.label(at)
                table = RatingTable()
                beaten = HashMap()
                records.newSeason()
            }
            play(game, table, at == current, label)
        }
        month?.let { finish(it, table) }
    }

    private fun play(
        game: HallGame,
        table: RatingTable,
        thisSeason: Boolean,
        season: String,
    ) {
        val winner = game.winner?.userId
        val losers = game.losers.map { it.userId }
        // Before the game: the ratings it was played at, and this season's
        // leader as the board shows them (Giant Slayer).
        val gap = table.gap(game)
        val leader =
            if (thisSeason && winner != null) {
                table.best { it.games >= Seasons.RANKED && counted(it.userId) }?.userId
            } else {
                null
            }
        gains[game.matchId] = table.play(game)
        allTime.play(game)
        if (thisSeason) seasonGames += game
        counts.game(game, gap, thisSeason && leader != null && leader in losers, thisSeason)
        if (game.playedOut && winner != null) {
            records.win(game, gap, table.line(winner).rating, season)
            beaten.getOrPut(winner) { HashSet() } += losers
        }
        game.playedBy.forEach { records.played(it.userId, counts.playedOut(it.userId), game.endedAt) }
        // The game's numbers, where it has them (games from before have none).
        if (game.playedOut) {
            counts.ledger.numbers(game)
            records.numbers(game)
        }
    }

    private fun finish(
        month: YearMonth,
        table: RatingTable,
    ) {
        if (month == current) {
            season = table
        } else if (month < current) {
            finished[month] = table
            beatenIn[month] = beaten
        }
    }

    /** (Dynasty's progress) seasons each player has won. */
    val seasonsWon = HashMap<UUID, Int>()

    /**
     * Season badges, for the finished seasons only, at each season's end.
     * Every account counts, disabled or not: a finished season is kept for good.
     * Season Champion (first), Podium (top three), Wooden Spoon (Last, with
     * four or more ranked), Dynasty (a second season won), Perfect
     * Season (five games or more and none lost, as the season's table counts
     * them) and Clean Sweep (a played-out win over every other player ranked
     * in that season).
     */
    fun seasonBadges() {
        for ((month, table) in finished) {
            val places = Places.of(table) { true }
            val ended = seasons.endsAt(month)
            places.podium.firstOrNull()?.let { champion ->
                counts.ledger.earn(champion.userId, BadgeKind.SEASON_CHAMPION, ended)
                val won = (seasonsWon[champion.userId] ?: 0) + 1
                seasonsWon[champion.userId] = won
                if (won == DYNASTY) counts.ledger.earn(champion.userId, BadgeKind.DYNASTY, ended)
            }
            places.podium.forEach { counts.ledger.earn(it.userId, BadgeKind.PODIUM, ended) }
            places.last?.let { counts.ledger.earn(it.userId, BadgeKind.WOODEN_SPOON, ended) }
            table.all
                .filter { it.games >= Seasons.RANKED && it.losses == 0 }
                .forEach { counts.ledger.earn(it.userId, BadgeKind.PERFECT_SEASON, ended) }
            val ranked = table.ranked(Seasons.RANKED).map { it.userId }
            val beat = beatenIn[month].orEmpty()
            for (who in ranked) {
                val others = ranked.filter { it != who }
                if (others.isNotEmpty() && beat[who].orEmpty().containsAll(others)) {
                    counts.ledger.earn(who, BadgeKind.CLEAN_SWEEP, ended)
                }
            }
        }
    }

    /** (Generous) when each player first shared a deck with another player. */
    fun shareBadges(shares: Map<UUID, Instant>) {
        for ((who, at) in shares) counts.ledger.earn(who, BadgeKind.GENEROUS, at)
    }

    /** The Belt's badges from its reigns: Usurper (took it from its holder), Iron Wall (three defences in one). */
    fun beltBadges(reigns: List<Reign>) {
        for (reign in reigns) {
            if (reign.usurped) counts.ledger.earn(reign.holder, BadgeKind.USURPER, reign.from)
            reign.defences.getOrNull(IRON_WALL - 1)?.let { counts.ledger.earn(reign.holder, BadgeKind.IRON_WALL, it) }
        }
    }

    companion object {
        const val IRON_WALL = 3

        /** Seasons won for Dynasty. */
        const val DYNASTY = 2
    }
}

/** A run of played-out wins: how many, when it began and last grew, and when it reached On Fire's three. */
class Run(
    val count: Int,
    val from: Instant?,
    val to: Instant?,
    val hot: Instant?,
)

/**
 * Each player's running counts, game by game, and the badges they earn.
 * The owner's rule: a game ended by a concession earns nothing; in a run
 * (On Fire, the longest streak, Nemesis) a conceded win is passed over and
 * a conceded loss ends it, as a loss.
 */
class PlayerCounts(
    private val zone: ZoneId,
) {
    val ledger = BadgeLedger()

    /** The current run of wins, and each player's best. */
    val run = HashMap<UUID, Run>()
    val bestRun = HashMap<UUID, Run>()

    private val playedOut = HashMap<UUID, Int>()
    private val everyGame = HashMap<UUID, Int>()
    private val tenthGame = HashMap<UUID, Instant>()
    private val conceded = HashSet<UUID>()

    /** Played-out wins with each deck. */
    val deckWins = HashMap<UUID, HashMap<String, Int>>()

    /** Iron Man: the day of the last game, games that day, and the best day. */
    private val day = HashMap<UUID, Pair<java.time.LocalDate, Int>>()
    val bestDay = HashMap<UUID, Int>()

    private val nemeses = Nemeses(ledger)

    /** (Old Rivals) played-out games between each pair. */
    private val rivals = Rivals(ledger)

    /** Each player's most played-out games with one opponent (Old Rivals' progress). */
    val mostWithOne: Map<UUID, Int> get() = rivals.most

    /** (Hat-Trick) the day of the last played-out win, and wins that day. */
    private val winDay = HashMap<UUID, Pair<java.time.LocalDate, Int>>()

    /** (Grand Slam) the colours of the one-colour decks each player has won with. */
    val monoColours = HashMap<UUID, MutableSet<Char>>()

    /** This season's Giant Slayer and Speed Demon (today's rules), with their dates. */
    val seasonal = HashMap<UUID, LinkedHashMap<BadgeKind, Instant>>()

    fun playedOut(userId: UUID): Int = playedOut[userId] ?: 0

    fun gamesPlayed(userId: UUID): Int = everyGame[userId] ?: 0

    fun neverConceded(userId: UUID): Instant? = tenthGame[userId]?.takeIf { userId !in conceded }

    fun hasConceded(userId: UUID): Boolean = userId in conceded

    /** The best run a player has going against one opponent (Nemesis's progress). */
    fun nemesisRun(userId: UUID): Int = nemeses.best(userId)

    fun game(
        game: HallGame,
        gap: Int,
        beatLeader: Boolean,
        thisSeason: Boolean,
    ) {
        for (seat in game.seats) {
            val who = seat.userId
            val games = (everyGame[who] ?: 0) + 1
            everyGame[who] = games
            if (game.concededSeat == seat.seat || seat.seat in game.quitSeats) conceded += who
            if (games == Highlights.NEVER_CONCEDED_GAMES) tenthGame[who] = game.endedAt
            runOf(game, who)
        }
        nemeses.game(game)
        if (!game.playedOut) return
        for (seat in game.playedBy) played(game, seat.userId)
        rivals.game(game)
        val winner = game.winner ?: return
        won(game, winner, gap)
        if (thisSeason && beatLeader) seasonal(winner.userId, BadgeKind.GIANT_SLAYER, game.endedAt)
        if (thisSeason && (game.turn ?: Int.MAX_VALUE) <= Highlights.SPEED_TURN) {
            seasonal(winner.userId, BadgeKind.SPEED_DEMON, game.endedAt)
        }
    }

    private fun seasonal(
        userId: UUID,
        kind: BadgeKind,
        at: Instant,
    ) {
        seasonal.getOrPut(userId) { LinkedHashMap() }.putIfAbsent(kind, at)
    }

    /** Badges every played-out game can earn its players: the games levels, Night Owl, Iron Man, Peacemaker. */
    private fun played(
        game: HallGame,
        who: UUID,
    ) {
        val at = game.endedAt
        val count = (playedOut[who] ?: 0) + 1
        playedOut[who] = count
        val level = BadgeKind.GAME_LEVELS.indexOf(count) + 1
        if (level > 0) ledger.earn(who, BadgeKind.GAMES, at, level)
        val local = at.atZone(zone)
        if (local.hour < NIGHT_ENDS) ledger.earn(who, BadgeKind.NIGHT_OWL, at)
        val date = local.toLocalDate()
        val today = day[who]?.takeIf { it.first == date }?.second?.plus(1) ?: 1
        day[who] = date to today
        if (today > (bestDay[who] ?: 0)) bestDay[who] = today
        if (today == IRON_MAN) ledger.earn(who, BadgeKind.IRON_MAN, at)
        if (game.winnerSeat == null) ledger.earn(who, BadgeKind.PEACEMAKER, at)
    }

    /** Badges a played-out win can earn the winner. */
    private fun won(
        game: HallGame,
        winner: HallSeat,
        gap: Int,
    ) {
        val who = winner.userId
        val at = game.endedAt
        ledger.earn(who, BadgeKind.FIRST_BLOOD, at)
        if ((game.turn ?: 0) >= MARATHON) ledger.earn(who, BadgeKind.MARATHON, at)
        if (gap >= UPSET) ledger.earn(who, BadgeKind.UPSET, at)
        if (game.altWinCard != null) ledger.earn(who, BadgeKind.ALTERNATE_ENDING, at)
        val decks = deckWins.getOrPut(who) { HashMap() }
        val withDeck = (decks[winner.deck.key] ?: 0) + 1
        decks[winner.deck.key] = withDeck
        if (withDeck == LOYAL) ledger.earn(who, BadgeKind.LOYAL, at)
        if (decks.size == Highlights.DECK_MASTER && withDeck == 1) ledger.earn(who, BadgeKind.DECK_MASTER, at)
        // Hat-Trick: three wins in one day (the seasons' zone).
        val date = at.atZone(zone).toLocalDate()
        val wins = winDay[who]?.takeIf { it.first == date }?.second?.plus(1) ?: 1
        winDay[who] = date to wins
        if (wins == HAT_TRICK) ledger.earn(who, BadgeKind.HAT_TRICK, at)
        // Mono Mage and Grand Slam: the deck's colours as it was played.
        val colours = winner.deck.playedColors
        if (colours != null && colours.length == 1) {
            ledger.earn(who, BadgeKind.MONO_MAGE, at)
            val won = monoColours.getOrPut(who) { HashSet() }
            if (won.add(colours[0]) && won.size == GRAND_SLAM) ledger.earn(who, BadgeKind.GRAND_SLAM, at)
        }
    }

    /** On Fire's run and the longest streak (concessions as [PlayerCounts] says). */
    private fun runOf(
        game: HallGame,
        who: UUID,
    ) {
        val won = game.winner?.userId == who
        if (won && !game.playedOut) return
        val before = run[who]
        val now =
            if (won) {
                val count = (before?.count ?: 0) + 1
                Run(
                    count,
                    before?.from?.takeIf { before.count > 0 } ?: game.endedAt,
                    game.endedAt,
                    if (count == Highlights.ON_FIRE) game.endedAt else before?.hot,
                )
            } else {
                Run(0, null, null, null)
            }
        run[who] = now
        if (now.count > (bestRun[who]?.count ?: 0)) bestRun[who] = now
    }

    companion object {
        const val MARATHON = 20
        const val UPSET = 100
        const val LOYAL = 10
        const val IRON_MAN = 5
        const val NEMESIS = 5

        // What each of these badges asks for.
        const val HAT_TRICK = 3
        const val OLD_RIVALS = 25
        const val GRAND_SLAM = 5

        /** Night Owl: a game finished from 00:00 to 04:59, the server's time. */
        const val NIGHT_ENDS = 5
    }
}

/** Old Rivals: the 25th played-out game between the same two players, for both. */
class Rivals(
    private val ledger: BadgeLedger,
) {
    private val pairs = HashMap<Pair<UUID, UUID>, Int>()

    /** Each player's most played-out games with one opponent. */
    val most = HashMap<UUID, Int>()

    /** A played-out game. */
    fun game(game: HallGame) {
        game.playedBy
            .map { it.userId }
            .pairs()
            .forEach { (a, b) -> pair(a, b, game.endedAt) }
    }

    private fun pair(
        a: UUID,
        b: UUID,
        at: Instant,
    ) {
        val count = (pairs[a to b] ?: 0) + 1
        pairs[a to b] = count
        for (who in listOf(a, b)) if (count > (most[who] ?: 0)) most[who] = count
        if (count == PlayerCounts.OLD_RIVALS) {
            ledger.earn(a, BadgeKind.OLD_RIVALS, at)
            ledger.earn(b, BadgeKind.OLD_RIVALS, at)
        }
    }
}

/** Every 2 of these players, each pair in id order. */
internal fun List<UUID>.pairs(): List<Pair<UUID, UUID>> =
    sorted().let { all -> all.flatMapIndexed { at, a -> all.drop(at + 1).map { a to it } } }

/** Nemesis: for each pair, who is on a run against the other, and how long. */
class Nemeses(
    private val ledger: BadgeLedger,
) {
    private val pairs = HashMap<Pair<UUID, UUID>, Pair<UUID, Int>>()

    /** The best run [userId] has going against one opponent (Nemesis's progress). */
    fun best(userId: UUID): Int = pairs.values.filter { it.first == userId }.maxOfOrNull { it.second } ?: 0

    /** Nemesis: five played-out wins in a row over the same player (a draw or a loss to them ends it). */
    fun game(game: HallGame) {
        val winner = game.winner?.userId
        // In a game for 3 or 4, only the winner's own pairs: nothing was settled between 2 who both lost.
        game.seats
            .map { it.userId }
            .pairs()
            .filter { winner == null || it.first == winner || it.second == winner }
            .forEach { pair(it, winner, game) }
    }

    private fun pair(
        key: Pair<UUID, UUID>,
        winner: UUID?,
        game: HallGame,
    ) {
        val state = pairs[key]
        when {
            winner == null -> {
                pairs.remove(key)
            }

            !game.playedOut -> {
                // A conceded win is passed over; a conceded loss ends the loser's run.
                if (state != null && state.first != winner) pairs.remove(key)
            }

            else -> {
                val count = if (state?.first == winner) state.second + 1 else 1
                pairs[key] = winner to count
                if (count == PlayerCounts.NEMESIS) ledger.earn(winner, BadgeKind.NEMESIS, game.endedAt)
            }
        }
    }
}
