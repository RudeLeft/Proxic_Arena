package net.barnflix.proxic.start

import io.ktor.server.application.ApplicationStopping
import io.ktor.server.application.log
import io.ktor.server.routing.Route
import io.ktor.server.routing.application
import net.barnflix.proxic.base.Database
import net.barnflix.proxic.discord.DiscordLinking
import net.barnflix.proxic.discord.DiscordLinks
import net.barnflix.proxic.discord.DiscordSettings
import net.barnflix.proxic.discord.DiscordSwitch
import net.barnflix.proxic.discord.DiscordVoice
import net.barnflix.proxic.discord.LINK_BACK_PATH
import net.barnflix.proxic.discord.TableRoom
import net.barnflix.proxic.discord.VoiceFaces
import net.barnflix.proxic.discord.discordLinkRoutes
import net.barnflix.proxic.discord.voiceFaceRoutes
import net.barnflix.proxic.lobby.LobbyService
import net.barnflix.proxic.room.RoomService

// Spec 0155 — Discord voice channels for the tables, wired. Its own file,
// as RoomWiring is: Application.kt is at detekt's limits.

/**
 * Discord's tables and the Voice Chat box. Spec 0155 Amendment 1: the
 * settings are Admin's Discord box's once saved (else the settings file's),
 * and a Save there switches the running Discord over at once ([DiscordSwitch]).
 * With neither, nothing runs and no box or button shows. The lobby only
 * nudges it; it reads the rooms itself, on its own thread, so no room or game
 * ever waits for Discord.
 */
internal fun Route.startDiscord(
    rooms: RoomService,
    lobby: LobbyService,
    config: ServerConfig,
    database: Database,
): DiscordSwitch {
    // Spec 0156 — linked Discord accounts, and the Link Discord round trip.
    val links = DiscordLinks(database.dataSource())
    val linking = DiscordLinking(links, config.publicOrigin.trimEnd('/') + LINK_BACK_PATH)
    val switch =
        DiscordSwitch(
            DiscordSettings(database.dataSource(), config.sessionSecret(), config.discord),
            makeVoice = { settings ->
                DiscordVoice(
                    settings,
                    rooms = { rooms.list.active().map { TableRoom(it.roomId, it.displayName()) } },
                    log = application.log,
                    links = links::all,
                )
            },
            log = application.log,
            tell = lobby.voiceChanged,
            tellYou = lobby.voiceYouChanged,
            redirectUrl = linking.redirectUrl,
        )
    lobby.voice = switch::view
    lobby.roomsMoved = switch::nudge
    lobby.voiceYou = switch.players::you
    lobby.leftRoom = switch.players::leftRoom
    switch.start()
    application.monitor.subscribe(ApplicationStopping) { switch.stop() }
    // Inside /api, so the session and CSRF gate covers it (GUARDED_API: /api/voice).
    voiceFaceRoutes(VoiceFaces(switch::faceOf))
    discordLinkRoutes(switch.players, links, linking, roomOf = { rooms.roomOf(it)?.roomId })
    return switch
}
