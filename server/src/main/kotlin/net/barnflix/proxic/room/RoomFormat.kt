package net.barnflix.proxic.room

import java.sql.Connection
import java.util.UUID

// The game type a room plays: Open Format or Commander.

/** The game types offered; [presetId] is how rooms, setups and matches store one. */
enum class RoomFormat(
    val presetId: String,
    val displayName: String,
    /** Why a deck of the other type is turned away. */
    val wrongDeck: String,
    /** The most who can play it at one table. */
    val mostPlayers: Int,
    /** Why any other number is turned away. */
    val wrongCount: String,
) {
    OPEN_FORMAT(
        "OPEN_FORMAT_1V1",
        "Open Format",
        "This room plays Open Format, so a Commander deck can't be used here.",
        2,
        "Open Format is for 2 players.",
    ),
    COMMANDER(
        "COMMANDER_1V1",
        "Commander",
        "This room plays Commander. Choose a Commander deck.",
        4,
        "Commander is for 2, 3 or 4 players.",
    ),
    ;

    /** A deck with a commander is for Commander, and any other for Open Format. */
    fun takes(
        connection: Connection,
        deckId: UUID,
    ): Boolean = (this == COMMANDER) == hasCommander(connection, deckId)

    companion object {
        /** Null for a type this server does not offer. */
        fun of(presetId: String) = entries.firstOrNull { it.presetId == presetId }

        private fun hasCommander(
            connection: Connection,
            deckId: UUID,
        ): Boolean =
            connection
                .prepareStatement("SELECT 1 FROM deck_entry WHERE deck_id = ? AND section = 'COMMANDER' LIMIT 1")
                .use {
                    it.setObject(1, deckId)
                    it.executeQuery().use { rows -> rows.next() }
                }
    }
}

/**
 * The host changes what the room plays. Everyone agreed to the old game, so
 * nobody is ready any more, and a chosen deck that does not fit is let go.
 */
fun RoomService.setFormat(
    roomId: UUID,
    hostUserId: UUID,
    format: RoomFormat,
    expectedRevision: Long? = null,
): RoomResult =
    store.inTransaction { connection ->
        val room =
            store.lockedRoomFor(connection, roomId, hostUserId)
                ?: return@inTransaction RoomResult.Refused(RoomError.NotFound)
        stale(room, expectedRevision)?.let { return@inTransaction it }
        when {
            !room.isHost(hostUserId) -> {
                RoomResult.Refused(RoomError.HostRequired)
            }

            room.status == RoomStatus.IN_MATCH -> {
                RoomResult.Refused(RoomError.MatchInProgress)
            }

            room.status != RoomStatus.OPEN -> {
                RoomResult.Refused(RoomError.NotOpen)
            }

            room.presetId == format.presetId -> {
                RoomResult.Ok(room)
            }

            room.members.size > format.mostPlayers -> {
                RoomResult.Refused(
                    RoomError.InvalidConfiguration("${format.wrongCount} There are ${room.members.size} in this room."),
                )
            }

            else -> {
                connection.prepareStatement("UPDATE room SET preset_id = ? WHERE room_id = ?").use {
                    it.setString(1, format.presetId)
                    it.setObject(2, roomId)
                    it.executeUpdate()
                }
                store.resize(connection, room, minOf(room.desiredPlayerCount, format.mostPlayers))
                store.clearReadiness(connection, roomId)
                for (member in room.members) {
                    if (member.selectedDeckId?.let { format.takes(connection, it) } == false) {
                        clearDeck(connection, roomId, member.userId)
                    }
                }
                store.touch(connection, roomId)
                RoomResult.Ok(store.load(connection, roomId)!!)
            }
        }
    }

/** Seats for [count]. Those already seated keep their order and take the first ones, so no seat is past the last. */
internal fun RoomStore.resize(
    connection: Connection,
    room: Room,
    count: Int,
) {
    connection.prepareStatement("UPDATE room SET desired_player_count = ? WHERE room_id = ?").use {
        it.setInt(1, count)
        it.setObject(2, room.roomId)
        it.executeUpdate()
    }
    if (room.members.none { it.seatNumber > count }) return
    connection.prepareStatement("UPDATE room_member SET seat_number = ? WHERE room_id = ? AND user_id = ?").use {
        // In order, and never to a higher number: the seat each one takes is already free.
        room.members.sortedBy { m -> m.seatNumber }.forEachIndexed { index, member ->
            it.setInt(1, index + 1)
            it.setObject(2, room.roomId)
            it.setObject(3, member.userId)
            it.executeUpdate()
        }
    }
}
