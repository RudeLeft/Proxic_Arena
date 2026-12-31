package net.barnflix.proxic.match.live

/**
 * Who is out of a game the others play on, and who agreed to play on without a player whose
 * connection is gone. A yes lasts as long as that drop: it is taken back when they return.
 */
class SeatsLeaving {
    /** Watching or gone, a seat that is out is never waited for. */
    private val outSeats = HashSet<Int>()

    /** For each seat that is gone, the seats that agreed to play on without it. */
    private val agreed = HashMap<Int, Set<Int>>()

    /** What was last told of [agreed]. */
    private val told = HashMap<Int, Set<Int>>()

    /** [seat] is [out] (or its concession was refused after all). */
    @Synchronized
    fun out(
        seat: Int,
        out: Boolean = true,
    ) {
        if (out) outSeats += seat else outSeats -= seat
    }

    @Synchronized
    fun isOut(seat: Int): Boolean = seat in outSeats

    /** [by] agrees to play on without [seat]. */
    @Synchronized
    fun agree(
        seat: Int,
        by: Int,
    ) {
        agreed[seat] = agreed(seat) + by
    }

    @Synchronized
    fun agreed(seat: Int): Set<Int> = agreed[seat].orEmpty()

    /** [seat] is back, or was ended for: whoever agreed, that is done with. */
    @Synchronized
    fun forget(seat: Int) {
        agreed -= seat
        told -= seat
    }

    /** Who agreed about [seat] is news since this was last asked. */
    @Synchronized
    fun news(seat: Int): Boolean = agreed(seat) != told.put(seat, agreed(seat)).orEmpty()
}
