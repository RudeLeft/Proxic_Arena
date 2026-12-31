package net.barnflix.proxic.lobby

import io.ktor.client.plugins.websocket.DefaultClientWebSocketSession
import io.ktor.client.plugins.websocket.webSocket
import io.ktor.client.request.header
import io.ktor.client.request.post
import io.ktor.client.statement.bodyAsText
import io.ktor.http.HttpHeaders
import io.ktor.server.testing.ApplicationTestBuilder
import io.ktor.server.testing.testApplication
import io.ktor.websocket.Frame
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.TEST_PASSWORD
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.auth.accounts.Accounts
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.auth.signin.CSRF_HEADER
import net.barnflix.proxic.auth.signin.SESSION_COOKIE
import net.barnflix.proxic.await
import net.barnflix.proxic.base.Database
import net.barnflix.proxic.createUser
import net.barnflix.proxic.findByName
import net.barnflix.proxic.module
import net.barnflix.proxic.session
import java.util.UUID
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue
import io.ktor.client.plugins.websocket.WebSockets as ClientWebSockets

/**
 * A held seat on the room list (R2), and Ask to join (R3):
 * the invitation's record the other way round, with the same key rule
 * -- only the host can turn a request into a seat.
 */
class AskToJoinTest {
    private var container: FreshDatabase? = null
    private val password = TEST_PASSWORD

    @BeforeTest
    fun start() {
        container =
            TestPostgres.fresh()
        Database.connect(config())!!.use { database ->
            database.migrate()
            val accounts = Accounts(database.dataSource())
            for (name in listOf("RudeLeft", "Pat", "Sam")) accounts.createUser(name, password, Role.PLAYER)
        }
    }

    @AfterTest
    fun stop() {
        container?.stop()
    }

    private fun config() = container!!.config("build/test-lobby")

    private val json = Json { ignoreUnknownKeys = true }

    private suspend fun ApplicationTestBuilder.createRoom(username: String): UUID {
        val host = session(username)
        val body =
            client
                .post("/api/rooms") {
                    header(HttpHeaders.Cookie, host.cookie)
                    header(CSRF_HEADER, host.csrf)
                }.bodyAsText()
        return UUID.fromString(
            json
                .parseToJsonElement(body)
                .jsonObject["room"]!!
                .jsonObject["roomId"]!!
                .jsonPrimitive.content,
        )
    }

    /** POST [path] as [username], as the page does (session and CSRF); the status. */
    private suspend fun ApplicationTestBuilder.postAs(
        username: String,
        path: String,
    ): Int {
        val host = session(username)
        return client
            .post(path) {
                header(HttpHeaders.Cookie, host.cookie)
                header(CSRF_HEADER, host.csrf)
            }.status.value
    }

    private fun userId(username: String): UUID =
        Database.connect(config())!!.use { Accounts(it.dataSource()).findByName(username)!!.userId }

    private suspend fun DefaultClientWebSocketSession.say(text: String) = send(Frame.Text(text))

    /** The held seat of [roomId] in a ROOMS message, or null for none. */
    private fun heldIn(
        rooms: JsonObject,
        roomId: UUID,
    ): JsonObject? {
        val all = rooms["rooms"]!!.jsonArray.map { it.jsonObject }
        val room = all.firstOrNull { it["roomId"]?.jsonPrimitive?.content == "$roomId" }
        return room
            ?.get("held")
            ?.jsonArray
            ?.singleOrNull()
            ?.jsonObject
    }

    private fun JsonObject.text(key: String) = this[key]!!.jsonPrimitive.content

    /** Three players online, RudeLeft hosting an empty room. */
    private fun withThree(
        test: suspend ApplicationTestBuilder.(
            roomId: UUID,
            host: DefaultClientWebSocketSession,
            pat: DefaultClientWebSocketSession,
            sam: DefaultClientWebSocketSession,
        ) -> Unit,
    ) = testApplication {
        application { module(config()) }
        val client = createClient { install(ClientWebSockets) }
        val tokens = listOf("RudeLeft", "Pat", "Sam").map { session(it).token }
        client.webSocket("/ws/user", { header(HttpHeaders.Cookie, "$SESSION_COOKIE=${tokens[0]}") }) {
            val host = this
            host.await("PRESENCE")
            client.webSocket("/ws/user", { header(HttpHeaders.Cookie, "$SESSION_COOKIE=${tokens[1]}") }) {
                val pat = this
                pat.await("PRESENCE")
                client.webSocket("/ws/user", { header(HttpHeaders.Cookie, "$SESSION_COOKIE=${tokens[2]}") }) {
                    val sam = this
                    sam.await("PRESENCE")
                    val roomId = createRoom("RudeLeft")
                    host.await("ROOM")
                    test(roomId, host, pat, sam)
                }
            }
        }
    }

    @Test
    fun `a request holds the seat for everyone to see, and only the host turns it into a seat`() =
        withThree { roomId, host, pat, sam ->
            pat.say("""{"type":"JOIN_ASK","roomId":"$roomId"}""")

            val asked = host.await("JOIN_ASKED")
            assertEquals("Pat", asked["from"]!!.jsonObject.text("displayName"))
            assertEquals("$roomId", pat.await("JOIN_ASK_SENT").text("roomId"))
            // R2 — everybody's list says who the seat is held for, and that they asked.
            val listed = sam.await("ROOMS") { heldIn(it, roomId) != null }
            val held = heldIn(listed, roomId)!!
            assertEquals("Pat" to "true", held.text("displayName") to held.text("asked"))

            // One at a time: Sam cannot ask for the held seat.
            sam.say("""{"type":"JOIN_ASK","roomId":"$roomId"}""")
            assertEquals("SEAT_HELD", sam.await("ERROR").text("errorCode"))
            // The key rule: a player cannot accept their own request, either way in.
            pat.say("""{"type":"INVITE_ACCEPT","roomId":"$roomId"}""")
            assertEquals("INVITATION_GONE", pat.await("ERROR").text("errorCode"))
            pat.say("""{"type":"JOIN_ACCEPT","userId":"${userId("Pat")}"}""")
            assertEquals("INVITATION_GONE", pat.await("ERROR").text("errorCode"))

            // The host says yes: Pat is seated, and both are told it ended as ACCEPTED.
            host.say("""{"type":"JOIN_ACCEPT","userId":"${userId("Pat")}"}""")
            val seated = pat.await("ROOM")
            assertEquals(2, seated["room"]!!.jsonObject["members"]!!.jsonArray.size)
            val ended = host.await("INVITATION_ENDED")
            assertEquals(
                listOf("ACCEPTED", "TO_YOU", "true"),
                listOf("reason", "direction", "asked").map { ended.text(it) },
            )
        }

    @Test
    fun `the host declines, the player takes a request back, and an invitation shows as held`() =
        withThree { roomId, host, pat, _ ->
            // Declined: Pat is told, and the seat is free again on the list.
            pat.say("""{"type":"JOIN_ASK","roomId":"$roomId"}""")
            host.await("JOIN_ASKED")
            host.say("""{"type":"JOIN_DECLINE","userId":"${userId("Pat")}"}""")
            val declined = pat.await("INVITATION_ENDED")
            assertEquals(
                listOf("DECLINED", "FROM_YOU", "true"),
                listOf("reason", "direction", "asked").map { declined.text(it) },
            )
            pat.await("ROOMS") { heldIn(it, roomId) == null }

            // Taken back: the host is told it was withdrawn.
            pat.say("""{"type":"JOIN_ASK","roomId":"$roomId"}""")
            host.await("JOIN_ASKED")
            pat.say("""{"type":"JOIN_CANCEL"}""")
            val withdrawn = host.await("INVITATION_ENDED")
            assertEquals(listOf("WITHDRAWN", "TO_YOU"), listOf("reason", "direction").map { withdrawn.text(it) })

            // An invitation holds the seat too, not asked; declining it frees it and tells the host.
            host.say("""{"type":"INVITE","userId":"${userId("Pat")}"}""")
            pat.await("INVITED")
            val invited = pat.await("ROOMS") { heldIn(it, roomId)?.text("asked") == "false" }
            assertEquals("false", heldIn(invited, roomId)!!.text("asked"))
            pat.say("""{"type":"INVITE_DECLINE"}""")
            val no = host.await("INVITATION_ENDED") { it.text("reason") == "DECLINED" }
            assertEquals("Pat", no["other"]!!.jsonObject.text("displayName"))
            host.await("ROOMS") { heldIn(it, roomId) == null }
        }

    @Test
    fun `an answer meant for one player is never given to the next who asks`() =
        withThree { roomId, host, pat, sam ->
            pat.say("""{"type":"JOIN_ASK","roomId":"$roomId"}""")
            host.await("JOIN_ASKED")
            pat.say("""{"type":"JOIN_CANCEL"}""")
            host.await("INVITATION_ENDED")
            sam.say("""{"type":"JOIN_ASK","roomId":"$roomId"}""")
            assertEquals("Sam", host.await("JOIN_ASKED")["from"]!!.jsonObject.text("displayName"))

            // The host pressed both on Pat's request, just as Sam's took its place.
            host.say("""{"type":"JOIN_DECLINE","userId":"${userId("Pat")}"}""")
            host.say("""{"type":"JOIN_ACCEPT","userId":"${userId("Pat")}"}""")
            assertEquals("INVITATION_GONE", host.await("ERROR").text("errorCode"))

            host.say("""{"type":"JOIN_ACCEPT","userId":"${userId("Sam")}"}""")
            assertEquals(
                2,
                sam
                    .await("ROOM")["room"]!!
                    .jsonObject["members"]!!
                    .jsonArray.size,
            )
        }

    /** The other player hears the deck check begin, and end. */
    @Test
    fun `pressing Start tells the other player the decks are being checked, and when the check stops`() =
        withThree { roomId, host, pat, _ ->
            pat.say("""{"type":"JOIN_ASK","roomId":"$roomId"}""")
            host.await("JOIN_ASKED")
            host.say("""{"type":"JOIN_ACCEPT","userId":"${userId("Pat")}"}""")
            pat.await("ROOM")

            // Nobody has chosen a deck, so the check ends without a match.
            val status = postAs("RudeLeft", "/api/rooms/$roomId/prepare-match")
            assertTrue(status >= 400, "prepared a room nobody was ready in: $status")
            val began = pat.await("ROOM_CHECKING")
            assertEquals("$roomId" to "true", began.text("roomId") to began.text("checking"))
            val ended = pat.await("ROOM_CHECKING")
            assertEquals("false", ended.text("checking"))
        }
}
