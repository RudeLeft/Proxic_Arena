package net.barnflix.proxic.base

import java.sql.Connection
import javax.sql.DataSource

/**
 * Spec 0241 -- a job of several saves, done as one or not at all.
 *
 * Every save [body] makes on the connection it is given is kept together
 * when it returns, and none of them is when anything at all goes wrong: a
 * database error, or any other. Thirteen hand-written copies of this came
 * before it, five of which undid only on a `SQLException` and then turned
 * `autoCommit` back on, which by JDBC's rules KEEPS what was done so far --
 * half a purge, say, when the error was of another kind.
 *
 * So there is one, and `autoCommit` is written nowhere else
 * (`TransactionsTest`). It is not turned back on here: the connection goes
 * back to the pool, which undoes anything left open and resets it.
 *
 * Not `inline`, on purpose: a `return` out of an inlined [body] would skip
 * the commit. Leave early with `return@inTransaction`; what was saved up to
 * there is kept.
 *
 * [body] must use the connection it is given: a method that opens its own
 * is a separate save, and can wait for ever on a row this one holds.
 */
fun <T> DataSource.inTransaction(body: (Connection) -> T): T =
    connection.use { connection ->
        connection.autoCommit = false
        try {
            body(connection).also { connection.commit() }
        } catch (failed: Throwable) {
            runCatching { connection.rollback() }.onFailure(failed::addSuppressed)
            throw failed
        }
    }
