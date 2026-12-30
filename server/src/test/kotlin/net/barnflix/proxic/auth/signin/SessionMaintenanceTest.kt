package net.barnflix.proxic.auth.signin

import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.auth.accounts.Accounts
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.base.Database
import net.barnflix.proxic.createUser
import net.barnflix.proxic.emailOf
import org.slf4j.LoggerFactory
import java.sql.Connection
import java.time.Duration
import java.time.Instant
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/**
 * Expired-session cleanup
 *
 * Written because the gate audit found `purgeExpiredSessions()` and
 * `LoginThrottle.evictExpired()` both implemented, both tested, and
 * neither ever called. These tests are about the *sweep*: that it
 * removes what it should, keeps what it should, and — the part that
 * was missing — that nothing it touches can stop it running again.
 */
class SessionMaintenanceTest {
    private var container: FreshDatabase? = null
    private val log = LoggerFactory.getLogger(SessionMaintenanceTest::class.java)

    @BeforeTest
    fun start() {
        container =
            TestPostgres.fresh()
    }

    @AfterTest
    fun stop() {
        container?.stop()
    }

    private fun database(): Database {
        val config =
            container!!.config("build/test-maintenance")
        return Database.connect(config)!!.also { it.migrate() }
    }

    private fun <T> withConnection(
        database: Database,
        body: (Connection) -> T,
    ): T = database.dataSource().connection.use(body)

    private fun seedUser(database: Database): Accounts {
        val sessions = Sessions(database.dataSource())
        val accounts = Accounts(database.dataSource(), sessions)
        accounts.createUser("RudeLeft", "a perfectly fine passphrase", Role.ADMIN)
        return accounts
    }

    private fun sessionCount(database: Database): Int =
        withConnection(database) { connection ->
            connection.prepareStatement("SELECT count(*) FROM user_session").use { statement ->
                statement.executeQuery().use { rows ->
                    rows.next()
                    rows.getInt(1)
                }
            }
        }

    /**
     * Age a session so it looks long expired, as the clock would.
     *
     * `created_at` moves back too, and not for tidiness: the schema
     * carries CHECK (expires_at > created_at), so backdating expiry
     * alone is REFUSED. The constraint is right -- a session that
     * expired before it was created is not a thing -- and the fix is
     * to age the row the way time would have.
     */
    private fun expireLongAgo(
        database: Database,
        days: Int,
    ) {
        withConnection(database) { connection ->
            connection
                .prepareStatement(
                    "UPDATE user_session SET expires_at = now() - make_interval(days => ?), " +
                        "created_at = now() - make_interval(days => ? + 30), " +
                        "last_active_at = now() - make_interval(days => ? + 30)",
                ).use {
                    it.setInt(1, days)
                    it.setInt(2, days)
                    it.setInt(3, days)
                    it.executeUpdate()
                }
        }
    }

    @Test
    fun `a session long past expiry is removed`() {
        val database = database()
        val accounts = seedUser(database)
        accounts.login(emailOf("RudeLeft"), "a perfectly fine passphrase")
        assertEquals(1, sessionCount(database))

        expireLongAgo(database, days = 40)

        val maintenance = SessionMaintenance(Sessions(database.dataSource()), LoginThrottle(), log)
        assertEquals(1, maintenance.sweep(), "the sweep should report what it removed")
        assertEquals(0, sessionCount(database))
    }

    /**
     * The negative control, and the more important half.
     *
     * A sweep that deleted everything would pass the test above and
     * silently sign out every user in the building.
     */
    @Test
    fun `a live session, and a recently expired one, are both kept`() {
        val database = database()
        val accounts = seedUser(database)
        accounts.login(emailOf("RudeLeft"), "a perfectly fine passphrase")

        val maintenance = SessionMaintenance(Sessions(database.dataSource()), LoginThrottle(), log)
        assertEquals(0, maintenance.sweep(), "a live session was swept")
        assertEquals(1, sessionCount(database))

        // Expired yesterday: unusable, but kept. The row is the only record
        // that the session existed, and the cleanup (`PURGEABLE` in
        // Sessions.kt) deletes rows 30 days past expiry, not at expiry.
        expireLongAgo(database, days = 1)
        assertEquals(0, maintenance.sweep(), "a recently expired session was swept too early")
        assertEquals(1, sessionCount(database))
    }

    /**
     * The failure mode that makes a scheduled task quietly stop:
     * `scheduleWithFixedDelay` never reschedules a task that throws.
     */
    @Test
    fun `a sweep against a closed database does not end cleanup`() {
        val database = database()
        seedUser(database)
        val sessions = Sessions(database.dataSource())
        val maintenance = SessionMaintenance(sessions, LoginThrottle(), log)
        database.close()

        // The sweep itself does fail here, so there is something to swallow...
        assertTrue(runCatching { maintenance.sweep() }.isFailure, "a sweep of a closed database should fail")
        // ...and what the scheduler runs lets none of it out. (Starting the
        // scheduler and waiting would prove nothing: its first run is five
        // minutes away.)
        maintenance.sweepQuietly()
    }

    @Test
    fun `the sweep forgets old wrong passwords, and only old ones`() {
        val database = database()
        var now = Instant.parse("2026-10-16T12:00:00Z")
        val throttle = LoginThrottle(clock = { now })
        repeat(3) { throttle.recordFailure("1.2.3.4", "RudeLeft") }
        assertTrue(throttle.retryAfter("1.2.3.4", "RudeLeft") == null)

        // Nothing is expired yet, so the sweep must not clear it:
        // an eviction that dropped live counters would hand an
        // attacker an unlimited number of attempts.
        SessionMaintenance(Sessions(database.dataSource()), throttle, log).sweep()
        repeat(7) { throttle.recordFailure("1.2.3.4", "RudeLeft") }
        assertTrue(
            throttle.retryAfter("1.2.3.4", "RudeLeft") != null,
            "ten failures should still be throttled after a sweep",
        )

        // Past the 15 minutes a wrong password counts for.
        now = now.plus(Duration.ofMinutes(16))
        SessionMaintenance(Sessions(database.dataSource()), throttle, log).sweep()
        assertEquals(0, throttle.size(), "old wrong passwords were kept")
    }

    /** One part that fails stops neither the others nor the next sweep. */
    @Test
    fun `every part runs whatever became of the one before it`() {
        val database = database()
        seedUser(database)
        val ran = mutableListOf<String>()
        val maintenance =
            SessionMaintenance(
                Sessions(database.dataSource()),
                LoginThrottle(),
                log,
                alsoSweep = mapOf("first" to { error("no") }, "second" to { ran += "second" }),
            )
        val failed = runCatching { maintenance.sweep() }.exceptionOrNull()
        assertEquals("first not cleared", failed?.message)
        assertEquals(listOf("second"), ran)
        // The sessions themselves failing (no database) does not stop the rest either.
        database.close()
        maintenance.sweepQuietly()
        assertEquals(listOf("second", "second"), ran)
    }
}
