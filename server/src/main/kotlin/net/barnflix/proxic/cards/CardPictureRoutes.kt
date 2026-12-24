package net.barnflix.proxic.cards

import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.call
import io.ktor.server.response.header
import io.ktor.server.response.respondRedirect
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import net.barnflix.proxic.ErrorWords
import net.barnflix.proxic.respondError
import java.util.UUID

// Spec 0269 (P13-02; Decision 140 Q4, Decision 146 q3 B) -- a printing's
// picture from the copy, for any signed-in player (behind the sign-in gate
// every /api route has). A copied printing answers with a redirect to its
// picture's own address (/api/pictures/<sha>, kept a year by the browser);
// one not copied yet is fetched, made and kept there and then (a second or
// two, while the page shows an empty frame with a spinning ring), and then
// answers the same way. A printing Scryfall has no picture for is 404.
//
//   GET /api/card-pictures/{printingId}?face=1&size=full|crop

fun Route.cardPictureRoutes(copy: PictureCopy) {
    get("/card-pictures/{printingId}") {
        val id = runCatching { UUID.fromString(call.parameters["printingId"]) }.getOrNull()
        val face =
            call.request.queryParameters["face"]
                ?.toIntOrNull()
                ?.takeIf { it in 0..MAX_FACE } ?: 0
        val size = call.request.queryParameters["size"]
        val found = id?.let { withContext(Dispatchers.IO) { copy.look(it, face) } }
        val copied = (found as? PictureCopy.LookResult.Copied)?.face
        val sha = if (size == "crop") copied?.cropSha else copied?.fullSha
        if (sha == null) {
            // A first look that failed (Scryfall not answering) is logged by the copy; the page tries again later.
            return@get call.respondError(HttpStatusCode.NotFound, "PICTURE_NOT_FOUND", ErrorWords.NO_PICTURE)
        }
        // A picture Scryfall replaces gets a new address, so the redirect is kept an hour, not a year.
        call.response.header(HttpHeaders.CacheControl, "private, max-age=3600")
        call.respondRedirect("/api/pictures/$sha" + if (size == "full") "?size=full" else "")
    }
}

private const val MAX_FACE = 7
