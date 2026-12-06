package net.barnflix.proxic

import io.ktor.server.application.ApplicationStopping
import io.ktor.server.application.log
import io.ktor.server.routing.Route
import io.ktor.server.routing.application
import net.barnflix.proxic.discord.DiscordConfig
import net.barnflix.proxic.discord.DiscordVoice
import net.barnflix.proxic.discord.TableRoom
import net.barnflix.proxic.discord.VoiceFaces
import net.barnflix.proxic.discord.voiceFaceRoutes
import net.barnflix.proxic.lobby.LobbyService
import net.barnflix.proxic.room.RoomService

// Spec 0155 — Discord voice channels for the tables, wired. Its own file,
// as RoomWiring is: Application.kt is at detekt's limits.

/**
 * Discord's tables and the Lobby Voice box, when the settings file has the
 * bot's key and the server's ID; null (nothing runs, no box, no button)
 * otherwise. The lobby only nudges it; it reads the rooms itself, on its
 * own thread, so no room or game ever waits for Discord.
 */
internal fun Route.startDiscord(
    rooms: RoomService,
    lobby: LobbyService,
    config: DiscordConfig,
): DiscordVoice? {
    if (!config.attempted) return null
    if (config.standIn) application.log.warn("PROXIC_TEST_DISCORD_URL is on: a stand-in Discord. Never in production.")
    val voice =
        DiscordVoice(
            config,
            rooms = { rooms.list.active().map { TableRoom(it.roomId, it.displayName()) } },
            log = application.log,
        )
    voice.changed = lobby.voiceChanged
    lobby.voice = { voice.view.takeIf { config.configured } }
    lobby.roomsMoved = voice::nudge
    voice.start()
    application.monitor.subscribe(ApplicationStopping) { voice.stop() }
    // Inside /api, so the session and CSRF gate covers it (GUARDED_API: /api/voice).
    voiceFaceRoutes(VoiceFaces(voice))
    return voice
}
