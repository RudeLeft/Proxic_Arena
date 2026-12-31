package net.barnflix.proxic.room

import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.auth.accounts.Accounts
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.base.Database
import net.barnflix.proxic.createUser
import net.barnflix.proxic.deck.DeckAuthorization
import net.barnflix.proxic.findByName
import java.sql.Connection
import java.util.UUID
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertIs
import kotlin.test.assertTrue

/**
 * The room service.
 *
 * Four accounts, because a two-player room plus a host plus somebody who
 * should see none of it needs four. With three users and two of them
 * involved, the "outsider" easily turns out to be a participant.
 */
class RoomServiceTest {
    private var container: FreshDatabase? = null
    private lateinit var database: Database
    private lateinit var rooms: RoomService
    private lateinit var watch: RoomDeckWatch

    private lateinit var host: UUID
    private lateinit var guest: UUID
    private lateinit var stranger: UUID
    private lateinit var hostDeck: UUID
    private lateinit var guestDeck: UUID

    @BeforeTest
    fun start() {
        container =
            TestPostgres.fresh()

        database =
            Database
                .connect(
                    container!!.config("build/test-room-service"),
                )!!
                .also { it.migrate() }

        val accounts = Accounts(database.dataSource())
        for (name in listOf("RudeLeft", "Pat", "Sam", "Casey")) {
            accounts.createUser(name, "a perfectly fine passphrase", Role.PLAYER)
        }
        host = accounts.findByName("RudeLeft")!!.userId
        guest = accounts.findByName("Pat")!!.userId
        stranger = accounts.findByName("Sam")!!.userId

        rooms = RoomService(database.dataSource(), DeckAuthorization(database.dataSource()))
        watch = RoomDeckWatch(database.dataSource(), DeckAuthorization(database.dataSource()))
        hostDeck = deck(host)
        guestDeck = deck(guest)
    }

    @AfterTest
    fun stop() {
        if (::database.isInitialized) database.close()
        container?.stop()
    }

    /** `(Connection) -> Unit`: JUnit silently SKIPS a @Test returning a value. */
    private fun withConnection(body: (Connection) -> Unit) {
        database.dataSource().connection.use(body)
    }

    private fun deck(owner: UUID): UUID {
        val deckId = UUID.randomUUID()
        withConnection { connection ->
            connection
                .prepareStatement(
                    """
                    INSERT INTO imported_deck
                        (deck_id, display_name, source_filename, package_sha256, total_cards,
                         distinct_cards, import_schema_version, owner_user_id)
                    VALUES (?, 'Deck', 'Deck.zip', ?, 65, 11, 1, ?)
                    """.trimIndent(),
                ).use {
                    it.setObject(1, deckId)
                    it.setString(2, "%064x".format(java.math.BigInteger(200, java.util.Random())))
                    it.setObject(3, owner)
                    it.executeUpdate()
                }
        }
        return deckId
    }

    private fun share(
        deckId: UUID,
        with: UUID,
        by: UUID,
    ) {
        withConnection { connection ->
            connection
                .prepareStatement(
                    "INSERT INTO deck_share (share_id, deck_id, shared_with_user_id, created_by_user_id) " +
                        "VALUES (?, ?, ?, ?)",
                ).use {
                    it.setObject(1, UUID.randomUUID())
                    it.setObject(2, deckId)
                    it.setObject(3, with)
                    it.setObject(4, by)
                    it.executeUpdate()
                }
        }
    }

    private fun ok(result: RoomResult): Room {
        assertTrue(result is RoomResult.Ok, "expected success, got $result")
        return (result as RoomResult.Ok).room
    }

    private fun refusal(result: RoomResult): RoomError {
        assertTrue(result is RoomResult.Refused, "expected a refusal, got $result")
        return (result as RoomResult.Refused).error
    }

    private fun roomWithBoth(): Room {
        val created = ok(rooms.create(host))
        ok(rooms.join(created.roomId, guest))
        return rooms.find(created.roomId)!!
    }

    // --- creating and joining ------------------------------------------

    /** The host is a player, seated on creation. */
    @Test
    fun `creating a room seats the host`() {
        val room = ok(rooms.create(host))
        assertEquals(1, room.members.size)
        assertEquals(host, room.members.single().userId)
        assertEquals(1, room.members.single().seatNumber)
        assertTrue(room.members.single().isHost)
        assertEquals(RoomStatus.OPEN, room.status)
    }

    /** The next free seat, without anybody choosing. */
    @Test
    fun `joining takes the next seat`() {
        val room = roomWithBoth()
        assertEquals(listOf(1, 2), room.members.map { it.seatNumber })
        assertEquals(listOf(host, guest), room.members.map { it.userId })
    }

    /**
     * Two tabs clicking "Open a room" at the same instant. Both
     * passed the service's check and both inserted until V036 put a
     * one-room index on the database (docs audit).
     */
    @Test
    fun `tabs racing to open rooms get one room`() {
        val tabs = 12
        val start = java.util.concurrent.CountDownLatch(1)
        val pool = Executors.newFixedThreadPool(tabs)
        val results =
            try {
                (1..tabs)
                    .map { pool.submit<RoomResult> { start.await().let { rooms.create(stranger) } } }
                    .also { start.countDown() }
                    .map { it.get(30, TimeUnit.SECONDS) }
            } finally {
                pool.shutdownNow()
            }

        assertEquals(1, results.count { it is RoomResult.Ok }, "rooms opened: $results")
        assertTrue(
            results.filterIsInstance<RoomResult.Refused>().all { it.error == RoomError.AlreadyInARoom },
            "a racing tab got another answer: $results",
        )
        var seats = -1
        withConnection { connection ->
            connection.prepareStatement("SELECT count(*) FROM room_member WHERE user_id = ?").use {
                it.setObject(1, stranger)
                it.executeQuery().use { rows -> if (rows.next()) seats = rows.getInt(1) }
            }
        }
        assertEquals(1, seats, "seats held by one player")
    }

    /** One room at a time, so leaving is a deliberate act. */
    @Test
    fun `a user cannot be in two rooms`() {
        val first = ok(rooms.create(host))
        assertEquals(RoomError.AlreadyInARoom, refusal(rooms.create(host)))

        val other = ok(rooms.create(guest))
        assertEquals(RoomError.AlreadyInARoom, refusal(rooms.join(other.roomId, host)))
        assertEquals(first.roomId, rooms.roomOf(host)!!.roomId)
    }

    /**
     * A room whose match is being played is still the
     * players' room. Found on the live site's check: a
     * page refreshed mid-game was told it had no room ("Host a game"),
     * and a player in a running match could host or join another one,
     * because IN_MATCH was missing from "which room am I in".
     */
    @Test
    fun `a room in a match is still yours, and you cannot take another`() {
        val room = roomWithBoth()
        withConnection { connection ->
            connection.prepareStatement("UPDATE room SET status = 'IN_MATCH' WHERE room_id = ?").use {
                it.setObject(1, room.roomId)
                it.executeUpdate()
            }
        }
        assertEquals(room.roomId, rooms.roomOf(host)?.roomId, "the host's refresh lost the room")
        assertEquals(room.roomId, rooms.roomOf(guest)?.roomId, "the guest's refresh lost the room")
        assertEquals(RoomError.AlreadyInARoom, refusal(rooms.create(host)))
        val other = ok(rooms.create(stranger))
        assertEquals(RoomError.AlreadyInARoom, refusal(rooms.join(other.roomId, guest)))
        // Nor is the ready tick changed mid-game.
        // Unticking was once accepted and changed nothing.
        assertEquals(RoomError.MatchInProgress, refusal(rooms.setReady(room.roomId, guest, false)))
        assertEquals(RoomError.MatchInProgress, refusal(rooms.setReady(room.roomId, guest, true)))
    }

    /** A full room refuses rather than growing. */
    @Test
    fun `a full room is refused, not expanded`() {
        val room = roomWithBoth()
        assertEquals(RoomError.Full, refusal(rooms.join(room.roomId, stranger)))
        assertEquals(2, rooms.find(room.roomId)!!.members.size)
    }

    /**
     * The reason every mutation runs inside one locked transaction.
     *
     * Two users racing for the last seat: exactly one gets it, and
     * the other is told the room is full. A check-then-insert would
     * seat both and leave a three-person two-player room.
     */
    @Test
    fun `two users racing for the last seat produce one member`() {
        val room = ok(rooms.create(host))
        val casey = Accounts(database.dataSource()).findByName("Casey")!!.userId

        val pool = Executors.newFixedThreadPool(2)
        val results =
            listOf(guest, casey)
                .map { user ->
                    pool.submit<RoomResult> { rooms.join(room.roomId, user) }
                }.map { it.get(30, TimeUnit.SECONDS) }
        pool.shutdown()

        assertEquals(1, results.count { it is RoomResult.Ok }, "exactly one join should win")
        assertEquals(1, results.count { it is RoomResult.Refused })
        assertEquals(2, rooms.find(room.roomId)!!.members.size)
    }

    // --- leaving, removing, closing -------------------------------------

    /** The host leaving closes the room; no transfer. */
    @Test
    fun `the host leaving closes the room and empties it`() {
        val room = roomWithBoth()
        ok(rooms.leave(room.roomId, host))

        val after = rooms.find(room.roomId)!!
        assertEquals(RoomStatus.CLOSED, after.status)
        assertTrue(after.members.isEmpty())
        // ...and both are free to be elsewhere.
        assertEquals(null, rooms.roomOf(host))
        assertEquals(null, rooms.roomOf(guest))
    }

    @Test
    fun `a guest leaving frees their seat and leaves the room open`() {
        val room = roomWithBoth()
        ok(rooms.leave(room.roomId, guest))

        val after = rooms.find(room.roomId)!!
        assertEquals(RoomStatus.OPEN, after.status)
        assertEquals(listOf(host), after.members.map { it.userId })

        // The freed seat is reusable.
        ok(rooms.join(room.roomId, stranger))
        assertEquals(2, rooms.find(room.roomId)!!.members.size)
    }

    /** Only the host removes people. */
    @Test
    fun `only the host may remove a member`() {
        val room = roomWithBoth()
        assertEquals(RoomError.HostRequired, refusal(rooms.remove(room.roomId, guest, host)))
        assertEquals(2, rooms.find(room.roomId)!!.members.size)

        ok(rooms.remove(room.roomId, host, guest))
        assertEquals(listOf(host), rooms.find(room.roomId)!!.members.map { it.userId })
    }

    /** Closing through a door marked "kick" would be a nasty surprise. */
    @Test
    fun `the host cannot remove themselves`() {
        val room = roomWithBoth()
        val error = refusal(rooms.remove(room.roomId, host, host))
        assertTrue(error is RoomError.InvalidConfiguration, error.toString())
        assertEquals(RoomStatus.OPEN, rooms.find(room.roomId)!!.status)
    }

    /**
     * A stranger learns nothing about a room. Every change answers "no such
     * room", before the host check (403) or the revision check (409) could
     * say it is there.
     */
    @Test
    fun `a stranger acting on a room is told it does not exist`() {
        val room = roomWithBoth()
        val old = room.revision - 1
        assertEquals(RoomError.NotFound, refusal(rooms.leave(room.roomId, stranger)))
        assertEquals(RoomError.NotFound, refusal(rooms.selectDeck(room.roomId, stranger, hostDeck)))
        assertEquals(RoomError.NotFound, refusal(rooms.setReady(room.roomId, stranger, true)))
        assertEquals(RoomError.NotFound, refusal(rooms.setPlayerCount(room.roomId, stranger, 2)))
        assertEquals(RoomError.NotFound, refusal(rooms.close(room.roomId, stranger)))
        assertEquals(RoomError.NotFound, refusal(rooms.remove(room.roomId, stranger, guest)))
        // With an out-of-date revision too: the stale check comes after.
        assertEquals(RoomError.NotFound, refusal(rooms.selectDeck(room.roomId, stranger, hostDeck, old)))
        assertEquals(RoomError.NotFound, refusal(rooms.setReady(room.roomId, stranger, false, old)))
        assertEquals(RoomError.NotFound, refusal(rooms.setPlayerCount(room.roomId, stranger, 2, old)))
        assertEquals(RoomError.NotFound, refusal(rooms.remove(room.roomId, stranger, guest, old)))
        // A member still learns which rule refused them.
        assertEquals(RoomError.HostRequired, refusal(rooms.setPlayerCount(room.roomId, guest, 2)))
        assertIs<RoomError.StaleRevision>(refusal(rooms.setReady(room.roomId, guest, false, old)))
    }

    // --- decks and readiness ---------------------------------------------

    /** You may only pick a deck you may use. */
    @Test
    fun `a member cannot select somebody else's private deck`() {
        val room = roomWithBoth()
        assertEquals(RoomError.DeckNotUsable, refusal(rooms.selectDeck(room.roomId, guest, hostDeck)))

        // ...and a shared one is fine.
        share(hostDeck, with = guest, by = host)
        val after = ok(rooms.selectDeck(room.roomId, guest, hostDeck))
        assertEquals(hostDeck, after.member(guest)!!.selectedDeckId)
    }

    /** Ready needs a deck. */
    @Test
    fun `a member cannot ready up without a deck`() {
        val room = roomWithBoth()
        assertEquals(RoomError.DeckRequired, refusal(rooms.setReady(room.roomId, host, true)))

        ok(rooms.selectDeck(room.roomId, host, hostDeck))
        assertTrue(ok(rooms.setReady(room.roomId, host, true)).member(host)!!.ready)
    }

    /** Changing your deck un-readies you: the others agreed to the old one. */
    @Test
    fun `changing deck clears readiness`() {
        val room = roomWithBoth()
        ok(rooms.selectDeck(room.roomId, host, hostDeck))
        ok(rooms.setReady(room.roomId, host, true))

        val second = deck(host)
        val after = ok(rooms.selectDeck(room.roomId, host, second))
        assertFalse(after.member(host)!!.ready)
    }

    /** A configuration change resets everyone's readiness. */
    @Test
    fun `only a Commander room seats 3 or 4, never fewer than are sitting there`() {
        val room = roomWithBoth()
        val configured = { result: RoomResult -> assertIs<RoomError.InvalidConfiguration>(refusal(result)).detail }
        assertEquals("Open Format is for 2 players.", configured(rooms.setPlayerCount(room.roomId, host, 3)))
        ok(rooms.setFormat(room.roomId, host, RoomFormat.COMMANDER))
        assertEquals("Commander is for 2, 3 or 4 players.", configured(rooms.setPlayerCount(room.roomId, host, 5)))
        ok(rooms.setPlayerCount(room.roomId, host, 4))
        ok(rooms.join(room.roomId, stranger))
        assertEquals(listOf(1, 2, 3), rooms.find(room.roomId)!!.members.map { it.seatNumber })
        configured(rooms.setPlayerCount(room.roomId, host, 2))
        configured(rooms.setFormat(room.roomId, host, RoomFormat.OPEN_FORMAT))

        // With the middle one gone, the last one moves up as the table shrinks.
        ok(rooms.leave(room.roomId, guest))
        val back = ok(rooms.setFormat(room.roomId, host, RoomFormat.OPEN_FORMAT))
        assertEquals(2, back.desiredPlayerCount)
        assertEquals(listOf(host to 1, stranger to 2), back.members.map { it.userId to it.seatNumber })
    }

    @Test
    fun `a configuration change clears readiness for everyone`() {
        val room = roomWithBoth()
        ok(rooms.selectDeck(room.roomId, host, hostDeck))
        ok(rooms.setReady(room.roomId, host, true))
        ok(rooms.selectDeck(room.roomId, guest, guestDeck))
        ok(rooms.setReady(room.roomId, guest, true))
        assertTrue(rooms.find(room.roomId)!!.everyoneReady())

        val after = ok(rooms.setPlayerCount(room.roomId, host, 2))
        assertTrue(after.members.none { it.ready }, "readiness survived a configuration change")
    }

    /**
     * The case that makes `canUseDeck` matter.
     *
     * A guest readies up with a shared deck; the owner revokes the
     * share; the guest is no longer ready and no longer holds the
     * deck. Checked through the watcher, which is what an external
     * revocation would call.
     */
    @Test
    fun `revoking a shared deck clears the borrower's selection and readiness`() {
        val room = roomWithBoth()
        share(hostDeck, with = guest, by = host)
        ok(rooms.selectDeck(room.roomId, guest, hostDeck))
        ok(rooms.setReady(room.roomId, guest, true))
        assertTrue(rooms.find(room.roomId)!!.member(guest)!!.ready)

        withConnection { connection ->
            connection
                .prepareStatement(
                    "DELETE FROM deck_share WHERE deck_id = ? AND shared_with_user_id = ?",
                ).use {
                    it.setObject(1, hostDeck)
                    it.setObject(2, guest)
                    it.executeUpdate()
                }
        }

        val after = watch.revalidate(room.roomId)!!
        assertEquals(null, after.member(guest)!!.selectedDeckId)
        assertFalse(after.member(guest)!!.ready)
        // The member is still seated: a lost deck invalidates a choice, not
        // a person.
        assertEquals(2, after.members.size)
    }

    /** The negative control: a valid room is left alone. */
    @Test
    fun `revalidation changes nothing when every deck is still usable`() {
        val room = roomWithBoth()
        ok(rooms.selectDeck(room.roomId, host, hostDeck))
        ok(rooms.setReady(room.roomId, host, true))

        assertEquals(null, watch.revalidate(room.roomId), "a valid room should not be touched")
        assertTrue(rooms.find(room.roomId)!!.member(host)!!.ready)
    }

    /** Readying re-checks access rather than trusting the selection. */
    @Test
    fun `readying re-checks deck access at that moment`() {
        val room = roomWithBoth()
        share(hostDeck, with = guest, by = host)
        ok(rooms.selectDeck(room.roomId, guest, hostDeck))

        withConnection { connection ->
            connection.prepareStatement("DELETE FROM deck_share WHERE deck_id = ?").use {
                it.setObject(1, hostDeck)
                it.executeUpdate()
            }
        }

        assertEquals(RoomError.DeckNotUsable, refusal(rooms.setReady(room.roomId, guest, true)))
        // And the stale selection is gone rather than lingering.
        assertEquals(null, rooms.find(room.roomId)!!.member(guest)!!.selectedDeckId)
    }

    // --- revision ----------------------------------------------------------

    /** Every mutation moves the revision; reads do not. */
    @Test
    fun `the revision advances on change and stands still otherwise`() {
        val room = ok(rooms.create(host))
        val atCreation = room.revision

        val joined = ok(rooms.join(room.roomId, guest))
        assertTrue(joined.revision > atCreation, "joining should advance the revision")

        val read = rooms.find(room.roomId)!!
        assertEquals(joined.revision, read.revision, "reading must not advance it")

        val chosen = ok(rooms.selectDeck(room.roomId, host, hostDeck))
        assertTrue(chosen.revision > joined.revision)
    }

    /** Everyone ready, every seat filled. */
    @Test
    fun `a room is only ready when every seat is filled and ready`() {
        val created = ok(rooms.create(host))
        ok(rooms.selectDeck(created.roomId, host, hostDeck))
        ok(rooms.setReady(created.roomId, host, true))
        // One ready player in a two-seat room is a lobby waiting.
        assertFalse(rooms.find(created.roomId)!!.everyoneReady())

        ok(rooms.join(created.roomId, guest))
        ok(rooms.selectDeck(created.roomId, guest, guestDeck))
        ok(rooms.setReady(created.roomId, guest, true))
        assertTrue(rooms.find(created.roomId)!!.everyoneReady())
    }

    // --- Commander ----------------------------------------------------------

    private fun lead(deckId: UUID) =
        withConnection { connection ->
            connection
                .prepareStatement(
                    "INSERT INTO deck_entry (deck_id, line_number, quantity, card_name, source_text, " +
                        "resolution_status, section) VALUES (?, 1, 1, 'Krenko, Mob Boss', '', 'EXACT', 'COMMANDER')",
                ).use {
                    it.setObject(1, deckId)
                    it.executeUpdate()
                }
        }

    private fun refused(result: RoomResult) = assertIs<RoomResult.Refused>(result).error.detail

    @Test
    fun `a room plays Open Format or Commander, and takes only decks that fit`() {
        val room = ok(rooms.create(host)).roomId
        rooms.join(room, guest)
        val commander = deck(guest).also(::lead)
        assertEquals("OPEN_FORMAT_1V1", rooms.find(room)!!.presetId)
        assertEquals(
            "This room plays Open Format, so a Commander deck can't be used here.",
            refused(rooms.selectDeck(room, guest, commander)),
        )
        ok(rooms.selectDeck(room, guest, guestDeck))
        ok(rooms.selectDeck(room, host, hostDeck))
        ok(rooms.setReady(room, host, true))

        assertEquals("Only the host can do that.", refused(rooms.setFormat(room, guest, RoomFormat.COMMANDER)))
        val changed = ok(rooms.setFormat(room, host, RoomFormat.COMMANDER))
        assertEquals("COMMANDER_1V1", changed.presetId)
        assertTrue(changed.members.all { it.selectedDeckId == null && !it.ready }, "decks that do not fit are let go")

        val wrong = "This room plays Commander. Choose a Commander deck."
        assertEquals(wrong, refused(rooms.selectDeck(room, guest, guestDeck)))
        ok(rooms.selectDeck(room, guest, commander))
        assertTrue(ok(rooms.setReady(room, guest, true)).member(guest)!!.ready)

        // Its owner took the commander out since it was chosen.
        rooms.setReady(room, guest, false)
        withConnection { it.createStatement().use { s -> s.executeUpdate("UPDATE deck_entry SET section = 'MAIN'") } }
        assertEquals(wrong, refused(rooms.setReady(room, guest, true)))
        assertEquals(null, rooms.find(room)!!.member(guest)!!.selectedDeckId)
    }

    @Test
    fun `the deck list says who leads a Commander deck`() {
        val commander = deck(host).also(::lead)
        val mine = DeckAuthorization(database.dataSource()).library(host).mine.associate { it.deckId to it.commanders }
        assertEquals(mapOf("$hostDeck" to emptyList(), "$commander" to listOf("Krenko, Mob Boss")), mine)
    }
}
