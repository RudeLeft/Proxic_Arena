package net.barnflix.proxic.hall

import java.time.Duration
import java.time.Instant
import java.util.UUID

// The Champion's Belt — spec 0018 H4, H7.
//
// One title that changes hands in a single game, so a player who seldom
// plays can still hold something. From BELT_START it belongs to spec
// 0011's champion (the most wins before then). Whoever beats the holder
// in a finished game takes it; a win by the holder is a defence. A
// holder who plays no finished game for 3 days (spec 0142, owner
// 2026-12-03; spec 0048 made it 7, and it was 14) hands it to the season
// leader at that moment, so it never sits with somebody who has gone. The
// three days count from THREE_DAYS_FROM (spec 0142 Amendment 1): what fell
// due before then fell due after seven days, as it did. An
// admin reset (spec 0048) leaves it with nobody; the next game's winner
// takes it.

enum class BeltChange { TAKEN, VACATED, RESET }

data class BeltEvent(
    val at: Instant,
    val change: BeltChange,
    val from: UUID?,
    val to: UUID?,
)

/**
 * Spec 0135 -- one holder's time with the Belt: from [from] until [to] (null:
 * still holding it), the played-out defences' dates, and whether it was
 * taken by beating the holder in a played-out game (Usurper). Defences and
 * takings in a game ended by a concession still count for the Belt itself,
 * but for no badge or record (spec 0134), so they are not listed here.
 */
data class Reign(
    val holder: UUID,
    val from: Instant,
    val to: Instant?,
    val defences: List<Instant>,
    val usurped: Boolean,
)

data class BeltState(
    val holder: UUID?,
    val since: Instant?,
    val defences: Int,
    val events: List<BeltEvent>,
    /** Spec 0048 -- when the holder must have finished a game by; null with no holder. */
    val defendBy: Instant? = null,
    /** Spec 0135 -- every reign, oldest first, the last one open while somebody holds it. */
    val reigns: List<Reign> = emptyList(),
)

class Belt(
    private val games: List<HallGame>,
    private val seasons: Seasons,
    private val counted: (UUID) -> Boolean,
    /** Spec 0048 -- when an admin reset it, oldest first. */
    private val resets: List<Instant> = emptyList(),
    /** When a holder last active then must play by ([dueAt]; a test may give another rule). */
    private val due: (Instant) -> Instant = ::dueAt,
) {
    private var holder: UUID? = null
    private var since: Instant? = null
    private var defences = 0
    private val events = mutableListOf<BeltEvent>()
    private val lastPlayed = HashMap<UUID, Instant>()

    // Spec 0135 -- the reign being walked: its played-out defences, and how it began.
    private val reigns = mutableListOf<Reign>()
    private var reignDefences = mutableListOf<Instant>()
    private var usurped = false

    fun at(now: Instant): BeltState {
        holder = firstHolder()
        since = holder?.let { START }
        val pending = ArrayDeque(resets.filter { !it.isAfter(now) }.sorted())
        for (game in games.filter { !it.endedAt.isBefore(START) && !it.endedAt.isAfter(now) }) {
            resetUpTo(game.endedAt, pending)
            vacateIfIdle(game.endedAt)
            play(game)
        }
        resetUpTo(now, pending)
        vacateIfIdle(now)
        val current = holder
        val defendBy = current?.let { listOfNotNull(since, lastPlayed[it]).maxOrNull()?.let(due) }
        val open = current?.let { listOf(Reign(it, since ?: START, null, reignDefences.toList(), usurped)) }.orEmpty()
        return BeltState(current, since, defences, events.toList(), defendBy, reigns.toList() + open)
    }

    /** Every reset before [at]: the Belt goes to nobody (the idle rule first, as it fell due). */
    private fun resetUpTo(
        at: Instant,
        pending: ArrayDeque<Instant>,
    ) {
        while (pending.isNotEmpty() && pending.first().isBefore(at)) {
            val reset = pending.removeFirst()
            vacateIfIdle(reset)
            events += BeltEvent(reset, BeltChange.RESET, holder, null)
            closeReign(reset)
            holder = null
            since = reset
            defences = 0
        }
    }

    /** Spec 0011's champion before the Belt began: most wins, then fewer games, then first there. */
    private fun firstHolder(): UUID? {
        val before = games.filter { it.endedAt.isBefore(START) }
        val wins = before.mapNotNull { it.winner?.userId }.groupingBy { it }.eachCount()
        val played = before.flatMap { game -> game.seats.map { it.userId } }.groupingBy { it }.eachCount()
        val lastWin = before.mapNotNull { game -> game.winner?.let { it.userId to game.endedAt } }.toMap()
        return wins.keys
            .filter(counted)
            .sortedWith(
                compareByDescending<UUID> { wins.getValue(it) }
                    .thenBy { played.getValue(it) }
                    .thenBy { lastWin.getValue(it) }
                    .thenBy { it },
            ).firstOrNull()
    }

    private fun play(game: HallGame) {
        for (seat in game.seats) lastPlayed[seat.userId] = game.endedAt
        val winner = game.winner?.userId ?: return
        val current = holder
        when {
            current == null -> {
                take(winner, game.endedAt, BeltChange.TAKEN)
            }

            current == winner -> {
                defences++
                if (game.playedOut) reignDefences += game.endedAt
            }

            game.seatOf(current) != null -> {
                take(winner, game.endedAt, BeltChange.TAKEN)
                usurped = game.playedOut
            }
        }
    }

    /** Hands an idle holder's Belt to the season leader, as often as idleness says (nobody may be ranked). */
    private fun vacateIfIdle(now: Instant) {
        while (true) {
            val current = holder ?: return
            val active = listOfNotNull(since, lastPlayed[current]).maxOrNull() ?: return
            val fell = due(active)
            if (fell.isAfter(now)) return
            // The leader when it fell due; if nobody had played that season
            // yet, the leader now. With nobody at all, it stays for now.
            val (leader, at) =
                leaderAt(fell, current)?.let { it to fell }
                    ?: leaderAt(now, current)?.let { it to now }
                    ?: return
            take(leader, at, BeltChange.VACATED)
        }
    }

    /** The season's leader at [at], other than [holder]: the best rating among those who have played. */
    private fun leaderAt(
        at: Instant,
        holder: UUID,
    ): UUID? =
        seasons
            .table(seasons.seasonOf(at), at)
            .ranked(1, counted)
            .firstOrNull { it.userId != holder }
            ?.userId

    private fun take(
        to: UUID,
        at: Instant,
        change: BeltChange,
    ) {
        events += BeltEvent(at, change, holder, to)
        closeReign(at)
        holder = to
        since = at
        defences = 0
    }

    /** Spec 0135 -- the holder's reign ends at [at] (the next starts with no defences, not usurped). */
    private fun closeReign(at: Instant) {
        holder?.let { reigns += Reign(it, since ?: START, at, reignDefences.toList(), usurped) }
        reignDefences = mutableListOf()
        usurped = false
    }

    companion object {
        /** When the Belt began (spec 0018's release). */
        val START: Instant = Instant.parse("2026-10-27T00:00:00Z")

        /** A holder who plays nothing for this long hands it on (owner H7; 3 days, spec 0142). */
        val IDLE: Duration = Duration.ofDays(3)

        /** The rule before [THREE_DAYS_FROM]: seven days (spec 0048; it was 14). */
        val IDLE_BEFORE: Duration = Duration.ofDays(7)

        /**
         * Spec 0142 Amendment 1 (owner 2026-12-03, "Keep history, 3 days from
         * now on"): the three days apply from this moment. The Belt's history
         * before it stays as the seven-day rule made it.
         */
        val THREE_DAYS_FROM: Instant = Instant.parse("2026-12-04T00:00:00Z")

        /**
         * When a holder last active at [active] (taking it, or their last
         * finished game) must have finished another game by: three days on,
         * from [THREE_DAYS_FROM]; before it seven days, but never later than
         * three days after the switch.
         */
        fun dueAt(active: Instant): Instant =
            if (!active.isBefore(THREE_DAYS_FROM)) {
                active.plus(IDLE)
            } else {
                minOf(active.plus(IDLE_BEFORE), THREE_DAYS_FROM.plus(IDLE))
            }
    }
}
