package net.barnflix.proxic.admin

import io.ktor.http.HttpStatusCode
import io.ktor.server.application.ApplicationCall
import io.ktor.server.application.call
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import net.barnflix.proxic.cards.PictureCopy
import net.barnflix.proxic.cards.PictureCopyView
import net.barnflix.proxic.web.respondError
import java.time.Instant
import java.time.format.DateTimeParseException

// Spec 0270 (P13-02; Canvas 73 q3 A, Canvas 75 q4 A) -- the Admin page's Card
// pictures panel: how far the copy has got, the disk, the last top-up, the
// printings copied on first look since the viewer's midnight (`since`), the
// printings with no picture, and Stop / Resume. Administrators only.

internal fun Route.adminPictureRoutes(admin: AdminServices) {
    get("/pictures") {
        call.asAdmin(admin) ?: return@get
        val since =
            try {
                call.request.queryParameters["since"]?.let(Instant::parse)
            } catch (_: DateTimeParseException) {
                null
            } ?: Instant.now().minusSeconds(DAY_SECONDS)
        call.respond(admin.cardList?.pictures?.view(since) ?: PictureCopyView())
    }
    post("/pictures/stop") {
        call.asAdmin(admin) ?: return@post
        val copy = call.pictureCopy(admin) ?: return@post
        copy.stop()
        call.respond(HttpStatusCode.Accepted, copy.view(Instant.now().minusSeconds(DAY_SECONDS)))
    }
    post("/pictures/resume") {
        call.asAdmin(admin) ?: return@post
        val copy = call.pictureCopy(admin) ?: return@post
        copy.resume()
        call.respond(HttpStatusCode.Accepted, copy.view(Instant.now().minusSeconds(DAY_SECONDS)))
    }
}

/** The copy, or a 409 saying it is switched off. */
private suspend fun ApplicationCall.pictureCopy(admin: AdminServices): PictureCopy? {
    val copy = admin.cardList?.pictures
    if (copy == null) {
        respondError(
            HttpStatusCode.Conflict,
            "PICTURE_COPY_OFF",
            "This server doesn't copy Scryfall's pictures. That's switched off in its settings.",
        )
    }
    return copy
}

private const val DAY_SECONDS = 86_400L
