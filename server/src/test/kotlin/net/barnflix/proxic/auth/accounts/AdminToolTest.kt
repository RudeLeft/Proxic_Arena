package net.barnflix.proxic.auth.accounts

import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.admin.AdminAccounts
import net.barnflix.proxic.admin.AdminChange
import net.barnflix.proxic.auth.signin.Sessions
import net.barnflix.proxic.base.Database
import net.barnflix.proxic.base.FailingDataSource
import net.barnflix.proxic.emailOf
import net.barnflix.proxic.findByName
import net.barnflix.proxic.start.ServerConfig
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.testcontainers.DockerClientFactory
import java.util.concurrent.CompletableFuture
import java.util.concurrent.TimeUnit
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertIs
import kotlin.test.assertNotEquals
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

/**
 * The administration tool.
 *
 * It is the host's way in when no admin can sign in, which makes its
 * refusals more important than its successes.
 */
class AdminToolTest {
    private var container: FreshDatabase? = null
    private var database: Database? = null
    private lateinit var tool: AdminTool
    private lateinit var accounts: Accounts
    private lateinit var sessions: Sessions

    /**
     * A prompt that answers from a script.
     *
     * It REPEATS its last answer rather than running out. The first
     * version returned null once exhausted, so a test that created
     * two accounts silently got "no interactive terminal" for the
     * second — the failure looked like a product bug and was a
     * harness bug.
     */
    private class ScriptedPrompt(
        private vararg val answers: String,
    ) : PasswordPrompt {
        private var index = 0

        override fun read(prompt: String): CharArray? {
            val answer = answers.getOrNull(index) ?: answers.last()
            index++
            return answer.toCharArray()
        }
    }

    /** Always answers the same password; for tests that create several users. */
    private class FixedPrompt(
        private val password: String,
    ) : PasswordPrompt {
        override fun read(prompt: String): CharArray = password.toCharArray()
    }

    private val goodPassword = "a perfectly fine passphrase"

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
                        dataRoot = "build/test-data",
                        databasePasswordValue = container!!.password,
                        databaseUserValue = container!!.username,
                    ),
                )!!
                .also { it.migrate() }

        sessions = Sessions(database!!.dataSource())
        accounts = Accounts(database!!.dataSource(), sessions)
        tool = toolWith(FixedPrompt(goodPassword))
    }

    private fun toolWith(prompt: PasswordPrompt) = AdminTool(accounts, sessions, database!!.dataSource(), prompt)

    @AfterTest
    fun stop() {
        database?.close()
        container?.stop()
    }

    // --- The refusal that matters most ---------------

    @Test
    fun `a password on the command line is REFUSED, not used`() {
        // Refused rather than accepted-with-a-warning: a
        // warning leaves the password in shell history and in every
        // process listing, and the account exists with a
        // compromised password from its first second.
        for (args in listOf(
            listOf("create", emailOf("RudeLeft"), "--name", "RudeLeft", "--password", "hunter2"),
            listOf("create", emailOf("RudeLeft"), "--name", "RudeLeft", "--password=hunter2"),
            listOf("set-password", emailOf("RudeLeft"), "--password", "hunter2"),
        )) {
            val result = tool.run(args)
            assertEquals(1, result.exitCode, "accepted: $args")
            assertTrue(result.message.contains("command line"), result.message)
            // Nothing was created along the way.
            assertNull(accounts.findByName("RudeLeft"), "a user was created anyway")
        }
    }

    @Test
    fun `--password-stdin still refuses a password in an argument`() {
        // The automation path must not become a loophole. These are
        // the shapes someone would reach for first.
        for (args in listOf(
            listOf("create", emailOf("RudeLeft"), "--name", "RudeLeft", "--password-stdin", "--password", "hunter2"),
            listOf("create", emailOf("RudeLeft"), "--name", "RudeLeft", "--password=hunter2", "--password-stdin"),
        )) {
            assertEquals(1, tool.run(args).exitCode, "accepted: $args")
            assertNull(accounts.findByName("RudeLeft"))
        }
    }

    @Test
    fun `without a terminal the tool refuses rather than reading a pipe`() {
        // A prompt that cannot reach a terminal returns null. Piping a
        // password in is exactly the case that is excluded, because it
        // means the password came from a file or a script.
        val piped = toolWith { null }
        val result = piped.run(listOf("create", emailOf("RudeLeft"), "--name", "RudeLeft", "--admin"))
        assertEquals(1, result.exitCode)
        assertTrue(result.message.contains("interactive terminal"), result.message)
        assertNull(accounts.findByName("RudeLeft"))
    }

    @Test
    fun `a mistyped repeat does not create the account`() {
        // A typo in a password nobody can see is a lockout, so the
        // tool asks twice and refuses a mismatch.
        val mismatched = toolWith(ScriptedPrompt(goodPassword, "something else entirely"))
        val result = mismatched.run(listOf("create", emailOf("RudeLeft"), "--name", "RudeLeft", "--admin"))
        assertEquals(1, result.exitCode)
        // Owner 2026-11-29: said as a mismatch, not as "at least 12 characters".
        assertEquals("The two passwords don't match.", result.message)
        assertNull(accounts.findByName("RudeLeft"))
    }

    @Test
    fun `set-password says a mistyped repeat does not match, and keeps the old password`() {
        tool.run(listOf("create", emailOf("Player"), "--name", "Player"))
        val mismatched = toolWith(ScriptedPrompt("a different long passphrase", "a different long passphrasf"))
        val result = mismatched.run(listOf("set-password", emailOf("Player")))
        assertEquals(1, result.exitCode)
        assertEquals("The two passwords don't match.", result.message)
        assertTrue(accounts.login(emailOf("Player"), goodPassword) is LoginResult.Success)
    }

    @Test
    fun `--password-stdin keeps a passphrase's spaces and drops only the line break`() {
        val piped =
            AdminTool(
                accounts,
                sessions,
                database!!.dataSource(),
                stdin = "  my long passphrase  \n".byteInputStream(),
            )
        val result = piped.run(listOf("create", emailOf("Spacey"), "--name", "Spacey", "--password-stdin"))
        assertEquals(0, result.exitCode, result.message)
        assertTrue(accounts.login(emailOf("Spacey"), "  my long passphrase  ") is LoginResult.Success)
        assertTrue(accounts.login(emailOf("Spacey"), "my long passphrase") is LoginResult.Failed)
    }

    // --- creating accounts ------------------------------------------

    @Test
    fun `create makes an account that can log in`() {
        val result = tool.run(listOf("create", emailOf("RudeLeft"), "--name", "RudeLeft", "--admin"))
        assertEquals(0, result.exitCode, result.message)

        val user = assertNotNull(accounts.findByName("RudeLeft"))
        assertEquals(Role.ADMIN, user.role)
        assertTrue(accounts.login(emailOf("RudeLeft"), goodPassword) is LoginResult.Success)
    }

    @Test
    fun `a user created without --admin is a player`() {
        tool.run(listOf("create", emailOf("Player"), "--name", "Player"))
        assertEquals(Role.PLAYER, accounts.findByName("Player")?.role)
    }

    @Test
    fun `duplicates, bad names and weak passwords are refused`() {
        // The email is taken now, whatever its case: a second account is refused.
        assertEquals(0, tool.run(listOf("create", emailOf("RudeLeft"), "--name", "RudeLeft", "--admin")).exitCode)

        assertEquals(
            1,
            tool.run(listOf("create", emailOf("RudeLeft"), "--name", "RudeLeft")).exitCode,
            "duplicate accepted",
        )
        assertEquals(
            1,
            tool.run(listOf("create", "RUDELEFT@Example.Test", "--name", "Other")).exitCode,
            "case variant accepted",
        )
        assertEquals(1, tool.run(listOf("create", "other@example.test", "--name", "RUDELEFT")).exitCode, "name taken")
        assertEquals(1, tool.run(listOf("create", emailOf("has spaces"), "--name", "has spaces")).exitCode)

        val weak = toolWith(ScriptedPrompt("short", "short"))
        assertEquals(
            1,
            weak.run(listOf("create", emailOf("Another"), "--name", "Another")).exitCode,
            "weak password accepted",
        )
        assertNull(accounts.findByName("Another"))
    }

    // --- Not leaving the installation unusable --------------

    @Test
    fun `the last active administrator cannot be disabled`() {
        // There is no second tool to recover with: THIS is
        // the recovery tool, so locking yourself out of it is
        // unrecoverable short of editing the database by hand.
        tool.run(listOf("create", emailOf("RudeLeft"), "--name", "RudeLeft", "--admin"))

        val result = tool.run(listOf("disable", emailOf("RudeLeft")))
        assertEquals(1, result.exitCode, "the only admin was disabled")
        assertTrue(result.message.contains("only active administrator"), result.message)
        assertEquals(AccountStatus.ACTIVE, accounts.findByName("RudeLeft")?.status)
    }

    @Test
    fun `an administrator can be disabled once another exists`() {
        // The negative control: a refusal that always refuses would
        // pass the test above and make the tool useless.
        tool.run(listOf("create", emailOf("RudeLeft"), "--name", "RudeLeft", "--admin"))
        tool.run(listOf("create", emailOf("Second"), "--name", "Second", "--admin"))

        assertEquals(0, tool.run(listOf("disable", emailOf("RudeLeft"))).exitCode)
        assertEquals(AccountStatus.DISABLED, accounts.findByName("RudeLeft")?.status)
    }

    @Test
    fun `disabling a player is never blocked`() {
        tool.run(listOf("create", emailOf("RudeLeft"), "--name", "RudeLeft", "--admin"))
        tool.run(listOf("create", emailOf("Player"), "--name", "Player"))
        val disabled = tool.run(listOf("disable", emailOf("Player")))
        assertEquals(0, disabled.exitCode)
        // Never "is now DISABLED and their sessions were revoked".
        assertEquals("Player is now disabled and signed out everywhere.", disabled.message)
        assertEquals("Player is now active.", tool.run(listOf("enable", emailOf("Player"))).message)
    }

    // --- sessions ---------------------------------------------------

    @Test
    fun `disabling a user ends their sessions`() {
        tool.run(listOf("create", emailOf("RudeLeft"), "--name", "RudeLeft", "--admin"))
        tool.run(listOf("create", emailOf("Player"), "--name", "Player"))
        val token = (accounts.login(emailOf("Player"), goodPassword) as LoginResult.Success).token
        assertNotNull(sessions.authenticate(token))

        tool.run(listOf("disable", emailOf("Player")))
        assertNull(sessions.authenticate(token))
    }

    @Test
    fun `set-password changes the password and revokes sessions`() {
        tool.run(listOf("create", emailOf("Player"), "--name", "Player"))
        val token = (accounts.login(emailOf("Player"), goodPassword) as LoginResult.Success).token

        val changed = toolWith(ScriptedPrompt("a different long passphrase", "a different long passphrase"))
        val result = changed.run(listOf("set-password", emailOf("Player")))
        assertEquals(0, result.exitCode, result.message)
        // It names the player and says their devices were signed out.
        assertEquals("Password changed for Player, and they are signed out everywhere.", result.message)

        assertNull(sessions.authenticate(token))
        assertTrue(accounts.login(emailOf("Player"), "a different long passphrase") is LoginResult.Success)
    }

    @Test
    fun `set-password refuses a password that holds the player's name, and says why`() {
        tool.run(listOf("create", emailOf("Player"), "--name", "Rosalind"))
        val named = toolWith(ScriptedPrompt("rosalind keeps goblins", "rosalind keeps goblins"))

        val result = named.run(listOf("set-password", emailOf("Player")))

        assertNotEquals(0, result.exitCode)
        assertTrue("name" in result.message, result.message)
        assertTrue(accounts.login(emailOf("Player"), goodPassword) is LoginResult.Success)
    }

    @Test
    fun `revoke-sessions signs a user out everywhere`() {
        // The operator's version of "sign out everywhere",
        // for when a session is suspected rather than known bad.
        tool.run(listOf("create", emailOf("Player"), "--name", "Player"))
        val tokens =
            (1..3).map {
                (accounts.login(emailOf("Player"), goodPassword) as LoginResult.Success).token
            }

        val result = tool.run(listOf("revoke-sessions", emailOf("Player")))
        assertEquals(0, result.exitCode)
        // Words, never "Revoked 3 session(s)".
        assertEquals("Signed Player out of 3 devices.", result.message)
        assertTrue(tokens.all { sessions.authenticate(it) == null })
    }

    // --- listing and usage ------------------------------------------

    @Test
    fun `list shows accounts without showing hashes`() {
        tool.run(listOf("create", emailOf("RudeLeft"), "--name", "RudeLeft", "--admin"))
        val result = tool.run(listOf("list"))

        assertEquals(0, result.exitCode)
        assertTrue(result.message.contains("RudeLeft"))
        assertTrue(result.message.contains("ADMIN"))
        // A password hash in terminal output ends up in scrollback,
        // screenshots and support threads.
        assertTrue(!result.message.contains("argon2"), result.message)
        assertTrue(!result.message.contains(goodPassword), result.message)
    }

    /** The tool keeps sign-up's 1-12 character name. */
    @Test
    fun `create refuses a display name sign-up would refuse`() {
        val long = tool.run(listOf("create", emailOf("pat"), "--name", "Patricia Longname"))
        assertEquals(1, long.exitCode, long.message)
        assertTrue(long.message.contains("at most 12"), long.message)
        val fromUsername = tool.run(listOf("create", emailOf("averyveryverylongname")))
        assertEquals(1, fromUsername.exitCode, fromUsername.message)
        assertTrue(fromUsername.message.contains("--name"), fromUsername.message)
        assertEquals(null, accounts.findByName("averyveryverylongname"))
        assertEquals(0, tool.run(listOf("create", emailOf("averyveryverylongname"), "--name", "Avery")).exitCode)
    }

    /** The host's way to give an account its email. */
    @Test
    fun `set-email moves the address an account signs in with, and refuses one in use`() {
        tool.run(listOf("create", emailOf("RudeLeft"), "--name", "RudeLeft", "--admin"))
        tool.run(listOf("create", emailOf("Player"), "--name", "Player"))
        val moved = tool.run(listOf("set-email", emailOf("Player"), "New.Player@Example.Test"))
        assertEquals(0, moved.exitCode, moved.message)
        assertTrue(moved.message.startsWith("Player now signs in with new.player@example.test."), moved.message)
        assertTrue(accounts.login("new.player@example.test", goodPassword) is LoginResult.Success)
        assertTrue(accounts.login(emailOf("Player"), goodPassword) is LoginResult.Failed, "the old address is done")
        val taken = tool.run(listOf("set-email", "new.player@example.test", emailOf("RudeLeft")))
        assertEquals(1, taken.exitCode, taken.message)
        assertEquals(1, tool.run(listOf("set-email", "new.player@example.test", "not an email")).exitCode)
        assertEquals(1, tool.run(listOf("set-email", "nobody@example.test", "x@example.test")).exitCode)
    }

    @Test
    fun `create needs an email and a display name`() {
        val noName = tool.run(listOf("create", emailOf("Pat")))
        assertEquals(1, noName.exitCode)
        assertEquals("Give a display name with --name <display name>.", noName.message)
        val noEmail = tool.run(listOf("create", "pat", "--name", "Pat"))
        assertEquals(1, noEmail.exitCode)
        assertTrue(noEmail.message.contains("is not an email address"), noEmail.message)
        assertNull(accounts.findByName("Pat"))
    }

    /** The "password was changed" email failing never undoes the change. */
    @Test
    fun `set-password stands when its email cannot be sent`() {
        tool.run(listOf("create", emailOf("pat"), "--name", "pat"))
        val failing =
            AdminTool(accounts, sessions, database!!.dataSource(), FixedPrompt("another fine passphrase")) {
                error("no mail server")
            }
        assertEquals(0, failing.run(listOf("set-password", emailOf("pat"))).exitCode)
        assertTrue(accounts.login(emailOf("pat"), "another fine passphrase") is LoginResult.Success)
    }

    @Test
    fun `an unknown command explains itself`() {
        val result = tool.run(listOf("wibble"))
        assertEquals(1, result.exitCode)
        assertTrue(result.message.contains("arena-admin"), result.message)
        assertTrue(result.message.contains("create"), result.message)
    }

    @Test
    fun `commands against a missing user fail cleanly`() {
        for (args in listOf(
            listOf("disable", emailOf("nobody")),
            listOf("enable", emailOf("nobody")),
            listOf("set-password", emailOf("nobody")),
            listOf("revoke-sessions", emailOf("nobody")),
        )) {
            val result = tool.run(args)
            assertEquals(1, result.exitCode, "$args")
            assertTrue(result.message.contains("No account with the email"), result.message)
        }
    }

    @Test
    fun `the tool and the Admin page at once cannot disable the last two administrators`() {
        tool.run(listOf("create", emailOf("RudeLeft"), "--name", "RudeLeft", "--admin"))
        tool.run(listOf("create", emailOf("Second"), "--name", "Second", "--admin"))
        val source = database!!.dataSource()
        val second = accounts.findByName("Second")!!.userId
        val page = AdminAccounts(source, accounts, sessions)
        var other: CompletableFuture<AdminChange>? = null
        // The page's change arrives when the tool has checked and is about to save.
        val meeting =
            FailingDataSource(source, "UPDATE app_user SET status") {
                other = CompletableFuture.supplyAsync { page.setStatus(second, AccountStatus.DISABLED) }
                runCatching { other!!.get(2, TimeUnit.SECONDS) }
            }
        val result =
            AdminTool(Accounts(meeting, Sessions(meeting)), sessions, meeting, FixedPrompt(goodPassword))
                .run(listOf("disable", emailOf("RudeLeft")))
        assertEquals(0, result.exitCode, result.message)
        assertIs<AdminChange.Refused>(other!!.get(30, TimeUnit.SECONDS))
        assertEquals(AccountStatus.ACTIVE, accounts.findByName("Second")?.status)
    }
}
