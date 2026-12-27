package net.barnflix.proxic.room

import net.barnflix.proxic.web.ErrorWords
import java.util.UUID

// Room vocabulary — PHASE_05 §5.7, §5.24–§5.27, §5.86.
//
// Types first, so the service below reads as rules rather than as
// column juggling.

/** The one game type offered (docs/architecture/OPEN_FORMAT.md), as rooms, setups and matches store it. */
const val OPEN_FORMAT_PRESET = "OPEN_FORMAT_1V1"

/** §5.86 — the room lifecycle, as the database CHECK enforces it. */
enum class RoomStatus {
    OPEN,
    READY_FOR_MATCH,

    /**
     * PHASE_06 §6.16 — a match is running from this room.
     *
     * Added in V010. Phase 5's CHECK allowed four values and this
     * was not one, which the Phase 6 lock review caught: the §6.185
     * exit gate requires the transition and the schema forbade it.
     *
     * The idle-room sweep (RoomIdle.lobbyRooms) filters on OPEN and READY_FOR_MATCH, so a
     * room in a match is safe from it without anything being added.
     */
    IN_MATCH,
    CLOSED,

    /**
     * Written by nothing since spec 0054 (2026-11-03: idle rooms close
     * instead of expiring after 24 hours). Kept because rooms expired
     * before then may still be stored with it (the CHECK allows it, and
     * RoomStore reads a status by name); RoomExpiry.purgeFinished and
     * AdminRooms treat it as CLOSED. (Checked and kept 2026-12-06.)
     */
    EXPIRED,
}

/**
 * A seat in a room (§5.24–§5.26).
 *
 * `seatNumber` is a position, not an identity: seat 1 today and seat
 * 2 tomorrow is the same person (§5.26). The identity is `userId`.
 */
data class RoomMember(
    val userId: UUID,
    val displayName: String,
    val seatNumber: Int,
    val selectedDeckId: UUID?,
    val selectedDeckName: String?,
    val ready: Boolean,
    val isHost: Boolean,
)

/**
 * A room as the server sees it.
 *
 * `revision` is the optimistic-concurrency token (§5.x). Every
 * mutation bumps it, and a client acting on revision 17 cannot apply
 * its change to revision 18. Two people clicking at the same moment
 * is the ordinary case in a lobby, not the exotic one.
 */
data class Room(
    val roomId: UUID,
    val hostUserId: UUID,
    val presetId: String,
    val desiredPlayerCount: Int,
    val status: RoomStatus,
    val revision: Long,
    val members: List<RoomMember>,
    /** PHASE_07 Amendment 9 — what the host called it, or null. */
    val name: String? = null,
    /** When somebody last did something here; spec 0054's idle limits count from it. */
    val lastActivityAt: java.time.Instant = java.time.Instant.EPOCH,
) {
    /**
     * The name everybody sees: the host's choice, or "<host>'s room" ("A room" with no host, spec 0114).
     * Worked out here rather than stored, so a host who changes their
     * display name does not leave a stale label behind.
     */
    fun displayName(): String {
        val host = members.firstOrNull { it.isHost } ?: return name ?: "A room"
        return name ?: "${host.displayName}'s room"
    }

    fun isHost(userId: UUID): Boolean = hostUserId == userId

    fun member(userId: UUID): RoomMember? = members.firstOrNull { it.userId == userId }

    fun isMember(userId: UUID): Boolean = member(userId) != null

    /** §5.22 — every configured seat is taken. */
    fun isFull(): Boolean = members.size >= desiredPlayerCount

    /**
     * §5.x — everyone seated, everyone ready, every seat filled.
     *
     * Deliberately requires a FULL room: a one-player Open Format
     * match is not a match, and "ready" with an empty seat opposite
     * is a lobby waiting, not a lobby finished.
     */
    fun everyoneReady(): Boolean = members.size == desiredPlayerCount && members.all { it.ready }
}

/**
 * Why an operation was refused.
 *
 * One type rather than exceptions, because every one of these is an
 * expected answer the UI must render, not a fault. The codes follow
 * the §4.101 convention.
 */
sealed interface RoomError {
    val code: String
    val detail: String

    /**
     * §5.21 — and §4.65's lesson, carried forward: a room you may
     * not see and a room that does not exist are the same answer.
     * The route turns this into 404.
     */
    data object NotFound : RoomError {
        override val code = "ROOM_NOT_FOUND"
        override val detail = ErrorWords.NO_ROOM
    }

    data object NotOpen : RoomError {
        override val code = "ROOM_NOT_OPEN"
        override val detail = "That room is no longer open."
    }

    /**
     * A match is being played in this room — PHASE_06 §6.152.
     *
     * Separate from [NotOpen] because it means something different
     * and is temporary: the room comes back when the match ends.
     * §6.152 settles why every lobby mutation has to be refused
     * rather than just hidden — a browser action does not end a
     * game. Closing the room while Forge is mid-match would orphan
     * a 611 MB process and take the game away from the other
     * player, which is a concession nobody made.
     */
    data object MatchInProgress : RoomError {
        override val code = "MATCH_IN_PROGRESS"
        override val detail = "A game is being played in that room."
    }

    data object Full : RoomError {
        override val code = "ROOM_FULL"
        override val detail = "That room is full."
    }

    /** §5.5 — one room at a time, so leaving is an explicit act. */
    data object AlreadyInARoom : RoomError {
        override val code = "ALREADY_IN_A_ROOM"
        override val detail = "Leave your current room first."
    }

    data object AlreadyMember : RoomError {
        override val code = "ALREADY_MEMBER"
        override val detail = "You are already in that room."
    }

    /** §5.17 — the host may configure; a member may not. */
    data object HostRequired : RoomError {
        override val code = "ROOM_HOST_REQUIRED"
        override val detail = "Only the host can do that."
    }

    /** §5.42, §5.43 — the deck is not yours to use. */
    data object DeckNotUsable : RoomError {
        override val code = "DECK_NOT_USABLE"
        override val detail = "You can't use that deck."
    }

    /** §5.56 — ready needs a deck, and the database agrees. */
    data object DeckRequired : RoomError {
        override val code = "DECK_REQUIRED"
        override val detail = "Choose a deck before readying up."
    }

    /**
     * Spec 0146 — an update is coming: no new room until it is done. The
     * lobby's own words (the owner's, with the dash made a full stop as
     * docs/architecture/PLAYER_WORDS.md asks).
     */
    data object UpdateComing : RoomError {
        override val code = "UPDATE_WAITING"
        override val detail = UPDATE_COMING_WORDS
    }

    /** §5.35 — cannot shrink below the seats already occupied. */
    data class InvalidConfiguration(
        override val detail: String,
    ) : RoomError {
        override val code = "INVALID_ROOM_CONFIGURATION"
    }

    /**
     * §5.x — the room moved while the client was deciding.
     *
     * Not a failure of the user: the answer is to show them the room
     * as it is now and let them choose again.
     */
    data class StaleRevision(
        val current: Long,
    ) : RoomError {
        override val code = "ROOM_REVISION_STALE"
        override val detail = "The room changed while you were deciding."
    }
}

/** The result of any room operation: the new state, or why not. */
sealed interface RoomResult {
    data class Ok(
        val room: Room,
    ) : RoomResult

    data class Refused(
        val error: RoomError,
    ) : RoomResult
}
