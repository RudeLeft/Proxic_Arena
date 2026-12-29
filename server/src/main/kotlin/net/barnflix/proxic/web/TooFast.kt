package net.barnflix.proxic.web

import io.ktor.http.HttpStatusCode
import io.ktor.server.application.ApplicationCall
import net.barnflix.proxic.base.PlayerLimit
import java.util.UUID

/** Whether [player] may do this now; when not, they have been told to wait. */
suspend fun ApplicationCall.notTooFast(
    limit: PlayerLimit,
    player: UUID,
): Boolean {
    if (limit.allow(player)) return true
    respondError(HttpStatusCode.TooManyRequests, "TOO_FAST", "That was a lot at once. Wait a moment and try again.")
    return false
}
