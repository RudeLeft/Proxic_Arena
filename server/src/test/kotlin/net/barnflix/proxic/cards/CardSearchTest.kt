package net.barnflix.proxic.cards

import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.client.statement.HttpResponse
import io.ktor.client.statement.bodyAsText
import io.ktor.client.statement.readRawBytes
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import io.ktor.server.testing.ApplicationTestBuilder
import io.ktor.server.testing.testApplication
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import net.barnflix.proxic.BuildInfo
import net.barnflix.proxic.Database
import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.ServerConfig
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.auth.Accounts
import net.barnflix.proxic.auth.CSRF_COOKIE
import net.barnflix.proxic.auth.CSRF_HEADER
import net.barnflix.proxic.auth.Role
import net.barnflix.proxic.auth.SESSION_COOKIE
import net.barnflix.proxic.createUser
import net.barnflix.proxic.deck.DeckRules
import net.barnflix.proxic.emailOf
import net.barnflix.proxic.module
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.testcontainers.DockerClientFactory
import java.io.ByteArrayOutputStream
import java.io.File
import java.time.Instant
import java.util.zip.GZIPInputStream
import java.util.zip.GZIPOutputStream
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotEquals
import kotlin.test.assertTrue

/**
 * Spec 0273 (P13-04) -- the Deck Builder's search file: what it carries, that
 * it is made once per card list update with the update in its address, the
 * engine's playable names, and its routes (administrators only).
 */
class CardSearchTest {
    private val pool = CardFixtures.text("deck-rules-pool.json")

    /** The slice as the list keeps it, with the set-wide crossover mark the load adds. */
    private val printings: List<SearchPrinting> by lazy {
        val rows = CardFixtures.cards.map(CardRow::from)
        val crossover = rows.filter { it.crossoverMark }.map { it.setCode }.toSet()
        rows.map { SearchPrinting.of(it, it.setCode in crossover) }
    }

    /** The catalogs as the update keeps them: Scryfall's, and the rules' supertypes. */
    private val catalogs: Map<String, List<String>> by lazy {
        CardFixtures.catalogs +
            (CardListStore.SUPERTYPES to ComprehensiveRules.supertypes(CardFixtures.text("rules.txt")).values)
    }

    private fun names() = playableNames(Json.parseToJsonElement(pool).jsonObject)

    private fun unzip(bytes: ByteArray) = GZIPInputStream(bytes.inputStream()).use { it.readBytes() }.decodeToString()

    private fun fileOf(id: String = "test"): String =
        unzip(searchFile(id, "2026-10-02", printings, catalogs, names()::contains))

    @Test
    fun `the engine's name key is the Windows Deck Builder's`() {
        assertEquals("anduril_flame_of_the_west", cardKey("Andúril, Flame of the West"))
        assertEquals("akki_lavarunner", cardKey("Akki Lavarunner // Tok-Tok, Volcano Born"))
        assertEquals("urzas_saga", cardKey("Urza’s Saga"))
        assertEquals(
            setOf("anduril_flame_of_the_west", "akki_lavarunner", "tok_tok_volcano_born", "azorius_charm"),
            names(),
        )
    }

    @Test
    fun `the file carries every printing once, each card once, in the Windows app's name order`() {
        val file = Json.parseToJsonElement(fileOf()).jsonObject
        val p = file.getValue("printings").jsonObject
        val cards = file.getValue("cards").jsonObject
        val ids = p.getValue("id").jsonArray.map { it.jsonPrimitive.content }
        assertEquals(CardFixtures.cards.size, ids.size)
        assertEquals(ids.size, ids.toSet().size)
        val names = cards.getValue("name").jsonArray.map { it.jsonPrimitive.content }
        // The same card in several printings is written once.
        assertTrue(names.size < ids.size, "${names.size} cards for ${ids.size} printings")
        val order = p.getValue("card").jsonArray.map { names[it.jsonPrimitive.int] }
        val folded = order.map { n -> n.map { if (it in 'A'..'Z') it.lowercaseChar() else it }.joinToString("") }
        assertEquals(folded.sorted(), folded, "printings in name order, A-Z folded")
        // Only the columns the search reads: no pictures, no artist, no legalities.
        assertFalse(fileOf().contains("cards.scryfall.io"))
        assertFalse(cards.containsKey("legalities"))
        // Every catalog, as kept.
        assertEquals(catalogs.keys, file.getValue("catalogs").jsonObject.keys)
    }

    @Test
    fun `a card is playable when the engine names it or its front face`() {
        val file = Json.parseToJsonElement(fileOf()).jsonObject
        val cards = file.getValue("cards").jsonObject
        val names = cards.getValue("name").jsonArray.map { it.jsonPrimitive.content }
        val playable = cards.getValue("playable").jsonArray.map { it.jsonPrimitive.int == 1 }
        val yes =
            names.indices
                .filter { playable[it] }
                .map { names[it] }
                .toSet()
        assertEquals(
            setOf("Andúril, Flame of the West", "Akki Lavarunner // Tok-Tok, Volcano Born", "Azorius Charm"),
            yes,
        )
    }

    /**
     * The file the page's tests read (frontend/src/search/testdata/search-file.json.gz) is
     * this builder's, so the engine's tests run on what the server sends. Remade with
     * PROXIC_WRITE_SEARCH_FIXTURE=1.
     */
    @Test
    fun `the page's test file is what the server makes from the test cards`() {
        val fixture = File("../frontend/src/search/testdata/search-file.json.gz")
        val made = fileOf()
        if (System.getenv("PROXIC_WRITE_SEARCH_FIXTURE") == "1") {
            val out = ByteArrayOutputStream()
            GZIPOutputStream(out).use { it.write(made.toByteArray()) }
            fixture.writeBytes(out.toByteArray())
        }
        assertEquals(made, unzip(fixture.readBytes()), "remake it with PROXIC_WRITE_SEARCH_FIXTURE=1")
    }

    // -- over HTTP, with a real PostgreSQL -----------------------------------

    private val dataRoot = File("build/test-card-search")
    private val password = "a perfectly fine passphrase"

    private fun withServer(test: suspend ApplicationTestBuilder.(FreshDatabase) -> Unit) {
        assumeTrue(
            runCatching { DockerClientFactory.instance().isDockerAvailable }.getOrDefault(false),
            "SKIPPED: Docker is not available (ADR 0001)",
        )
        val database = TestPostgres.fresh()
        try {
            val config =
                ServerConfig(
                    host = "0.0.0.0",
                    port = 0,
                    databaseUrl = database.jdbcUrl,
                    forgeWorkerJar = null,
                    dataRoot = dataRoot.path,
                    secureCookies = false,
                    sessionSecretValue = "test-only-session-secret-0123456789abcdef",
                    databasePasswordValue = database.password,
                    databaseUserValue = database.username,
                )
            Database.connect(config)!!.use { db ->
                db.migrate()
                Accounts(db.dataSource()).apply {
                    createUser("Ada", password, Role.ADMIN)
                    createUser("Pat", password, Role.PLAYER)
                }
            }
            // A pool already kept for this Forge, so no worker is needed (as DeviceLinkApiTest).
            dataRoot.deleteRecursively()
            File(dataRoot, "deck-rules").mkdirs()
            File(dataRoot, "deck-rules/pool-r${DeckRules.POOL_REVISION}-${BuildInfo.FORGE_COMMIT}.json").writeText(pool)
            testApplication {
                application { module(config) }
                test(database)
            }
        } finally {
            database.stop()
        }
    }

    private fun loadList(
        database: FreshDatabase,
        date: String,
        at: Instant,
    ) {
        val store =
            CardListStore(
                org.postgresql.ds.PGSimpleDataSource().apply {
                    setURL(database.jdbcUrl)
                    user = database.username
                    password = database.password
                },
            )
        val spare = store.emptySpare()
        store.load(spare, CardFixtures.cards.asSequence().map(CardRow::from))
        store.saveCatalogs(spare, catalogs)
        store.switchTo(spare, date, null, 1_000, at)
    }

    private suspend fun ApplicationTestBuilder.signIn(name: String): String {
        val response =
            client.post("/api/auth/login") {
                contentType(ContentType.Application.Json)
                setBody("""{"email":"${emailOf(name)}","password":"$password"}""")
            }

        fun cookie(key: String) =
            response.headers
                .getAll(HttpHeaders.SetCookie)!!
                .first { it.startsWith("$key=") }
                .substringAfter("=")
                .substringBefore(";")
        return "$SESSION_COOKIE=${cookie(SESSION_COOKIE)}; $CSRF_COOKIE=${cookie(CSRF_COOKIE)}"
    }

    private suspend fun ApplicationTestBuilder.ask(
        path: String,
        cookies: String?,
    ): HttpResponse =
        client.get(path) {
            cookies?.let { header(HttpHeaders.Cookie, it) }
            header(HttpHeaders.AcceptEncoding, "gzip")
        }

    private suspend fun ApplicationTestBuilder.named(
        cookies: String,
        name: String,
    ): HttpResponse =
        client.get("/api/cards/named") {
            url.parameters.append("name", name)
            header(HttpHeaders.Cookie, cookies)
        }

    private suspend fun ApplicationTestBuilder.printings(
        cookies: String,
        name: String,
    ): HttpResponse =
        client.get("/api/cards/printings") {
            url.parameters.append("name", name)
            header(HttpHeaders.Cookie, cookies)
        }

    private suspend fun ApplicationTestBuilder.paste(
        cookies: String,
        text: String,
    ): HttpResponse =
        client.post("/api/cards/lines") {
            header(HttpHeaders.Cookie, cookies)
            header(CSRF_HEADER, cookies.substringAfter("$CSRF_COOKIE="))
            contentType(ContentType.Application.Json)
            setBody(Json.encodeToString(PastedList.serializer(), PastedList(text)))
        }

    private fun address(body: String): String =
        Json
            .parseToJsonElement(body)
            .jsonObject["file"]!!
            .jsonPrimitive.content

    @Test
    fun `the file is made once per list, its address changes with the list, and only administrators get it`() =
        withServer { database ->
            val ada = signIn("Ada")
            val pat = signIn("Pat")
            assertEquals(HttpStatusCode.NotFound, ask("/api/cards/search", ada).status, "no list yet")

            loadList(database, "2026-10-02", Instant.parse("2026-12-24T04:00:00Z"))
            assertEquals(HttpStatusCode.Unauthorized, ask("/api/cards/search", null).status)
            assertEquals(HttpStatusCode.Forbidden, ask("/api/cards/search", pat).status)
            val first = ask("/api/cards/search", ada)
            assertEquals(HttpStatusCode.OK, first.status, first.bodyAsText())
            val where = address(first.bodyAsText())
            assertEquals(HttpStatusCode.Forbidden, ask(where, pat).status)

            val served = ask(where, ada)
            assertEquals(HttpStatusCode.OK, served.status)
            // Gzipped once (never twice), kept by the browser until the next list.
            assertEquals(listOf("gzip"), served.headers.getAll(HttpHeaders.ContentEncoding))
            assertEquals("private, max-age=31536000, immutable", served.headers[HttpHeaders.CacheControl])
            val text = unzip(served.readRawBytes())
            // Spec 0274: the address also says the file's size unzipped (the page's "how much has arrived").
            assertEquals(
                text.toByteArray().size.toLong(),
                Json
                    .parseToJsonElement(first.bodyAsText())
                    .jsonObject["unpacked"]!!
                    .jsonPrimitive.content
                    .toLong(),
            )
            val body = Json.parseToJsonElement(text).jsonObject
            assertEquals(
                CardFixtures.cards.size,
                body
                    .getValue("printings")
                    .jsonObject
                    .getValue("id")
                    .jsonArray.size,
            )
            // From the database, the same file the builder makes from the cards themselves.
            val expected = fileOf(body.getValue("id").jsonPrimitive.content)
            val at = expected.indices.firstOrNull { it >= text.length || expected[it] != text[it] } ?: expected.length
            assertEquals(expected.length, text.length, "differs at $at: ${text.drop(at - 80).take(200)}")
            assertTrue(at == expected.length, "differs at $at: ${text.drop(at - 80).take(200)}")

            // Made once: asked again, the same bytes (the same object kept), the same address.
            assertEquals(where, address(ask("/api/cards/search", ada).bodyAsText()))

            // A new list: a new address; the old one is not served any more.
            loadList(database, "2026-10-03", Instant.parse("2026-12-25T04:00:00Z"))
            val next = address(ask("/api/cards/search", ada).bodyAsText())
            assertNotEquals(where, next)
            assertEquals(HttpStatusCode.NotFound, ask(where, ada).status)
            assertEquals(HttpStatusCode.OK, ask(next, ada).status)
        }

    @Test
    fun `the exact look-ups find every printing of a name, and read a pasted list's lines as the Windows app does`() =
        withServer { database ->
            loadList(database, "2026-10-02", Instant.parse("2026-12-24T04:00:00Z"))
            val ada = signIn("Ada")
            val pat = signIn("Pat")
            assertEquals(HttpStatusCode.Forbidden, named(pat, "Island").status)
            val islands = Json.parseToJsonElement(named(ada, "island").bodyAsText()).jsonArray
            // A-Z case ignored; every language and set.
            assertEquals(12, islands.size)
            assertEquals(
                "hbg",
                islands
                    .first()
                    .jsonObject["set"]!!
                    .jsonPrimitive.content,
                "newest first",
            )
            val named = Json.parseToJsonElement(named(ada, "AZORIUS CHARM").bodyAsText()).jsonArray
            assertEquals(listOf("pio"), named.map { it.jsonObject["set"]!!.jsonPrimitive.content })
            // Accents are not folded in an exact name (SQLite's NOCASE folds A-Z only).
            assertEquals("[]", named(ada, "Anduril, Flame of the West").bodyAsText())

            assertEquals(HttpStatusCode.Forbidden, paste(pat, "1 Island").status)
            val read =
                paste(
                    ada,
                    """
                    // Mono blue (casual)
                    Creatures (24)
                    4 Island
                    1 Island (PTK) 169
                    2x Island [CMA]
                    1 Akki Lavarunner
                    0 Island
                    1 Azorius Charm
                    1 Azorius Charm (PIO) 205
                    Sideboard
                    3 Island (ZZZ) 1
                    1 Not A Card
                    Maybeboard
                    1 Island
                    """.trimIndent(),
                )
            assertEquals(HttpStatusCode.OK, read.status, read.bodyAsText())
            val list = Json.parseToJsonElement(read.bodyAsText()).jsonObject
            val lines =
                list["lines"]!!.jsonArray.map {
                    val o = it.jsonObject
                    val printing = o["printing"]!!.jsonObject
                    listOf(
                        o["quantity"]!!.jsonPrimitive.content,
                        o["board"]!!.jsonPrimitive.content,
                        printing["set"]!!.jsonPrimitive.content,
                        printing["number"]!!.jsonPrimitive.content,
                    ).joinToString(" ")
                }
            assertEquals(
                listOf(
                    // The newest main-release paper printing.
                    "4 main eld 255",
                    // The printing the line names, then the set's.
                    "1 main ptk 169",
                    "2 main cma 293",
                    // A two-faced card by its front face.
                    "1 main chk 153",
                    "1 main pio 205",
                    // A set the list lacks: the line as a name.
                    "3 side eld 255",
                ),
                lines,
            )
            // Spec 0274 -- the printings window: every printing of the exact name, newest first, with its facts.
            assertEquals(HttpStatusCode.Forbidden, printings(pat, "Island").status)
            assertEquals(HttpStatusCode.NotFound, printings(ada, "Not A Card").status)
            val window = Json.parseToJsonElement(printings(ada, "island").bodyAsText()).jsonObject
            assertEquals("Island", window["name"]!!.jsonPrimitive.content)
            val shown = window["printings"]!!.jsonArray.map { it.jsonObject }
            val ids = { list: List<JsonObject> -> list.map { it["id"]!!.jsonPrimitive.content }.sorted() }
            assertEquals(ids(islands.map { it.jsonObject }), ids(shown), "the same printings")
            val released = shown.mapNotNull { it["released"]?.jsonPrimitive?.contentOrNull }
            assertEquals(released.sortedDescending(), released)
            assertTrue(shown.all { it["artist"]!!.jsonPrimitive.content.isNotEmpty() && "hasPicture" in it })
            // A two-faced card's second face has its own picture: Flip shows it.
            val cleric =
                Json.parseToJsonElement(printings(ada, "Skyclave Cleric // Skyclave Basilica").bodyAsText())
            assertTrue(
                cleric.jsonObject["printings"]!!.jsonArray.all {
                    it.jsonObject["backFace"]!!.jsonPrimitive.content == "true"
                },
            )
            assertTrue(shown.none { it["backFace"]!!.jsonPrimitive.content == "true" })

            // An untagged name needs a paper printing (Azorius Charm is Arena-only here); a heading is not a card.
            assertEquals(
                listOf("Azorius Charm", "Not A Card"),
                list["notFound"]!!.jsonArray.map { it.jsonPrimitive.content },
            )
        }
}
