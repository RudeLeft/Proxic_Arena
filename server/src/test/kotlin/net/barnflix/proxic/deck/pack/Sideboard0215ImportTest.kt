package net.barnflix.proxic.deck.pack

import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.auth.accounts.Accounts
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.base.Database
import net.barnflix.proxic.createUser
import net.barnflix.proxic.deck.check.CardResolver
import net.barnflix.proxic.deck.check.SIDEBOARD_LEFT_OUT
import net.barnflix.proxic.deck.pictures.TestWebp
import net.barnflix.proxic.deck.pictures.dwebpHere
import net.barnflix.proxic.findByName
import net.barnflix.proxic.start.ServerConfig
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.testcontainers.DockerClientFactory
import java.io.File
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertIs
import kotlin.test.assertTrue

/**
 * Spec 0215 (Phase 12 Decision 90) -- a deck with a sideboard, through the
 * real importer, the real worker and a real PostgreSQL migrated to V049:
 * a sideboard something uses is stored as SIDEBOARD lines (the deck's count
 * unchanged); one nothing uses is left out -- no lines, no pictures -- and
 * the sender is told "Sideboard left out: nothing in this deck uses it."
 */
class Sideboard0215ImportTest {
    private val workerJar = File("../forge-worker/target/forge-worker-0.1.0.jar")
    private val resRoot =
        listOfNotNull(
            File("../spikes/forge-phase0a/forge-upstream/forge-gui/res"),
            System.getenv("FORGE_RES")?.let(::File),
        ).firstOrNull { it.isDirectory }

    private var container: FreshDatabase? = null
    private var database: Database? = null
    private lateinit var dataRoot: File
    private lateinit var importer: DeckImporter
    private lateinit var owner: java.util.UUID

    @BeforeTest
    fun start() {
        assumeTrue(
            runCatching { DockerClientFactory.instance().isDockerAvailable }.getOrDefault(false),
            "SKIPPED: Docker is not available (ADR 0001)",
        )
        assumeTrue(workerJar.isFile, "SKIPPED: build the worker first")
        assumeTrue(resRoot != null, "SKIPPED: no Forge resource checkout")
        container = TestPostgres.fresh()
        dataRoot = File("build/test-sideboard-${System.currentTimeMillis()}")
        val config =
            ServerConfig(
                host = "0.0.0.0",
                port = 0,
                databaseUrl = container!!.jdbcUrl,
                forgeWorkerJar = workerJar.path,
                dataRoot = dataRoot.path,
                forgeResRoot = resRoot!!.path,
                databasePasswordValue = container!!.password,
                databaseUserValue = container!!.username,
            )
        database = Database.connect(config)!!.also { it.migrate() }
        importer = DeckImporter(config, database!!.dataSource(), CardResolver(config))
        val accounts =
            Accounts(database!!.dataSource())
        accounts.createUser("RudeLeft", "a perfectly fine passphrase", Role.PLAYER)
        owner = accounts.findByName("RudeLeft")!!.userId
    }

    @AfterTest
    fun stop() {
        database?.close()
        container?.stop()
        if (::dataRoot.isInitialized) dataRoot.deleteRecursively()
    }

    private fun zipOf(
        name: String,
        vararg members: Pair<String, ByteArray>,
    ): File {
        val file = File(dataRoot, name).apply { parentFile.mkdirs() }
        ZipOutputStream(file.outputStream()).use { out ->
            for ((member, bytes) in members) {
                out.putNextEntry(ZipEntry(member))
                out.write(bytes)
                out.closeEntry()
            }
        }
        return file
    }

    private fun sections(): List<Pair<String, String>> =
        database!!.dataSource().connection.use { connection ->
            connection
                .createStatement()
                .executeQuery("SELECT card_name, section FROM deck_entry ORDER BY line_number")
                .use { rows -> buildList { while (rows.next()) add(rows.getString(1) to rows.getString(2)) } }
        }

    private fun count(sql: String): Int =
        database!!.dataSource().connection.use { connection ->
            connection.createStatement().executeQuery(sql).use {
                it.next()
                it.getInt(1)
            }
        }

    @Test
    fun `F-0215-M a sideboard a wish uses is kept as SIDEBOARD lines`() {
        val deck = "// Wish\n\n56 Mountain [FRA:287]\n4 Burning Wish\n// Sideboard\n1 Lava Axe\n2 Flame Slash\n"
        val result = importer.import(zipOf("wish.zip", "Deck.txt" to deck.toByteArray()), "wish.zip", owner)
        val imported = assertIs<ImportResult.Imported>(result, "got $result")
        assertEquals(60, imported.totalCards, "the sideboard is not counted in the deck")
        assertEquals(3, imported.sideboardCards)
        assertEquals(emptyList(), imported.notes)
        assertEquals(
            listOf(
                "Mountain" to "MAIN",
                "Burning Wish" to "MAIN",
                "Lava Axe" to "SIDEBOARD",
                "Flame Slash" to "SIDEBOARD",
            ),
            sections(),
        )
    }

    @Test
    fun `F-0215-N a sideboard a companion uses is kept`() {
        val deck = "// Lurrus\n\n60 Plains\n// Sideboard\n1 Lurrus of the Dream-Den\n"
        val result = importer.import(zipOf("lurrus.zip", "Deck.txt" to deck.toByteArray()), "lurrus.zip", owner)
        val imported = assertIs<ImportResult.Imported>(result, "got $result")
        assertEquals(1, imported.sideboardCards)
        assertTrue(sections().contains("Lurrus of the Dream-Den" to "SIDEBOARD"))
    }

    @Test
    fun `F-0215-O a sideboard nothing uses is left out, its rules not checked, and the sender told`() {
        // 16 cards, five Shocks across both: never refused, since nothing uses it.
        val deck = "// Plain\n\n56 Mountain\n4 Shock\n// Sideboard\n4 Lava Axe\n4 Opt\n4 Duress\n4 Shock\n"
        val result = importer.import(zipOf("plain.zip", "Deck.txt" to deck.toByteArray()), "plain.zip", owner)
        val imported = assertIs<ImportResult.Imported>(result, "got $result")
        assertEquals(0, imported.sideboardCards)
        assertEquals(listOf("Sideboard left out: nothing in this deck uses it."), imported.notes)
        assertTrue(sections().none { it.second == "SIDEBOARD" }, sections().toString())
        assertEquals(2, count("SELECT count(*) FROM deck_entry"))
    }

    @Test
    fun `F-0215-P a kept sideboard still keeps the rules`() {
        val deck = "// Big\n\n56 Mountain\n4 Burning Wish\n// Sideboard\n4 Lava Axe\n4 Opt\n4 Duress\n4 Shock\n"
        val result = importer.import(zipOf("big.zip", "Deck.txt" to deck.toByteArray()), "big.zip", owner)
        val refused = assertIs<ImportResult.Rejected>(result, "got $result")
        assertTrue(refused.problems.any { it.contains("at most 15 cards") }, refused.problems.toString())
    }

    @Test
    fun `F-0215-Q a left-out sideboard's pictures are not kept`() {
        assumeTrue(dwebpHere, "SKIPPED: dwebp is not installed here (CI's server-tests job installs it)")
        val picture = TestWebp.solid(60, 84, 0x884422)
        val other = TestWebp.solid(60, 84, 0x224488)
        val deck = "// Pics\n\n60 Mountain\n// Sideboard\n1 Lava Axe\n"
        val result =
            importer.import(
                zipOf(
                    "pics.zip",
                    "Deck.txt" to deck.toByteArray(),
                    "real_cards/Mountain.webp" to picture,
                    "real_cards/Lava Axe.webp" to other,
                ),
                "pics.zip",
                owner,
            )
        val imported = assertIs<ImportResult.Imported>(result, "got $result")
        assertEquals(listOf(SIDEBOARD_LEFT_OUT), imported.notes)
        assertEquals(1, count("SELECT count(*) FROM art_asset"), "only the Mountain's picture")
    }
}
