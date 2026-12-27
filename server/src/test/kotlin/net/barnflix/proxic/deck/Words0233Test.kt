package net.barnflix.proxic.deck

import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import io.ktor.server.testing.ApplicationTestBuilder
import io.ktor.server.testing.testApplication
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonNull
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
import net.barnflix.proxic.deck.check.CardResolver
import net.barnflix.proxic.deck.check.fakeChecker
import net.barnflix.proxic.deck.depot.DeckCategoryFill
import net.barnflix.proxic.deck.pack.DeckImporter
import net.barnflix.proxic.deck.pack.ImportResult
import net.barnflix.proxic.emailOf
import net.barnflix.proxic.findByName
import net.barnflix.proxic.module
import net.barnflix.proxic.start.ServerConfig
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.slf4j.LoggerFactory
import org.testcontainers.DockerClientFactory
import java.io.File
import java.util.UUID
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertIs
import kotlin.test.assertTrue

/**
 * Spec 0233 (owner 2026-12-18) -- the words the Deck Depot shows when a
 * card's picture fails to load: each deck line carries its card's type line
 * and rules text as Forge answered them (ARCH-001: the engine decides what is
 * playable; the card list is for search only, CARD-001), to the owner and to a player the deck is shared with; a deck
 * imported before V050 is asked once, in the background (DeckCategoryFill).
 */
class Words0233Test {
    private var container: FreshDatabase? = null
    private var database: Database? = null
    private val password = "a perfectly fine passphrase"
    private lateinit var work: File

    @BeforeTest
    fun start() {
        assumeTrue(
            runCatching { DockerClientFactory.instance().isDockerAvailable }.getOrDefault(false),
            "SKIPPED: Docker is not available (ADR 0001)",
        )
        container = TestPostgres.fresh()
        work = File("build/test-words-0233-${System.currentTimeMillis()}").apply { mkdirs() }
        database = Database.connect(config())!!.also { it.migrate() }
        val accounts = Accounts(database!!.dataSource())
        accounts.createUser("RudeLeft", password, Role.PLAYER)
        accounts.createUser("Pat", password, Role.PLAYER)
        accounts.createUser("Sam", password, Role.PLAYER)
    }

    @AfterTest
    fun stop() {
        database?.close()
        container?.stop()
        if (::work.isInitialized) work.deleteRecursively()
    }

    private fun config() =
        ServerConfig(
            host = "0.0.0.0",
            port = 0,
            databaseUrl = container!!.jdbcUrl,
            forgeWorkerJar = null,
            dataRoot = "build/test-words-0233",
            secureCookies = false,
            databasePasswordValue = container!!.password,
            databaseUserValue = container!!.username,
        )

    private fun userId(name: String): UUID = Accounts(database!!.dataSource()).findByName(name)!!.userId

    /** A deck as one imported before V050: two lines, no words, words_checked false. */
    private fun oldDeck(owner: String): UUID {
        val deckId = UUID.randomUUID()
        database!!.dataSource().connection.use { connection ->
            connection
                .prepareStatement(
                    """
                    INSERT INTO imported_deck
                        (deck_id, display_name, source_filename, package_sha256, total_cards,
                         distinct_cards, import_schema_version, owner_user_id, faces_checked, colors)
                    VALUES (?, 'Giants', 'giants.zip', ?, 60, 2, 1, ?, TRUE, 'R')
                    """.trimIndent(),
                ).use {
                    it.setObject(1, deckId)
                    it.setString(2, "%064x".format(java.math.BigInteger(200, java.util.Random())))
                    it.setObject(3, userId(owner))
                    it.executeUpdate()
                }
            for ((line, name) in listOf(1 to "Hill Giant", 2 to "Bonecrusher Giant")) {
                connection
                    .prepareStatement(
                        """
                        INSERT INTO deck_entry
                            (deck_id, line_number, quantity, card_name, source_text,
                             resolution_status, card_category)
                        VALUES (?, ?, 30, ?, ?, 'RESOLVED', 'CREATURE')
                        """.trimIndent(),
                    ).use {
                        it.setObject(1, deckId)
                        it.setInt(2, line)
                        it.setString(3, name)
                        it.setString(4, "30 $name")
                        it.executeUpdate()
                    }
            }
        }
        return deckId
    }

    private fun share(
        deckId: UUID,
        with: String,
    ) {
        database!!.dataSource().connection.use { connection ->
            connection
                .prepareStatement(
                    "INSERT INTO deck_share (share_id, deck_id, shared_with_user_id, created_by_user_id) " +
                        "VALUES (?, ?, ?, ?)",
                ).use {
                    it.setObject(1, UUID.randomUUID())
                    it.setObject(2, deckId)
                    it.setObject(3, userId(with))
                    it.setObject(4, userId("RudeLeft"))
                    it.executeUpdate()
                }
        }
    }

    private fun fill(script: String = "words") {
        val jar = File(work, "worker.jar").apply { writeText("not a jar: the stand-in checker is started instead") }
        val resolver = CardResolver(config().copy(forgeWorkerJar = jar.path), fakeChecker(File(work, "state"), script))
        DeckCategoryFill(database!!.dataSource(), resolver, LoggerFactory.getLogger("test")).fillAll()
    }

    private fun stored(deckId: UUID): List<Triple<String, String?, String?>> =
        database!!.dataSource().connection.use { connection ->
            connection
                .prepareStatement(
                    "SELECT card_name, type_line, rules_text FROM deck_entry WHERE deck_id = ? ORDER BY line_number",
                ).use { statement ->
                    statement.setObject(1, deckId)
                    statement.executeQuery().use { rows ->
                        buildList {
                            while (rows.next()) {
                                add(
                                    Triple(rows.getString(1), rows.getString(2), rows.getString(3)),
                                )
                            }
                        }
                    }
                }
        }

    private fun sql(statement: String) =
        database!!.dataSource().connection.use { c -> c.createStatement().use { it.execute(statement) } }

    private fun colors(): List<String?> =
        database!!.dataSource().connection.use { c ->
            c.createStatement().use { s ->
                s.executeQuery("SELECT colors FROM imported_deck ORDER BY colors").use { rows ->
                    buildList { while (rows.next()) add(rows.getString(1)) }
                }
            }
        }

    @Test
    fun `an old deck whose cards have no group does not keep the next one from being sorted`() {
        val decks = listOf(oldDeck("RudeLeft"), oldDeck("Pat"))
        fill("nogroup,words")
        assertEquals(1, decks.count { wordsChecked(it) }, "one could not be sorted, the other was")
    }

    @Test
    fun `an engine that does not answer is not asked about the next deck`() {
        repeat(2) { oldDeck("RudeLeft") }
        fill("exit,exit,words")
        assertEquals("2", File(work, "state").readText(), "the first deck, and once more")
    }

    @Test
    fun `an old deck's sideboard does not colour it`() {
        oldDeck("RudeLeft")
        sql("UPDATE deck_entry SET section = 'SIDEBOARD' WHERE line_number = 2")
        sql("UPDATE imported_deck SET colors = NULL")
        fill("firstred")
        assertEquals(listOf<String?>("R"), colors())
    }

    private fun wordsChecked(deckId: UUID): Boolean =
        database!!.dataSource().connection.use { connection ->
            connection.prepareStatement("SELECT words_checked FROM imported_deck WHERE deck_id = ?").use {
                it.setObject(1, deckId)
                it.executeQuery().use { rows ->
                    rows.next()
                    rows.getBoolean(1)
                }
            }
        }

    @Test
    fun `F-0233-S1 a deck imported before the words is asked once and keeps Forge's words`() {
        val deckId = oldDeck("RudeLeft")
        assertEquals(false, wordsChecked(deckId), "a deck from before V050 has not been asked")
        assertEquals(listOf(Triple("Hill Giant", null, null), Triple("Bonecrusher Giant", null, null)), stored(deckId))
        fill()
        assertEquals(
            listOf(
                Triple("Hill Giant", "Creature - Giant", "Hill Giant's first line.\nIts second line."),
                Triple("Bonecrusher Giant", "Creature - Giant", "Bonecrusher Giant's first line.\nIts second line."),
            ),
            stored(deckId),
        )
        assertTrue(wordsChecked(deckId), "asked once: the next start finds nothing to fill")
    }

    private suspend fun ApplicationTestBuilder.deckAs(
        name: String,
        deckId: UUID,
    ): Pair<HttpStatusCode, String> {
        val login =
            client.post("/api/auth/login") {
                contentType(ContentType.Application.Json)
                setBody("""{"email":"${emailOf(name)}","password":"$password"}""")
            }
        val token =
            login.headers
                .getAll(HttpHeaders.SetCookie)!!
                .first { it.startsWith("$SESSION_COOKIE=") }
                .substringAfter("=")
                .substringBefore(";")
        val response = client.get("/api/decks/$deckId") { header(HttpHeaders.Cookie, "$SESSION_COOKIE=$token") }
        return response.status to response.bodyAsText()
    }

    @Test
    fun `F-0233-S2 the deck's cards carry their type line and rules text, to the owner and a shared player only`() {
        val deckId = oldDeck("RudeLeft")
        fill()
        share(deckId, "Pat")
        testApplication {
            application { module(config()) }
            for (viewer in listOf("RudeLeft", "Pat")) {
                val (status, body) = deckAs(viewer, deckId)
                assertEquals(HttpStatusCode.OK, status, viewer)
                val entries = Json.parseToJsonElement(body).jsonObject["entries"]!!.jsonArray
                val giant =
                    entries
                        .first { it.jsonObject["cardName"]!!.jsonPrimitive.content == "Bonecrusher Giant" }
                        .jsonObject
                assertEquals("Creature - Giant", giant["typeLine"]!!.jsonPrimitive.content, viewer)
                assertEquals(
                    "Bonecrusher Giant's first line.\nIts second line.",
                    giant["rulesText"]!!.jsonPrimitive.content,
                    viewer,
                )
            }
            // A player the deck is not shared with sees nothing of it, words included.
            val (status, body) = deckAs("Sam", deckId)
            assertTrue(status == HttpStatusCode.NotFound || status == HttpStatusCode.Forbidden, "Sam got $status")
            assertTrue("first line" !in body, "no words to a stranger")
        }
    }

    @Test
    fun `F-0233-S4 an import keeps Forge's words with each line, through the real worker`() {
        val workerJar = File("../forge-worker/target/forge-worker-0.1.0.jar")
        val resRoot =
            listOfNotNull(
                File("../spikes/forge-phase0a/forge-upstream/forge-gui/res"),
                System.getenv("FORGE_RES")?.let(::File),
            ).firstOrNull { it.isDirectory }
        assumeTrue(workerJar.isFile, "SKIPPED: build the worker first")
        assumeTrue(resRoot != null, "SKIPPED: no Forge resource checkout")
        val config = config().copy(forgeWorkerJar = workerJar.path, forgeResRoot = resRoot!!.path, dataRoot = work.path)
        val importer = DeckImporter(config, database!!.dataSource(), CardResolver(config))
        val zip = File(work, "giants.zip")
        java.util.zip.ZipOutputStream(zip.outputStream()).use { out ->
            out.putNextEntry(java.util.zip.ZipEntry("Deck.txt"))
            out.write("// Giants\n\n52 Mountain\n4 Bonecrusher Giant\n4 Hill Giant\n".toByteArray())
            out.closeEntry()
        }
        val result = importer.import(zip, "giants.zip", userId("RudeLeft"))
        val imported = assertIs<ImportResult.Imported>(result, "got $result")
        val deckId = imported.deckId
        assertTrue(wordsChecked(deckId), "a new deck is asked at import: the fill has nothing to do")
        val words = stored(deckId).associateBy { it.first }
        assertEquals("Creature - Giant", words["Bonecrusher Giant"]!!.second)
        assertTrue(words["Bonecrusher Giant"]!!.third!!.endsWith("Stomp deals 2 damage to any target."))
        assertEquals(Triple("Hill Giant", "Creature - Giant", null), words["Hill Giant"])
        assertTrue(words["Mountain"]!!.second!!.contains("Land"), words["Mountain"].toString())
    }

    @Test
    fun `F-0233-S3 a deck not yet asked sends no words, never made-up ones`() {
        val deckId = oldDeck("RudeLeft")
        testApplication {
            application { module(config()) }
            val (_, body) = deckAs("RudeLeft", deckId)
            val entries = Json.parseToJsonElement(body).jsonObject["entries"]!!.jsonArray
            for (entry in entries) {
                assertEquals(JsonNull, entry.jsonObject["typeLine"])
                assertEquals(JsonNull, entry.jsonObject["rulesText"])
            }
        }
    }
}
