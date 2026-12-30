package net.barnflix.proxic.setup

import kotlinx.serialization.Serializable
import net.barnflix.proxic.auth.accounts.AccountRefused
import net.barnflix.proxic.auth.accounts.Accounts
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.auth.accounts.newAccountRefusal
import net.barnflix.proxic.auth.accounts.saveNewUser
import net.barnflix.proxic.auth.accounts.userCreated
import net.barnflix.proxic.auth.links.Emails
import net.barnflix.proxic.auth.links.JoinResult
import net.barnflix.proxic.auth.signin.Device
import net.barnflix.proxic.auth.signin.PasswordHasher
import net.barnflix.proxic.auth.signin.Sessions
import net.barnflix.proxic.base.inTransaction
import net.barnflix.proxic.web.ErrorWords
import java.io.File
import java.security.MessageDigest

// The first account of a new install, an administrator, made on the setup
// page instead of with arena-admin. The page needs the code that
// install/'s "setup" container made and wrote in its log, so only somebody
// at the computer Arena runs on can make it. Once there is any account, the
// page is closed for good and the code's file is deleted.

/** What the setup page sends. */
@Serializable
data class SetupRequest(
    val code: String = "",
    val email: String = "",
    val displayName: String = "",
    val password: String = "",
)

class FirstAccount(
    private val accounts: Accounts,
    private val sessions: Sessions,
    private val codeFile: File,
) {
    @Volatile
    private var done = false

    /** There is no account yet, and a code to make the first with. */
    fun open(): Boolean {
        if (done) return false
        if (accounts.dataSource.connection.use(::anybody)) {
            finished()
            return false
        }
        return code() != null
    }

    /** Whether [typed] is the code: capitals, spaces and dashes don't matter. */
    fun isCode(typed: String): Boolean {
        val code = code() ?: return false
        return MessageDigest.isEqual(bare(typed).toByteArray(), bare(code).toByteArray())
    }

    /** Makes it and signs it in. [JoinResult.Invalid]: somebody has made it already. */
    fun make(
        email: String,
        displayName: String,
        password: String,
        from: Device?,
    ): JoinResult {
        val made =
            try {
                val address = Emails.normalize(email) ?: throw AccountRefused("INVALID_EMAIL", ErrorWords.NOT_AN_EMAIL)
                newAccountRefusal(displayName.trim(), address, password)?.let { throw it }
                val hash = PasswordHasher.hash(password)
                accounts.dataSource.inTransaction { connection ->
                    // Two people pressing at once: the second waits here, then finds the first's account.
                    connection.prepareStatement("LOCK TABLE app_user IN SHARE ROW EXCLUSIVE MODE").use { it.execute() }
                    if (anybody(connection)) return@inTransaction null
                    val user = saveNewUser(connection, address, displayName, Role.ADMIN, hash)
                    val (sessionId, token) = sessions.open(connection, user.userId, from)
                    JoinResult.Joined(user, sessionId, token)
                }
            } catch (e: AccountRefused) {
                return JoinResult.Refused(e.code, e.message.orEmpty())
            } ?: return JoinResult.Invalid
        finished()
        accounts.userCreated(made.user)
        return made
    }

    private fun code(): String? {
        val written = runCatching { codeFile.readText() }.getOrNull() ?: return null
        return written.takeIf { bare(it).length >= SHORTEST }
    }

    private fun finished() {
        done = true
        codeFile.delete()
    }

    private fun anybody(connection: java.sql.Connection): Boolean =
        connection
            .prepareStatement("SELECT EXISTS (SELECT 1 FROM app_user WHERE status <> 'COMPUTER')")
            .use { statement -> statement.executeQuery().use { it.next() && it.getBoolean(1) } }

    private fun bare(code: String) = code.filter(Char::isLetterOrDigit).uppercase()

    private companion object {
        /** A shorter file is not a code: a guess at it could work. */
        const val SHORTEST = 12
    }
}
