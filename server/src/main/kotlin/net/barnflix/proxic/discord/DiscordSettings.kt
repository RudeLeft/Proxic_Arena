package net.barnflix.proxic.discord

import kotlinx.serialization.Serializable
import net.barnflix.proxic.auth.SecretBox
import java.util.UUID
import javax.sql.DataSource

// Spec 0155 Amendment 1 (owner, by prompt, 2026-12-06: "Build the Admin
// box") — the Discord bot's settings, typed into Admin → Server and Checks
// rather than the server's settings file, so switching Discord on needs no
// terminal, no restart and no Update.
//
// The box wins once it has been saved, even with everything emptied by
// "Turn Discord off"; until then the settings file's PROXIC_DISCORD_* still
// work. The bot's key goes one way, as the email password does: sealed with
// AES-256-GCM under a key derived from the server's session secret, opened
// only for Discord's Authorization header, never returned to a page, never
// written to a log or an admin-action row.

/** What the Discord box shows: never the key, only whether one is saved. */
@Serializable
data class DiscordSettingsView(
    /** A key is kept: a blank key on Save keeps it. */
    val keySaved: Boolean = false,
    val serverId: String = "",
    val inviteUrl: String = "",
    /** ADMIN (this box), SERVER (the settings file, the box never saved) or NONE. */
    val source: String = "NONE",
    /** The Discord line: connected, not set up, or the problem. */
    val status: DiscordStatusView = DiscordStatusView("NOT_SET_UP"),
)

/** What the Discord box saves. A null or blank [key] keeps the saved one. */
@Serializable
data class DiscordSettingsInput(
    val key: String? = null,
    val serverId: String = "",
    val inviteUrl: String = "",
)

sealed interface DiscordSave {
    data class Saved(
        /** A new key was pasted (never the key itself). */
        val keyReplaced: Boolean,
    ) : DiscordSave

    data class Refused(
        val detail: String,
    ) : DiscordSave
}

class DiscordSettings(
    private val dataSource: DataSource,
    /** The server's session secret; without one no key can be sealed. */
    secret: String?,
    /** The settings file's PROXIC_DISCORD_* (and, in tests, the stand-in's address). */
    private val fallback: DiscordConfig,
) {
    private val box = secret?.takeIf { it.isNotBlank() }?.let { SecretBox(it, PURPOSE) }

    private class Row(
        val sealed: ByteArray?,
        val serverId: String?,
        val inviteUrl: String?,
    )

    /** The settings Discord runs with now: the box's once saved, else the settings file's. */
    fun current(): DiscordConfig {
        val row = stored() ?: return fallback
        return fallback.withSettings(row.sealed?.let { box?.open(it) }, row.serverId, row.inviteUrl)
    }

    /** The box, without the key. [status] is the Discord line. */
    fun view(status: DiscordStatusView): DiscordSettingsView {
        stored()?.let { row ->
            val any = row.sealed != null || row.serverId != null || row.inviteUrl != null
            return DiscordSettingsView(
                keySaved = row.sealed != null,
                serverId = row.serverId.orEmpty(),
                inviteUrl = row.inviteUrl.orEmpty(),
                source = if (any) "ADMIN" else "NONE",
                status = status,
            )
        }
        if (!fallback.attempted) return DiscordSettingsView(status = status)
        return DiscordSettingsView(
            keySaved = fallback.token() != null,
            serverId = fallback.serverId.orEmpty(),
            inviteUrl = fallback.inviteUrl.orEmpty(),
            source = "SERVER",
            status = status,
        )
    }

    fun save(
        input: DiscordSettingsInput,
        by: UUID,
    ): DiscordSave {
        val key = input.key?.trim()?.takeIf { it.isNotEmpty() }
        val serverId = input.serverId.trim()
        val invite = input.inviteUrl.trim()
        problem(key, serverId, invite)?.let { return DiscordSave.Refused(it) }
        if (!ready()) return DiscordSave.Refused(HELD)
        val sealer = box ?: return DiscordSave.Refused(NO_SECRET)
        val sealed: ByteArray =
            when {
                key != null -> sealer.seal(key)

                // Blank keeps the key in use: the box's, or the settings file's while the box was never saved.
                else -> keptKey(sealer) ?: return DiscordSave.Refused(NO_KEY)
            }
        write(by, sealed, serverId, invite.ifEmpty { null })
        return DiscordSave.Saved(keyReplaced = key != null)
    }

    /** "Turn Discord off": all three emptied, and the settings file no longer counts. */
    fun turnOff(by: UUID): DiscordSave {
        if (!ready()) return DiscordSave.Refused(HELD)
        write(by, null, null, null)
        return DiscordSave.Saved(keyReplaced = false)
    }

    /**
     * The table is there. Spec 0154's email switch (V045) holds back every
     * migration after it while an account would be locked out, V046
     * included: until then the settings file's settings are used, and the
     * box cannot be saved (found by AdminEmailSignInTest: a held server
     * would not start).
     */
    private fun ready(): Boolean =
        dataSource.connection.use { connection ->
            connection.createStatement().use { statement ->
                statement.executeQuery("SELECT to_regclass('public.discord_settings') IS NOT NULL").use { rows ->
                    rows.next() && rows.getBoolean(1)
                }
            }
        }

    private fun keptKey(sealer: SecretBox): ByteArray? {
        val row = stored()
        if (row != null) return row.sealed?.takeIf { sealer.open(it) != null }
        return fallback.token()?.let(sealer::seal)
    }

    private fun problem(
        key: String?,
        serverId: String,
        invite: String,
    ): String? =
        when {
            key != null && (key.any(Char::isWhitespace) || key.length > MAX_KEY) -> {
                "That doesn't look like a bot key. Copy it again: Discord Developer Portal → your app → Bot → " +
                    "Reset Token → Copy."
            }

            serverId.isEmpty() -> {
                "Fill in the server ID: right-click your server's icon in Discord → Copy Server ID."
            }

            !serverId.matches(SERVER_ID) -> {
                "The server ID is a long number, 17 to 20 digits and nothing else. Right-click your server's " +
                    "icon in Discord → Copy Server ID."
            }

            invite.isNotEmpty() && !invite.matches(INVITE) -> {
                "The invite link should look like https://discord.gg/AbCdEf (in Discord: right-click your " +
                    "server's icon → Invite People). Or leave it empty."
            }

            else -> {
                null
            }
        }

    private fun write(
        by: UUID,
        sealed: ByteArray?,
        serverId: String?,
        invite: String?,
    ) {
        dataSource.connection.use { connection ->
            connection
                .prepareStatement(
                    """
                    INSERT INTO discord_settings (id, token_sealed, server_id, invite_url, updated_at, updated_by)
                    VALUES (1, ?, ?, ?, now(), ?)
                    ON CONFLICT (id) DO UPDATE SET token_sealed = EXCLUDED.token_sealed,
                        server_id = EXCLUDED.server_id, invite_url = EXCLUDED.invite_url,
                        updated_at = now(), updated_by = EXCLUDED.updated_by
                    """.trimIndent(),
                ).use {
                    it.setBytes(1, sealed)
                    it.setString(2, serverId)
                    it.setString(3, invite)
                    it.setObject(4, by)
                    it.executeUpdate()
                }
        }
    }

    private fun stored(): Row? =
        if (!ready()) {
            null
        } else {
            storedRow()
        }

    private fun storedRow(): Row? =
        dataSource.connection.use { connection ->
            connection.createStatement().use { statement ->
                statement
                    .executeQuery("SELECT token_sealed, server_id, invite_url FROM discord_settings WHERE id = 1")
                    .use { rows ->
                        if (rows.next()) Row(rows.getBytes(1), rows.getString(2), rows.getString(3)) else null
                    }
            }
        }

    private companion object {
        /** Its own key, not the email password's. */
        const val PURPOSE = "proxic discord settings v1"
        const val MAX_KEY = 200
        val SERVER_ID = Regex("[0-9]{17,20}")
        val INVITE = Regex("https://(discord\\.gg/|discord\\.com/invite/)[A-Za-z0-9-]{2,64}/?")
        const val HELD =
            "The Discord box can be saved once this server has switched to email sign-in (Admin → Accounts " +
                "lists what to fix first). Until then the settings file's Discord settings are used."
        const val NO_KEY = "Paste the bot's key: Discord Developer Portal → your app → Bot → Reset Token → Copy."
        const val NO_SECRET =
            "This server isn't set up to keep keys safely yet, so the bot's key can't be saved. " +
                "(Set PROXIC_SESSION_SECRET.)"
    }
}
