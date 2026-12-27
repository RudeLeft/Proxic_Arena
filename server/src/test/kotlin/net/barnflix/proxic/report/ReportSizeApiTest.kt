package net.barnflix.proxic.report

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
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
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
import net.barnflix.proxic.module
import net.barnflix.proxic.start.ServerConfig
import net.barnflix.proxic.web.Limits
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.testcontainers.DockerClientFactory
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/**
 * Owner 2026-12-06 (by prompt): a report's picture may be up to 10 MB,
 * and the server reads every report the page lets a player send, so a
 * bigger picture gets the report's own words, never a 413. Against the
 * real module and routes (the body limit included).
 */
class ReportSizeApiTest {
    private var container: FreshDatabase? = null
    private val password = "a perfectly fine passphrase"

    @BeforeTest
    fun start() {
        assumeTrue(
            runCatching { DockerClientFactory.instance().isDockerAvailable }.getOrDefault(false),
            "SKIPPED: Docker is not available (ADR 0001)",
        )
        java.io.File("build/test-report-size/bug-reports").deleteRecursively()
        container = TestPostgres.fresh()
        Database.connect(config())!!.also { it.migrate() }.use { db ->
            val accounts = Accounts(db.dataSource())
            accounts.createUser("RudeLeft", password, Role.ADMIN)
            accounts.createUser("Pat", password, Role.PLAYER)
        }
    }

    @AfterTest
    fun stop() {
        container?.stop()
    }

    private fun config() =
        ServerConfig(
            host = "0.0.0.0",
            port = 0,
            databaseUrl = container!!.jdbcUrl,
            forgeWorkerJar = null,
            dataRoot = "build/test-report-size",
            secureCookies = false,
            databasePasswordValue = container!!.password,
            databaseUserValue = container!!.username,
        )

    private class Session(
        val token: String,
        val csrf: String,
    )

    private suspend fun ApplicationTestBuilder.session(username: String): Session {
        val response =
            client.post("/api/auth/login") {
                contentType(ContentType.Application.Json)
                setBody("""{"email":"${emailOf(username)}","password":"$password"}""")
            }

        fun cookie(name: String) =
            response.headers
                .getAll(HttpHeaders.SetCookie)!!
                .first { it.startsWith("$name=") }
                .substringAfter("=")
                .substringBefore(";")
        return Session(cookie(SESSION_COOKIE), cookie(CSRF_COOKIE))
    }

    private fun io.ktor.client.request.HttpRequestBuilder.authed(session: Session) {
        header(HttpHeaders.Cookie, "$SESSION_COOKIE=${session.token}; $CSRF_COOKIE=${session.csrf}")
        header(CSRF_HEADER, session.csrf)
    }

    private suspend fun ApplicationTestBuilder.send(
        session: Session,
        json: String,
    ): HttpResponse =
        client.post("/api/reports") {
            authed(session)
            contentType(ContentType.Application.Json)
            setBody(json)
        }

    /** A JPEG's first bytes, then noise: [bytes] long, as base64. */
    private fun jpeg(bytes: Int): String {
        val body = ByteArray(bytes).also { java.util.Random(11).nextBytes(it) }
        body[0] = 0xFF.toByte()
        body[1] = 0xD8.toByte()
        body[2] = 0xFF.toByte()
        return java.util.Base64
            .getEncoder()
            .encodeToString(body)
    }

    /**
     * The page's log at its fullest: 4,000 lines of 400 characters
     * (reportLog.ts), as JSON lines, cut to what a report takes.
     */
    private val fullLog: String by lazy {
        val line =
            Json.encodeToString(
                JsonObject.serializer(),
                buildJsonObject {
                    put("t", JsonPrimitive(1_765_000_000_000L))
                    put("kind", JsonPrimitive("click"))
                    put("text", JsonPrimitive("\"Pass\" on the stack, ".repeat(20).take(400)))
                },
            )
        (line + "\n").repeat(4_000).take(Reports.MAX_LOG)
    }

    /** One problem report, as the page sends it (ReportDialog.tsx `send`). */
    private fun report(picture: String): String =
        Json.encodeToString(
            JsonObject.serializer(),
            buildJsonObject {
                put("kind", JsonPrimitive("PROBLEM"))
                put("answers", buildJsonObject { put("happened", JsonPrimitive("Big screen.")) })
                put("picture", JsonPrimitive("data:image/jpeg;base64,$picture"))
                put("browserLog", JsonPrimitive(fullLog))
            },
        )

    @Test
    fun `a 9_5 MB picture with a full log is kept, a 10_5 MB one is refused in the player's words`() =
        testApplication {
            application { module(config()) }
            val pat = session("Pat")
            val admin = session("RudeLeft")

            val kept = report(jpeg(9_500_000))
            assertTrue(kept.length > 5 * 1024 * 1024, "over the old 5 MB limit: ${kept.length}")
            val sent = send(pat, kept)
            assertEquals(HttpStatusCode.Created, sent.status, sent.bodyAsText().take(300))
            val number = Regex("\"number\":(\\d+)").find(sent.bodyAsText())!!.groupValues[1]
            val picture =
                client.get("/api/admin/reports/$number/files/screen.jpg") { authed(admin) }
            assertEquals(HttpStatusCode.OK, picture.status)
            assertEquals(9_500_000, picture.readRawBytes().size, "the whole picture is kept")

            val big = report(jpeg(10_500_000))
            assertTrue(big.length < Limits.REPORT_BODY_BYTES, "inside the route's limit: ${big.length}")
            val refused = send(pat, big)
            assertEquals(HttpStatusCode.UnprocessableEntity, refused.status, refused.bodyAsText().take(300))
            assertTrue(
                refused.bodyAsText().contains(Reports.PICTURE_TOO_LARGE),
                "the player's words, not a 413: ${refused.bodyAsText().take(300)}",
            )
        }

    /** The edge: exactly 10,000,000 bytes is kept, one byte more is not. */
    @Test
    fun `a picture of exactly 10 MB is kept, one byte more is refused`() =
        testApplication {
            application { module(config()) }
            val pat = session("Pat")
            val at = send(pat, report(jpeg(Reports.MAX_PICTURE)))
            assertEquals(HttpStatusCode.Created, at.status, at.bodyAsText().take(300))
            val over = send(pat, report(jpeg(Reports.MAX_PICTURE + 1)))
            assertEquals(HttpStatusCode.UnprocessableEntity, over.status, over.bodyAsText().take(300))
            assertTrue(over.bodyAsText().contains(Reports.PICTURE_TOO_LARGE), over.bodyAsText().take(300))
        }
}
