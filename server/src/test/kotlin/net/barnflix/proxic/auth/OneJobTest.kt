package net.barnflix.proxic.auth

import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.auth.accounts.AccountStatus
import net.barnflix.proxic.auth.accounts.Accounts
import net.barnflix.proxic.auth.accounts.EmailAddresses
import net.barnflix.proxic.auth.accounts.LoginResult
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.auth.accounts.User
import net.barnflix.proxic.auth.links.EmailChanges
import net.barnflix.proxic.auth.links.EmailConfirm
import net.barnflix.proxic.auth.links.JoinResult
import net.barnflix.proxic.auth.links.PasswordResets
import net.barnflix.proxic.auth.links.ResetResult
import net.barnflix.proxic.auth.signin.Sessions
import net.barnflix.proxic.base.Database
import net.barnflix.proxic.base.FailingDataSource
import net.barnflix.proxic.createUser
import net.barnflix.proxic.emailOf
import net.barnflix.proxic.start.ServerConfig
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.testcontainers.DockerClientFactory
import javax.sql.DataSource
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertIs
import kotlin.test.assertNotNull
import kotlin.test.assertNull

/**
 * An account's jobs of several saves are done as one or
 * not at all: the last save of each fails here, and nothing before it stays.
 */
class OneJobTest {
    private var container: FreshDatabase? = null
    private var database: Database? = null
    private val old = "a perfectly fine passphrase"
    private val new = "a brand new passphrase"
    private lateinit var pat: User

    @BeforeTest
    fun start() {
        assumeTrue(
            runCatching { DockerClientFactory.instance().isDockerAvailable }.getOrDefault(false),
            "SKIPPED: Docker is not available (ADR 0001)",
        )
        container = TestPostgres.fresh()
        database =
            Database
                .connect(
                    ServerConfig(
                        host = "0.0.0.0",
                        port = 0,
                        databaseUrl = container!!.jdbcUrl,
                        forgeWorkerJar = null,
                        dataRoot = "build/test-one-job",
                        databasePasswordValue = container!!.password,
                        databaseUserValue = container!!.username,
                    ),
                )!!
                .also { it.migrate() }
        pat = accounts().createUser("Pat", old, Role.PLAYER)
    }

    @AfterTest
    fun stop() {
        database?.close()
        container?.stop()
    }

    private fun source() = database!!.dataSource()

    private fun accounts(source: DataSource = source()) = Accounts(source, Sessions(source))

    private fun login(password: String) = accounts().login(emailOf("Pat"), password)

    private fun breaking(
        at: String,
        job: (DataSource) -> Unit,
    ) {
        assertFailsWith<FailingDataSource.Broke> { job(FailingDataSource(source(), at)) }
    }

    @Test
    fun `a password change that cannot end the sessions changes nothing`() {
        val session = assertIs<LoginResult.Success>(login(old))

        breaking("UPDATE user_session SET revoked_at") { accounts(it).changePassword(pat.userId, new) }

        assertIs<LoginResult.Success>(login(old), "the old password still signs in")
        assertIs<LoginResult.Failed>(login(new), "and the new one does not")
        assertNotNull(Sessions(source()).authenticate(session.token), "still signed in")

        // And when nothing fails, all of it happens.
        accounts().changePassword(pat.userId, new)
        assertIs<LoginResult.Success>(login(new))
        assertNull(Sessions(source()).authenticate(session.token))
    }

    @Test
    fun `a sign-in still being checked when the password changes opens nothing`() {
        val meanwhile = FailingDataSource(source(), "FOR SHARE") { accounts().changePassword(pat.userId, new) }
        assertIs<LoginResult.Failed>(accounts(meanwhile).login(emailOf("Pat"), old))
        assertIs<LoginResult.Success>(login(new))
    }

    @Test
    fun `disabling an account that cannot end the sessions leaves it as it was`() {
        breaking("UPDATE user_session SET revoked_at") {
            accounts(it).setStatus(pat.userId, AccountStatus.DISABLED)
        }
        assertIs<LoginResult.Success>(login(old))
    }

    @Test
    fun `a reset link whose sign-in fails is still good, and the old password still works`() {
        val (token, _) = PasswordResets(source(), accounts(), Sessions(source())).create(pat.userId, null, pat.email)!!

        breaking("INSERT INTO user_session") {
            PasswordResets(it, accounts(it), Sessions(it)).redeem(token, new)
        }

        assertIs<LoginResult.Success>(login(old), "the password did not change")
        val again = PasswordResets(source(), accounts(), Sessions(source())).redeem(token, new)
        assertIs<ResetResult.Done>(again, "the link still works")
        assertIs<LoginResult.Success>(login(new))
    }

    @Test
    fun `a new reset link that cannot be saved leaves the earlier one working`() {
        val resets = PasswordResets(source(), accounts(), Sessions(source()))
        val (token, _) = resets.create(pat.userId, null, pat.email)!!
        breaking("INSERT INTO password_reset") {
            PasswordResets(it, accounts(it), Sessions(it)).create(pat.userId, null, pat.email)
        }
        assertIs<ResetResult.Done>(resets.redeem(token, new))
    }

    @Test
    fun `an invitation that cannot be sent again leaves the first link working`() {
        val invites = accounts().invites()
        val rude = accounts().createUser("RudeLeft", old, Role.ADMIN).userId
        val first = invites.create("finn@example.test", Role.PLAYER, rude)!!
        breaking("INSERT INTO account_invite") { accounts(it).invites().resend(first.inviteId, rude) }
        assertNotNull(invites.peek(first.token))
    }

    @Test
    fun `an invitation whose sign-in fails makes no account, and its link still works`() {
        val rude = accounts().createUser("RudeLeft", old, Role.ADMIN).userId
        val invite = accounts().invites().create("finn@example.test", Role.PLAYER, rude)!!
        breaking("INSERT INTO user_session") { accounts(it).invites().join(invite.token, "Finn", new) }
        assertNull(accounts().findByEmail("finn@example.test"), "no account was left half made")
        assertIs<JoinResult.Joined>(accounts().invites().join(invite.token, "Finn", new), "the link still works")
    }

    @Test
    fun `an email change that cannot be saved leaves its link working`() {
        val token = EmailChanges(source()).create(pat.userId, "pat.new@example.test")!!
        breaking("UPDATE app_user SET email") { EmailChanges(it).confirm(token) }
        assertIs<EmailConfirm.Done>(EmailChanges(source()).confirm(token), "the link still works")
        assertEquals("pat.new@example.test", EmailAddresses(source()).of(pat.userId))
    }

    @Test
    fun `an address taken at the last moment is refused, and the link is spent`() {
        val token = EmailChanges(source()).create(pat.userId, "sam@example.test")!!
        val beaten =
            FailingDataSource(source(), "UPDATE app_user SET email") { accounts().createUser("Sam", old, Role.PLAYER) }
        assertIs<EmailConfirm.Refused>(EmailChanges(beaten).confirm(token))
        assertIs<EmailConfirm.Invalid>(EmailChanges(source()).confirm(token))
        assertEquals(emailOf("Pat"), EmailAddresses(source()).of(pat.userId))
    }
}
