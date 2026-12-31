package net.barnflix.proxic.room

import java.sql.Connection
import java.util.UUID

/**
 * A player who is out of the game leaves its room while the others play on. A host hands the room to the
 * next player in it (one opened with the computers only closes: the game itself goes on to its end).
 * A game that ended meanwhile is left as any room is.
 */
fun RoomService.leaveGame(
    roomId: UUID,
    userId: UUID,
): RoomResult {
    val left =
        store.inTransaction { connection ->
            val room = store.lockedRoom(connection, roomId)?.takeIf { it.isMember(userId) }
            if (room == null) return@inTransaction RoomResult.Refused(RoomError.NotFound)
            if (room.status != RoomStatus.IN_MATCH) return@inTransaction null
            val next = room.members.filter { it.computer == null && it.userId != userId }.minByOrNull { it.seatNumber }
            if (next == null) {
                store.close(connection, roomId)
            } else {
                store.removeMember(connection, roomId, userId)
                if (room.isHost(userId)) handOver(connection, roomId, next.userId)
                store.touch(connection, roomId)
            }
            RoomResult.Ok(store.load(connection, roomId)!!)
        }
    return left ?: leave(roomId, userId)
}

/** The computers' decks were the old host's: the new one chooses theirs. The game under way keeps its own copies. */
private fun handOver(
    connection: Connection,
    roomId: UUID,
    host: UUID,
) {
    connection.prepareStatement("UPDATE room SET host_user_id = ? WHERE room_id = ?").use {
        it.setObject(1, host)
        it.setObject(2, roomId)
        it.executeUpdate()
    }
    connection
        .prepareStatement(
            "UPDATE room_member SET selected_deck_id = NULL WHERE room_id = ? AND computer IS NOT NULL",
        ).use {
            it.setObject(1, roomId)
            it.executeUpdate()
        }
}
