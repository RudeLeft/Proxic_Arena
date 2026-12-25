package net.barnflix.proxic.admin

import io.ktor.http.HttpStatusCode
import io.ktor.server.application.ApplicationCall
import io.ktor.server.application.call
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import net.barnflix.proxic.deck.DeckPictures
import net.barnflix.proxic.deck.DeckPicturesView
import net.barnflix.proxic.respondError

// Spec 0289 (Phase 13 P13-02a; Canvas 90) -- Admin's Deck Pictures panel:
// check the decks, read the report, replace their pictures, stop, put the old
// ones back or delete them. Administrators only.

internal fun Route.adminDeckPictureRoutes(admin: AdminServices) {
    get("/deck-pictures") {
        call.asAdmin(admin) ?: return@get
        call.respond(withContext(Dispatchers.IO) { admin.deckPictures?.view() } ?: DeckPicturesView())
    }
    post("/deck-pictures/check") { call.press(admin, DeckPictures::check) }
    post("/deck-pictures/start") { call.press(admin, DeckPictures::start) }
    post("/deck-pictures/stop") { call.press(admin, DeckPictures::stop) }
    post("/deck-pictures/put-back") { call.press(admin, DeckPictures::putBack) }
    post("/deck-pictures/delete-old") { call.press(admin, DeckPictures::deleteOld) }
}

/** A press of one of the panel's buttons: the panel after it, or a 409 when it moved on meanwhile. */
private suspend fun ApplicationCall.press(
    admin: AdminServices,
    what: DeckPictures.() -> Boolean,
) {
    asAdmin(admin) ?: return
    val decks = admin.deckPictures
    val after = withContext(Dispatchers.IO) { decks?.takeIf { it.what() }?.view() }
    if (after == null) {
        respondError(HttpStatusCode.Conflict, "DECK_PICTURES_NOT_NOW", "That can't be done right now. Look again.")
    } else {
        respond(after)
    }
}
