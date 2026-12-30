package net.barnflix.proxic.deck.builder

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
import net.barnflix.proxic.base.PlayerTurns
import net.barnflix.proxic.cards.Formats
import net.barnflix.proxic.deck.DeckAccess
import net.barnflix.proxic.deck.DeckAuthorization
import net.barnflix.proxic.deck.DeckNames
import net.barnflix.proxic.deck.check.CheckTurns
import net.barnflix.proxic.deck.depot.deckIdOrNull
import net.barnflix.proxic.hall.HallCache
import net.barnflix.proxic.start.callerId
import net.barnflix.proxic.web.ErrorWords
import net.barnflix.proxic.web.respondError
import java.util.UUID
import javax.sql.DataSource

// The Deck Builder's working decks, and Deck Depot's Edit and Edit a copy. Any
// signed-in player; each sees and changes only their own.
//
//   GET    /api/working-decks                 the player's working decks
//   POST   /api/working-decks                 a new one ("New Deck", or the next free name)
//   PUT    /api/working-decks/tabs            the open tabs, in order
//   POST   /api/working-decks/{id}/copy       Make a copy: the new working deck
//   GET    /api/working-decks/columns         the List's columns, as the player set them
//   PUT    /api/working-decks/columns         keep them; none puts the starting ones back
//   POST   /api/working-decks/rules-texts     the rules texts of {ids}, for the List's column
//   PUT    /api/working-decks/{id}/format     the format it is built for, {format} (none: any)
//   PUT    /api/working-decks/{id}/token      the picture of one token it brings
//   POST   /api/working-decks/details         the cards of {lines} in full, for the .json download
//   GET    /api/working-decks/{id}            one, with its "changed since" count and the pictures it waits for
//   PUT    /api/working-decks/{id}/lines      autosave: the whole list, with the revision the page saw
//   PUT    /api/working-decks/{id}/name       rename; a taken name is refused with the next free one offered
//   DELETE /api/working-decks/{id}
//   POST   /api/working-decks/{id}/put        Put in Deck Depot: {update} or a new deck {displayName}
//   POST   /api/working-decks/check           the deck column's check of {lines}, at once as they change,
//                                             and of the {format} the deck is built for
//   POST   /api/decks/{deckId}/edit           Edit (own deck) or Edit a copy (shared): the working deck's id

fun Route.workingDeckRoutes(
    dataSource: DataSource,
    depot: WorkingDeckPut,
    hall: HallCache?,
    check: WorkingDeckCheck,
) {
    val desk = WorkingDesk(dataSource, depot, hall, check)
    // A check reads every card of the list.
    val turns = PlayerTurns(1)
    route("/working-decks") {
        listRoutes(desk)
        tabRoutes(desk)
        listColumnRoutes(desk)
        saveRoutes(desk)
        putRoute(desk)
        formatRoutes(desk, check, turns)
        tokenPictureRoute(desk)
        // The deck column's warnings, groups and "Brought with the deck", for the lines as they are now.
        post("/check") {
            val body = runCatching { call.receive<CheckRequest>() }.getOrNull()
            val lines = body?.run { valid(lines) && valid(tokens) } ?: false
            if (body == null || !lines || body.format?.let(Formats::isKey) == false) {
                return@post call.respondError(HttpStatusCode.BadRequest, "INVALID_REQUEST", UNCHECKED)
            }
            val checked =
                turns.inTurn(callerId()) {
                    withContext(Dispatchers.IO) { check.check(body.lines, body.format, body.tokens) }
                }
            call.respond(checked)
        }
    }
    editRoute(desk)
}

private fun Route.listRoutes(desk: WorkingDesk) {
    val decks = desk.decks
    // Every open tab's deck is read: one list at a time for a player.
    val lists = PlayerTurns(1)
    get {
        val owner = callerId()
        call.respond(WorkingDeckList(lists.inTurn(owner) { withContext(Dispatchers.IO) { decks.list(owner) } }))
    }

    post {
        val owner = callerId()
        val id = withContext(Dispatchers.IO) { decks.create(owner) }
        call.respond(desk.view(owner, id)!!)
    }

    get("/{id}") {
        val owner = callerId()
        val found = pathId()?.let { desk.view(owner, it) } ?: return@get notFound()
        call.respond(found)
    }

    delete("/{id}") {
        val owner = callerId()
        val gone = pathId()?.let { withContext(Dispatchers.IO) { decks.delete(owner, it) } } ?: false
        if (!gone) return@delete notFound()
        call.respond(HttpStatusCode.NoContent)
    }
}

private fun Route.saveRoutes(desk: WorkingDesk) {
    val decks = desk.decks

    put("/{id}/lines") {
        val owner = callerId()
        val id = pathId() ?: return@put notFound()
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
        val owner = callerId()
        val id = pathId() ?: return@put notFound()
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
        val owner = callerId()
        val id = pathId() ?: return@post notFound()
        val body = runCatching { call.receive<PutRequest>() }.getOrNull() ?: PutRequest()
        val name =
            body.displayName?.let {
                DeckNames.typed(it) ?: return@post call.respondError(
                    HttpStatusCode.UnprocessableEntity,
                    "INVALID_DECK_NAME",
                    DeckNames.RULE,
                )
            }
        when (
            val result =
                CheckTurns.inTurn(owner) {
                    withContext(Dispatchers.IO) { desk.depot.put(owner, id, body.update, name) }
                }
        ) {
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
                    WorkingRefusal(result.code, result.detail, result.problems, requestId = requestId)
                }
            }

            is PutResult.Put -> {
                call.respond(PutView(result.deckId.toString(), result.displayName, result.updated))
            }
        }
    }
}

private const val UNCHECKED = "That deck list can't be checked."

/** The owner's choice: Edit on your own deck, Edit a copy on a deck shared with you. */
private fun Route.editRoute(desk: WorkingDesk) {
    val authorization = DeckAuthorization(desk.dataSource)
    post("/decks/{deckId}/edit") {
        val owner = callerId()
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

/** The {id} in the address; null when it is no id. */
internal fun RoutingContext.pathId(): UUID? =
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
                !(line.sideboard && line.commander) &&
                line.cardName.isNotBlank() &&
                line.cardName.length <= MAX_NAME &&
                listOfNotNull(line.cardName, line.setCode, line.collectorNumber).none { CONTROL.containsMatchIn(it) } &&
                (line.setCode?.length ?: 0) <= MAX_PART &&
                (line.collectorNumber?.length ?: 0) <= MAX_PART
        }

private const val MAX_NAME = 200
private const val MAX_PART = 16
