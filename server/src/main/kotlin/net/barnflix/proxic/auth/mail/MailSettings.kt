package net.barnflix.proxic.auth.mail

import kotlinx.serialization.Serializable
import net.barnflix.proxic.base.inTransaction
import java.sql.Connection
import java.util.UUID
import javax.sql.DataSource

// The email account, set on the Admin page.
//
// The Email tab's settings win over the server's settings file
// (PROXIC_SMTP_*), which stays as a fallback. The password goes one way:
// it is sealed with AES-256-GCM under a key derived from the server's
// session secret, stored sealed, opened only to send, and never returned
// to a page or written to a log.

/** What the Email tab shows: everything but the password, which is only "saved" or not. */
@Serializable
data class MailSettingsView(
    val host: String = "",
    val port: Int = DEFAULT_PORT,
    val security: String = "starttls",
    val username: String = "",
    val from: String = "",
    val passwordSaved: Boolean = false,
    /** ADMIN (the Email tab), SERVER (the settings file) or NONE. */
    val source: String = "NONE",
    val updatedAt: String? = null,
)

/** What the Email tab saves. A null [password] keeps the saved one; "" removes it. */
@Serializable
data class MailSettingsInput(
    val host: String = "",
    val port: Int = DEFAULT_PORT,
    val security: String = "starttls",
    val username: String = "",
    val from: String = "",
    val password: String? = null,
)

private const val DEFAULT_PORT = 587

/** The mail password's key's purpose; never change it, or saved passwords no longer open. */
internal const val MAIL_PURPOSE = "proxic mail settings v1"

sealed interface MailSave {
    data object Saved : MailSave

    data class Refused(
        val detail: String,
    ) : MailSave
}

/** The Email tab's settings, and which settings the mailer uses now. */
class MailSettings(
    private val dataSource: DataSource,
    /** The server's session secret; without one no password can be sealed. */
    secret: String?,
    /** The settings file's PROXIC_SMTP_*, the fallback. */
    private val fallback: MailConfig,
) {
    private val box = secret?.takeIf { it.isNotBlank() }?.let(::SecretBox)

    /** The settings the mailer uses now: the Email tab's, else the settings file's. */
    fun current(): MailConfig = stored()?.first ?: fallback

    fun view(): MailSettingsView {
        stored()?.let { (config, updatedAt) ->
            return MailSettingsView(
                host = config.host.orEmpty(),
                port = config.port,
                security = config.security,
                username = config.username.orEmpty(),
                from = config.from.orEmpty(),
                passwordSaved = config.password() != null,
                source = "ADMIN",
                updatedAt = updatedAt,
            )
        }
        if (!fallback.configured) return MailSettingsView()
        return MailSettingsView(
            host = fallback.host.orEmpty(),
            port = fallback.port,
            security = fallback.security,
            username = fallback.username.orEmpty(),
            from = fallback.from.orEmpty(),
            passwordSaved = fallback.password() != null,
            source = "SERVER",
        )
    }

    fun save(
        input: MailSettingsInput,
        by: UUID,
    ): MailSave {
        problem(input)?.let { return MailSave.Refused(it) }
        val typed: ByteArray? =
            input.password?.takeIf { it.isNotEmpty() }?.let {
                box?.seal(it) ?: return MailSave.Refused(NO_SECRET)
            }
        // What is saved is read and written under one lock: a saved password never follows another save's server.
        return dataSource.inTransaction { connection ->
            connection.createStatement().use { it.execute("LOCK TABLE mail_settings IN SHARE ROW EXCLUSIVE MODE") }
            if (input.password == null && wouldSendItElsewhere(connection, input)) {
                return@inTransaction MailSave.Refused(PASSWORD_AGAIN)
            }
            val sealed = if (input.password == null) storedSealed(connection) else typed
            connection
                .prepareStatement(
                    """
                    INSERT INTO mail_settings (id, host, port, security, username, from_address, password_sealed, updated_at, updated_by)
                    VALUES (1, ?, ?, ?, ?, ?, ?, now(), ?)
                    ON CONFLICT (id) DO UPDATE SET host = EXCLUDED.host, port = EXCLUDED.port,
                        security = EXCLUDED.security, username = EXCLUDED.username,
                        from_address = EXCLUDED.from_address, password_sealed = EXCLUDED.password_sealed,
                        updated_at = now(), updated_by = EXCLUDED.updated_by
                    """.trimIndent(),
                ).use {
                    it.setString(1, input.host.trim())
                    it.setInt(2, input.port)
                    it.setString(3, input.security)
                    it.setString(4, input.username.trim().ifEmpty { null })
                    it.setString(5, input.from.trim())
                    it.setBytes(6, sealed)
                    it.setObject(7, by)
                    it.executeUpdate()
                }
            MailSave.Saved
        }
    }

    /** Back to the settings file (or to no email at all). */
    fun clear() {
        dataSource.connection.use { connection ->
            connection.createStatement().use { it.executeUpdate("DELETE FROM mail_settings") }
        }
    }

    private fun problem(input: MailSettingsInput): String? =
        when {
            input.host.isBlank() -> {
                "Enter the email server's address, for example smtp.gmail.com."
            }

            input.port !in 1..MAX_PORT -> {
                "The port is a number from 1 to 65535 (usually 587)."
            }

            input.security !in setOf("starttls", "ssl") -> {
                "Choose STARTTLS (port 587) or SSL (port 465)."
            }

            input.from.isBlank() -> {
                "Enter who the email comes from, for example Proxic Arena <you@gmail.com>."
            }

            runCatching { jakarta.mail.internet.InternetAddress(input.from.trim(), true) }.isFailure -> {
                "\"From\" must be an email address, for example Proxic Arena <you@gmail.com>."
            }

            else -> {
                null
            }
        }

    /** A saved password goes only to the server and username it was typed for. */
    private fun wouldSendItElsewhere(
        connection: Connection,
        input: MailSettingsInput,
    ): Boolean {
        val saved = stored(connection)?.first?.takeIf { storedSealed(connection) != null } ?: return false
        return !input.host.trim().equals(saved.host, ignoreCase = true) ||
            input.username.trim() != saved.username.orEmpty()
    }

    private fun storedSealed(connection: Connection): ByteArray? =
        connection.createStatement().use { statement ->
            statement.executeQuery("SELECT password_sealed FROM mail_settings WHERE id = 1").use { rows ->
                if (rows.next()) rows.getBytes(1) else null
            }
        }

    private fun stored(): Pair<MailConfig, String>? = dataSource.connection.use(::stored)

    private fun stored(connection: Connection): Pair<MailConfig, String>? =
        connection.createStatement().use { statement ->
            statement
                .executeQuery(
                    "SELECT host, port, security, username, from_address, password_sealed, updated_at " +
                        "FROM mail_settings WHERE id = 1",
                ).use { rows ->
                    if (!rows.next()) return null
                    val password = rows.getBytes(6)?.let { sealed -> box?.open(sealed) }
                    MailConfig(
                        host = rows.getString(1),
                        port = rows.getInt(2),
                        username = rows.getString(4),
                        password = password,
                        from = rows.getString(5),
                        security = rows.getString(3),
                    ) to rows.getTimestamp(7).toInstant().toString()
                }
        }

    private companion object {
        const val MAX_PORT = 65535
        const val PASSWORD_AGAIN = "The email server or username changed. Type the email password again."
        const val NO_SECRET =
            "This server isn't set up to keep passwords safely yet, so the email password can't be saved. " +
                "(Set PROXIC_SESSION_SECRET.)"
    }
}
