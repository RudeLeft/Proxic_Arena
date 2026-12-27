package net.barnflix.proxic.discord

import net.barnflix.proxic.base.warnCoded
import org.slf4j.Logger
import java.util.UUID

// Spec 0155 Amendment 1 — the running Discord, swapped when Admin's Discord
// box is saved: the old DiscordVoice (its tables' thread and its live
// connection) is stopped and a new one started with the new settings, or
// none at all after "Turn Discord off". No restart.
//
// Rooms and games never wait on this. The lobby reaches Discord only through
// [nudge], [view] and (spec 0156) [players], which read [current] (one
// volatile field) and never take the lock a Save holds; a Save itself only
// stops threads and starts new ones, which wait for nothing. Channels already made stay in Discord
// (the setup guide says so): the next DiscordVoice adopts any still named
// as an open room, and clears the rest, as after a restart.

class DiscordSwitch(
    private val settings: DiscordSettings,
    /** A DiscordVoice for these settings (not started). */
    private val makeVoice: (DiscordConfig) -> DiscordVoice,
    private val log: Logger,
    /** Every lobby page is told: the voice view changed, or Discord went (available false). */
    private val tell: (VoiceView) -> Unit,
    /** Spec 0156 — one player's pages are told where they are in voice (theirs alone). */
    private val tellYou: (UUID, VoiceYou) -> Unit = { _, _ -> },
    /** Spec 0156 — the address Discord sends a linking player back to (the Admin box shows it). */
    private val redirectUrl: String = "",
) {
    /** The running Discord; null when not set up or turned off. */
    @Volatile
    var current: DiscordVoice? = null
        private set

    /** At startup: the box's settings, else the settings file's. */
    fun start() = restart()

    /** What every lobby page is told on connect; null (no box, no buttons) when off. */
    fun view(): VoiceView? = current?.takeIf { it.configured }?.view

    /** A room opened, changed or closed. Never blocks, never throws. */
    fun nudge() {
        current?.nudge()
    }

    /** The picture of somebody in voice now (VoiceFaces). */
    fun faceOf(userId: String): String? = current?.faceOf(userId)

    /** The Discord line. */
    fun status(): DiscordStatusView = current?.status() ?: DiscordStatusView("NOT_SET_UP")

    fun settingsView(): DiscordSettingsView = settings.view(status()).copy(redirectUrl = redirectUrl)

    /** Spec 0156 — Link Discord and the moves, through whichever Discord runs now. */
    val players = DiscordPlayers(this)

    /** Saves and, when accepted, switches to the new settings at once. */
    fun save(
        input: DiscordSettingsInput,
        by: UUID,
    ): DiscordSave =
        synchronized(this) {
            settings.save(input, by).also { if (it is DiscordSave.Saved) restart() }
        }

    /** "Turn Discord off": voice hides everywhere, as if never set up. */
    fun turnOff(by: UUID): DiscordSave =
        synchronized(this) {
            settings.turnOff(by).also { if (it is DiscordSave.Saved) restart() }
        }

    fun stop() =
        synchronized(this) {
            current?.stop()
            current = null
        }

    private fun restart() =
        synchronized(this) {
            // Read first: when it cannot be read, the running one goes on.
            val config = settings.current()
            current?.stop()
            current = null
            if (config.attempted) {
                if (config.standIn) {
                    log.warnCoded(
                        "TEST_SWITCH_ON",
                        "PROXIC_TEST_DISCORD_URL is on: a stand-in Discord. Never in production.",
                    )
                }
                val voice = makeVoice(config)
                current = voice
                // Only the running one speaks: a stopped one's late news is dropped.
                voice.changed = { next -> if (current === voice) tell(next) }
                voice.players.toldYou = { user, where -> if (current === voice) tellYou(user, where) }
                voice.start()
            }
            log.info(
                "Discord: {}",
                if (config.configured) {
                    "on"
                } else if (config.attempted) {
                    "settings incomplete"
                } else {
                    "off"
                },
            )
            // The pages drop the old channels' buttons now; the new ones come with the first pass.
            runCatching { tell(view() ?: VoiceView(available = false)) }
                .onFailure { log.warnCoded("NOTICE_NOT_SENT", "Discord: telling the lobby failed", it) }
        }
}

/**
 * Spec 0156 — Link Discord and the bot's moves, through whichever Discord
 * runs now (DiscordSwitch swaps it on a Save). Nothing when Discord is off.
 */
class DiscordPlayers(
    private val switch: DiscordSwitch,
) {
    private fun running(): DiscordVoice? = switch.current?.takeIf { it.configured }

    /** The running Discord's settings, for Link Discord; null when off. */
    fun config(): DiscordConfig? = running()?.config

    /** Link Discord can be offered: Discord is on and the Client Secret is saved. */
    fun linkingOn(): Boolean = config()?.clientSecret() != null

    /** Where [userId] is in voice, for their page on connect; null when not linked or off. */
    fun you(userId: UUID): VoiceYou? = running()?.players?.you?.get(userId)

    /** A link made or removed. */
    fun linksChanged() {
        running()?.players?.linksChanged()
    }

    /** Join voice in their own room, clicked. */
    fun moveToTable(
        discordId: String,
        roomId: UUID,
    ): MoveResult = running()?.players?.moveToTable(discordId, roomId) ?: MoveResult.FAILED

    /** They chose to leave their room ([closed]: closing it, as its host). Never blocks, never throws. */
    fun leftRoom(
        userId: UUID,
        roomId: UUID,
        closed: Boolean,
    ) {
        runCatching { running()?.players?.leftRoom(userId, roomId, closed) }
    }
}
