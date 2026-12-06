package net.barnflix.proxic.auth

import ch.qos.logback.classic.Logger
import ch.qos.logback.classic.spi.ILoggingEvent
import ch.qos.logback.core.read.ListAppender
import net.barnflix.proxic.Database
import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.TestPostgres
import org.flywaydb.core.Flyway
import org.flywaydb.core.api.FlywayException
import org.flywaydb.core.api.MigrationVersion
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.postgresql.ds.PGSimpleDataSource
import org.slf4j.LoggerFactory
import org.testcontainers.DockerClientFactory
import java.util.UUID
import javax.sql.DataSource
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertIs
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

/**
 * Spec 0154 — the switch to signing in with an email (V045), its refusal
 * (decision 2) and its rewrite of the old records (decision 4).
 *
 * Every test starts from a database migrated to V044 with accounts as a
 * live server holds them before the switch: usernames, and emails that
 * may be missing or shared.
 */
class EmailSwitchTest {
    private var container: FreshDatabase? = null
    private lateinit var source: DataSource
    private val password = "a perfectly fine passphrase"
    private val hash by lazy { PasswordHasher.hash(password) }

    @BeforeTest
    fun start() {
        assumeTrue(
            runCatching { DockerClientFactory.instance().isDockerAvailable }.getOrDefault(false),
            "SKIPPED: Docker is not available (ADR 0001)",
        )
        container = TestPostgres.fresh(migrated = false)
        source =
            PGSimpleDataSource().apply {
                setURL(container!!.jdbcUrl)
                user = container!!.username
                password = container!!.password
            }
        flyway(EmailSwitch.PREPARE).migrate()
    }

    @AfterTest
    fun stop() {
        container?.stop()
    }

    private fun flyway(target: String? = null): Flyway =
        Flyway
            .configure()
            .dataSource(source)
            .locations("classpath:db/migration")
            .baselineOnMigrate(false)
            .apply { if (target != null) target(MigrationVersion.fromVersion(target)) }
            .load()

    /** An account as it was before the switch: a username, maybe an email. */
    private fun legacy(
        username: String,
        email: String?,
        displayName: String = username,
        status: String = "ACTIVE",
    ): UUID {
        val id = UUID.randomUUID()
        source.connection.use { c ->
            c
                .prepareStatement(
                    "INSERT INTO app_user (user_id, username, username_normalized, display_name, password_hash, " +
                        "role, status, email) VALUES (?, ?, ?, ?, ?, 'PLAYER', ?, ?)",
                ).use {
                    it.setObject(1, id)
                    it.setString(2, username)
                    it.setString(3, username.lowercase())
                    it.setString(4, displayName)
                    it.setString(5, hash)
                    it.setString(6, status)
                    it.setString(7, email)
                    it.executeUpdate()
                }
        }
        return id
    }

    private fun <T> query(
        sql: String,
        read: (java.sql.ResultSet) -> T,
    ): T = source.connection.use { c -> c.createStatement().use { s -> s.executeQuery(sql).use(read) } }

    private fun rows(sql: String): List<String> = query(sql) { r -> buildList { while (r.next()) add(r.getString(1)) } }

    private fun version(): String =
        query("SELECT max(version::int) FROM flyway_schema_history") {
            it.next()
            it.getString(1)
        }

    private fun hasUsername(): Boolean =
        query(
            "SELECT 1 FROM information_schema.columns WHERE table_name = 'app_user' AND column_name = 'username'",
        ) { it.next() }

    /** The accounts' rows, all columns that matter, to compare before and after a refusal. */
    private fun snapshot(): List<String> =
        rows(
            "SELECT username || '|' || display_name || '|' || coalesce(email, '-') || '|' || status " +
                "FROM app_user ORDER BY username",
        )

    // --- decision 2: the refusal ------------------------------------------------

    private fun assertRefusedUnchanged(expectedInMessage: String) {
        val before = snapshot()
        val refused = assertFailsWith<FlywayException> { flyway().migrate() }
        assertTrue(
            generateSequence<Throwable>(refused) { it.cause }.any { it.message.orEmpty().contains(expectedInMessage) },
            "the refusal names it: ${refused.message}",
        )
        assertEquals(EmailSwitch.PREPARE, version(), "Flyway recorded nothing")
        assertTrue(hasUsername(), "the usernames are still there")
        assertEquals(before, snapshot(), "no row changed")
        assertEquals(
            0,
            query("SELECT count(*) FROM pg_indexes WHERE indexname = 'app_user_email_key'") {
                it.next()
                it.getInt(1)
            },
            "no index was left behind",
        )
    }

    @Test
    fun `V045 refuses while an account has no email, and leaves the database as it was`() {
        legacy("RudeLeft", "owner@example.com")
        legacy("Pat", null)
        assertRefusedUnchanged("Pat (no email)")
    }

    @Test
    fun `V045 refuses two accounts with one email, also in other capitals or spaces`() {
        legacy("RudeLeft", "owner@example.com")
        legacy("Pat", " OWNER@Example.com")
        assertRefusedUnchanged("shares an email")
    }

    @Test
    fun `V045 refuses two accounts with one display name, in any capitals`() {
        legacy("RudeLeft", "owner@example.com", displayName = "Cory")
        legacy("Pat", "pat@example.com", displayName = " cory")
        assertRefusedUnchanged("shares a display name")
    }

    @Test
    fun `V045 counts a disabled account too, as its NOT NULL and unique indexes would`() {
        legacy("RudeLeft", "owner@example.com")
        legacy("Gone", null, status = "DISABLED")
        assertRefusedUnchanged("Gone (no email)")
    }

    // --- decision 2: the hold, so the server still starts ------------------------

    @Test
    fun `the server holds the switch back, says why, still signs everyone in, and switches once fixed`() {
        val owner = legacy("RudeLeft", null)
        val pat = legacy("Pat", "pat@example.com")
        val sam = legacy("Sam", "shared@example.com")
        val kim = legacy("Kim", "SHARED@example.com ", displayName = "kim")
        legacy("Kim2", "kim2@example.com", displayName = " KIM")

        val appender = ListAppender<ILoggingEvent>().also { it.start() }
        val logger = LoggerFactory.getLogger(Database::class.java) as Logger
        logger.addAppender(appender)
        try {
            Database.migrate(source)
        } finally {
            logger.detachAppender(appender)
        }
        assertEquals(EmailSwitch.PREPARE, version(), "held before V045")
        assertFalse(EmailSwitch.switched(source))
        val said = appender.list.map { it.formattedMessage }.single { it.contains("not switched on yet") }
        assertTrue(said.contains("RudeLeft (no email)") && said.contains("Sam (shares an email with kim)"), said)
        assertFalse(said.contains("@"), "the log line names no email: $said")

        // Admin's list: the same accounts, with what to fix.
        val list = EmailSwitch.blockers(source)
        assertEquals(
            setOf(
                "RudeLeft" to "NO_EMAIL",
                "Sam" to "SHARED_EMAIL",
                "kim" to "SHARED_EMAIL",
                "kim" to "SHARED_NAME",
                " KIM" to "SHARED_NAME",
            ),
            list.map { it.displayName to it.reason }.toSet(),
        )
        assertEquals(listOf("kim"), list.single { it.displayName == "Sam" }.with)

        // Nobody is locked out while it waits: the owner with no email signs in
        // with the name they had; a unique email signs in; a shared one does not.
        val accounts = Accounts(source)
        assertIs<LoginResult.Success>(accounts.login("rudeleft", password))
        assertIs<LoginResult.Success>(accounts.login("PAT@example.com", password))
        assertEquals(LoginResult.Failed, accounts.login("shared@example.com", password), "which of two accounts?")
        assertIs<LoginResult.Success>(accounts.login("sam", password))

        // The owner fixes them (Admin's Change email and Change display name).
        val addresses = EmailAddresses(source)
        assertFalse(addresses.set(owner, "pat@example.com"), "an address in use is refused")
        assertTrue(addresses.set(owner, "owner@example.com"))
        assertFalse(EmailSwitch.tryNow(source), "still waiting for the shared ones")
        assertTrue(addresses.set(kim, "kim@example.com"))
        assertNotNull(Renames(source).rename(kim, "Kimberly", tell = false))
        assertTrue(EmailSwitch.tryNow(source), "the last fix switches it")

        assertTrue(EmailSwitch.switched(source))
        assertFalse(hasUsername(), "usernames are gone")
        assertTrue(EmailSwitch.blockers(source).isEmpty())
        assertIs<LoginResult.Success>(accounts.login(" Owner@Example.com", password))
        assertEquals(LoginResult.Failed, accounts.login("rudeleft", password), "the old name no longer signs in")
        assertIs<LoginResult.Success>(
            accounts.login("shared@example.com", password),
            "Sam's address is Sam's alone now",
        )
        assertEquals(sam, accounts.findByEmail("shared@example.com")!!.userId)
        assertEquals(pat, accounts.findByEmail("pat@example.com")!!.userId)
    }

    // --- a clean database, and decision 4's rewrite ------------------------------

    @Test
    fun `on a clean database the switch runs, rewrites the old records to emails and drops the usernames`() {
        val owner = legacy("RudeLeft", " Owner@Example.com ")
        val pat = legacy("Pat", "pat@example.com")
        val room = UUID.randomUUID().toString()
        source.connection.use { c ->
            c.createStatement().use { s ->
                s.executeUpdate(
                    "INSERT INTO sign_in_event (kind, username, user_id) VALUES " +
                        "('SIGNED_IN', 'pat', '$pat'), ('FAILED', 'rudeleft', '$owner'), ('FAILED', 'nobody', NULL)",
                )
                s.executeUpdate(
                    "INSERT INTO admin_action (admin_user_id, action, target, detail) VALUES " +
                        "('$owner', 'DISABLE_ACCOUNT', 'Pat', NULL), " +
                        "('$owner', 'DISPLAY_NAME_CHANGED', 'pat', 'from=Pat; to=Patty'), " +
                        "('$owner', 'FORCE_CLOSE_ROOM', '$room', NULL), " +
                        "('$owner', 'EMAIL_SETTINGS_SAVED', 'email', NULL), " +
                        "('$owner', 'CREATE_ACCOUNT', 'gone-now', NULL)",
                )
            }
        }

        // V045 and every migration after it (V046, spec 0155 Amendment 1, and any later one).
        val pending = flyway().info().pending().size
        assertTrue(pending >= 1, "V045 is still to run")
        assertEquals(pending, Database.migrate(source))
        assertTrue(EmailSwitch.switched(source))
        assertFalse(hasUsername())
        assertEquals(
            listOf("nobody", "owner@example.com", "pat@example.com"),
            rows("SELECT username FROM sign_in_event ORDER BY username"),
            "sign-in rows name the account's email; a name that was no account keeps its text",
        )
        assertEquals(
            listOf(
                "CREATE_ACCOUNT gone-now",
                "DISABLE_ACCOUNT pat@example.com",
                "DISPLAY_NAME_CHANGED pat@example.com",
                "EMAIL_SETTINGS_SAVED email",
                "FORCE_CLOSE_ROOM $room",
            ),
            rows("SELECT action || ' ' || target FROM admin_action ORDER BY action"),
        )
        assertEquals("owner@example.com", EmailAddresses(source).of(owner), "kept trimmed and in lower case")
        assertEquals(
            0,
            query("SELECT count(*) FROM information_schema.views WHERE table_name = 'email_sign_in_blocker'") {
                it.next()
                it.getInt(1)
            },
        )
        // And it is done: a later start applies nothing more.
        assertEquals(0, Database.migrate(source))
        assertNull(Accounts(source).findByEmail("rudeleft"))
    }
}
