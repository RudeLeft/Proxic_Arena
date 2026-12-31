package net.barnflix.proxic.room

import kotlinx.serialization.Serializable
import net.barnflix.proxic.lobby.AccountNames
import java.util.UUID

// What a room looks like on the wire.
//
// ONE shape, used by the HTTP routes and by the socket's ROOM
// message. A lobby learns the room two ways -- it asks after a
// refresh and it is told when something changes --
// and if those two disagreed, the disagreement would appear as a
// client bug long after the cause.
//
// THE VIEW IS PER VIEWER, never one payload sent to everybody: another
// participant does not need an opponent's deck display NAME, so a payload
// carrying every member's deck id and deck name must not go to all.
//
// A deck name is not harmless. It is the title of a private object in
// somebody's Deck Depot, it may be a deck shared with them by a third
// party, and the snapshot exposes only what setup requires. What setup
// requires is whether a seat has chosen yet; the rest is the chooser's
// business.
//
// So: your own seat carries the deck id and name, everybody else's carries
// a boolean. The rest is safe for everybody -- who, where they sit, whether
// they are ready -- and deck contents, the share graph and anything about
// sessions never travel at all.

@Serializable
data class RoomMemberView(
    val userId: String,
    // (HID-001) no username or email; other players see the display name only.
    val displayName: String,
    val seatNumber: Int,
    val ready: Boolean,
    val isHost: Boolean,
    /**
     * What the TABLE may know.
     *
     * Whether this seat has chosen, and nothing about what. A lobby
     * where you cannot tell if the other player is still deciding
     * is a lobby people stare at; a lobby that names their deck is
     * one that leaked.
     */
    val deckSelected: Boolean,
    /**
     * Present ONLY on the viewer's own seat, and on the computer's for
     * the host, who chose it.
     *
     * Null on everybody else's, which is the difference between a
     * personalized snapshot and a broadcast.
     */
    val selectedDeckId: String? = null,
    val selectedDeckName: String? = null,
    /**
     * The owner's choice: the seat's avatar ("avatar-07"), or null
     * for the default face, so a freshly opened room draws the other seat's
     * own face before the socket's PLAYERS list lands. Only an ACTIVE
     * account's, as PLAYERS lists them: a disabled player shows
     * the default face. No default value, so it is always sent, null too:
     * absent means an older server, null means the default face.
     */
    val avatar: String?,
    /** EASY or HARD where the computer sits; null for a player. */
    val computer: String? = null,
    /** The cards of its deck the computer doesn't know how to use: for the host. */
    val computerAvoids: List<String> = emptyList(),
)

@Serializable
data class RoomView(
    val roomId: String,
    /** The host's name for it, or "<host>'s room". */
    val name: String,
    val hostUserId: String,
    val presetId: String,
    val desiredPlayerCount: Int,
    val status: String,
    /**
     * The optimistic-concurrency token.
     *
     * Sent so a client can hand it back on the next mutation. A
     * client that does is told 409 rather than quietly overwriting
     * a change it never saw.
     */
    val revision: Long,
    val everyoneReady: Boolean,
    val members: List<RoomMemberView>,
)

/**
 * The one place a Room becomes JSON, for ONE viewer.
 *
 * [viewerId] is who will read it, and it is never a client claim:
 * HTTP takes it from the authenticated principal and the socket
 * from the connection's own session.
 */
fun Room.viewFor(
    viewerId: UUID,
    /** Each member's avatar, active accounts only (RoomViews.of); absent is the default face. */
    avatars: Map<UUID, String?> = emptyMap(),
    /** The cards of a deck the computer doesn't know how to use. */
    computerAvoids: (UUID) -> List<String> = { emptyList() },
): RoomView =
    RoomView(
        roomId = roomId.toString(),
        name = displayName(),
        hostUserId = hostUserId.toString(),
        presetId = presetId,
        desiredPlayerCount = desiredPlayerCount,
        status = status.name,
        revision = revision,
        everyoneReady = everyoneReady(),
        members =
            members.map { member ->
                val chooser = deckUserOf(member) == viewerId
                RoomMemberView(
                    userId = member.userId.toString(),
                    displayName = member.displayName,
                    seatNumber = member.seatNumber,
                    ready = isReady(member),
                    isHost = member.isHost,
                    deckSelected = member.selectedDeckId != null,
                    // The deck you chose, and only that one.
                    selectedDeckId = member.selectedDeckId.takeIf { chooser }?.toString(),
                    selectedDeckName = member.selectedDeckName.takeIf { chooser },
                    avatar = avatars[member.userId],
                    computer = member.computer?.name,
                    computerAvoids =
                        member.selectedDeckId
                            ?.takeIf { chooser && member.computer != null }
                            ?.let(computerAvoids)
                            .orEmpty(),
                )
            },
    )

/**
 * [Room.viewFor] with each seat's avatar (the owner's choice): every
 * room answer and ROOM message goes through here (`RoomService.views`), so
 * the room data and PLAYERS name the same faces.
 */
class RoomViews(
    private val names: AccountNames,
    private val computerAvoids: (UUID) -> List<String> = { emptyList() },
) {
    fun of(
        room: Room,
        viewerId: UUID,
    ): RoomView = room.viewFor(viewerId, names.avatarsOf(room.members.map { it.userId }), computerAvoids)
}

/** Which HTTP status a refusal deserves. */
fun RoomError.httpStatus(): io.ktor.http.HttpStatusCode =
    when (this) {
        // A room you may not see and a room that is not there are the same
        // answer.
        RoomError.NotFound -> io.ktor.http.HttpStatusCode.NotFound

        // You are allowed to ask, you are not the host.
        RoomError.HostRequired -> io.ktor.http.HttpStatusCode.Forbidden

        // The request was well formed and the room disagrees: a
        // conflict with state, not a malformed ask.
        RoomError.NotOpen,
        RoomError.MatchInProgress,
        RoomError.Full,
        RoomError.AlreadyInARoom,
        RoomError.AlreadyMember,
        // Not now; once the update is done.
        RoomError.UpdateComing,
        is RoomError.StaleRevision,
        -> io.ktor.http.HttpStatusCode.Conflict

        // Understood, and cannot be carried out as asked.
        RoomError.DeckNotUsable,
        RoomError.DeckRequired,
        is RoomError.WrongFormat,
        is RoomError.InvalidConfiguration,
        -> io.ktor.http.HttpStatusCode.UnprocessableEntity
    }
