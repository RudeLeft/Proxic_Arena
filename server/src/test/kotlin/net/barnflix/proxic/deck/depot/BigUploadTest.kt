package net.barnflix.proxic.deck.depot

import io.ktor.client.request.HttpRequestBuilder
import io.ktor.client.request.header
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.client.statement.HttpResponse
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.content.OutgoingContent
import io.ktor.http.contentType
import io.ktor.server.testing.ApplicationTestBuilder
import io.ktor.server.testing.testApplication
import io.ktor.utils.io.ByteWriteChannel
import io.ktor.utils.io.writeFully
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
import net.barnflix.proxic.deck.pack.PackageLimits
import net.barnflix.proxic.emailOf
import net.barnflix.proxic.module
import net.barnflix.proxic.start.ServerConfig
import net.barnflix.proxic.web.Limits
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.testcontainers.DockerClientFactory
import java.io.File
import java.util.Random
import java.util.zip.Deflater
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/**
 * Spec 0130 step 4 -- a deck package between 50 and 150 MB reaches the
 * import route whole.
 *
 * Ktor 3 caps one multipart part at 50 MiB unless the call says otherwise
 * (`formFieldLimit`); Ktor 2 had no cap. Our own limits are the route's
 * body limit (150 MiB, `Limits.bodyLimitFor`, every byte counted, spec
 * 0118) and `PackageLimits.MAX_ARCHIVE_BYTES`. Without `formFieldLimit`
 * in `handleImport`, a 105 MiB package is a 500 here (RUN 2026-12-01).
 *
 * No Forge here: the package's deck list is 40 cards, which Arena refuses
 * itself (`DECK_NOT_LEGAL`) after the package has been opened and its
 * deck list read -- an answer that needs the whole file, since a zip's
 * table of contents is at its end. The real acceptance, with Forge, is
 * the stack-B upload in spec 0130's As built.
 */
class BigUploadTest {
    private var container: FreshDatabase? = null
    private val password = "a perfectly fine passphrase"
    private val dataRoot = File("build/test-big-upload")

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
        dataRoot.deleteRecursively()
        dataRoot.mkdirs()
    }

    @AfterTest
    fun stop() {
        container?.stop()
        dataRoot.deleteRecursively()
    }

    private fun config() =
        ServerConfig(
            host = "0.0.0.0",
            port = 0,
            databaseUrl = container!!.jdbcUrl,
            forgeWorkerJar = null,
            dataRoot = dataRoot.path,
            secureCookies = false,
            sessionSecretValue = "test-only-session-secret-0123456789abcdef",
            databasePasswordValue = container!!.password,
            databaseUserValue = container!!.username,
        )

    private class Signed(
        val token: String,
        val csrf: String,
    )

    private fun HttpResponse.cookie(name: String): String =
        headers
            .getAll(HttpHeaders.SetCookie)!!
            .first { it.startsWith("$name=") }
            .substringAfter("=")
            .substringBefore(";")

    private suspend fun ApplicationTestBuilder.signIn(): Signed {
        val response =
            client.post("/api/auth/login") {
                contentType(ContentType.Application.Json)
                setBody("""{"email":"${emailOf("Pat")}","password":"$password"}""")
            }
        assertEquals(HttpStatusCode.OK, response.status, response.bodyAsText())
        return Signed(response.cookie(SESSION_COOKIE), response.cookie(CSRF_COOKIE))
    }

    private fun HttpRequestBuilder.authed(who: Signed) {
        header(HttpHeaders.Cookie, "$SESSION_COOKIE=${who.token}; $CSRF_COOKIE=${who.csrf}")
        header(CSRF_HEADER, who.csrf)
    }

    private suspend fun HttpResponse.field(name: String): String? =
        runCatching {
            Json
                .parseToJsonElement(bodyAsText())
                .jsonObject[name]
                ?.jsonPrimitive
                ?.content
        }.getOrNull()

    /** A real package: a 40-card deck list and [pictures] pictures of [pictureBytes] each, stored as they are. */
    private fun bigPackage(
        pictures: Int,
        pictureBytes: Int,
    ): File {
        val file = File(dataRoot, "big-package.zip")
        val noise = ByteArray(pictureBytes).also { Random(130_4L).nextBytes(it) }
        ZipOutputStream(file.outputStream().buffered()).use { zip ->
            zip.setLevel(Deflater.NO_COMPRESSION)
            zip.putNextEntry(ZipEntry("Big_Upload.txt"))
            zip.write("// Big_Upload\n\n40 Forest\n".toByteArray())
            zip.closeEntry()
            repeat(pictures) { n ->
                zip.putNextEntry(ZipEntry("real_cards/Picture $n.webp"))
                zip.write(noise)
                zip.closeEntry()
            }
        }
        return file
    }

    @Test
    fun `a deck package between 50 and 150 MB reaches the import route whole`() =
        testApplication {
            application { module(config()) }
            val pat = signIn()
            // 7 x 15 MiB: over Ktor 3's 50 MiB part cap, under every limit of ours
            // (each picture under PackageLimits.MAX_ENTRY_BYTES, 16 MiB).
            val upload = bigPackage(pictures = 7, pictureBytes = 15 * 1024 * 1024)
            assertTrue(upload.length() in 100L * 1024 * 1024..PackageLimits.MAX_ARCHIVE_BYTES, "${upload.length()}")

            val response =
                client.post("/api/decks/import") {
                    authed(pat)
                    // As a browser sends it: the length declared.
                    setBody(MultipartUpload(upload, declared = true))
                }
            val text = response.bodyAsText()
            // Opened, its deck list read and judged: Arena's own refusal of a
            // 40-card deck, not a 500 (Ktor's part cap) or a 413 (our limits).
            assertEquals(HttpStatusCode.UnprocessableEntity, response.status, text)
            assertEquals("DECK_NOT_LEGAL", response.field("errorCode"), text)
        }

    @Test
    fun `a package over 150 MB is still refused in today's words, every byte counted`() =
        testApplication {
            application { module(config()) }
            val pat = signIn()
            val limit = Limits.bodyLimitFor("/api/decks/import")
            assertEquals(PackageLimits.MAX_ARCHIVE_BYTES, limit)
            // Chunked (no declared length): only the count can stop it, and it
            // passes through Ktor 3's multipart reader on the way.
            val response =
                client.post("/api/decks/import") {
                    authed(pat)
                    setBody(MultipartUpload(null, declared = false, junkBytes = limit + 1024 * 1024))
                }
            val text = response.bodyAsText()
            assertEquals(HttpStatusCode.PayloadTooLarge, response.status, text)
            assertEquals("BODY_TOO_LARGE", response.field("errorCode"), text)
            assertTrue(text.contains("\"That was too much to send at once.\""), text)
        }
}

/**
 * One file sent as the import form's `package` part, read from [file] (or
 * [junkBytes] of filler) a piece at a time: never held whole in memory.
 */
private class MultipartUpload(
    private val file: File?,
    declared: Boolean,
    private val junkBytes: Long = 0,
) : OutgoingContent.WriteChannelContent() {
    private val boundary = "proxic-0130-step-4"
    private val head =
        (
            "--$boundary\r\n" +
                "Content-Disposition: form-data; name=\"package\"; filename=\"big-package.zip\"\r\n" +
                "Content-Type: application/zip\r\n\r\n"
        ).toByteArray()
    private val tail = "\r\n--$boundary--\r\n".toByteArray()
    private val size = file?.length() ?: junkBytes

    override val contentType: ContentType = ContentType.MultiPart.FormData.withParameter("boundary", boundary)
    override val contentLength: Long? = if (declared) head.size + size + tail.size else null

    override suspend fun writeTo(channel: ByteWriteChannel) {
        channel.writeFully(head)
        val piece = ByteArray(PIECE_BYTES)
        if (file != null) {
            file.inputStream().use { input ->
                while (true) {
                    val read = input.read(piece)
                    if (read < 0) break
                    channel.writeFully(piece, 0, read)
                }
            }
        } else {
            var left = junkBytes
            while (left > 0) {
                val n = minOf(left, piece.size.toLong()).toInt()
                channel.writeFully(piece, 0, n)
                left -= n
            }
        }
        channel.writeFully(tail)
        channel.flush()
    }

    private companion object {
        const val PIECE_BYTES = 64 * 1024
    }
}
