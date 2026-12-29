package net.barnflix.proxic.deck.builder

import io.ktor.http.HttpStatusCode
import io.ktor.server.application.call
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.post
import io.ktor.server.routing.put
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject
import net.barnflix.proxic.base.PlayerTurns
import net.barnflix.proxic.cards.Formats
import net.barnflix.proxic.deck.depot.callerId
import net.barnflix.proxic.web.respondError
import java.util.UUID
import javax.sql.DataSource

// The owner's choice: the format a working deck is built for
// (V058__working_deck_format.sql), to play elsewhere: it never reaches Deck
// Depot or a room (FMT-001). And the .json download's card facts.

class DeckFormats(
    private val dataSource: DataSource,
) {
    /** [format] null: for any format. */
    fun save(
        owner: UUID,
        id: UUID,
        format: String?,
    ): Boolean =
        dataSource.connection.use { c ->
            c
                .prepareStatement(
                    "UPDATE working_deck SET format = ? WHERE working_deck_id = ? AND owner_user_id = ?",
                ).use { s ->
                    s.setString(1, format)
                    s.setObject(2, id)
                    s.setObject(3, owner)
                    s.executeUpdate() == 1
                }
        }
}

@Serializable
data class FormatRequest(
    val format: String? = null,
)

/** Each line's card, with everything the card list keeps of it; null for a card it does not hold. */
@Serializable
data class LineDetails(
    val cards: List<JsonObject?>,
)

internal fun Route.formatRoutes(
    desk: WorkingDesk,
    check: WorkingDeckCheck,
    turns: PlayerTurns,
) {
    put("/{id}/format") {
        val owner = callerId()
        val id = pathId() ?: return@put notFound()
        val body = runCatching { call.receive<FormatRequest>() }.getOrNull()
        if (body == null || body.format?.let(Formats::isKey) == false) {
            return@put call.respondError(HttpStatusCode.BadRequest, "INVALID_REQUEST", "There is no such format.")
        }
        if (!withContext(Dispatchers.IO) { desk.formats.save(owner, id, body.format) }) return@put notFound()
        call.respond(HttpStatusCode.NoContent)
    }

    post("/details") {
        val lines = runCatching { call.receive<CheckRequest>() }.getOrNull()?.lines?.takeIf(::valid)
        if (lines == null) {
            return@post call.respondError(HttpStatusCode.BadRequest, "INVALID_REQUEST", "That deck list can't be read.")
        }
        call.respond(LineDetails(turns.inTurn(callerId()) { withContext(Dispatchers.IO) { check.details(lines) } }))
    }
}
