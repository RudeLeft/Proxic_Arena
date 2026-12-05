package net.barnflix.proxic.auth

import kotlinx.serialization.Serializable
import net.barnflix.proxic.Database
import net.barnflix.proxic.PlayerWords
import org.slf4j.LoggerFactory
import java.sql.Connection
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import javax.sql.DataSource

// Spec 0154 decision 2 — "fill them in first": the switch to signing in
// with an email (migration V045) never runs while an account would be
// locked out by it.
//
// Why a hold and not only V045's own refusal: a migration that raises
// leaves the database as it was (PostgreSQL rolls the transaction back and
// Flyway records nothing), but the server would log it as a failed
// migration on every start, and every migration after it would wait
// behind it unseen. So Database.migrate asks first: it applies everything
// up to V044 (which can always run, and which brings Admin's list), reads
// the list here, and stops before V045 while it has a row, saying why in
// one log line. The server starts and works as before the switch (old
// accounts still sign in with the name they had; see Accounts'
// findForLogin), and Admin shows the list. Each fix made on Admin then
// calls [tryNow], and the moment the list is empty the switch runs, with
// no restart. V045 still checks the same list itself, so even a switch
// started some other way cannot lock anybody out.

/** One account that keeps the switch waiting, for one reason. */
@Serializable
data class SwitchBlocker(
    val userId: String,
    val displayName: String,
    /** Null when it has none: the reason is then NO_EMAIL. */
    val email: String? = null,
    val status: String,
    /** NO_EMAIL, SHARED_EMAIL or SHARED_NAME. */
    val reason: String,
    /** The display names of the accounts it shares the email or the name with. */
    val with: List<String> = emptyList(),
)

object EmailSwitch {
    /** V044: everything before the switch, which can always run. */
    const val PREPARE = "44"

    /** V045: the switch. */
    const val VERSION = "45"

    private val log = LoggerFactory.getLogger(EmailSwitch::class.java)

    /** Databases seen switched, by URL: switched stays switched, so it is asked once per database. */
    private val switchedDatabases = ConcurrentHashMap.newKeySet<String>()

    /** Whether email sign-in is on: V045 ran, so there is no username column any more. */
    fun switched(connection: Connection): Boolean {
        val url = connection.metaData.url
        if (url in switchedDatabases) return true
        val hasUsername =
            connection
                .prepareStatement(
                    "SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() " +
                        "AND table_name = 'app_user' AND column_name = 'username'",
                ).use { it.executeQuery().use { rows -> rows.next() } }
        if (!hasUsername) switchedDatabases += url
        return !hasUsername
    }

    fun switched(dataSource: DataSource): Boolean = dataSource.connection.use { switched(it) }

    /** Admin's list (decision 2): empty once switched, as it can only be then. */
    fun blockers(dataSource: DataSource): List<SwitchBlocker> =
        dataSource.connection.use { connection ->
            if (switched(connection)) return emptyList()
            connection
                .prepareStatement(
                    """
                    SELECT u.user_id, u.display_name, u.email, u.status, b.reason, o.display_name
                      FROM email_sign_in_blocker b
                      JOIN app_user u ON u.user_id = b.user_id
                      LEFT JOIN app_user o ON o.user_id = b.other_user_id
                     ORDER BY lower(u.display_name), u.user_id, b.reason, lower(o.display_name)
                    """.trimIndent(),
                ).use { statement ->
                    statement.executeQuery().use { rows ->
                        val found = LinkedHashMap<Pair<UUID, String>, SwitchBlocker>()
                        while (rows.next()) {
                            val key = rows.getObject(1, UUID::class.java) to rows.getString(5)
                            val other = rows.getString(6)
                            val seen =
                                found[key] ?: SwitchBlocker(
                                    userId = key.first.toString(),
                                    displayName = rows.getString(2),
                                    email = rows.getString(3)?.takeIf { it.isNotBlank() },
                                    status = rows.getString(4),
                                    reason = key.second,
                                )
                            found[key] = if (other == null) seen else seen.copy(with = seen.with + other)
                        }
                        found.values.toList()
                    }
                }
        }

    /**
     * Runs the switch when nothing blocks it any more, after a fix on
     * Admin. True when email sign-in is on (already, or now).
     */
    @Synchronized
    fun tryNow(dataSource: DataSource): Boolean {
        if (switched(dataSource)) return true
        if (blockers(dataSource).isNotEmpty()) return false
        Database.migrate(dataSource)
        return switched(
            dataSource,
        ).also { if (it) log.info("email sign-in switched on: every account has its own email") }
    }

    /** The log line while the switch waits: display names and reasons, never an email. */
    fun heldWords(blockers: List<SwitchBlocker>): String {
        val accounts = blockers.map { it.userId }.distinct().size
        val named =
            blockers.joinToString("; ") {
                val why =
                    when (it.reason) {
                        "NO_EMAIL" -> "no email"
                        "SHARED_EMAIL" -> "shares an email with ${it.with.joinToString(", ")}"
                        else -> "shares a display name with ${it.with.joinToString(", ")}"
                    }
                "${it.displayName} ($why)"
            }
        val count = PlayerWords.count(accounts, "account")
        return "email sign-in is not switched on yet: $count to fix on the Admin page first: $named"
    }
}
