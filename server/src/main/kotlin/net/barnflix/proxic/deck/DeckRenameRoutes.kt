package net.barnflix.proxic.deck

import io.ktor.http.HttpStatusCode
import io.ktor.server.application.call
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.patch
import kotlinx.serialization.Serializable
import net.barnflix.proxic.ErrorWords
import net.barnflix.proxic.inTransaction
import net.barnflix.proxic.respondError
import java.util.UUID
import javax.sql.DataSource

// Renaming a deck — PHASE_07 §7.65, owner decisions 17 and 18.
//
// The owner only, to a name they do not already use. Allowed while
// the deck is selected in a room, because a room, a setup and a match
// all refer to the deck by id: the name is a label, and changing it
// moves nothing. A room holding the deck is told, so its members see
// the new name without waiting for some other change.

@Serializable
data class RenameRequest(
    val displayName: String = "",
)

@Serializable
data class RenamedResponse(
    val deckId: String,
    val displayName: String,
)

private sealed interface RenameResult {
    data object Renamed : RenameResult

    data object Gone : RenameResult

    data object Taken : RenameResult
}

fun Route.renameRoute(
    dataSource: DataSource,
    authorization: DeckAuthorization,
    deckAccess: DeckAccessListener = DeckAccessListener.NONE,
) {
    patch("/{deckId}") {
        val deckId =
            deckIdOrNull()
                ?: return@patch call.respondError(HttpStatusCode.BadRequest, "INVALID_DECK_ID", ErrorWords.NO_DECK)

        // The same three answers as delete (§4.65, §4.66): a stranger
        // learns nothing, a recipient is told it is not theirs.
        val owner = callerId()
        when (authorization.accessFor(owner, deckId)) {
            DeckAccess.NO_ACCESS -> {
                return@patch call.respondError(HttpStatusCode.NotFound, "DECK_NOT_FOUND", ErrorWords.NO_DECK)
            }

            DeckAccess.SHARED -> {
                return@patch call.respondError(
                    HttpStatusCode.Forbidden,
                    "DECK_OWNER_REQUIRED",
                    ErrorWords.DECK_OWNER_ONLY,
                )
            }

            DeckAccess.OWNER -> {
                Unit
            }
        }

        val body =
            runCatching { call.receive<RenameRequest>() }.getOrNull()
                ?: return@patch call.respondError(HttpStatusCode.BadRequest, "INVALID_REQUEST", "Enter a deck name.")
        val name =
            DeckNames.typed(body.displayName)
                ?: return@patch call.respondError(
                    HttpStatusCode.UnprocessableEntity,
                    "INVALID_DECK_NAME",
                    DeckNames.RULE,
                )

        when (rename(dataSource, owner, deckId, name)) {
            RenameResult.Gone -> {
                call.respondError(HttpStatusCode.NotFound, "DECK_NOT_FOUND", ErrorWords.NO_DECK)
            }

            RenameResult.Taken -> {
                call.respondError(HttpStatusCode.Conflict, "DECK_NAME_TAKEN", DeckNames.takenMessage(name))
            }

            RenameResult.Renamed -> {
                deckAccess.deckRenamed(deckId)
                call.respond(RenamedResponse(deckId.toString(), name))
            }
        }
    }
}

/**
 * One transaction under the owner's name lock, so a rename and an
 * import racing for the same name cannot both win. Renaming a deck to
 * its own name in different capitals is allowed: the deck itself is
 * not a clash.
 */
private fun rename(
    dataSource: DataSource,
    owner: UUID,
    deckId: UUID,
    name: String,
): RenameResult =
    dataSource.inTransaction { connection ->
        DeckNames.lockOwner(connection, owner)
        // Spec 0272 -- its own working deck in the Deck Builder is the same deck, not a clash.
        val working = WorkingDecks.workingOf(connection, deckId)
        if (DeckNames.taken(connection, owner, name, except = deckId, exceptWorking = working)) {
            return@inTransaction RenameResult.Taken
        }
        val updated =
            connection
                .prepareStatement(
                    "UPDATE imported_deck SET display_name = ? WHERE deck_id = ? AND owner_user_id = ?",
                ).use {
                    it.setString(1, name)
                    it.setObject(2, deckId)
                    it.setObject(3, owner)
                    it.executeUpdate()
                }
        if (updated == 0) return@inTransaction RenameResult.Gone
        // Spec 0272 -- and its working deck in the Deck Builder, which is the same
        // deck to the player: an Update later never puts the old name back.
        if (working != null) {
            connection.prepareStatement("UPDATE working_deck SET display_name = ? WHERE working_deck_id = ?").use {
                it.setString(1, name)
                it.setObject(2, working)
                it.executeUpdate()
            }
        }
        RenameResult.Renamed
    }
