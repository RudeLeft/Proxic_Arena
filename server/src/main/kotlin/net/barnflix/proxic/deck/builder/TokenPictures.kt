package net.barnflix.proxic.deck.builder

import io.ktor.http.HttpStatusCode
import io.ktor.server.application.call
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.put
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import net.barnflix.proxic.deck.depot.callerId
import net.barnflix.proxic.web.respondError
import java.sql.Connection
import java.sql.ResultSet
import java.util.UUID
import javax.sql.DataSource

// The owner's choice: the pictures a player
// picked for the tokens a deck brings (V062__token_pictures.sql). A pick is a
// line of one copy: the token's name and the printing whose picture it wears.
// Put in Deck Depot gives the deck's token that picture, and a game shows it.

class TokenPictures(
    private val dataSource: DataSource,
) {
    /** Keeps [pick] for the working deck, in place of the one it had for that token; false: no such deck of theirs. */
    fun pick(
        owner: UUID,
        id: UUID,
        pick: WorkingLine,
    ): Boolean =
        dataSource.connection.use { c ->
            c
                .prepareStatement(
                    """
                    INSERT INTO working_deck_token (working_deck_id, token_name, set_code, collector_number)
                    SELECT working_deck_id, ?, ?, ? FROM working_deck d WHERE working_deck_id = ? AND owner_user_id = ?
                       AND (SELECT count(*) FILTER (WHERE lower(token_name) <> lower(?)) FROM working_deck_token t
                             WHERE t.working_deck_id = d.working_deck_id) < ${WorkingDecks.MAX_LINES}
                    ON CONFLICT (working_deck_id, lower(token_name))
                      DO UPDATE SET set_code = excluded.set_code, collector_number = excluded.collector_number
                    """.trimIndent(),
                ).use { s ->
                    s.setString(1, pick.cardName)
                    s.setString(2, pick.setCode)
                    s.setString(3, pick.collectorNumber)
                    s.setObject(4, id)
                    s.setObject(5, owner)
                    s.setString(6, pick.cardName)
                    s.executeUpdate() == 1
                }
        }

    companion object {
        /** A working deck's picks. */
        fun of(
            c: Connection,
            id: UUID,
        ): List<WorkingLine> = read(c, "working_deck_token WHERE working_deck_id = ? ORDER BY token_name", id)

        /** The tokens a Depot deck has, as picks: Edit keeps the pictures it shows. */
        fun ofDepot(
            c: Connection,
            deckId: UUID,
        ): List<WorkingLine> =
            read(
                c,
                "deck_token WHERE deck_id = ? AND set_code IS NOT NULL AND collector_number IS NOT NULL " +
                    "ORDER BY line_number",
                deckId,
            ).distinctBy { it.cardName.lowercase() }

        private fun read(
            c: Connection,
            from: String,
            id: UUID,
        ): List<WorkingLine> =
            c.prepareStatement("SELECT token_name, set_code, collector_number FROM $from").use { s ->
                s.setObject(1, id)
                s.executeQuery().use { r -> buildList { while (r.next()) add(line(r)) } }
            }

        private fun line(r: ResultSet) = WorkingLine(1, r.getString(1), r.getString(2), r.getString(3))

        /** A new working deck's picks. */
        fun write(
            c: Connection,
            id: UUID,
            picks: List<WorkingLine>,
        ) {
            c
                .prepareStatement(
                    "INSERT INTO working_deck_token (working_deck_id, token_name, set_code, collector_number) " +
                        "VALUES (?, ?, ?, ?)",
                ).use { s ->
                    for (pick in picks) {
                        s.setObject(1, id)
                        s.setString(2, pick.cardName)
                        s.setString(3, pick.setCode)
                        s.setString(4, pick.collectorNumber)
                        s.addBatch()
                    }
                    s.executeBatch()
                }
        }
    }
}

internal fun Route.tokenPictureRoute(desk: WorkingDesk) {
    put("/{id}/token") {
        val owner = callerId()
        val id = pathId() ?: return@put notFound()
        val pick = runCatching { call.receive<WorkingLine>() }.getOrNull()?.takeIf { valid(listOf(it)) }
        if (pick?.setCode == null || pick.collectorNumber == null) {
            return@put call.respondError(HttpStatusCode.BadRequest, "INVALID_REQUEST", "That picture can't be used.")
        }
        if (!withContext(Dispatchers.IO) { desk.tokens.pick(owner, id, pick) }) return@put notFound()
        call.respond(HttpStatusCode.NoContent)
    }
}
