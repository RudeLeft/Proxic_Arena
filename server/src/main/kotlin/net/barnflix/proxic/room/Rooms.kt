package net.barnflix.proxic.room

import net.barnflix.proxic.web.ErrorWords
import java.sql.Connection
import java.util.UUID

// Room vocabulary.
//
// Types first, so the service below reads as rules rather than as
// column juggling.

/** The room lifecycle, as the database CHECK enforces it. */
enum class RoomStatus {
    OPEN,
    READY_FOR_MATCH,

    /**
     * A match is running from this room.
     *
     * Nobody can join, leave or change the room in this state
     * (MatchInProgress).
     *
     * The idle-room sweep (RoomIdle.lobbyRooms) filters on OPEN and READY_FOR_MATCH, so a
     * room in a match is safe from it without anything being added.
     */
    IN_MATCH,
    CLOSED,

    /**
     * Written by nothing: idle rooms close instead of expiring. Kept
     * because rooms expired by an older version may still be stored with it
     * (the CHECK allows it, and RoomStore reads a status by name);
     * RoomExpiry.purgeFinished and AdminRooms treat it as CLOSED.
     */
    EXPIRED,
}

/**
 * A seat in a room.
 *
 * `seatNumber` is a position, not an identity: seat 1 today and seat
 * 2 tomorrow is the same person. The identity is `userId`.
 */
data class RoomMember(
    val userId: UUID,
    val displayName: String,
    val seatNumber: Int,
    val selectedDeckId: UUID?,
    val selectedDeckName: String?,
    val ready: Boolean,
    val isHost: Boolean,
    /** The computer plays this seat, this well; null for a player. */
    val computer: ComputerLevel? = null,
)

/**
 * A room as the server sees it.
 *
 * `revision` is the optimistic-concurrency token. Every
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
    /** What the host called it, or null. */
    val name: String? = null,
    /** When somebody last did something here; the idle limits count from it. */
    val lastActivityAt: java.time.Instant = java.time.Instant.EPOCH,
) {
    /**
     * The name everybody sees: the host's choice, or "<host>'s room" ("A room" with no host).
     * Worked out here rather than stored, so a host who changes their
     * display name does not leave a stale label behind.
     */
    fun displayName(): String {
        val host = members.firstOrNull { it.isHost } ?: return name ?: "A room"
        return name ?: "${host.displayName}'s room"
    }

    val format: RoomFormat? get() = RoomFormat.of(presetId)

    /** Whether a deck may be played here; never, in a game type this server no longer offers. */
    fun takes(
        connection: Connection,
        deckId: UUID,
    ): Boolean = format?.takes(connection, deckId) == true

    val wrongDeck: String get() = format?.wrongDeck ?: "That game type is no longer offered."

    fun isHost(userId: UUID): Boolean = hostUserId == userId

    fun member(userId: UUID): RoomMember? = members.firstOrNull { it.userId == userId }

    fun isMember(userId: UUID): Boolean = member(userId) != null

    /** The next free seat, not a chosen one. */
    fun freeSeat(): Int = (1..desiredPlayerCount).first { seat -> members.none { it.seatNumber == seat } }

    /** The people in it: the computer is no company. */
    val people: Int get() = members.count { it.computer == null }

    val openSeats: Int get() = maxOf(0, desiredPlayerCount - members.size)

    /** Every configured seat is taken. */
    fun isFull(): Boolean = openSeats == 0

    /**
     * Everyone seated, everyone ready, every seat filled.
     *
     * Deliberately requires a FULL room: a one-player Open Format
     * match is not a match, and "ready" with an empty seat opposite
     * is a lobby waiting, not a lobby finished.
     */
    fun everyoneReady(): Boolean = members.size == desiredPlayerCount && members.all(::isReady)

    /** Said so, or has a deck and nobody else to tell: against the computer Start Game is enough. */
    fun isReady(member: RoomMember): Boolean =
        member.ready || (people == 1 && members.size > 1 && member.selectedDeckId != null)
}

/**
 * Why an operation was refused.
 *
 * One type rather than exceptions, because every one of these is an
 * expected answer the UI must render, not a fault. The codes are upper-case
 * words, as everywhere else.
 */
sealed interface RoomError {
    val code: String
    val detail: String

    /**
     * A room you may not see and a room that does not exist are the same
     * answer. The route turns this into 404.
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
     * A match is being played in this room
     *
     * Separate from [NotOpen] because it means something different and is
     * temporary: the room comes back when the match ends. Every lobby
     * mutation has to be refused rather than just hidden: a browser action
     * does not end a game. Closing the room while Forge is mid-match would
     * orphan a 611 MB process and take the game away from the other player,
     * which is a concession nobody made.
     */
    data object MatchInProgress : RoomError {
        override val code = "MATCH_IN_PROGRESS"
        override val detail = "A game is being played in that room."
    }

    data object Full : RoomError {
        override val code = "ROOM_FULL"
        override val detail = "That room is full."
    }

    /** One room at a time, so leaving is an explicit act. */
    data object AlreadyInARoom : RoomError {
        override val code = "ALREADY_IN_A_ROOM"
        override val detail = "Leave your current room first."
    }

    data object AlreadyMember : RoomError {
        override val code = "ALREADY_MEMBER"
        override val detail = "You are already in that room."
    }

    /** The host may configure; a member may not. */
    data object HostRequired : RoomError {
        override val code = "ROOM_HOST_REQUIRED"
        override val detail = "Only the host can do that."
    }

    /** The deck is not yours to use. */
    data object DeckNotUsable : RoomError {
        override val code = "DECK_NOT_USABLE"
        override val detail = "You can't use that deck."
    }

    /** A Commander deck in an Open Format room, or the other way round. */
    data class WrongFormat(
        override val detail: String,
    ) : RoomError {
        override val code = "DECK_WRONG_FORMAT"
    }

    /** Ready needs a deck, and the database agrees. */
    data object DeckRequired : RoomError {
        override val code = "DECK_REQUIRED"
        override val detail = "Choose a deck before readying up."
    }

    /**
     * An update is coming: no new room until it is done. The
     * lobby's own words (the owner's, with the dash made a full stop as
     * docs/game/PLAYER_WORDS.md asks).
     */
    data object UpdateComing : RoomError {
        override val code = "UPDATE_WAITING"
        override val detail = UPDATE_COMING_WORDS
    }

    /** Cannot shrink below the seats already occupied. */
    data class InvalidConfiguration(
        override val detail: String,
    ) : RoomError {
        override val code = "INVALID_ROOM_CONFIGURATION"
    }

    /**
     * The room moved while the client was deciding.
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
