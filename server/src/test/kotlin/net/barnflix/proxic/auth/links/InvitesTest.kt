package net.barnflix.proxic.auth.links

import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.auth.accounts.Accounts
import net.barnflix.proxic.auth.accounts.LoginResult
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.auth.signin.SessionTokens
import net.barnflix.proxic.auth.signin.Sessions
import net.barnflix.proxic.base.Database
import net.barnflix.proxic.createUser
import net.barnflix.proxic.emailOf
import net.barnflix.proxic.findByName
import net.barnflix.proxic.start.ServerConfig
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.testcontainers.DockerClientFactory
import java.time.Duration
import java.time.Instant
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertIs
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** Accounts by invitation: once, for 48 hours, and nothing to guess. */
class InvitesTest {
    private var container: FreshDatabase? = null
    private var database: Database? = null
    private var now = Instant.parse("2026-10-25T20:00:00Z")
    private val password = "a perfectly fine passphrase"

    @BeforeTest
    fun start() {
        assumeTrue(
            runCatching { DockerClientFactory.instance().isDockerAvailable }.getOrDefault(false),
            "SKIPPED: Docker is not available (ADR 0001)",
        )
        container =
            TestPostgres.fresh()
        database =
            Database
                .connect(
                    ServerConfig(
                        host = "0.0.0.0",
                        port = 0,
                        databaseUrl = container!!.jdbcUrl,
                        forgeWorkerJar = null,
                        dataRoot = "build/test-invites",
                        secureCookies = false,
                        databasePasswordValue = container!!.password,
                        databaseUserValue = container!!.username,
                    ),
                )!!
                .also { it.migrate() }
        accounts().createUser("RudeLeft", password, Role.ADMIN)
    }

    @AfterTest
    fun stop() {
        database?.close()
        container!!.stop()
    }

    private fun sessions() = Sessions(database!!.dataSource())

    private fun accounts() = Accounts(database!!.dataSource(), sessions())

    private fun invites() = Invites(database!!.dataSource(), accounts(), sessions()) { now }

    private fun admin() = accounts().findByName("RudeLeft")!!.userId

    @Test
    fun `a link makes one account, signs them in, and is then dead`() {
        val invite = invites().create("Sam@Example.com", Role.PLAYER, admin())!!
        assertEquals("sam@example.com", invite.email)
        val peek = assertNotNull(invites().peek(invite.token))
        assertEquals("sam@example.com", peek.email)
        assertEquals("RudeLeft", peek.invitedBy)

        // No username; the invited address is what they sign in with.
        val joined = assertIs<JoinResult.Joined>(invites().join(invite.token, "Sam", password))
        assertEquals(Role.PLAYER, joined.user.role)
        assertEquals("sam@example.com", joined.user.email)
        assertTrue(accounts().login("SAM@example.com ", password) is LoginResult.Success, "the new password signs in")

        // Once: the same link again is no different from a made-up one.
        assertNull(invites().peek(invite.token))
        assertEquals(JoinResult.Invalid, invites().join(invite.token, "Sam2", password))
        assertEquals(JoinResult.Invalid, invites().join("made-up", "Sam3", password))
        assertEquals("JOINED", invites().recent().single().state)
        assertEquals("Sam", invites().recent().single().joinedAs)
    }

    @Test
    fun `a second invitation to one address ends the first`() {
        val first = invites().create("d@example.com", Role.ADMIN, admin())!!
        val second = invites().create("d@example.com", Role.PLAYER, admin())!!
        assertEquals(JoinResult.Invalid, invites().join(first.token, "Dee", password))
        assertEquals(Role.PLAYER, assertIs<JoinResult.Joined>(invites().join(second.token, "Dee", password)).user.role)
    }

    @Test
    fun `48 hours, cancel, and send again each end a link`() {
        val expiring = invites().create("a@example.com", Role.PLAYER, admin())!!
        now = now.plus(Duration.ofHours(48))
        assertNull(invites().peek(expiring.token), "48 hours is the end")
        assertEquals("EXPIRED", invites().recent().single().state)

        val cancelled = invites().create("b@example.com", Role.PLAYER, admin())!!
        assertTrue(invites().cancel(cancelled.inviteId))
        assertEquals(JoinResult.Invalid, invites().join(cancelled.token, "Bee", password))

        val first = invites().create("c@example.com", Role.ADMIN, admin())!!
        val again = assertNotNull(invites().resend(first.inviteId, admin()))
        assertNull(invites().peek(first.token), "the old link died")
        val joined = assertIs<JoinResult.Joined>(invites().join(again.token, "Cee", password))
        assertEquals(Role.ADMIN, joined.user.role, "the role chosen when inviting")
    }

    @Test
    fun `a refusal the person can fix keeps the link alive`() {
        val invite = invites().create("d@example.com", Role.PLAYER, admin())!!
        // The owner's choice: a display name another account has, any capitals.
        val taken = assertIs<JoinResult.Refused>(invites().join(invite.token, " rudeLEFT ", password))
        assertEquals("DISPLAY_NAME_TAKEN", taken.code)
        assertEquals("Someone already uses that name. Try another.", taken.detail)
        assertIs<JoinResult.Refused>(invites().join(invite.token, "Dee", "short"))
        assertIs<JoinResult.Joined>(invites().join(invite.token, "Dee", password))
    }

    @Test
    fun `an invitation to an address that already has an account cannot make a second one`() {
        // Sent before the address became an account (an invitation to one
        // that is one is refused on Admin): the link says why, and makes nothing.
        val invite = invites().create(emailOf("RudeLeft"), Role.PLAYER, admin())!!
        assertTrue(invites().hasAccount(emailOf("RudeLeft")))
        assertFalse(invites().hasAccount("nobody@example.com"))
        val refused = assertIs<JoinResult.Refused>(invites().join(invite.token, "Dee", password))
        assertEquals("EMAIL_TAKEN", refused.code)
        database!!.dataSource().connection.use { connection ->
            connection.createStatement().executeQuery("SELECT count(*) FROM app_user").use { rows ->
                rows.next()
                assertEquals(1, rows.getInt(1), "no second account")
            }
        }
        assertNotNull(invites().peek(invite.token), "the link was given back, not spent")
    }

    @Test
    fun `an administrator who has lost the right makes no more invitations`() {
        val waiting = invites().create("e@example.com", Role.ADMIN, admin())!!
        val was = admin()
        database!!.dataSource().connection.use { c ->
            c.createStatement().use { it.executeUpdate("UPDATE app_user SET role = 'PLAYER' WHERE user_id = '$was'") }
        }
        assertNull(invites().create("f@example.com", Role.ADMIN, was))
        assertNull(invites().resend(waiting.inviteId, was))
        assertNotNull(invites().peek(waiting.token), "a resend refused leaves the old one as it was")
    }

    @Test
    fun `only the code's hash is kept`() {
        val invite = invites().create("e@example.com", Role.PLAYER, admin())!!
        database!!.dataSource().connection.use { connection ->
            connection.createStatement().executeQuery("SELECT token_hash FROM account_invite").use { rows ->
                rows.next()
                assertEquals(SessionTokens.hash(invite.token), rows.getString(1))
                assertTrue(rows.getString(1) != invite.token)
            }
        }
    }

    @Test
    fun `addresses`() {
        assertNull(Emails.normalize("not an email"))
        assertNull(Emails.normalize("a@b"))
        assertEquals("sam@example.com", Emails.normalize("  Sam@Example.COM "))
    }

    @Test
    fun `an account made ends the other invitations waiting for its address`() {
        val first = invites().create("e@example.com", Role.PLAYER, admin())!!
        val second = invites().create("e@example.com", Role.PLAYER, admin())!!
        val other = invites().create("f@example.com", Role.PLAYER, admin())!!
        assertIs<JoinResult.Joined>(invites().join(second.token, "Eve", password))
        assertNull(invites().peek(first.token), "it could never make an account")
        assertEquals(0, invites().recent().count { it.email == "e@example.com" && it.state == "WAITING" })
        assertNotNull(invites().peek(other.token), "another address's still waits")
    }
}
