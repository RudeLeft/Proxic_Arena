package net.barnflix.proxic.deck

import io.ktor.http.HttpStatusCode
import io.ktor.server.application.call
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.put
import kotlinx.serialization.Serializable
import net.barnflix.proxic.ErrorWords
import net.barnflix.proxic.respondError
import javax.sql.DataSource

// A deck's icon — spec 0012 (owner 2026-10-25).
//
// The owner picks one of the 100 icons, or none to go back to the
// suggestion from the deck's colours. Somebody the deck is shared with
// sees the owner's choice and may not change it; a stranger learns
// nothing, as with rename and delete (§4.65, §4.66).

/** Spec 0241 -- no default: "none" is asked for with `"icon": null`, never by leaving it out. */
@Serializable
data class IconRequest(
    val icon: String?,
)

@Serializable
data class IconResponse(
    val deckId: String,
    val icon: String?,
)

fun Route.iconRoute(
    dataSource: DataSource,
    authorization: DeckAuthorization,
    /** P11-E10 — the Hall shows a deck's icon: told after it changes. */
    listener: DeckAccessListener = DeckAccessListener.NONE,
) {
    put("/{deckId}/icon") {
        val deckId =
            deckIdOrNull()
                ?: return@put call.respondError(HttpStatusCode.BadRequest, "INVALID_DECK_ID", ErrorWords.NO_DECK)
        when (authorization.accessFor(callerId(), deckId)) {
            DeckAccess.NO_ACCESS -> {
                return@put call.respondError(HttpStatusCode.NotFound, "DECK_NOT_FOUND", ErrorWords.NO_DECK)
            }

            DeckAccess.SHARED -> {
                return@put call.respondError(
                    HttpStatusCode.Forbidden,
                    "DECK_OWNER_REQUIRED",
                    ErrorWords.DECK_OWNER_ONLY,
                )
            }

            DeckAccess.OWNER -> {
                Unit
            }
        }

        // Spec 0241 -- a request that can't be read is refused; it used to
        // count as "none" and take the chosen icon away.
        val icon =
            (
                runCatching { call.receive<IconRequest>() }.getOrNull()
                    ?: return@put call.respondError(
                        HttpStatusCode.BadRequest,
                        "INVALID_REQUEST",
                        "Choose one of the deck icons.",
                    )
            ).icon
        if (icon != null && icon !in DeckIcons.NAMES) {
            return@put call.respondError(
                HttpStatusCode.UnprocessableEntity,
                "INVALID_ICON",
                "Choose one of the deck icons.",
            )
        }

        dataSource.connection.use { connection ->
            connection.prepareStatement("UPDATE imported_deck SET icon = ? WHERE deck_id = ?").use {
                it.setString(1, icon)
                it.setObject(2, deckId)
                it.executeUpdate()
            }
        }
        listener.deckShown(deckId)
        call.respond(IconResponse(deckId.toString(), icon))
    }
}
