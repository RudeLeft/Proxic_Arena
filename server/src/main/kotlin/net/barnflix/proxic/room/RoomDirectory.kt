package net.barnflix.proxic.room

import kotlinx.serialization.Serializable

// The room list everybody sees.
//
// An invitation is the only door into a room, so every signed-in player may
// see every room -- its name, its seats and who sits in them -- because
// seeing a room lets nobody into it. Taking a seat needs an invitation, and
// the server's consumed-invitation check is what says so, not this list.
//
// ONE shape for every viewer, which is only safe because of what it leaves
// out: no deck, not even whether one is chosen ("the room list shows seats,
// never decks"). Who an open seat is held for IS here (the owner's choice):
// "Held for Pat" tells everyone why the seat is not free. Readiness is here
// too: it gives nothing away, and the seat dots carry it so a stalled table
// explains itself.

@Serializable
data class DirectorySeat(
    val seatNumber: Int,
    val userId: String,
    val displayName: String,
    val ready: Boolean,
    val isHost: Boolean,
)

@Serializable
data class DirectoryRoom(
    val roomId: String,
    val name: String,
    val hostUserId: String,
    /** OPEN, READY_FOR_MATCH (starting) or IN_MATCH. */
    val status: String,
    val desiredPlayerCount: Int,
    /** What it plays ([RoomFormat.presetId]). */
    val presetId: String,
    val seats: List<DirectorySeat>,
    /**
     * When the room closes if nothing happens (30 minutes
     * with the host alone, 2 hours with two players). Null while a
     * match is on: a room in a match is not swept.
     */
    val clearsAt: String? = null,
    /** From when the page warns "This room closes in 5 minutes". */
    val warnsAt: String? = null,
    /**
     * The open seat, held for somebody: invited by the
     * host, or asking to join ([DirectoryHold.asked]). Null when no one.
     */
    val held: DirectoryHold? = null,
    /**
     * Its game can be spectated now: the match is running here
     * (past the opening hands) with its worker alive, as the match socket
     * asks of a spectator. False while it is still starting ("Starting...").
     */
    val spectatable: Boolean = false,
    /**
     * An update is coming: when this room (with no game) closes
     * for it, 10 minutes after the hold first saw it. Null otherwise.
     */
    val updateClosesAt: String? = null,
)

/** Who an open seat is held for (the owner's choice: public, by name). */
@Serializable
data class DirectoryHold(
    val userId: String,
    val displayName: String,
    /** True when they asked to join; false when the host invited them. */
    val asked: Boolean,
)

/**
 * Every room that is open, starting or in a match, oldest first.
 * Its own class rather than one more RoomService function: reading
 * the whole list is the directory's job, not a person's action.
 */
class RoomList internal constructor(
    private val store: RoomStore,
) {
    fun active(): List<Room> =
        store.withConnection { connection ->
            val ids =
                connection
                    .prepareStatement(
                        "SELECT room_id FROM room WHERE status IN ('OPEN', 'READY_FOR_MATCH', 'IN_MATCH') " +
                            "ORDER BY created_at",
                    ).use { statement ->
                        statement.executeQuery().use { rows ->
                            buildList { while (rows.next()) add(rows.getObject(1, java.util.UUID::class.java)) }
                        }
                    }
            ids.mapNotNull { store.load(connection, it) }
        }
}

fun Room.directoryEntry(): DirectoryRoom =
    DirectoryRoom(
        roomId = roomId.toString(),
        name = displayName(),
        hostUserId = hostUserId.toString(),
        status = status.name,
        desiredPlayerCount = desiredPlayerCount,
        presetId = presetId,
        seats =
            members.map {
                DirectorySeat(
                    seatNumber = it.seatNumber,
                    userId = it.userId.toString(),
                    displayName = it.displayName,
                    ready = it.ready,
                    isHost = it.isHost,
                )
            },
        // When it closes with nothing happening (30 minutes
        // alone, 2 hours with two), and when the page starts warning.
        clearsAt = closesAt()?.toString(),
        warnsAt = closesAt()?.minus(RoomTimeouts.active.warning)?.toString(),
    )

/** When this room closes if nothing happens; null in a game. */
fun Room.closesAt(timeouts: RoomTimeouts = RoomTimeouts.active): java.time.Instant? =
    lastActivityAt.plus(timeouts.idleLimit(members.size)).takeIf {
        status == RoomStatus.OPEN || status == RoomStatus.READY_FOR_MATCH
    }
