package net.barnflix.proxic.deck

import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.client.statement.readRawBytes
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import io.ktor.server.testing.ApplicationTestBuilder
import io.ktor.server.testing.testApplication
import net.barnflix.proxic.Database
import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.ServerConfig
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.auth.Accounts
import net.barnflix.proxic.auth.Role
import net.barnflix.proxic.auth.SESSION_COOKIE
import net.barnflix.proxic.createUser
import net.barnflix.proxic.emailOf
import net.barnflix.proxic.findByName
import net.barnflix.proxic.module
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.slf4j.LoggerFactory
import org.testcontainers.DockerClientFactory
import java.awt.image.BufferedImage
import java.io.File
import java.util.UUID
import javax.imageio.ImageIO
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertContentEquals
import kotlin.test.assertEquals

/**
 * Spec 0161, F-0161-A with a real PostgreSQL: the server's job
 * ([WebpOnly.forServer]) reads which pictures are art crops (an art crop with
 * no WebP copy is made at 80, a card picture at 90) and writes each converted
 * picture's new size to `art_asset.byte_size`; afterwards every address of
 * both pictures answers 200 as `image/webp`, the bytes of the WebP kept.
 */
class WebpOnlyRoutesTest {
    private var container: FreshDatabase? = null
    private val password = "a perfectly fine passphrase"
    private val card = "d".repeat(64)
    private val crop = "e".repeat(64)
    private val root = File("build/test-webp-only-${UUID.randomUUID()}")

    @BeforeTest
    fun start() {
        assumeTrue(
            runCatching { DockerClientFactory.instance().isDockerAvailable }.getOrDefault(false),
            "SKIPPED: Docker is not available (ADR 0001)",
        )
        container = TestPostgres.fresh()
        Database.connect(config())!!.use { database ->
            database.migrate()
            Accounts(database.dataSource()).createUser("Pat", password, Role.PLAYER)
        }
    }

    @AfterTest
    fun stop() {
        container?.stop()
        root.deleteRecursively()
    }

    private fun config() =
        ServerConfig(
            host = "0.0.0.0",
            port = 0,
            databaseUrl = container!!.jdbcUrl,
            forgeWorkerJar = null,
            dataRoot = root.path,
            secureCookies = false,
            databasePasswordValue = container!!.password,
            databaseUserValue = container!!.username,
        )

    /** Pat's deck: a Mountain wearing [card], with [crop] as its art crop; both rows 1 byte. */
    private fun deck(database: Database): UUID {
        val deckId = UUID.randomUUID()
        val owner = Accounts(database.dataSource()).findByName("Pat")!!.userId
        database.dataSource().connection.use { connection ->
            connection
                .prepareStatement(
                    """
                    INSERT INTO imported_deck
                        (deck_id, display_name, source_filename, package_sha256, total_cards,
                         distinct_cards, import_schema_version, owner_user_id)
                    VALUES (?, 'Old pictures', 'Old.zip', ?, 60, 1, 1, ?)
                    """.trimIndent(),
                ).use {
                    it.setObject(1, deckId)
                    it.setString(2, "a".repeat(64))
                    it.setObject(3, owner)
                    it.executeUpdate()
                }
            for (sha in listOf(card, crop)) {
                connection.prepareStatement("INSERT INTO art_asset (content_sha256, byte_size) VALUES (?, 1)").use {
                    it.setString(1, sha)
                    it.executeUpdate()
                }
            }
            connection
                .prepareStatement(
                    """
                    INSERT INTO deck_entry (deck_id, line_number, quantity, card_name, source_text,
                                            resolution_status, art_sha256)
                    VALUES (?, 1, 60, 'Mountain', '60 Mountain', 'RESOLVED', ?)
                    """.trimIndent(),
                ).use {
                    it.setObject(1, deckId)
                    it.setString(2, card)
                    it.executeUpdate()
                }
            connection
                .prepareStatement(
                    "INSERT INTO deck_crop_art (deck_id, face_name, art_sha256) VALUES (?, 'mountain', ?)",
                ).use {
                    it.setObject(1, deckId)
                    it.setString(2, crop)
                    it.executeUpdate()
                }
        }
        return deckId
    }

    private fun sizes(database: Database): Map<String, Long> =
        database.dataSource().connection.use { connection ->
            connection.prepareStatement("SELECT content_sha256, byte_size FROM art_asset").use { statement ->
                statement.executeQuery().use { rows ->
                    buildMap { while (rows.next()) put(rows.getString(1), rows.getLong(2)) }
                }
            }
        }

    private fun put(
        folder: String,
        sha: String,
        extension: String,
        write: (File) -> Unit,
    ) = File(root, "art/$folder/${sha.substring(0, 2)}/$sha.$extension").also {
        it.parentFile.mkdirs()
        write(it)
    }

    private suspend fun ApplicationTestBuilder.signIn(): String {
        val response =
            client.post("/api/auth/login") {
                contentType(ContentType.Application.Json)
                setBody("""{"email":"${emailOf("Pat")}","password":"$password"}""")
            }
        return response.headers
            .getAll(HttpHeaders.SetCookie)!!
            .first { it.startsWith("$SESSION_COOKIE=") }
            .substringAfter("=")
            .substringBefore(";")
    }

    @Test
    fun `F-0161-A the job updates the sizes, knows the art crops, and every address then answers WebP`() {
        val image = BufferedImage(300, 420, BufferedImage.TYPE_INT_RGB)
        // As 1.88 left them: a PNG card picture with its WebP-80 copies; a JPEG
        // art crop whose close-up was no lighter and whose table copy is a JPEG.
        put("original", card, "png") { ImageIO.write(image, "png", it) }
        put("display", card, "webp") { it.writeBytes(webpBytes0161(300, 420, 700)) }
        put("zoom", card, "webp") { it.writeBytes(webpBytes0161(300, 420, 1_500)) }
        put("original", crop, "jpg") { ZoomCopy.write(BufferedImage(250, 180, BufferedImage.TYPE_INT_RGB), it) }
        put("display", crop, "jpg") { ZoomCopy.write(BufferedImage(250, 180, BufferedImage.TYPE_INT_RGB), it) }
        put("zoom", crop, PictureCopies.NO_WEBP) { it.createNewFile() }
        val encoder = StandInEncoder0161()
        val store = ArtStore(root, encoder, StandInDecoder0161())

        val deckId =
            Database.connect(config())!!.use { database ->
                val deckId = deck(database)
                val report =
                    WebpOnly
                        .forServer(
                            store,
                            database.dataSource(),
                            LoggerFactory.getLogger(WebpOnlyRoutesTest::class.java),
                        ).run()
                assertEquals(2, report.encoded)
                assertEquals(listOf(90, 80), encoder.qualities.take(2), "the card at 90, the art crop at 80")
                assertEquals(
                    mapOf(card to store.originalPath(card).length(), crop to store.originalPath(crop).length()),
                    sizes(database),
                )
                deckId
            }

        testApplication {
            application { module(config()) }
            val pat = signIn()
            for (sha in listOf(card, crop)) {
                for (address in listOf("/api/pictures/$sha", "/api/decks/$deckId/assets/$sha")) {
                    for (size in listOf("", "?size=full")) {
                        val answer = client.get("$address$size") { header(HttpHeaders.Cookie, "$SESSION_COOKIE=$pat") }
                        assertEquals(HttpStatusCode.OK, answer.status, "$address$size")
                        assertEquals("image/webp", answer.headers[HttpHeaders.ContentType], "$address$size")
                        val file = store.fileFor(sha, closeUp = size.isNotEmpty())!!
                        assertEquals("webp", file.extension)
                        assertContentEquals(file.readBytes(), answer.readRawBytes(), "$address$size")
                    }
                }
            }
        }
    }
}
