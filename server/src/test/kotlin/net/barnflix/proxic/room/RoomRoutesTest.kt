package net.barnflix.proxic.room

import io.ktor.client.HttpClient
import io.ktor.client.request.HttpRequestBuilder
import io.ktor.client.request.delete
import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.request.post
import io.ktor.client.request.put
import io.ktor.client.request.setBody
import io.ktor.client.statement.HttpResponse
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import io.ktor.server.testing.ApplicationTestBuilder
import io.ktor.server.testing.testApplication
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.auth.accounts.Accounts
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.auth.signin.CSRF_COOKIE
import net.barnflix.proxic.auth.signin.CSRF_HEADER
import net.barnflix.proxic.auth.signin.SESSION_COOKIE
import net.barnflix.proxic.base.Database
import net.barnflix.proxic.createUser
import net.barnflix.proxic.emailOf
import net.barnflix.proxic.findByName
import net.barnflix.proxic.module
import net.barnflix.proxic.start.ServerConfig
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.testcontainers.DockerClientFactory
import java.util.UUID
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/**
 * The room routes — PHASE_05 §5.14, §5.58, §5.76–§5.81, §5.138,
 * §5.139.
 *
 * Driven over HTTP rather than against RoomService, because the
 * service already has its own tests and these exist to prove the
 * things only a route decides: what a stranger is told, which
 * status a refusal earns, and whether the gate is actually on.
 */
class RoomRoutesTest {
    private var container: FreshDatabase? = null
    private val password = "a perfectly fine passphrase"

    @BeforeTest
    fun start() {
        assumeTrue(
            runCatching { DockerClientFactory.instance().isDockerAvailable }.getOrDefault(false),
            "SKIPPED: Docker is not available (ADR 0001)",
        )
        container =
            TestPostgres.fresh()

        Database.connect(config())!!.use { database ->
            database.migrate()
            val accounts = Accounts(database.dataSource())
            for (name in listOf("RudeLeft", "Pat", "Sam")) {
                accounts.createUser(name, password, Role.PLAYER)
            }
        }
    }

    @AfterTest
    fun stop() = container!!.stop()

    private fun config() =
        ServerConfig(
            host = "0.0.0.0",
            port = 0,
            databaseUrl = container!!.jdbcUrl,
            forgeWorkerJar = null,
            dataRoot = "build/test-room-routes",
            secureCookies = false,
            databasePasswordValue = container!!.password,
            databaseUserValue = container!!.username,
        )

    private val json = Json { ignoreUnknownKeys = true }

    /**
     * A signed-in caller: the session AND the CSRF pair.
     *
     * Both, because §3.51 requires the double submit on every
     * mutating request and /api/rooms is behind the same gate as
     * /api/decks (C4). A test that carried only the session would
     * prove the routes work for a client that cannot exist.
     */
    private data class Creds(
        val session: String,
        val csrf: String,
    )

    private suspend fun ApplicationTestBuilder.signIn(username: String): Creds {
        val cookies =
            client
                .post("/api/auth/login") {
                    contentType(ContentType.Application.Json)
                    setBody("""{"email":"${emailOf(username)}","password":"$password"}""")
                }.headers
                .getAll(HttpHeaders.SetCookie)!!

        fun cookie(name: String) = cookies.first { it.startsWith("$name=") }.substringAfter("=").substringBefore(";")

        return Creds(cookie(SESSION_COOKIE), cookie(CSRF_COOKIE))
    }

    private fun HttpRequestBuilder.signedBy(creds: Creds) {
        header(HttpHeaders.Cookie, "$SESSION_COOKIE=${creds.session}; $CSRF_COOKIE=${creds.csrf}")
        header(CSRF_HEADER, creds.csrf)
    }

    private fun HttpRequestBuilder.jsonBody(body: String) {
        contentType(ContentType.Application.Json)
        setBody(body)
    }

    private suspend fun HttpResponse.room(): JsonObject {
        val body = json.parseToJsonElement(bodyAsText()).jsonObject
        return body["room"]!!.jsonObject
    }

    private fun String.withoutRequestId(): String = replace(Regex(""","requestId":"[^"]*\""""), "")

    private suspend fun HttpResponse.errorCode(): String =
        json
            .parseToJsonElement(bodyAsText())
            .jsonObject["errorCode"]!!
            .jsonPrimitive.content

    private suspend fun HttpClient.createRoom(creds: Creds): JsonObject = post("/api/rooms") { signedBy(creds) }.room()

    // --- the gate ---------------------------------------------------------

    /**
     * Carry-forward C4 — the same intercept as /api/decks.
     *
     * Written first because every other test here would still pass
     * if the gate were missing, and an unauthenticated room endpoint
     * is the one failure that makes all the rest pointless.
     */
    @Test
    fun `every room endpoint requires a session`() =
        testApplication {
            application { module(config()) }

            val answers =
                mapOf(
                    "GET /current" to client.get("/api/rooms/current"),
                    "GET /{id}" to client.get("/api/rooms/${UUID.randomUUID()}"),
                    "POST /" to client.post("/api/rooms"),
                    "POST /leave" to client.post("/api/rooms/${UUID.randomUUID()}/leave"),
                    "POST /close" to client.post("/api/rooms/${UUID.randomUUID()}/close"),
                    "DELETE /members" to
                        client.delete(
                            "/api/rooms/${UUID.randomUUID()}/members/${UUID.randomUUID()}",
                        ),
                    // Not a room route, and that is exactly why it
                    // was missed: the intercept matched on the
                    // /api/rooms prefix and this one does not share
                    // it. It answered 200 to anybody on the live
                    // server while the protocol document said it
                    // was gated.
                    "GET /match-presets" to client.get("/api/match-presets"),
                )

            for ((endpoint, answer) in answers) {
                assertEquals(HttpStatusCode.Unauthorized, answer.status, "$endpoint was open")
            }
        }

    // --- creation and recovery --------------------------------------------

    /** §5.14, §5.16 — creating seats the host in one step. */
    @Test
    fun `creating a room seats the host`() =
        testApplication {
            application { module(config()) }
            val token = signIn("RudeLeft")

            val response =
                client.post("/api/rooms") { signedBy(token) }
            assertEquals(HttpStatusCode.Created, response.status)

            val room = response.room()
            assertEquals("OPEN", room["status"]!!.jsonPrimitive.content)
            val members = room["members"]!!.jsonArray
            assertEquals(1, members.size)
            assertEquals(
                true,
                members[0]
                    .jsonObject["isHost"]!!
                    .jsonPrimitive.content
                    .toBoolean(),
            )
            assertEquals(
                1,
                members[0]
                    .jsonObject["seatNumber"]!!
                    .jsonPrimitive.content
                    .toInt(),
            )
        }

    /** §5.5 — one room at a time, so a second ask is refused. */
    @Test
    fun `a second room is refused while you are in one`() =
        testApplication {
            application { module(config()) }
            val token = signIn("RudeLeft")
            client.createRoom(token)

            val second =
                client.post("/api/rooms") { signedBy(token) }
            assertEquals(HttpStatusCode.Conflict, second.status)
            assertEquals("ALREADY_IN_A_ROOM", second.errorCode())
        }

    /** §5.139 — what the lobby asks on load. Null is a real answer. */
    @Test
    fun `current room is null before, and the room after`() =
        testApplication {
            application { module(config()) }
            val token = signIn("RudeLeft")

            val before =
                client.get("/api/rooms/current") {
                    signedBy(token)
                }
            assertEquals(HttpStatusCode.OK, before.status)
            val body = before.bodyAsText()
            assertEquals(
                JsonNull,
                json.parseToJsonElement(body).jsonObject["room"],
                "expected no room: $body",
            )

            val created = client.createRoom(token)
            val after =
                client
                    .get("/api/rooms/current") {
                        signedBy(token)
                    }.room()
            assertEquals(created["roomId"], after["roomId"])
        }

    // --- privacy ------------------------------------------------------------

    /**
     * §5.138, and §4.65's lesson carried forward as C2.
     *
     * The important half is the SECOND assertion: a real room and an
     * invented one must be indistinguishable to someone outside, or
     * the 404 becomes an oracle for which room ids exist.
     */
    @Test
    fun `a non-member cannot tell a real room from an invented one`() =
        testApplication {
            application { module(config()) }
            val host = signIn("RudeLeft")
            val stranger = signIn("Pat")
            val roomId = client.createRoom(host)["roomId"]!!.jsonPrimitive.content

            val real =
                client.get("/api/rooms/$roomId") {
                    signedBy(stranger)
                }
            val invented =
                client.get("/api/rooms/${UUID.randomUUID()}") {
                    signedBy(stranger)
                }

            assertEquals(HttpStatusCode.NotFound, real.status)
            assertEquals(invented.status, real.status)

            // Identical but for the request id, which is per-request
            // by design and says nothing about rooms.
            assertEquals(invented.errorCode(), real.errorCode())
            assertEquals(
                invented.bodyAsText().withoutRequestId(),
                real.bodyAsText().withoutRequestId(),
            )

            // C2 — and it is the GENERIC shape, not ROOM_NOT_FOUND.
            // The §1.44 handler rewrites every 404, so a member's
            // room and a path that was never a route are the same
            // answer. Asserted rather than assumed: a later change
            // that let ROOM_NOT_FOUND through would weaken the
            // privacy rule without failing anything else.
            assertEquals("NOT_FOUND", real.errorCode())
        }

    /**
     * §5.46, §5.47, §5.140 — the snapshot is PER VIEWER.
     *
     * The first version of this sent one payload to everybody,
     * carrying every member's deck id and deck name. §5.47 says
     * another participant does not need an opponent's deck display
     * name, and §5.140 forbids precisely that shape. A deck name is
     * the title of a private object in somebody's Deck Depot.
     *
     * Found by the §5.228 checklist audit — and an end-to-end test
     * I had written was asserting the leak as though it were the
     * feature.
     */
    @Test
    fun `a member sees their own deck by name and nobody else's`() =
        testApplication {
            application { module(config()) }
            val host = signIn("RudeLeft")
            val guest = signIn("Pat")
            val roomId = client.createRoom(host)["roomId"]!!.jsonPrimitive.content
            val guestId = seat(roomId, "Pat")
            val deckId = insertDeck(guestId, "Pat's secret brew")

            val chosen =
                client.put("/api/rooms/$roomId/my-deck") {
                    signedBy(guest)
                    jsonBody("""{"deckId":"$deckId"}""")
                }
            assertEquals(HttpStatusCode.OK, chosen.status)

            // The guest's own view names it.
            val mine =
                client
                    .get("/api/rooms/$roomId") { signedBy(guest) }
                    .room()["members"]!!
                    .jsonArray
                    .map { it.jsonObject }
                    .first { it["userId"]!!.jsonPrimitive.content == "$guestId" }
            assertEquals("Pat's secret brew", mine["selectedDeckName"]!!.jsonPrimitive.content)

            // The host's view of the same seat does not, and the
            // deck id is not there either — it is a handle to a
            // private object.
            val hostResponse = client.get("/api/rooms/$roomId") { signedBy(host) }
            val raw = hostResponse.bodyAsText()
            assertTrue("Pat's secret brew" !in raw, "the host was shown a deck name: $raw")
            assertTrue("$deckId" !in raw, "the host was shown a deck id: $raw")

            // ...but they can still see that the seat is decided,
            // which is what §5.46 says setup needs.
            val theirs =
                hostResponse
                    .room()["members"]!!
                    .jsonArray
                    .map { it.jsonObject }
                    .first { it["userId"]!!.jsonPrimitive.content == "$guestId" }
            assertEquals(true, theirs["deckSelected"]!!.jsonPrimitive.content.toBoolean())
        }

    /**
     * P11-E5 (owner 2026-11-22) — each seat's face comes with the room, so
     * a freshly opened room's other seat is drawn with its own avatar
     * before the socket's PLAYERS list lands. An active account's only, as
     * PLAYERS lists them (P11-E2): a disabled player is the default face,
     * and the default face is a null that is always there.
     */
    @Test
    fun `each seat carries its avatar, an active account's only`() =
        testApplication {
            application { module(config()) }
            val host = signIn("RudeLeft")
            val roomId = client.createRoom(host)["roomId"]!!.jsonPrimitive.content
            seat(roomId, "Pat")
            sql("UPDATE app_user SET avatar = 'avatar-07' WHERE display_name = 'Pat'")

            suspend fun faces(path: String): Map<String, String> =
                client.get(path) { signedBy(host) }.room()["members"]!!.jsonArray.associate {
                    val member = it.jsonObject
                    assertTrue("avatar" in member, "every seat says its face: $member")
                    member["displayName"]!!.jsonPrimitive.content to member["avatar"].toString()
                }
            // The host wears the default face.
            val expected = mapOf("RudeLeft" to "null", "Pat" to "\"avatar-07\"")
            assertEquals(expected, faces("/api/rooms/current"))
            assertEquals(expected, faces("/api/rooms/$roomId"))

            // A disabled player shows the default face, as PLAYERS (which does not list them) has it.
            sql("UPDATE app_user SET status = 'DISABLED' WHERE display_name = 'Pat'")
            assertEquals(expected + ("Pat" to "null"), faces("/api/rooms/current"))
        }

    private fun sql(statement: String) =
        Database.connect(config())!!.use { database ->
            database.dataSource().connection.use { it.createStatement().executeUpdate(statement) }
        }

    /** §5.43 — a deck id you do not hold is not a key to anything. */
    @Test
    fun `selecting a deck you cannot use is refused`() =
        testApplication {
            application { module(config()) }
            val token = signIn("RudeLeft")
            val roomId = client.createRoom(token)["roomId"]!!.jsonPrimitive.content

            val response =
                client.put("/api/rooms/$roomId/my-deck") {
                    signedBy(token)
                    jsonBody("""{"deckId":"${UUID.randomUUID()}"}""")
                }

            assertEquals(HttpStatusCode.UnprocessableEntity, response.status)
            assertEquals("DECK_NOT_USABLE", response.errorCode())
        }

    /** §5.56 — and the database CHECK agrees: ready needs a deck. */
    @Test
    fun `readying without a deck is refused`() =
        testApplication {
            application { module(config()) }
            val token = signIn("RudeLeft")
            val roomId = client.createRoom(token)["roomId"]!!.jsonPrimitive.content

            val response =
                client.put("/api/rooms/$roomId/ready") {
                    signedBy(token)
                    jsonBody("""{"ready":true}""")
                }

            assertEquals(HttpStatusCode.UnprocessableEntity, response.status)
            assertEquals("DECK_REQUIRED", response.errorCode())
        }

    /**
     * §5.216, §5.67 — identity is never a client claim.
     *
     * The endpoint has no field for whose deck this is, which is
     * how §5.44 is enforced. This proves the stronger thing: adding
     * one does not work either. A body naming another user is
     * ignored, and the action lands on the caller.
     */
    @Test
    fun `a body claiming another user is ignored`() =
        testApplication {
            application { module(config()) }
            val host = signIn("RudeLeft")
            val guest = signIn("Pat")
            val room = client.createRoom(host)
            val roomId = room["roomId"]!!.jsonPrimitive.content
            val hostId = room["hostUserId"]!!.jsonPrimitive.content
            val guestId = seat(roomId, "Pat")
            val guestDeck = insertDeck(guestId, "Pat's deck")

            // Pat asks to set the HOST's deck to Pat's own.
            val response =
                client.put("/api/rooms/$roomId/my-deck") {
                    signedBy(guest)
                    jsonBody("""{"deckId":"$guestDeck","userId":"$hostId"}""")
                }
            assertEquals(HttpStatusCode.OK, response.status)

            // It landed on Pat, because the server read the session
            // and not the body.
            val seats =
                client
                    .get("/api/rooms/$roomId") { signedBy(guest) }
                    .room()["members"]!!
                    .jsonArray
                    .map { it.jsonObject }
            val theHost = seats.first { it["userId"]!!.jsonPrimitive.content == hostId }
            val pat = seats.first { it["userId"]!!.jsonPrimitive.content == "$guestId" }
            assertEquals(false, theHost["deckSelected"]!!.jsonPrimitive.content.toBoolean())
            assertEquals(true, pat["deckSelected"]!!.jsonPrimitive.content.toBoolean())
        }

    // --- host authority -----------------------------------------------------

    /** §5.17 — a member asking for host powers is told no, not 404. */
    @Test
    fun `a non-host cannot close the room`() =
        testApplication {
            application { module(config()) }
            val host = signIn("RudeLeft")
            val other = signIn("Pat")
            val roomId = client.createRoom(host)["roomId"]!!.jsonPrimitive.content
            seat(roomId, "Pat")

            val response =
                client.post("/api/rooms/$roomId/close") {
                    signedBy(other)
                }
            assertEquals(HttpStatusCode.Forbidden, response.status)
            assertEquals("ROOM_HOST_REQUIRED", response.errorCode())

            // The refusal must not have moved anything.
            val still =
                client
                    .get("/api/rooms/$roomId") {
                        signedBy(host)
                    }.room()
            assertEquals("OPEN", still["status"]!!.jsonPrimitive.content)
        }

    /** §5.80 — and §5.81: the removed user is out of the room. */
    @Test
    fun `the host removes a member`() =
        testApplication {
            application { module(config()) }
            val host = signIn("RudeLeft")
            val guest = signIn("Pat")
            val roomId = client.createRoom(host)["roomId"]!!.jsonPrimitive.content
            val guestId = seat(roomId, "Pat")

            val response =
                client.delete("/api/rooms/$roomId/members/$guestId") {
                    signedBy(host)
                }
            assertEquals(HttpStatusCode.OK, response.status)
            assertEquals(1, response.room()["members"]!!.jsonArray.size)

            // §5.82 — the removed user's view is no longer
            // authoritative, and asking again says so.
            val after =
                client.get("/api/rooms/$roomId") {
                    signedBy(guest)
                }
            assertEquals(HttpStatusCode.NotFound, after.status)
        }

    /** §5.80 — the host cannot kick themselves into a closed room. */
    @Test
    fun `the host cannot remove themselves`() =
        testApplication {
            application { module(config()) }
            val host = signIn("RudeLeft")
            val room = client.createRoom(host)
            val roomId = room["roomId"]!!.jsonPrimitive.content
            val hostId = room["hostUserId"]!!.jsonPrimitive.content

            val response =
                client.delete("/api/rooms/$roomId/members/$hostId") {
                    signedBy(host)
                }
            assertEquals(HttpStatusCode.UnprocessableEntity, response.status)
            assertEquals("INVALID_ROOM_CONFIGURATION", response.errorCode())
        }

    /** §5.18 — the host leaving ends the room rather than orphaning it. */
    @Test
    fun `the host leaving closes the room for everyone`() =
        testApplication {
            application { module(config()) }
            val host = signIn("RudeLeft")
            val guest = signIn("Pat")
            val roomId = client.createRoom(host)["roomId"]!!.jsonPrimitive.content
            seat(roomId, "Pat")

            val response =
                client.post("/api/rooms/$roomId/leave") {
                    signedBy(host)
                }
            assertEquals(HttpStatusCode.OK, response.status)
            assertEquals("CLOSED", response.room()["status"]!!.jsonPrimitive.content)

            // §5.81 — and the other member is free to host their own.
            val theirs =
                client.post("/api/rooms") { signedBy(guest) }
            assertEquals(HttpStatusCode.Created, theirs.status)
        }

    // --- optimistic concurrency ---------------------------------------------

    /**
     * §5.135–§5.137 — the host's second click, on a room that moved.
     *
     * The scenario is ordinary rather than exotic: a lobby is two
     * people clicking at once by definition.
     */
    @Test
    fun `a stale revision is a conflict, not a silent overwrite`() =
        testApplication {
            application { module(config()) }
            val host = signIn("RudeLeft")
            val room = client.createRoom(host)
            val roomId = room["roomId"]!!.jsonPrimitive.content
            val staleRevision = room["revision"]!!.jsonPrimitive.content.toLong()

            // Something else happens first, which bumps the revision.
            seat(roomId, "Pat")

            val response =
                client.put("/api/rooms/$roomId/player-count") {
                    signedBy(host)
                    jsonBody("""{"playerCount":2,"expectedRoomRevision":$staleRevision}""")
                }

            assertEquals(HttpStatusCode.Conflict, response.status)
            assertEquals("ROOM_REVISION_STALE", response.errorCode())
        }

    /** Omitting the revision is allowed (§5.136 says MAY include). */
    @Test
    fun `a request without a revision is not refused`() =
        testApplication {
            application { module(config()) }
            val host = signIn("RudeLeft")
            val roomId = client.createRoom(host)["roomId"]!!.jsonPrimitive.content

            val response =
                client.put("/api/rooms/$roomId/player-count") {
                    signedBy(host)
                    jsonBody("""{"playerCount":2}""")
                }
            assertEquals(HttpStatusCode.OK, response.status)
        }

    /** §5.35 — never shrink below the seats already occupied. */
    @Test
    fun `the player count cannot drop below the people in the room`() =
        testApplication {
            application { module(config()) }
            val host = signIn("RudeLeft")
            val roomId = client.createRoom(host)["roomId"]!!.jsonPrimitive.content
            seat(roomId, "Pat")

            val response =
                client.put("/api/rooms/$roomId/player-count") {
                    signedBy(host)
                    jsonBody("""{"playerCount":1}""")
                }
            assertEquals(HttpStatusCode.UnprocessableEntity, response.status)
            assertEquals("INVALID_ROOM_CONFIGURATION", response.errorCode())
        }

    // --- match setup --------------------------------------------------------

    /** §5.91 — host-only, like every other configuration action. */
    @Test
    fun `a member cannot prepare the match`() =
        testApplication {
            application { module(config()) }
            val host = signIn("RudeLeft")
            val guest = signIn("Pat")
            val roomId = client.createRoom(host)["roomId"]!!.jsonPrimitive.content
            seat(roomId, "Pat")

            val response =
                client.post("/api/rooms/$roomId/prepare-match") { signedBy(guest) }
            assertEquals(HttpStatusCode.Forbidden, response.status)
            assertEquals("ROOM_HOST_REQUIRED", response.errorCode())
        }

    /**
     * §5.101 — the privacy rule that only exists at the route.
     *
     * The host is told WHICH seats need attention and nothing
     * about why. The why goes to the player it is about, over
     * their own socket. A host who could read it would be reading
     * something about a deck shared with that player, not with the
     * table — which is the Phase 4 rule this phase must not undo.
     */
    @Test
    fun `the host is told which seats need attention, never why`() =
        testApplication {
            application { module(config()) }
            val host = signIn("RudeLeft")
            signIn("Pat")
            val roomId = client.createRoom(host)["roomId"]!!.jsonPrimitive.content
            val guestId = seat(roomId, "Pat")

            val response =
                client.post("/api/rooms/$roomId/prepare-match") { signedBy(host) }

            assertEquals(HttpStatusCode.Conflict, response.status)
            val body = json.parseToJsonElement(response.bodyAsText()).jsonObject
            assertEquals("SETUP_NOT_READY", body["errorCode"]!!.jsonPrimitive.content)
            // Spec 0114: not "Not everyone is ready yet." -- the host reads this
            // with every seat ready when a deck is the problem.
            assertEquals(
                "A seat needs attention before the game can start.",
                body["detail"]!!.jsonPrimitive.content,
            )

            // Every member appears, so the answer does not reveal
            // the roster by omission.
            val seats = body["seats"]!!.jsonArray.map { it.jsonObject }
            assertEquals(2, seats.size)
            val guestSeat = seats.first { it["userId"]!!.jsonPrimitive.content == "$guestId" }
            assertEquals(true, guestSeat["needsAttention"]!!.jsonPrimitive.content.toBoolean())

            // And nothing about WHAT is wrong. The seat entries
            // carry a boolean and an id, full stop — checked on the
            // seats themselves rather than the whole body, because
            // the envelope's own SETUP_NOT_READY is a room-level
            // fact the host is entitled to.
            for (seat in seats) {
                assertEquals(
                    setOf("userId", "needsAttention"),
                    seat.keys,
                    "a seat carried more than the table may know: $seat",
                )
            }
        }

    /** §5.117 — cancelling a room that was never prepared. */
    @Test
    fun `cancelling preparation is host-only`() =
        testApplication {
            application { module(config()) }
            val host = signIn("RudeLeft")
            val guest = signIn("Pat")
            val roomId = client.createRoom(host)["roomId"]!!.jsonPrimitive.content
            seat(roomId, "Pat")

            val response =
                client.post("/api/rooms/$roomId/cancel-preparation") { signedBy(guest) }
            assertEquals(HttpStatusCode.Forbidden, response.status)
        }

    /** §5.138's rule again: a non-member learns nothing. */
    @Test
    fun `a non-member cannot read the match setup`() =
        testApplication {
            application { module(config()) }
            val host = signIn("RudeLeft")
            val stranger = signIn("Pat")
            val roomId = client.createRoom(host)["roomId"]!!.jsonPrimitive.content

            val response =
                client.get("/api/rooms/$roomId/match-setup") { signedBy(stranger) }
            assertEquals(HttpStatusCode.NotFound, response.status)
        }

    /** §5.32, §5.94 — the server owns the preset list. */
    @Test
    fun `the preset list is Open Format only`() =
        testApplication {
            application { module(config()) }
            val token = signIn("RudeLeft")

            val response = client.get("/api/match-presets") { signedBy(token) }
            assertEquals(HttpStatusCode.OK, response.status)

            val presets =
                json
                    .parseToJsonElement(response.bodyAsText())
                    .jsonObject["presets"]!!
                    .jsonArray
            assertEquals(1, presets.size)
            assertEquals(
                "OPEN_FORMAT_1V1",
                presets[0].jsonObject["presetId"]!!.jsonPrimitive.content,
            )
            assertEquals(
                listOf(2),
                presets[0].jsonObject["allowedPlayerCounts"]!!.jsonArray.map {
                    it.jsonPrimitive.content.toInt()
                },
            )
        }

    // --- malformed input ------------------------------------------------------

    /** A broken client gets 400, which is not a privacy leak: no
     *  room id has this shape, so nothing is revealed by saying so. */
    @Test
    fun `a malformed room id is a bad request, not a not-found`() =
        testApplication {
            application { module(config()) }
            val token = signIn("RudeLeft")

            val response =
                client.get("/api/rooms/not-a-uuid") {
                    signedBy(token)
                }
            assertEquals(HttpStatusCode.BadRequest, response.status)
            assertEquals("INVALID_ROOM_ID", response.errorCode())
        }

    /** A body that is not the expected shape must not 500. */
    @Test
    fun `a nonsense body is refused cleanly`() =
        testApplication {
            application { module(config()) }
            val token = signIn("RudeLeft")
            val roomId = client.createRoom(token)["roomId"]!!.jsonPrimitive.content

            val response =
                client.put("/api/rooms/$roomId/ready") {
                    signedBy(token)
                    jsonBody("""not json at all""")
                }
            assertTrue(
                response.status == HttpStatusCode.BadRequest,
                "got ${response.status}: ${response.bodyAsText()}",
            )
        }

    // --- helpers ---------------------------------------------------------------

    /** A deck this user owns, without running Phase 2's importer. */
    private fun insertDeck(
        ownerId: UUID,
        name: String,
    ): UUID {
        val deckId = UUID.randomUUID()
        Database.connect(config())!!.use { database ->
            database.dataSource().connection.use { connection ->
                connection
                    .prepareStatement(
                        """
                        INSERT INTO imported_deck
                            (deck_id, display_name, source_filename, package_sha256,
                             total_cards, distinct_cards, import_schema_version, owner_user_id)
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
        }
        return deckId
    }

    /**
     * Seat somebody through the service.
     *
     * Joining is an invitation over the socket (AMENDMENT 1), which
     * is LobbySocketTest's subject, not this file's. Reaching for
     * the service here keeps these tests about the routes.
     */
    private fun seat(
        roomId: String,
        username: String,
    ): UUID =
        Database.connect(config())!!.use { database ->
            val userId = Accounts(database.dataSource()).findByName(username)!!.userId
            val rooms =
                RoomService(
                    database.dataSource(),
                    net.barnflix.proxic.deck
                        .DeckAuthorization(database.dataSource()),
                )
            check(rooms.join(UUID.fromString(roomId), userId) is RoomResult.Ok) {
                "could not seat $username"
            }
            userId
        }
}
