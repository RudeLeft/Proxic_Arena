package net.barnflix.proxic.admin

import io.ktor.http.HttpStatusCode
import io.ktor.server.application.call
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import net.barnflix.proxic.cards.CardList
import net.barnflix.proxic.cards.CardListView
import net.barnflix.proxic.web.respondError

// Spec 0268 (P13-01; Canvas 73, Decision 144) -- the Admin page's card list
// line: the live list's Scryfall date and counts, the last check, the next,
// any failure in plain words, and Check Now. Administrators only.

internal fun Route.adminCardListRoutes(admin: AdminServices) {
    get("/card-list") {
        call.asAdmin(admin) ?: return@get
        call.respond(admin.cardList?.view() ?: CardListView())
    }
    post("/card-list/check") {
        call.asAdmin(admin) ?: return@post
        when (admin.cardList?.checkNow() ?: CardList.CheckNow.OFF) {
            CardList.CheckNow.STARTED -> {
                call.respond(HttpStatusCode.Accepted, admin.cardList!!.view())
            }

            CardList.CheckNow.RUNNING -> {
                call.respondError(HttpStatusCode.Conflict, "CHECK_RUNNING", "A check is already running.")
            }

            CardList.CheckNow.OFF -> {
                call.respondError(
                    HttpStatusCode.Conflict,
                    "CHECKS_OFF",
                    "This server doesn't check Scryfall. That's switched off in its settings.",
                )
            }
        }
    }
}
