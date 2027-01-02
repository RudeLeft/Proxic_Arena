package net.barnflix.proxic.cards

import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.ApplicationCall
import io.ktor.server.application.call
import io.ktor.server.response.header
import io.ktor.server.response.respondRedirect
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import net.barnflix.proxic.auth.signin.SIGNED_IN
import net.barnflix.proxic.base.PlayerTurns
import net.barnflix.proxic.web.ErrorWords
import net.barnflix.proxic.web.respondError
import java.util.UUID

// A printing's picture from the copy, for any signed-in player (behind the
// sign-in gate every /api route has). A copied printing answers with a
// redirect to its picture's own address (/api/pictures/<sha>, kept a year
// by the browser); one not copied yet is fetched, made and kept there and
// then (a second or two, while the page shows an empty frame with a
// spinning ring), and then answers the same way. A printing Scryfall has no
// picture for is 404.
//
//   GET /api/card-pictures/{printingId}?face=1&size=full|crop
//   GET /api/card-pictures/named?name=Lightning%20Bolt[&size=full]   the card of that name, as a game draws it

fun Route.cardPictureRoutes(copy: PictureCopy) {
    // One player's looks wait for each other, not everybody's for theirs.
    val turns = PlayerTurns(LOOKS_AT_ONCE)
    get("/card-pictures/{printingId}") {
        val id = runCatching { UUID.fromString(call.parameters["printingId"]) }.getOrNull()
        val face =
            call.request.queryParameters["face"]
                ?.toIntOrNull()
                ?.takeIf { it in 0..MAX_FACE } ?: 0
        val size = call.request.queryParameters["size"]
        val found =
            id?.let {
                turns.inTurn(
                    call.attributes[SIGNED_IN].user.userId,
                ) { copy.firstLooks.opened(it, face) }
            }
        val copied = (found as? PictureCopy.LookResult.Copied)?.face
        val sha = if (size == "crop") copied?.cropSha else copied?.fullSha
        if (sha == null) {
            // A first look that failed (Scryfall not answering) is logged by the copy; the page tries again later.
            return@get call.respondError(HttpStatusCode.NotFound, "PICTURE_NOT_FOUND", ErrorWords.NO_PICTURE)
        }
        call.toPicture(sha, size)
    }
}

/** Reads only what the copy already holds, so it answers also on a server that has stopped copying. */
fun Route.namedPictureRoute(store: PictureCopyStore) {
    get("/card-pictures/named") {
        val name = call.request.queryParameters["name"].orEmpty()
        val sha = name.takeIf { it.length in 1..MAX_NAME }?.let { store.named(it) }
        if (sha == null) {
            return@get call.respondError(HttpStatusCode.NotFound, "PICTURE_NOT_FOUND", ErrorWords.NO_PICTURE)
        }
        call.toPicture(sha, call.request.queryParameters["size"])
    }
}

/** A picture Scryfall replaces gets a new address, so the redirect is kept an hour, not a year. */
private suspend fun ApplicationCall.toPicture(
    sha: String,
    size: String?,
) {
    response.header(HttpHeaders.CacheControl, "private, max-age=3600")
    respondRedirect("/api/pictures/$sha" + if (size == "full") "?size=full" else "")
}

private const val MAX_FACE = 7

/** The longest card name there is has 141 letters. */
private const val MAX_NAME = 200
private const val LOOKS_AT_ONCE = 24
