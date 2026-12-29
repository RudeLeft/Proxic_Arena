package net.barnflix.proxic.auth.links

import io.ktor.http.HttpStatusCode
import io.ktor.server.application.ApplicationCall
import io.ktor.server.application.call
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.post
import io.ktor.server.routing.route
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
import net.barnflix.proxic.auth.signin.originAcceptable
import net.barnflix.proxic.auth.signin.view
import net.barnflix.proxic.start.ServerConfig
import net.barnflix.proxic.web.ErrorWords
import net.barnflix.proxic.web.Refusal
import net.barnflix.proxic.web.respondError

// The sign-up page's two questions.
//
// Two of the account routes a stranger can reach (SignedInGate's
// OPEN_POSTS): "is this link alive?" and "make my account". Both are
// throttled like sign-in, and every dead or wrong link gets the same
// answer, so a guesser learns nothing.

@Serializable
data class JoinPeekRequest(
    val token: String = "",
)

@Serializable
data class JoinPeekResponse(
    val email: String,
    val invitedBy: String,
)

@Serializable
data class JoinRequest(
    val token: String = "",
    val displayName: String = "",
    val password: String = "",
)

private val INVALID = Refusal("INVITE_INVALID", "This invitation is no longer valid.")

/** The throttle's key for the sign-up page: one per client, whatever the link. */
private const val JOIN_KEY = "<join>"

fun Route.joinRoutes(
    config: ServerConfig,
    invites: Invites,
    throttle: LoginThrottle,
    signIns: SignInLog? = null,
) {
    route("/auth/join") {
        post("/peek") {
            if (!call.joinAllowed(config, throttle)) return@post
            val token = runCatching { call.receive<JoinPeekRequest>() }.getOrNull()?.token.orEmpty()
            val peek = invites.peek(token)
            if (peek == null) {
                throttle.recordFailure(call.clientSource(), JOIN_KEY)
                return@post call.respondError(HttpStatusCode.Gone, INVALID)
            }
            call.respond(JoinPeekResponse(peek.email, peek.invitedBy))
        }

        post {
            if (!call.joinAllowed(config, throttle)) return@post
            val body =
                runCatching { call.receive<JoinRequest>() }.getOrNull()
                    ?: return@post call.respondError(
                        HttpStatusCode.BadRequest,
                        "INVALID_REQUEST",
                        "Enter a display name and a password.",
                    )
            val from = call.device()
            val result =
                PasswordHasher.inTurn { invites.join(body.token, body.displayName, body.password, from) }
            when (result) {
                JoinResult.Invalid -> {
                    throttle.recordFailure(call.clientSource(), JOIN_KEY)
                    call.respondError(HttpStatusCode.Gone, INVALID)
                }

                is JoinResult.Refused -> {
                    val taken = result.code == "DISPLAY_NAME_TAKEN" || result.code == "EMAIL_TAKEN"
                    call.respondError(
                        if (taken) HttpStatusCode.Conflict else HttpStatusCode.UnprocessableEntity,
                        result.code,
                        result.detail,
                    )
                }

                is JoinResult.Joined -> {
                    signIns?.record(
                        SignInKind.SIGNED_IN,
                        result.user.email,
                        call.clientSource(),
                        result.user.userId,
                    )
                    call.issueSession(
                        config,
                        LoginResult.Success(Principal(result.user, result.sessionId), result.token),
                    )
                    call.respond(HttpStatusCode.Created, MeResponse(true, result.user.view()))
                }
            }
        }
    }
}

/**
 * The same origin check and throttle as signing in; answers for itself
 * when it refuses. [key] keeps the join page's and the reset page's
 * failures apart.
 */
internal suspend fun ApplicationCall.joinAllowed(
    config: ServerConfig,
    throttle: LoginThrottle,
    key: String = JOIN_KEY,
): Boolean {
    if (!originAcceptable(config)) {
        respondError(HttpStatusCode.Forbidden, "BAD_ORIGIN", ErrorWords.NOT_VERIFIED)
        return false
    }
    val wait = throttle.retryAfter(clientSource(), key) ?: return true
    response.headers.append("Retry-After", wait.toString())
    respondError(HttpStatusCode.TooManyRequests, "TOO_MANY_ATTEMPTS", ErrorWords.tooManyTries(wait))
    return false
}
