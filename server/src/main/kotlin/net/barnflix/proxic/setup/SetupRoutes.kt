package net.barnflix.proxic.setup

import io.ktor.http.HttpHeaders
import io.ktor.http.HttpMethod
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.Application
import io.ktor.server.application.ApplicationCall
import io.ktor.server.application.ApplicationCallPipeline
import io.ktor.server.application.call
import io.ktor.server.request.header
import io.ktor.server.request.httpMethod
import io.ktor.server.request.path
import io.ktor.server.request.receive
import io.ktor.server.request.receiveText
import io.ktor.server.response.respond
import io.ktor.server.response.respondRedirect
import io.ktor.server.response.respondText
import io.ktor.server.routing.Route
import io.ktor.server.routing.post
import io.ktor.server.routing.route
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import net.barnflix.proxic.auth.accounts.LoginResult
import net.barnflix.proxic.auth.accounts.Principal
import net.barnflix.proxic.auth.links.JoinResult
import net.barnflix.proxic.auth.links.joinAllowed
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
import net.barnflix.proxic.web.routedPath

// The setup page's one question, the address check's, and where a visitor
// to a new install is sent. Mounted only on a server started by one of the
// files in install/; anywhere else these addresses don't exist.

/** The POSTs a stranger may make on such a server, beside the sign-in gate's own. */
internal val SETUP_POSTS = setOf("/api/setup", AddressCheck.ADDRESS_CHECK_PATH)

private val WRONG_CODE =
    Refusal("WRONG_SETUP_CODE", "That setup code isn't right. It is in the log of the setup container.")
private val ALREADY_SET_UP = Refusal("ALREADY_SET_UP", "This Arena is already set up. Sign in instead.")

/** The throttle's key for the setup page: one per client. */
private const val SETUP_KEY = "<setup>"

internal fun Route.setupRoutes(
    config: ServerConfig,
    first: FirstAccount,
    throttle: LoginThrottle,
    signIns: SignInLog,
) {
    route("/setup") {
        post {
            if (!call.originAcceptable(config)) {
                return@post call.respondError(HttpStatusCode.Forbidden, "BAD_ORIGIN", ErrorWords.NOT_VERIFIED)
            }
            val body = runCatching { call.receive<SetupRequest>() }.getOrNull() ?: SetupRequest()
            if (!first.open()) return@post call.respondError(HttpStatusCode.Gone, ALREADY_SET_UP)
            // Only a wrong code is slowed, so nobody's guesses keep the right one out.
            if (!first.isCode(body.code)) {
                if (!call.joinAllowed(config, throttle, SETUP_KEY)) return@post
                throttle.recordFailure(call.clientSource(), SETUP_KEY)
                return@post call.respondError(HttpStatusCode.UnprocessableEntity, WRONG_CODE)
            }
            val from = call.device()
            when (
                val made =
                    PasswordHasher.inTurn { first.make(body.email, body.displayName, body.password, from) }
            ) {
                JoinResult.Invalid -> {
                    call.respondError(HttpStatusCode.Gone, ALREADY_SET_UP)
                }

                is JoinResult.Refused -> {
                    call.respondError(HttpStatusCode.UnprocessableEntity, made.code, made.detail)
                }

                is JoinResult.Joined -> {
                    config.address.usedAt(call)
                    signIns.record(SignInKind.SIGNED_IN, made.user.email, call.clientSource(), made.user.userId)
                    call.issueSession(config, LoginResult.Success(Principal(made.user, made.sessionId), made.token))
                    call.respond(HttpStatusCode.Created, MeResponse(true, made.user.view()))
                }
            }
        }

        post("/address-check") {
            val question = call.receiveText()
            if (question.length > AddressCheck.MOST) {
                return@post call.respondError(HttpStatusCode.BadRequest, "INVALID_REQUEST", "Too long.")
            }
            // With the name it came by: a tunnel that sends another one would send every page in circles.
            call.respondText(config.address.check.answer(question, call.request.header(HttpHeaders.Host).orEmpty()))
        }
    }
}

/**
 * Where a page's address leads: to the setup page while there is no account,
 * never to it after; and to the saved https address once there is one, since
 * nobody can sign in anywhere else.
 */
internal fun Application.installSetupSignposts(
    address: WebAddress,
    first: FirstAccount,
) = intercept(ApplicationCallPipeline.Plugins) {
    val path = call.routedPath() ?: return@intercept
    if (!call.asksForPage(path)) return@intercept
    val saved = address.saved
    val setup = path == "/setup"
    val to =
        when {
            saved != null && "https://${call.request.header(HttpHeaders.Host)}" != saved -> saved + call.request.path()
            setup != withContext(Dispatchers.IO) { first.open() } -> if (setup) "/" else "/setup"
            else -> return@intercept
        }
    call.respondRedirect(to)
    finish()
}

/** One of the app's own addresses: not the API, a socket or a built file. */
private fun ApplicationCall.asksForPage(path: String): Boolean =
    request.httpMethod == HttpMethod.Get &&
        listOf("/api", "/ws", "/assets/").none(path::startsWith) &&
        '.' !in path.substringAfterLast('/')
