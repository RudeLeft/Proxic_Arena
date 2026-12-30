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
) {
    OPEN_FORMAT(
        "OPEN_FORMAT_1V1",
        "Open Format",
        "This room plays Open Format, so a Commander deck can't be used here.",
    ),
    COMMANDER(
        "COMMANDER_1V1",
        "Commander",
        "This room plays Commander. Choose a Commander deck.",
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

            else -> {
                connection.prepareStatement("UPDATE room SET preset_id = ? WHERE room_id = ?").use {
                    it.setString(1, format.presetId)
                    it.setObject(2, roomId)
                    it.executeUpdate()
                }
                store.clearReadiness(connection, roomId)
                for (member in room.members) {
                    if (member.selectedDeckId?.let { format.takes(connection, it) } == false) {
                        store.clearDeck(connection, roomId, member.userId)
                    }
                }
                store.touch(connection, roomId)
                RoomResult.Ok(store.load(connection, roomId)!!)
            }
        }
    }
