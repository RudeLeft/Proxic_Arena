package net.barnflix.proxic.room

import java.sql.Connection
import java.util.UUID

// The seat the computer plays. It is a member like any other, with a level: always ready once it
// has a deck, always there, and its deck is one the HOST may use, since the host chooses it.

/** How well it plays: the worker's levels, by name. */
enum class ComputerLevel {
    EASY,
    HARD,
}

object TheComputer {
    /** The account every computer seat names. Its status, COMPUTER, keeps it out of sign-in and every list. */
    val userId: UUID = UUID.fromString("00000000-0000-4000-8000-000000000311")
    const val NAME = "The Computer"
    const val STATUS = "COMPUTER"

    /** Made when it first sits down, so a server nobody has set up yet still has no account. */
    fun account(connection: Connection) {
        connection
            .prepareStatement(
                """
                INSERT INTO app_user (user_id, email, display_name, password_hash, role, status)
                SELECT ?, 'the-computer',
                       -- Somebody may have taken the name before the computer had it; the other is longer than theirs can be.
                       CASE WHEN EXISTS (SELECT 1 FROM app_user WHERE lower(trim(display_name)) = lower(?))
                            THEN 'Arena''s Computer' ELSE ? END,
                       '', 'PLAYER', '$STATUS'
                -- Any conflict: two rooms may seat it for the first time at once.
                ON CONFLICT DO NOTHING
                """.trimIndent(),
            ).use {
                it.setObject(1, userId)
                it.setString(2, NAME)
                it.setString(3, NAME)
                it.executeUpdate()
            }
    }
}

/** Whose decks a seat may play: its player's, or the host's for the computer. */
internal fun Room.deckUserOf(member: RoomMember): UUID = if (member.computer == null) member.userId else hostUserId

/**
 * The host seats the computer in the free seat, or changes the deck or the level of the one that sits there.
 * A null [deckId] seats it with no deck yet. It leaves as anybody does: the host removes it.
 */
fun RoomService.setComputer(
    roomId: UUID,
    hostUserId: UUID,
    level: ComputerLevel,
    deckId: UUID?,
    expectedRevision: Long? = null,
): RoomResult =
    store.inTransaction { connection ->
        val room =
            store.lockedRoomFor(connection, roomId, hostUserId)
                ?: return@inTransaction RoomResult.Refused(RoomError.NotFound)
        stale(room, expectedRevision)?.let { return@inTransaction it }
        val seated = room.members.firstOrNull { it.computer != null }
        val refused =
            when {
                !room.isHost(hostUserId) -> RoomError.HostRequired
                room.status == RoomStatus.IN_MATCH -> RoomError.MatchInProgress
                room.status != RoomStatus.OPEN -> RoomError.NotOpen
                seated == null && room.isFull() -> RoomError.Full
                deckId == null -> null
                !deckAuthorization.canUseDeck(connection, hostUserId, deckId) -> RoomError.DeckNotUsable
                !room.takes(connection, deckId) -> RoomError.WrongFormat(room.wrongDeck)
                else -> null
            }
        if (refused != null) return@inTransaction RoomResult.Refused(refused)

        TheComputer.account(connection)
        connection
            .prepareStatement(
                """
                INSERT INTO room_member (room_id, user_id, seat_number, selected_deck_id, computer) VALUES (?, ?, ?, ?, ?)
                ON CONFLICT (room_id, user_id)
                DO UPDATE SET selected_deck_id = EXCLUDED.selected_deck_id, computer = EXCLUDED.computer
                """.trimIndent(),
            ).use {
                it.setObject(1, roomId)
                it.setObject(2, TheComputer.userId)
                it.setInt(3, seated?.seatNumber ?: room.freeSeat())
                it.setObject(4, deckId)
                it.setString(5, level.name)
                it.executeUpdate()
            }
        store.touch(connection, roomId)
        RoomResult.Ok(store.load(connection, roomId)!!)
    }
