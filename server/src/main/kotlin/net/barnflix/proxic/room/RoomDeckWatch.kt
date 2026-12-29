package net.barnflix.proxic.room

import net.barnflix.proxic.deck.DeckAccessListener
import net.barnflix.proxic.deck.DeckAuthorization
import java.sql.Connection
import java.util.UUID
import javax.sql.DataSource

// Reacting to deck access changing underneath a room.
//
// Its own class rather than another method on RoomService. Everything in
// RoomService is something a PERSON did in a room: joining, choosing,
// readying. This is the room reacting to something that happened elsewhere
// -- a share revoked in the Deck Depot, a deck deleted, an account
// disabled. Different trigger, different caller, different test.
//
// It must be CALLED, not only tested: a rule that only a unit test
// exercises is not a rule the server enforces, and a revoked share must
// invalidate the selection it was holding up.

class RoomDeckWatch(
    dataSource: DataSource,
    private val deckAuthorization: DeckAuthorization,
) {
    private val store = RoomStore(dataSource)

    /**
     * Re-check one USER's room after their access changed.
     *
     * The shape a share revocation has: the Deck Depot knows whose
     * access just went away, not which room they are sitting in.
     */
    fun revalidateUser(userId: UUID): Room? {
        val roomId =
            store.withConnection { connection -> store.activeRoomOf(connection, userId) }
                ?: return null
        return revalidate(roomId)
    }

    /**
     * A deck is about to be deleted.
     *
     * Called BEFORE the delete, and clears by DECK ID rather than by
     * asking `canUseDeck`. That distinction is the whole method:
     * until the row is gone the deck is still perfectly usable, so a
     * revalidation run beforehand would find nothing wrong, and one
     * run afterwards would find the selection already nulled by the
     * foreign key — with nobody told.
     *
     * Returns the rooms that changed, so the caller can tell them.
     */
    fun releaseDeck(deckId: UUID): List<Room> =
        store.inTransaction { connection ->
            seatsHolding(connection, deckId).keys.mapNotNull { roomId ->
                val room = store.lockedRoom(connection, roomId)
                connection
                    .prepareStatement(
                        "UPDATE room_member SET ready = FALSE, selected_deck_id = NULL " +
                            "WHERE room_id = ? AND selected_deck_id = ?",
                    ).use {
                        it.setObject(1, roomId)
                        it.setObject(2, deckId)
                        it.executeUpdate()
                    }
                changed(connection, roomId, room?.status)
            }
        }

    /**
     * A selection went, so a game prepared with it can't start: the room is
     * OPEN again, as when a player leaves one. It stayed
     * READY_FOR_MATCH with a setup holding the deck: Start match was offered
     * and refused, and the prepared seat's hold on the deck (ON DELETE
     * RESTRICT) made deleting it fail.
     */
    private fun changed(
        connection: Connection,
        roomId: UUID,
        status: RoomStatus?,
    ): Room? {
        if (status == RoomStatus.READY_FOR_MATCH) {
            reopenAfterLeaving(connection, roomId)
        } else {
            store.touch(connection, roomId)
        }
        return store.load(connection, roomId)
    }

    /**
     * A deck's cards were changed in place: whoever chose it is no longer
     * ready, and a game prepared with it is prepared again. They keep the choice.
     */
    fun unreadyDeck(deckId: UUID): List<Room> =
        store.inTransaction { connection ->
            seatsHolding(connection, deckId).keys.mapNotNull { roomId ->
                val room = store.lockedRoom(connection, roomId)
                if (room == null || room.status == RoomStatus.IN_MATCH) return@mapNotNull null
                connection
                    .prepareStatement(
                        "UPDATE room_member SET ready = FALSE WHERE room_id = ? AND selected_deck_id = ?",
                    ).use {
                        it.setObject(1, roomId)
                        it.setObject(2, deckId)
                        it.executeUpdate()
                    }
                changed(connection, roomId, room.status)
            }
        }

    /** The active rooms where somebody has this deck selected, unchanged. */
    fun roomsHolding(deckId: UUID): List<Room> =
        store.withConnection { connection ->
            seatsHolding(connection, deckId).keys.mapNotNull { store.load(connection, it) }
        }

    /**
     * Re-check every selection in a room.
     *
     * Called when something outside the room changes deck access: a
     * share revoked, a deck deleted, an account disabled. A member
     * whose deck is no longer usable loses the selection and the
     * readiness, which is the rule stated rather than hoped for.
     *
     * Returns the room if anything changed, so a caller knows
     * whether to tell the room about it.
     */
    fun revalidate(roomId: UUID): Room? =
        store.inTransaction { connection ->
            val room = store.lockedRoom(connection, roomId) ?: return@inTransaction null
            var changed = false

            for (member in room.members) {
                val deckId = member.selectedDeckId ?: continue
                if (deckAuthorization.canUseDeck(connection, member.userId, deckId)) continue

                connection
                    .prepareStatement(
                        "UPDATE room_member SET selected_deck_id = NULL, ready = FALSE " +
                            "WHERE room_id = ? AND user_id = ?",
                    ).use {
                        it.setObject(1, roomId)
                        it.setObject(2, member.userId)
                        it.executeUpdate()
                    }
                changed = true
            }

            if (changed) changed(connection, roomId, room.status) else null
        }
}

/**
 * The Deck Depot telling rooms that access changed
 *
 * Implements the `deck` package's listener, so the Deck Depot never
 * learns what a room is. The two cases are opposite in time and the
 * interface says why; this is where that difference turns into two
 * different calls.
 */
class RoomDeckAccess(
    private val watch: RoomDeckWatch,
    private val announcer: RoomAnnouncer,
    private val sharing: DeckRecipients,
    /** The Hall shows a deck's icon and keeps its games: told when either changes. */
    private val hallChanged: () -> Unit = {},
) : DeckAccessListener {
    override suspend fun deckAccessChanged(
        deckId: UUID,
        beingDeleted: Boolean,
    ) {
        val changed =
            if (beingDeleted) {
                // By deck id, before the row goes.
                watch.releaseDeck(deckId)
            } else {
                // By user, after the revocation: `canUseDeck` now
                // answers no for exactly the people who lost it.
                sharing.possibleHolders(deckId).mapNotNull { watch.revalidateUser(it) }
            }

        // And they find out, rather than discovering it when
        // the host cannot start the match.
        for (room in changed) announcer.roomChanged(room)
    }

    override suspend fun deckChanged(deckId: UUID) {
        for (room in watch.unreadyDeck(deckId)) announcer.roomChanged(room)
    }

    override suspend fun deckShown(deckId: UUID) = hallChanged()

    // Re-sent at the same revision: a rename is not
    // a change to the room, and bumping the revision would turn away
    // a host's Start match that was already on its way.
    override suspend fun deckRenamed(deckId: UUID) {
        for (room in watch.roomsHolding(deckId)) announcer.roomChanged(room)
    }
}

/**
 * Who might have been using a deck.
 *
 * Narrow on purpose: after a revocation the share row is already
 * gone, so "who lost access" cannot be read from the shares. Every
 * member of an active room with this deck selected is the set that
 * matters, and re-checking each of them against `canUseDeck` sorts
 * the ones who still may from the ones who no longer do.
 */
class DeckRecipients(
    private val dataSource: DataSource,
) {
    fun possibleHolders(deckId: UUID): List<UUID> =
        dataSource.connection.use { connection ->
            seatsHolding(connection, deckId)
                .values
                .flatten()
                .distinct()
        }
}
