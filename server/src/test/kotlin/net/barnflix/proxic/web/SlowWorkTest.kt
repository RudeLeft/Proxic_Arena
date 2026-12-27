package net.barnflix.proxic.web

import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.auth.accounts.Accounts
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.base.Database
import net.barnflix.proxic.base.inTransaction
import net.barnflix.proxic.createUser
import net.barnflix.proxic.module
import net.barnflix.proxic.signInBody
import net.barnflix.proxic.start.ServerConfig
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.testcontainers.DockerClientFactory
import java.io.File
import java.util.concurrent.CompletableFuture
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/**
 * F-0241-H (C27) -- a request waiting for the database holds no request
 * thread. A real server with ONE of each thread: the accounts table is held
 * so a sign-in waits, and another request must be answered meanwhile.
 */
class SlowWorkTest {
    private var container: FreshDatabase? = null
    private var database: Database? = null
    private lateinit var server: RawServer
    private val password = "a perfectly fine passphrase"

    @BeforeTest
    fun start() {
        assumeTrue(
            runCatching { DockerClientFactory.instance().isDockerAvailable }.getOrDefault(false),
            "SKIPPED: Docker is not available (ADR 0001)",
        )
        container = TestPostgres.fresh()
        val config =
            ServerConfig(
                host = "127.0.0.1",
                port = 0,
                databaseUrl = container!!.jdbcUrl,
                forgeWorkerJar = null,
                dataRoot = "build/test-slow-work",
                secureCookies = false,
                databasePasswordValue = container!!.password,
                databaseUserValue = container!!.username,
            )
        database = Database.connect(config)!!.also { it.migrate() }
        Accounts(database!!.dataSource()).createUser("Pat", password, Role.PLAYER)
        server =
            RawServer(
                configure = {
                    connectionGroupSize = 1
                    workerGroupSize = 1
                    callGroupSize = 1
                },
            ) { module(config) }
    }

    @AfterTest
    fun stop() {
        if (::server.isInitialized) server.close()
        database?.close()
        container?.stop()
    }

    @Test
    fun `a sign-in waiting for the database leaves the server answering others`() {
        val held = CountDownLatch(1)
        val release = CountDownLatch(1)
        val holder =
            Thread {
                database!!.dataSource().inTransaction { connection ->
                    connection.createStatement().use { it.execute("LOCK TABLE app_user IN ACCESS EXCLUSIVE MODE") }
                    held.countDown()
                    release.await(60, TimeUnit.SECONDS)
                }
            }.apply { start() }
        try {
            assertTrue(held.await(20, TimeUnit.SECONDS), "the table was not held")
            val json = mapOf("Content-Type" to "application/json")
            val signIn =
                CompletableFuture.supplyAsync {
                    server.ask("/api/auth/login", "POST", json, signInBody("Pat", password), waitMs = 60_000)
                }
            waitUntilAskedFor()

            // Before the fix this timed out: the one thread was inside the query.
            assertEquals(204, server.ask("/api/auth/me", waitMs = 10_000).status)
            assertEquals(200, server.ask("/api/health/live", waitMs = 10_000).status)
            assertTrue(!signIn.isDone, "the sign-in is still waiting")

            release.countDown()
            assertEquals(200, signIn.get(60, TimeUnit.SECONDS).status, "and is answered once the database is")
        } finally {
            release.countDown()
            holder.join()
        }
    }

    /** Until the sign-in's query waits on the held table. */
    private fun waitUntilAskedFor() {
        val until = System.nanoTime() + TimeUnit.SECONDS.toNanos(30)
        while (System.nanoTime() < until) {
            val waiting =
                database!!.dataSource().connection.use { connection ->
                    connection.createStatement().use { statement ->
                        statement
                            .executeQuery(
                                "SELECT count(*) FROM pg_locks WHERE NOT granted " +
                                    "AND relation = 'app_user'::regclass",
                            ).use { rows ->
                                rows.next()
                                rows.getInt(1)
                            }
                    }
                }
            if (waiting > 0) return
            Thread.sleep(20)
        }
        error("the sign-in never reached the database")
    }

    /** TEST-010 -- the whole of /api, so a route added later needs nothing of its own. */
    @Test
    fun `every api route is mounted under the switch, and the sockets hand theirs over`() {
        val main = File("src/main/kotlin/net/barnflix/proxic")
        val application = File(main, "start/InfrastructureRoutes.kt").readText()
        assertTrue("""route("/api") { onSlowThreads() }""" in application)
        val lobby = File(main, "lobby/LobbyService.kt").readText()
        assertTrue("        slowWork {\n            val connection = LobbyConnection(" in lobby)
        assertTrue("= slowWork { act(type, message) }" in lobby)
        assertTrue("slowWork { matches.find(id) }" in File(main, "match/socket/MatchSocket.kt").readText())
    }
}
