package net.barnflix.proxic.admin

import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.auth.accounts.Accounts
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.auth.signin.Sessions
import net.barnflix.proxic.auth.signin.SignInKind
import net.barnflix.proxic.auth.signin.SignInLog
import net.barnflix.proxic.base.Database
import net.barnflix.proxic.createUser
import net.barnflix.proxic.start.ServerConfig
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.testcontainers.DockerClientFactory
import java.time.Duration
import java.time.Instant
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

/**
 * Spec 0143 — Admin's Last seen is the last time a player was on the site.
 *
 * Staying signed in lasts up to 30 days, so the last password sign-in alone
 * read "Signed in 450h ago" for someone who played last night.
 *
 * Spec 0144 — and the time is kept with the account when the server clears
 * old sessions and sign-ins, so a player away five weeks is not "Never
 * signed in" in Admin or bare "Offline" in the Lobby.
 */
class AdminLastSeenTest {
    private var container: FreshDatabase? = null
    private val password = "a perfectly fine passphrase"

    @BeforeTest
    fun start() {
        assumeTrue(
            runCatching { DockerClientFactory.instance().isDockerAvailable }.getOrDefault(false),
            "SKIPPED: Docker is not available (ADR 0001)",
        )
        container = TestPostgres.fresh()
    }

    @AfterTest
    fun stop() {
        container?.stop()
    }

    private fun database(): Database =
        Database
            .connect(
                ServerConfig(
                    host = "0.0.0.0",
                    port = 0,
                    databaseUrl = container!!.jdbcUrl,
                    forgeWorkerJar = null,
                    dataRoot = "build/test-admin-last-seen",
                    secureCookies = false,
                    databasePasswordValue = container!!.password,
                    databaseUserValue = container!!.username,
                ),
            )!!
            .also { it.migrate() }

    @Test
    fun `last seen is the latest session activity, not the old sign-in`() =
        database().use { db ->
            val source = db.dataSource()
            val accounts = Accounts(source)
            val sessions = Sessions(source)
            val pat = accounts.createUser("Pat", password, Role.PLAYER)
            accounts.createUser("Quinn", password, Role.PLAYER)
            SignInLog(source).record(SignInKind.SIGNED_IN, net.barnflix.proxic.emailOf("Pat"), null)
            sessions.open(pat.userId)
            source.connection.use { c ->
                c.createStatement().use {
                    it.executeUpdate("UPDATE sign_in_event SET at = now() - interval '19 days'")
                    it.executeUpdate("UPDATE user_session SET last_active_at = now() - interval '5 minutes'")
                }
            }

            val listed = AdminAccounts(source, accounts, sessions).list().associateBy { it.displayName }
            val now = Instant.now()
            val signedIn = Instant.parse(listed.getValue("Pat").lastSignInAt!!)
            val seen = Instant.parse(listed.getValue("Pat").lastSeenAt!!)
            assertTrue(signedIn.isBefore(now.minus(Duration.ofDays(18))), "$signedIn")
            assertTrue(seen.isAfter(now.minus(Duration.ofHours(1))), "$seen")
            assertEquals(1, listed.getValue("Pat").sessions)
            // Never here: nothing to say but "Never signed in".
            assertNull(listed.getValue("Quinn").lastSeenAt)
        }

    @Test
    fun `clearing old sessions and sign-ins keeps when the player was last here`() =
        database().use { db ->
            val source = db.dataSource()
            val accounts = Accounts(source)
            val sessions = Sessions(source)
            val pat = accounts.createUser("Pat", password, Role.PLAYER)
            SignInLog(source).record(SignInKind.SIGNED_IN, net.barnflix.proxic.emailOf("Pat"), null)
            sessions.open(pat.userId)
            source.connection.use { c ->
                c.createStatement().use {
                    it.executeUpdate("UPDATE sign_in_event SET at = now() - interval '50 days'")
                    it.executeUpdate(
                        "UPDATE user_session SET created_at = now() - interval '47 days', " +
                            "last_active_at = now() - interval '40 days', expires_at = now() - interval '33 days'",
                    )
                }
            }

            assertEquals(1, sessions.purgeExpiredSessions())
            assertEquals(1, SignInLog(source).purge())
            source.connection.use { c ->
                c.createStatement().use { st ->
                    val left = "SELECT (SELECT count(*) FROM user_session) + (SELECT count(*) FROM sign_in_event)"
                    st.executeQuery(left).use {
                        it.next()
                        assertEquals(0, it.getInt(1), "both records are gone")
                    }
                }
            }

            val now = Instant.now()
            val admin = AdminAccounts(source, accounts, sessions).list().single { it.displayName == "Pat" }
            val seen = Instant.parse(admin.lastSeenAt!!)
            assertTrue(Duration.between(seen, now).toDays() == 40L, "Admin keeps the session's last activity: $seen")
            val lobby =
                net.barnflix.proxic.lobby
                    .AccountNames(source)
                    .active()
                    .single { it.displayName == "Pat" }
            assertEquals(admin.lastSeenAt, lobby.lastSeenAt, "the Lobby says the same")
        }
}
