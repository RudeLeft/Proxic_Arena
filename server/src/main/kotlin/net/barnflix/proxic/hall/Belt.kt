package net.barnflix.proxic.hall

import java.time.Duration
import java.time.Instant
import java.util.UUID

// The Champion's Belt — spec 0018 H4, H7.
//
// One title that changes hands in a single game, so a player who seldom
// plays can still hold something. From BELT_START it belongs to the player
// with the most wins before then. Whoever beats the holder in a finished
// game takes it; a win by the holder is a defence.
//
// The holder must finish a game every 3 days (7 days before
// THREE_DAYS_FROM). When they have not, the Belt passes to the best rated
// other player of the season who finished a game in the 3 days before. If
// nobody did, the holder keeps it, still due, until others finish a game;
// the holder's own next game counts first, as a defence or a loss. Before
// PLAYING_FROM the Belt went to the season's best rated other player,
// however long ago they had played.
//
// An administrator's reset leaves it with nobody; the next game's winner
// takes it. Every account counts here, disabled or not: disabling a player
// never changes who held the Belt.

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
    /** When an admin reset it, oldest first. */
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
            passOn { it.isBefore(game.endedAt) }
            play(game)
            // Overdue with nobody to pass it to: this game's players are there now.
            if (defendBy()?.isAfter(game.endedAt) == false) passOnAt(game.endedAt)
        }
        resetUpTo(now, pending)
        passOn { !it.isAfter(now) }
        val current = holder
        val defendBy = defendBy()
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
            passOn { !it.isAfter(reset) }
            events += BeltEvent(reset, BeltChange.RESET, holder, null)
            closeReign(reset)
            holder = null
            since = reset
            defences = 0
        }
    }

    /** The champion before the Belt began: most wins, then fewer games, then first there. */
    private fun firstHolder(): UUID? {
        val before = games.filter { it.endedAt.isBefore(START) }
        val wins = before.mapNotNull { it.winner?.userId }.groupingBy { it }.eachCount()
        val played = before.flatMap { game -> game.seats.map { it.userId } }.groupingBy { it }.eachCount()
        val lastWin = before.mapNotNull { game -> game.winner?.let { it.userId to game.endedAt } }.toMap()
        return wins.keys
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

    /** When the holder must have finished a game by; null with no holder. */
    private fun defendBy(): Instant? = holder?.let { listOfNotNull(since, lastPlayed[it]).maxOrNull() }?.let(due)

    /** While the Belt [fell] due, passes it on at the moment it did, as often as that says. */
    private fun passOn(fell: (Instant) -> Boolean) {
        do {
            val at = defendBy()?.takeIf(fell) ?: return
        } while (passOnAt(at))
    }

    /** Passes the Belt on at [at] to the best rated other player it may go to; false when there is nobody. */
    private fun passOnAt(at: Instant): Boolean {
        val to =
            seasons.table(seasons.seasonOf(at), at).best { it.userId != holder && mayReceive(it.userId, at) }
                ?: return false
        take(to.userId, at, BeltChange.VACATED)
        return true
    }

    /**
     * Whether [userId] played recently enough to be passed the Belt at [at].
     * A game exactly three days before is too long ago: the holder's last
     * opponent played then, and need not have played since.
     */
    private fun mayReceive(
        userId: UUID,
        at: Instant,
    ): Boolean = at.isBefore(PLAYING_FROM) || lastPlayed[userId]?.isAfter(at.minus(IDLE)) == true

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
         * From this moment the Belt passes on only to somebody who is playing;
         * hand-overs before it stay as they were made. Set at release: never
         * earlier than the release itself.
         */
        val PLAYING_FROM: Instant = Instant.parse("2026-12-28T07:00:00Z")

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
