package net.barnflix.proxic.deck.print

import io.ktor.http.ContentDisposition
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.call
import io.ktor.server.request.receive
import io.ktor.server.response.header
import io.ktor.server.response.respond
import io.ktor.server.response.respondFile
import io.ktor.server.routing.Route
import io.ktor.server.routing.RoutingContext
import io.ktor.server.routing.delete
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.route
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.base.PlayerTurns
import net.barnflix.proxic.deck.DeckAccess
import net.barnflix.proxic.deck.DeckAuthorization
import net.barnflix.proxic.deck.builder.WorkingDecks
import net.barnflix.proxic.deck.builder.WorkingLine
import net.barnflix.proxic.deck.builder.notFound
import net.barnflix.proxic.deck.builder.pathId
import net.barnflix.proxic.deck.builder.valid
import net.barnflix.proxic.deck.check.CheckTurns
import net.barnflix.proxic.deck.depot.DeckReprint
import net.barnflix.proxic.deck.depot.DepotReprint
import net.barnflix.proxic.deck.depot.Reprint
import net.barnflix.proxic.deck.depot.ReprintResult
import net.barnflix.proxic.deck.depot.callerId
import net.barnflix.proxic.deck.depot.deckIdOrNull
import net.barnflix.proxic.start.PRINCIPAL_KEY
import net.barnflix.proxic.web.respondError
import java.util.UUID
import javax.sql.DataSource

// The owner's choice (AGENTS CARD-004): Print
// proxies, on the Deck Builder and on a deck's Deck Depot page.
// Every signed-in player since Gate A (the owner's choice). A sheet is made only
// from the caller's own working deck, or a Depot deck they own or that is
// shared with them.
//
//   POST   /api/print/plan             the print window's reading of a deck {workingDeckId + lines | deckId + swaps}
//   POST   /api/print/jobs             Make the PDF: the same, with the ticks
//   GET    /api/print/jobs/{id}        its progress
//   DELETE /api/print/jobs/{id}        Cancel (or the window closed)
//   GET    /api/print/jobs/{id}/pdf    the PDF (?inline=1: to open in a new tab)
//   POST   /api/decks/{deckId}/printing  a printing picked from Deck Depot, saved keeping the record

/** A printing picked for this PDF only (a deck the caller may not change). */
@Serializable
data class PrintSwap(
    val cardName: String,
    val fromSet: String? = null,
    val fromNumber: String? = null,
    val setCode: String,
    val collectorNumber: String,
)

@Serializable
data class PrintRequest(
    /** The caller's working deck, with the lines the page holds now (its autosave may be a moment behind). */
    val workingDeckId: String? = null,
    val lines: List<WorkingLine>? = null,
    /** A Depot deck the caller owns or that is shared with them. */
    val deckId: String? = null,
    val swaps: List<PrintSwap> = emptyList(),
    val main: Boolean = true,
    val side: Boolean = true,
    val brought: Boolean = true,
)

@Serializable
data class ReprintRequest(
    val cardName: String,
    val fromSet: String? = null,
    val fromNumber: String? = null,
    val setCode: String,
    val collectorNumber: String,
)

@Serializable
data class ReprintRefusal(
    val errorCode: String,
    val detail: String,
    val problems: List<String> = emptyList(),
    val requestId: String? = null,
)

fun Route.proxyRoutes(
    dataSource: DataSource,
    prints: ProxyPrints,
    reprints: DepotReprint,
) {
    val desk = PrintDesk(dataSource)
    route("/print") {
        planRoute(desk)
        jobRoutes(desk, prints)
    }
    reprintRoute(desk.authorization, reprints)
}

/** Working out a sheet reads every printing of the deck: one at a time for a player. */
private val plans = PlayerTurns(1)

private const val MOST_PROXIES = 1_000
private const val TOO_MANY = "That is too many cards for one PDF. The most is 1,000."

/** What the routes share: which deck a request names, if the caller may print it. */
private class PrintDesk(
    private val dataSource: DataSource,
) {
    val sheets = PrintCards(dataSource)
    private val decks = WorkingDecks(dataSource)
    val authorization = DeckAuthorization(dataSource)

    /** The deck's name and lines, if the caller may print it. */
    fun deckOf(
        user: UUID,
        request: PrintRequest,
    ): Pair<String, List<WorkingLine>>? {
        request.workingDeckId?.let { raw ->
            val id = runCatching { UUID.fromString(raw) }.getOrNull() ?: return null
            val deck = decks.get(user, id) ?: return null
            return deck.displayName to (request.lines?.takeIf(::valid) ?: deck.lines)
        }
        val id = request.deckId?.let { runCatching { UUID.fromString(it) }.getOrNull() } ?: return null
        if (authorization.accessFor(user, id) == DeckAccess.NO_ACCESS) return null
        val name =
            dataSource.connection.use { c ->
                c.prepareStatement("SELECT display_name FROM imported_deck WHERE deck_id = ?").use { s ->
                    s.setObject(1, id)
                    s.executeQuery().use { r -> if (r.next()) r.getString(1) else null }
                }
            } ?: return null
        val lines = dataSource.connection.use { WorkingDecks.depotLines(it, id) }
        return name to lines.map { line -> request.swaps.fold(line) { l, swap -> swapped(l, swap) } }
    }

    companion object {
        /** A line with a swap's printing, when the swap is for its card and printing. */
        fun swapped(
            line: WorkingLine,
            swap: PrintSwap,
        ): WorkingLine =
            if (DeckReprint.same(line, WorkingLine(1, swap.cardName, swap.fromSet, swap.fromNumber))) {
                line.copy(setCode = swap.setCode, collectorNumber = swap.collectorNumber)
            } else {
                line
            }
    }
}

private fun Route.planRoute(desk: PrintDesk) {
    post("/plan") {
        val user = callerId()
        val request = runCatching { call.receive<PrintRequest>() }.getOrNull() ?: return@post notFound()
        val view =
            plans.inTurn(user) {
                withContext(Dispatchers.IO) {
                    desk.deckOf(user, request)?.let { (name, lines) -> desk.sheets.plan(lines).view(name) }
                }
            } ?: return@post notFound()
        call.respond(view)
    }
}

private fun Route.jobRoutes(
    desk: PrintDesk,
    prints: ProxyPrints,
) {
    post("/jobs") {
        val user = callerId()
        val request = runCatching { call.receive<PrintRequest>() }.getOrNull() ?: return@post notFound()
        val found =
            plans.inTurn(user) {
                withContext(Dispatchers.IO) {
                    desk.deckOf(user, request)?.let { (name, lines) -> name to desk.sheets.plan(lines) }
                }
            }
                ?: return@post notFound()
        val (name, plan) = found
        if (plan.waitsForPick) {
            return@post call.respondError(
                HttpStatusCode.Conflict,
                "PICK_PRINTINGS",
                "Choose a printing with a picture for each card in red first.",
            )
        }
        val layout = plan.layout(request.main, request.side, request.brought)
        val proxies = plan.proxies(layout)
        if (proxies.isEmpty()) {
            return@post call.respondError(HttpStatusCode.UnprocessableEntity, "NOTHING_TO_PRINT", NOTHING)
        }
        // Far more than a deck, its sideboard and every token it makes.
        if (proxies.size > MOST_PROXIES) {
            return@post call.respondError(HttpStatusCode.UnprocessableEntity, "TOO_MANY_TO_PRINT", TOO_MANY)
        }
        val started =
            prints.start(user, name, proxies, layout) ?: return@post call.respondError(
                HttpStatusCode.Conflict,
                "PRINT_RUNNING",
                "You are already making a PDF. Wait for it, or cancel it.",
            )
        call.respond(HttpStatusCode.Accepted, started)
    }

    get("/jobs/{id}") {
        val user = callerId()
        val view = pathId()?.let { prints.view(user, it) } ?: return@get noJob()
        call.respond(view)
    }

    delete("/jobs/{id}") {
        val user = callerId()
        if (pathId()?.let { prints.cancel(user, it) } != true) return@delete noJob()
        call.respond(HttpStatusCode.NoContent)
    }

    pdfRoute(prints)
}

private fun Route.pdfRoute(prints: ProxyPrints) {
    get("/jobs/{id}/pdf") {
        val user = callerId()
        val (file, name) =
            pathId()?.let { prints.pdf(user, it) } ?: return@get call.respondError(
                HttpStatusCode.NotFound,
                "NO_PDF",
                "That PDF is gone: the daily clean-up removed it. Make it again.",
            )
        val kind =
            if (call.request.queryParameters["inline"] ==
                "1"
            ) {
                ContentDisposition.Inline
            } else {
                ContentDisposition.Attachment
            }
        call.response.header(
            HttpHeaders.ContentDisposition,
            kind
                .withParameter(ContentDisposition.Parameters.FileName, name.replace(Regex("[^\\x20-\\x7E]"), "_"))
                .withParameter(ContentDisposition.Parameters.FileNameAsterisk, "UTF-8''" + encoded(name), false)
                .toString(),
        )
        call.response.header(HttpHeaders.ContentType, ContentType.Application.Pdf.toString())
        call.respondFile(file)
    }
}

private fun Route.reprintRoute(
    authorization: DeckAuthorization,
    reprints: DepotReprint,
) {
    post("/decks/{deckId}/printing") {
        val principal = call.attributes[PRINCIPAL_KEY].user
        val user = callerId()
        val deckId = deckIdOrNull() ?: return@post notFound()
        val body = runCatching { call.receive<ReprintRequest>() }.getOrNull() ?: return@post notFound()
        if (authorization.accessFor(user, deckId) == DeckAccess.NO_ACCESS) return@post notFound()
        val was = WorkingLine(1, body.cardName, body.fromSet, body.fromNumber)
        val result =
            CheckTurns.inTurn(user) {
                withContext(Dispatchers.IO) {
                    reprints.reprint(
                        user,
                        principal.role == Role.ADMIN,
                        Reprint(deckId, was, body.setCode, body.collectorNumber),
                    )
                }
            }
        when (result) {
            ReprintResult.Saved -> {
                call.respond(HttpStatusCode.NoContent)
            }

            ReprintResult.Gone -> {
                notFound()
            }

            ReprintResult.NotOwner -> {
                call.respondError(
                    HttpStatusCode.Conflict,
                    "NOT_DECK_OWNER",
                    "Only the deck's owner can change its printing.",
                )
            }

            is ReprintResult.Refused -> {
                call.respondError(HttpStatusCode.UnprocessableEntity) { requestId ->
                    ReprintRefusal("PRINTING_REFUSED", "That printing can't be used.", result.problems, requestId)
                }
            }
        }
    }
}

private const val NOTHING = "Nothing is ticked to print."

private fun encoded(name: String): String =
    java.net.URLEncoder
        .encode(name, Charsets.UTF_8)
        .replace("+", "%20")

private suspend fun RoutingContext.noJob() =
    call.respondError(HttpStatusCode.NotFound, "NO_PRINT_JOB", "That PDF is not being made any more.")
