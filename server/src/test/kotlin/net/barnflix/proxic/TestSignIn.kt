package net.barnflix.proxic

import io.ktor.client.request.header
import io.ktor.client.request.post
import io.ktor.client.request.request
import io.ktor.client.request.setBody
import io.ktor.client.statement.HttpResponse
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpMethod
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import io.ktor.server.testing.ApplicationTestBuilder
import net.barnflix.proxic.auth.signin.CSRF_COOKIE
import net.barnflix.proxic.auth.signin.CSRF_HEADER
import net.barnflix.proxic.auth.signin.SESSION_COOKIE
import kotlin.test.assertEquals

/** The value this answer set for the cookie called [name]. */
fun HttpResponse.cookie(name: String): String =
    headers
        .getAll(HttpHeaders.SetCookie)!!
        .first { it.startsWith("$name=") }
        .substringAfter("=")
        .substringBefore(";")

/** What a signed-in page holds: its session and its CSRF token. */
class Session(
    val token: String,
    val csrf: String,
) {
    /** Both, as the page's `Cookie` header sends them. */
    val cookie get() = "$SESSION_COOKIE=$token; $CSRF_COOKIE=$csrf"
}

/** The session a sign-in that worked began. */
suspend fun HttpResponse.session(): Session {
    assertEquals(HttpStatusCode.OK, status, bodyAsText())
    return Session(cookie(SESSION_COOKIE), cookie(CSRF_COOKIE))
}

/** The server's answer when the test account called [name] signs in. */
suspend fun ApplicationTestBuilder.signIn(
    name: String,
    password: String = TEST_PASSWORD,
): HttpResponse =
    client.post("/api/auth/login") {
        contentType(ContentType.Application.Json)
        setBody(signInBody(name, password))
    }

/** The test account called [name], signed in. */
suspend fun ApplicationTestBuilder.session(name: String): Session = signIn(name).session()

/** One request as the page of [session] sends it, or signed out with none; [csrf] false leaves its CSRF header off. */
suspend fun ApplicationTestBuilder.call(
    session: Session?,
    method: String,
    path: String,
    json: String? = null,
    csrf: Boolean = true,
): HttpResponse =
    client.request(path) {
        this.method = HttpMethod.parse(method)
        if (session != null) {
            header(HttpHeaders.Cookie, session.cookie)
            if (csrf) header(CSRF_HEADER, session.csrf)
        }
        if (json != null) {
            contentType(ContentType.Application.Json)
            setBody(json)
        }
    }
