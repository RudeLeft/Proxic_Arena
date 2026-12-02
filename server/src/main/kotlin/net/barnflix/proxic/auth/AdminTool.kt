package net.barnflix.proxic.auth

import net.barnflix.proxic.Database
import net.barnflix.proxic.PlayerWords
import net.barnflix.proxic.ServerConfig
import java.io.ByteArrayOutputStream
import java.io.InputStream
import javax.sql.DataSource
import kotlin.system.exitProcess

// Account administration — PHASE_03 §3.56–§3.64, §3.110, §3.150.
//
// §3.57 forbids shipping or auto-creating default credentials, and
// §3.112 forbids an open registration API, so this tool was the
// registration path. Since spec 0014 an account can also come from an
// invitation link's sign-up page (InviteRoutes.kt); there is still no
// open registration.
//
// Run in the deployed container, e.g.:
//
//   docker compose exec arena-server /app/bin/arena-admin create <username>
//
// §3.58 is the rule that shapes it: a password must never appear in
// command-line arguments, shell history, Compose YAML or Git. So it
// is never accepted as an argument — only read interactively, and
// only from a real terminal.

/**
 * The outcome of one command, as a value.
 *
 * Returning rather than exiting lets the whole tool be tested
 * without a subprocess, which is what makes §3.139's "a password on
 * the command line is refused" a real assertion instead of a
 * promise.
 */
data class AdminResult(
    val exitCode: Int,
    val message: String,
) {
    companion object {
        fun ok(message: String) = AdminResult(0, message)

        fun failure(message: String) = AdminResult(1, message)
    }
}

/** Reads a password without echoing it. Replaced in tests. */
fun interface PasswordPrompt {
    /** Null when no interactive terminal is available. */
    fun read(prompt: String): CharArray?
}

object ConsolePasswordPrompt : PasswordPrompt {
    override fun read(prompt: String): CharArray? {
        // System.console() is null when stdin is a pipe or a file,
        // which is exactly the case where a password would end up
        // in a script or a log. Refusing there is deliberate.
        val console = System.console() ?: return null
        return console.readPassword(prompt)
    }
}

class AdminTool(
    private val accounts: Accounts,
    private val sessions: Sessions,
    private val dataSource: DataSource,
    private val prompt: PasswordPrompt = ConsolePasswordPrompt,
    /** Where `--password-stdin` reads from. Replaced in tests. */
    private val stdin: InputStream = System.`in`,
    /**
     * "Your password was changed", as the Account page and a reset link
     * send it (spec 0026). Nothing when no email is set up; a failure is
     * logged by the sender and never undoes the change.
     * Last, so a trailing lambda is still this.
     */
    private val passwordChanged: (User) -> Unit = {},
) {
    private val log = org.slf4j.LoggerFactory.getLogger(AdminTool::class.java)

    /**
     * [run], with the database's failures said in one plain line: with
     * Postgres down the tool printed a stack trace after the pool's
     * ten-second wait (until 2026-11-04).
     */
    fun runSafely(args: List<String>): AdminResult =
        try {
            run(args)
        } catch (e: java.sql.SQLException) {
            // Spec 0115 (W3-033): nothing of the driver's goes on the line.
            // Owner 2026-11-29: nor its message in the log, which can carry
            // a URL or host; the kind, SQL state and root cause class only,
            // as the server's own log line (Database.describeFailure).
            log.warn("arena-admin: database unreachable: {}", Database.describeFailure(e))
            AdminResult.failure("The database could not be reached. Check that it is running.")
        }

    fun run(args: List<String>): AdminResult {
        // §3.58, §3.139 — a password given as an argument is
        // REFUSED, not used and warned about. Warning would leave it
        // in shell history and in whatever logged the command line,
        // and the account would exist with a compromised password.
        // Exactly `--password` or `--password=...`, NOT a prefix
        // match: `--password-stdin` also starts with "--password",
        // and the first version of this guard refused the very
        // automation path it was meant to leave open.
        args.firstOrNull { it == "--password" || it.startsWith("--password=") }?.let {
            return AdminResult.failure(
                "Refusing: a password must not be passed on the command line.\n" +
                    "It would be kept in shell history and in process listings.\n" +
                    "Run the command without it and type the password when asked.",
            )
        }

        return when (args.firstOrNull()) {
            "create" -> create(args.drop(1))
            "list" -> list()
            "disable" -> setStatus(args.drop(1), AccountStatus.DISABLED)
            "enable" -> setStatus(args.drop(1), AccountStatus.ACTIVE)
            "set-password" -> setPassword(args.drop(1))
            "revoke-sessions" -> revokeSessions(args.drop(1))
            else -> AdminResult.failure(USAGE)
        }
    }

    private fun create(args: List<String>): AdminResult {
        val username =
            args.getOrNull(0)
                ?: return AdminResult.failure("Usage: create <username> [--admin] [--name <display>]")
        val role = if (args.contains("--admin")) Role.ADMIN else Role.PLAYER
        val displayName = args.indexOf("--name").let { if (it >= 0) args.getOrNull(it + 1) else null }

        Usernames.rejectionReason(username)?.let { return AdminResult.failure(it) }
        // Spec 0041 — the same 1-12 characters as signing up. A username
        // too long to be the name is refused rather than shown cut short.
        DisplayNames.rejectionReason(displayName ?: username)?.let { reason ->
            val hint = if (displayName == null) " Give one with --name <display name>." else ""
            return AdminResult.failure(reason + hint)
        }
        if (accounts.findByUsername(username) != null) {
            // §3.60. Named plainly here: this is an operator at a
            // terminal, not a login form, so there is no
            // username-enumeration concern to balance.
            return AdminResult.failure("A user named \"$username\" already exists.")
        }

        val password =
            when (val choice = passwordFor(args)) {
                is PasswordChoice.Refused -> return AdminResult.failure(choice.words)
                is PasswordChoice.Chosen -> choice.password
            }

        val user = accounts.createUser(username, password, role, (displayName ?: username).trim())
        return AdminResult.ok("Created ${user.username} (${user.role}) ${user.userId}")
    }

    private fun list(): AdminResult {
        val rows = StringBuilder("username              role    status    sessions\n")
        dataSource.connection.use { connection ->
            connection
                .createStatement()
                .executeQuery(
                    """
                    SELECT u.username, u.role, u.status,
                           (SELECT count(*) FROM user_session s
                            WHERE s.user_id = u.user_id
                              AND s.revoked_at IS NULL AND s.expires_at > now())
                    FROM app_user u ORDER BY u.username
                    """.trimIndent(),
                ).use { result ->
                    while (result.next()) {
                        rows.append(
                            "%-21s %-7s %-9s %d%n".format(
                                result.getString(1),
                                result.getString(2),
                                result.getString(3),
                                result.getInt(4),
                            ),
                        )
                    }
                }
        }
        return AdminResult.ok(rows.toString().trimEnd())
    }

    private fun setStatus(
        args: List<String>,
        status: AccountStatus,
    ): AdminResult {
        val username = args.firstOrNull() ?: return AdminResult.failure("Usage: disable <username>")
        val user =
            accounts.findByUsername(username)
                ?: return AdminResult.failure("No user named \"$username\".")

        // §3.110 — refuse to leave the installation with no usable
        // administrator. An operator who locks themselves out has no
        // second tool to recover with: this IS the recovery tool.
        if (status == AccountStatus.DISABLED &&
            user.role == Role.ADMIN &&
            activeAdminCount() <= 1
        ) {
            return AdminResult.failure(
                "Refusing: \"$username\" is the only active administrator.\n" +
                    "Create another admin first, or this installation would have none.",
            )
        }

        accounts.setStatus(user.userId, status)
        // Spec 0115 (W3-031): words, not the enum; disabling signs them out everywhere.
        return AdminResult.ok(
            if (status == AccountStatus.DISABLED) {
                "${user.username} is now disabled and signed out everywhere."
            } else {
                "${user.username} is now active."
            },
        )
    }

    private fun setPassword(args: List<String>): AdminResult {
        val username =
            args.firstOrNull()
                ?: return AdminResult.failure("Usage: set-password <username>")
        val user =
            accounts.findByUsername(username)
                ?: return AdminResult.failure("No user named \"$username\".")

        val password =
            when (val choice = passwordFor(args)) {
                is PasswordChoice.Refused -> return AdminResult.failure(choice.words)
                is PasswordChoice.Chosen -> choice.password
            }

        accounts.changePassword(user.userId, password, user.username)
        log.authEvent(
            AuthEvent.ADMIN_PASSWORD_RESET,
            AuthResult.SUCCESS,
            username = user.username,
            userId = user.userId,
            detail = "by=arena-admin",
        )
        runCatching { passwordChanged(user) }
            .onFailure { log.warn("password-changed email not sent: {}", it.message) }
        // §3.36 — changePassword revokes every session, and the
        // operator should be told rather than discover it when
        // someone is signed out.
        return AdminResult.ok("Password changed for ${user.username}, and they are signed out everywhere.")
    }

    private fun revokeSessions(args: List<String>): AdminResult {
        val username =
            args.firstOrNull()
                ?: return AdminResult.failure("Usage: revoke-sessions <username>")
        val user =
            accounts.findByUsername(username)
                ?: return AdminResult.failure("No user named \"$username\".")
        val revoked = sessions.revokeAllForUser(user.userId)
        log.authEvent(
            AuthEvent.SESSION_REVOKED,
            AuthResult.SUCCESS,
            username = user.username,
            userId = user.userId,
            detail = "sessionsRevoked=$revoked",
        )
        return AdminResult.ok(signedOutWords(user.username, revoked))
    }

    /**
     * The password `create` or `set-password` sets, checked, or what to
     * say instead.
     *
     * With `--password-stdin` it is read from stdin, for automation.
     * §3.58 forbids a password in command-line ARGUMENTS, shell
     * history, Compose YAML and Git, and PREFERS interactive input.
     * It does not forbid stdin, and stdin is the established secure
     * automation channel — `docker login --password-stdin` exists
     * for exactly this reason.
     *
     * The difference matters: an argument is visible in `ps`, in
     * shell history and in any process-listing log. A pipe is
     * visible to nothing but the two processes.
     *
     * This exists because the browser end-to-end tests (§3.140)
     * need an account, and the alternative was a test-only
     * bootstrap credential — which §3.57 forbids outright, and
     * rightly.
     */
    private fun passwordFor(args: List<String>): PasswordChoice {
        val read =
            if (args.contains("--password-stdin")) {
                firstLine(stdin)?.takeIf { it.isNotEmpty() }?.let { PasswordChoice.Chosen(it) }
                    ?: PasswordChoice.Refused(NO_TERMINAL)
            } else {
                readNewPassword()
            }
        if (read !is PasswordChoice.Chosen) return read
        return PasswordHasher.rejectionReason(read.password)?.let { PasswordChoice.Refused(it) } ?: read
    }

    /**
     * Ask twice; a typo in a password nobody can see is a lockout.
     * Owner 2026-11-29: a mismatch says so; it said "at least 12
     * characters" whatever was typed. Not yet checked ([passwordFor]).
     */
    internal fun readNewPassword(): PasswordChoice {
        val first = prompt.read("New password: ") ?: return PasswordChoice.Refused(NO_TERMINAL)
        val second = prompt.read("Repeat password: ") ?: return PasswordChoice.Refused(NO_TERMINAL)
        val password = String(first)
        val repeat = String(second)
        first.fill('\u0000')
        second.fill('\u0000')
        if (password != repeat) return PasswordChoice.Refused(PASSWORDS_DIFFER)
        return PasswordChoice.Chosen(password)
    }

    private fun activeAdminCount(): Int =
        dataSource.connection.use { connection ->
            connection
                .createStatement()
                .executeQuery(
                    "SELECT count(*) FROM app_user WHERE role = 'ADMIN' AND status = 'ACTIVE'",
                ).use {
                    it.next()
                    it.getInt(1)
                }
        }

    companion object {
        internal const val PASSWORDS_DIFFER = "The two passwords don't match."

        /**
         * The first line of [input], without its line break (`\n` or
         * `\r\n`); null when there is nothing at all. Owner 2026-11-29:
         * nothing else is taken off. It was trimmed, and a passphrase
         * that begins or ends with a space was set without it, though
         * signing in never strips one (PasswordHasher).
         */
        internal fun firstLine(input: InputStream): String? {
            val bytes = ByteArrayOutputStream()
            var b = input.read()
            if (b == -1) return null
            while (b != -1 && b != '\n'.code) {
                bytes.write(b)
                b = input.read()
            }
            return bytes.toString(Charsets.UTF_8).removeSuffix("\r")
        }

        private const val NO_TERMINAL =
            "No interactive terminal. Run this with `docker compose exec` (not `-T`), " +
                "so a password can be typed rather than piped."

        private val USAGE =
            """
            arena-admin <command>

              create <username> [--admin] [--name <display name>]
              list
              disable <username>
              enable <username>
              set-password <username>
              revoke-sessions <username>

            Passwords are typed when asked for, and are never
            accepted as arguments (PHASE_03 §3.58).

            For automation, `--password-stdin` reads the password
            from a pipe. An argument is visible in `ps` and in shell
            history; a pipe is not.
            """.trimIndent()
    }
}

/** A password to set, or the words that refuse it. */
internal sealed interface PasswordChoice {
    /** Not a data class: its string form must never show the password. */
    class Chosen(
        val password: String,
    ) : PasswordChoice

    class Refused(
        val words: String,
    ) : PasswordChoice
}

/**
 * Spec 0115 (W3-018, W3-032) -- "Signed Pat out of three devices.", on
 * the Admin page and from `arena-admin` alike.
 */
internal fun signedOutWords(
    username: String,
    sessions: Int,
): String =
    if (sessions == 0) {
        "$username was not signed in anywhere."
    } else {
        "Signed $username out of ${PlayerWords.count(sessions, "device")}."
    }

/** Entry point for the `arena-admin` script in the image. */
fun main(args: Array<String>) {
    val config = ServerConfig.fromEnvironment()
    val database = Database.connect(config)
    if (database == null) {
        System.err.println("No database configured. Set PROXIC_DATABASE_URL.")
        exitProcess(78)
    }
    database.use {
        val sessions = Sessions(it.dataSource())
        val accounts = Accounts(it.dataSource(), sessions)
        // The same email account the server sends with; without one (or
        // without the server's secret) nothing is sent and nothing fails.
        val notify: (User) -> Unit =
            runCatching {
                net.barnflix.proxic
                    .accountReach(config, it, accounts, sessions)
                    .resets
            }.getOrNull()
                ?.let { desk -> desk::passwordChanged }
                ?: {}
        val tool = AdminTool(accounts, sessions, it.dataSource(), passwordChanged = notify)
        val result = tool.runSafely(args.toList())
        if (result.exitCode == 0) println(result.message) else System.err.println(result.message)
        exitProcess(result.exitCode)
    }
}
