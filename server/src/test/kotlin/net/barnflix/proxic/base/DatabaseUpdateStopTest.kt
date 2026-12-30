package net.barnflix.proxic.base

import ch.qos.logback.classic.Level
import io.ktor.server.testing.testApplication
import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.StartupStopped
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.module
import java.net.ConnectException
import java.sql.DriverManager
import java.sql.SQLException
import kotlin.test.AfterTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

/**
 * A database update that fails stops the server (the owner's
 * choice).
 *
 * Carrying on would mean a server on a half-updated schema. Startup throws [StartupStopped] (main exits non-zero on
 * it) after ONE plain line, and the line never carries the database's
 * address or password.
 */
class DatabaseUpdateStopTest {
    private var db: FreshDatabase? = null
    private val log = LogLines()

    @AfterTest
    fun detach() {
        log.close()
        db?.stop()
    }

    @Test
    fun `a failed database update stops startup with one clear line`() {
        val fresh = TestPostgres.fresh().also { db = it }
        // Forget the newest update in Flyway's history, so the next start
        // runs it again against what it already made: it fails, as a
        // broken update would.
        val script =
            DriverManager.getConnection(fresh.jdbcUrl, fresh.username, fresh.password).use { conn ->
                conn.createStatement().use { st ->
                    val newest =
                        st
                            .executeQuery(
                                "SELECT script FROM flyway_schema_history ORDER BY installed_rank DESC LIMIT 1",
                            ).use {
                                it.next()
                                it.getString(1)
                            }
                    st.execute(
                        "DELETE FROM flyway_schema_history WHERE installed_rank = " +
                            "(SELECT max(installed_rank) FROM flyway_schema_history)",
                    )
                    newest
                }
            }
        val config =
            fresh.config("build/test-data")

        val thrown =
            runCatching {
                testApplication {
                    application { module(config) }
                    startApplication()
                }
            }.exceptionOrNull()
        assertTrue(
            generateSequence(thrown) { it.cause }.take(32).any { it is StartupStopped },
            "startup must stop on a failed database update, it threw: $thrown",
        )

        val errors = log.events.filter { it.level == Level.ERROR }
        val line = errors.single { it.formattedMessage.startsWith("Database update failed:") }
        // The replayed update finds what it made already there: a table
        // (42P07) or, for an update that adds a column (V049), a column
        // (42701); one that removes a table (V060) finds it gone (42P01).
        // Either way the line is the same shape.
        val state = listOf("42701", "42P01").find { it in line.formattedMessage } ?: "42P07"
        assertEquals(
            "Database update failed: the update $script could not be applied " +
                "(FlywayMigrateException (SQL state $state; caused by PSQLException)). " +
                "The Arena will not start until this is fixed.",
            line.formattedMessage,
        )
        assertEquals(null, line.throwableProxy, "no stack trace under the line")
        assertFalse(fresh.password in line.formattedMessage, "the password reached the log")
        assertFalse(fresh.jdbcUrl in line.formattedMessage, "the address reached the log")
    }

    @Test
    fun `the line names an unreachable or refusing database in plain words, never its address`() {
        val secret = "jdbc:postgresql://db.example:5432/proxic password=hunter2"
        val refused = SQLException("Connection to $secret refused", "08001", ConnectException(secret))
        val line = Database.updateFailedLine(RuntimeException(secret, refused))
        assertEquals(
            "Database update failed: the database could not be reached " +
                "(RuntimeException (SQL state 08001; caused by ConnectException)). " +
                "The Arena will not start until this is fixed.",
            line,
        )
        val signIn = Database.updateFailedLine(SQLException("password authentication failed for $secret", "28P01"))
        assertTrue(signIn.startsWith("Database update failed: the database refused the sign-in ("), signIn)
        assertFalse("hunter2" in line + signIn || "db.example" in line + signIn)
    }
}
