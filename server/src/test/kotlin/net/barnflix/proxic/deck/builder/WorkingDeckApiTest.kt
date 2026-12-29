package net.barnflix.proxic.deck.builder

import io.ktor.client.request.delete
import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.request.patch
import io.ktor.client.request.post
import io.ktor.client.request.put
import io.ktor.client.request.setBody
import io.ktor.client.statement.HttpResponse
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import io.ktor.http.isSuccess
import io.ktor.server.testing.ApplicationTestBuilder
import io.ktor.server.testing.testApplication
import kotlinx.serialization.json.Json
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
import net.barnflix.proxic.deck.DeckAuthorization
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
import kotlin.test.assertFalse
import kotlin.test.assertTrue

/**
 * The working-deck routes through the real server: every signed-in
 * player since Gate A (the owner's choice), another player can neither read, save nor delete your
 * working deck, a working deck is never in Deck Depot's lists, a room's pick
 * or a share, two tabs' saves, a taken name's offer, and Edit.
 */
class WorkingDeckApiTest {
    private var container: FreshDatabase? = null
    private val password = "a perfectly fine passphrase"

    @BeforeTest
    fun start() {
        assumeTrue(
            runCatching { DockerClientFactory.instance().isDockerAvailable }.getOrDefault(false),
            "SKIPPED: Docker is not available (ADR 0001)",
        )
        container = TestPostgres.fresh()
        database().use { db ->
            val accounts = Accounts(db.dataSource())
            accounts.createUser("RudeLeft", password, Role.ADMIN)
            accounts.createUser("Sam", password, Role.PLAYER)
            accounts.createUser("Pat", password, Role.PLAYER)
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
            dataRoot = "build/test-working-api",
            secureCookies = false,
            databasePasswordValue = container!!.password,
            databaseUserValue = container!!.username,
        )

    private fun database(): Database = Database.connect(config())!!.also { it.migrate() }

    private fun userId(name: String): UUID = database().use { Accounts(it.dataSource()).findByName(name)!!.userId }

    private fun sql(statement: String) =
        database().use { db ->
            db.dataSource().connection.use { c ->
                c.createStatement().use {
                    it.execute(statement)
                }
            }
        }

    private fun depotDeck(
        name: String,
        owner: String,
    ): UUID {
        val id = UUID.randomUUID()
        sql(
            """
            INSERT INTO imported_deck (deck_id, display_name, source_filename, package_sha256, total_cards,
                                       distinct_cards, import_schema_version, owner_user_id)
            VALUES ('$id', '$name', 'x.zip', '${"%064x".format(
                id.mostSignificantBits and Long.MAX_VALUE,
            )}', 60, 1, 1, '${userId(owner)}');
            INSERT INTO deck_entry (deck_id, line_number, quantity, card_name, set_code, collector_number, source_text,
                                    resolution_status)
            VALUES ('$id', 1, 60, 'Mountain', 'M10', '242', '60 Mountain [M10:242]', 'RESOLVED');
            """.trimIndent(),
        )
        return id
    }

    private class Session(
        val token: String,
        val csrf: String,
    )

    private suspend fun ApplicationTestBuilder.signIn(name: String): Session {
        val response =
            client.post("/api/auth/login") {
                contentType(ContentType.Application.Json)
                setBody("""{"email":"${emailOf(name)}","password":"$password"}""")
            }

        fun cookie(c: String) =
            response.headers
                .getAll(HttpHeaders.SetCookie)!!
                .first { it.startsWith("$c=") }
                .substringAfter("=")
                .substringBefore(";")
        return Session(cookie(SESSION_COOKIE), cookie(CSRF_COOKIE))
    }

    private suspend fun ApplicationTestBuilder.call(
        s: Session,
        method: String,
        path: String,
        body: String? = null,
    ): HttpResponse {
        val setup: io.ktor.client.request.HttpRequestBuilder.() -> Unit = {
            header(HttpHeaders.Cookie, "$SESSION_COOKIE=${s.token}; $CSRF_COOKIE=${s.csrf}")
            header(CSRF_HEADER, s.csrf)
            if (body != null) {
                contentType(ContentType.Application.Json)
                setBody(body)
            }
        }
        return when (method) {
            "GET" -> client.get(path, setup)
            "POST" -> client.post(path, setup)
            "PUT" -> client.put(path, setup)
            "PATCH" -> client.patch(path, setup)
            else -> client.delete(path, setup)
        }
    }

    private fun field(
        response: String,
        name: String,
    ) = Json
        .parseToJsonElement(response)
        .jsonObject[name]!!
        .jsonPrimitive.content

    @Test
    fun `every signed-in player reaches the Deck Builder, and Edit, since Gate A`() =
        testApplication {
            val deck = depotDeck("Red Burn", "Pat")
            application { module(config()) }
            assertEquals(HttpStatusCode.Unauthorized, client.get("/api/working-decks").status)
            val pat = signIn("Pat")
            val made = call(pat, "POST", "/api/working-decks")
            assertTrue(made.status.isSuccess(), made.bodyAsText())
            val id = field(made.bodyAsText(), "workingDeckId")
            assertTrue(call(pat, "GET", "/api/working-decks").bodyAsText().contains(id))
            assertEquals(HttpStatusCode.OK, call(pat, "GET", "/api/working-decks/$id").status)
            assertTrue(call(pat, "POST", "/api/decks/$deck/edit").status.isSuccess())
        }

    @Test
    fun `another player can neither read, save, rename nor delete your working deck`() =
        testApplication {
            application { module(config()) }
            val me = signIn("RudeLeft")
            val id = field(call(me, "POST", "/api/working-decks").bodyAsText(), "workingDeckId")
            val sam = signIn("Sam")
            assertEquals(HttpStatusCode.NotFound, call(sam, "GET", "/api/working-decks/$id").status)
            assertEquals(
                HttpStatusCode.NotFound,
                call(sam, "PUT", "/api/working-decks/$id/lines", """{"revision":1,"lines":[]}""").status,
            )
            assertEquals(
                HttpStatusCode.NotFound,
                call(sam, "PUT", "/api/working-decks/$id/name", """{"displayName":"Mine"}""").status,
            )
            assertEquals(HttpStatusCode.NotFound, call(sam, "DELETE", "/api/working-decks/$id").status)
            assertEquals(HttpStatusCode.NotFound, call(sam, "POST", "/api/working-decks/$id/copy").status)
            assertEquals(
                HttpStatusCode.NotFound,
                call(sam, "PUT", "/api/working-decks/$id/format", """{"format":null}""").status,
            )
            val token = """{"cardName":"Goblin","setCode":"M20","collectorNumber":"1","quantity":1}"""
            assertEquals(HttpStatusCode.NotFound, call(sam, "PUT", "/api/working-decks/$id/token", token).status)
            assertEquals(HttpStatusCode.NotFound, call(sam, "POST", "/api/working-decks/$id/put", "{}").status)
            call(sam, "PUT", "/api/working-decks/tabs", """{"decks":["$id"]}""")
            assertFalse(
                call(me, "GET", "/api/working-decks").bodyAsText().contains("\"tab\":1"),
                "Sam opened no tab of mine",
            )
            // The open tabs, over the web.
            assertEquals(
                HttpStatusCode.NoContent,
                call(me, "PUT", "/api/working-decks/tabs", """{"decks":["$id"]}""").status,
            )
            assertTrue(call(me, "GET", "/api/working-decks").bodyAsText().contains("\"tab\":1"))
            assertEquals(
                HttpStatusCode.BadRequest,
                call(me, "PUT", "/api/working-decks/tabs", """{"decks":["x"]}""").status,
            )
            assertFalse(call(sam, "GET", "/api/working-decks").bodyAsText().contains(id))
            assertEquals(HttpStatusCode.OK, call(me, "GET", "/api/working-decks/$id").status, "still there")
        }

    @Test
    fun `the List's columns are kept for the player alone, and only columns there are`() =
        testApplication {
            application { module(config()) }
            val me = signIn("RudeLeft")
            val sam = signIn("Sam")
            val path = "/api/working-decks/columns"
            val none = """{"columns":[]}"""
            assertEquals(none, call(me, "GET", path).bodyAsText())
            val mine = """{"columns":[{"column":"name","width":300},{"column":"rules","width":400}]}"""
            assertEquals(HttpStatusCode.NoContent, call(me, "PUT", path, mine).status)
            assertEquals(mine, call(me, "GET", path).bodyAsText())
            assertEquals(none, call(sam, "GET", path).bodyAsText())
            for (wrong in listOf(
                """[{"column":"cost","width":100}]""",
                """[{"column":"name","width":100},{"column":"name","width":100}]""",
                """[{"column":"name","width":100},{"column":"price","width":100}]""",
                """[{"column":"name","width":5}]""",
            )) {
                assertEquals(HttpStatusCode.BadRequest, call(me, "PUT", path, """{"columns":$wrong}""").status, wrong)
            }
            assertEquals(mine, call(me, "GET", path).bodyAsText())
            assertEquals(HttpStatusCode.NoContent, call(me, "PUT", path, none).status)
            assertEquals(none, call(me, "GET", path).bodyAsText())
            val texts = call(me, "POST", "/api/working-decks/rules-texts", """{"ids":["${UUID.randomUUID()}"]}""")
            assertEquals("""{"texts":{}}""", texts.bodyAsText())
        }

    @Test
    fun `a deck keeps the format it is built for, a copy has it too, and only its owner sets it`() =
        testApplication {
            application { module(config()) }
            val me = signIn("RudeLeft")
            val id = field(call(me, "POST", "/api/working-decks").bodyAsText(), "workingDeckId")
            val path = "/api/working-decks/$id"
            val commander = """"format":{"key":"duel","name":"Duel Commander"}"""
            assertFalse(call(me, "GET", path).bodyAsText().contains("\"format\":{"), "none to begin with")
            assertEquals(HttpStatusCode.NoContent, call(me, "PUT", "$path/format", """{"format":"duel"}""").status)
            assertTrue(call(me, "GET", path).bodyAsText().contains(commander))
            assertTrue(call(me, "POST", "$path/copy").bodyAsText().contains(commander))
            assertEquals(HttpStatusCode.BadRequest, call(me, "PUT", "$path/format", """{"format":"a b"}""").status)
            assertEquals(
                HttpStatusCode.NotFound,
                call(signIn("Sam"), "PUT", "$path/format", """{"format":"modern"}""").status,
            )
            val checked = call(me, "POST", "/api/working-decks/check", """{"lines":[],"format":"duel"}""").bodyAsText()
            assertTrue(checked.contains("The deck has 0 cards. Duel Commander needs exactly 100"), checked)
            assertEquals(HttpStatusCode.NoContent, call(me, "PUT", "$path/format", """{"format":null}""").status)
            assertFalse(call(me, "GET", path).bodyAsText().contains("\"format\":{"))
        }

    @Test
    fun `a working deck is never in Deck Depot, a room's pick or a share`() =
        testApplication {
            application { module(config()) }
            val me = signIn("RudeLeft")
            val id = field(call(me, "POST", "/api/working-decks").bodyAsText(), "workingDeckId")
            call(me, "PUT", "/api/working-decks/$id/name", """{"displayName":"Hidden Goblins"}""")
            assertFalse(call(me, "GET", "/api/decks").bodyAsText().contains("Hidden Goblins"))
            assertEquals(HttpStatusCode.NotFound, call(me, "GET", "/api/decks/$id").status)
            assertEquals(
                HttpStatusCode.NotFound,
                call(me, "POST", "/api/decks/$id/shares", """{"userId":"${userId("Pat")}"}""").status,
            )
            val usable =
                database().use { database ->
                    val source = database.dataSource()
                    source.connection.use {
                        DeckAuthorization(source).canUseDeck(it, userId("RudeLeft"), UUID.fromString(id))
                    }
                }
            assertFalse(usable, "no room may pick it")
        }

    @Test
    fun `two tabs - an older save is refused and the newer list stays`() =
        testApplication {
            application { module(config()) }
            val me = signIn("RudeLeft")
            val id = field(call(me, "POST", "/api/working-decks").bodyAsText(), "workingDeckId")
            val line = """{"quantity":4,"cardName":"Lightning Bolt","setCode":"M10","collectorNumber":"146"}"""
            val first = call(me, "PUT", "/api/working-decks/$id/lines", """{"revision":1,"lines":[$line]}""")
            assertEquals(HttpStatusCode.OK, first.status, first.bodyAsText())
            assertEquals("2", field(first.bodyAsText(), "revision"))
            val stale = call(me, "PUT", "/api/working-decks/$id/lines", """{"revision":1,"lines":[]}""")
            assertEquals(HttpStatusCode.Conflict, stale.status)
            assertEquals("DECK_CHANGED", field(stale.bodyAsText(), "errorCode"))
            assertTrue(call(me, "GET", "/api/working-decks/$id").bodyAsText().contains("Lightning Bolt"))
            val tooMany =
                call(
                    me,
                    "PUT",
                    "/api/working-decks/$id/lines",
                    """{"revision":2,"lines":[${line.replace("4", "0")}]}""",
                )
            assertEquals(HttpStatusCode.BadRequest, tooMany.status)
        }

    @Test
    fun `a taken name is refused with the next free one offered, and Edit reopens the same working deck`() =
        testApplication {
            val deck = depotDeck("Goblins", "RudeLeft")
            application { module(config()) }
            val me = signIn("RudeLeft")
            val id = field(call(me, "POST", "/api/working-decks").bodyAsText(), "workingDeckId")
            val taken = call(me, "PUT", "/api/working-decks/$id/name", """{"displayName":"Goblins"}""")
            assertEquals(HttpStatusCode.Conflict, taken.status)
            assertEquals("Goblins 2", field(taken.bodyAsText(), "suggestion"))
            assertEquals(
                "You already have a deck called \"Goblins\". Choose another name.",
                field(taken.bodyAsText(), "detail"),
            )

            val edited = field(call(me, "POST", "/api/decks/$deck/edit").bodyAsText(), "workingDeckId")
            assertEquals(edited, field(call(me, "POST", "/api/decks/$deck/edit").bodyAsText(), "workingDeckId"))
            val opened = call(me, "GET", "/api/working-decks/$edited").bodyAsText()
            assertTrue(opened.contains("\"displayName\":\"Goblins\""), opened)
            assertTrue(
                opened.contains("\"setCode\":\"M10\",\"collectorNumber\":\"242\""),
                "its printings come with it: $opened",
            )
            assertTrue(opened.contains("\"changed\":0"), opened)
            // Renaming the Depot deck renames its working deck too: they are one deck to the player.
            val renamed = call(me, "PATCH", "/api/decks/$deck", """{"displayName":"Goblins Mk II"}""")
            assertEquals(HttpStatusCode.OK, renamed.status, renamed.bodyAsText())
            assertTrue(
                call(
                    me,
                    "GET",
                    "/api/working-decks/$edited",
                ).bodyAsText().contains("\"displayName\":\"Goblins Mk II\""),
            )
        }

    @Test
    fun `(CARD-004) proxies only for a signed-in player, from their own deck or one shared with them`() =
        testApplication {
            val mine = depotDeck("Red Burn", "RudeLeft")
            val lent = depotDeck("Lent Burn", "RudeLeft")
            sql(
                "INSERT INTO deck_share (share_id, deck_id, shared_with_user_id, created_by_user_id) " +
                    "VALUES ('${UUID.randomUUID()}', '$lent', '${userId("Sam")}', '${userId("RudeLeft")}')",
            )
            application { module(config()) }
            val signedOut = client.post("/api/print/plan") { contentType(ContentType.Application.Json) }
            assertEquals(HttpStatusCode.Unauthorized, signedOut.status)
            // A player who is not an administrator prints, but never another player's deck.
            val pat = signIn("Pat")
            assertEquals(
                HttpStatusCode.NotFound,
                call(pat, "POST", "/api/print/plan", """{"deckId":"$mine"}""").status,
            )

            val me = signIn("RudeLeft")
            val working = field(call(me, "POST", "/api/working-decks").bodyAsText(), "workingDeckId")
            val own = call(me, "POST", "/api/print/plan", """{"deckId":"$mine"}""")
            assertEquals(HttpStatusCode.OK, own.status)
            assertEquals("Red Burn", field(own.bodyAsText(), "deckName"))
            assertEquals(
                HttpStatusCode.OK,
                call(me, "POST", "/api/print/plan", """{"workingDeckId":"$working"}""").status,
            )

            // The lines the page sends are held to a working deck's own check, or the saved ones print.
            suspend fun printed(set: String): Boolean {
                val lines = """[{"quantity":1,"cardName":"No Such Card","setCode":"$set"}]"""
                val body = """{"workingDeckId":"$working","lines":$lines}"""
                return "No Such Card" in call(me, "POST", "/api/print/plan", body).bodyAsText()
            }
            assertTrue(printed("M10"))
            assertFalse(printed("M".repeat(17)), "a set code too long")
            assertFalse(printed("M\\u0007"), "a control character")

            // Sam: the deck lent to them prints; RudeLeft's own deck and working deck do not.
            val sam = signIn("Sam")
            assertEquals(HttpStatusCode.OK, call(sam, "POST", "/api/print/plan", """{"deckId":"$lent"}""").status)
            assertEquals(HttpStatusCode.NotFound, call(sam, "POST", "/api/print/plan", """{"deckId":"$mine"}""").status)
            assertEquals(
                HttpStatusCode.NotFound,
                call(sam, "POST", "/api/print/plan", """{"workingDeckId":"$working"}""").status,
            )
            assertEquals(HttpStatusCode.NotFound, call(sam, "POST", "/api/print/jobs", """{"deckId":"$mine"}""").status)
            assertEquals(
                HttpStatusCode.NotFound,
                call(
                    sam,
                    "POST",
                    "/api/decks/$mine/printing",
                    """{"cardName":"Mountain","fromSet":"M10","fromNumber":"242",""" +
                        """"setCode":"M11","collectorNumber":"242"}""",
                ).status,
            )
            assertEquals(HttpStatusCode.NotFound, call(sam, "GET", "/api/print/jobs/${UUID.randomUUID()}").status)
        }
}
