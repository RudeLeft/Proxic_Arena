package net.barnflix.proxic.auth.links

import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.client.statement.HttpResponse
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import io.ktor.server.testing.ApplicationTestBuilder
import io.ktor.server.testing.testApplication
import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.auth.accounts.Accounts
import net.barnflix.proxic.auth.accounts.EmailAddresses
import net.barnflix.proxic.auth.accounts.LoginResult
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.auth.mail.Delivery
import net.barnflix.proxic.auth.mail.Mailer
import net.barnflix.proxic.auth.signin.SESSION_COOKIE
import net.barnflix.proxic.auth.signin.Sessions
import net.barnflix.proxic.base.Database
import net.barnflix.proxic.createUser
import net.barnflix.proxic.emailOf
import net.barnflix.proxic.findByName
import net.barnflix.proxic.module
import net.barnflix.proxic.start.ServerConfig
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.testcontainers.DockerClientFactory
import java.time.Duration
import java.time.Instant
import java.time.temporal.ChronoUnit
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertIs
import kotlin.test.assertNull
import kotlin.test.assertTrue

/**
 * Spec 0154 decision 3 — a player changes their own email: a link to the
 * new address (one use, one hour), and nothing changes until it is
 * clicked; the old address is told; an address in use is refused; an
 * administrator's change ends a waiting link.
 */
class EmailChangeTest {
    private var container: FreshDatabase? = null
    private val password = "a perfectly fine passphrase"

    private class Sent(
        val to: String,
        val subject: String,
        val text: String,
    )

    private val outbox = mutableListOf<Sent>()
    private val mailer =
        Mailer { to, subject, text, _, _ ->
            if (mailWorks) {
                outbox += Sent(to, subject, text)
                Delivery.Sent
            } else {
                Delivery.Failed("The email server refused the message.")
            }
        }
    private var mailWorks = true
    private var now = Instant.now()

    @BeforeTest
    fun start() {
        assumeTrue(
            runCatching { DockerClientFactory.instance().isDockerAvailable }.getOrDefault(false),
            "SKIPPED: Docker is not available (ADR 0001)",
        )
        container = TestPostgres.fresh()
        Database.connect(config())!!.use { database ->
            database.migrate()
            val accounts = Accounts(database.dataSource())
            accounts.createUser("RudeLeft", password, Role.ADMIN)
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
            dataRoot = "build/test-email-change",
            secureCookies = false,
            databasePasswordValue = container!!.password,
            databaseUserValue = container!!.username,
        )

    private fun <T> withDesk(block: (ResetDesk, Accounts, EmailAddresses) -> T): T =
        Database.connect(config())!!.use { database ->
            val source = database.dataSource()
            val sessions = Sessions(source)
            val accounts = Accounts(source, sessions)
            val desk =
                ResetDesk(
                    PasswordResets(source, accounts, sessions) { now },
                    EmailAddresses(source),
                    mailer,
                    { true },
                    "https://arena.example.org",
                    clock = { now },
                )
            block(desk, accounts, desk.addresses)
        }

    /** The code after "#" in the last confirmation link. */
    private fun lastCode(): String = Regex("/confirm-email#([A-Za-z0-9_-]+)").find(outbox.last().text)!!.groupValues[1]

    private suspend fun ApplicationTestBuilder.confirm(code: String): HttpResponse =
        client.post("/api/auth/email/confirm") {
            contentType(ContentType.Application.Json)
            setBody("""{"token":"$code"}""")
        }

    @Test
    fun `the new address gets a link, nothing changes until it is clicked, and then it is the sign-in`() =
        testApplication {
            val code =
                withDesk { desk, accounts, addresses ->
                    val pat = accounts.findByName("Pat")!!
                    assertIs<EmailChangeSend.Sent>(desk.requestEmailChange(pat, "pat.new@example.com"))
                    assertEquals("pat.new@example.com", outbox.last().to, "the link goes to the NEW address")
                    assertEquals("Confirm your new Proxic Arena email", outbox.last().subject)
                    assertEquals(emailOf("Pat"), addresses.of(pat.userId), "nothing changes yet")
                    assertIs<LoginResult.Success>(accounts.login(emailOf("Pat"), password))
                    lastCode()
                }
            application { module(config()) }
            // Open to a stranger: the mail may be read where nobody is signed in.
            assertEquals(HttpStatusCode.Gone, confirm("made-up").status)
            val done = confirm(code)
            assertEquals(HttpStatusCode.OK, done.status, done.bodyAsText())
            assertEquals("""{"email":"pat.new@example.com","sentTo":null,"waiting":null}""", done.bodyAsText())
            assertEquals(HttpStatusCode.Gone, confirm(code).status, "one use")
            withDesk { _, accounts, _ ->
                assertIs<LoginResult.Success>(accounts.login("PAT.NEW@example.com", password))
                assertEquals(LoginResult.Failed, accounts.login(emailOf("Pat"), password), "the old address is done")
            }
        }

    @Test
    fun `a new password ends a change of email still waiting`() =
        withDesk { desk, accounts, addresses ->
            val pat = accounts.findByName("Pat")!!
            assertIs<EmailChangeSend.Sent>(desk.requestEmailChange(pat, "somebody.else@example.com"))
            accounts.changePassword(pat.userId, "another fine passphrase")
            assertEquals(EmailConfirm.Invalid, desk.changes.confirm(lastCode()))
            assertEquals(emailOf("Pat"), addresses.of(pat.userId))
        }

    @Test
    fun `a link lasts an hour, a newer one or an admin's change ends it, and an address in use is refused`() =
        withDesk { desk, accounts, addresses ->
            val pat = accounts.findByName("Pat")!!
            assertIs<EmailChangeSend.Sent>(desk.requestEmailChange(pat, "a@example.com"))
            val old = lastCode()
            now = now.plus(EmailChanges.LIFETIME).plusSeconds(1)
            assertEquals(EmailConfirm.Invalid, desk.changes.confirm(old), "an hour and a second later")

            assertIs<EmailChangeSend.Sent>(desk.requestEmailChange(pat, "b@example.com"))
            val replaced = lastCode()
            now = now.plus(EmailChanges.SPACING)
            assertIs<EmailChangeSend.Sent>(desk.requestEmailChange(pat, "c@example.com"))
            val newer = lastCode()
            assertEquals(EmailConfirm.Invalid, desk.changes.confirm(replaced), "a newer link ends the older")

            // An administrator's change takes effect at once and ends the waiting link.
            assertTrue(addresses.set(pat.userId, "admin.set@example.com"))
            assertEquals(EmailConfirm.Invalid, desk.changes.confirm(newer))
            assertEquals("admin.set@example.com", addresses.of(pat.userId))

            // Another account's address: refused before any link is sent...
            now = now.plus(EmailChanges.SPACING)
            val sent = outbox.size
            val taken = desk.requestEmailChange(pat, emailOf("RudeLeft"))
            assertEquals("EMAIL_TAKEN", (taken as EmailChangeSend.Refused).code)
            assertEquals(sent, outbox.size, "no link for an address in use")
            // ...and refused at the click if another account took it meanwhile.
            assertIs<EmailChangeSend.Sent>(desk.requestEmailChange(pat, "race@example.com"))
            val raced = lastCode()
            accounts.createUser("race@example.com", password, Role.PLAYER, "Racer")
            assertEquals("EMAIL_TAKEN", (desk.changes.confirm(raced) as EmailConfirm.Refused).code)
            assertEquals("admin.set@example.com", addresses.of(pat.userId), "unchanged")
        }

    @Test
    fun `the old address is told what the new one is, and the requests are limited`() =
        withDesk { desk, accounts, _ ->
            val pat = accounts.findByName("Pat")!!
            assertIs<EmailChangeSend.Sent>(desk.requestEmailChange(pat, "pat.new@example.com"))
            val done = assertIs<EmailConfirm.Done>(desk.changes.confirm(lastCode()))
            assertEquals(emailOf("Pat"), done.old)
            desk.emailChanged(done.old!!, done.now)
            assertEquals(emailOf("Pat"), outbox.last().to)
            assertTrue(outbox.last().text.contains("was changed to pat.new@example.com"), outbox.last().text)

            // At most one a minute, and five a day.
            now = now.plus(EmailChanges.SPACING)
            assertIs<EmailChangeSend.Sent>(desk.requestEmailChange(pat, "one@example.com"))
            assertEquals("TOO_SOON", (desk.requestEmailChange(pat, "two@example.com") as EmailChangeSend.Refused).code)
            repeat(3) {
                now = now.plus(EmailChanges.SPACING)
                assertIs<EmailChangeSend.Sent>(desk.requestEmailChange(pat, "n$it@example.com"))
            }
            now = now.plus(EmailChanges.SPACING)
            assertEquals("TOO_MANY", (desk.requestEmailChange(pat, "six@example.com") as EmailChangeSend.Refused).code)
            now = now.plus(Duration.ofDays(1))
            assertIs<EmailChangeSend.Sent>(desk.requestEmailChange(pat, "tomorrow@example.com"))
        }

    /** Spec 0244 (Decision 107 S5) -- the account's own page is told of the waiting change, and nobody else. */
    @Test
    fun `a waiting change is told to its own account until it is confirmed, replaced or runs out`() =
        withDesk { desk, accounts, addresses ->
            val pat = accounts.findByName("Pat")!!
            val owner = accounts.findByName("RudeLeft")!!
            assertNull(desk.changes.waiting(pat.userId), "nothing waits")
            // The database keeps microseconds.
            now = now.truncatedTo(ChronoUnit.MILLIS)
            assertIs<EmailChangeSend.Sent>(desk.requestEmailChange(pat, "a@example.com"))
            val until = now.plus(EmailChanges.LIFETIME)
            assertEquals(EmailWaiting("a@example.com", until.toString()), desk.changes.waiting(pat.userId))
            assertNull(desk.changes.waiting(owner.userId), "another account is not told")

            now = now.plus(EmailChanges.SPACING)
            assertIs<EmailChangeSend.Sent>(desk.requestEmailChange(pat, "b@example.com"))
            assertEquals("b@example.com", desk.changes.waiting(pat.userId)?.email, "the newer one")
            now = now.plus(EmailChanges.LIFETIME)
            assertNull(desk.changes.waiting(pat.userId), "the hour is up")

            assertIs<EmailChangeSend.Sent>(desk.requestEmailChange(pat, "c@example.com"))
            assertIs<EmailConfirm.Done>(desk.changes.confirm(lastCode()))
            assertNull(desk.changes.waiting(pat.userId), "confirmed")

            now = now.plus(EmailChanges.SPACING)
            assertIs<EmailChangeSend.Sent>(desk.requestEmailChange(pat, "d@example.com"))
            assertTrue(addresses.set(pat.userId, "admin.set@example.com"))
            assertNull(desk.changes.waiting(pat.userId), "an administrator set another")
        }

    @Test
    fun `only the signed-in account's own email answer carries the waiting address`() =
        testApplication {
            application { module(config()) }
            val (pat, owner) =
                withDesk { desk, accounts, _ ->
                    now = Instant.now()
                    assertIs<EmailChangeSend.Sent>(
                        desk.requestEmailChange(accounts.findByName("Pat")!!, "pat.waiting@example.com"),
                    )
                    (accounts.login(emailOf("Pat"), password) as LoginResult.Success).token to
                        (accounts.login(emailOf("RudeLeft"), password) as LoginResult.Success).token
                }

            suspend fun read(
                path: String,
                token: String,
            ) = client.get(path) { header(HttpHeaders.Cookie, "$SESSION_COOKIE=$token") }.bodyAsText()
            val own = read("/api/auth/email", pat)
            assertTrue(own.contains(""""waiting":{"email":"pat.waiting@example.com","expiresAt":"""), own)
            for ((path, token) in listOf(
                "/api/auth/me" to pat,
                "/api/auth/email" to owner,
                "/api/admin/accounts" to owner,
            )) {
                assertFalse(read(path, token).contains("pat.waiting"), path)
            }
            assertEquals(HttpStatusCode.Unauthorized, client.get("/api/auth/email").status)
        }

    @Test
    fun `a link that cannot be sent leaves the earlier one working`() =
        withDesk { desk, accounts, addresses ->
            val pat = accounts.findByName("Pat")!!
            assertIs<EmailChangeSend.Sent>(desk.requestEmailChange(pat, "first@example.com"))
            now = now.plusSeconds(60)
            mailWorks = false
            assertFalse(desk.requestEmailChange(pat, "second@example.com") is EmailChangeSend.Sent)
            Database.connect(config())!!.use {
                assertIs<EmailConfirm.Done>(EmailChanges(it.dataSource()) { now }.confirm(lastCode()))
            }
            assertEquals("first@example.com", addresses.of(pat.userId))
        }
}
