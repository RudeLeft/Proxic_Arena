package net.barnflix.proxic.lobby

import java.util.Collections
import java.util.IdentityHashMap
import java.util.UUID

// Pending invitations.
//
// Split from LobbyHub, which holds connections. The seam is real:
// presence is plumbing that answers "who is connected", and this is
// policy that answers "who may walk into that room".
//
// This class is the reason an invitation is not just a message.
// Without a server-side record, accepting would need only a room id
// — and now that every room is listed, a room id is public,
// so the record is the ONLY thing standing between a list and a seat.
//
// Its shape (the owner's choice):
//
// - ONE AT A TIME, both ways. A host has at most one invitation out,
//   and a player holds at most one: two rooms asking at once is a
//   choice nobody wanted to make, and chat sorts out the rest.
// - NO TIMER. It lasts until it is accepted, declined or withdrawn,
//   the seat fills, the room closes, or one of the two has been gone
//   long enough to count as signed out. Nothing ends behind anybody's
//   back, so every ending has a reason the other side is told.
//
// In memory, because only users who are online can be invited (the owner's
// choice): after a restart there are no connections, so there is nobody an
// invitation could still be reaching.

/** Why an invitation stopped being one; the other side is told which. */
enum class InvitationEnd {
    ACCEPTED,
    DECLINED,
    WITHDRAWN,
    ROOM_CLOSED,
    SEAT_FILLED,

    /** One of the two has been gone long enough to count as signed out. */
    OFFLINE,
}

/**
 * One held seat. [fromUserId] is always the host and [toUserId] the
 * player; [asked] says who began it. A player asking to
 * join is the same record the other way round, so "one for each open seat"
 * and every ending hold for requests exactly as for invitations.
 */
data class Invitation(
    val roomId: UUID,
    val fromUserId: UUID,
    val toUserId: UUID,
    /** The player asked (Ask to join); the host answers. */
    val asked: Boolean = false,
)

/** What [Invitations.offer] decided. */
sealed interface OfferResult {
    data class Sent(
        val invitation: Invitation,
    ) : OfferResult

    /** Every open seat is already held for somebody. */
    data object HostHasOne : OfferResult

    /** The player already holds one, from somebody else. */
    data object PlayerHasOne : OfferResult
}

class Invitations {
    // Guarded by `this`: an offer checks both directions and must not
    // interleave with another offer doing the same.
    private val byRecipient = LinkedHashMap<UUID, Invitation>()

    /** Those whose player is being seated now: the very ones, not others like them. */
    private val beingAnswered = Collections.newSetFromMap(IdentityHashMap<Invitation, Boolean>())

    /** Holds one of the room's [openSeats]. */
    @Synchronized
    fun offer(
        fromUserId: UUID,
        roomId: UUID,
        toUserId: UUID,
        asked: Boolean = false,
        openSeats: Int = 1,
    ): OfferResult {
        if (outgoingFrom(fromUserId).size >= openSeats) return OfferResult.HostHasOne
        if (byRecipient.containsKey(toUserId)) return OfferResult.PlayerHasOne
        val invitation = Invitation(roomId, fromUserId, toUserId, asked)
        byRecipient[toUserId] = invitation
        return OfferResult.Sent(invitation)
    }

    /**
     * Begin to spend an invitation, if there is one for this room.
     *
     * An invitation admits you once, so only one answer at a time has it.
     * Null is what stops a listed room id from working as a key. It stays in
     * the list meanwhile, so it can still be withdrawn; [answered] ends it.
     *
     * [asked] must match: a player cannot accept their own request
     * -- only the host answers one, and an invitation is
     * only the player's to accept.
     */
    @Synchronized
    fun answering(
        userId: UUID,
        roomId: UUID,
        asked: Boolean = false,
    ): Invitation? = byRecipient[userId]?.takeIf { it.roomId == roomId && it.asked == asked && beingAnswered.add(it) }

    /**
     * The answer is known: a [seated] player's invitation is spent, another
     * waits again. False when it was ended meanwhile, and both sides told.
     */
    @Synchronized
    fun answered(
        invitation: Invitation,
        seated: Boolean,
    ): Boolean {
        beingAnswered.remove(invitation)
        val stands = byRecipient[invitation.toUserId] === invitation
        if (stands && seated) byRecipient.remove(invitation.toUserId)
        return stands
    }

    /** The player ends theirs: declines an invitation, or takes back a request ([asked]). */
    @Synchronized
    fun decline(
        userId: UUID,
        asked: Boolean = false,
    ): Invitation? = byRecipient[userId]?.takeIf { it.asked == asked }?.also { byRecipient.remove(userId) }

    /** The host ends theirs: takes back the invitation [toUserId] has (null: the first), or declines a request. */
    @Synchronized
    fun withdraw(
        fromUserId: UUID,
        toUserId: UUID? = null,
        asked: Boolean = false,
    ): Invitation? {
        val invitation =
            outgoingFrom(fromUserId).firstOrNull { it.asked == asked && it.toUserId == (toUserId ?: it.toUserId) }
                ?: return null
        byRecipient.remove(invitation.toUserId)
        return invitation
    }

    /** A room holds no more seats than are open: those kept waiting longest stay. A closed room has none. */
    @Synchronized
    fun forgetRoom(
        roomId: UUID,
        openSeats: Int = 0,
    ): List<Invitation> {
        val over = byRecipient.values.filter { it.roomId == roomId }.drop(openSeats)
        return removeWhere { held -> over.any { it === held } }
    }

    /** Everything to or from a user who has gone. */
    @Synchronized
    fun forgetUser(userId: UUID): List<Invitation> = removeWhere { it.toUserId == userId || it.fromUserId == userId }

    /** What this player has been asked, so a reload shows it again. */
    @Synchronized
    fun incomingFor(userId: UUID): Invitation? = byRecipient[userId]

    /** What this host has out, so a reload shows it again. */
    @Synchronized
    fun outgoingFrom(userId: UUID): List<Invitation> = byRecipient.values.filter { it.fromUserId == userId }

    private fun removeWhere(predicate: (Invitation) -> Boolean): List<Invitation> {
        val gone = byRecipient.values.filter(predicate)
        gone.forEach { byRecipient.remove(it.toUserId) }
        return gone
    }
}
