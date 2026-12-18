package net.barnflix.proxic.auth

import net.barnflix.proxic.Database
import net.barnflix.proxic.PlayerWords
import net.barnflix.proxic.ServerConfig
import net.barnflix.proxic.warnCoded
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
//   docker compose exec arena-server /app/bin/arena-admin create <email> --name <display name>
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
            log.warnCoded("DATABASE_UNREACHABLE", "arena-admin: database unreachable: {}", Database.describeFailure(e))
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
            "set-email" -> setEmail(args.drop(1))
            "revoke-sessions" -> revokeSessions(args.drop(1))
            else -> AdminResult.failure(USAGE)
        }
    }

    private fun create(args: List<String>): AdminResult {
        val email =
            args.getOrNull(0)?.takeIf { !it.startsWith("--") }
                ?: return AdminResult.failure("Usage: create <email> --name <display name> [--admin]")
        val role = if (args.contains("--admin")) Role.ADMIN else Role.PLAYER
        val displayName =
            args.indexOf("--name").let { if (it >= 0) args.getOrNull(it + 1) else null }
                ?: return AdminResult.failure("Give a display name with --name <display name>.")

        // Spec 0154 — checked before the password is asked for, so a typo
        // in the email or a taken name is said at once. Named plainly here:
        // this is an operator at a terminal, not a sign-in form, so there is
        // no enumeration concern to balance (§3.60).
        val address = Emails.normalize(email) ?: return AdminResult.failure("\"$email\" is not an email address.")
        DisplayNames.rejectionReason(displayName)?.let { return AdminResult.failure(it) }
        if (accounts.findByEmail(address) != null) {
            return AdminResult.failure("An account with the email \"$address\" already exists.")
        }

        val password =
            when (val choice = passwordFor(args)) {
                is PasswordChoice.Refused -> return AdminResult.failure(choice.words)
                is PasswordChoice.Chosen -> choice.password
            }

        val user =
            try {
                accounts.createUser(address, password, role, displayName)
            } catch (e: AccountRefused) {
                return AdminResult.failure(e.message ?: "That account cannot be created.")
            }
        return AdminResult.ok("Created ${user.displayName} <${user.email}> (${user.role}) ${user.userId}")
    }

    private fun list(): AdminResult {
        val rows = StringBuilder("email                            name          role    status    sessions\n")
        dataSource.connection.use { connection ->
            connection
                .createStatement()
                .executeQuery(
                    """
                    SELECT coalesce(u.email, '(no email)'), u.display_name, u.role, u.status,
                           (SELECT count(*) FROM user_session s
                            WHERE s.user_id = u.user_id
                              AND s.revoked_at IS NULL AND s.expires_at > now())
                    FROM app_user u ORDER BY lower(u.display_name)
                    """.trimIndent(),
                ).use { result ->
                    while (result.next()) {
                        rows.append(
                            "%-32s %-13s %-7s %-9s %d%n".format(
                                result.getString(1),
                                result.getString(2),
                                result.getString(3),
                                result.getString(4),
                                result.getInt(5),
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
        val (user, refused) =
            accounts.named(args, if (status == AccountStatus.DISABLED) "disable <email>" else "enable <email>")
        if (user == null) return refused!!

        // §3.110 — refuse to leave the installation with no usable
        // administrator. An operator who locks themselves out has no
        // second tool to recover with: this IS the recovery tool.
        if (status == AccountStatus.DISABLED &&
            user.role == Role.ADMIN &&
            activeAdminCount(dataSource) <= 1
        ) {
            return AdminResult.failure(
                "Refusing: ${user.displayName} is the only active administrator.\n" +
                    "Create another admin first, or this installation would have none.",
            )
        }

        accounts.setStatus(user.userId, status)
        // Spec 0115 (W3-031): words, not the enum; disabling signs them out everywhere.
        return AdminResult.ok(
            if (status == AccountStatus.DISABLED) {
                "${user.displayName} is now disabled and signed out everywhere."
            } else {
                "${user.displayName} is now active."
            },
        )
    }

    private fun setPassword(args: List<String>): AdminResult {
        val (user, refused) = accounts.named(args, "set-password <email>")
        if (user == null) return refused!!

        val password =
            when (val choice = passwordFor(args)) {
                is PasswordChoice.Refused -> return AdminResult.failure(choice.words)
                is PasswordChoice.Chosen -> choice.password
            }

        accounts.changePassword(user.userId, password, user.email)
        log.authEvent(
            AuthEvent.ADMIN_PASSWORD_RESET,
            AuthResult.SUCCESS,
            account = user.email,
            userId = user.userId,
            detail = "by=arena-admin",
        )
        runCatching { passwordChanged(user) }
            .onFailure { log.warnCoded("EMAIL_NOT_SENT", "password-changed email not sent: {}", it.message) }
        // §3.36 — changePassword revokes every session, and the
        // operator should be told rather than discover it when
        // someone is signed out.
        return AdminResult.ok("Password changed for ${user.displayName}, and they are signed out everywhere.")
    }

    /**
     * Spec 0154 decision 2, from the host: give an account its email, the
     * Admin page's "Change email" for an operator at a terminal. Before the
     * switch the account can be named by the name it signed in with.
     * Nobody is emailed from here.
     */
    private fun setEmail(args: List<String>): AdminResult {
        val (user, refused) = accounts.named(args, "set-email <email> <new email>")
        if (user == null) return refused!!
        val typed = args.getOrNull(1) ?: return AdminResult.failure("Usage: set-email <email> <new email>")
        val address = Emails.normalize(typed) ?: return AdminResult.failure("\"$typed\" is not an email address.")
        if (!EmailAddresses(dataSource).set(user.userId, address)) {
            return AdminResult.failure("Another account already uses \"$address\".")
        }
        log.authEvent(
            AuthEvent.EMAIL_CHANGED,
            AuthResult.SUCCESS,
            account = address,
            userId = user.userId,
            detail = "by=arena-admin",
        )
        // The switch, if this was the last account it waited for. Safe with
        // the server running: it asks the database which way sign-in works
        // on every attempt until the switch has happened (Accounts).
        val switched = runCatching { EmailSwitch.tryNow(dataSource) }.getOrDefault(false)
        val left =
            if (switched) {
                0
            } else {
                EmailSwitch
                    .blockers(dataSource)
                    .map { it.userId }
                    .distinct()
                    .size
            }
        val after =
            when {
                switched -> " Everyone signs in with their email now."

                else -> " ${PlayerWords.count(
                    left,
                    "account",
                )} still to fix before email sign-in starts (Admin, Accounts)."
            }
        return AdminResult.ok("${user.displayName} now signs in with $address.$after")
    }

    private fun revokeSessions(args: List<String>): AdminResult {
        val (user, refused) = accounts.named(args, "revoke-sessions <email>")
        if (user == null) return refused!!
        val revoked = sessions.revokeAllForUser(user.userId)
        log.authEvent(
            AuthEvent.SESSION_REVOKED,
            AuthResult.SUCCESS,
            account = user.email,
            userId = user.userId,
            detail = "sessionsRevoked=$revoked",
        )
        return AdminResult.ok(signedOutWords(user.displayName, revoked))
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

              create <email> --name <display name> [--admin]
              list
              disable <email>
              enable <email>
              set-password <email>
              set-email <email> <new email>
              revoke-sessions <email>

            Passwords are typed when asked for, and are never
            accepted as arguments (PHASE_03 §3.58).

            For automation, `--password-stdin` reads the password
            from a pipe. An argument is visible in `ps` and in shell
            history; a pipe is not.
            """.trimIndent()
    }
}

/**
 * The account [args]' first word names: its email (before the switch, also
 * the name it signed in with), or the words that say there is none.
 */
private fun Accounts.named(
    args: List<String>,
    usage: String,
): Pair<User?, AdminResult?> {
    val named = args.firstOrNull() ?: return null to AdminResult.failure("Usage: $usage")
    val user =
        findByEmail(named)
            ?: return null to AdminResult.failure("No account with the email \"$named\".")
    return user to null
}

private fun activeAdminCount(dataSource: DataSource): Int =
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
    name: String,
    sessions: Int,
): String =
    if (sessions == 0) {
        "$name was not signed in anywhere."
    } else {
        "Signed $name out of ${PlayerWords.count(sessions, "device")}."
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
