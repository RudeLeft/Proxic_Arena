package net.barnflix.proxic.deck.builder

import io.ktor.http.HttpStatusCode
import io.ktor.server.application.call
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.put
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import net.barnflix.proxic.deck.depot.callerId
import net.barnflix.proxic.web.respondError
import java.util.UUID
import javax.sql.DataSource

// Spec 0286 (Phase 13 P13-13; Decision 163) -- the Deck Builder's List: the
// player's columns (V057__list_columns.sql), and the rules texts its Rules
// text column shows (the search file holds them only folded for searching).

@Serializable
data class ListColumn(
    val column: String,
    val width: Int,
)

/** The player's columns in order; none while they have the starting ones. */
@Serializable
data class ListColumnsView(
    val columns: List<ListColumn> = emptyList(),
)

@Serializable
data class RulesTextsRequest(
    val ids: List<String> = emptyList(),
)

@Serializable
data class RulesTexts(
    /** By printing. */
    val texts: Map<String, String>,
)

class ListColumns(
    private val dataSource: DataSource,
) {
    fun of(owner: UUID): List<ListColumn> =
        dataSource.connection
            .use { c ->
                c.prepareStatement("SELECT list_columns FROM app_user WHERE user_id = ?").use { s ->
                    s.setObject(1, owner)
                    s.executeQuery().use { r -> if (r.next()) r.getString(1) else null }
                }
            }?.let { Json.decodeFromString<List<ListColumn>>(it) }
            .orEmpty()

    /** Keep [columns]; none puts the starting ones back. */
    fun save(
        owner: UUID,
        columns: List<ListColumn>,
    ) {
        dataSource.connection.use { c ->
            c.prepareStatement("UPDATE app_user SET list_columns = ? WHERE user_id = ?").use { s ->
                s.setString(1, columns.takeIf { it.isNotEmpty() }?.let { Json.encodeToString(it) })
                s.setObject(2, owner)
                s.executeUpdate()
            }
        }
    }

    fun rulesTexts(ids: List<UUID>): Map<String, String> =
        dataSource.connection.use { c ->
            c
                .prepareStatement(
                    "SELECT p.id, p.oracle_text FROM card_printing p JOIN card_list_state s ON s.live_slot = p.slot " +
                        "WHERE p.id = ANY(?)",
                ).use { s ->
                    s.setArray(1, c.createArrayOf("uuid", ids.toTypedArray()))
                    s.executeQuery().use { r ->
                        buildMap { while (r.next()) put(r.getString(1), r.getString(2)) }
                    }
                }
        }
}

private val COLUMNS =
    setOf(
        "cost",
        "name",
        "type",
        "set",
        "year",
        "ability",
        "rarity",
        "cmc",
        "power",
        "toughness",
        "colors",
        "rules",
    )
private val WIDTHS = 60..900
private const val MAX_TEXTS = 200

/** Known columns, each once, the Name among them; or none at all (the starting ones). */
private fun fits(columns: List<ListColumn>): Boolean {
    val names = columns.map { it.column }
    return names.isEmpty() ||
        (
            "name" in names && COLUMNS.containsAll(names) && names.distinct().size == names.size &&
                columns.all { it.width in WIDTHS }
        )
}

internal fun Route.listColumnRoutes(desk: WorkingDesk) {
    get("/columns") {
        val owner = callerId()
        call.respond(ListColumnsView(withContext(Dispatchers.IO) { desk.columns.of(owner) }))
    }

    put("/columns") {
        val owner = callerId()
        val columns =
            runCatching { call.receive<ListColumnsView>().columns }.getOrNull()?.takeIf(::fits)
                ?: return@put call.respondError(
                    HttpStatusCode.BadRequest,
                    "INVALID_REQUEST",
                    "Those columns can't be saved.",
                )
        withContext(Dispatchers.IO) { desk.columns.save(owner, columns) }
        call.respond(HttpStatusCode.NoContent)
    }

    post("/rules-texts") {
        val ids =
            runCatching { call.receive<RulesTextsRequest>().ids.map(UUID::fromString) }
                .getOrNull()
                ?.takeIf { it.size <= MAX_TEXTS }
                ?: return@post call.respondError(
                    HttpStatusCode.BadRequest,
                    "INVALID_REQUEST",
                    "Those cards can't be read.",
                )
        call.respond(RulesTexts(withContext(Dispatchers.IO) { desk.columns.rulesTexts(ids) }))
    }
}
