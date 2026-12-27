package net.barnflix.proxic.auth.accounts

import ch.qos.logback.classic.Level
import ch.qos.logback.classic.LoggerContext
import ch.qos.logback.classic.spi.ILoggingEvent
import ch.qos.logback.core.read.ListAppender
import net.barnflix.proxic.auth.signin.Sessions
import org.slf4j.LoggerFactory
import java.io.PrintWriter
import java.net.ConnectException
import java.sql.Connection
import java.sql.SQLTransientConnectionException
import java.util.logging.Logger
import javax.sql.DataSource
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

/**
 * arena-admin with the database down said so in a Java stack trace,
 * after the pool's ten-second wait (2026-11-04). It says one line now.
 * No Docker: a data source that cannot connect is the whole situation.
 */
class AdminToolDatabaseDownTest {
    private object Down : DataSource {
        override fun getConnection(): Connection =
            throw SQLTransientConnectionException(
                "Connection to db.example:5432 refused, password=hunter2",
                "08001",
                ConnectException("db.example"),
            )

        override fun getConnection(
            username: String?,
            password: String?,
        ): Connection = getConnection()

        override fun getLogWriter(): PrintWriter? = null

        override fun setLogWriter(out: PrintWriter?) = Unit

        override fun setLoginTimeout(seconds: Int) = Unit

        override fun getLoginTimeout(): Int = 0

        override fun getParentLogger(): Logger = Logger.getGlobal()

        override fun <T : Any?> unwrap(iface: Class<T>?): T = throw java.sql.SQLException("not a wrapper")

        override fun isWrapperFor(iface: Class<*>?): Boolean = false
    }

    @Test
    fun `a database that cannot be reached is one plain line`() {
        val sessions = Sessions(Down)
        val tool = AdminTool(Accounts(Down, sessions), sessions, Down)

        val result = tool.runSafely(listOf("list"))

        assertEquals(1, result.exitCode)
        assertEquals(
            // Spec 0115 (W3-033): the driver's text goes to the log, not the line.
            "The database could not be reached. Check that it is running.",
            result.message,
        )
        assertTrue('\n' !in result.message)
    }

    /** Owner 2026-11-29: the log line is the kind, SQL state and root cause class, never the message. */
    @Test
    fun `the log line names the failure without the driver's message`() {
        val appender = ListAppender<ILoggingEvent>().also { it.start() }
        val logger = (LoggerFactory.getILoggerFactory() as LoggerContext).getLogger(AdminTool::class.java)
        logger.level = Level.INFO
        logger.addAppender(appender)
        try {
            val sessions = Sessions(Down)
            AdminTool(Accounts(Down, sessions), sessions, Down).runSafely(listOf("list"))
        } finally {
            logger.detachAppender(appender)
        }
        val line = appender.list.single { it.formattedMessage.startsWith("arena-admin:") }.formattedMessage
        assertEquals(
            "arena-admin: database unreachable: " +
                "SQLTransientConnectionException (SQL state 08001; caused by ConnectException)",
            line,
        )
        assertFalse("hunter2" in line || "db.example" in line, line)
    }
}
