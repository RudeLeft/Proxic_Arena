package net.barnflix.proxic.deck

import io.ktor.http.HttpStatusCode
import io.ktor.server.application.call
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.RoutingContext
import io.ktor.server.routing.delete
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.put
import io.ktor.server.routing.route
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import net.barnflix.proxic.ErrorWords
import net.barnflix.proxic.PRINCIPAL_KEY
import net.barnflix.proxic.cards.DeckFormat
import net.barnflix.proxic.cards.Formats
import net.barnflix.proxic.hall.DeckRecords
import net.barnflix.proxic.hall.HallCache
import net.barnflix.proxic.respondError
import java.util.UUID
import javax.sql.DataSource

// Spec 0272 (Phase 13 P13-03) -- the Deck Builder's working decks, and Deck
// Depot's Edit and Edit a copy. Every signed-in player since Gate A (Decision
// 158); each sees and changes only their own working decks.
//
//   GET    /api/working-decks                 the player's working decks
//   POST   /api/working-decks                 a new one ("New Deck", or the next free name)
//   PUT    /api/working-decks/tabs            spec 0284: the open tabs, in order
//   POST   /api/working-decks/{id}/copy       spec 0284: Make a copy: the new working deck
//   GET    /api/working-decks/columns         spec 0286: the List's columns, as the player set them
//   PUT    /api/working-decks/columns         spec 0286: keep them; none puts the starting ones back
//   POST   /api/working-decks/rules-texts     spec 0286: the rules texts of {ids}, for the List's column
//   PUT    /api/working-decks/{id}/format     spec 0287: the format it is built for, {format} (none: any)
//   PUT    /api/working-decks/{id}/token      spec 0294: the picture of one token it brings
//   POST   /api/working-decks/details         spec 0287: the cards of {lines} in full, for the .json download
//   GET    /api/working-decks/printing?name=  a card's default printing (Decision 141 Q2)
//   GET    /api/working-decks/{id}            one, with its "changed since" count and the pictures it waits for
//   PUT    /api/working-decks/{id}/lines      autosave: the whole list, with the revision the page saw
//   PUT    /api/working-decks/{id}/name       rename; a taken name is refused with the next free one offered
//   DELETE /api/working-decks/{id}
//   POST   /api/working-decks/{id}/put        Put in Deck Depot: {update} or a new deck {displayName}
//   POST   /api/working-decks/check           spec 0275: the deck column's check of {lines}, at once as they change,
//                                             and of the {format} the deck is built for (spec 0287)
//   POST   /api/decks/{deckId}/edit           Edit (own deck) or Edit a copy (shared): the working deck's id

@Serializable
data class WorkingDeckList(
    val decks: List<WorkingDeckSummary>,
)

@Serializable
data class WorkingOrigin(
    val deckId: String,
    val displayName: String,
    /** The player's record with it, counted over its current version only. */
    val wins: Int,
    val losses: Int,
)

@Serializable
data class WorkingDeckView(
    val workingDeckId: String,
    val displayName: String,
    val revision: Long,
    val lines: List<WorkingLine>,
    /** The Deck Depot deck it came from, or null (a new deck, or Edit a copy). */
    val origin: WorkingOrigin? = null,
    /** Cards changed since it was put in Deck Depot (Decision 149 Q5); 0 with no origin. */
    val changed: Int = 0,
    /** Cards no printing has a picture of yet: Put in Deck Depot waits for them. */
    val waits: List<String> = emptyList(),
    /** Spec 0287 -- the format it is built for; null for any format. */
    val format: DeckFormat? = null,
    /** Spec 0294 -- the pictures picked for the tokens it brings, a line for each. */
    val tokens: List<WorkingLine> = emptyList(),
)

@Serializable
data class SaveLinesRequest(
    val revision: Long = -1,
    val lines: List<WorkingLine> = emptyList(),
)

@Serializable
data class SavedLines(
    val revision: Long,
    val changed: Int,
    val waits: List<String>,
)

@Serializable
data class WorkingNameRequest(
    val displayName: String = "",
)

@Serializable
data class WorkingNamed(
    val displayName: String,
)

@Serializable
data class PutRequest(
    /** Update the Deck Depot deck it came from; otherwise a new deck. */
    val update: Boolean = false,
    /** A new deck's name; the working deck's own when absent. */
    val displayName: String? = null,
)

@Serializable
data class PutView(
    val deckId: String,
    val displayName: String,
    val updated: Boolean,
    val recordRestarted: Boolean,
    val notes: List<String>,
)

/** A refusal with what the page needs to say it: each reason, the cards it waits for, a free name. */
@Serializable
data class WorkingRefusal(
    val errorCode: String,
    val detail: String,
    val problems: List<String> = emptyList(),
    val waits: List<String> = emptyList(),
    val suggestion: String? = null,
    val requestId: String? = null,
)

@Serializable
data class EditedView(
    val workingDeckId: String,
)

fun Route.workingDeckRoutes(
    dataSource: DataSource,
    depot: WorkingDeckPut,
    hall: HallCache?,
    check: WorkingDeckCheck,
) {
    val desk = WorkingDesk(dataSource, depot, hall)
    route("/working-decks") {
        listRoutes(desk)
        tabRoutes(desk)
        listColumnRoutes(desk)
        saveRoutes(desk)
        putRoute(desk)
        formatRoutes(desk, check)
        tokenPictureRoute(desk)
        // Spec 0275 -- the deck column's warnings, groups and "Brought with the deck", for the lines as they are now.
        post("/check") {
            val body = runCatching { call.receive<CheckRequest>() }.getOrNull()
            val lines = body?.run { valid(lines) && valid(tokens) } ?: false
            if (body == null || !lines || body.format?.let(Formats::isKey) == false) {
                return@post call.respondError(HttpStatusCode.BadRequest, "INVALID_REQUEST", UNCHECKED)
            }
            call.respond(withContext(Dispatchers.IO) { check.check(body.lines, body.format, body.tokens) })
        }
    }
    editRoute(desk)
}

/** What the routes share: the stores, and a working deck as the page sees it. */
internal class WorkingDesk(
    val dataSource: DataSource,
    val depot: WorkingDeckPut,
    val hall: HallCache?,
) {
    val decks = WorkingDecks(dataSource)
    val tabs = WorkingDeckTabs(dataSource)
    val columns = ListColumns(dataSource)
    val formats = DeckFormats(dataSource)
    val tokens = TokenPictures(dataSource)
    val cards = BuilderCards(dataSource)

    suspend fun view(
        owner: UUID,
        id: UUID,
    ): WorkingDeckView? =
        withContext(Dispatchers.IO) {
            val deck = decks.get(owner, id) ?: return@withContext null
            val origin = deck.originDeckId?.let { originOf(it, owner) }
            val was = deck.originDeckId?.let { o -> dataSource.connection.use { WorkingDecks.depotLines(it, o) } }
            WorkingDeckView(
                deck.id.toString(),
                deck.displayName,
                deck.revision,
                deck.lines,
                origin,
                was?.let { WorkingDecks.changed(it, deck.lines) } ?: 0,
                depot.waits(deck.lines),
                deck.format?.let(Formats::of),
                deck.tokens,
            )
        }

    /** The Depot deck a working deck came from, with the player's record on it; null once it has gone. */
    private fun originOf(
        deckId: UUID,
        owner: UUID,
    ): WorkingOrigin? {
        val name =
            dataSource.connection.use { c ->
                c.prepareStatement("SELECT display_name FROM imported_deck WHERE deck_id = ?").use { s ->
                    s.setObject(1, deckId)
                    s.executeQuery().use { r -> if (r.next()) r.getString(1) else null }
                }
            } ?: return null
        val record = hall?.let { DeckRecords.of(it.hall().games, owner)[deckId.toString()] }
        return WorkingOrigin(deckId.toString(), name, record?.wins ?: 0, record?.losses ?: 0)
    }
}

private fun Route.listRoutes(desk: WorkingDesk) {
    val decks = desk.decks
    get {
        val owner = player()
        call.respond(WorkingDeckList(withContext(Dispatchers.IO) { decks.list(owner) }))
    }

    post {
        val owner = player()
        val id = withContext(Dispatchers.IO) { decks.create(owner) }
        call.respond(desk.view(owner, id)!!)
    }

    get("/printing") {
        val name =
            call.request.queryParameters["name"]
                .orEmpty()
                .trim()
        val found = if (name.isEmpty()) null else withContext(Dispatchers.IO) { desk.cards.defaultPrinting(name) }
        if (found == null) {
            return@get call.respondError(HttpStatusCode.NotFound, "CARD_NOT_FOUND", "No card has that exact name.")
        }
        call.respond(found)
    }

    get("/{id}") {
        val owner = player()
        val found = workingId()?.let { desk.view(owner, it) } ?: return@get notFound()
        call.respond(found)
    }

    delete("/{id}") {
        val owner = player()
        val gone = workingId()?.let { withContext(Dispatchers.IO) { decks.delete(owner, it) } } ?: false
        if (!gone) return@delete notFound()
        call.respond(HttpStatusCode.NoContent)
    }
}

private fun Route.saveRoutes(desk: WorkingDesk) {
    val decks = desk.decks

    put("/{id}/lines") {
        val owner = player()
        val id = workingId() ?: return@put notFound()
        val body = runCatching { call.receive<SaveLinesRequest>() }.getOrNull()
        val lines = body?.lines?.takeIf { valid(it) }
        if (body == null || lines == null) {
            return@put call.respondError(
                HttpStatusCode.BadRequest,
                "INVALID_REQUEST",
                "That deck list can't be saved.",
            )
        }
        when (val saved = withContext(Dispatchers.IO) { decks.save(owner, id, body.revision, lines) }) {
            SaveResult.Gone -> {
                notFound()
            }

            SaveResult.Stale -> {
                call.respondError(
                    HttpStatusCode.Conflict,
                    "DECK_CHANGED",
                    "This deck was changed in another tab. Its newest list is shown.",
                )
            }

            is SaveResult.Saved -> {
                val shown = desk.view(owner, id) ?: return@put notFound()
                call.respond(SavedLines(saved.revision, shown.changed, shown.waits))
            }
        }
    }

    put("/{id}/name") {
        val owner = player()
        val id = workingId() ?: return@put notFound()
        val name =
            runCatching { call.receive<WorkingNameRequest>() }.getOrNull()?.let { DeckNames.typed(it.displayName) }
                ?: return@put call.respondError(
                    HttpStatusCode.UnprocessableEntity,
                    "INVALID_DECK_NAME",
                    DeckNames.RULE,
                )
        when (val renamed = withContext(Dispatchers.IO) { decks.rename(owner, id, name) }) {
            WorkingRename.Gone -> notFound()
            WorkingRename.Renamed -> call.respond(WorkingNamed(name))
            is WorkingRename.Taken -> nameTaken(name, renamed.suggestion)
        }
    }
}

private fun Route.putRoute(desk: WorkingDesk) {
    post("/{id}/put") {
        val owner = player()
        val id = workingId() ?: return@post notFound()
        val body = runCatching { call.receive<PutRequest>() }.getOrNull() ?: PutRequest()
        val name =
            body.displayName?.let {
                DeckNames.typed(it) ?: return@post call.respondError(
                    HttpStatusCode.UnprocessableEntity,
                    "INVALID_DECK_NAME",
                    DeckNames.RULE,
                )
            }
        when (val result = withContext(Dispatchers.IO) { desk.depot.put(owner, id, body.update, name) }) {
            PutResult.Gone -> {
                notFound()
            }

            PutResult.Busy -> {
                call.respondError(
                    HttpStatusCode.Conflict,
                    "DECK_CHECK_RUNNING",
                    "One of your decks is being checked. Try again when it is done.",
                )
            }

            is PutResult.NameTaken -> {
                nameTaken(result.displayName, result.suggestion)
            }

            is PutResult.Refused -> {
                call.respondError(HttpStatusCode.UnprocessableEntity) { requestId ->
                    WorkingRefusal(result.code, result.detail, result.problems, result.waits, requestId = requestId)
                }
            }

            is PutResult.Put -> {
                call.respond(
                    PutView(
                        result.deckId.toString(),
                        result.displayName,
                        result.updated,
                        result.recordRestarted,
                        result.notes,
                    ),
                )
            }
        }
    }
}

private const val UNCHECKED = "That deck list can't be checked."

@Serializable
data class CheckRequest(
    val lines: List<WorkingLine> = emptyList(),
    val format: String? = null,
    val tokens: List<WorkingLine> = emptyList(),
)

/** Decision 149 Q1 -- Edit on your own deck, Edit a copy on a deck shared with you. */
private fun Route.editRoute(desk: WorkingDesk) {
    val authorization = DeckAuthorization(desk.dataSource)
    post("/decks/{deckId}/edit") {
        val owner = player()
        val deckId = deckIdOrNull() ?: return@post notFound()
        val made =
            withContext(Dispatchers.IO) {
                when (authorization.accessFor(owner, deckId)) {
                    DeckAccess.OWNER -> desk.decks.editOwn(owner, deckId)
                    DeckAccess.SHARED -> desk.decks.editCopy(owner, deckId)
                    DeckAccess.NO_ACCESS -> null
                }
            } ?: return@post notFound()
        call.respond(EditedView(made.toString()))
    }
}

/** The signed-in caller: every player since Gate A (Decision 158); the /api gate refuses anybody signed out. */
internal fun RoutingContext.player(): UUID = call.attributes[PRINCIPAL_KEY].user.userId

internal fun RoutingContext.workingId(): UUID? =
    call.parameters["id"]?.let {
        runCatching { UUID.fromString(it) }.getOrNull()
    }

internal suspend fun RoutingContext.notFound() =
    call.respondError(HttpStatusCode.NotFound, "DECK_NOT_FOUND", ErrorWords.NO_DECK)

private suspend fun RoutingContext.nameTaken(
    name: String,
    suggestion: String,
) = call.respondError(HttpStatusCode.Conflict) { requestId ->
    WorkingRefusal("DECK_NAME_TAKEN", DeckNames.takenMessage(name), suggestion = suggestion, requestId = requestId)
}

private val CONTROL = Regex("\\p{Cntrl}")

/** A list a working deck may hold: a bounded number of lines, each a plain card name and printing. */
internal fun valid(lines: List<WorkingLine>): Boolean =
    lines.size <= WorkingDecks.MAX_LINES &&
        lines.all { line ->
            line.quantity in 1..WorkingDecks.MAX_QUANTITY &&
                line.cardName.isNotBlank() &&
                line.cardName.length <= MAX_NAME &&
                listOfNotNull(line.cardName, line.setCode, line.collectorNumber).none { CONTROL.containsMatchIn(it) } &&
                (line.setCode?.length ?: 0) <= MAX_PART &&
                (line.collectorNumber?.length ?: 0) <= MAX_PART
        }

private const val MAX_NAME = 200
private const val MAX_PART = 16
