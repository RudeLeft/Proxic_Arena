package net.barnflix.proxic.auth

import net.barnflix.proxic.Database
import net.barnflix.proxic.FailingDataSource
import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.ServerConfig
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.createUser
import net.barnflix.proxic.emailOf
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
 * F-0241-B (C28) -- an account's jobs of several saves are done as one or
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
        val computer = DeviceLinks(source()).let { it.link(it.makeCode(pat.userId).code, "PC") }
        assertNotNull(computer)

        breaking("UPDATE user_session SET revoked_at") { accounts(it).changePassword(pat.userId, new) }

        assertIs<LoginResult.Success>(login(old), "the old password still signs in")
        assertIs<LoginResult.Failed>(login(new), "and the new one does not")
        assertNotNull(Sessions(source()).authenticate(session.token), "still signed in")
        assertNotNull(DeviceLinks(source()).authenticate(computer.token), "the computer is still linked")

        // And when nothing fails, all of it happens.
        accounts().changePassword(pat.userId, new)
        assertIs<LoginResult.Success>(login(new))
        assertNull(Sessions(source()).authenticate(session.token))
        assertNull(DeviceLinks(source()).authenticate(computer.token))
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
        val (token, _) = PasswordResets(source(), accounts(), Sessions(source())).create(pat.userId, null)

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
        val (token, _) = resets.create(pat.userId, null)
        breaking("INSERT INTO password_reset") {
            PasswordResets(it, accounts(it), Sessions(it)).create(pat.userId, null)
        }
        assertIs<ResetResult.Done>(resets.redeem(token, new))
    }

    @Test
    fun `an invitation that cannot be sent again leaves the first link working`() {
        val invites = accounts().invites()
        val first = invites.create("finn@example.test", Role.PLAYER, pat.userId)!!
        breaking("INSERT INTO account_invite") { accounts(it).invites().resend(first.inviteId, pat.userId) }
        assertNotNull(invites.peek(first.token))
    }

    @Test
    fun `a link code whose computer cannot be saved is not spent`() {
        val links = DeviceLinks(source())
        val code = links.makeCode(pat.userId).code
        breaking("INSERT INTO device_link") { DeviceLinks(it).link(code, "PC") }
        assertEquals("PC", assertNotNull(links.link(code, "PC")).let { links.list(pat.userId).single().name })
    }
}
