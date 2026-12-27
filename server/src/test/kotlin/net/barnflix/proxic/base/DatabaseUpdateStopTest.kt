package net.barnflix.proxic.base

import ch.qos.logback.classic.Level
import ch.qos.logback.classic.Logger
import ch.qos.logback.classic.LoggerContext
import ch.qos.logback.classic.spi.ILoggingEvent
import ch.qos.logback.core.read.ListAppender
import io.ktor.server.testing.testApplication
import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.StartupStopped
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.module
import net.barnflix.proxic.start.ServerConfig
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.slf4j.LoggerFactory
import org.testcontainers.DockerClientFactory
import java.net.ConnectException
import java.sql.DriverManager
import java.sql.SQLException
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

/**
 * A database update that fails stops the server (owner 2026-12-06, by
 * prompt: "Stop with a clear error").
 *
 * The server used to log "database migration failed; continuing
 * degraded" with a stack trace and carry on against a half-updated
 * schema. Now startup throws [StartupStopped] (main exits non-zero on
 * it) after ONE plain line, and the line never carries the database's
 * address or password.
 */
class DatabaseUpdateStopTest {
    private var db: FreshDatabase? = null
    private lateinit var appender: ListAppender<ILoggingEvent>
    private val root get() = (LoggerFactory.getILoggerFactory() as LoggerContext).getLogger(Logger.ROOT_LOGGER_NAME)

    @BeforeTest
    fun attach() {
        appender = ListAppender<ILoggingEvent>().also { it.start() }
        root.addAppender(appender)
    }

    @AfterTest
    fun detach() {
        root.detachAppender(appender)
        db?.stop()
    }

    private fun requireDocker() {
        val available = runCatching { DockerClientFactory.instance().isDockerAvailable }.getOrDefault(false)
        assumeTrue(available, "SKIPPED: Docker is not available on this machine (ADR 0001)")
    }

    @Test
    fun `a failed database update stops startup with one clear line`() {
        requireDocker()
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
            ServerConfig(
                host = "0.0.0.0",
                port = 0,
                databaseUrl = fresh.jdbcUrl,
                forgeWorkerJar = null,
                dataRoot = "build/test-data",
                databasePasswordValue = fresh.password,
                databaseUserValue = fresh.username,
            )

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

        val errors = appender.list.filter { it.level == Level.ERROR }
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
        assertFalse(
            appender.list.any { "continuing degraded" in it.formattedMessage },
            "the server must not carry on degraded",
        )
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
