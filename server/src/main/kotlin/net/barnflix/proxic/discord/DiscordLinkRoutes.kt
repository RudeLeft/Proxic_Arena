package net.barnflix.proxic.discord

import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.call
import io.ktor.server.response.header
import io.ktor.server.response.respond
import io.ktor.server.response.respondBytes
import io.ktor.server.response.respondRedirect
import io.ktor.server.routing.Route
import io.ktor.server.routing.delete
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import net.barnflix.proxic.start.PRINCIPAL_KEY
import net.barnflix.proxic.web.ErrorWords
import net.barnflix.proxic.web.respondError
import java.util.UUID

// Spec 0156 — Link Discord (the Account page's Discord panel) and the move a
// Join voice click asks for. Every route is under /api/voice, so the session
// and CSRF gate covers it (GUARDED_API); each acts for the signed-in player
// only, and never says anything about anybody else.
//
// - GET    /api/voice/link        the panel: can link here? linked? (own name and picture)
// - POST   /api/voice/link        a start: Discord's authorize page, with a fresh state
// - GET    /api/voice/link/back   Discord sends the player back here (the redirect address)
// - DELETE /api/voice/link        unlink (the row deleted)
// - GET    /api/voice/link/face   their own Discord picture, through this server
// - POST   /api/voice/move        Join voice clicked in their own room: moved, or why not

/** The Account page's Discord panel. [name] and [face] only ever go to the player themself. */
@Serializable
data class DiscordLinkView(
    /** Discord is on and the Client Secret is saved: LINK DISCORD shows. */
    val available: Boolean,
    val linked: Boolean,
    val name: String? = null,
    val face: String? = null,
)

@Serializable
data class LinkStartView(
    val url: String,
)

@Serializable
data class MoveView(
    val result: String,
)

/** The path Discord sends a linking player back to, under the public address. */
const val LINK_BACK_PATH = "/api/voice/link/back"

fun Route.discordLinkRoutes(
    switch: DiscordPlayers,
    links: DiscordLinks,
    linking: DiscordLinking,
    /** The room this player is in, if any. */
    roomOf: (UUID) -> UUID?,
) {
    val faces =
        VoiceFaces({ userId ->
            runCatching { links.of(UUID.fromString(userId)) }.getOrNull()?.let {
                discordPicture(switch.config()?.cdnBase ?: DiscordConfig.CDN_BASE, it.discordId, it.avatar)
            }
        })

    fun viewOf(userId: UUID): DiscordLinkView {
        val link = links.of(userId)
        return DiscordLinkView(
            available = switch.linkingOn(),
            linked = link != null,
            name = link?.name,
            face = link?.let { "/api/voice/link/face?v=${Integer.toHexString((it.discordId + it.avatar).hashCode())}" },
        )
    }

    get("/voice/link") {
        val me = call.attributes[PRINCIPAL_KEY].user.userId
        call.respond(withContext(Dispatchers.IO) { viewOf(me) })
    }

    post("/voice/link") {
        val who = call.attributes[PRINCIPAL_KEY]
        when (val start = withContext(Dispatchers.IO) { linking.start(who, switch.config()) }) {
            is LinkStart.Go -> {
                call.respond(LinkStartView(start.url))
            }

            is LinkStart.Refused -> {
                call.respondError(HttpStatusCode.Conflict, "DISCORD_LINK_OFF", start.detail)
            }
        }
    }

    get("/voice/link/back") {
        val who = call.attributes[PRINCIPAL_KEY]
        val query = call.request.queryParameters
        val outcome =
            withContext(Dispatchers.IO) {
                linking.finish(who, query["code"], query["state"], query["error"])
            }
        if (outcome == LinkOutcome.LINKED) switch.linksChanged()
        call.respondRedirect("/account?discord=${outcome.word}")
    }

    delete("/voice/link") {
        val me = call.attributes[PRINCIPAL_KEY].user.userId
        withContext(Dispatchers.IO) { links.unlink(me) }
        switch.linksChanged()
        call.respond(withContext(Dispatchers.IO) { viewOf(me) })
    }

    get("/voice/link/face") {
        val me = call.attributes[PRINCIPAL_KEY].user.userId
        val bytes = withContext(Dispatchers.IO) { faces.of(me.toString()) }
        if (bytes == null) {
            call.respondError(HttpStatusCode.NotFound, "NOT_FOUND", ErrorWords.NO_PICTURE)
            return@get
        }
        call.response.header(HttpHeaders.CacheControl, "private, max-age=86400")
        call.respondBytes(bytes, io.ktor.http.ContentType.Image.PNG)
    }

    post("/voice/move") {
        val me = call.attributes[PRINCIPAL_KEY].user.userId
        val result =
            withContext(Dispatchers.IO) {
                val link = links.of(me)
                val room = roomOf(me)
                if (link == null || room == null) MoveResult.FAILED else switch.moveToTable(link.discordId, room)
            }
        call.respond(MoveView(result.name))
    }
}
