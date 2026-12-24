package net.barnflix.proxic.deck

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
import net.barnflix.proxic.ErrorWords
import net.barnflix.proxic.PRINCIPAL_KEY
import net.barnflix.proxic.auth.Role
import net.barnflix.proxic.respondError
import java.util.UUID
import javax.sql.DataSource

// Spec 0279 (Phase 13 step 9; Decision 155; AGENTS CARD-004) -- Print
// proxies, on the Deck Builder and on a deck's Deck Depot page.
// Administrators only until Gate A (Decision 140 Q1). A sheet is made only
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
            return deck.displayName to (request.lines?.takeIf { printable(it) } ?: deck.lines)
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

        /** A list the page may send: as bounded as a working deck's. */
        fun printable(lines: List<WorkingLine>): Boolean =
            lines.size <= WorkingDecks.MAX_LINES &&
                lines.all {
                    it.quantity in 1..WorkingDecks.MAX_QUANTITY && it.cardName.isNotBlank() &&
                        it.cardName.length <= MAX_NAME
                }
    }
}

private fun Route.planRoute(desk: PrintDesk) {
    post("/plan") {
        val user = admin() ?: return@post
        val request = runCatching { call.receive<PrintRequest>() }.getOrNull() ?: return@post noDeck()
        val view =
            withContext(Dispatchers.IO) {
                desk.deckOf(user, request)?.let { (name, lines) -> desk.sheets.plan(lines).view(name) }
            } ?: return@post noDeck()
        call.respond(view)
    }
}

private fun Route.jobRoutes(
    desk: PrintDesk,
    prints: ProxyPrints,
) {
    post("/jobs") {
        val user = admin() ?: return@post
        val request = runCatching { call.receive<PrintRequest>() }.getOrNull() ?: return@post noDeck()
        val found =
            withContext(Dispatchers.IO) {
                desk.deckOf(user, request)?.let { (name, lines) -> name to desk.sheets.plan(lines) }
            }
                ?: return@post noDeck()
        val (name, plan) = found
        if (plan.waitsForPick) {
            return@post call.respondError(
                HttpStatusCode.Conflict,
                "PICK_PRINTINGS",
                "Pick a printing with a picture for each card in red first.",
            )
        }
        val layout = plan.layout(request.main, request.side, request.brought)
        val proxies = plan.proxies(layout)
        if (proxies.isEmpty()) {
            return@post call.respondError(HttpStatusCode.UnprocessableEntity, "NOTHING_TO_PRINT", NOTHING)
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
        val user = admin() ?: return@get
        val view = jobId()?.let { prints.view(user, it) } ?: return@get noJob()
        call.respond(view)
    }

    delete("/jobs/{id}") {
        val user = admin() ?: return@delete
        if (jobId()?.let { prints.cancel(user, it) } != true) return@delete noJob()
        call.respond(HttpStatusCode.NoContent)
    }

    pdfRoute(prints)
}

private fun Route.pdfRoute(prints: ProxyPrints) {
    get("/jobs/{id}/pdf") {
        val user = admin() ?: return@get
        val (file, name) =
            jobId()?.let { prints.pdf(user, it) } ?: return@get call.respondError(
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
        val user = admin() ?: return@post
        val deckId = deckIdOrNull() ?: return@post noDeck()
        val body = runCatching { call.receive<ReprintRequest>() }.getOrNull() ?: return@post noDeck()
        if (authorization.accessFor(user, deckId) == DeckAccess.NO_ACCESS) return@post noDeck()
        val was = WorkingLine(1, body.cardName, body.fromSet, body.fromNumber)
        val result =
            withContext(Dispatchers.IO) {
                reprints.reprint(
                    user,
                    principal.role == Role.ADMIN,
                    Reprint(deckId, was, body.setCode, body.collectorNumber),
                )
            }
        when (result) {
            ReprintResult.Saved -> {
                call.respond(HttpStatusCode.NoContent)
            }

            ReprintResult.Gone -> {
                noDeck()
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

private const val MAX_NAME = 200

private fun encoded(name: String): String =
    java.net.URLEncoder
        .encode(name, Charsets.UTF_8)
        .replace("+", "%20")

/** The caller, when an administrator; anybody else is refused (Decision 140 Q1, until Gate A). */
private suspend fun RoutingContext.admin(): UUID? {
    val user = call.attributes[PRINCIPAL_KEY].user
    if (user.role != Role.ADMIN) {
        call.respondError(HttpStatusCode.Forbidden, "FORBIDDEN", "That action needs an administrator account.")
        return null
    }
    return user.userId
}

private fun RoutingContext.jobId(): UUID? =
    call.parameters["id"]?.let {
        runCatching { UUID.fromString(it) }.getOrNull()
    }

private suspend fun RoutingContext.noDeck() =
    call.respondError(HttpStatusCode.NotFound, "DECK_NOT_FOUND", ErrorWords.NO_DECK)

private suspend fun RoutingContext.noJob() =
    call.respondError(HttpStatusCode.NotFound, "NO_PRINT_JOB", "That PDF is not being made any more.")
