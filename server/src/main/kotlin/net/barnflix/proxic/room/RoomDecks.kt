package net.barnflix.proxic.room

import java.util.UUID

// A member's own deck and ready tick -- PHASE_05 §5.40-§5.51, §5.56. As in
// RoomService: each is one transaction that re-reads the room first.

/**
 * §5.40–§5.44 — choose MY deck. Never anybody else's.
 *
 * The deck is checked with `canUseDeck`, which is Phase 4's
 * single answer (§4.46): computed from the database on the
 * asking, so a share revoked a second ago is already false. A
 * host cannot call this for another member — there is no
 * parameter for it (§5.44).
 */
fun RoomService.selectDeck(
    roomId: UUID,
    userId: UUID,
    deckId: UUID?,
    expectedRevision: Long? = null,
): RoomResult =
    store.inTransaction { connection ->
        val room =
            store.lockedRoomFor(connection, roomId, userId)
                ?: return@inTransaction RoomResult.Refused(RoomError.NotFound)
        stale(room, expectedRevision)?.let { return@inTransaction it }

        when {
            !room.isMember(userId) -> {
                RoomResult.Refused(RoomError.NotFound)
            }

            room.status != RoomStatus.OPEN -> {
                RoomResult.Refused(RoomError.NotOpen)
            }

            deckId != null && !deckAuthorization.canUseDeck(connection, userId, deckId) -> {
                // §4.65 again: this is also the answer for a deck
                // that does not exist, so a member cannot probe
                // which deck ids are real.
                RoomResult.Refused(RoomError.DeckNotUsable)
            }

            else -> {
                connection
                    .prepareStatement(
                        // Changing a deck drops readiness: everyone
                        // else agreed to be ready alongside the old
                        // choice.
                        "UPDATE room_member SET selected_deck_id = ?, ready = FALSE " +
                            "WHERE room_id = ? AND user_id = ?",
                    ).use {
                        it.setObject(1, deckId)
                        it.setObject(2, roomId)
                        it.setObject(3, userId)
                        it.executeUpdate()
                    }
                store.touch(connection, roomId)
                RoomResult.Ok(store.load(connection, roomId)!!)
            }
        }
    }

/**
 * §5.56 — ready up, or stand down.
 *
 * Readying re-checks deck access rather than trusting the
 * selection made a minute ago: §5.50 says access can change, and
 * the moment before a match starts is exactly when it matters.
 */
fun RoomService.setReady(
    roomId: UUID,
    userId: UUID,
    ready: Boolean,
    expectedRevision: Long? = null,
): RoomResult =
    store.inTransaction { connection ->
        val room =
            store.lockedRoomFor(connection, roomId, userId)
                ?: return@inTransaction RoomResult.Refused(RoomError.NotFound)
        stale(room, expectedRevision)?.let { return@inTransaction it }
        val member =
            room.member(userId)
                ?: return@inTransaction RoomResult.Refused(RoomError.NotFound)

        // §6.152 — nor is the ready tick of a game being played: it was
        // accepted and changed nothing (owner 2026-11-04: refuse it).
        if (room.status == RoomStatus.IN_MATCH) {
            return@inTransaction RoomResult.Refused(RoomError.MatchInProgress)
        }
        if (room.status != RoomStatus.OPEN && ready) {
            return@inTransaction RoomResult.Refused(RoomError.NotOpen)
        }
        // Un-readying after the game was prepared cancels the preparation,
        // as leaving does. Otherwise Start would play the deck they meant
        // to change.
        if (!ready && room.status == RoomStatus.READY_FOR_MATCH) {
            reopenAfterLeaving(connection, roomId)
            return@inTransaction RoomResult.Ok(store.load(connection, roomId)!!)
        }

        if (ready) {
            val deckId =
                member.selectedDeckId
                    ?: return@inTransaction RoomResult.Refused(RoomError.DeckRequired)
            if (!deckAuthorization.canUseDeck(connection, userId, deckId)) {
                // §5.51 — access went away under them. Clear the
                // selection rather than leaving a seat pointing
                // at a deck they may not use.
                connection
                    .prepareStatement(
                        "UPDATE room_member SET selected_deck_id = NULL, ready = FALSE " +
                            "WHERE room_id = ? AND user_id = ?",
                    ).use {
                        it.setObject(1, roomId)
                        it.setObject(2, userId)
                        it.executeUpdate()
                    }
                store.touch(connection, roomId)
                return@inTransaction RoomResult.Refused(RoomError.DeckNotUsable)
            }
        }

        connection
            .prepareStatement(
                "UPDATE room_member SET ready = ? WHERE room_id = ? AND user_id = ?",
            ).use {
                it.setBoolean(1, ready)
                it.setObject(2, roomId)
                it.setObject(3, userId)
                it.executeUpdate()
            }
        store.touch(connection, roomId)
        RoomResult.Ok(store.load(connection, roomId)!!)
    }
