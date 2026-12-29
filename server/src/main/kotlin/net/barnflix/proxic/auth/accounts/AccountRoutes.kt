package net.barnflix.proxic.auth.accounts

import io.ktor.http.HttpStatusCode
import io.ktor.server.application.ApplicationCall
import io.ktor.server.application.application
import io.ktor.server.application.call
import io.ktor.server.application.log
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.post
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import net.barnflix.proxic.auth.links.ResetDesk
import net.barnflix.proxic.auth.signin.AuthEvent
import net.barnflix.proxic.auth.signin.AuthResult
import net.barnflix.proxic.auth.signin.AvatarRequest
import net.barnflix.proxic.auth.signin.DisplayNameRequest
import net.barnflix.proxic.auth.signin.LoginThrottle
import net.barnflix.proxic.auth.signin.MeResponse
import net.barnflix.proxic.auth.signin.PasswordChangeRequest
import net.barnflix.proxic.auth.signin.PasswordHasher
import net.barnflix.proxic.auth.signin.Sessions
import net.barnflix.proxic.auth.signin.authEvent
import net.barnflix.proxic.auth.signin.clearSession
import net.barnflix.proxic.auth.signin.clientSource
import net.barnflix.proxic.auth.signin.csrfOk
import net.barnflix.proxic.auth.signin.guess
import net.barnflix.proxic.auth.signin.requireAuth
import net.barnflix.proxic.auth.signin.respondThrottled
import net.barnflix.proxic.auth.signin.view
import net.barnflix.proxic.base.PlayerLimit
import net.barnflix.proxic.start.ServerConfig
import net.barnflix.proxic.web.ErrorWords
import net.barnflix.proxic.web.notTooFast
import net.barnflix.proxic.web.respondError
import java.time.Duration

// The routes that change an account.
//
// Split from AuthRoutes.kt when detekt found `authRoutes` past its
// complexity threshold. The answer to a route table that has outgrown
// one function is a second function, not a higher threshold.

/** The owner's set: avatar-01 .. avatar-132 (as the database's CHECK, V028). */
private val AVATAR = Regex("^avatar-(0[1-9]|[1-9][0-9]|1[0-2][0-9]|13[0-2])$")

fun Route.accountRoutes(
    config: ServerConfig,
    accounts: Accounts,
    sessions: Sessions,
    // The current password is a password guess, counted with sign-in's.
    password: PasswordCheck,
    changes: AccountChanges,
    // The "password was changed" and "email was changed" notices.
    resets: ResetDesk? = null,
) {
    resets?.let { accountEmailRoutes(config, sessions, it, password) }

    post("/password") {
        // The CSRF token first, then who is asking: a forged request is refused before anything is read.
        if (!call.csrfOk(config)) return@post
        val principal = call.requireAuth(sessions) ?: return@post
        val body =
            runCatching { call.receive<PasswordChangeRequest>() }.getOrNull()
                ?: return@post call.respondError(
                    HttpStatusCode.BadRequest,
                    "INVALID_REQUEST",
                    "Enter your current password and a new one.",
                )

        // The new one first: a refusal of it costs no slow check of the current one.
        val me = principal.user
        PasswordHasher.rejectionReason(body.newPassword, me.displayName, me.email)?.let { reason ->
            return@post call.respondError(HttpStatusCode.UnprocessableEntity, "WEAK_PASSWORD", reason)
        }
        if (!password.proves(call, principal, body.currentPassword, "password")) return@post

        // Accounts records the event (never the password), and
        // that every session died with it.
        val changed =
            PasswordHasher.inTurn {
                accounts.changePassword(me.userId, body.newPassword, me.email, principal.sessionId)
            }
        if (!changed) {
            return@post call.respondError(HttpStatusCode.Unauthorized, "UNAUTHENTICATED", ErrorWords.SIGN_IN)
        }
        resets?.let { desk -> call.application.launch(Dispatchers.IO) { desk.passwordChanged(principal.user) } }
        // Every session died, including this one, so the
        // cookie is cleared rather than left pointing at a revoked
        // session.
        call.clearSession(config)
        call.respond(HttpStatusCode.NoContent)
    }

    profileRoutes(config, accounts, sessions, changes)
}

/** Your name and your picture: everybody's Players list is told of each change. */
private fun Route.profileRoutes(
    config: ServerConfig,
    accounts: Accounts,
    sessions: Sessions,
    changes: AccountChanges,
) {
    val changed = PlayerLimit(burst = 20, refillEvery = Duration.ofSeconds(3))
    post("/display-name") {
        if (!call.csrfOk(config)) return@post
        call.requireAuth(sessions) ?: return@post
        val body =
            runCatching { call.receive<DisplayNameRequest>() }.getOrNull()
                ?: return@post call.respondError(HttpStatusCode.BadRequest, "INVALID_REQUEST", "Enter a display name.")
        // Asked again: the session may have ended while that was being sent.
        val principal = call.requireAuth(sessions) ?: return@post
        if (!call.notTooFast(changed, principal.user.userId)) return@post
        val name = body.displayName.trim()
        val refused = DisplayNames.rejectionReason(name)
        if (refused != null) {
            return@post call.respondError(HttpStatusCode.UnprocessableEntity, "INVALID_DISPLAY_NAME", refused)
        }
        // The owner's choice: no two accounts share a name.
        if (!accounts.updateDisplayName(principal.user.userId, name)) {
            return@post call.respondError(HttpStatusCode.Conflict, "DISPLAY_NAME_TAKEN", DisplayNames.TAKEN)
        }
        call.application.log.authEvent(
            AuthEvent.DISPLAY_NAME_CHANGED,
            AuthResult.SUCCESS,
            account = principal.user.email,
            userId = principal.user.userId,
            // An administrator's rename says `by=<admin>`.
            detail = "by=self",
        )
        changes.changed()
        call.respond(MeResponse(true, principal.user.copy(displayName = name).view()))
    }

    // Your avatar, from the owner's set; everybody's Players
    // list is told, so it shows at once.
    post("/avatar") {
        if (!call.csrfOk(config)) return@post
        call.requireAuth(sessions) ?: return@post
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
        // Asked again: the session may have ended while that was being sent.
        val principal = call.requireAuth(sessions) ?: return@post
        if (!call.notTooFast(changed, principal.user.userId)) return@post
        accounts.updateAvatar(principal.user.userId, avatar)
        changes.changed()
        call.respond(HttpStatusCode.NoContent)
    }
}
