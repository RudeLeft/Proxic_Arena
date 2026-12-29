package net.barnflix.proxic.auth.accounts

import net.barnflix.proxic.auth.links.EmailChanges
import net.barnflix.proxic.auth.links.PasswordResets
import net.barnflix.proxic.auth.links.endInvitesTo
import net.barnflix.proxic.base.inTransaction
import java.sql.Connection
import java.util.UUID
import javax.sql.DataSource

/**
 * Each account's email address, where a password reset goes.
 * Apart from [Accounts] because it is a different question: not who
 * someone is, but how to reach them.
 */
class EmailAddresses(
    private val dataSource: DataSource,
) {
    /** The address, or null when the account has none to write to ([NoEmailYet]) or there is no such account. */
    fun of(userId: UUID): String? =
        dataSource.connection
            .use { connection ->
                connection.prepareStatement("SELECT email FROM app_user WHERE user_id = ?").use {
                    it.setObject(1, userId)
                    it.executeQuery().use { rows -> if (rows.next()) rows.getString(1) else null }
                }
            }?.takeUnless(NoEmailYet::isOne)

    /**
     * [email] already normalised ([Emails.normalize]). False, and
     * nothing changed, when another account has it (the address is what an
     * account signs in with, so it is one account's only). Any link waiting
     * to confirm a new address for this account ends ([EmailChanges]).
     */
    fun set(
        userId: UUID,
        email: String,
    ): Boolean = dataSource.inTransaction { set(it, userId, email) }

    /** Whether an account other than [except] signs in with [email] (normalised). */
    fun usedByAnother(
        email: String,
        except: UUID? = null,
    ): Boolean = dataSource.connection.use { taken(it, email, except) }

    /**
     * Every active administrator's address, for "update ready, safe to
     * update now" and for the report emails. Accounts with no address to
     * write to ([NoEmailYet]) are left out.
     */
    fun administrators(): List<String> =
        dataSource.connection
            .use { connection ->
                connection
                    .prepareStatement(
                        "SELECT email FROM app_user WHERE role = 'ADMIN' AND status = 'ACTIVE' " +
                            "ORDER BY email",
                    ).use {
                        it.executeQuery().use { rows -> buildList { while (rows.next()) add(rows.getString(1)) } }
                    }
            }.filterNot(NoEmailYet::isOne)

    /** The account, by id: the Admin page and a reset link know the id. */
    fun user(userId: UUID): User? = dataSource.connection.use { user(it, userId) }

    companion object {
        /** An address is one account's only. */
        const val TAKEN = "Another account already uses that email."

        /** [EmailAddresses.user] on the caller's connection. */
        fun user(
            connection: Connection,
            userId: UUID,
        ): User? =
            connection
                .prepareStatement(
                    "SELECT email, display_name, role, status FROM app_user WHERE user_id = ?",
                ).use {
                    it.setObject(1, userId)
                    it.executeQuery().use { rows ->
                        if (!rows.next()) return null
                        User(
                            userId = userId,
                            email = rows.getString(1),
                            displayName = rows.getString(2),
                            role = Role.valueOf(rows.getString(3)),
                            status = AccountStatus.valueOf(rows.getString(4)),
                        )
                    }
                }

        /** [EmailAddresses.set] in the caller's transaction, which goes on when it answers false. */
        fun set(
            connection: Connection,
            userId: UUID,
            email: String,
        ): Boolean {
            if (taken(connection, email, except = userId)) return false
            val before = connection.setSavepoint()
            try {
                connection.prepareStatement("UPDATE app_user SET email = ? WHERE user_id = ?").use {
                    it.setString(1, email)
                    it.setObject(2, userId)
                    it.executeUpdate()
                }
            } catch (e: java.sql.SQLException) {
                // Taken between the check and the update (V045's unique index).
                if (e.sqlState != UNIQUE_VIOLATION) throw e
                connection.rollback(before)
                return false
            }
            endInvitesTo(connection, email)
            EmailChanges.cancelWaiting(connection, userId)
            // A reset link went to the address that was replaced: whoever reads that mail must not get in.
            PasswordResets.cancelWaiting(connection, userId)
            return true
        }

        /**
         * Whether an account other than [except] has [email] (normalised),
         * compared as sign-in compares it.
         */
        fun taken(
            connection: Connection,
            email: String,
            except: UUID? = null,
        ): Boolean =
            connection
                .prepareStatement(
                    "SELECT 1 FROM app_user WHERE email = ? " +
                        "AND (?::uuid IS NULL OR user_id <> ?::uuid) LIMIT 1",
                ).use {
                    it.setString(1, email)
                    it.setObject(2, except)
                    it.setObject(3, except)
                    it.executeQuery().use { rows -> rows.next() }
                }
    }
}
