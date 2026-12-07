package net.barnflix.proxic.deck

import io.ktor.client.request.forms.MultiPartFormDataContent
import io.ktor.client.request.forms.formData
import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.client.statement.HttpResponse
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.Headers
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
import net.barnflix.proxic.auth.CSRF_COOKIE
import net.barnflix.proxic.auth.CSRF_HEADER
import net.barnflix.proxic.auth.Role
import net.barnflix.proxic.auth.SESSION_COOKIE
import net.barnflix.proxic.createUser
import net.barnflix.proxic.emailOf
import net.barnflix.proxic.findByName
import net.barnflix.proxic.module
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.testcontainers.DockerClientFactory
import java.awt.image.BufferedImage
import java.io.ByteArrayOutputStream
import java.io.File
import java.util.UUID
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream
import javax.imageio.ImageIO
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

/**
 * §4.140, §4.6 — a client cannot name the owner of a deck it uploads.
 *
 * The import route reads the owner from the session and never from the
 * request, so these fields are ignored rather than rejected. Either
 * satisfies §4.140; what must NOT happen is a deck landing in Pat's
 * library because the uploader said so.
 *
 * The package is a legal one (basics and Lightning Bolt with generated
 * pictures, as DeckBuilderApiTest builds), so the import succeeds and the
 * only question left is whose deck it is. Until 2026-12-07 this test lived
 * in DeckDepotApiTest and sent 16 zero bytes, which were refused as not a
 * package whoever the owner was: it could not fail. A real import needs the
 * real worker and Forge's resources, which CI provides (ci.yml, "Take the
 * Forge worker and resources from the image").
 */
class DeckUploadOwnerTest {
    private val workerJar = File("../forge-worker/target/forge-worker-0.1.0.jar")
    private val resRoot = File("../spikes/forge-phase0a/forge-upstream/forge-gui/res")
    private val password = "a perfectly fine passphrase"

    private var container: FreshDatabase? = null
    private lateinit var dataRoot: File

    @BeforeTest
    fun start() {
        assumeTrue(
            runCatching { DockerClientFactory.instance().isDockerAvailable }.getOrDefault(false),
            "SKIPPED: Docker is not available (ADR 0001)",
        )
        assumeTrue(workerJar.isFile, "SKIPPED: build the worker first")
        assumeTrue(resRoot.isDirectory, "SKIPPED: no Forge resource checkout")
        container = TestPostgres.fresh()
        dataRoot = File("build/test-upload-owner-${System.currentTimeMillis()}")
        database().use { db ->
            val accounts = Accounts(db.dataSource())
            accounts.createUser("RudeLeft", password, Role.PLAYER)
            accounts.createUser("Pat", password, Role.PLAYER)
        }
    }

    @AfterTest
    fun stop() {
        container?.stop()
        if (::dataRoot.isInitialized) dataRoot.deleteRecursively()
    }

    private fun config() =
        ServerConfig(
            host = "0.0.0.0",
            port = 0,
            databaseUrl = container!!.jdbcUrl,
            forgeWorkerJar = workerJar.path,
            dataRoot = dataRoot.path,
            forgeResRoot = resRoot.path,
            secureCookies = false,
            databasePasswordValue = container!!.password,
            databaseUserValue = container!!.username,
        )

    private fun database(): Database = Database.connect(config())!!.also { it.migrate() }

    private fun userId(name: String): UUID = database().use { Accounts(it.dataSource()).findByName(name)!!.userId }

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

        fun cookie(cookieName: String) =
            response.headers
                .getAll(HttpHeaders.SetCookie)!!
                .first { it.startsWith("$cookieName=") }
                .substringAfter("=")
                .substringBefore(";")
        return Session(cookie(SESSION_COOKIE), cookie(CSRF_COOKIE))
    }

    private suspend fun ApplicationTestBuilder.library(session: Session): String =
        client.get("/api/decks") { header(HttpHeaders.Cookie, "$SESSION_COOKIE=${session.token}") }.bodyAsText()

    /** 56 Mountain and 4 Lightning Bolt, each with a generated picture. */
    private fun legalPackage(): ByteArray {
        fun picture(rgb: Int): ByteArray {
            val image = BufferedImage(60, 84, BufferedImage.TYPE_INT_RGB)
            for (x in 0 until 60) for (y in 0 until 84) image.setRGB(x, y, rgb)
            return ByteArrayOutputStream().also { ImageIO.write(image, "png", it) }.toByteArray()
        }
        val entries =
            mapOf(
                // By name only: a made-up set would be a printing Arena refuses.
                "Planted Deck.txt" to "// Planted Deck (constructed)\n\n56 Mountain\n4 Lightning Bolt\n".toByteArray(),
                "real_cards/Mountain [CI].png" to picture(0x8a3b2a),
                "real_cards/Lightning Bolt [CI].png" to picture(0xd9a441),
            )
        return ByteArrayOutputStream()
            .also { bytes ->
                ZipOutputStream(bytes).use { out ->
                    for ((name, content) in entries) {
                        out.putNextEntry(ZipEntry(name))
                        out.write(content)
                        out.closeEntry()
                    }
                }
            }.toByteArray()
    }

    private suspend fun ApplicationTestBuilder.upload(
        by: Session,
        claimedOwner: UUID,
    ): HttpResponse =
        client.post("/api/decks/import") {
            header(HttpHeaders.Cookie, "$SESSION_COOKIE=${by.token}; $CSRF_COOKIE=${by.csrf}")
            header(CSRF_HEADER, by.csrf)
            setBody(
                MultiPartFormDataContent(
                    formData {
                        append("owner_user_id", claimedOwner.toString())
                        append("ownerUserId", claimedOwner.toString())
                        append(
                            "package",
                            legalPackage(),
                            Headers.build { append(HttpHeaders.ContentDisposition, "filename=\"Planted_Deck.zip\"") },
                        )
                    },
                ),
            )
        }

    @Test
    fun `a client cannot choose the owner of a deck it uploads`() =
        testApplication {
            application { module(config()) }
            val uploader = signIn("RudeLeft")

            val response = upload(uploader, claimedOwner = userId("Pat"))

            // The import is accepted: the package is real.
            assertEquals(HttpStatusCode.Created, response.status, response.bodyAsText())
            val deckId = Regex("\"deckId\":\"([^\"]+)\"").find(response.bodyAsText())!!.groupValues[1]
            // It is the uploader's, in the database and in the libraries.
            database().use { db ->
                db.dataSource().connection.use { connection ->
                    connection.prepareStatement("SELECT owner_user_id FROM imported_deck WHERE deck_id = ?").use {
                        it.setObject(1, UUID.fromString(deckId))
                        it.executeQuery().use { rows ->
                            assertTrue(rows.next(), "the imported deck is not in the database")
                            assertEquals(userId("RudeLeft"), rows.getObject(1, UUID::class.java))
                        }
                    }
                }
            }
            assertTrue(library(uploader).contains(deckId), "the uploader lost the deck")
            assertFalse(library(signIn("Pat")).contains(deckId), "a deck was planted in another user's library")
        }
}
