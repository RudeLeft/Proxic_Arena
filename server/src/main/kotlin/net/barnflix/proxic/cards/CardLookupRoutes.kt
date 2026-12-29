package net.barnflix.proxic.cards

import io.ktor.http.HttpStatusCode
import io.ktor.server.application.call
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import net.barnflix.proxic.base.PlayerTurns
import net.barnflix.proxic.deck.depot.callerId
import net.barnflix.proxic.web.respondError

// The routes of the exact look-ups.

/** Largest pasted list read at once (a 100-card deck with a sideboard is ~120 lines). */
private const val MAX_LIST_CHARS = 20_000

/** Each line is looked up by itself. */
private const val MAX_LIST_LINES = 600

/** For any signed-in player: the gate over /api/cards has asked (DatabaseRoutes.kt). */
fun Route.cardLookupRoutes(lookup: CardLookup) {
    val turns = PlayerTurns(1)
    // The printings window.
    get("/cards/printings") {
        val name =
            call.request.queryParameters["name"]
                ?.trim()
                .orEmpty()
        val tokens = call.request.queryParameters["tokens"] == "true"
        val found = if (name.isEmpty()) null else withContext(Dispatchers.IO) { lookup.printings(name, tokens) }
        if (found == null) {
            return@get call.respondError(HttpStatusCode.NotFound, "CARD_NOT_FOUND", "No card has that exact name.")
        }
        call.respond(found)
    }
    post("/cards/lines") {
        val pasted =
            runCatching { call.receive<PastedList>() }.getOrNull()
                ?: return@post call.respondError(
                    HttpStatusCode.BadRequest,
                    "INVALID_REQUEST",
                    "That list could not be read.",
                )
        if (pasted.text.length > MAX_LIST_CHARS || pasted.text.lines().size > MAX_LIST_LINES) {
            return@post call.respondError(
                HttpStatusCode.PayloadTooLarge,
                "LIST_TOO_LONG",
                "That list is too long to read at once.",
            )
        }
        val read = turns.inTurn(callerId()) { withContext(Dispatchers.IO) { lookup.read(pasted.text) } }
        call.respond(read)
    }
}
