package net.barnflix.proxic.auth.signin

import io.ktor.server.testing.testApplication
import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.TEST_PASSWORD
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.auth.accounts.AccountStatus
import net.barnflix.proxic.auth.accounts.Accounts
import net.barnflix.proxic.auth.accounts.AdminTool
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.base.Database
import net.barnflix.proxic.base.LogLines
import net.barnflix.proxic.call
import net.barnflix.proxic.createUser
import net.barnflix.proxic.emailOf
import net.barnflix.proxic.findByName
import net.barnflix.proxic.module
import net.barnflix.proxic.session
import net.barnflix.proxic.signIn
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/**
 * Authentication events.
 *
 * They cover signing in, signing out, changing a password, and an
 * administrator disabling an account.
 *
 * The last test is the one that matters. A password, a raw session token, a
 * CSRF token or a password hash is never logged, and a prohibition nothing
 * checks is a prohibition until somebody adds a helpful `log.info("login
 * for $u with $p")`. This captures what the server ACTUALLY wrote and reads
 * it back.
 */
class AuthEventsTest {
    private var container: FreshDatabase? = null
    private val password = TEST_PASSWORD

    // Everything the server logs: the events come from several loggers (the
    // Ktor application, and Accounts), and a test that watched only one would
    // pass while the other leaked.
    private val log = LogLines()

    @BeforeTest
    fun start() {
        container =
            TestPostgres.fresh()
    }

    @AfterTest
    fun stop() {
        log.close()
        container?.stop()
    }

    private fun config() = container!!.config("build/test-auth-events")

    private fun seed(): Accounts {
        val database = Database.connect(config())!!.also { it.migrate() }
        val sessions = Sessions(database.dataSource())
        return Accounts(database.dataSource(), sessions).also {
            it.createUser("RudeLeft", password, Role.ADMIN)
        }
    }

    private fun events(): List<String> = log.lines.filter { it.startsWith("auth event=") }

    /** The events it names, actually emitted. */
    @Test
    fun `signing in, out and failing are all recorded`() =
        testApplication {
            val accounts = seed()
            application { module(config()) }

            // A failure, a success, and a sign-out.
            signIn("RudeLeft", "wrong")
            // Signing out takes the CSRF token, as the page sends it.
            call(session("RudeLeft"), "POST", "/api/auth/logout")

            val recorded = events()
            for (event in listOf("LOGIN_FAILURE", "LOGIN_SUCCESS", "LOGOUT", "USER_CREATED")) {
                assertTrue(
                    recorded.any { it.contains("event=$event") },
                    "no $event event; recorded: $recorded",
                )
            }

            // The attempted email IS recorded, which is
            // what makes a brute-force attempt legible.
            assertTrue(
                recorded.any { it.contains("event=LOGIN_FAILURE") && it.contains("account=r***@") },
                "a failed login did not name the attempted user: $recorded",
            )

            // An administrator disabling an account is an event too.
            accounts.setStatus(accounts.findByName("RudeLeft")!!.userId, AccountStatus.DISABLED)
            assertTrue(
                events().any { it.contains("event=USER_DISABLED") },
                "disabling an account was not recorded",
            )
        }

    /**
     * One event each: a password changed on the Account page; the Admin
     * page's disable, enable, role change and sign-out; and arena-admin's
     * set-password and revoke-sessions, as what they are.
     */
    @Test
    fun `every account change is recorded once, wherever it is made`() =
        testApplication {
            val accounts = seed()
            application { module(config()) }
            val passwords = """{"currentPassword":"$password","newPassword":"another fine passphrase"}"""
            call(session("RudeLeft"), "POST", "/api/auth/password", passwords)
            assertEquals(
                1,
                events().count { it.contains("event=PASSWORD_CHANGED") },
                "the Account page's change: ${events()}",
            )

            val database = Database.connect(config())!!
            val sessions = Sessions(database.dataSource())
            val pat = accounts.createUser("Pat", password, Role.PLAYER)
            val admin =
                net.barnflix.proxic.admin
                    .AdminAccounts(database.dataSource(), accounts, sessions)
            admin.setStatus(pat.userId, AccountStatus.DISABLED)
            admin.setStatus(pat.userId, AccountStatus.ACTIVE)
            admin.setRole(pat.userId, Role.ADMIN)
            admin.signOutEverywhere(pat.userId)
            val mailed = mutableListOf<String>()
            val tool =
                AdminTool(accounts, sessions, database.dataSource(), { password.toCharArray() }) {
                    mailed += it.displayName
                }
            tool.run(listOf("set-password", emailOf("Pat")))
            tool.run(listOf("revoke-sessions", emailOf("Pat")))

            val recorded = events()
            for (
            (event, times) in listOf(
                "USER_DISABLED" to 1,
                "USER_ENABLED" to 1,
                "ROLE_CHANGED" to 1,
                "SESSION_REVOKED" to 2,
                "ADMIN_PASSWORD_RESET" to 1,
                "PASSWORD_CHANGED" to 2,
            )
            ) {
                assertEquals(
                    times,
                    recorded.count { it.contains("event=$event ") },
                    "$event: $recorded",
                )
            }
            assertTrue(recorded.any { it.contains("event=ROLE_CHANGED") && it.contains("role=ADMIN") }, "$recorded")
            // set-password sends "Your password was changed", as the page does.
            assertEquals(listOf("Pat"), mailed)
            database.close()
        }

    /**
     * Never the password, the raw token, the CSRF token or
     * the hash.
     *
     * Checked against everything the server wrote, not just the
     * auth events: a leak would most likely arrive as some other
     * line somebody added for debugging.
     */
    @Test
    fun `no credential of any kind reaches the log`() =
        testApplication {
            seed()
            application { module(config()) }

            val signedIn = session("RudeLeft")

            // Also exercise a wrong password, because a failure
            // handler is where a "helpful" log line tends to go.
            signIn("RudeLeft", "hunter2-not-the-real-one")

            val everything = log.lines.joinToString("\n")
            for (
            (what, secret) in
            listOf(
                "the password" to password,
                "a wrong password" to "hunter2-not-the-real-one",
                "the session token" to signedIn.token,
                "the CSRF token" to signedIn.csrf,
            )
            ) {
                assertTrue(secret !in everything, "$what reached the log")
            }

            // And no Argon2 hash, which is neither a password nor
            // safe to scatter through a log file.
            assertTrue("\$argon2" !in everything, "a password hash reached the log")
        }
}
