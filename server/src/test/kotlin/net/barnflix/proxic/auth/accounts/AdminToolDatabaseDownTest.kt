package net.barnflix.proxic.auth.accounts

import net.barnflix.proxic.auth.signin.Sessions
import net.barnflix.proxic.base.LogLines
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
 * after the pool's ten-second wait. It says one line now.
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
            // The driver's text goes to the log, not the line.
            "The database could not be reached. Check that it is running.",
            result.message,
        )
        assertTrue('\n' !in result.message)
    }

    /** The log line is the kind, SQL state and root cause class, never the message. */
    @Test
    fun `the log line names the failure without the driver's message`() {
        val line =
            LogLines(AdminTool::class.java).use { log ->
                val sessions = Sessions(Down)
                AdminTool(Accounts(Down, sessions), sessions, Down).runSafely(listOf("list"))
                log.lines.single { it.startsWith("arena-admin:") }
            }
        assertEquals(
            "arena-admin: database unreachable: " +
                "SQLTransientConnectionException (SQL state 08001; caused by ConnectException)",
            line,
        )
        assertFalse("hunter2" in line || "db.example" in line, line)
    }
}
