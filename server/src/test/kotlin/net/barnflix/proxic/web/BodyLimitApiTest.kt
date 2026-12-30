package net.barnflix.proxic.web

import io.ktor.client.request.HttpRequestBuilder
import io.ktor.client.request.header
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.client.statement.HttpResponse
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import io.ktor.server.testing.testApplication
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.Session
import net.barnflix.proxic.TEST_PASSWORD
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.auth.accounts.Accounts
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.auth.signin.CSRF_HEADER
import net.barnflix.proxic.base.Database
import net.barnflix.proxic.cookie
import net.barnflix.proxic.createUser
import net.barnflix.proxic.emailOf
import net.barnflix.proxic.module
import net.barnflix.proxic.session
import java.io.File
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotEquals
import kotlin.test.assertTrue

/**
 * The body limit counts every byte, on the real routes.
 *
 * Each body here is just over or exactly at its route's limit: what is
 * tested is where the line is, never how much a server can take.
 */
class BodyLimitApiTest {
    private var container: FreshDatabase? = null
    private val password = TEST_PASSWORD
    private val dataRoot = File("build/test-body-limit-api")

    @BeforeTest
    fun start() {
        container = TestPostgres.fresh()
        Database.connect(config())!!.use { database ->
            database.migrate()
            Accounts(database.dataSource()).createUser("Pat", password, Role.PLAYER)
        }
        dataRoot.deleteRecursively()
    }

    @AfterTest
    fun stop() {
        container?.stop()
        dataRoot.deleteRecursively()
    }

    private fun config() =
        container!!.config(dataRoot.path).copy(
            sessionSecretValue = "test-only-session-secret-0123456789abcdef",
        )

    private fun HttpRequestBuilder.authed(who: Session) {
        header(HttpHeaders.Cookie, who.cookie)
        header(CSRF_HEADER, who.csrf)
    }

    private suspend fun HttpResponse.errorCode(): String? =
        runCatching {
            Json
                .parseToJsonElement(bodyAsText())
                .jsonObject["errorCode"]
                ?.jsonPrimitive
                ?.content
        }.getOrNull()

    private suspend fun HttpResponse.assertTooLarge(what: String) {
        val text = bodyAsText()
        assertEquals(HttpStatusCode.PayloadTooLarge, status, "$what: $text")
        assertEquals("BODY_TOO_LARGE", errorCode(), text)
        assertTrue(text.contains("\"That was too much to send at once.\""), text)
    }

    private val joinPeek = "/api/auth/join/peek"
    private val wrongLink = """{"token":"not-a-link"}"""

    /** The outside test's case -- chunked, just over 1 MB -- now 413, not 410. */
    @Test
    fun `an open POST refuses a chunked body one byte over its limit`() =
        testApplication {
            application { module(config()) }
            val limit = Limits.bodyLimitFor(joinPeek)
            client
                .post(joinPeek) { setBody(ChunkedBody(ChunkedBody.padded(wrongLink, limit + 1))) }
                .assertTooLarge("chunked, limit + 1")
        }

    /** Exactly at the limit, the route reads it and answers as it always did. */
    @Test
    fun `an open POST reads a chunked body exactly at its limit`() =
        testApplication {
            application { module(config()) }
            val limit = Limits.bodyLimitFor(joinPeek)
            val response = client.post(joinPeek) { setBody(ChunkedBody(ChunkedBody.padded(wrongLink, limit))) }
            assertEquals(HttpStatusCode.Gone, response.status, response.bodyAsText())
            assertEquals("INVITE_INVALID", response.errorCode())
        }

    /** A declared length over the limit is refused first, as before. */
    @Test
    fun `an open POST still refuses a declared length over its limit`() =
        testApplication {
            application { module(config()) }
            val limit = Limits.bodyLimitFor(joinPeek)
            client
                .post(joinPeek) {
                    contentType(ContentType.Application.Json)
                    setBody(String(ChunkedBody.padded(wrongLink, limit + 1)))
                }.assertTooLarge("declared, limit + 1")
        }

    /** A real sign-in still works -- declared or chunked. */
    @Test
    fun `a real sign-in still works, declared or chunked`() =
        testApplication {
            application { module(config()) }
            session("Pat")
            val body = """{"email":"${emailOf("Pat")}","password":"$password"}"""
            val chunked = client.post("/api/auth/login") { setBody(ChunkedBody(body.toByteArray())) }
            assertEquals(HttpStatusCode.OK, chunked.status, chunked.bodyAsText())
        }

    /** On a second route with its own limit: a problem report (32 MiB). */
    @Test
    fun `the report route counts against its own limit`() =
        testApplication {
            application { module(config()) }
            val pat = session("Pat")
            val limit = Limits.bodyLimitFor("/api/reports")
            assertEquals(Limits.REPORT_BODY_BYTES, limit)
            // Says nothing happened, so the route refuses it as a report (422)
            // and nothing is saved; that answer means the body was read whole.
            val empty = """{"kind":"PROBLEM","answers":{"happened":"  "}}"""

            client
                .post("/api/reports") {
                    authed(pat)
                    setBody(ChunkedBody(ChunkedBody.padded(empty, limit + 1)))
                }.assertTooLarge("report, chunked, limit + 1")

            val atLimit =
                client.post("/api/reports") {
                    authed(pat)
                    setBody(ChunkedBody(ChunkedBody.padded(empty, limit)))
                }
            assertEquals(HttpStatusCode.UnprocessableEntity, atLimit.status, atLimit.bodyAsText())

            // Over the GLOBAL limit but under the report's: the route's limit is the one used.
            val overGlobal =
                client.post("/api/reports") {
                    authed(pat)
                    setBody(ChunkedBody(ChunkedBody.padded(empty, Limits.MAX_HTTP_BODY_BYTES + 1)))
                }
            assertEquals(HttpStatusCode.UnprocessableEntity, overGlobal.status, overGlobal.bodyAsText())
        }

    /**
     * The deck import keeps its 150 MB. A 2 MB upload (twice the
     * global limit) sent chunked as multipart is read by the route, which
     * answers for itself: it isn't a deck package.
     */
    @Test
    fun `the deck import route keeps its bigger limit`() =
        testApplication {
            application { module(config()) }
            val pat = session("Pat")
            val boundary = "proxic-0118-boundary"
            val junk = ByteArray(2 * 1024 * 1024) { (it % 251).toByte() }
            val multipart =
                (
                    "--$boundary\r\n" +
                        "Content-Disposition: form-data; name=\"package\"; filename=\"junk.zip\"\r\n" +
                        "Content-Type: application/zip\r\n\r\n"
                ).toByteArray() + junk + "\r\n--$boundary--\r\n".toByteArray()
            val response =
                client.post("/api/decks/import") {
                    authed(pat)
                    setBody(ChunkedBody(multipart, ContentType.MultiPart.FormData.withParameter("boundary", boundary)))
                }
            val text = response.bodyAsText()
            assertNotEquals(HttpStatusCode.PayloadTooLarge, response.status, text)
            assertNotEquals("NO_FILE", response.errorCode(), "the upload must have reached the route: $text")
            assertTrue(response.status.value in 400..499, "the route's own refusal of a non-package: $text")
        }
}
