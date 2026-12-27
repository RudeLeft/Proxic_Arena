package net.barnflix.proxic.base

import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.TestPostgres
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.postgresql.ds.PGSimpleDataSource
import org.testcontainers.DockerClientFactory
import java.io.File
import java.sql.Connection
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith

/** F-0241-B (C28) -- [inTransaction]: all of it or none of it, whatever goes wrong. */
class TransactionsTest {
    private var database: FreshDatabase? = null

    @BeforeTest
    fun start() {
        assumeTrue(
            runCatching { DockerClientFactory.instance().isDockerAvailable }.getOrDefault(false),
            "SKIPPED: Docker is not available (ADR 0001)",
        )
        database = TestPostgres.fresh(migrated = false)
        source().connection.use { it.run("CREATE TABLE kept (n INT)") }
    }

    @AfterTest
    fun stop() {
        database?.stop()
    }

    private fun source() =
        PGSimpleDataSource().apply {
            setURL(database!!.jdbcUrl)
            user = database!!.username
            password = database!!.password
        }

    private fun Connection.run(sql: String) = createStatement().use { it.execute(sql) }

    private fun kept(): Int =
        source().connection.use { connection ->
            connection.createStatement().use { statement ->
                statement.executeQuery("SELECT count(*) FROM kept").use { rows ->
                    rows.next()
                    rows.getInt(1)
                }
            }
        }

    @Test
    fun `every save is kept when it returns, early or not`() {
        val answer =
            source().inTransaction { connection ->
                connection.run("INSERT INTO kept VALUES (1)")
                connection.run("INSERT INTO kept VALUES (2)")
                if (connection.autoCommit) return@inTransaction "no transaction"
                "done"
            }
        assertEquals("done", answer)
        assertEquals(2, kept())
    }

    @Test
    fun `no save is kept when anything is thrown, a database error or not`() {
        for (failure in listOf(java.sql.SQLException("no"), IllegalStateException("no"), StackOverflowError("no"))) {
            val thrown =
                assertFailsWith<Throwable> {
                    source().inTransaction { connection ->
                        connection.run("INSERT INTO kept VALUES (1)")
                        throw failure
                    }
                }
            assertEquals<Any>(failure, thrown)
            assertEquals(0, kept(), "${failure::class.simpleName}")
        }
    }

    /** TEST-010 -- production uses it: nothing writes its own copy. */
    @Test
    fun `autoCommit is set in one place in the server`() {
        val setters =
            File("src/main/kotlin")
                .walkTopDown()
                .filter { it.isFile && it.extension == "kt" }
                .filter { file -> file.readLines().any { Regex("""autoCommit\s*=""").containsMatchIn(it) } }
                .map { it.name }
                .toList()
        assertEquals(listOf("Transactions.kt"), setters)
    }
}
