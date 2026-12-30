package net.barnflix.proxic

import net.barnflix.proxic.start.ServerConfig
import org.flywaydb.core.Flyway
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.postgresql.ds.PGSimpleDataSource
import org.testcontainers.DockerClientFactory
import org.testcontainers.postgresql.PostgreSQLContainer
import org.testcontainers.utility.DockerImageName
import java.sql.DriverManager
import java.util.UUID
import javax.sql.DataSource

// One database server per test run, a fresh database per test.
//
// A server for each test would take the suite a quarter of an hour of
// waiting for Postgres to start. Isolation needs no new SERVER, only a new
// DATABASE, and Postgres makes an empty one in a few milliseconds. So each
// test begins with a database of its own, on one shared server that lives
// as long as the test JVM (Testcontainers removes it when the JVM ends).
//
// That database is a COPY of one migrated once per
// JVM (CREATE DATABASE ... TEMPLATE), instead of each test replaying every
// migration. The test's own migrate() still runs Flyway against it, which
// finds the schema current and applies nothing: the app's migrate path is
// still exercised, without the replay. Tests about migrations
// themselves -- an empty database, a migration from an older version --
// ask for [fresh] with `migrated = false` and start empty.

/** The shared server, started on first use. */
object TestPostgres {
    // The class in org.testcontainers.postgresql; the one in
    // org.testcontainers.containers is deprecated.
    private val server: PostgreSQLContainer by lazy {
        // postgres:18.7-alpine, the same image as docker-compose.yml, by
        // digest (ENV-003).
        PostgreSQLContainer(
            DockerImageName
                .parse("postgres@sha256:8b91ad9fee480dd9c050dd82285299bd6922db2a7cf19afb00fdb936ec561ce5")
                .asCompatibleSubstituteFor("postgres"),
        ).withDatabaseName("proxic_admin")
            .withUsername("proxic")
            .withPassword("test-only-not-a-secret")
            .also { it.start() }
    }

    /**
     * Every migration applied once, by the same Flyway settings the app
     * uses (Database.migrate), to a database nothing connects to again:
     * Postgres copies a template only while it has no connections.
     */
    private val template: String by lazy {
        val name = "t_template_" + UUID.randomUUID().toString().replace("-", "")
        admin("CREATE DATABASE $name")
        Flyway
            .configure()
            .dataSource(dataSourceOf(urlOf(name), server.username, server.password))
            .locations("classpath:db/migration")
            .baselineOnMigrate(false)
            .load()
            .migrate()
        name
    }

    /**
     * A new database on the shared server; [FreshDatabase.stop] drops it.
     * Already migrated unless [migrated] is false, which gives an empty one
     * (for the tests about migrating). The test is skipped where Docker is
     * missing: one that never saw a database must not pass.
     */
    @Synchronized
    fun fresh(migrated: Boolean = true): FreshDatabase {
        // What Docker answered is in the skip's reason, or nobody learns why
        // the tests stopped running.
        val docker = runCatching { DockerClientFactory.instance().isDockerAvailable }
        val why = docker.exceptionOrNull()?.let { ": $it" }.orEmpty()
        assumeTrue(
            docker.getOrDefault(false),
            "SKIPPED: Docker is not available (DOCKER_HOST=${System.getenv("DOCKER_HOST")})$why",
        )
        val name = "t_" + UUID.randomUUID().toString().replace("-", "")
        admin(if (migrated) "CREATE DATABASE $name TEMPLATE $template" else "CREATE DATABASE $name")
        return FreshDatabase(
            name = name,
            jdbcUrl = urlOf(name),
            username = server.username,
            password = server.password,
        )
    }

    internal fun drop(name: String) {
        // FORCE: a test that left a pool open must not keep its database alive.
        admin("DROP DATABASE IF EXISTS $name WITH (FORCE)")
    }

    private fun urlOf(name: String) = server.jdbcUrl.replace("/proxic_admin", "/$name")

    /** One statement on the server's own database (CREATE/DROP DATABASE cannot run in the one being made). */
    private fun admin(sql: String) {
        DriverManager.getConnection(server.jdbcUrl, server.username, server.password).use { connection ->
            connection.createStatement().use { it.execute(sql) }
        }
    }
}

/** One test's own database: what the tests read from the container they used to start. */
class FreshDatabase(
    private val name: String,
    val jdbcUrl: String,
    val username: String,
    val password: String,
) {
    fun stop() = TestPostgres.drop(name)

    fun dataSource(): DataSource = dataSourceOf(jdbcUrl, username, password)

    /**
     * The settings of a server on this database, with its files in [dataRoot]
     * and no Forge worker. The test engine is not HTTPS: a `Secure` cookie
     * would be dropped, so the cookies go without.
     */
    fun config(dataRoot: String) =
        ServerConfig(
            host = "0.0.0.0",
            port = 0,
            databaseUrl = jdbcUrl,
            forgeWorkerJar = null,
            dataRoot = dataRoot,
            secureCookies = false,
            databasePasswordValue = password,
            databaseUserValue = username,
        )
}

private fun dataSourceOf(
    url: String,
    username: String,
    secret: String,
) = PGSimpleDataSource().apply {
    setURL(url)
    user = username
    password = secret
}
