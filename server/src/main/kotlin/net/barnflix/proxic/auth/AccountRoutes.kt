package net.barnflix.proxic.auth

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
import net.barnflix.proxic.ErrorWords
import net.barnflix.proxic.Refusal
import net.barnflix.proxic.ServerConfig
import net.barnflix.proxic.respondError

// The routes that change an account — PHASE_03 §3.35–§3.38.
//
// Split from AuthRoutes.kt when detekt found `authRoutes` past its
// complexity threshold. The answer to a route table that has outgrown
// one function is a second function, not a higher threshold.

/** The owner's set: avatar-01 .. avatar-132 (as the database's CHECK, V028; owner 2026-10-28). */
private val AVATAR = Regex("^avatar-(0[1-9]|[1-9][0-9]|1[0-2][0-9]|13[0-2])$")

fun Route.accountRoutes(
    config: ServerConfig,
    accounts: Accounts,
    sessions: Sessions,
    // §3.45 — the current password is a password guess, counted with sign-in's.
    throttle: LoginThrottle,
    changes: AccountChanges,
    // Spec 0026 — the "password was changed" and "email was changed" notices.
    resets: ResetDesk? = null,
) {
    resets?.let { accountEmailRoutes(config, sessions, it, throttle) }

    post("/password") {
        // §3.35, §3.36.
        if (!call.csrfOk(config)) return@post
        val principal = call.requireAuth(sessions) ?: return@post
        val body =
            runCatching { call.receive<PasswordChangeRequest>() }.getOrNull()
                ?: return@post call.respondError(
                    HttpStatusCode.BadRequest,
                    "INVALID_REQUEST",
                    "Enter your current password and a new one.",
                )

        // The current password is re-verified even though the caller
        // is authenticated: a borrowed session must not be enough to
        // take the account. It is checked without opening a session,
        // and every wrong guess counts against the same (address,
        // email) limit as signing in (2026-11-18: through login()
        // it was neither, so a session could guess without limit).
        val source = call.clientSource()
        val key = principal.user.email
        throttle.retryAfter(source, key)?.let { seconds ->
            call.application.log.authEvent(
                AuthEvent.LOGIN_THROTTLED,
                AuthResult.REFUSED,
                account = principal.user.email,
                userId = principal.user.userId,
                sessionId = principal.sessionId,
                detail = "route=password",
            )
            return@post call.respondThrottled(seconds)
        }
        if (!accounts.passwordMatches(principal.user.userId, body.currentPassword)) {
            throttle.recordFailure(source, key)
            return@post call.respondError(
                HttpStatusCode.Unauthorized,
                "INVALID_CREDENTIALS",
                "That password is not correct.",
            )
        }
        throttle.recordSuccess(source, key)
        PasswordHasher.rejectionReason(body.newPassword)?.let { reason ->
            return@post call.respondError(HttpStatusCode.UnprocessableEntity, "WEAK_PASSWORD", reason)
        }

        // §3.94 — Accounts records the event (never the password), and
        // that every session died with it (§3.36).
        accounts.changePassword(principal.user.userId, body.newPassword, principal.user.email)
        resets?.let { desk -> call.application.launch(Dispatchers.IO) { desk.passwordChanged(principal.user) } }
        // Every session died, including this one (§3.36), so the
        // cookie is cleared rather than left pointing at a revoked
        // session.
        call.clearSession(config)
        call.respond(HttpStatusCode.NoContent)
    }

    post("/display-name") {
        if (!call.csrfOk(config)) return@post
        val principal = call.requireAuth(sessions) ?: return@post
        val body =
            runCatching { call.receive<DisplayNameRequest>() }.getOrNull()
                ?: return@post call.respondError(HttpStatusCode.BadRequest, "INVALID_REQUEST", "Enter a display name.")
        val name = body.displayName.trim()
        val refused = DisplayNames.rejectionReason(name)
        if (refused != null) {
            return@post call.respondError(HttpStatusCode.UnprocessableEntity, "INVALID_DISPLAY_NAME", refused)
        }
        // Spec 0154 decision 1 — no two accounts share a name.
        if (!accounts.updateDisplayName(principal.user.userId, name)) {
            return@post call.respondError(HttpStatusCode.Conflict, "DISPLAY_NAME_TAKEN", DisplayNames.TAKEN)
        }
        call.application.log.authEvent(
            AuthEvent.DISPLAY_NAME_CHANGED,
            AuthResult.SUCCESS,
            account = principal.user.email,
            userId = principal.user.userId,
            // Spec 0041 Amendment 3: an administrator's rename says `by=<admin>`.
            detail = "by=self",
        )
        changes.changed()
        call.respond(MeResponse(true, principal.user.copy(displayName = name).view()))
    }

    // Spec 0006 — your avatar, from the owner's set; everybody's Players
    // list is told, so it shows at once.
    post("/avatar") {
        if (!call.csrfOk(config)) return@post
        val principal = call.requireAuth(sessions) ?: return@post
        val avatar =
            runCatching { call.receive<AvatarRequest>() }
                .getOrNull()
                ?.avatar
                ?.takeIf { it.matches(AVATAR) }
                ?: return@post call.respondError(
                    HttpStatusCode.UnprocessableEntity,
                    "INVALID_AVATAR",
                    "Choose one of the pictures.",
                )
        accounts.updateAvatar(principal.user.userId, avatar)
        changes.changed()
        call.respond(HttpStatusCode.NoContent)
    }
}

@Serializable
data class EmailView(
    val email: String?,
    /**
     * Spec 0154 decision 3 — the address a confirmation link was just sent
     * to; the email itself has not changed (null when nothing was sent).
     */
    val sentTo: String? = null,
    /** Spec 0244 (Decision 107 S5) -- the change still waiting for its link, for this account's own page only. */
    val waiting: EmailWaiting? = null,
)

@Serializable
data class EmailChangeRequest(
    val email: String = "",
)

@Serializable
data class EmailConfirmRequest(
    val token: String = "",
)

/**
 * Spec 0026 — your email address. Spec 0154 decision 3: it is what you
 * sign in with, so changing it sends a link to the new address and nothing
 * changes until that is clicked (one use, one hour); the old address is
 * told when it does. An address another account uses is refused.
 */
private fun Route.accountEmailRoutes(
    config: ServerConfig,
    sessions: Sessions,
    resets: ResetDesk,
    throttle: LoginThrottle,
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
        when (val sent = withContext(Dispatchers.IO) { resets.requestEmailChange(principal.user, email) }) {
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
        if (!call.joinAllowed(config, throttle, CONFIRM_KEY)) return@post
        val token = runCatching { call.receive<EmailConfirmRequest>() }.getOrNull()?.token.orEmpty()
        when (val result = resets.changes.confirm(token)) {
            EmailConfirm.Invalid -> {
                throttle.recordFailure(call.clientSource(), CONFIRM_KEY)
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
