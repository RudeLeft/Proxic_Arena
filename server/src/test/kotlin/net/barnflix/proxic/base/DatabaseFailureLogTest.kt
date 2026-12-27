package net.barnflix.proxic.base

import ch.qos.logback.classic.Level
import ch.qos.logback.classic.LoggerContext
import ch.qos.logback.classic.spi.ILoggingEvent
import ch.qos.logback.core.read.ListAppender
import net.barnflix.proxic.start.ServerConfig
import org.slf4j.LoggerFactory
import java.net.ConnectException
import java.sql.SQLException
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

/**
 * The database failure log line (§1.26, owner 2026-11-29).
 *
 * `Database.describeFailure` names the error's class, the database's
 * SQL state and the class of the error underneath, so the log says
 * WHY the database is unreachable, and never the message, which can
 * carry the host or the password. Needs no Docker: the failures are
 * built by hand, and the pool-creation case uses a URL no driver
 * accepts.
 */
class DatabaseFailureLogTest {
    private val secret = "password=hunter2 host=db.example"
    private lateinit var appender: ListAppender<ILoggingEvent>

    @BeforeTest
    fun attach() {
        appender = ListAppender<ILoggingEvent>().also { it.start() }
        (LoggerFactory.getILoggerFactory() as LoggerContext).getLogger(Database::class.java).apply {
            level = Level.INFO
            addAppender(appender)
        }
    }

    @AfterTest
    fun detach() {
        (LoggerFactory.getILoggerFactory() as LoggerContext).getLogger(Database::class.java).detachAppender(appender)
    }

    /** A driver-shaped error: a named SQLException with its state, over a refused socket. */
    private class PSQLException(
        message: String,
        state: String?,
        cause: Throwable?,
    ) : SQLException(message, state, cause)

    private fun assertNoSecret(line: String) {
        assertFalse("hunter2" in line, "the password reached the log: $line")
        assertFalse("db.example" in line, "the host reached the log: $line")
    }

    @Test
    fun `the line names the class, the SQL state and the root cause, never the message`() {
        val e = PSQLException("Connection to $secret refused", "08006", ConnectException("$secret refused"))
        val line = Database.describeFailure(e)
        assertEquals("PSQLException (SQL state 08006; caused by ConnectException)", line)
        assertNoSecret(line)
    }

    @Test
    fun `the SQL state is found deeper in the chain, the root cause is the deepest`() {
        val root = ConnectException(secret)
        val e = RuntimeException(secret, SQLException(secret, "28P01", IllegalStateException(secret, root)))
        val line = Database.describeFailure(e)
        assertEquals("RuntimeException (SQL state 28P01; caused by ConnectException)", line)
        assertNoSecret(line)
    }

    @Test
    fun `no SQLException leaves the state out, no cause leaves caused-by out`() {
        assertEquals(
            "IllegalStateException (caused by ConnectException)",
            Database.describeFailure(IllegalStateException(secret, ConnectException(secret))),
        )
        assertEquals("SQLException (SQL state 53300)", Database.describeFailure(SQLException(secret, "53300")))
        assertEquals("IllegalStateException", Database.describeFailure(IllegalStateException(secret)))
        // A state that is not a standard five-character code is not trusted.
        assertEquals("SQLException", Database.describeFailure(SQLException(secret, secret)))
    }

    @Test
    fun `a cause cycle ends the walk instead of hanging`() {
        val a = SQLException(secret, "08001")
        val b = ConnectException(secret)
        a.initCause(b)
        b.initCause(a)
        assertEquals("SQLException (SQL state 08001; caused by ConnectException)", Database.describeFailure(a))
    }

    @Test
    fun `the pool-creation log line carries the SQL state and never the URL`() {
        val config =
            ServerConfig(
                host = "0.0.0.0",
                port = 0,
                databaseUrl = "jdbc:nosuchdriver://db.example:5432/proxic?password=hunter2",
                forgeWorkerJar = null,
                dataRoot = "build/test-data",
                databasePasswordValue = "hunter2",
                databaseUserValue = "proxic",
            )
        assertNull(Database.connect(config), "an unusable URL builds no pool")
        val line = appender.list.single { it.formattedMessage.startsWith("could not create the connection pool") }
        // Hikari's own message names the URL; the driver manager's
        // "No suitable driver" carries the state 08001.
        assertTrue("SQL state 08001" in line.formattedMessage, line.formattedMessage)
        assertNoSecret(line.formattedMessage)
    }
}
