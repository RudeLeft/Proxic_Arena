package net.barnflix.proxic.auth.accounts

import io.ktor.http.HttpStatusCode
import io.ktor.server.application.call
import io.ktor.server.application.log
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import net.barnflix.proxic.auth.links.EmailChangeSend
import net.barnflix.proxic.auth.links.EmailConfirm
import net.barnflix.proxic.auth.links.EmailWaiting
import net.barnflix.proxic.auth.links.Emails
import net.barnflix.proxic.auth.links.ResetDesk
import net.barnflix.proxic.auth.links.joinAllowed
import net.barnflix.proxic.auth.signin.AuthEvent
import net.barnflix.proxic.auth.signin.AuthResult
import net.barnflix.proxic.auth.signin.LoginThrottle
import net.barnflix.proxic.auth.signin.Sessions
import net.barnflix.proxic.auth.signin.authEvent
import net.barnflix.proxic.auth.signin.clientSource
import net.barnflix.proxic.auth.signin.csrfOk
import net.barnflix.proxic.auth.signin.requireAuth
import net.barnflix.proxic.start.ServerConfig
import net.barnflix.proxic.web.ErrorWords
import net.barnflix.proxic.web.Refusal
import net.barnflix.proxic.web.respondError

// The routes that change an account's email address.

@Serializable
data class EmailView(
    val email: String?,
    /**
     * The owner's choice: the address a confirmation link was just sent
     * to; the email itself has not changed (null when nothing was sent).
     */
    val sentTo: String? = null,
    /** The owner's choice: the change still waiting for its link, for this account's own page only. */
    val waiting: EmailWaiting? = null,
)

@Serializable
data class EmailChangeRequest(
    val email: String = "",
    val currentPassword: String = "",
)

@Serializable
data class EmailConfirmRequest(
    val token: String = "",
)

/**
 * Your email address. The owner's choice: it is what you
 * sign in with, so changing it sends a link to the new address and nothing
 * changes until that is clicked (one use, one hour); the old address is
 * told when it does. An address another account uses is refused.
 */
internal fun Route.accountEmailRoutes(
    config: ServerConfig,
    sessions: Sessions,
    resets: ResetDesk,
    password: PasswordCheck,
) {
    val addresses = resets.addresses
    get("/email") {
        val principal = call.requireAuth(sessions) ?: return@get
        val userId = principal.user.userId
        call.respond(EmailView(addresses.of(userId), waiting = resets.changes.waiting(userId)))
    }

    post("/email") {
        if (!call.csrfOk(config)) return@post
        val principal = call.requireAuth(sessions) ?: return@post
        val body =
            runCatching { call.receive<EmailChangeRequest>() }.getOrNull()
                ?: return@post call.respondError(
                    HttpStatusCode.BadRequest,
                    "INVALID_REQUEST",
                    "Enter an email address.",
                )
        val email =
            Emails.normalize(body.email)
                ?: return@post call.respondError(
                    HttpStatusCode.UnprocessableEntity,
                    "INVALID_EMAIL",
                    ErrorWords.NOT_AN_EMAIL,
                )
        val old = addresses.of(principal.user.userId)
        if (old == email) return@post call.respond(EmailView(old))
        // The current password too (the owner's choice), before anything is told or sent.
        if (!password.proves(call, principal, body.currentPassword, "email")) return@post
        val asked =
            withContext(Dispatchers.IO) { resets.requestEmailChange(principal.user, email, principal.sessionId) }
        when (val sent = asked) {
            is EmailChangeSend.Sent -> {
                call.respond(HttpStatusCode.Accepted, EmailView(old, sentTo = sent.to))
            }

            is EmailChangeSend.Refused -> {
                call.respondError(
                    if (sent.code ==
                        "EMAIL_TAKEN"
                    ) {
                        HttpStatusCode.Conflict
                    } else {
                        HttpStatusCode.UnprocessableEntity
                    },
                    sent.code,
                    sent.detail,
                )
            }
        }
    }

    // The link in "Confirm your new email". Open to a stranger (the gate's
    // OPEN_POSTS): the code is what proves the address is theirs, and the
    // mail may be read on a device that is not signed in. Origin-checked and
    // throttled as the join and reset pages are, every dead link the same.
    post("/email/confirm") {
        if (!call.joinAllowed(config, password.throttle, CONFIRM_KEY)) return@post
        val token = runCatching { call.receive<EmailConfirmRequest>() }.getOrNull()?.token.orEmpty()
        when (val result = resets.changes.confirm(token)) {
            EmailConfirm.Invalid -> {
                password.throttle.recordFailure(call.clientSource(), CONFIRM_KEY)
                call.respondError(HttpStatusCode.Gone, CONFIRM_INVALID)
            }

            is EmailConfirm.Refused -> {
                call.respondError(HttpStatusCode.Conflict, result.code, result.detail)
            }

            is EmailConfirm.Done -> {
                call.application.log.authEvent(
                    AuthEvent.EMAIL_CHANGED,
                    AuthResult.SUCCESS,
                    account = result.now,
                    userId = result.user.userId,
                    detail = "by=self",
                )
                result.old?.let { old ->
                    call.application.launch(Dispatchers.IO) { resets.emailChanged(old, result.now) }
                }
                call.respond(EmailView(result.now))
            }
        }
    }
}

private val CONFIRM_INVALID =
    Refusal(
        "CONFIRM_INVALID",
        "This link no longer works. Change your email again on the Account page to get a new one.",
    )

/** The throttle's key for confirmation links: one per client, whatever the link. */
private const val CONFIRM_KEY = "<confirm-email>"
