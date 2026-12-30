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
import net.barnflix.proxic.auth.accounts.AccountStatus
import net.barnflix.proxic.auth.accounts.Accounts
import net.barnflix.proxic.auth.accounts.EmailAddresses
import net.barnflix.proxic.auth.accounts.LoginResult
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.auth.mail.AccountEmails
import net.barnflix.proxic.auth.mail.Delivery
import net.barnflix.proxic.auth.mail.EmailFrame
import net.barnflix.proxic.auth.mail.Mailer
import net.barnflix.proxic.auth.signin.CSRF_COOKIE
import net.barnflix.proxic.auth.signin.CSRF_HEADER
import net.barnflix.proxic.auth.signin.SESSION_COOKIE
import net.barnflix.proxic.auth.signin.SessionTokens
import net.barnflix.proxic.auth.signin.Sessions
import net.barnflix.proxic.base.Database
import net.barnflix.proxic.createUser
import net.barnflix.proxic.emailOf
import net.barnflix.proxic.findByName
import net.barnflix.proxic.module
import net.barnflix.proxic.start.ServerConfig
import org.flywaydb.core.Flyway
import org.flywaydb.core.api.MigrationVersion
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.testcontainers.DockerClientFactory
import java.time.Duration
import java.time.Instant
import java.util.UUID
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertIs
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** Password reset by email: the link, its limits, the page, the notices. */
class PasswordResetTest {
    private var container: FreshDatabase? = null
    private val password = "a perfectly fine passphrase"
    private val newPassword = "a brand new passphrase"

    /** What the fake mail account was asked to send. */
    private class Sent(
        val to: String,
        val subject: String,
        val text: String,
        val html: String,
    )

    private val outbox = mutableListOf<Sent>()
    private var mailWorks = true
    private val mailer =
        Mailer { to, subject, text, html, _ ->
            if (mailWorks) {
                outbox += Sent(to, subject, text, html)
                Delivery.Sent
            } else {
                Delivery.Failed("The email server refused the message.")
            }
        }
    private var now = Instant.parse("2026-10-28T20:00:00Z")

    @BeforeTest
    fun start() {
        assumeTrue(
            runCatching { DockerClientFactory.instance().isDockerAvailable }.getOrDefault(false),
            "SKIPPED: Docker is not available (ADR 0001)",
        )
        container = TestPostgres.fresh(migrated = false)
    }

    @AfterTest
    fun stop() = container!!.stop()

    private fun config() =
        ServerConfig(
            host = "0.0.0.0",
            port = 0,
            databaseUrl = container!!.jdbcUrl,
            forgeWorkerJar = null,
            dataRoot = "build/test-password-reset",
            secureCookies = false,
            sessionSecretValue = "test-only-session-secret-0123456789abcdef",
            databasePasswordValue = container!!.password,
            databaseUserValue = container!!.username,
        )

    private fun <T> withAccounts(block: (Database, Accounts) -> T): T =
        Database.connect(config())!!.use { database ->
            database.migrate()
            val accounts = Accounts(database.dataSource())
            if (accounts.findByName("Pat") == null) {
                accounts.createUser("RudeLeft", password, Role.ADMIN)
                accounts.createUser("Pat", password, Role.PLAYER)
            }
            block(database, accounts)
        }

    private fun desk(
        database: Database,
        accounts: Accounts,
        ready: Boolean = true,
    ): ResetDesk {
        val sessions = Sessions(database.dataSource())
        return ResetDesk(
            PasswordResets(database.dataSource(), accounts, sessions) { now },
            EmailAddresses(database.dataSource()),
            mailer,
            { ready },
            { "https://arena.example.org" },
            clock = { now },
        )
    }

    /** Pat, by the address a test gave them, if it moved Pat's from the one they were made with. */
    private fun pat(accounts: Accounts): UUID =
        (accounts.findByName("Pat") ?: accounts.findByEmail("pat@example.com"))!!.userId

    /** The code after "#" in the last email's link. */
    private fun lastCode(): String = Regex("/reset#([A-Za-z0-9_-]+)").find(outbox.last().text)!!.groupValues[1]

    @Test
    fun `invited accounts take their invitation's address at migration`() {
        val dataSource =
            org.postgresql.ds.PGSimpleDataSource().apply {
                setUrl(container!!.jdbcUrl)
                user = container!!.username
                password = container!!.password
            }
        Flyway
            .configure()
            .dataSource(dataSource)
            .locations("classpath:db/migration")
            .target(MigrationVersion.fromVersion("25"))
            .load()
            .migrate()
        // Accounts as V025 had them: a username, no email (createUser needs
        // one, so they are written as they were then).
        val admin = UUID.randomUUID()
        val sam = UUID.randomUUID()
        val old = UUID.randomUUID()
        dataSource.connection.use { c ->
            for ((id, name) in listOf(admin to "RudeLeft", sam to "Sam", old to "Old")) {
                c.createStatement().executeUpdate(
                    "INSERT INTO app_user (user_id, username, username_normalized, display_name, password_hash, " +
                        "role, status) VALUES ('$id', '$name', '${name.lowercase()}', '$name', 'x', " +
                        "'PLAYER', 'ACTIVE')",
                )
            }
            c.createStatement().executeUpdate(
                """
                INSERT INTO account_invite (invite_id, token_hash, email, role, invited_by, expires_at, used_at, used_by)
                VALUES ('${UUID.randomUUID()}', 'h1', 'sam.old@example.com', 'PLAYER', '$admin', now(),
                        now() - interval '2 days', '$sam'),
                       ('${UUID.randomUUID()}', 'h2', 'sam@example.com', 'PLAYER', '$admin', now(),
                        now() - interval '1 day', '$sam')
                """.trimIndent(),
            )
        }
        Flyway
            .configure()
            .dataSource(dataSource)
            .locations("classpath:db/migration")
            .target(MigrationVersion.fromVersion("26"))
            .load()
            .migrate()
        assertEquals("sam@example.com", EmailAddresses(dataSource).of(sam), "the newest invitation's address")
        assertNull(EmailAddresses(dataSource).of(old), "no invitation, no address")
        // Joining takes the invitation's address too: InvitesTest (it is the sign-in).
    }

    @Test
    fun `a link works once, for an hour, and a newer reset or a password change ends it`() =
        withAccounts { database, accounts ->
            val desk = desk(database, accounts)
            EmailAddresses(database.dataSource()).set(pat(accounts), "pat@example.com")
            assertIs<ResetSend.Sent>(desk.send(pat(accounts), null))
            val first = lastCode()

            // Only the hash is stored.
            database.dataSource().connection.use { c ->
                c.createStatement().executeQuery("SELECT token_hash FROM password_reset").use { rows ->
                    rows.next()
                    assertEquals(SessionTokens.hash(first), rows.getString(1))
                    assertFalse(rows.getString(1).contains(first))
                }
            }

            assertEquals("pat@example.com", desk.resets.peek(first), "the page shows whose password it is")
            now = now.plus(Duration.ofMinutes(61))
            assertNull(desk.resets.peek(first), "an hour and a minute later")
            assertEquals(ResetResult.Invalid, desk.resets.redeem(first, newPassword))

            assertIs<ResetSend.Sent>(desk.send(pat(accounts), null))
            val second = lastCode()
            now = now.plus(Duration.ofMinutes(6))
            assertIs<ResetSend.Sent>(desk.send(pat(accounts), null))
            val third = lastCode()
            assertNull(desk.resets.peek(second), "a newer reset ends the older link")

            accounts.changePassword(pat(accounts), "changed on the Account page")
            assertNull(desk.resets.peek(third), "a password change ends the link")

            now = now.plus(Duration.ofMinutes(6))
            assertIs<ResetSend.Sent>(desk.send(pat(accounts), null))
            val fourth = lastCode()
            assertIs<ResetResult.Refused>(desk.resets.redeem(fourth, "short"), "a weak password keeps the link")
            assertIs<ResetResult.Done>(desk.resets.redeem(fourth, newPassword))
            assertEquals(ResetResult.Invalid, desk.resets.redeem(fourth, "and another passphrase"), "once only")
            assertTrue(accounts.login("pat@example.com", newPassword) is LoginResult.Success)
        }

    @Test
    fun `a new email address ends the reset link sent to the old one`() =
        withAccounts { database, accounts ->
            val desk = desk(database, accounts)
            val addresses = EmailAddresses(database.dataSource())
            addresses.set(pat(accounts), "pat.old@example.com")
            val pat = accounts.findByEmail("pat.old@example.com")!!.userId
            assertIs<ResetSend.Sent>(desk.send(pat, null))
            val old = lastCode()

            addresses.set(pat, "pat@example.com")
            assertNull(desk.resets.peek(old), "whoever reads the old address could take the account")
            assertEquals(ResetResult.Invalid, desk.resets.redeem(old, newPassword))
            assertTrue(accounts.login("pat@example.com", password) is LoginResult.Success)

            // One asked for while the address changed is not made for the old one.
            assertNull(desk.resets.create(pat, null, "pat.old@example.com"))
        }

    @Test
    fun `disabling an account ends the reset link already sent to it`() =
        withAccounts { database, accounts ->
            val desk = desk(database, accounts)
            EmailAddresses(database.dataSource()).set(pat(accounts), "pat@example.com")
            val pat = accounts.findByEmail("pat@example.com")!!.userId
            assertIs<ResetSend.Sent>(desk.send(pat, null))
            val link = lastCode()
            accounts.setStatus(pat, AccountStatus.DISABLED)
            accounts.setStatus(pat, AccountStatus.ACTIVE)
            assertEquals(ResetResult.Invalid, desk.resets.redeem(link, newPassword))
        }

    @Test
    fun `resets are limited, and refused with the reason when they can't be sent`() =
        withAccounts { database, accounts ->
            val desk = desk(database, accounts)
            EmailAddresses(database.dataSource()).set(pat(accounts), "pat@example.com")
            assertEquals(
                "EMAIL_NOT_SET_UP",
                (desk(database, accounts, ready = false).send(pat(accounts), null) as ResetSend.Refused).code,
            )

            mailWorks = false
            assertEquals("EMAIL_FAILED", (desk.send(pat(accounts), null) as ResetSend.Refused).code)
            assertEquals(0, desk.resets.sentSince(pat(accounts), now.minusSeconds(60)), "an unsent link is forgotten")
            mailWorks = true

            val sent = desk.send(pat(accounts), null)
            assertEquals(ResetSend.Sent("p•••@example.com"), sent)
            val soon = desk.send(pat(accounts), null) as ResetSend.Refused
            assertEquals("TOO_SOON", soon.code)
            // "five minutes", not "5 minutes".
            assertEquals(
                "A reset was sent to Pat in the last 5 minutes. Wait a few minutes before sending another.",
                soon.detail,
            )
            repeat(4) {
                now = now.plus(Duration.ofMinutes(6))
                assertIs<ResetSend.Sent>(desk.send(pat(accounts), null))
            }
            now = now.plus(Duration.ofMinutes(6))
            val many = desk.send(pat(accounts), null) as ResetSend.Refused
            assertEquals("TOO_MANY", many.code)
            // The refusal names the player and says when to try again.
            assertEquals("Pat has been sent 5 resets today. Try again tomorrow.", many.detail)

            accounts.setStatus(pat(accounts), AccountStatus.DISABLED)
            now = now.plus(Duration.ofDays(2))
            assertEquals("ACCOUNT_DISABLED", (desk.send(pat(accounts), null) as ResetSend.Refused).code)
        }

    private suspend fun ApplicationTestBuilder.anonymous(
        path: String,
        body: String,
    ): HttpResponse =
        client.post(path) {
            contentType(ContentType.Application.Json)
            setBody(body)
        }

    private fun HttpResponse.cookie(name: String): String =
        headers
            .getAll(HttpHeaders.SetCookie)!!
            .first { it.startsWith("$name=") }
            .substringAfter("=")
            .substringBefore(";")

    @Test
    fun `the link's page sets the password, ends every session and signs the player in`() =
        testApplication {
            now = Instant.now() // the server reads this link with its own clock
            val code =
                withAccounts { database, accounts ->
                    assertIs<ResetSend.Sent>(desk(database, accounts).send(pat(accounts), null))
                    lastCode()
                }
            application { module(config()) }
            val before = anonymous("/api/auth/login", """{"email":"${emailOf("Pat")}","password":"$password"}""")
            val oldSession = before.cookie(SESSION_COOKIE)

            assertEquals(HttpStatusCode.Gone, anonymous("/api/auth/reset/peek", """{"token":"made-up"}""").status)
            val peek = anonymous("/api/auth/reset/peek", """{"token":"$code"}""")
            assertEquals(HttpStatusCode.OK, peek.status, "a stranger with the link may ask if it works")
            // (owner-approved page) the account's email above the
            // boxes, so they know whose password it is. The link went to it.
            assertEquals("""{"email":"${emailOf("Pat")}"}""", peek.bodyAsText())

            val weak = anonymous("/api/auth/reset", """{"token":"$code","password":"short"}""")
            assertEquals(HttpStatusCode.UnprocessableEntity, weak.status)
            val done = anonymous("/api/auth/reset", """{"token":"$code","password":"$newPassword"}""")
            assertEquals(HttpStatusCode.OK, done.status, done.bodyAsText())
            val signedIn = done.cookie(SESSION_COOKIE)
            val me = client.get("/api/auth/me") { header(HttpHeaders.Cookie, "$SESSION_COOKIE=$signedIn") }
            assertTrue(me.bodyAsText().contains("\"displayName\":\"Pat\""), "signed in")
            val stale = client.get("/api/auth/me") { header(HttpHeaders.Cookie, "$SESSION_COOKIE=$oldSession") }
            assertEquals(HttpStatusCode.NoContent, stale.status, "the old session ended")

            val replay = anonymous("/api/auth/reset", """{"token":"$code","password":"$newPassword"}""")
            assertEquals(HttpStatusCode.Gone, replay.status, "once only")
            val signIn = anonymous("/api/auth/login", """{"email":"${emailOf("Pat")}","password":"$newPassword"}""")
            assertEquals(HttpStatusCode.OK, signIn.status)
        }

    @Test
    fun `the player is told the password changed, and the old address is told of a new one`() =
        withAccounts { database, accounts ->
            val desk = desk(database, accounts)
            val user = accounts.findByName("Pat")!!
            EmailAddresses(database.dataSource()).set(user.userId, "pat@example.com")
            desk.passwordChanged(user)
            assertEquals("Your Proxic Arena password was changed", outbox.last().subject)
            assertEquals("pat@example.com", outbox.last().to)
            desk.emailChanged("pat.old@example.com", "pat@example.com")
            assertEquals("pat.old@example.com", outbox.last().to)
            assertEquals("Your Proxic Arena email was changed", outbox.last().subject)
            // It says what the address became.
            assertTrue(
                outbox.last().text.contains("was changed to pat@example.com on"),
                outbox.last().text,
            )
        }

    @Test
    fun `the player asks to change their own address with their password, and nothing changes yet`() =
        testApplication {
            withAccounts { _, _ -> }
            application { module(config()) }
            val login = anonymous("/api/auth/login", """{"email":"${emailOf("Pat")}","password":"$password"}""")
            val session = login.cookie(SESSION_COOKIE)
            val csrf = login.cookie(CSRF_COOKIE)

            suspend fun change(
                email: String,
                with: String = password,
            ) = client.post("/api/auth/email") {
                header(HttpHeaders.Cookie, "$SESSION_COOKIE=$session; $CSRF_COOKIE=$csrf")
                header(CSRF_HEADER, csrf)
                contentType(ContentType.Application.Json)
                setBody("""{"email":"$email","currentPassword":"$with"}""")
            }

            suspend fun mine() =
                client.get("/api/auth/email") { header(HttpHeaders.Cookie, "$SESSION_COOKIE=$session") }.bodyAsText()

            assertEquals("""{"email":"${emailOf("Pat")}","sentTo":null,"waiting":null}""", mine())
            assertEquals(HttpStatusCode.UnprocessableEntity, change("no").status)
            // A borrowed session learns nothing and changes nothing without the password.
            for (wrong in listOf("", "not the password")) {
                val refused = change(emailOf("RudeLeft"), wrong)
                assertEquals(HttpStatusCode.Unauthorized, refused.status)
                assertTrue(refused.bodyAsText().contains("That password is not correct."), refused.bodyAsText())
            }
            // The owner's choice: another account's address is refused...
            val taken = change(emailOf("RudeLeft").uppercase())
            assertEquals(HttpStatusCode.Conflict, taken.status, taken.bodyAsText())
            assertTrue(taken.bodyAsText().contains("EMAIL_TAKEN"), taken.bodyAsText())
            // ...and with no email account set up here, no link can go: refused, nothing changed.
            val unsent = change("Pat@Example.com")
            assertEquals(HttpStatusCode.UnprocessableEntity, unsent.status, unsent.bodyAsText())
            assertTrue(unsent.bodyAsText().contains("EMAIL_NOT_SET_UP"), unsent.bodyAsText())
            assertEquals(
                """{"email":"${emailOf("Pat")}","sentTo":null,"waiting":null}""",
                mine(),
                "nothing changes until the link is clicked",
            )
            // Guesses here count with sign-in's: the 10 it allows, then none.
            val guesses = List(11) { change("pat.new@example.com", "guess $it").status }
            assertEquals(HttpStatusCode.TooManyRequests, guesses.last(), "$guesses")
            val anonymous = client.post("/api/auth/email") { contentType(ContentType.Application.Json) }
            assertEquals(HttpStatusCode.Unauthorized, anonymous.status, "only the signed-in player")
        }

    @Test
    fun `the emails carry the link, never a password or a username, and escape what they show`() {
        val at = Instant.parse("2026-10-28T20:15:00Z")
        val link = "https://arena.example.org/reset#abc"
        val reset = AccountEmails.passwordReset(link, at, "https://arena.example.org")
        assertEquals("Reset your Proxic Arena password", reset.subject)
        assertTrue(reset.text.contains(link))
        // The "Your username is" line is gone, nothing in its place.
        assertFalse(reset.text.contains("username") || reset.html.contains("username"), reset.text)
        assertTrue(reset.html.contains("src=\"cid:${EmailFrame.LOGO_ID}\""))
        assertTrue(reset.html.contains("Didn't ask for this?"))
        assertEquals(listOf(EmailFrame.LOGO_ID), reset.images.map { it.contentId })
        val changed = AccountEmails.passwordChanged(at, "https://arena.example.org")
        assertTrue(changed.text.contains("The password for your Proxic Arena account was changed on "), changed.text)
        for (email in listOf(reset, changed)) {
            assertFalse(email.text.contains(password) || email.html.contains(password))
            assertFalse(email.html.lowercase().contains("your password is"), "never a password")
            assertFalse(email.text.contains("username"), "never a username")
        }
        val moved = AccountEmails.emailChanged("pat<b>@example.com", at, "https://arena.example.org")
        assertEquals("Your Proxic Arena email was changed", moved.subject)
        assertTrue(moved.html.contains("pat&lt;b&gt;@example.com") && !moved.html.contains("pat<b>"))
        val confirm = AccountEmails.confirmEmail("a.new@example.com", "https://x/confirm-email#c", "https://x")
        assertEquals("Confirm your new Proxic Arena email", confirm.subject)
        assertTrue(confirm.text.contains("Click to use a.new@example.com for your Proxic Arena account."))
        assertTrue(confirm.text.contains("This link works once and expires in one hour. Until then, nothing changes."))
        assertTrue(confirm.html.contains("Confirm this email"))
    }

    @Test
    fun `a reset email that cannot be sent leaves the earlier link working`() =
        withAccounts { database, accounts ->
            val desk = desk(database, accounts)
            assertIs<ResetSend.Sent>(desk.send(pat(accounts), null))
            now = now.plusSeconds(600)
            mailWorks = false
            val refused = assertIs<ResetSend.Refused>(desk.send(pat(accounts), null))
            assertEquals("EMAIL_FAILED", refused.code)
            assertIs<ResetResult.Done>(desk.resets.redeem(lastCode(), newPassword))
            Unit
        }
}
