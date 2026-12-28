package net.barnflix.proxic.discord

// Spec 0155 — a Discord voice channel for each table, and the Voice Chat box.
//
// The owner's Discord server is reached by a bot. Its key and the server's
// ID (and optionally the invite link that brings a player into the server
// the first time) are the owner's to paste into Admin's Discord box (spec
// 0155 Amendment 1, DiscordSettings); the key is never handled by anybody
// else. The settings file's PROXIC_DISCORD_BOT_TOKEN,
// PROXIC_DISCORD_SERVER_ID and PROXIC_DISCORD_INVITE_URL are only the
// fallback while the box has never been saved. Spec 0156 adds the app's
// Client Secret, from the box only. With the key or the server ID missing,
// nothing here runs and no button shows.
//
// PROXIC_TEST_DISCORD_URL is a TEST ONLY switch, like PROXIC_TEST_DEALS: it
// points every call (the API, the live connection, the pictures) at a
// stand-in Discord. It is never set in production
// (scripts/records/check-test-switch.py).

/** Where Discord's API, live connection and pictures are, and the bot's settings. */
class DiscordConfig(
    private val tokenValue: String?,
    /** The owner's Discord server (Discord calls it a guild), a long number. */
    val serverId: String?,
    /** The invitation link into the owner's server; optional. */
    inviteUrl: String?,
    /** Discord's REST API, version 10. */
    val apiBase: String = API_BASE,
    /** Discord's picture server. */
    val cdnBase: String = CDN_BASE,
    /** True when a stand-in Discord answers instead (tests only). */
    val standIn: Boolean = false,
    /** Spec 0155 Amendment 1 — saved in Admin's Discord box, not the settings file (for the words). */
    val inBox: Boolean = false,
    /** Spec 0156 — the Discord app's Client Secret (Admin's Discord box only), for Link Discord. */
    private val clientSecretValue: String? = null,
    /** Spec 0156 — Discord's own "authorize this app" page (a stand-in's in tests). */
    val authorizeUrl: String = AUTHORIZE_URL,
) {
    /** The bot's key: only for the Authorization header, never for a page or a log. */
    fun token(): String? = tokenValue?.trim()?.takeIf { it.isNotEmpty() }

    /** Spec 0156 — only for the code exchange with Discord, never for a page or a log. */
    fun clientSecret(): String? = clientSecretValue?.trim()?.takeIf { it.isNotEmpty() }

    val inviteUrl: String? = inviteUrl?.trim()?.takeIf { it.startsWith("https://") && it.length <= MAX_URL }

    /** Both settings are there, and the server's ID is a Discord ID. */
    val configured: Boolean get() = token() != null && serverIdProblem() == null && serverId != null

    /** Set at all: the owner meant Discord to be on (a problem is then worth saying). */
    val attempted: Boolean get() = token() != null || !serverId.isNullOrBlank()

    /** What is wrong with the settings, in the owner's words; null when nothing is. */
    fun problem(): String? =
        when {
            !attempted -> null
            token() == null && inBox -> "The saved bot key can't be read any more. Paste it again and press Save."
            token() == null -> "PROXIC_DISCORD_BOT_TOKEN is not set."
            serverId.isNullOrBlank() && inBox -> "Fill in the server ID and press Save."
            serverId.isNullOrBlank() -> "PROXIC_DISCORD_SERVER_ID is not set."
            else -> serverIdProblem()
        }

    private fun serverIdProblem(): String? =
        serverId?.takeIf { it.isNotBlank() && !it.trim().matches(SNOWFLAKE) }?.let {
            "PROXIC_DISCORD_SERVER_ID should be the server's ID, a long number (Copy Server ID in Discord)."
        }

    val guildId: String get() = serverId!!.trim()

    /** The link that opens [channelId] in Discord (the app, or the browser). */
    fun channelLink(channelId: String): String = "$CHANNEL_LINK_BASE$guildId/$channelId"

    /**
     * Spec 0155 Amendment 1 — the Admin box's settings in place of the
     * settings file's, reaching the same Discord (or the same stand-in).
     */
    fun withSettings(
        token: String?,
        serverId: String?,
        inviteUrl: String?,
        clientSecret: String? = null,
    ): DiscordConfig =
        DiscordConfig(
            token,
            serverId,
            inviteUrl,
            apiBase,
            cdnBase,
            standIn,
            inBox = true,
            clientSecretValue = clientSecret,
            authorizeUrl = authorizeUrl,
        )

    /** Never the key. */
    override fun toString(): String =
        "DiscordConfig(token=${if (token() == null) "<unset>" else "<set>"}, serverId=$serverId, " +
            "invite=${inviteUrl != null}, standIn=$standIn, inBox=$inBox, " +
            "secret=${if (clientSecret() == null) "<unset>" else "<set>"})"

    companion object {
        const val API_BASE = "https://discord.com/api/v10"
        const val CDN_BASE = "https://cdn.discordapp.com"
        const val CHANNEL_LINK_BASE = "https://discord.com/channels/"

        /** Spec 0156 — OAuth2's authorization code grant starts here (docs.discord.com, topics/oauth2). */
        const val AUTHORIZE_URL = "https://discord.com/oauth2/authorize"
        private const val MAX_URL = 300

        /** What a stand-in Discord is called with (tests only; not a key). */
        const val STAND_IN_TOKEN = "stand-in-bot"
        const val STAND_IN_SERVER = "100000000000000001"
        const val STAND_IN_INVITE = "https://discord.gg/stand-in"
        private val SNOWFLAKE = Regex("[0-9]{15,22}")

        fun fromEnvironment(getenv: (String) -> String? = System::getenv): DiscordConfig {
            val standIn = getenv("PROXIC_TEST_DISCORD_URL")?.trim()?.trimEnd('/')?.takeIf { it.isNotEmpty() }
            // A stand-in needs no real settings: it takes any key, and this server's ID.
            return DiscordConfig(
                tokenValue =
                    getenv("PROXIC_DISCORD_BOT_TOKEN")?.takeIf { it.isNotBlank() }
                        ?: STAND_IN_TOKEN.takeIf { standIn != null },
                serverId =
                    getenv("PROXIC_DISCORD_SERVER_ID")?.trim()?.takeIf { it.isNotEmpty() }
                        ?: STAND_IN_SERVER.takeIf { standIn != null },
                inviteUrl =
                    getenv("PROXIC_DISCORD_INVITE_URL")?.takeIf { it.isNotBlank() }
                        ?: STAND_IN_INVITE.takeIf { standIn != null },
                apiBase = standIn?.let { "$it/api/v10" } ?: API_BASE,
                cdnBase = standIn?.let { "$it/cdn" } ?: CDN_BASE,
                standIn = standIn != null,
                // A browser test answers this address itself (e2e/match-voice.spec.ts).
                authorizeUrl = standIn?.let { "$it/oauth2/authorize" } ?: AUTHORIZE_URL,
            )
        }
    }
}
