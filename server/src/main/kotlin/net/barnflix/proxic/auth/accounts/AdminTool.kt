package net.barnflix.proxic.auth.accounts

import net.barnflix.proxic.admin.AdminAccounts
import net.barnflix.proxic.admin.AdminChange
import net.barnflix.proxic.auth.links.Emails
import net.barnflix.proxic.auth.signin.AuthEvent
import net.barnflix.proxic.auth.signin.AuthResult
import net.barnflix.proxic.auth.signin.PasswordHasher
import net.barnflix.proxic.auth.signin.Sessions
import net.barnflix.proxic.auth.signin.authEvent
import net.barnflix.proxic.base.Database
import net.barnflix.proxic.base.PlayerWords
import net.barnflix.proxic.base.warnCoded
import net.barnflix.proxic.start.ServerConfig
import net.barnflix.proxic.start.accountReach
import java.io.ByteArrayOutputStream
import java.io.InputStream
import javax.sql.DataSource
import kotlin.system.exitProcess

// Account administration.
//
// Default credentials are never shipped or created, and there is no open
// registration API, so an account comes from this tool or from an
// invitation link's sign-up page (InviteRoutes.kt).
//
// Run in the deployed container, e.g.:
//
//   docker compose exec arena-server /app/bin/arena-admin create <email> --name <display name>
//
// One rule shapes it: a password must never appear in command-line
// arguments, shell history, Compose YAML or Git. So it is never accepted as
// an argument — only read interactively, and only from a real terminal.

/**
 * The outcome of one command, as a value.
 *
 * Returning rather than exiting lets the whole tool be tested
 * without a subprocess, which is what makes "a password on the command line
 * is refused" a real assertion instead of a promise.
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
     * send it. Nothing when no email is set up; a failure is
     * logged by the sender and never undoes the change.
     * Last, so a trailing lambda is still this.
     */
    private val passwordChanged: (User) -> Unit = {},
) {
    private val log = org.slf4j.LoggerFactory.getLogger(AdminTool::class.java)

    /**
     * [run], with the database's failures said in one plain line: with
     * Postgres down the tool would otherwise print a stack trace after the
     * pool's ten-second wait.
     */
    fun runSafely(args: List<String>): AdminResult =
        try {
            run(args)
        } catch (e: java.sql.SQLException) {
            // Nothing of the driver's goes on the line.
            // The owner's choice: nor its message in the log, which can carry
            // a URL or host; the kind, SQL state and root cause class only,
            // as the server's own log line (Database.describeFailure).
            log.warnCoded("DATABASE_UNREACHABLE", "arena-admin: database unreachable: {}", Database.describeFailure(e))
            AdminResult.failure("The database could not be reached. Check that it is running.")
        }

    fun run(args: List<String>): AdminResult {
        // A password given as an argument is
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
            "forget-web-address" -> dataSource.forgetWebAddress()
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

        // Checked before the password is asked for, so a typo
        // in the email or a taken name is said at once. Named plainly here:
        // this is an operator at a terminal, not a sign-in form, so there is
        // no enumeration concern to balance.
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
                return AdminResult.failure(e.message ?: "That account can't be created.")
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
                    SELECT u.email, u.display_name, u.role, u.status,
                           (SELECT count(*) FROM user_session s
                            WHERE s.user_id = u.user_id
                              AND s.revoked_at IS NULL AND s.expires_at > now())
                    FROM app_user u WHERE u.status <> 'COMPUTER' ORDER BY lower(u.display_name)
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

        // Refuse to leave the installation with no usable
        // administrator. An operator who locks themselves out has no
        // second tool to recover with: this IS the recovery tool.
        // The Admin page's own rule, so the two at once cannot leave none.
        when (AdminAccounts(dataSource, accounts, sessions).setStatus(user.userId, status)) {
            is AdminChange.Done -> {
                Unit
            }

            // The computer's account is nobody's to disable.
            is AdminChange.NotFound -> {
                return AdminResult.failure("${user.displayName} isn't a player's account.")
            }

            is AdminChange.Refused -> {
                return AdminResult.failure(
                    "Refusing: ${user.displayName} is the only active administrator.\n" +
                        "Create another admin first, or this installation would have none.",
                )
            }
        }
        // Words, not the enum; disabling signs them out everywhere.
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
            when (val choice = passwordFor(args, user.displayName, user.email)) {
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
        // changePassword revokes every session, and the
        // operator should be told rather than discover it when
        // someone is signed out.
        return AdminResult.ok("Password changed for ${user.displayName}, and they are signed out everywhere.")
    }

    /**
     * Give an account its email: the Admin page's "Change email address",
     * for an operator at a terminal. An account that had none is named by
     * its stand-in address, as [list] shows it ([NoEmailYet]). Nobody is
     * emailed from here.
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
        return AdminResult.ok("${user.displayName} now signs in with $address.")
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
     * A password must never be in command-line ARGUMENTS, shell history,
     * Compose YAML or Git, and interactive input is preferred. Stdin is
     * allowed: it is the established secure automation channel — `docker
     * login --password-stdin` exists for exactly this reason.
     *
     * The difference matters: an argument is visible in `ps`, in
     * shell history and in any process-listing log. A pipe is
     * visible to nothing but the two processes.
     *
     * This exists because the browser end-to-end tests need an account, and
     * the alternative was a test-only bootstrap credential — which must
     * never exist.
     */
    private fun passwordFor(
        args: List<String>,
        // Whose password it is, as PasswordHasher.rejectionReason takes them.
        vararg whose: String?,
    ): PasswordChoice {
        val read =
            if (args.contains("--password-stdin")) {
                firstLine(stdin)?.takeIf { it.isNotEmpty() }?.let { PasswordChoice.Chosen(it) }
                    ?: PasswordChoice.Refused(NO_TERMINAL)
            } else {
                readNewPassword()
            }
        if (read !is PasswordChoice.Chosen) return read
        return PasswordHasher.rejectionReason(read.password, *whose)?.let { PasswordChoice.Refused(it) } ?: read
    }

    /**
     * Ask twice; a typo in a password nobody can see is a lockout.
     * The owner's choice: a mismatch says so, not "at least 12
     * characters". Not yet checked ([passwordFor]).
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
         * `\r\n`); null when there is nothing at all. The owner's choice:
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
              forget-web-address

            Passwords are typed when asked for, and are never
            accepted as arguments.

            For automation, `--password-stdin` reads the password
            from a pipe. An argument is visible in `ps` and in shell
            history; a pipe is not.
            """.trimIndent()
    }
}

/** The way back when a new install's saved address no longer works: sign-in on the home network again. */
private fun DataSource.forgetWebAddress(): AdminResult {
    val gone =
        connection.use { connection ->
            connection
                .prepareStatement("UPDATE web_address SET origin = NULL WHERE origin IS NOT NULL")
                .use { it.executeUpdate() }
        }
    return if (gone == 0) {
        AdminResult.ok("No web address is saved in Arena.")
    } else {
        AdminResult.ok("The web address is forgotten. Restart Arena, then sign in on the home network.")
    }
}

/**
 * The account [args]' first word names: its email, or the words that say there is none.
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
 * "Signed Pat out of 3 devices.", on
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
        config.address.load(it.dataSource())
        val sessions = Sessions(it.dataSource())
        val accounts = Accounts(it.dataSource(), sessions)
        // The same email account the server sends with; without one (or
        // without the server's secret) nothing is sent and nothing fails.
        val notify: (User) -> Unit =
            runCatching {
                accountReach(config, it, accounts, sessions)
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
