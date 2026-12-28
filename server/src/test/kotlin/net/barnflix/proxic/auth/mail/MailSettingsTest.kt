package net.barnflix.proxic.auth.mail

import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.auth.accounts.Accounts
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.base.Database
import net.barnflix.proxic.createUser
import net.barnflix.proxic.findByName
import net.barnflix.proxic.start.ServerConfig
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.testcontainers.DockerClientFactory
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertIs
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** Spec 0014 amendment 1 — the Email tab's settings: sealed, one way, and the settings file as a fallback. */
class MailSettingsTest {
    private var container: FreshDatabase? = null
    private var database: Database? = null
    private val secret = "test-only-session-secret-0123456789abcdef"
    private val appPassword = "abcd efgh ijkl mnop"

    @BeforeTest
    fun start() {
        assumeTrue(
            runCatching { DockerClientFactory.instance().isDockerAvailable }.getOrDefault(false),
            "SKIPPED: Docker is not available (ADR 0001)",
        )
        container =
            TestPostgres.fresh()
        database =
            Database
                .connect(
                    ServerConfig(
                        host = "0.0.0.0",
                        port = 0,
                        databaseUrl = container!!.jdbcUrl,
                        forgeWorkerJar = null,
                        dataRoot = "build/test-mail-settings",
                        secureCookies = false,
                        databasePasswordValue = container!!.password,
                        databaseUserValue = container!!.username,
                    ),
                )!!
                .also { it.migrate() }
        Accounts(database!!.dataSource()).createUser("RudeLeft", "a perfectly fine passphrase", Role.ADMIN)
    }

    @AfterTest
    fun stop() {
        database?.close()
        container!!.stop()
    }

    private fun admin() = Accounts(database!!.dataSource()).findByName("RudeLeft")!!.userId

    private fun settings(
        key: String? = secret,
        fallback: MailConfig = MailConfig.fromEnvironment { null },
    ) = MailSettings(database!!.dataSource(), key, fallback)

    private val gmail =
        MailSettingsInput(
            host = "smtp.gmail.com",
            port = 587,
            security = "starttls",
            username = "proxicarena@gmail.com",
            from = "Proxic Arena <proxicarena@gmail.com>",
            password = appPassword,
        )

    @Test
    fun `saved settings are used, and the password is sealed and never shown`() {
        assertIs<MailSave.Saved>(settings().save(gmail, admin()))
        val current = settings().current()
        assertTrue(current.configured)
        assertEquals(appPassword, current.password(), "opened to send")
        val view = settings().view()
        assertEquals("ADMIN", view.source)
        assertTrue(view.passwordSaved)
        assertFalse(view.toString().contains(appPassword), "the view never carries it")

        database!!.dataSource().connection.use { connection ->
            connection.createStatement().executeQuery("SELECT password_sealed FROM mail_settings").use { rows ->
                rows.next()
                assertFalse(String(rows.getBytes(1), Charsets.ISO_8859_1).contains(appPassword), "stored sealed")
            }
        }
    }

    @Test
    fun `a blank password keeps the saved one, an empty one removes it`() {
        settings().save(gmail, admin())
        settings().save(gmail.copy(from = "Arena <proxicarena@gmail.com>", password = null), admin())
        assertEquals(appPassword, settings().current().password(), "kept")
        assertEquals("Arena <proxicarena@gmail.com>", settings().current().from)
        settings().save(gmail.copy(password = ""), admin())
        assertNull(settings().current().password(), "removed")
    }

    /** Spec 0305: a saved password goes only to the server and username it was typed for. */
    @Test
    fun `a new server or username asks for the password again`() {
        settings().save(gmail, admin())
        listOf(gmail.copy(host = "smtp.example.com"), gmail.copy(username = "pat@example.com")).forEach { moved ->
            val refused = assertIs<MailSave.Refused>(settings().save(moved.copy(password = null), admin()))
            assertEquals("The email server or username changed. Type the email password again.", refused.detail)
        }
        assertEquals("smtp.gmail.com", settings().current().host, "nothing was saved")
        assertIs<MailSave.Saved>(settings().save(gmail.copy(host = "SMTP.gmail.com", password = null), admin()))
        assertEquals(appPassword, settings().current().password(), "the same server in capitals keeps it")
        val moved = gmail.copy(host = "smtp.example.com", password = "typed again")
        assertIs<MailSave.Saved>(settings().save(moved, admin()))
        assertEquals("typed again", settings().current().password())
    }

    @Test
    fun `another server secret cannot open it, and no secret cannot seal one`() {
        settings().save(gmail, admin())
        assertNull(settings(key = "a-different-secret-entirely-0123456789").current().password())
        val refused = assertIs<MailSave.Refused>(settings(key = null).save(gmail, admin()))
        // Spec 0115 (W3-028): a sentence first, the variable's name only as the fix.
        assertEquals(
            "This server isn't set up to keep passwords safely yet, so the email password can't be saved. " +
                "(Set PROXIC_SESSION_SECRET.)",
            refused.detail,
        )
    }

    @Test
    fun `nonsense is refused, and removing falls back to the settings file`() {
        // Spec 0115 (W3-027): "for example", never "e.g.".
        assertEquals(
            "Enter the email server's address, for example smtp.gmail.com.",
            assertIs<MailSave.Refused>(settings().save(gmail.copy(host = " "), admin())).detail,
        )
        assertIs<MailSave.Refused>(settings().save(gmail.copy(port = 0), admin()))
        assertEquals(
            "Enter who the email comes from, for example Proxic Arena <you@gmail.com>.",
            assertIs<MailSave.Refused>(settings().save(gmail.copy(from = " "), admin())).detail,
        )
        assertEquals(
            "\"From\" must be an email address, for example Proxic Arena <you@gmail.com>.",
            assertIs<MailSave.Refused>(settings().save(gmail.copy(from = "not an address"), admin())).detail,
        )

        val file =
            MailConfig.fromEnvironment(
                mapOf("PROXIC_SMTP_HOST" to "smtp.file.example", "PROXIC_SMTP_FROM" to "file@example.com")::get,
            )
        settings(fallback = file).save(gmail, admin())
        assertEquals("smtp.gmail.com", settings(fallback = file).current().host, "the Email tab wins")
        settings(fallback = file).clear()
        assertEquals("smtp.file.example", settings(fallback = file).current().host)
        assertEquals("SERVER", settings(fallback = file).view().source)
        assertEquals("NONE", settings().view().source)
    }

    @Test
    fun `a sealed value does not open if it was tampered with`() {
        val box = SecretBox(secret)
        val sealed = box.seal(appPassword)
        assertEquals(appPassword, box.open(sealed))
        sealed[sealed.size - 1] = (sealed[sealed.size - 1].toInt() xor 1).toByte()
        assertNull(box.open(sealed))
    }
}
