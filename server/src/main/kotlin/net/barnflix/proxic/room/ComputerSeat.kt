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
    /**
     * The accounts computer seats name: one for each it can take in a room, since a seat is a user's.
     * Their status, COMPUTER, keeps them out of sign-in and every list.
     */
    val userIds: List<UUID> = (1..3).map { UUID.fromString("00000000-0000-4000-8000-00000000031$it") }
    const val NAME = "The Computer"
    const val STATUS = "COMPUTER"

    /** Short, so they fit everywhere, and no 2 begin alike. */
    private val NAMES =
        listOf(
            "Bramble",
            "Cinder",
            "Dusk",
            "Ember",
            "Flint",
            "Gale",
            "Hazel",
            "Ivy",
            "Jasper",
            "Kestrel",
            "Lark",
            "Moss",
            "Nettle",
            "Onyx",
            "Piper",
            "Quill",
            "Rook",
            "Sable",
            "Thorn",
            "Umber",
            "Vesper",
            "Wren",
            "Zephyr",
        )

    /** The computers' names for one game of 3 or 4, drawn at random: never one of [people]'s. */
    fun namesFor(
        count: Int,
        people: Collection<String>,
    ): List<String> =
        NAMES
            .filter { name ->
                people.none { it.trim().equals(name, ignoreCase = true) }
            }.shuffled()
            .take(count)

    /** Made when it first sits down, so a server nobody has set up yet still has no account. */
    fun account(
        connection: Connection,
        userId: UUID,
    ) {
        val number = userIds.indexOf(userId) + 1
        val name = if (number == 1) NAME else "$NAME $number"
        connection
            .prepareStatement(
                """
                INSERT INTO app_user (user_id, email, display_name, password_hash, role, status)
                SELECT ?, ?,
                       -- Somebody may have taken the name before the computer had it; the other is longer than theirs can be.
                       CASE WHEN EXISTS (SELECT 1 FROM app_user WHERE lower(trim(display_name)) = lower(?))
                            THEN ? ELSE ? END,
                       '', 'PLAYER', '$STATUS'
                -- Any conflict: two rooms may seat it for the first time at once.
                ON CONFLICT DO NOTHING
                """.trimIndent(),
            ).use {
                it.setObject(1, userId)
                it.setString(2, name.lowercase().replace(' ', '-'))
                it.setString(3, name)
                it.setString(4, name.replace("The", "Arena's"))
                it.setString(5, name)
                it.executeUpdate()
            }
    }
}

/** Whose decks a seat may play: its player's, or the host's for the computer. */
internal fun Room.deckUserOf(member: RoomMember): UUID = if (member.computer == null) member.userId else hostUserId

/**
 * The host seats a computer in a free seat, or changes the deck or the level of [seated], one that sits there.
 * A null [deckId] seats it with no deck yet. It leaves as anybody does: the host removes it.
 */
fun RoomService.setComputer(
    roomId: UUID,
    hostUserId: UUID,
    level: ComputerLevel,
    deckId: UUID?,
    expectedRevision: Long? = null,
    seated: UUID? = null,
): RoomResult =
    store.inTransaction { connection ->
        val room =
            store.lockedRoomFor(connection, roomId, hostUserId)
                ?: return@inTransaction RoomResult.Refused(RoomError.NotFound)
        stale(room, expectedRevision)?.let { return@inTransaction it }
        val changed = seated?.let { room.member(it) }
        val computer = seated ?: TheComputer.userIds.firstOrNull { !room.isMember(it) }
        val refused =
            when {
                !room.isHost(hostUserId) -> RoomError.HostRequired
                room.status == RoomStatus.IN_MATCH -> RoomError.MatchInProgress
                room.status != RoomStatus.OPEN -> RoomError.NotOpen
                seated != null && changed?.computer == null -> RoomError.NotFound
                changed == null && room.isFull() -> RoomError.Full
                else -> deckId?.let { hostsDeckRefused(connection, room, it) }
            }
        if (refused != null || computer == null) return@inTransaction RoomResult.Refused(refused ?: RoomError.Full)

        TheComputer.account(connection, computer)
        connection
            .prepareStatement(
                """
                INSERT INTO room_member (room_id, user_id, seat_number, selected_deck_id, computer) VALUES (?, ?, ?, ?, ?)
                ON CONFLICT (room_id, user_id)
                DO UPDATE SET selected_deck_id = EXCLUDED.selected_deck_id, computer = EXCLUDED.computer
                """.trimIndent(),
            ).use {
                it.setObject(1, roomId)
                it.setObject(2, computer)
                it.setInt(3, changed?.seatNumber ?: room.freeSeat())
                it.setObject(4, deckId)
                it.setString(5, level.name)
                it.executeUpdate()
            }
        store.touch(connection, roomId)
        RoomResult.Ok(store.load(connection, roomId)!!)
    }

private fun RoomService.hostsDeckRefused(
    connection: Connection,
    room: Room,
    deckId: UUID,
): RoomError? =
    when {
        !deckAuthorization.canUseDeck(connection, room.hostUserId, deckId) -> RoomError.DeckNotUsable
        !room.takes(connection, deckId) -> RoomError.WrongFormat(room.wrongDeck)
        else -> null
    }
