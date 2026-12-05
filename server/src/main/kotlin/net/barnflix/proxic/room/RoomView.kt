package net.barnflix.proxic.room

import kotlinx.serialization.Serializable
import net.barnflix.proxic.lobby.AccountNames
import java.util.UUID

// What a room looks like on the wire — PHASE_05 §5.138–§5.141.
//
// ONE shape, used by the HTTP routes and by the socket's ROOM
// message. A lobby learns the room two ways -- it asks after a
// refresh (§5.139) and it is told when something changes (§5.76) --
// and if those two disagreed, the disagreement would appear as a
// client bug long after the cause.
//
// §5.140, §5.46, §5.47 — THE VIEW IS PER VIEWER. This started as
// one payload sent to everybody, carrying every member's deck id
// and deck name. The §5.228 audit caught it: §5.47 says another
// participant does not need an opponent's deck display NAME, and
// §5.140 forbids exactly the shape it had -- "one overbroad
// payload to all clients when deck information differs by viewer".
//
// A deck name is not harmless. It is the title of a private object
// in somebody's Deck Depot, it may be a deck shared with them by a
// third party, and §5.46 says the snapshot should expose only what
// setup requires. What setup requires is whether a seat has chosen
// yet; the rest is the chooser's business.
//
// So: your own seat carries the deck id and name, everybody else's
// carries a boolean. §5.141's safe list is the rest of it -- who,
// where they sit, whether they are ready -- and deck contents, the
// share graph and anything about sessions never travel at all.

@Serializable
data class RoomMemberView(
    val userId: String,
    // Spec 0154 (HID-001): no username or email; other players see the display name only.
    val displayName: String,
    val seatNumber: Int,
    val ready: Boolean,
    val isHost: Boolean,
    /**
     * §5.46, §5.141 — what the TABLE may know.
     *
     * Whether this seat has chosen, and nothing about what. A lobby
     * where you cannot tell if the other player is still deciding
     * is a lobby people stare at; a lobby that names their deck is
     * one that leaked.
     */
    val deckSelected: Boolean,
    /**
     * §5.47 — present ONLY on the viewer's own seat.
     *
     * Null on everybody else's, which is the difference between a
     * personalized snapshot and a broadcast.
     */
    val selectedDeckId: String? = null,
    val selectedDeckName: String? = null,
    /**
     * P11-E5 (owner 2026-11-22) — the seat's avatar ("avatar-07"), or null
     * for the default face, so a freshly opened room draws the other seat's
     * own face before the socket's PLAYERS list lands. Only an ACTIVE
     * account's, as PLAYERS lists them (P11-E2): a disabled player shows
     * the default face. No default value, so it is always sent, null too:
     * absent means an older server, null means the default face.
     */
    val avatar: String?,
)

@Serializable
data class RoomView(
    val roomId: String,
    /** PHASE_07 Amendment 9 — the host's name for it, or "<host>'s room". */
    val name: String,
    val hostUserId: String,
    val presetId: String,
    val desiredPlayerCount: Int,
    val status: String,
    /**
     * The optimistic-concurrency token (§5.136).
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
 * from the connection's own session (§5.67).
 */
fun Room.viewFor(
    viewerId: UUID,
    /** P11-E5 — each member's avatar, active accounts only (RoomService.viewFor); absent is the default face. */
    avatars: Map<UUID, String?> = emptyMap(),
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
                RoomMemberView(
                    userId = member.userId.toString(),
                    displayName = member.displayName,
                    seatNumber = member.seatNumber,
                    ready = member.ready,
                    isHost = member.isHost,
                    deckSelected = member.selectedDeckId != null,
                    // §5.47 — your own deck, and only your own.
                    selectedDeckId =
                        member.selectedDeckId.takeIf { member.userId == viewerId }?.toString(),
                    selectedDeckName =
                        member.selectedDeckName.takeIf { member.userId == viewerId },
                    avatar = avatars[member.userId],
                )
            },
    )

/**
 * [Room.viewFor] with each seat's avatar (P11-E5, owner 2026-11-22): every
 * room answer and ROOM message goes through here (`RoomService.views`), so
 * the room data and PLAYERS name the same faces.
 */
class RoomViews(
    private val names: AccountNames,
) {
    fun of(
        room: Room,
        viewerId: UUID,
    ): RoomView = room.viewFor(viewerId, names.avatarsOf(room.members.map { it.userId }))
}

/** §5.137 — which HTTP status a refusal deserves. */
fun RoomError.httpStatus(): io.ktor.http.HttpStatusCode =
    when (this) {
        // §4.65's lesson, carried forward: a room you may not see
        // and a room that is not there are the same answer.
        RoomError.NotFound -> io.ktor.http.HttpStatusCode.NotFound

        // §5.17 — you are allowed to ask, you are not the host.
        RoomError.HostRequired -> io.ktor.http.HttpStatusCode.Forbidden

        // The request was well formed and the room disagrees: a
        // conflict with state, not a malformed ask.
        RoomError.NotOpen,
        RoomError.MatchInProgress,
        RoomError.Full,
        RoomError.AlreadyInARoom,
        RoomError.AlreadyMember,
        // Spec 0146 — not now; once the update is done.
        RoomError.UpdateComing,
        is RoomError.StaleRevision,
        -> io.ktor.http.HttpStatusCode.Conflict

        // Understood, and cannot be carried out as asked.
        RoomError.DeckNotUsable,
        RoomError.DeckRequired,
        is RoomError.InvalidConfiguration,
        -> io.ktor.http.HttpStatusCode.UnprocessableEntity
    }
