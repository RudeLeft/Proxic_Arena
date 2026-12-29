package net.barnflix.proxic.auth.links

import io.ktor.http.HttpStatusCode
import io.ktor.server.application.call
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.post
import io.ktor.server.routing.route
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.serialization.Serializable
import net.barnflix.proxic.auth.accounts.LoginResult
import net.barnflix.proxic.auth.accounts.Principal
import net.barnflix.proxic.auth.signin.LoginThrottle
import net.barnflix.proxic.auth.signin.MeResponse
import net.barnflix.proxic.auth.signin.PasswordHasher
import net.barnflix.proxic.auth.signin.SignInKind
import net.barnflix.proxic.auth.signin.SignInLog
import net.barnflix.proxic.auth.signin.clientSource
import net.barnflix.proxic.auth.signin.device
import net.barnflix.proxic.auth.signin.issueSession
import net.barnflix.proxic.auth.signin.view
import net.barnflix.proxic.start.ServerConfig
import net.barnflix.proxic.web.Refusal
import net.barnflix.proxic.web.respondError

// The page behind a password reset link. Mounted under
// /api/auth beside the join page's routes, and guarded the same way: a
// stranger reaches it (the gate lets it through), so it gets the sign-in
// route's origin check and throttle, and every bad link the same answer.
//
//   POST /api/auth/reset/peek   whether the link still works, and the
//                               account's email, which the page shows above
//                               the boxes (until then it said
//                               nothing of whose it was)
//   POST /api/auth/reset        the new password; signs the player in

@Serializable
data class ResetPeekRequest(
    val token: String = "",
)

/** Whose password the link sets: the account's email. */
@Serializable
data class ResetPeekResponse(
    val email: String,
)

@Serializable
data class ResetRequest(
    val token: String = "",
    val password: String = "",
)

private val RESET_INVALID =
    Refusal(
        "RESET_INVALID",
        "This reset link no longer works. Ask the person who runs your Proxic Arena for a new one.",
    )

/** The throttle's key for the reset page: one per client, whatever the link. */
private const val RESET_KEY = "<reset>"

fun Route.resetRoutes(
    config: ServerConfig,
    desk: ResetDesk,
    throttle: LoginThrottle,
    signIns: SignInLog? = null,
) {
    route("/auth/reset") {
        post("/peek") {
            if (!call.joinAllowed(config, throttle, RESET_KEY)) return@post
            val token = runCatching { call.receive<ResetPeekRequest>() }.getOrNull()?.token.orEmpty()
            val email = desk.resets.peek(token)
            if (email == null) {
                throttle.recordFailure(call.clientSource(), RESET_KEY)
                return@post call.respondError(HttpStatusCode.Gone, RESET_INVALID)
            }
            call.respond(ResetPeekResponse(email))
        }

        post {
            if (!call.joinAllowed(config, throttle, RESET_KEY)) return@post
            val body =
                runCatching { call.receive<ResetRequest>() }.getOrNull()
                    ?: return@post call.respondError(
                        HttpStatusCode.BadRequest,
                        "INVALID_REQUEST",
                        "Enter a new password.",
                    )
            val from = call.device()
            when (val result = PasswordHasher.inTurn { desk.resets.redeem(body.token, body.password, from) }) {
                ResetResult.Invalid -> {
                    throttle.recordFailure(call.clientSource(), RESET_KEY)
                    call.respondError(HttpStatusCode.Gone, RESET_INVALID)
                }

                is ResetResult.Refused -> {
                    call.respondError(HttpStatusCode.UnprocessableEntity, result.code, result.detail)
                }

                is ResetResult.Done -> {
                    signIns?.record(SignInKind.SIGNED_IN, result.user.email, call.clientSource(), result.user.userId)
                    call.application.launch(Dispatchers.IO) { desk.passwordChanged(result.user) }
                    call.issueSession(
                        config,
                        LoginResult.Success(Principal(result.user, result.sessionId), result.token),
                    )
                    call.respond(MeResponse(true, result.user.view()))
                }
            }
        }
    }
}
