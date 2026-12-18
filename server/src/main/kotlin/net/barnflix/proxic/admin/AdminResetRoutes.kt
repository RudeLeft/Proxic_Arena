package net.barnflix.proxic.admin

import io.ktor.http.HttpStatusCode
import io.ktor.server.application.call
import io.ktor.server.application.log
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.post
import io.ktor.server.routing.put
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import net.barnflix.proxic.ErrorWords
import net.barnflix.proxic.Refusal
import net.barnflix.proxic.auth.AuthEvent
import net.barnflix.proxic.auth.AuthResult
import net.barnflix.proxic.auth.EmailAddresses
import net.barnflix.proxic.auth.Emails
import net.barnflix.proxic.auth.ResetSend
import net.barnflix.proxic.auth.authEvent
import net.barnflix.proxic.auth.label
import net.barnflix.proxic.respondError

// Spec 0026 — password resets and email addresses, from the Admin page.
//
// An administrator starts a reset; Arena emails the player a link and the
// player chooses their own password. The administrator never sees the link
// or a password (owner 2026-10-28: "I don't want to manage people's
// passwords"), so a reset that cannot be emailed is refused with the
// reason, never shown.
//
//   POST /api/admin/accounts/{userId}/password-reset
//   PUT  /api/admin/accounts/{userId}/email           {"email": "…"}

private val NOT_FOUND = Refusal("ACCOUNT_NOT_FOUND", ErrorWords.NO_ACCOUNT)

fun Route.adminResetRoutes(admin: AdminServices) {
    post("/accounts/{userId}/password-reset") {
        val by = call.asAdmin(admin) ?: return@post
        val userId = call.userIdParam() ?: return@post
        val desk =
            admin.resetDesk
                ?: return@post call.respondError(
                    HttpStatusCode.ServiceUnavailable,
                    "NO_DATABASE",
                    ErrorWords.NOT_ON_THIS_SERVER,
                )
        when (val sent = withContext(Dispatchers.IO) { desk.send(userId, by.user.userId) }) {
            ResetSend.NotFound -> {
                call.respondError(HttpStatusCode.NotFound, NOT_FOUND)
            }

            is ResetSend.Refused -> {
                call.respondError(HttpStatusCode.UnprocessableEntity, sent.code, sent.detail)
            }

            is ResetSend.Sent -> {
                val user = desk.addresses.user(userId)
                // Who and to which account; never the link (§7.67, spec 0026).
                admin.records.actions.record(
                    by.user.userId,
                    by.user.label,
                    AdminAction.PASSWORD_RESET_SENT,
                    user?.label.orEmpty(),
                    "to=${sent.to}",
                )
                call.respond(DoneResponse(user?.displayName.orEmpty(), "Reset email sent to ${sent.to}."))
            }
        }
    }

    put("/accounts/{userId}/email") {
        val by = call.asAdmin(admin) ?: return@put
        val userId = call.userIdParam() ?: return@put
        val desk =
            admin.resetDesk
                ?: return@put call.respondError(
                    HttpStatusCode.ServiceUnavailable,
                    "NO_DATABASE",
                    ErrorWords.NOT_ON_THIS_SERVER,
                )
        val addresses = desk.addresses
        val user = addresses.user(userId) ?: return@put call.respondError(HttpStatusCode.NotFound, NOT_FOUND)
        val email =
            runCatching { call.receive<AccountEmailRequest>() }
                .getOrNull()
                ?.email
                ?.let(Emails::normalize)
                ?: return@put call.respondError(
                    HttpStatusCode.UnprocessableEntity,
                    "INVALID_EMAIL",
                    ErrorWords.NOT_AN_EMAIL,
                )
        val old = addresses.of(userId)
        // Spec 0154 decision 3 — an administrator's change takes effect at
        // once; an address another account uses is refused.
        if (!addresses.set(userId, email)) {
            return@put call.respondError(HttpStatusCode.Conflict, "EMAIL_TAKEN", EmailAddresses.TAKEN)
        }
        admin.records.actions.record(
            by.user.userId,
            by.user.label,
            AdminAction.EMAIL_CHANGED,
            email,
            "was=${old ?: "none"}",
        )
        call.application.log.authEvent(
            AuthEvent.EMAIL_CHANGED,
            AuthResult.SUCCESS,
            account = email,
            userId = userId,
            detail = "by=${by.user.label}",
        )
        // The old address is told, as when the player changes it.
        if (old != null && old != email) {
            call.application.launch(Dispatchers.IO) { desk.emailChanged(old, email) }
        }
        call.respond(DoneResponse(user.displayName, "Email address saved."))
        // Decision 2 — the fix may be the last one the switch was waiting for.
        admin.emailSwitch?.let { withContext(Dispatchers.IO) { it.afterFix() } }
    }
}
