package net.barnflix.proxic.discord

import org.slf4j.Logger
import java.util.UUID

// Spec 0155 Amendment 1 — the running Discord, swapped when Admin's Discord
// box is saved: the old DiscordVoice (its tables' thread and its live
// connection) is stopped and a new one started with the new settings, or
// none at all after "Turn Discord off". No restart.
//
// Rooms and games never wait on this. The lobby reaches Discord only through
// [nudge] and [view], which read [current] (one volatile field) and never
// take the lock a Save holds; a Save itself only stops threads and starts
// new ones, which wait for nothing. Channels already made stay in Discord
// (the setup guide says so): the next DiscordVoice adopts any still named
// as an open room, and clears the rest, as after a restart.

class DiscordSwitch(
    private val settings: DiscordSettings,
    /** A DiscordVoice for these settings (not started). */
    private val makeVoice: (DiscordConfig) -> DiscordVoice,
    private val log: Logger,
    /** Every lobby page is told: the voice view changed, or Discord went (available false). */
    private val tell: (VoiceView) -> Unit,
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

    fun settingsView(): DiscordSettingsView = settings.view(status())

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
            current?.stop()
            current = null
            val config = settings.current()
            if (config.attempted) {
                if (config.standIn) log.warn("PROXIC_TEST_DISCORD_URL is on: a stand-in Discord. Never in production.")
                val voice = makeVoice(config)
                current = voice
                // Only the running one speaks: a stopped one's late news is dropped.
                voice.changed = { next -> if (current === voice) tell(next) }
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
                .onFailure { log.warn("Discord: telling the lobby failed", it) }
        }
}
