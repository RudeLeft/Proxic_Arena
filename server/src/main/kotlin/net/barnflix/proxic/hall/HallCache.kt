package net.barnflix.proxic.hall

import java.util.UUID
import java.util.concurrent.atomic.AtomicLong
import java.util.concurrent.atomic.AtomicReference

// The Hall's finished games, kept in memory.
//
// Reading every finished game takes longer the more there are, and they only
// change when something writes them, so they are read once and kept until one
// of those writes says otherwise:
//
//   a game's result    MatchAnnouncer.resultSaved, before anybody is told
//   an account         created, disabled or enabled ([accountsMoved]); a new
//                      name or picture is not in the Hall and drops nothing
//   the Belt reset     AdminPurgeRoutes, and the record purge there
//   a deck             DeckAccessListener.deckShown (its icon, its colours,
//                      its deletion); DeckCategoryFill (its first colours)
//   a share            DeckShareRoutes: given, or taken back (Generous)
//
// What is kept is the Hall itself; what is worked out from it is kept only
// for as long as it holds for "now" (Hall takes `now` everywhere), so a
// season ending or a Belt falling due drops nothing: StandingsSource keeps
// its places until Hall.steadyUntil, and HallKept the walk, the badges and
// the records until the season ends, the defend-by date passes or an open
// reign gains a day.

class HallCache(
    /** No keeping when false: every read goes to the database (tests that write and read straight away). */
    private val keep: Boolean = true,
    /** The active accounts, as the database holds them now. */
    private val accounts: () -> Set<UUID> = { emptySet() },
    private val load: () -> Hall,
) {
    private class Kept(
        val generation: Long,
        /** The active accounts, read just before the Hall was. */
        val accounts: Set<UUID>,
        val hall: Hall,
    )

    private val generation = AtomicLong()
    private val kept = AtomicReference<Kept?>(null)

    /** Bumped by every [invalidate]: what was worked out under an older one is old. */
    val current: Long get() = if (keep) generation.get() else generation.incrementAndGet()

    /**
     * The Hall as the database holds it now, read again only after an
     * [invalidate]. One read at a time: whoever asks meanwhile waits for it.
     */
    fun hall(): Hall {
        if (!keep) return load()
        return held()?.hall ?: synchronized(this) { held()?.hall ?: read() }
    }

    private fun held(): Kept? = kept.get()?.takeIf { it.generation == generation.get() }

    private fun read(): Hall {
        val asked = generation.get()
        val active = accounts()
        val fresh = load()
        // A change landed while this was reading: hand this reader what it
        // read, but never keep it for the next.
        if (generation.get() == asked) kept.set(Kept(asked, active, fresh))
        return fresh
    }

    /** Whether the active accounts are others than the kept Hall was read with; if so it is dropped. */
    fun accountsMoved(): Boolean {
        val moved = held()?.let { it.accounts != accounts() } == true
        if (moved) invalidate()
        return moved
    }

    /** Something the Hall is counted from changed: the next read goes to the database. */
    fun invalidate() {
        generation.incrementAndGet()
        kept.set(null)
    }

    companion object {
        /** Kept, read from [source]. */
        fun of(source: HallGameSource) = HallCache(accounts = source::activeUsers) { source.hall() }

        /** Never kept: every read goes to the database. */
        fun uncached(source: HallGameSource) = HallCache(keep = false) { source.hall() }
    }
}
