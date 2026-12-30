package net.barnflix.proxic.match.live

// The owner's choice (P11, the hard pause): which seats have a game connection, which have dropped, and when the
// game may go on.
//
// A seat is DROPPED when its user has no open player connection to the match
// any more (the last tab closed, a refresh, a ping timeout: Ktor closes a
// player's connection 5 s after its last pong, PlayerOpen.kt). Two tabs: either
// one open keeps the seat. A seat that never connected never drops (the game
// waits on its questions anyway). Spectators never count: only players'
// connections come here.
//
// The game is PAUSED from the moment a seat drops (the safe side) until the
// resume rule holds for every dropped seat (owner Q3 A): it has an open
// connection again; that connection's page said its table is live
// (CAUGHT_UP) at least 2 s ago and the connection is at least 2 s
// old -- or, a cap, the connection is 8 s old; and no other seat is dropped.
//
// The away clock (D8) and the budget: "End the game · you win" is
// offered `away` after the drop, or sooner once the seat's paused time this
// game reaches `away` in all (budget); [awayAt].

/** What changed in [SeatLinks], for the hub to tell. */
sealed interface LinkEvent {
    /** [seat] dropped at [since] (ms, the server's clock); the away window opens at [awayAt]. */
    data class Dropped(
        val seat: Int,
        val since: Long,
        val awayAt: Long,
    ) : LinkEvent

    /** [seat], dropped, has a connection again (its page is catching up). */
    data class Returning(
        val seat: Int,
        val since: Long,
        val awayAt: Long,
    ) : LinkEvent

    /** [seats] are back and the game goes on. */
    data class Resumed(
        val seats: Set<Int>,
    ) : LinkEvent
}

/** One dropped seat's pause, as the pages are told it. */
data class SeatPause(
    val seat: Int,
    val since: Long,
    val awayAt: Long,
    val back: Boolean,
)

class SeatLinks(
    /** The away setting (RoomTimeouts.active.away), ms: the away clock and the budget. */
    private val awayMs: () -> Long,
    private val clock: () -> Long = System::currentTimeMillis,
) {
    private class Link(
        val openedAt: Long,
        var caughtUpAt: Long? = null,
    ) {
        fun steady(now: Long): Boolean {
            val age = now - openedAt
            if (age < STEADY_MS) return false
            val caught = caughtUpAt
            return age >= RESUME_CAP_MS || (caught != null && now - caught >= STEADY_MS)
        }
    }

    private class Seat {
        val links = LinkedHashMap<String, Link>()
        var droppedSince: Long? = null

        /** Dropped, and back for good since then, while the game waits for the other seat: not away. */
        var steadySince: Long? = null
        var usedMs = 0L

        /** The drop ended at [back]: only the seat's own time away is counted. */
        fun endDrop(back: Long) {
            usedMs += back - droppedSince!!
            droppedSince = null
            steadySince = null
        }
    }

    private val seats = HashMap<Int, Seat>()
    private val madeAt = clock()

    @Volatile
    private var pausedNow = false

    /** The game is paused: some seat is dropped. Read without the lock (G1's first check). */
    val paused: Boolean get() = pausedNow

    private fun seat(n: Int) = seats.getOrPut(n) { Seat() }

    @Synchronized
    fun opened(
        seat: Int,
        connectionId: String,
    ): List<LinkEvent> {
        val s = seat(seat)
        val first = s.links.isEmpty()
        s.links[connectionId] = Link(clock())
        val since = s.droppedSince ?: return emptyList()
        return if (first) listOf(LinkEvent.Returning(seat, since, awayAt(s, since))) else emptyList()
    }

    @Synchronized
    fun closed(
        seat: Int,
        connectionId: String,
        // The hub's other open connections for this seat. One opened before the
        // match was live here (the page connects while it launches) was never
        // counted; it still keeps the seat.
        stillOpen: Collection<String> = emptyList(),
    ): List<LinkEvent> {
        val s = seat(seat)
        stillOpen.filter { it != connectionId }.forEach { s.links.putIfAbsent(it, Link(clock() - RESUME_CAP_MS)) }
        // One never counted (its page went before it said its table was live) leaves the seat empty all the same.
        s.links.remove(connectionId)
        if (s.links.isNotEmpty()) return emptyList()
        // Back for good, and gone again while the game waited for the other seat: a new drop.
        s.steadySince?.let(s::endDrop)
        // A flap: dropped again before the game went on keeps the first drop's time.
        val since = s.droppedSince ?: clock().also { s.droppedSince = it }
        pausedNow = true
        return listOf(LinkEvent.Dropped(seat, since, awayAt(s, since)))
    }

    /**
     * The connection's page said its table is live (CAUGHT_UP). One opened
     * before the match was live here is counted from now.
     */
    @Synchronized
    fun caughtUp(
        seat: Int,
        connectionId: String,
    ) {
        val link = seat(seat).links.getOrPut(connectionId) { Link(clock()) }
        link.caughtUpAt = link.caughtUpAt ?: clock()
    }

    /** The resume rule, looked at now: Resumed when every dropped seat is back and steady. */
    @Synchronized
    fun tick(): List<LinkEvent> {
        val dropped = seats.filterValues { it.droppedSince != null }
        if (dropped.isEmpty()) return emptyList()
        val now = clock()
        dropped.values.forEach { s ->
            if (s.steadySince == null && s.links.values.any { it.steady(now) }) s.steadySince = now
        }
        if (dropped.values.any { it.steadySince == null }) return emptyList()
        dropped.values.forEach { s -> s.endDrop(s.steadySince!!) }
        pausedNow = false
        return listOf(LinkEvent.Resumed(dropped.keys.toSet()))
    }

    /** Every dropped seat's pause now, for a connection that just opened. */
    @Synchronized
    fun pauses(): List<SeatPause> =
        seats.entries.mapNotNull { (n, s) ->
            s.droppedSince?.let { SeatPause(n, it, awayAt(s, it), s.links.isNotEmpty()) }
        }

    /** When "End the game" opens against [seat] (ms), or null: not gone now (one that is back is never ended for). */
    @Synchronized
    fun awayAt(seat: Int): Long? =
        seats[seat]?.takeIf { it.links.isEmpty() }?.let { s -> s.droppedSince?.let { awayAt(s, it) } }

    /** Since when nobody has been at [seat] (ms), the game's start when nobody ever was. Null: somebody is there. */
    @Synchronized
    fun goneSince(seat: Int): Long? {
        val s = seats[seat] ?: return madeAt
        return if (s.links.isEmpty()) s.droppedSince ?: madeAt else null
    }

    /** [seat]'s paused time this game so far (ms), the pause under way included. */
    @Synchronized
    fun usedMs(seat: Int): Long =
        seats[seat]?.let { s -> s.usedMs + (s.droppedSince?.let { (s.steadySince ?: clock()) - it } ?: 0) } ?: 0

    /** The away clock from the drop (D8), or sooner when the budget runs out. */
    private fun awayAt(
        s: Seat,
        since: Long,
    ): Long {
        val away = awayMs()
        return since + minOf(away, maxOf(0L, away - s.usedMs))
    }

    companion object {
        /** Owner Q3 A -- the returning connection holds this long after its catch-up. */
        const val STEADY_MS = 2_000L

        /** Owner Q3 A -- and the game goes on this long after it opened at most. */
        const val RESUME_CAP_MS = 8_000L
    }
}
