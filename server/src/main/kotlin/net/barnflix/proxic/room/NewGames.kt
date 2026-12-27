package net.barnflix.proxic.room

// Spec 0146 — "Update coming": whether a new room or a new game may begin.
//
// The hold itself is admin/update/UpdateWaiting.kt. This is the door the room and
// match code ask, so neither needs to know about updates. Race-safe the way
// the start check always was, and now for rooms too: [admitting] runs the
// whole create (or launch) while the hold cannot switch on, and [held] is
// read inside it. Once the hold's switch has returned, every room or game
// that got past the check has already been written, so the "safe to update"
// count that follows sees it; none can slip in afterwards.

/**
 * What a player is told while the hold is on (a room refused, a game
 * refused). The owner's sentence, "An update is coming — new games start
 * again in a few minutes.", with its dash made a full stop (PLAYER_WORDS).
 */
const val UPDATE_COMING_WORDS = "An update is coming. New games start again in a few minutes."

interface NewGames {
    /** True while an update is coming: no new room, no new game. */
    val held: Boolean

    /** Runs [block] while the hold cannot switch on; read [held] inside it. */
    fun <T> admitting(block: () -> T): T

    companion object {
        /** No hold at all (tests, and anything without a server). */
        val OPEN: NewGames = of { false }

        /** A hold read from [held], with no lock (tests that switch it by hand). */
        fun of(held: () -> Boolean): NewGames =
            object : NewGames {
                override val held: Boolean get() = held()

                override fun <T> admitting(block: () -> T): T = block()
            }
    }
}
