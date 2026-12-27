package net.barnflix.proxic.lobby

import io.ktor.client.HttpClient
import io.ktor.client.plugins.websocket.DefaultClientWebSocketSession
import io.ktor.client.plugins.websocket.webSocket
import io.ktor.client.request.header
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.contentType
import io.ktor.server.testing.ApplicationTestBuilder
import io.ktor.server.testing.testApplication
import io.ktor.websocket.Frame
import io.ktor.websocket.readText
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.auth.accounts.Accounts
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.auth.signin.SESSION_COOKIE
import net.barnflix.proxic.base.Database
import net.barnflix.proxic.createUser
import net.barnflix.proxic.deck.DeckAuthorization
import net.barnflix.proxic.deck.depot.DeckSharing
import net.barnflix.proxic.emailOf
import net.barnflix.proxic.findByName
import net.barnflix.proxic.match.launch.LaunchResult
import net.barnflix.proxic.match.launch.MatchLauncher
import net.barnflix.proxic.match.records.MatchRecords
import net.barnflix.proxic.match.worker.GameOutcome
import net.barnflix.proxic.module
import net.barnflix.proxic.room.DeckCheck
import net.barnflix.proxic.room.DeckPreflight
import net.barnflix.proxic.room.DeckVerdict
import net.barnflix.proxic.room.MatchSetupService
import net.barnflix.proxic.room.PrepareResult
import net.barnflix.proxic.room.RoomResult
import net.barnflix.proxic.room.RoomService
import net.barnflix.proxic.room.selectDeck
import net.barnflix.proxic.room.setReady
import net.barnflix.proxic.start.ServerConfig
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.testcontainers.DockerClientFactory
import java.time.Instant
import java.util.UUID
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertIs
import kotlin.test.assertNull
import kotlin.test.assertTrue
import io.ktor.client.plugins.websocket.WebSockets as ClientWebSockets

/**
 * Spec 0158 (owner, by prompt, 2026-12-06) — the chat is kept, and you can
 * edit or delete your own messages.
 *
 * Through the real socket and the real database: what ANOTHER connection
 * receives, what a new page (and a restarted server) is sent, and what is
 * left in the database after a delete.
 */
class ChatKept0158Test {
    private var container: FreshDatabase? = null
    private var database: Database? = null
    private val password = "a perfectly fine passphrase"
    private val json = Json { ignoreUnknownKeys = true }

    @BeforeTest
    fun start() {
        assumeTrue(
            runCatching { DockerClientFactory.instance().isDockerAvailable }.getOrDefault(false),
            "SKIPPED: Docker is not available (ADR 0001)",
        )
        container = TestPostgres.fresh()
        database = Database.connect(config())!!.also { it.migrate() }
        val accounts = Accounts(source())
        for (name in listOf("RudeLeft", "Pat")) accounts.createUser(name, password, Role.PLAYER)
        // Sam is an administrator: may delete anybody's lobby line, sees no game he is not in.
        accounts.createUser("Sam", password, Role.ADMIN)
    }

    @AfterTest
    fun stop() {
        database?.close()
        container?.stop()
    }

    private fun config() =
        ServerConfig(
            host = "0.0.0.0",
            port = 0,
            databaseUrl = container!!.jdbcUrl,
            forgeWorkerJar = null,
            dataRoot = "build/test-chat-kept",
            secureCookies = false,
            databasePasswordValue = container!!.password,
            databaseUserValue = container!!.username,
        )

    private fun source() = database!!.dataSource()

    private fun userId(name: String) = Accounts(source()).findByName(name)!!.userId

    private suspend fun ApplicationTestBuilder.tokenFor(name: String): String =
        client
            .post("/api/auth/login") {
                contentType(ContentType.Application.Json)
                setBody("""{"email":"${emailOf(name)}","password":"$password"}""")
            }.headers
            .getAll(HttpHeaders.SetCookie)!!
            .first { it.startsWith("$SESSION_COOKIE=") }
            .substringAfter("=")
            .substringBefore(";")

    /** Read frames until one of [type] (and, when given, [scope]) arrives, or give up. */
    private suspend fun DefaultClientWebSocketSession.await(
        type: String,
        timeoutMillis: Long = 8_000,
        scope: String? = null,
    ): JsonObject? =
        withTimeoutOrNull(timeoutMillis) {
            var found: JsonObject? = null
            while (found == null) {
                val frame = incoming.receive()
                if (frame !is Frame.Text) continue
                val message =
                    runCatching { json.parseToJsonElement(frame.readText()).jsonObject }.getOrNull() ?: continue
                if (message.str("type") == type && message.str("scope") == scope) found = message
            }
            found
        }

    private suspend fun DefaultClientWebSocketSession.say(text: String) = send(Frame.Text(text))

    private suspend fun HttpClient.page(
        token: String,
        block: suspend DefaultClientWebSocketSession.() -> Unit,
    ) = webSocket("/ws/user", { header(HttpHeaders.Cookie, "$SESSION_COOKIE=$token") }) { block() }

    private fun JsonObject.str(key: String): String? = this[key]?.jsonPrimitive?.content

    private fun JsonObject.lines() = this["lines"]!!.jsonArray.map { it.jsonObject }

    private fun count(sql: String): Int =
        source().connection.use { c ->
            c.createStatement().executeQuery(sql).use { if (it.next()) it.getInt(1) else -1 }
        }

    // --- the lobby -------------------------------------------------------------

    /** A refresh, and a server restart, bring the lobby's chat back: words, edits and reactions. */
    @Test
    fun `the lobby's lines come back to a new page, after a server restart too`() {
        var first = ""
        testApplication {
            application { module(config()) }
            val client = createClient { install(ClientWebSockets) }
            val rude = tokenFor("RudeLeft")
            val pat = tokenFor("Pat")
            client.page(rude) {
                val host = this
                assertEquals(emptyList(), await("CHAT_HISTORY")!!.lines(), "a new server: nothing kept yet")
                client.page(pat) {
                    await("CHAT_HISTORY")
                    host.await("PRESENCE_JOINED")
                    host.say("""{"type":"CHAT","text":"anyone up for a game?"}""")
                    first = await("CHAT")!!.str("messageId")!!
                    host.say("""{"type":"CHAT","text":"two minutes"}""")
                    val second = await("CHAT")!!.str("messageId")!!
                    say("""{"type":"REACT","lineId":"$first","emoji":"👍","on":true}""")
                    host.await("REACTION")
                    host.say("""{"type":"CHAT_EDIT","lineId":"$second","text":"five minutes"}""")
                    val edited = await("CHAT_EDITED")!!
                    assertEquals(second, edited.str("lineId"))
                    assertEquals("five minutes", edited.str("text"))
                    assertTrue(edited.str("editedAt") != null, "an edit says when")
                }
            }
        }
        // A second server on the same database: what a restart or an update is.
        testApplication {
            application { module(config()) }
            val client = createClient { install(ClientWebSockets) }
            client.page(tokenFor("Pat")) {
                val lines = await("CHAT_HISTORY")!!.lines()
                assertEquals(listOf("anyone up for a game?", "five minutes"), lines.map { it.str("text") })
                assertEquals(first, lines[0].str("messageId"))
                assertEquals("RudeLeft", lines[0]["from"]!!.jsonObject.str("displayName"))
                assertEquals(
                    listOf(userId("Pat").toString()),
                    lines[0]["reactions"]!!.jsonObject["👍"]!!.jsonArray.map { it.jsonPrimitive.content },
                )
                assertNull(lines[0].str("editedAt"), "never edited")
                assertTrue(lines[1].str("editedAt") != null, "the edit is kept")
            }
        }
    }

    /** The owner's number: message 101 deletes the oldest. */
    @Test
    fun `the lobby keeps its last 100 messages`() {
        val chat = DatabaseChat(source())
        val rude = userId("RudeLeft")
        val start = Instant.parse("2026-12-06T20:00:00Z")
        repeat(105) { n ->
            chat.add(StoredLine(UUID.randomUUID(), null, rude, "RudeLeft", "line $n", start.plusSeconds(n.toLong())))
        }
        assertEquals(100, count("SELECT count(*) FROM chat_message WHERE match_id IS NULL"), "100 rows kept")
        val kept = chat.lobby()
        assertEquals(100, kept.size)
        assertEquals("line 5", kept.first().text, "the five oldest went")
        assertEquals("line 104", kept.last().text)
        testApplication {
            application { module(config()) }
            val client = createClient { install(ClientWebSockets) }
            client.page(tokenFor("Pat")) {
                val lines = await("CHAT_HISTORY")!!.lines()
                assertEquals(100, lines.size, "a new page gets the 100")
                assertEquals("line 5", lines.first().str("text"))
            }
        }
    }

    /**
     * Nobody edits somebody else's words (an administrator neither); the
     * author or an administrator deletes; a deleted line's words and its
     * reactions are gone from the database; the admin's delete is recorded
     * without them.
     */
    @Test
    fun `only the author edits, the author or an administrator deletes, and a deleted line's words are gone`() =
        testApplication {
            application { module(config()) }
            val client = createClient { install(ClientWebSockets) }
            val rude = tokenFor("RudeLeft")
            val pat = tokenFor("Pat")
            val sam = tokenFor("Sam")
            client.page(rude) {
                val author = this
                assertNull(await("CHAT_HISTORY")!!.str("moderator"), "a player is not told they moderate")
                client.page(pat) {
                    val other = this
                    other.await("CHAT_HISTORY")
                    author.say("""{"type":"CHAT","text":"my secret plan"}""")
                    val line = other.await("CHAT")!!.str("messageId")!!

                    other.say("""{"type":"CHAT_EDIT","lineId":"$line","text":"hacked"}""")
                    assertEquals("NOT_YOURS", other.await("ERROR")!!.str("errorCode"))
                    other.say("""{"type":"CHAT_DELETE","lineId":"$line"}""")
                    assertEquals("NOT_YOURS", other.await("ERROR")!!.str("errorCode"))
                    other.say("""{"type":"REACT","lineId":"$line","emoji":"😂","on":true}""")
                    author.await("REACTION")
                    assertEquals(1, count("SELECT count(*) FROM chat_reaction"))

                    client.page(sam) {
                        val admin = this
                        assertEquals("true", admin.await("CHAT_HISTORY")!!.str("moderator"), "an admin may delete any")
                        admin.say("""{"type":"CHAT_EDIT","lineId":"$line","text":"admin words"}""")
                        assertEquals("NOT_YOURS", admin.await("ERROR")!!.str("errorCode"), "an admin edits nobody's")
                        assertEquals(
                            "my secret plan",
                            DatabaseChat(source()).line(UUID.fromString(line))!!.text,
                            "the refused edits changed nothing",
                        )
                        admin.say("""{"type":"CHAT_DELETE","lineId":"$line"}""")
                        assertEquals(line, author.await("CHAT_DELETED")!!.str("lineId"))
                        assertEquals(line, other.await("CHAT_DELETED")!!.str("lineId"))
                    }

                    // Gone from the database, not hidden: no words, no reactions.
                    assertEquals(
                        1,
                        count("SELECT count(*) FROM chat_message WHERE text IS NULL AND deleted_at IS NOT NULL"),
                    )
                    assertEquals(0, count("SELECT count(*) FROM chat_message WHERE text LIKE '%secret%'"))
                    assertEquals(0, count("SELECT count(*) FROM chat_reaction"))
                    // Recorded, without the words.
                    assertEquals(
                        1,
                        count(
                            "SELECT count(*) FROM admin_action WHERE action = 'CHAT_MESSAGE_DELETED' " +
                                "AND target = '${emailOf("RudeLeft")}' AND detail LIKE '%$line%'",
                        ),
                    )
                    assertEquals(0, count("SELECT count(*) FROM admin_action WHERE detail LIKE '%secret%'"))

                    // A deleted line cannot be edited back.
                    author.say("""{"type":"CHAT_EDIT","lineId":"$line","text":"back again"}""")
                    assertEquals("MESSAGE_GONE", author.await("ERROR")!!.str("errorCode"))

                    // Your own: deleted, and no admin record for it.
                    author.say("""{"type":"CHAT","text":"oops"}""")
                    val oops = other.await("CHAT")!!.str("messageId")!!
                    author.say("""{"type":"CHAT_DELETE","lineId":"$oops"}""")
                    assertEquals(oops, other.await("CHAT_DELETED")!!.str("lineId"))
                    assertEquals(1, count("SELECT count(*) FROM admin_action WHERE action = 'CHAT_MESSAGE_DELETED'"))
                }
                // A new page: "Message deleted" under the sender's name, nothing more.
                client.page(pat) {
                    val lines = await("CHAT_HISTORY")!!.lines()
                    assertEquals(2, lines.size)
                    for (gone in lines) {
                        assertEquals("true", gone.str("deleted"))
                        assertNull(gone.str("text"))
                        assertNull(gone["reactions"])
                        assertEquals("RudeLeft", gone["from"]!!.jsonObject.str("displayName"))
                    }
                }
            }
        }

    // --- a game ----------------------------------------------------------------

    /**
     * A game's lines go to its two players only, come back to them on a new
     * page, are unknown to everybody else (an administrator not in it too),
     * and are deleted for good once the end screen is over.
     */
    @Test
    fun `a game's chat is its players' only, comes back on a refresh, and is deleted after the end screen`() =
        testApplication {
            application { module(config()) }
            val client = createClient { install(ClientWebSockets) }
            val rude = tokenFor("RudeLeft")
            val pat = tokenFor("Pat")
            val sam = tokenFor("Sam")
            val game = startGame()
            client.page(rude) {
                val host = this
                assertEquals(game.toString(), await("CHAT_HISTORY", scope = "game")!!.str("matchId"))
                client.page(sam) {
                    val admin = this
                    admin.await("CHAT_HISTORY", scope = "game")
                    client.page(pat) {
                        await("CHAT_HISTORY", scope = "game")
                        host.say("""{"type":"CHAT","text":"gl hf","scope":"game"}""")
                        val line = await("CHAT", scope = "game")!!.str("messageId")!!
                        assertNull(admin.await("CHAT", 1_500, scope = "game"), "an outsider heard a game line")

                        // Not seated: as if there were no such line, whatever their role.
                        admin.say("""{"type":"CHAT_DELETE","lineId":"$line"}""")
                        assertEquals("MESSAGE_GONE", admin.await("ERROR")!!.str("errorCode"))
                        admin.say("""{"type":"CHAT_EDIT","lineId":"$line","text":"x"}""")
                        assertEquals("MESSAGE_GONE", admin.await("ERROR")!!.str("errorCode"))
                        admin.say("""{"type":"REACT","lineId":"$line","emoji":"👍","on":true}""")
                        assertNull(host.await("REACTION", 1_500, scope = "game"), "an outsider's reaction landed")
                        assertEquals(0, count("SELECT count(*) FROM chat_reaction"))

                        // A seated player's edit reaches the other seat, as the game's.
                        host.say("""{"type":"CHAT_EDIT","lineId":"$line","text":"gl hf!","scope":"game"}""")
                        assertEquals("gl hf!", await("CHAT_EDITED", scope = "game")!!.str("text"))
                    }
                    // Pat's refresh: the game's chat is back; Sam's new page has none.
                    client.page(pat) {
                        val back = await("CHAT_HISTORY", scope = "game")!!
                        assertEquals(game.toString(), back.str("matchId"))
                        assertEquals(listOf("gl hf!"), back.lines().map { it.str("text") })
                    }
                    client.page(sam) {
                        assertEquals(emptyList(), await("CHAT_HISTORY", scope = "game")!!.lines())
                    }
                    // The lobby never had it.
                    assertEquals(1, count("SELECT count(*) FROM chat_message WHERE match_id IS NOT NULL"))
                    assertEquals(0, count("SELECT count(*) FROM chat_message WHERE match_id IS NULL"))
                }
            }

            // Over: kept through the end screen, then deleted by the sweep.
            val records = MatchRecords(source())
            records.recordEnded(game, GameOutcome(GameOutcome.DRAW, null, 3), Instant.now())
            val chat = DatabaseChat(source())
            assertEquals(0, chat.sweep(), "on the end screen it is kept")
            client.page(pat) {
                assertEquals(1, await("CHAT_HISTORY", scope = "game")!!.lines().size, "the end screen still has it")
            }
            source().connection.use {
                it.createStatement().executeUpdate(
                    "UPDATE match SET started_at = now() - interval '50 minutes', " +
                        "ended_at = now() - interval '31 minutes'",
                )
            }
            assertEquals(1, chat.sweep(), "half an hour on, deleted")
            assertEquals(0, count("SELECT count(*) FROM chat_message"))
            client.page(pat) {
                assertEquals(emptyList(), await("CHAT_HISTORY", scope = "game")!!.lines())
            }
        }

    /** A refused delete of a line that does not exist says it is gone, and changes nothing. */
    @Test
    fun `a line nobody has cannot be edited or deleted`() =
        testApplication {
            application { module(config()) }
            val client = createClient { install(ClientWebSockets) }
            client.page(tokenFor("Sam")) {
                await("CHAT_HISTORY")
                say("""{"type":"CHAT_DELETE","lineId":"${UUID.randomUUID()}"}""")
                assertEquals("MESSAGE_GONE", await("ERROR")!!.str("errorCode"))
                say("""{"type":"CHAT_EDIT","lineId":"not-an-id","text":"x"}""")
                assertEquals("MESSAGE_GONE", await("ERROR")!!.str("errorCode"))
                assertFalse(count("SELECT count(*) FROM admin_action") > 0, "nothing to record")
            }
        }

    // --- a game for the chat: RudeLeft and Pat, launched as the app does -------

    private fun startGame(): UUID {
        val rooms = RoomService(source(), DeckAuthorization(source()))
        val host = userId("RudeLeft")
        val guest = userId("Pat")
        val deckId = insertDeck(host)
        DeckSharing(source(), DeckAuthorization(source())).share(deckId, host, guest)
        val room = (rooms.create(host) as RoomResult.Ok).room
        check(rooms.join(room.roomId, guest) is RoomResult.Ok)
        for (user in listOf(host, guest)) check(rooms.selectDeck(room.roomId, user, deckId) is RoomResult.Ok)
        for (user in listOf(host, guest)) check(rooms.setReady(room.roomId, user, true) is RoomResult.Ok)
        val anyDeckIsLegal = DeckPreflight { DeckCheck(DeckVerdict.VALID, "") }
        val setups = MatchSetupService(source(), DeckAuthorization(source()), anyDeckIsLegal)
        val prepared = assertIs<PrepareResult.Prepared>(setups.prepare(room.roomId, host))
        val launched =
            assertIs<LaunchResult.Launched>(
                MatchLauncher(
                    source(),
                    DeckAuthorization(source()),
                ).launch(UUID.fromString(prepared.setup.setupId), host),
            )
        MatchRecords(source()).recordRunning(launched.match.matchId, Instant.now())
        return launched.match.matchId
    }

    private fun insertDeck(ownerId: UUID): UUID {
        val deckId = UUID.randomUUID()
        source().connection.use { connection ->
            connection
                .prepareStatement(
                    """
                    INSERT INTO imported_deck
                        (deck_id, display_name, source_filename, package_sha256,
                         total_cards, distinct_cards, import_schema_version, owner_user_id)
                    VALUES (?, 'Mono Red', 'test.zip', ?, 60, 15, 1, ?)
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
}
