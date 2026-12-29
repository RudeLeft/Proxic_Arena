package net.barnflix.proxic.report

import io.ktor.http.ContentDisposition
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.ApplicationCall
import io.ktor.server.application.call
import io.ktor.server.application.log
import io.ktor.server.request.receive
import io.ktor.server.response.header
import io.ktor.server.response.respond
import io.ktor.server.response.respondFile
import io.ktor.server.response.respondOutputStream
import io.ktor.server.routing.Route
import io.ktor.server.routing.delete
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.put
import kotlinx.serialization.Serializable
import net.barnflix.proxic.admin.AdminAction
import net.barnflix.proxic.admin.AdminServices
import net.barnflix.proxic.admin.adminBody
import net.barnflix.proxic.admin.asAdmin
import net.barnflix.proxic.base.PlayerTurns
import net.barnflix.proxic.base.warnCoded
import net.barnflix.proxic.start.PRINCIPAL_KEY
import net.barnflix.proxic.web.ErrorWords
import net.barnflix.proxic.web.Refusal
import net.barnflix.proxic.web.respondError

// Sending a report (any signed-in player, behind the /api
// gate), and reading them (administrators only).

private val NO_REPORT = Refusal("NO_REPORT", "That report doesn't exist.")
private val BAD_REPORT = Refusal("INVALID_REPORT", "That report could not be read.")
private val BAD_SWITCH = Refusal("INVALID_REQUEST", ErrorWords.ON_OR_OFF)
private val BAD_CHANGE = Refusal("INVALID_REQUEST", "Choose a status or write a note.")

/**
 * POST /api/reports — a player sends a problem or an idea.
 * [saved] hears of each report once it is saved and answered for (the
 * administrators' email, sent in the background); it can never change the
 * player's answer.
 */
fun Route.reportRoutes(
    reports: Reports,
    saved: (Int) -> Unit = {},
) {
    // One at a time from each player: a report's picture is megabytes, read before anything can refuse it.
    val turns = PlayerTurns(1)
    post("/reports") {
        val sender = call.attributes[PRINCIPAL_KEY].user.userId
        try {
            val number =
                turns.inTurn(sender) {
                    runCatching { call.receive<ReportSubmission>() }.getOrNull()?.let { reports.submit(sender, it) }
                } ?: return@post call.respondError(HttpStatusCode.BadRequest, BAD_REPORT)
            call.respond(HttpStatusCode.Created, ReportSent(number))
            runCatching { saved(number) }
                .onFailure {
                    call.application.log.warnCoded(
                        "EMAIL_NOT_SENT",
                        "report #{}: the email was not started: {}",
                        number,
                        it.toString(),
                    )
                }
        } catch (refused: ReportRefused) {
            call.respondError(
                HttpStatusCode.UnprocessableEntity,
                "REPORT_REFUSED",
                refused.message ?: "Your report could not be sent. Try again.",
            )
        }
    }
}

/** Admin → Reports, "Email new reports". */
@Serializable
data class ReportEmailsChange(
    val on: Boolean? = null,
)

/** The report's number from the path, or a 404 already answered. */
private suspend fun ApplicationCall.reportNumber(): Int? {
    val number = parameters["number"]?.toIntOrNull()
    if (number == null) respondError(HttpStatusCode.NotFound, NO_REPORT)
    return number
}

/** The Admin page's Reports tab: under /api/admin, administrators only. */
fun Route.adminReportRoutes(admin: AdminServices) {
    get("/reports") {
        call.asAdmin(admin) ?: return@get
        val list = admin.reports?.list() ?: ReportsResponse(emptyList(), 0)
        call.respond(list.copy(emailNew = admin.reportEmails?.on() ?: false))
    }
    adminReportEmailRoutes(admin)
    get("/reports/{number}") {
        val by = call.asAdmin(admin) ?: return@get
        val number = call.reportNumber() ?: return@get
        val report =
            admin.reports?.detail(number, by.user.userId)
                ?: return@get call.respondError(HttpStatusCode.NotFound, NO_REPORT)
        call.respond(report)
    }
    put("/reports/{number}") {
        val (by, sent) = call.adminBody<ReportChange>(admin) ?: return@put
        val number = call.reportNumber() ?: return@put
        val change =
            sent
                ?: return@put call.respondError(HttpStatusCode.BadRequest, BAD_CHANGE)
        val reports = admin.reports
        if (reports == null || !reports.change(number, change)) {
            return@put call.respondError(HttpStatusCode.NotFound, NO_REPORT)
        }
        call.respond(
            reports.detail(number, by.user.userId)
                ?: return@put call.respondError(HttpStatusCode.NotFound, NO_REPORT),
        )
    }
    delete("/reports/{number}") {
        call.asAdmin(admin) ?: return@delete
        val number = call.reportNumber() ?: return@delete
        if (admin.reports?.delete(number) != true) return@delete call.respondError(HttpStatusCode.NotFound, NO_REPORT)
        call.respond(HttpStatusCode.NoContent)
    }
    adminReportDownloads(admin)
}

/** "Email new reports", on or off; kept on the server, recorded when switched. */
private fun Route.adminReportEmailRoutes(admin: AdminServices) {
    put("/report-emails") {
        val (by, sent) = call.adminBody<ReportEmailsChange>(admin) ?: return@put
        val switch = admin.reportEmails ?: return@put call.respondError(HttpStatusCode.NotFound, NO_REPORT)
        val on =
            sent?.on
                ?: return@put call.respondError(HttpStatusCode.BadRequest, BAD_SWITCH)
        if (switch.set(on, by.user.userId)) {
            admin.records.actions.record(
                by.user.userId,
                by.user.email,
                if (on) AdminAction.REPORT_EMAILS_ON else AdminAction.REPORT_EMAILS_OFF,
                "server",
            )
        }
        call.respond(ReportEmailsChange(switch.on()))
    }
}

/** One file to read in the page, or the whole report as a zip. */
private fun Route.adminReportDownloads(admin: AdminServices) {
    get("/reports/{number}/files/{name}") {
        val by = call.asAdmin(admin) ?: return@get
        val number = call.reportNumber() ?: return@get
        val file =
            admin.reports?.file(number, call.parameters["name"].orEmpty(), by.user.userId)
                ?: return@get call.respondError(HttpStatusCode.NotFound, NO_REPORT)
        val type =
            when {
                file.name.endsWith(".png") -> ContentType.Image.PNG
                file.name.endsWith(".jpg") -> ContentType.Image.JPEG
                file.name.endsWith(".gz") -> ContentType.Application.GZip
                else -> ContentType.Text.Plain.withParameter("charset", "utf-8")
            }
        call.response.header(HttpHeaders.ContentType, type.toString())
        call.respondFile(file)
    }
    get("/reports/{number}/zip") {
        val by = call.asAdmin(admin) ?: return@get
        val number = call.reportNumber() ?: return@get
        val reports = admin.reports
        if (reports?.detail(number) == null) return@get call.respondError(HttpStatusCode.NotFound, NO_REPORT)
        call.response.header(
            HttpHeaders.ContentDisposition,
            ContentDisposition.Attachment
                .withParameter(ContentDisposition.Parameters.FileName, "proxic-report-$number.zip")
                .toString(),
        )
        call.respondOutputStream(ContentType.Application.Zip) { reports.zip(number, this, by.user.userId) }
    }
}
