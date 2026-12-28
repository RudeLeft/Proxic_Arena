package net.barnflix.proxic.room

import kotlinx.serialization.Serializable
import java.util.UUID

// The match-setup snapshot.
//
// A frozen copy of the room at the moment every player was ready, and what
// a match is launched from. It is separate from the room because the room
// keeps changing and a match must not start from a moving target.
//
// One rule shapes every field: assembled entirely from server-authoritative
// records. Nothing here is copied from a request. And there are no hands
// here, no battlefield, no life totals, no priority. This says WHO is
// playing WHAT in WHICH seat, and stops.

/** A seat, as it stood at preparation. */
@Serializable
data class MatchSetupPlayer(
    val userId: String,
    /**
     * Captured, not joined.
     *
     * A player who renames their account after preparation keeps the name
     * the match was prepared with. A join to the account table would
     * silently give the new one, which is a different promise.
     */
    val displayName: String,
    val seatNumber: Int,
    val deckId: String,
)

@Serializable
data class MatchSetupView(
    val setupId: String,
    val roomId: String,
    /**
     * Which revision this was taken from.
     *
     * The guard against launching a snapshot of a room that has since moved
     * on, and what makes preparing safe to repeat: preparing twice at the
     * same revision is the same preparation.
     */
    val sourceRoomRevision: Long,
    val presetId: String,
    val playerCount: Int,
    val status: String,
    val createdAt: String,
    val players: List<MatchSetupPlayer>,
)

/** One seat's answer, for that seat's owner. */
data class SeatProblem(
    val userId: UUID,
    val code: String,
    /** Written for the owning player. Never shown to the table. */
    val detail: String,
)

/**
 * What a preparation attempt produced.
 *
 * Three outcomes rather than two, because "the host may not do
 * this" and "the table is not ready yet" are different answers that
 * a UI renders differently: one is an error, the other is a
 * checklist.
 */
sealed interface PrepareResult {
    data class Prepared(
        val setup: MatchSetupView,
        val room: Room,
    ) : PrepareResult

    /** A room- or host-level refusal. */
    data class Refused(
        val error: RoomError,
    ) : PrepareResult

    /**
     * The table is not ready. Who sees what: the host learns WHICH seats
     * need attention, and each problem's detail goes only to the player it
     * is about.
     */
    data class NotReady(
        val problems: List<SeatProblem>,
    ) : PrepareResult
}

/**
 * Who is connected right now: a match needs all its members connected.
 *
 * Declared here and implemented by the lobby, the same direction as
 * [RoomAnnouncer]: presence is connection state living in memory, and the
 * room rules must not learn what a socket is to ask about it.
 */
fun interface Presence {
    fun isOnline(userId: UUID): Boolean

    /**
     * Since when this player has had no connection at all;
     * null while they have one. "Away" (an idle tab) is not
     * offline. Null by default: wiring with no lobby never goes offline.
     */
    fun offlineSince(userId: UUID): java.time.Instant? = null
}

/** For wiring with no lobby: tests, and a server with no socket. */
object EveryoneOnline : Presence {
    override fun isOnline(userId: UUID): Boolean = true
}
