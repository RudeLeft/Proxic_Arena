package net.barnflix.proxic.lobby

import kotlinx.serialization.json.JsonObject
import net.barnflix.proxic.auth.accounts.User
import net.barnflix.proxic.room.Room
import net.barnflix.proxic.room.RoomResult
import net.barnflix.proxic.room.RoomService
import net.barnflix.proxic.room.RoomStatus
import java.util.UUID

// Asking somebody into a room.
//
// Split from LobbyService: the service announces rooms and matches, and
// this is the conversation between one host and one player.
//
// Every ending is told to BOTH sides, the one who caused it included,
// because a player with two tabs open is one player: the tab
// that did not click must stop showing the invitation too.
//
// Ask to join (the owner's choice) is the same record begun by the player,
// answered by the host. The rules are the invitation's, mirrored, and so is
// the seating step.

class InvitationDesk(
    private val hub: LobbyHub,
    private val rooms: RoomService,
    private val invitations: Invitations,
    /** A display name for anybody with an account, online or not. */
    private val nameOf: (UUID) -> String?,
    /** A held seat started or ended: the room list says so. */
    private val changed: suspend () -> Unit = {},
    /**
     * Inviting is something happening in the host's room: its
     * idle clock starts again (the chat's hook, RoomIdle.chatted).
     */
    private val activity: (UUID) -> Boolean = { false },
) {
    // An offline player keeps their display name.
    private fun entry(userId: UUID): PresenceEntry? {
        val online = hub.entryFor(userId)
        return online ?: nameOf(userId)?.let { PresenceEntry(userId, it) }
    }

    /** Tell both sides that [invitation] is over, and why. */
    suspend fun end(
        invitation: Invitation,
        reason: InvitationEnd,
    ) {
        // The side that began it: the host for an invitation, the player for a request.
        val began = if (invitation.asked) invitation.toUserId else invitation.fromUserId
        val other = if (invitation.asked) invitation.fromUserId else invitation.toUserId
        hub.sendTo(began, invitationEndedMessage(invitation, reason, "FROM_YOU", other, entry(other)))
        hub.sendTo(other, invitationEndedMessage(invitation, reason, "TO_YOU", began, entry(began)))
        changed()
    }

    /**
     * A reload must show what was already asked, both ways: the host's
     * "Invited" button and the player's Accept are state the server
     * holds, not something either page should have to remember.
     */
    suspend fun resend(userId: UUID) {
        invitations.incomingFor(userId)?.let { invitation ->
            val room = rooms.find(invitation.roomId) ?: return@let
            val host = entry(invitation.fromUserId) ?: return@let
            val message =
                if (invitation.asked) {
                    joinAskSentMessage(invitation.roomId, room.displayName(), host)
                } else {
                    inviteMessage(invitation.roomId, host, room.displayName())
                }
            hub.sendTo(userId, message)
        }
        invitations.outgoingFrom(userId).forEach { invitation ->
            val player = entry(invitation.toUserId) ?: return@forEach
            val message =
                if (invitation.asked) {
                    joinAskedMessage(invitation.roomId, player)
                } else {
                    invitationSentMessage(player, invitation.roomId)
                }
            hub.sendTo(userId, message)
        }
    }

    /**
     * Only a host invites, and only into their own room.
     *
     * The room is read from the SERVER's idea of where this user is,
     * not from the message. A client naming a room it does not host
     * would otherwise be inviting strangers into somebody else's room.
     */
    suspend fun invite(
        host: User,
        targetId: UUID,
        reply: suspend (JsonObject) -> Unit,
    ) {
        val me = host.userId
        val room = rooms.roomOf(me)
        val refusal =
            when {
                room == null || !room.isHost(me) -> "ROOM_HOST_REQUIRED" to "Open a room first."

                room.isFull() -> "ROOM_FULL" to "Your room is full."

                targetId == me -> "CANNOT_INVITE_YOURSELF" to "You can't invite yourself."

                // Online only.
                hub.entryFor(targetId) == null -> "USER_NOT_ONLINE" to "That player is not signed in."

                // One room at a time: accepting would be refused,
                // so the invitation is refused now, where it explains.
                rooms.roomOf(targetId) != null -> "PLAYER_IN_A_ROOM" to "That player is already in a room."

                else -> null
            }
        if (refusal != null) return reply(errorMessage(refusal.first, refusal.second))

        val target = hub.entryFor(targetId)!!
        when (invitations.offerIn(rooms, me, room!!, targetId)) {
            null -> {
                reply(errorMessage("ROOM_HOST_REQUIRED", "Open a room first."))
            }

            OfferResult.HostHasOne -> {
                reply(
                    errorMessage(
                        "ONE_INVITATION_AT_A_TIME",
                        when {
                            room.openSeats > 1 -> "Every open seat is already held for somebody."
                            invitations.outgoingFrom(me).any { it.asked } -> "Answer the request to join first."
                            else -> "Withdraw your invitation before sending another."
                        },
                    ),
                )
            }

            OfferResult.PlayerHasOne -> {
                reply(
                    errorMessage(
                        "PLAYER_ALREADY_INVITED",
                        "${target.displayName} already has an invitation waiting.",
                    ),
                )
            }

            is OfferResult.Sent -> {
                val from = PresenceEntry(me, host.displayName)
                hub.sendTo(targetId, inviteMessage(room.roomId, from, room.displayName()))
                // Every tab the host has, not only the one that clicked.
                hub.sendTo(me, invitationSentMessage(target, room.roomId))
                runCatching { activity(me) }
                changed()
            }
        }
    }

    /**
     * Accepting is where an invitation becomes a seat.
     *
     * The invitation is CONSUMED first: every room is listed, so a room id
     * is public, and without this check it would be a key.
     */
    suspend fun accept(
        user: User,
        roomId: UUID,
        reply: suspend (JsonObject) -> Unit,
        roomChanged: suspend (Room) -> Unit,
    ) {
        val invitation =
            invitations.answering(user.userId, roomId)
                ?: return reply(errorMessage("INVITATION_GONE", "That invitation is no longer open."))
        seat(invitation, reply, roomChanged)
    }

    /**
     * A player asks for a room's open seat. Only into an
     * open room with a seat and nobody held, only by somebody in no
     * room, and only while the host is here to answer.
     */
    suspend fun ask(
        player: User,
        roomId: UUID,
        reply: suspend (JsonObject) -> Unit,
    ) {
        val me = player.userId
        val room = rooms.find(roomId)
        val refusal =
            when {
                room == null || room.status != RoomStatus.OPEN -> "ROOM_NOT_OPEN" to "That room is not taking players."
                room.isFull() -> "ROOM_FULL" to "That room is full."
                rooms.roomOf(me) != null -> "PLAYER_IN_A_ROOM" to "Leave your room first."
                !hub.isOnline(room.hostUserId) -> "USER_NOT_ONLINE" to "The host is not signed in."
                else -> null
            }
        if (refusal != null) return reply(errorMessage(refusal.first, refusal.second))

        when (invitations.offerIn(rooms, room!!.hostUserId, room, me, asked = true)) {
            null -> {
                reply(errorMessage("ROOM_NOT_OPEN", "That room is not taking players."))
            }

            OfferResult.HostHasOne -> {
                reply(errorMessage("SEAT_HELD", "That seat is already held for somebody."))
            }

            OfferResult.PlayerHasOne -> {
                reply(errorMessage("ONE_AT_A_TIME", "You already have an invitation or a request waiting."))
            }

            is OfferResult.Sent -> {
                val host = entry(room.hostUserId) ?: return
                val asker = PresenceEntry(me, player.displayName)
                hub.sendTo(host.userId, joinAskedMessage(roomId, asker))
                // Every tab the player has, not only the one that clicked.
                hub.sendTo(me, joinAskSentMessage(roomId, room.displayName(), host))
                changed()
            }
        }
    }

    /** The host says yes to [playerId]'s request: it becomes a seat, as an accepted invitation does. */
    suspend fun admit(
        host: User,
        playerId: UUID?,
        reply: suspend (JsonObject) -> Unit,
        roomChanged: suspend (Room) -> Unit,
    ) {
        // The player the host saw, never whoever is asking by the time the answer arrives.
        val held = invitations.outgoingFrom(host.userId).firstOrNull { it.asked && it.toUserId == playerId }
        val request =
            held?.let { invitations.answering(it.toUserId, it.roomId, asked = true) }
                ?: return reply(errorMessage("INVITATION_GONE", "That request is no longer open."))
        seat(request, reply, roomChanged)
    }

    /** The host takes back [playerId]'s invitation, or says no to the request they made ([asked]). */
    suspend fun withdraw(
        host: User,
        playerId: UUID?,
        asked: Boolean = false,
    ) {
        val ended = invitations.withdraw(host.userId, playerId, asked) ?: return
        end(ended, if (asked) InvitationEnd.DECLINED else InvitationEnd.WITHDRAWN)
    }

    /** The player says no to an invitation, or takes back the request they made ([asked]). */
    suspend fun decline(
        player: User,
        asked: Boolean,
    ) {
        val ended = invitations.decline(player.userId, asked) ?: return
        end(ended, if (asked) InvitationEnd.WITHDRAWN else InvitationEnd.DECLINED)
    }

    /** An invitation or request being answered becomes the player's seat. */
    private suspend fun seat(
        held: Invitation,
        reply: suspend (JsonObject) -> Unit,
        roomChanged: suspend (Room) -> Unit,
    ) {
        val result =
            try {
                rooms.join(held.roomId, held.toUserId)
            } catch (e: Exception) {
                invitations.answered(held, seated = false)
                throw e
            }
        // Refused is not anybody's answer: it waits again, unless one of them ended it meanwhile.
        val stands = invitations.answered(held, seated = result is RoomResult.Ok)
        when (result) {
            is RoomResult.Refused -> {
                reply(errorMessage(result.error))
            }

            is RoomResult.Ok -> {
                if (stands) end(held, InvitationEnd.ACCEPTED)
                roomChanged(result.room)
            }
        }
    }
}

internal suspend fun InvitationDesk.endAll(
    ended: List<Invitation>,
    reason: InvitationEnd,
) = ended.forEach { end(it, reason) }

/**
 * Holds a seat, or null when the room closed meanwhile: what a closing
 * room ends is what it finds, so an offer kept after that would stay.
 */
private fun Invitations.offerIn(
    rooms: RoomService,
    host: UUID,
    room: Room,
    player: UUID,
    asked: Boolean = false,
): OfferResult? {
    val result = offer(host, room.roomId, player, asked, room.openSeats)
    if (result !is OfferResult.Sent || rooms.find(room.roomId)?.status?.let { it != RoomStatus.CLOSED } == true) {
        return result
    }
    forgetRoom(room.roomId)
    return null
}
