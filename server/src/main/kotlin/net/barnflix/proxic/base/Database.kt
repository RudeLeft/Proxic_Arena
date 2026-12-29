package net.barnflix.proxic.base

import com.zaxxer.hikari.HikariConfig
import com.zaxxer.hikari.HikariDataSource
import net.barnflix.proxic.auth.accounts.NoEmailYet
import net.barnflix.proxic.start.ServerConfig
import org.flywaydb.core.Flyway
import org.flywaydb.core.api.MigrationVersion
import org.flywaydb.core.api.exception.FlywayValidateException
import org.flywaydb.core.internal.exception.FlywayMigrateException
import org.flywaydb.core.internal.exception.sqlExceptions.FlywaySqlUnableToConnectToDbException
import org.slf4j.LoggerFactory
import java.net.ConnectException
import java.sql.SQLException
import javax.sql.DataSource

/**
 * PostgreSQL connectivity and migrations.
 *
 * Two rules shape this class.
 *
 * No credentials in code. Everything comes from
 * [ServerConfig], which reads the environment and refuses to default
 * a secret to a working value.
 *
 * An unconfigured database is NOT an error and NOT "ok". The server starts
 * without one and reports "unconfigured", which is the honest state. A
 * database that IS configured and does not answer is a different thing
 * entirely, and is reported as such.
 */
class Database private constructor(
    @Volatile private var dataSource: HikariDataSource,
) : AutoCloseable {
    private val log = LoggerFactory.getLogger(Database::class.java)

    /**
     * Run pending migrations and return how many were applied.
     *
     * Flyway owns the schema. Nothing else in this codebase may
     * create, alter or drop a table: a schema that two mechanisms
     * can change is a schema nobody can reason about.
     */
    fun migrate(): Int = migrate(dataSource)

    /**
     * After the update, the server works with an account that can only read
     * and write rows ([RowsAccount]), in a pool of its own: a connection the
     * owner's pool was still opening could keep the owner's rights. Before
     * [dataSource] is handed out. Where an account can't be made (the one in
     * the settings may not make others), it goes on with its own, and says so.
     */
    fun workWithRowsOnly(secret: String) {
        val owners = dataSource
        runCatching {
            val rows = RowsAccount.prepare(owners, secret)
            val settings = HikariConfig().also(owners::copyStateTo)
            settings.username = rows.name
            settings.password = rows.password
            HikariDataSource(settings).also { pool ->
                runCatching { pool.connection.use { it.createStatement().execute("SELECT 1 FROM app_user LIMIT 1") } }
                    .onFailure { pool.close() }
                    .getOrThrow()
            }
        }.onSuccess {
            dataSource = it
            owners.close()
            log.info("the database account in use can only read and write rows")
        }.onFailure {
            log.warnCoded(
                "DATABASE_ACCOUNT",
                "no account with fewer rights could be made, so the owner's is used: {}",
                describeFailure(it),
            )
        }
    }

    /**
     * Observed state, for readiness.
     *
     * A real round trip, not a flag set at startup: a pool that was
     * healthy once and whose database has since gone away must not
     * keep reporting "ok".
     */
    fun health(): String =
        try {
            dataSource.connection.use { connection ->
                connection.createStatement().use { statement ->
                    statement.executeQuery("SELECT 1").use { rows ->
                        if (rows.next()) "ok" else "unreachable"
                    }
                }
            }
        } catch (e: Exception) {
            // The message can carry the host and, in some drivers, the
            // credentials, so no message text is logged: only the
            // exception's class, the database's SQL state and the class
            // of the error underneath ([describeFailure]); nothing
            // reaches a client.
            log.warnCoded("DATABASE_UNHEALTHY", "database health check failed: {}", describeFailure(e))
            "unreachable"
        }

    /** "PostgreSQL 16.4" for the Admin page, or null. */
    fun serverVersion(): String? =
        runCatching {
            dataSource.connection.use { connection ->
                connection.createStatement().use { statement ->
                    statement.executeQuery("SHOW server_version").use { rows ->
                        if (rows.next()) "PostgreSQL ${rows.getString(1).substringBefore(' ')}" else null
                    }
                }
            }
        }.getOrNull()

    /** The connection pool every store uses. */
    fun dataSource(): DataSource = dataSource

    override fun close() = dataSource.close()

    companion object {
        private val log = LoggerFactory.getLogger(Database::class.java)
        private val SQL_STATE = Regex("[0-9A-Z]{5}")

        /**
         * Run pending migrations and return how many were applied.
         *
         * Flyway owns the schema. Nothing else in this codebase may
         * create, alter or drop a table: a schema that two mechanisms
         * can change is a schema nobody can reason about.
         *
         * An account with no email (only in a database older
         * than V045, which refuses one) is given a stand-in address first,
         * so V045 and everything after it run and the server starts
         * ([NoEmailYet]).
         */
        fun migrate(dataSource: DataSource): Int {
            fun flyway(target: String? = null) =
                Flyway
                    .configure()
                    .dataSource(dataSource)
                    .locations("classpath:db/migration")
                    // The database starts empty, so there is no legacy schema
                    // to adopt. Leaving baselineOnMigrate off means an
                    // UNEXPECTED pre-existing schema fails loudly instead of
                    // being silently adopted as version 1.
                    .baselineOnMigrate(false)
                    .apply { if (target != null) target(target) }
                    .load()

            val everything = flyway()
            var applied = 0
            // Compared as versions, not as text: Flyway names this one
            // "045", from its file name (RUN 2026-12-05).
            val everyoneHasAnEmail = MigrationVersion.fromVersion("45")
            if (everything.info().pending().any { it.version == everyoneHasAnEmail }) {
                applied += flyway("44").migrate().migrationsExecuted
                val without = NoEmailYet.fill(dataSource)
                if (without > 0) {
                    log.warnCoded(
                        "ACCOUNT_WITHOUT_EMAIL",
                        "{} had no email and cannot sign in until given one on the Admin page, or with " +
                            "arena-admin set-email: their stand-in addresses end in {}",
                        PlayerWords.count(without, "account"),
                        NoEmailYet.ENDING,
                    )
                }
            }
            val result = everything.migrate()
            applied += result.migrationsExecuted
            log.info("flyway applied={} target={}", applied, result.targetSchemaVersion)
            return applied
        }

        /**
         * A failure in words that are safe to log (the owner's choice).
         *
         * "PSQLException (SQL state 08006; caused by ConnectException)":
         * the exception's class, the standard SQL state of the first
         * [SQLException] in the cause chain, and the class of the
         * deepest cause. Never a message, URL, host or password: those
         * are exactly what an exception's message carries. The state is
         * left out when no SQLException carries one, "caused by" when
         * there is no cause; a cause cycle stops the walk.
         */
        internal fun describeFailure(e: Throwable): String {
            val chain = mutableListOf<Throwable>()
            var current: Throwable? = e
            while (current != null && chain.none { it === current }) {
                chain += current
                current = current.cause
            }
            // Only a well-formed five-character state is trusted: a
            // driver is free to put any text in that field.
            val sqlState = chain.firstNotNullOfOrNull { (it as? SQLException)?.sqlState?.takeIf(SQL_STATE::matches) }
            val parts =
                listOfNotNull(
                    sqlState?.let { "SQL state $it" },
                    chain.last().takeIf { chain.size > 1 }?.let { "caused by ${it.javaClass.simpleName}" },
                )
            val name = e.javaClass.simpleName
            return if (parts.isEmpty()) name else "$name (${parts.joinToString("; ")})"
        }

        /**
         * The one log line for a database update (a Flyway migration)
         * that failed at startup, after which the server stops
         * (by prompt: "Stop with a clear error").
         *
         * "Database update failed: the update V049__x.sql could not be
         * applied (FlywayMigrateException (SQL state 42601; caused by
         * PSQLException)). The Arena will not start until this is
         * fixed." Plain words first, then [describeFailure]'s one cause
         * line; never an exception's message, which can carry the
         * database's address and user. The update's file name is
         * ours, from `db/migration`, so it is safe to name.
         */
        fun updateFailedLine(e: Throwable): String {
            val chain = generateSequence(e) { it.cause }.take(MAX_CAUSES).toList()
            val migration = chain.firstNotNullOfOrNull { (it as? FlywayMigrateException)?.migration }
            val state = chain.firstNotNullOfOrNull { (it as? SQLException)?.sqlState?.takeIf(SQL_STATE::matches) }
            val validate = chain.any { it is FlywayValidateException }
            val unreachable =
                state?.startsWith("08") == true ||
                    chain.any { it is FlywaySqlUnableToConnectToDbException || it is ConnectException }
            val what =
                when {
                    migration != null -> "the update ${migration.script} could not be applied"
                    validate -> "the updates already applied do not match this version's"
                    state?.startsWith("28") == true -> "the database refused the sign-in"
                    unreachable -> "the database could not be reached"
                    else -> "an unexpected error"
                }
            return "Database update failed: $what (${describeFailure(e)}). " +
                "The Arena will not start until this is fixed."
        }

        /** A cause chain longer than this is a cycle or nonsense. */
        private const val MAX_CAUSES = 32

        /**
         * Build a pool, or null when there isn't one to build.
         *
         * Null means either "no database configured" or "a pool could
         * not be created at all" (an unusable URL, a missing driver).
         * Both are reported by readiness — the first as
         * "unconfigured", the second as "unreachable" — and neither
         * stops the server starting.
         *
         * Two things here were found by running the tests, not by
         * reasoning:
         *
         * 1. HikariCP fail-fasts by DEFAULT: constructing the pool
         *    opens a connection and throws if the database is down.
         *    An earlier comment here claimed construction did not
         *    connect, which was simply wrong, and the server would
         *    have died at boot whenever PostgreSQL was slow to start
         *    -- the exact ordering a compose stack produces.
         *    `initializationFailTimeout = -1` makes the pool lazy, so
         *    a database that arrives late, or comes back, is picked
         *    up instead of being fatal. (Startup's database update
         *    still needs it: [migrate] waits the pool's
         *    connectionTimeout for it, then startup stops with
         *    [updateFailedLine], owner 2026-12-06.)
         *
         * 2. An unusable JDBC URL still throws during construction,
         *    whatever that timeout says, because the driver is
         *    resolved eagerly. Hence the catch.
         */
        fun connect(config: ServerConfig): Database? {
            val url = config.databaseUrl
            if (url.isNullOrBlank()) return null

            val hikari =
                HikariConfig().apply {
                    jdbcUrl = url
                    config.databaseUser()?.let { username = it }
                    config.databasePassword()?.let { password = it }
                    // Five concurrent matches, one server. A large pool
                    // would reserve connections nothing ever uses.
                    maximumPoolSize = 10
                    minimumIdle = 2
                    connectionTimeout = 10_000
                    poolName = "proxic-pool"
                    // An idle connection is checked every two minutes, so
                    // one the network dropped is replaced before a player's
                    // request meets it. HikariCP 6.2.1 made this the
                    // default (5.1.0's was 0, never); stated here so the
                    // choice is ours, not the library's.
                    keepaliveTime = 120_000
                    // Negative = never fail fast; see (1) above.
                    initializationFailTimeout = -1
                }
            return runCatching { Database(HikariDataSource(hikari)) }
                .onFailure {
                    // The URL can embed a password, so no message text
                    // is logged: only the exception's class, its SQL
                    // state and the class underneath.
                    log.errorCoded(
                        "DATABASE_POOL_FAILED",
                        "could not create the connection pool: {}",
                        describeFailure(it),
                    )
                }.getOrNull()
        }
    }
}
