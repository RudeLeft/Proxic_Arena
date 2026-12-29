package net.barnflix.proxic.room

import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.auth.accounts.Accounts
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.base.Database
import net.barnflix.proxic.createUser
import net.barnflix.proxic.deck.DeckAuthorization
import net.barnflix.proxic.deck.depot.DeckSharing
import net.barnflix.proxic.findByName
import net.barnflix.proxic.start.ServerConfig
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.slf4j.LoggerFactory
import org.testcontainers.DockerClientFactory
import java.util.UUID
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertIs
import kotlin.test.assertNull
import kotlin.test.assertTrue

/**
 * What happens to a room when something outside it changes
 *
 * These rules are easy to leave written and called by NOTHING: a revoked
 * share, a restart, and the deletion of a deck somebody was ready with. So
 * each is tested by what happens to the room.
 */
class RoomRecoveryTest {
    private var container: FreshDatabase? = null
    private var database: Database? = null
    private val log = LoggerFactory.getLogger(RoomRecoveryTest::class.java)
    private val password = "a perfectly fine passphrase"

    @BeforeTest
    fun start() {
        assumeTrue(
            runCatching { DockerClientFactory.instance().isDockerAvailable }.getOrDefault(false),
            "SKIPPED: Docker is not available (ADR 0001)",
        )
        container =
            TestPostgres.fresh()
        database = Database.connect(config())!!.also { it.migrate() }

        val accounts = Accounts(database!!.dataSource())
        for (name in listOf("RudeLeft", "Pat")) accounts.createUser(name, password, Role.PLAYER)
    }

    @AfterTest
    fun stop() {
        database?.close()
        container!!.stop()
    }

    private fun config() =
        ServerConfig(
            host = "0.0.0.0",
            port = 0,
            databaseUrl = container!!.jdbcUrl,
            forgeWorkerJar = null,
            dataRoot = "build/test-room-recovery",
            secureCookies = false,
            databasePasswordValue = container!!.password,
            databaseUserValue = container!!.username,
        )

    private fun source() = database!!.dataSource()

    private fun rooms() = RoomService(source(), DeckAuthorization(source()))

    private fun watch() = RoomDeckWatch(source(), DeckAuthorization(source()))

    private fun userId(username: String) = Accounts(source()).findByName(username)!!.userId

    private fun insertDeck(ownerId: UUID): UUID {
        val deckId = UUID.randomUUID()
        source().connection.use { connection ->
            connection
                .prepareStatement(
                    """
                    INSERT INTO imported_deck
                        (deck_id, display_name, source_filename, package_sha256,
                         total_cards, distinct_cards, import_schema_version, owner_user_id)
                    VALUES (?, 'A deck', 'test.zip', ?, 60, 15, 1, ?)
                    """.trimIndent(),
                ).use {
                    it.setObject(1, deckId)
                    it.setString(
                        2,
                        deckId
                            .toString()
                            .replace("-", "")
                            .repeat(2)
                            .take(64),
                    )
                    it.setObject(3, ownerId)
                    it.executeUpdate()
                }
        }
        return deckId
    }

    /**
     * A room where both players are seated, decked and ready.
     *
     * Both on the SAME deck, which means sharing it: a player may choose
     * from their own decks and those shared with them, and a deck the guest
     * cannot use is one `selectDeck` refuses. Sharing here is also what
     * makes the revocation test's subject reachable.
     */
    private fun readyRoom(deckId: UUID): Room {
        val rooms = rooms()
        val host = userId("RudeLeft")
        val guest = userId("Pat")
        val sharing = DeckSharing(source(), DeckAuthorization(source()))
        sharing.share(deckId, host, Accounts(source()).findByName("Pat")!!.userId)
        val room = (rooms.create(host) as RoomResult.Ok).room
        check(rooms.join(room.roomId, guest) is RoomResult.Ok)
        for (user in listOf(host, guest)) {
            check(rooms.selectDeck(room.roomId, user, deckId) is RoomResult.Ok)
            check(rooms.setReady(room.roomId, user, true) is RoomResult.Ok)
        }
        return rooms.find(room.roomId)!!
    }

    // --- A deck is deleted -----------------------------------

    /**
     * The constraint collision the audit found.
     *
     * `selected_deck_id` is ON DELETE SET NULL and
     * `room_member_ready_needs_deck` forbids ready-with-no-deck, so
     * deleting a deck a READY member had selected made the foreign
     * key write a row the CHECK rejected — and the DELETE failed.
     * An owner could not remove their own deck while anybody was
     * ready with it, and the Deck Depot answered 500.
     */
    @Test
    fun `a deck can be deleted while somebody is ready with it`() {
        val deckId = insertDeck(userId("RudeLeft"))
        readyRoom(deckId)

        val deleted =
            runCatching {
                source().connection.use { connection ->
                    connection
                        .prepareStatement("DELETE FROM imported_deck WHERE deck_id = ?")
                        .use {
                            it.setObject(1, deckId)
                            it.executeUpdate()
                        }
                }
            }
        assertTrue(deleted.isSuccess, "the delete failed: ${deleted.exceptionOrNull()?.message}")
    }

    /** And the room is left in a state it can act on. */
    @Test
    fun `releasing a deck clears the selection and the readiness`() {
        val deckId = insertDeck(userId("RudeLeft"))
        val room = readyRoom(deckId)

        val changed = watch().releaseDeck(deckId)

        assertEquals(1, changed.size, "the room should have been reported as changed")
        val after = changed.single()
        assertTrue(after.members.none { it.ready }, "readiness should be gone")
        assertTrue(after.members.none { it.selectedDeckId != null }, "selections should be gone")
        assertTrue(after.revision > room.revision, "the revision should move so clients refresh")
    }

    /** Nothing to do is not an event: an untouched room is silent. */
    @Test
    fun `releasing a deck nobody selected changes nothing`() {
        val selected = insertDeck(userId("RudeLeft"))
        readyRoom(selected)
        val other = insertDeck(userId("RudeLeft"))

        assertTrue(watch().releaseDeck(other).isEmpty())
    }

    // --- A deck is renamed --------------------------------

    /**
     * A rename moves nothing: the selection and the readiness stay,
     * and so does the revision, so a Start match already on its way
     * is not turned away as stale. The room is still reported, with
     * the new name, so its members hear it.
     */
    @Test
    fun `a renamed deck stays selected and the room hears the new name`() {
        val deckId = insertDeck(userId("RudeLeft"))
        val room = readyRoom(deckId)
        source().connection.use { connection ->
            connection.prepareStatement("UPDATE imported_deck SET display_name = 'Renamed' WHERE deck_id = ?").use {
                it.setObject(1, deckId)
                it.executeUpdate()
            }
        }

        val holding = watch().roomsHolding(deckId)

        assertEquals(listOf(room.roomId), holding.map { it.roomId })
        val after = holding.single()
        assertEquals(room.revision, after.revision)
        assertTrue(after.members.all { it.ready && it.selectedDeckId == deckId })
        assertTrue(after.members.all { it.selectedDeckName == "Renamed" })
        assertTrue(watch().roomsHolding(insertDeck(userId("RudeLeft"))).isEmpty())
    }

    /** Ready was said of the cards as they were. */
    @Test
    fun `a deck whose cards change stays selected, and its players say ready again`() {
        val deckId = insertDeck(userId("RudeLeft"))
        val room = readyRoom(deckId)

        val after = watch().unreadyDeck(deckId).single()

        assertTrue(after.members.none { it.ready })
        assertTrue(after.members.all { it.selectedDeckId == deckId })
        assertTrue(after.revision > room.revision, "a Start match already on its way is turned away")
    }

    // --- A share is revoked -----------------------------------------

    /**
     * "a share revoked a second ago is already false".
     *
     * `canUseDeck` computes that on the asking, which covers every future
     * question and not the player who is already sitting in a lobby, ready,
     * with that deck.
     */
    @Test
    fun `revoking a share clears the recipient's selection and readiness`() {
        val owner = userId("RudeLeft")
        val recipient = userId("Pat")
        val deckId = insertDeck(owner)

        // readyRoom shares it, which is what lets Pat select it.
        val room = readyRoom(deckId)
        check(room.members.all { it.ready })

        DeckSharing(source(), DeckAuthorization(source())).revoke(deckId, owner, recipient)

        val changed = watch().revalidateUser(recipient)
        assertTrue(changed != null, "the room should have been reported as changed")

        val them = changed!!.members.first { it.userId == recipient }
        assertNull(them.selectedDeckId, "the revoked deck should be deselected")
        assertTrue(!them.ready, "and the readiness should be gone")

        // The OWNER keeps theirs: a revocation is about one person.
        val host = changed.members.first { it.userId == owner }
        assertEquals(deckId, host.selectedDeckId)
        assertTrue(host.ready)
    }

    // --- A restart ----------------------------------

    /**
     * Readiness is reset conservatively.
     *
     * "Ready" is a claim about a person who is watching, and after
     * a restart nobody is: every socket died with the old process.
     * A table showing itself ready, in front of two people who have
     * gone to bed, is the state this prevents.
     */
    @Test
    fun `a restart clears readiness but keeps the room and the decks`() {
        val deckId = insertDeck(userId("RudeLeft"))
        val room = readyRoom(deckId)

        RoomRecovery(source(), log).recover()

        val after = rooms().find(room.roomId)!!
        assertEquals(RoomStatus.OPEN, after.status)
        assertEquals(2, after.members.size, "members remain")
        assertTrue(after.members.none { it.ready }, "readiness is reset")
        // Deck selections remain too: re-picking a deck you already picked
        // buys nothing.
        assertTrue(after.members.all { it.selectedDeckId == deckId })
    }

    /** Never "probably still fine". */
    @Test
    fun `a restart invalidates a prepared setup and reopens the room`() {
        val deckId = insertDeck(userId("RudeLeft"))
        val room = readyRoom(deckId)
        val setups =
            MatchSetupService(
                source(),
                DeckAuthorization(source()),
                { DeckCheck(DeckVerdict.VALID, "") },
            )
        assertIs<PrepareResult.Prepared>(setups.prepare(room.roomId, room.hostUserId))

        RoomRecovery(source(), log).recover()

        assertNull(setups.readySetup(room.roomId), "the setup must not survive a restart")
        assertEquals(RoomStatus.OPEN, rooms().find(room.roomId)!!.status)
    }

    /** The owner's choice: a restart is not activity in a room. */
    @Test
    fun `a restart does not extend a room's life`() {
        val deckId = insertDeck(userId("RudeLeft"))
        val room = readyRoom(deckId)
        source().connection.use { connection ->
            connection
                .prepareStatement(
                    "UPDATE room SET last_activity_at = now() - interval '30 hours' WHERE room_id = ?",
                ).use {
                    it.setObject(1, room.roomId)
                    it.executeUpdate()
                }
        }

        RoomRecovery(source(), log).recover()

        // Still abandoned: a server bounced every night must not
        // keep dead rooms alive forever.
        val expired =
            RoomMaintenance(source(), SilentAnnouncer, log).sweep()
        assertEquals(1, expired)
    }

    /** Recovery runs on every boot, including boring ones. */
    @Test
    fun `recovery on a clean database does nothing and does not throw`() {
        RoomRecovery(source(), log).recover()
        RoomRecovery(source(), log).recover()
    }
}
