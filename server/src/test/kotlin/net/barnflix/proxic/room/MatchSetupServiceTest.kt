package net.barnflix.proxic.room

import com.zaxxer.hikari.HikariConfig
import com.zaxxer.hikari.HikariDataSource
import io.ktor.client.request.post
import io.ktor.client.request.put
import io.ktor.client.request.setBody
import io.ktor.http.ContentType
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import io.ktor.serialization.kotlinx.json.json
import io.ktor.server.application.ApplicationCallPipeline
import io.ktor.server.application.call
import io.ktor.server.application.install
import io.ktor.server.plugins.contentnegotiation.ContentNegotiation
import io.ktor.server.plugins.statuspages.StatusPages
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.routing
import io.ktor.server.testing.ApplicationTestBuilder
import io.ktor.server.testing.testApplication
import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.auth.accounts.Accounts
import net.barnflix.proxic.auth.accounts.Principal
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.base.Database
import net.barnflix.proxic.createUser
import net.barnflix.proxic.deck.DeckAuthorization
import net.barnflix.proxic.deck.depot.DeckSharing
import net.barnflix.proxic.findByName
import net.barnflix.proxic.match.launch.LaunchResult
import net.barnflix.proxic.match.launch.MatchLauncher
import net.barnflix.proxic.start.PRINCIPAL_KEY
import java.util.UUID
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertIs
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

/**
 * Preparing and cancelling a match.
 *
 * The Forge half of the preflight is substituted here, and that is
 * the point rather than a shortcut: these tests are about the RULES
 * of preparation — who may, when, and what happens when the room
 * moves underneath it — and a real worker would add ~2.8 s and a
 * JVM to every one of them without testing a single rule harder.
 *
 * What covers the real preflight instead: MatchPreflightTest for Proxic's
 * half, and CardResolverTest for Forge's BUILD_DECK, which is the call this
 * would be making.
 */
class MatchSetupServiceTest {
    private var container: FreshDatabase? = null
    private var database: Database? = null

    @BeforeTest
    fun start() {
        container =
            TestPostgres.fresh()
        database = Database.connect(config())!!.also { it.migrate() }

        val accounts = Accounts(database!!.dataSource())
        for (name in listOf("RudeLeft", "Pat", "Sam")) {
            accounts.createUser(name, "a perfectly fine passphrase", Role.PLAYER)
        }
    }

    @AfterTest
    fun stop() {
        database?.close()
        container?.stop()
    }

    private fun config() = container!!.config("build/test-match-setup")

    private fun rooms() = RoomService(database!!.dataSource(), DeckAuthorization(database!!.dataSource()))

    private fun userId(username: String) = Accounts(database!!.dataSource()).findByName(username)!!.userId

    /** Every deck passes, unless a test says otherwise. */
    private fun setups(
        preflight: DeckPreflight = DeckPreflight { DeckCheck(DeckVerdict.VALID, "") },
        presence: Presence = EveryoneOnline,
    ) = MatchSetupService(
        database!!.dataSource(),
        DeckAuthorization(database!!.dataSource()),
        preflight,
        presence,
    )

    /**
     * A room with two seated, decked, ready players.
     *
     * Decks are inserted directly: the real import needs a real package and
     * a Forge worker, and what this file needs is a deck id the owner may
     * use.
     */
    private fun readyRoom(): Room {
        val rooms = rooms()
        val host = userId("RudeLeft")
        val guest = userId("Pat")
        val room = (rooms.create(host) as RoomResult.Ok).room
        check(rooms.join(room.roomId, guest) is RoomResult.Ok)

        for (user in listOf(host, guest)) {
            val deckId = insertDeck(user, "deck for $user")
            check(rooms.selectDeck(room.roomId, user, deckId) is RoomResult.Ok)
            check(rooms.setReady(room.roomId, user, true) is RoomResult.Ok) { "could not ready" }
        }
        return (rooms.find(room.roomId))!!
    }

    private fun insertDeck(
        ownerId: UUID,
        name: String,
    ): UUID {
        val deckId = UUID.randomUUID()
        database!!.dataSource().connection.use { connection ->
            connection
                .prepareStatement(
                    """
                    INSERT INTO imported_deck
                        (deck_id, display_name, source_filename, package_sha256,
                         total_cards, distinct_cards, import_schema_version,
                         owner_user_id)
                    VALUES (?, ?, 'test.zip', ?, 60, 15, 1, ?)
                    """.trimIndent(),
                ).use {
                    it.setObject(1, deckId)
                    it.setString(2, name)
                    it.setString(
                        3,
                        deckId
                            .toString()
                            .replace("-", "")
                            .repeat(2)
                            .take(64),
                    )
                    it.setObject(4, ownerId)
                    it.executeUpdate()
                }
        }
        return deckId
    }

    // --- the happy path -------------------------------------------------

    /** The snapshot, assembled from server records. */
    @Test
    fun `preparing a ready room freezes a snapshot`() {
        val room = readyRoom()
        val result = setups().prepare(room.roomId, room.hostUserId)

        val prepared = assertIs<PrepareResult.Prepared>(result, "got: $result")
        assertEquals("READY", prepared.setup.status)
        assertEquals(RoomStatus.READY_FOR_MATCH, prepared.room.status)
        assertEquals(2, prepared.setup.players.size)
        assertEquals(room.revision, prepared.setup.sourceRoomRevision)

        // Identity, seat and the captured
        // display name, which is the field V006 was missing.
        val seats = prepared.setup.players.sortedBy { it.seatNumber }
        assertEquals(listOf(1, 2), seats.map { it.seatNumber })
        assertEquals(
            setOf("RudeLeft", "Pat"),
            seats.map { it.displayName }.toSet(),
        )
    }

    /** Preparing twice is one preparation, not two rows. */
    @Test
    fun `preparing twice returns the same setup`() {
        val room = readyRoom()
        val service = setups()

        val first = assertIs<PrepareResult.Prepared>(service.prepare(room.roomId, room.hostUserId))
        val second = assertIs<PrepareResult.Prepared>(service.prepare(room.roomId, room.hostUserId))

        assertEquals(first.setup.setupId, second.setup.setupId)
    }

    /** Cancel returns the room and resets readiness. */
    @Test
    fun `cancelling returns the room to open and clears readiness`() {
        val room = readyRoom()
        val service = setups()
        assertIs<PrepareResult.Prepared>(service.prepare(room.roomId, room.hostUserId))

        val cancelled = service.cancel(room.roomId, room.hostUserId)
        val ok = assertIs<RoomResult.Ok>(cancelled)
        assertEquals(RoomStatus.OPEN, ok.room.status)
        assertTrue(ok.room.members.none { it.ready }, "readiness should reset")

        // Deck selections remain: re-picking a deck you already picked is a
        // cost with no benefit.
        assertTrue(ok.room.members.all { it.selectedDeckId != null })

        assertNull(service.readySetup(room.roomId), "the setup should be invalidated")
    }

    // --- host authority and preconditions --------------------------------

    /** Host-only. */
    @Test
    fun `a member cannot prepare the match`() {
        val room = readyRoom()
        val guest = room.members.first { !it.isHost }.userId

        val result = setups().prepare(room.roomId, guest)
        val refused = assertIs<PrepareResult.Refused>(result)
        assertEquals(RoomError.HostRequired, refused.error)
        assertEquals(RoomStatus.OPEN, rooms().find(room.roomId)!!.status)
    }

    /**
     * A stranger preparing or cancelling is told the room does not
     * exist, even with an out-of-date revision (the
     * revision check answered 409 first, the host check 403).
     */
    @Test
    fun `a stranger cannot learn that a room exists by preparing it`() {
        val room = readyRoom()
        val stranger = userId("Sam")
        val prepared = setups().prepare(room.roomId, stranger, room.revision - 1)
        assertEquals(RoomError.NotFound, assertIs<PrepareResult.Refused>(prepared).error)
        assertEquals(RoomError.NotFound, assertIs<RoomResult.Refused>(setups().cancel(room.roomId, stranger)).error)
    }

    /** The exact required number of members. */
    @Test
    fun `a half empty room cannot be prepared`() {
        val rooms = rooms()
        val host = userId("RudeLeft")
        val room = (rooms.create(host) as RoomResult.Ok).room

        val result = setups().prepare(room.roomId, host)
        val refused = assertIs<PrepareResult.Refused>(result)
        assertIs<RoomError.InvalidConfiguration>(refused.error)
    }

    /** All players ready. */
    @Test
    fun `an unready player blocks preparation and is named`() {
        val room = readyRoom()
        val guest = room.members.first { !it.isHost }.userId
        check(rooms().setReady(room.roomId, guest, false) is RoomResult.Ok)

        val result = setups().prepare(room.roomId, room.hostUserId)
        val notReady = assertIs<PrepareResult.NotReady>(result, "got: $result")
        assertEquals(listOf(guest), notReady.problems.map { it.userId })
        assertEquals("NOT_READY", notReady.problems.single().code)
    }

    /** Present, not merely seated. */
    @Test
    fun `a disconnected player blocks preparation`() {
        val room = readyRoom()
        val guest = room.members.first { !it.isHost }.userId
        val offline = Presence { it != guest }

        val result = setups(presence = offline).prepare(room.roomId, room.hostUserId)
        val notReady = assertIs<PrepareResult.NotReady>(result, "got: $result")
        assertEquals("NOT_CONNECTED", notReady.problems.single().code)
    }

    /**
     * Forge rejects a deck.
     *
     * The room stays OPEN, no setup is written, and the readiness
     * that rested on the rejected deck is cleared. Leaving it set
     * would show a table that is ready and cannot start.
     */
    @Test
    fun `a deck Forge rejects clears that player's readiness`() {
        val room = readyRoom()
        val guest = room.members.first { !it.isHost }.userId
        val guestDeck = room.members.first { it.userId == guest }.selectedDeckId

        val picky =
            DeckPreflight { deckId ->
                if (deckId == guestDeck) {
                    DeckCheck(DeckVerdict.FORGE_RESOLUTION_ERROR, "Forge does not recognise X.")
                } else {
                    DeckCheck(DeckVerdict.VALID, "")
                }
            }

        val result = setups(picky).prepare(room.roomId, room.hostUserId)
        val notReady = assertIs<PrepareResult.NotReady>(result, "got: $result")
        assertEquals("FORGE_RESOLUTION_ERROR", notReady.problems.single().code)

        val after = rooms().find(room.roomId)!!
        assertEquals(RoomStatus.OPEN, after.status)
        assertNull(setups().readySetup(room.roomId))
        assertTrue(
            after.members
                .first { it.userId == guest }
                .ready
                .not(),
            "the rejected player's readiness should be cleared",
        )
        assertTrue(
            after.members.first { it.isHost }.ready,
            "and nobody else's",
        )
    }

    /**
     * The room moving during the slow preflight.
     *
     * This is the case the three-step design exists for: the Forge
     * check runs outside the row lock, so something CAN change
     * while it runs. Here the preflight itself removes a player,
     * standing in for whatever happens during those seconds.
     */
    @Test
    fun `a room that changes during the preflight is refused as stale`() {
        val room = readyRoom()
        val guest = room.members.first { !it.isHost }.userId

        val meddling =
            DeckPreflight {
                // Happens while the service holds no lock.
                rooms().remove(room.roomId, room.hostUserId, guest)
                DeckCheck(DeckVerdict.VALID, "")
            }

        val result = setups(meddling).prepare(room.roomId, room.hostUserId)
        val refused = assertIs<PrepareResult.Refused>(result, "got: $result")
        assertIs<RoomError.StaleRevision>(refused.error)
        assertNull(setups().readySetup(room.roomId), "nothing should have been written")
    }

    /**
     * A browser sends a request again when its connection is dropped, and the
     * server drops one that is unanswered for 30 s: the same Start, twice. The
     * second was refused as stale, and the room stayed on "Checking both decks".
     */
    @Test
    fun `the same start sent again while the decks are checked joins that check`() {
        val room = readyRoom()
        val checks = AtomicInteger()
        val checking = CountDownLatch(2) // one start checks both decks, side by side
        val finish = CountDownLatch(1)
        val service =
            setups(
                DeckPreflight {
                    checks.incrementAndGet()
                    checking.countDown()
                    check(finish.await(20, TimeUnit.SECONDS)) { "never let go" }
                    DeckCheck(DeckVerdict.VALID, "")
                },
            )
        val pool = Executors.newFixedThreadPool(2)
        try {
            val start = { service.prepare(room.roomId, room.hostUserId, room.revision) }
            val first = pool.submit<PrepareResult>(start)
            assertTrue(checking.await(20, TimeUnit.SECONDS), "both decks are being checked")
            val again = pool.submit<PrepareResult>(start)
            Thread.sleep(500) // the second is given time to begin a check of its own
            assertEquals(2, checks.get(), "no second check of the same decks")
            finish.countDown()

            val one = assertIs<PrepareResult.Prepared>(first.get(20, TimeUnit.SECONDS))
            val two = assertIs<PrepareResult.Prepared>(again.get(20, TimeUnit.SECONDS))
            assertEquals(one.setup.setupId, two.setup.setupId)
        } finally {
            finish.countDown()
            pool.shutdownNow()
        }
    }

    @Test
    fun `a room has one check at a time, even when somebody changes ready meanwhile`() {
        val room = readyRoom()
        val checks = AtomicInteger()
        val checking = CountDownLatch(2)
        val finish = CountDownLatch(1)
        val service =
            setups(
                DeckPreflight {
                    checks.incrementAndGet()
                    checking.countDown()
                    check(finish.await(20, TimeUnit.SECONDS)) { "never let go" }
                    DeckCheck(DeckVerdict.VALID, "")
                },
            )
        val pool = Executors.newFixedThreadPool(2)
        try {
            val start = { service.prepare(room.roomId, room.hostUserId) }
            val first = pool.submit<PrepareResult>(start)
            assertTrue(checking.await(20, TimeUnit.SECONDS), "both decks are being checked")
            assertIs<RoomResult.Ok>(rooms().setReady(room.roomId, room.hostUserId, false))
            assertIs<RoomResult.Ok>(rooms().setReady(room.roomId, room.hostUserId, true))
            val again = pool.submit<PrepareResult>(start)
            Thread.sleep(500) // the second is given time to begin a check of its own
            assertEquals(2, checks.get(), "each pair of checks is over a gigabyte")
            finish.countDown()
            for (answer in listOf(first, again)) assertIs<PrepareResult.Refused>(answer.get(20, TimeUnit.SECONDS))
            assertIs<PrepareResult.Prepared>(service.prepare(room.roomId, room.hostUserId), "the next Start works")
        } finally {
            finish.countDown()
            pool.shutdownNow()
        }
    }

    @Test
    fun `the same start sent again after the decks were checked is answered with its setup`() {
        val room = readyRoom()
        val service = setups()
        val one = assertIs<PrepareResult.Prepared>(service.prepare(room.roomId, room.hostUserId, room.revision))
        val two = assertIs<PrepareResult.Prepared>(service.prepare(room.roomId, room.hostUserId, room.revision))
        assertEquals(one.setup.setupId, two.setup.setupId)

        // Cancelled since: that start is over, and its revision is stale again.
        assertIs<RoomResult.Ok>(service.cancel(room.roomId, room.hostUserId))
        val late = assertIs<PrepareResult.Refused>(service.prepare(room.roomId, room.hostUserId, room.revision))
        assertIs<RoomError.StaleRevision>(late.error)
    }

    /** The host's own stale click, before any of this. */
    @Test
    fun `a stale revision is refused`() {
        val room = readyRoom()
        val result = setups().prepare(room.roomId, room.hostUserId, room.revision - 1)
        val refused = assertIs<PrepareResult.Refused>(result)
        assertIs<RoomError.StaleRevision>(refused.error)
    }

    /** Ordinary mutation is blocked once prepared. */
    @Test
    fun `a prepared room refuses ordinary changes until cancelled`() {
        val room = readyRoom()
        val service = setups()
        assertIs<PrepareResult.Prepared>(service.prepare(room.roomId, room.hostUserId))

        val rooms = rooms()
        val host = room.hostUserId
        val deck = room.members.first { it.isHost }.selectedDeckId

        assertIs<RoomResult.Refused>(rooms.selectDeck(room.roomId, host, deck))
        assertIs<RoomResult.Refused>(rooms.setPlayerCount(room.roomId, host, 2))

        assertIs<RoomResult.Ok>(service.cancel(room.roomId, host))
        assertIs<RoomResult.Ok>(rooms.setPlayerCount(room.roomId, host, 2))
    }

    /**
     * A cancelled setup must not hold a deck hostage.
     *
     * `match_setup_player.deck_id` is ON DELETE RESTRICT, which is
     * right for a setup that could still launch and wrong for one
     * that never will. Before this was fixed, preparing a match
     * once and cancelling it made that deck undeletable FOREVER:
     * the owner's Deck Depot delete failed with a foreign-key
     * violation and nothing on screen could explain it.
     *
     * Found by the end-to-end test on its second run, when the
     * leftover deck made a re-import look like a duplicate.
     */
    @Test
    fun `a deck can be deleted after its match setup is cancelled`() {
        val room = readyRoom()
        val service = setups()
        assertIs<PrepareResult.Prepared>(service.prepare(room.roomId, room.hostUserId))
        assertIs<RoomResult.Ok>(service.cancel(room.roomId, room.hostUserId))

        val deckId = room.members.first { it.isHost }.selectedDeckId!!
        // Clear the selection first: room_member also references the
        // deck, with SET NULL, so this is not what is under test.
        check(rooms().selectDeck(room.roomId, room.hostUserId, null) is RoomResult.Ok)

        val deleted =
            runCatching {
                database!!.dataSource().connection.use { connection ->
                    connection
                        .prepareStatement("DELETE FROM imported_deck WHERE deck_id = ?")
                        .use {
                            it.setObject(1, deckId)
                            it.executeUpdate()
                        }
                }
            }
        assertTrue(
            deleted.isSuccess,
            "a cancelled setup still held the deck: ${deleted.exceptionOrNull()?.message}",
        )
    }

    /** The same, for a room that was closed rather than cancelled. */
    @Test
    fun `a deck can be deleted after its room is closed`() {
        val room = readyRoom()
        assertIs<PrepareResult.Prepared>(setups().prepare(room.roomId, room.hostUserId))
        check(rooms().close(room.roomId, room.hostUserId) is RoomResult.Ok)

        val deckId = room.members.first { it.isHost }.selectedDeckId!!
        val deleted =
            runCatching {
                database!!.dataSource().connection.use { connection ->
                    connection
                        .prepareStatement("DELETE FROM imported_deck WHERE deck_id = ?")
                        .use {
                            it.setObject(1, deckId)
                            it.executeUpdate()
                        }
                }
            }
        assertTrue(deleted.isSuccess, "a closed room still held the deck")
    }

    /**
     * The owner's choice: a player who leaves (or is removed) after the
     * game was prepared cancels it: the room is OPEN again with nobody
     * ready, and no setup is left that could seat somebody who left.
     */
    @Test
    fun `leaving or being removed from a prepared room cancels it`() {
        // Taken out for being away (the idle-room sweep) is a removal too.
        // So is unticking ready (the owner's choice).
        for (how in listOf("leave", "remove", "away", "unready")) {
            val removed = how
            val room = readyRoom()
            val service = setups()
            assertIs<PrepareResult.Prepared>(service.prepare(room.roomId, room.hostUserId))
            val guest = room.members.first { it.userId != room.hostUserId }.userId

            val after =
                when (how) {
                    "remove" -> assertIs<RoomResult.Ok>(rooms().remove(room.roomId, room.hostUserId, guest)).room
                    "away" -> RoomIdle(database!!.dataSource()).removeAway(room.roomId, guest)!!
                    "unready" -> assertIs<RoomResult.Ok>(rooms().setReady(room.roomId, guest, false)).room
                    else -> assertIs<RoomResult.Ok>(rooms().leave(room.roomId, guest)).room
                }
            assertEquals(RoomStatus.OPEN, after.status, "removed=$removed: the room stayed prepared")
            assertTrue(after.members.none { it.ready }, "removed=$removed: somebody stayed ready")
            assertNull(service.readySetup(room.roomId), "removed=$removed: a launchable setup was left")
            check(rooms().close(room.roomId, room.hostUserId) is RoomResult.Ok)
        }
    }

    /** Closing a room does not leave a launchable setup. */
    @Test
    fun `closing a prepared room invalidates its setup`() {
        val room = readyRoom()
        val service = setups()
        assertIs<PrepareResult.Prepared>(service.prepare(room.roomId, room.hostUserId))
        assertNotNull(service.readySetup(room.roomId))

        check(rooms().close(room.roomId, room.hostUserId) is RoomResult.Ok)

        assertNull(
            service.readySetup(room.roomId),
            "a closed room must not leave a setup that could launch",
        )
    }

    private fun delete(deckId: UUID) =
        database!!.dataSource().connection.use { connection ->
            connection.prepareStatement("DELETE FROM imported_deck WHERE deck_id = ?").use {
                it.setObject(1, deckId)
                it.executeUpdate()
            }
        }

    /** The deck of a prepared game goes: the game can't start, so the room is open again. */
    @Test
    fun `deleting a deck in a prepared room opens the room again and the delete works`() {
        val room = readyRoom()
        assertIs<PrepareResult.Prepared>(setups().prepare(room.roomId, room.hostUserId))
        val deckId =
            rooms()
                .find(room.roomId)!!
                .members
                .first { it.isHost }
                .selectedDeckId!!
        val before = rooms().find(room.roomId)!!.revision

        val watch = RoomDeckWatch(database!!.dataSource(), DeckAuthorization(database!!.dataSource()))
        val after = watch.releaseDeck(deckId).single()

        assertEquals(RoomStatus.OPEN, after.status)
        assertTrue(after.revision > before, "the pages refresh")
        assertTrue(after.members.none { it.ready }, "nobody stays ready")
        assertNull(setups().readySetup(room.roomId), "the prepared game is gone")
        assertEquals(1, delete(deckId), "and its hold on the deck with it")
    }

    /** The same when the deck is no longer shared with the player who chose it. */
    @Test
    fun `a deck no longer shared opens a prepared room again`() {
        val room = readyRoom()
        val host = room.hostUserId
        val guest = room.members.first { !it.isHost }.userId
        val lent = insertDeck(host, "lent")
        val sharing =
            DeckSharing(database!!.dataSource(), DeckAuthorization(database!!.dataSource()))
        sharing.share(lent, host, guest)
        check(rooms().selectDeck(room.roomId, guest, lent) is RoomResult.Ok)
        check(rooms().setReady(room.roomId, guest, true) is RoomResult.Ok)
        assertIs<PrepareResult.Prepared>(setups().prepare(room.roomId, host))

        database!!.dataSource().connection.use { connection ->
            connection.createStatement().use { it.executeUpdate("DELETE FROM deck_share WHERE deck_id = '$lent'") }
        }
        val watch = RoomDeckWatch(database!!.dataSource(), DeckAuthorization(database!!.dataSource()))
        val after = assertNotNull(watch.revalidateUser(guest))

        assertEquals(RoomStatus.OPEN, after.status)
        assertNull(setups().readySetup(room.roomId))
        assertNull(after.members.first { it.userId == guest }.selectedDeckId)
    }

    /** [routes] on a server signed in as the host, telling [announcer]. */
    private fun ApplicationTestBuilder.asHost(routes: Route.() -> Unit) {
        val host = Accounts(database!!.dataSource()).findByName("RudeLeft")!!
        application {
            install(ContentNegotiation) { json() }
            intercept(ApplicationCallPipeline.Plugins) {
                call.attributes.put(PRINCIPAL_KEY, Principal(host, UUID.randomUUID()))
            }
            routing { routes() }
        }
    }

    /** What the pages are told, in order: a room's revision or a problem's code. [problems]: whose page, whose deck. */
    private class Pages : RoomAnnouncer by SilentAnnouncer {
        val told = mutableListOf<String>()
        val problems = mutableListOf<Pair<UUID, Boolean>>()

        override suspend fun roomChanged(room: Room) {
            told += "room ${room.revision}"
        }

        override suspend fun setupProblem(
            userId: UUID,
            roomId: UUID,
            code: String,
            detail: String,
            computers: Boolean,
        ) {
            told += code
            problems += userId to computers
        }
    }

    /** The check un-readies the seat, so the pages need the room as it is now or their next choice is refused. */
    @Test
    fun `a deck that fails the check sends the room before the problem`() =
        testApplication {
            val room = readyRoom()
            val announcer = Pages()
            asHost {
                matchSetupRoutes(
                    setups({ DeckCheck(DeckVerdict.INVALID_FOR_PRESET, "No.") }),
                    rooms(),
                    announcer,
                )
            }
            val answer = client.post("/rooms/${room.roomId}/prepare-match")

            assertEquals(HttpStatusCode.Conflict, answer.status)
            val now = rooms().find(room.roomId)!!.revision
            assertTrue(now > room.revision, "the seats were un-readied")
            assertEquals("room $now", announcer.told.first())
            assertEquals(List(2) { DeckVerdict.INVALID_FOR_PRESET.name }, announcer.told.drop(1))
        }

    /** The computer has no page: the host, who chose its deck, hears of it, and of their own last. */
    @Test
    fun `the host is told what is wrong with the computer's deck`() =
        testApplication {
            val room = readyRoom()
            val host = room.hostUserId
            val guest = room.members.single { !it.isHost }.userId
            check(rooms().leave(room.roomId, guest) is RoomResult.Ok)
            val deck = insertDeck(host, "for the computer")
            check(rooms().setComputer(room.roomId, host, ComputerLevel.EASY, deck) is RoomResult.Ok)
            check(rooms().setReady(room.roomId, host, true) is RoomResult.Ok)
            val announcer = Pages()
            asHost {
                matchSetupRoutes(setups({ DeckCheck(DeckVerdict.INVALID_FOR_PRESET, "No.") }), rooms(), announcer)
            }
            assertEquals(HttpStatusCode.Conflict, client.post("/rooms/${room.roomId}/prepare-match").status)
            assertEquals(listOf(host to true, host to false), announcer.problems)
        }

    /** Readying with a deck that is no longer shared clears the choice, so the room is sent. */
    @Test
    fun `readying with a deck taken back sends the room`() =
        testApplication {
            val room = readyRoom()
            val lent = insertDeck(room.members.first { !it.isHost }.userId, "lent")
            database!!.dataSource().connection.use { connection ->
                connection.createStatement().use {
                    it.executeUpdate(
                        "UPDATE room_member SET selected_deck_id = '$lent', ready = FALSE " +
                            "WHERE user_id = '${room.hostUserId}'",
                    )
                }
            }
            val announcer = Pages()
            asHost { roomRoutes(rooms(), announcer) }
            val answer =
                client.put("/rooms/${room.roomId}/ready") {
                    contentType(ContentType.Application.Json)
                    setBody("""{"ready":true}""")
                }

            assertEquals(RoomError.DeckNotUsable.httpStatus(), answer.status)
            assertEquals(listOf("room ${rooms().find(room.roomId)!!.revision}"), announcer.told)
        }

    /** The old deck's answer says nothing about the deck chosen while it was checked. */
    @Test
    fun `a failed check does not un-ready a player who changed deck meanwhile`() {
        val room = readyRoom()
        val host = room.hostUserId
        val old = room.members.first { it.isHost }.selectedDeckId!!
        val other = insertDeck(host, "another")
        val service =
            setups({ deckId ->
                if (deckId == old) {
                    check(rooms().selectDeck(room.roomId, host, other) is RoomResult.Ok)
                    check(rooms().setReady(room.roomId, host, true) is RoomResult.Ok)
                    DeckCheck(DeckVerdict.INVALID_FOR_PRESET, "No.")
                } else {
                    DeckCheck(DeckVerdict.VALID, "")
                }
            })

        val answer = assertIs<PrepareResult.Refused>(service.prepare(room.roomId, host))

        assertIs<RoomError.StaleRevision>(answer.error)
        assertTrue(rooms().find(room.roomId)!!.member(host)!!.ready, "ready with the new deck")
    }

    /** Every read of a room's change is on that change's own connection: a pool of one is enough. */
    @Test
    fun `choosing, readying, preparing and launching need one connection`() {
        val room = readyRoom()
        val one =
            HikariDataSource(
                HikariConfig().apply {
                    jdbcUrl = container!!.jdbcUrl
                    username = container!!.username
                    password = container!!.password
                    maximumPoolSize = 1
                    connectionTimeout = 1_000
                },
            )
        one.use { source ->
            val decks = DeckAuthorization(source)
            val rooms = RoomService(source, decks)
            val host = room.hostUserId
            assertIs<RoomResult.Ok>(rooms.selectDeck(room.roomId, host, room.member(host)!!.selectedDeckId))
            assertIs<RoomResult.Ok>(rooms.setReady(room.roomId, host, true))
            assertNull(RoomDeckWatch(source, decks).revalidate(room.roomId))
            val setups = MatchSetupService(source, decks, { DeckCheck(DeckVerdict.VALID, "") })
            val prepared = assertIs<PrepareResult.Prepared>(setups.prepare(room.roomId, host))
            val launched = MatchLauncher(source, decks).launch(UUID.fromString(prepared.setup.setupId), host)
            assertIs<LaunchResult.Launched>(launched)
        }
    }

    /** A check that breaks tells the room it is over, as one that finds a problem does. */
    @Test
    fun `a deck check that breaks still ends the checking note on both pages`() =
        testApplication {
            val room = readyRoom()
            val told = mutableListOf<Boolean>()
            val announcer =
                object : RoomAnnouncer by SilentAnnouncer {
                    override suspend fun roomChecking(
                        room: Room,
                        checking: Boolean,
                    ) {
                        told += checking
                    }
                }
            val host = Accounts(database!!.dataSource()).findByName("RudeLeft")!!
            application {
                install(StatusPages) {
                    exception<Throwable> { call, _ -> call.respond(HttpStatusCode.InternalServerError) }
                }
                intercept(ApplicationCallPipeline.Plugins) {
                    call.attributes.put(PRINCIPAL_KEY, Principal(host, UUID.randomUUID()))
                }
                routing { matchSetupRoutes(setups({ error("the check broke") }), rooms(), announcer) }
            }
            val answer = client.post("/rooms/${room.roomId}/prepare-match")
            assertEquals(HttpStatusCode.InternalServerError, answer.status)
            assertEquals(listOf(true, false), told)
        }
}
