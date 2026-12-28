package net.barnflix.proxic.admin

import io.ktor.http.HttpStatusCode
import io.ktor.server.application.call
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.put
import io.ktor.server.routing.route
import kotlinx.serialization.Serializable
import net.barnflix.proxic.admin.update.adminUpdateRoutes
import net.barnflix.proxic.auth.signin.SignInView
import net.barnflix.proxic.report.adminReportRoutes
import net.barnflix.proxic.web.ErrorWords
import net.barnflix.proxic.web.respondError
import java.util.UUID

// The Admin page's API.
//
// AMENDS PHASE 3, which kept account administration on the host only
// (`arena-admin`, which stays). Every route here asks the SESSION
// whether the caller is an administrator, every time: the
// page hiding its link from players is the courtesy, this is the
// protection. A player gets 403 from every one of them.
//
// Accepted trade-off, owner decision 15, recorded so it is a decision
// and not a discovery: no password re-entry and no home-network
// restriction, so a browser left signed in as an administrator can
// change accounts.

/** An account's email address, from the Admin page. */
@Serializable
data class AccountEmailRequest(
    val email: String = "",
)

@Serializable
data class AccountsResponse(
    val accounts: List<AdminAccountView>,
)

@Serializable
data class SignInsResponse(
    val events: List<SignInView>,
)

@Serializable
data class DoneResponse(
    /** The account's display name (or the room's name): who or what it was done to. */
    val name: String,
    val detail: String,
)

fun Route.adminRoutes(admin: AdminServices) {
    route("/admin") {
        get("/accounts") {
            call.asAdmin(admin) ?: return@get
            call.respond(AccountsResponse(admin.adminAccounts.list()))
        }
        post("/accounts") { createAccount(admin) }
        put("/accounts/{userId}/status") { changeStatus(admin) }
        put("/accounts/{userId}/role") { changeRole(admin) }
        // The display name.
        adminRenameRoutes(admin)
        // A reset link by email; there is no route that sets a password.
        adminResetRoutes(admin)
        post("/accounts/{userId}/sign-out") { signOut(admin) }

        get("/rooms") {
            call.asAdmin(admin) ?: return@get
            call.respond(AdminRoomsResponse(admin.rooms.list()))
        }
        post("/rooms/{roomId}/close") { forceClose(admin) }

        adminInviteRoutes(admin)
        adminEmailRoutes(admin)
        // The Discord box.
        adminDiscordRoutes(admin)
        // The Reports tab.
        adminReportRoutes(admin)
        // The Belt and records tab.
        adminPurgeRoutes(admin)

        // An update waits for games to finish.
        adminUpdateRoutes(admin)

        // The card list's state.
        adminCardListRoutes(admin)
        adminPictureRoutes(admin)

        // The tiles' and tabs' numbers in one small answer.
        adminOverviewRoute(admin)

        get("/server") {
            call.asAdmin(admin) ?: return@get
            call.respond(admin.serverState())
        }
        get("/sign-ins") {
            call.asAdmin(admin) ?: return@get
            call.respond(SignInsResponse(admin.records.signIns.recent()))
        }

        get("/matches") {
            call.asAdmin(admin) ?: return@get
            call.respond(AdminMatchesResponse(admin.records.matches.list(), admin.records.matches.keepDays))
        }
        get("/matches/{matchId}/record") {
            call.asAdmin(admin) ?: return@get
            val matchId =
                call.parameters["matchId"]?.let { runCatching { UUID.fromString(it) }.getOrNull() }
                    ?: return@get call.respondError(HttpStatusCode.BadRequest, "INVALID_MATCH_ID", ErrorWords.NO_GAME)
            admin.records.matches.download(call, matchId)
        }
    }
}

private suspend fun io.ktor.server.routing.RoutingContext.forceClose(admin: AdminServices) {
    val by = call.asAdmin(admin) ?: return
    val roomId =
        call.parameters["roomId"]?.let { runCatching { UUID.fromString(it) }.getOrNull() }
            ?: return call.respondError(HttpStatusCode.NotFound, "ROOM_NOT_FOUND", ErrorWords.NO_ROOM)
    val closed =
        admin.rooms.forceClose(roomId)
            ?: return call.respondError(HttpStatusCode.NotFound, "ROOM_NOT_FOUND", ErrorWords.NO_ROOM)
    admin.records.actions.record(
        by.user.userId,
        by.user.email,
        AdminAction.FORCE_CLOSE_ROOM,
        roomId.toString(),
        "name=${closed.name}; matchEnded=${closed.matchEnded}",
    )
    val detail = if (closed.matchEnded) "Closed. The game in it ended with no winner." else "Closed."
    call.respond(DoneResponse(closed.name, detail))
}
