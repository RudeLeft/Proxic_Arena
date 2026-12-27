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
import net.barnflix.proxic.base.inTransaction
import net.barnflix.proxic.deck.DeckNames
import net.barnflix.proxic.deck.depot.callerId
import net.barnflix.proxic.web.respondError
import java.util.UUID
import javax.sql.DataSource

// Spec 0284 (Phase 13 P13-11; Decision 161) -- the Deck Builder's deck tabs:
// which working decks a player has open, in order (V056__deck_tabs.sql), and
// Make a copy from a tab's menu. Closing a tab only puts its deck away.

class WorkingDeckTabs(
    private val dataSource: DataSource,
) {
    /** Spec 0284 -- the player's open tabs, in order; every other deck of theirs is put away. */
    fun open(
        owner: UUID,
        ids: List<UUID>,
    ) = dataSource.inTransaction { c ->
        DeckNames.lockOwner(c, owner)
        c.prepareStatement("UPDATE working_deck SET tab_position = NULL WHERE owner_user_id = ?").use { s ->
            s.setObject(1, owner)
            s.executeUpdate()
        }
        c
            .prepareStatement(
                "UPDATE working_deck SET tab_position = ? WHERE working_deck_id = ? AND owner_user_id = ?",
            ).use { s ->
                ids.forEachIndexed { i, id ->
                    s.setInt(1, i + 1)
                    s.setObject(2, id)
                    s.setObject(3, owner)
                    s.addBatch()
                }
                s.executeBatch()
            }
        Unit
    }

    /** Spec 0284 -- Make a copy: the same cards under the next free name, from no Deck Depot deck. */
    fun copy(
        owner: UUID,
        id: UUID,
    ): UUID? =
        dataSource.inTransaction { c ->
            DeckNames.lockOwner(c, owner)
            val deck = WorkingDecks.read(c, owner, id) ?: return@inTransaction null
            WorkingDecks.insert(
                c,
                owner,
                WorkingHead(
                    DeckNames.nextFree(c, owner, deck.displayName),
                    deck.icon,
                    format = deck.format,
                    tokens = deck.tokens,
                ),
                deck.lines,
            )
        }
}

@Serializable
data class TabsRequest(
    val decks: List<String> = emptyList(),
)

private const val MAX_TABS = 500

/** Spec 0284 -- the deck tabs. */
internal fun Route.tabRoutes(desk: WorkingDesk) {
    put("/tabs") {
        val owner = callerId()
        val ids =
            runCatching { call.receive<TabsRequest>().decks.map(UUID::fromString) }
                .getOrNull()
                ?.takeIf { it.size <= MAX_TABS }
                ?: return@put call.respondError(
                    HttpStatusCode.BadRequest,
                    "INVALID_REQUEST",
                    "Those tabs can't be saved.",
                )
        withContext(Dispatchers.IO) { desk.tabs.open(owner, ids) }
        call.respond(HttpStatusCode.NoContent)
    }

    post("/{id}/copy") {
        val owner = callerId()
        val made =
            pathId()?.let { withContext(Dispatchers.IO) { desk.tabs.copy(owner, it) } }
                ?: return@post notFound()
        call.respond(desk.view(owner, made)!!)
    }
}
