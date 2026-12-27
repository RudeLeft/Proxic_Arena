package net.barnflix.proxic.auth.accounts

import java.util.UUID
import javax.sql.DataSource

/**
 * An account that has no email -- spec 0246, what is left of spec 0154's
 * switch from usernames.
 *
 * Every account on the live server has one (the owner checked,
 * 2026-12-18), and since V045 the database refuses an account without. So
 * one can only be found in a database older than 1.86.0. V045 refuses such
 * a database, and the server would not start for anybody. Instead the
 * account is given an address nobody can own or type by chance, just
 * before V045, and everybody else is untouched:
 * - its player reads "The email or password you entered is incorrect." when
 *   signing in, as anybody without an account does. Their password, decks
 *   and results are as they were;
 * - nothing is ever emailed to it ([EmailAddresses]);
 * - Admin, and `arena-admin list`, show the address; "Change email address"
 *   there, or `arena-admin set-email`, gives the account its own, and the
 *   player then signs in with that.
 */
object NoEmailYet {
    /** ".invalid" is kept free for this: no such place can ever exist (RFC 2606). */
    const val ENDING = "@proxic.invalid"

    fun addressFor(userId: UUID): String = "no-email-$userId$ENDING"

    fun isOne(email: String): Boolean = email.endsWith(ENDING)

    /** Give every account without an email such an address; how many needed one. */
    fun fill(dataSource: DataSource): Int =
        dataSource.connection.use { connection ->
            connection
                .prepareStatement(
                    "UPDATE app_user SET email = 'no-email-' || user_id || ? WHERE email IS NULL OR trim(email) = ''",
                ).use {
                    it.setString(1, ENDING)
                    it.executeUpdate()
                }
        }
}
