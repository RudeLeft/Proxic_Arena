package net.barnflix.proxic.deck.depot

import io.ktor.http.HttpStatusCode
import io.ktor.server.application.call
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.put
import kotlinx.serialization.Serializable
import net.barnflix.proxic.deck.DeckAccessListener
import net.barnflix.proxic.deck.DeckAuthorization
import net.barnflix.proxic.deck.DeckIcons
import net.barnflix.proxic.deck.ownsOrRefused
import net.barnflix.proxic.web.ErrorWords
import net.barnflix.proxic.web.respondError
import javax.sql.DataSource

// A deck's icon. The owner picks one of the 100, or none for the one its
// colours suggest. Somebody the deck is shared with sees the owner's choice
// and may not change it; a stranger learns nothing.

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
        if (!ownsOrRefused(authorization, deckId)) return@put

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
