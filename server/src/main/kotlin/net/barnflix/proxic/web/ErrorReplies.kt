package net.barnflix.proxic.web

import io.ktor.http.HttpStatusCode
import io.ktor.server.application.ApplicationCall
import io.ktor.server.plugins.callid.callId
import io.ktor.server.response.respond
import net.barnflix.proxic.base.PlayerWords

/**
 * Spec 0229 (Phase 12 Decision 99) -- the one way the server says no.
 *
 * Every error reply goes through [respondError] (or, where the answer is
 * written by hand, [errorReply]): the code a page branches on, the words a
 * person reads, and the request id, every time. The shape is §1.44's
 * [ErrorResponse], unchanged; the request id was on 19 replies and is now on
 * all of them, so a player's "it said no" can be found in the log by that id.
 *
 * `ErrorRepliesTest` holds the line: no `ErrorResponse(` and no error status
 * answered outside this file, one sentence per code (bar [ErrorWords.MANY]),
 * and no "No such ..." or "Expected ..." sentence.
 */
fun ApplicationCall.errorReply(
    code: String,
    detail: String,
): ErrorResponse = ErrorResponse(errorCode = code, detail = detail, requestId = callId)

/** Answer [status] with [code] and [detail] (§1.44), carrying this call's request id. */
suspend fun ApplicationCall.respondError(
    status: HttpStatusCode,
    code: String,
    detail: String,
) = respond(status, errorReply(code, detail))

/** Answer [status] with a refusal kept as a value ([Refusal]). */
suspend fun ApplicationCall.respondError(
    status: HttpStatusCode,
    refusal: Refusal,
) = respondError(status, refusal.code, refusal.detail)

/**
 * A refusal kept for reuse (a route's "not found", say): the code and the
 * words only. The request id belongs to a call, so it is added when the
 * refusal is answered, never stored.
 */
data class Refusal(
    val code: String,
    val detail: String,
)

/**
 * The sentences more than one route says (spec 0229): one situation, one
 * sentence, in the player words of docs/architecture/PLAYER_WORDS.md.
 */
object ErrorWords {
    const val NO_PAGE = "That page doesn't exist."
    const val NO_DECK = "That deck doesn't exist."
    const val NO_ROOM = "That room doesn't exist."
    const val NO_GAME = "That game doesn't exist."
    const val NO_PLAYER = "That player doesn't exist."
    const val NO_ACCOUNT = "That account doesn't exist."
    const val NO_PICTURE = "That picture is no longer available."
    const val SIGN_IN = "Sign in to continue."
    const val NOT_VERIFIED = "That request could not be verified. Reload the page and try again."
    const val NOT_AN_EMAIL = "That is not an email address."
    const val DECK_OWNER_ONLY = "Only the deck's owner can do that."
    const val INVITATION_ENDED = "That invitation has already ended."
    const val NOT_ON_THIS_SERVER = "That isn't available on this server."
    const val ON_OR_OFF = "Choose on or off."
    const val TOO_MUCH = "That was too much to send at once."

    /**
     * §3.46's answer to too many password guesses: signing in and the Account page's password. The
     * owner's approved words (spec 0114, W2-114).
     */
    fun tooManySignIns(seconds: Long): String =
        "Too many sign-in attempts. Try again in ${PlayerWords.waitWords(seconds)}."

    /** Too many tries at an invitation (Join) or a linking code, as those pages said before spec 0229. */
    fun tooManyTries(seconds: Long): String = "Too many tries. Try again in ${PlayerWords.waitWords(seconds)}."

    /**
     * The codes whose words differ by design, and why. Every other code
     * says one sentence wherever it is answered (`ErrorRepliesTest`).
     */
    val MANY: Map<String, String> =
        mapOf(
            "INVALID_REQUEST" to "names what the request was missing",
            "NOT_FOUND" to "names the missing thing: a page, a picture, a file",
            "INVALID_CREDENTIALS" to "signing in names the email or password; the Account page, the current password",
            "WEAK_PASSWORD" to "the password rule's own reason",
            "INVALID_DISPLAY_NAME" to "the display-name rule's own reason",
            "GAME_RUNNING" to "names the game still being played",
            "REPORT_REFUSED" to "the report check's own reason",
            "EMAIL_FAILED" to "the mail server's reason, for the administrator",
            "TYPE_TO_CONFIRM" to "names the word to type (RESET, PURGE)",
            "EMAIL_NOT_SET_UP" to "the administrator is told where to set it up; a player, whom to ask",
            "TOO_SOON" to "an administrator's reset names the account; a player's email change does not",
            "TOO_MANY_ATTEMPTS" to
                "signing in and the Account password say sign-in attempts; Join, tries",
            "TOO_MANY" to "an administrator's reset names the account; a player's email change does not",
        )
}

/**
 * An error reply with more than §1.44's three fields (a deck import's
 * `problems`, a setup's `seats`): [body] is given this call's request id.
 */
suspend inline fun <reified T : Any> ApplicationCall.respondError(
    status: HttpStatusCode,
    body: (requestId: String?) -> T,
) = respond(status, body(callId))
