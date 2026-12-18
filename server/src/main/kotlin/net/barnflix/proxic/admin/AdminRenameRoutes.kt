package net.barnflix.proxic.admin

import io.ktor.http.HttpStatusCode
import io.ktor.server.application.call
import io.ktor.server.application.log
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.put
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import net.barnflix.proxic.ErrorWords
import net.barnflix.proxic.auth.AuthEvent
import net.barnflix.proxic.auth.AuthResult
import net.barnflix.proxic.auth.DisplayNameRequest
import net.barnflix.proxic.auth.DisplayNames
import net.barnflix.proxic.auth.Renames
import net.barnflix.proxic.auth.authEvent
import net.barnflix.proxic.auth.label
import net.barnflix.proxic.respondError

// Spec 0041 Amendment 3 — an administrator renames a player (owner
// 2026-11-04, canvas choices A/A).
//
//   PUT /api/admin/accounts/{userId}/display-name   {"displayName": "…"}
//
// Only the display name; the email a player signs in with is changed on
// its own (spec 0154). The same 1-12 rule as sign-up. Everybody's Players list
// changes at once, and the player is told once ("An administrator
// changed your display name to …"), now or when they next connect.

fun Route.adminRenameRoutes(admin: AdminServices) {
    put("/accounts/{userId}/display-name") {
        val by = call.asAdmin(admin) ?: return@put
        val userId = call.userIdParam() ?: return@put
        val renames =
            admin.renames
                ?: return@put call.respondError(
                    HttpStatusCode.ServiceUnavailable,
                    "NO_DATABASE",
                    ErrorWords.NOT_ON_THIS_SERVER,
                )
        val name =
            runCatching { call.receive<DisplayNameRequest>() }.getOrNull()?.displayName?.trim()
                ?: return@put call.respondError(HttpStatusCode.BadRequest, "INVALID_REQUEST", "Enter a display name.")
        DisplayNames.rejectionReason(name)?.let { refused ->
            return@put call.respondError(HttpStatusCode.UnprocessableEntity, "INVALID_DISPLAY_NAME", refused)
        }
        val renamed =
            try {
                renames.rename(userId, name, tell = userId != by.user.userId)
            } catch (_: Renames.Taken) {
                // Spec 0154 decision 1.
                return@put call.respondError(HttpStatusCode.Conflict, "DISPLAY_NAME_TAKEN", DisplayNames.TAKEN)
            } ?: return@put call.respondError(HttpStatusCode.NotFound, "ACCOUNT_NOT_FOUND", ErrorWords.NO_ACCOUNT)
        admin.records.actions.record(
            by.user.userId,
            by.user.label,
            AdminAction.DISPLAY_NAME_CHANGED,
            renamed.label,
            "from=${renamed.was}; to=$name",
        )
        call.application.log.authEvent(
            AuthEvent.DISPLAY_NAME_CHANGED,
            AuthResult.SUCCESS,
            account = renamed.label,
            userId = userId,
            detail = "by=${by.user.label}",
        )
        call.respond(DoneResponse(name, "${renamed.was} is now $name."))
        admin.accountsChanged()
        admin.renamed(userId)
        // Spec 0154 decision 2 — the fix may be the last one the switch was waiting for.
        admin.emailSwitch?.let { withContext(Dispatchers.IO) { it.afterFix() } }
    }
}
