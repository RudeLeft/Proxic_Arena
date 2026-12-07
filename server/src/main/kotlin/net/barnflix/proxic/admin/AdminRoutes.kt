package net.barnflix.proxic.admin

import io.ktor.http.HttpStatusCode
import io.ktor.server.application.ApplicationCall
import io.ktor.server.application.call
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.put
import io.ktor.server.routing.route
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import net.barnflix.proxic.ErrorResponse
import net.barnflix.proxic.ServerConfig
import net.barnflix.proxic.auth.AccountRefused
import net.barnflix.proxic.auth.AccountStatus
import net.barnflix.proxic.auth.Principal
import net.barnflix.proxic.auth.Role
import net.barnflix.proxic.auth.Sessions
import net.barnflix.proxic.auth.SignInLog
import net.barnflix.proxic.auth.SignInView
import net.barnflix.proxic.auth.csrfOk
import net.barnflix.proxic.auth.label
import net.barnflix.proxic.auth.requireAdmin
import net.barnflix.proxic.auth.signedOutWords
import net.barnflix.proxic.report.adminReportRoutes
import java.util.UUID

// The Admin page's API — PHASE_07 §7.67, Amendment 9.
//
// AMENDS PHASE 3, which kept account administration on the host only
// (`arena-admin`, which stays). Every route here asks the SESSION
// whether the caller is an administrator, every time (§3.19): the
// page hiding its link from players is the courtesy, this is the
// protection. A player gets 403 from every one of them.
//
// Accepted trade-off, owner decision 15, recorded so it is a decision
// and not a discovery: no password re-entry and no home-network
// restriction, so a browser left signed in as an administrator can
// change accounts.

@Serializable
data class CreateAccountRequest(
    /** Spec 0154 — what the account will sign in with. */
    val email: String = "",
    val displayName: String = "",
    val password: String = "",
    val role: String = "PLAYER",
)

@Serializable
data class StatusRequest(
    val status: String = "",
)

@Serializable
data class RoleRequest(
    val role: String = "",
)

/** Spec 0026 — an account's email address, from the Admin page. */
@Serializable
data class AccountEmailRequest(
    val email: String = "",
)

@Serializable
data class AccountsResponse(
    val accounts: List<AdminAccountView>,
    /**
     * Spec 0154 decision 2 — the accounts to fix before everyone signs in
     * with their email; null once switched (and without a database). With
     * the accounts, so the page reads nothing more for it.
     */
    val beforeEmailSignIn: List<net.barnflix.proxic.auth.SwitchBlocker>? = null,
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

/** What is written down: admin actions, and the sign-in attempts the page reads. */
class AdminRecords(
    val actions: AdminActions,
    val signIns: SignInLog,
    /** PHASE_07 §7.56 — recent matches and their game records. */
    val matches: AdminMatches,
)

/** Everything an admin route needs, in one place, so the route table reads. */
class AdminServices(
    val config: ServerConfig,
    val sessions: Sessions,
    val adminAccounts: AdminAccounts,
    val rooms: AdminRooms,
    val records: AdminRecords,
    val serverState: () -> ServerStateView,
    /**
     * An account was created, disabled, enabled or renamed, or the Belt was
     * reset or records purged: the lobby's lists (Players, the Hall) change.
     */
    val accountsChanged: suspend () -> Unit = {},
    /** Spec 0014 — invitations; none without a database. */
    val inviteDesk: net.barnflix.proxic.auth.InviteDesk? = null,
    /** Spec 0014 amendment 1 — the Email tab's settings. */
    val mailSettings: net.barnflix.proxic.auth.MailSettings? = null,
    /** Spec 0026 — password resets by email; none without a database. */
    val resetDesk: net.barnflix.proxic.auth.ResetDesk? = null,
    /** Spec 0027 — every linked computer; none without a database. */
    val computers: AdminComputers? = null,
    /** Spec 0039 — players' reports of problems and ideas; none without a database. */
    val reports: net.barnflix.proxic.report.Reports? = null,
    /** Spec 0148 — Admin → Reports, "Email new reports"; none without a database. */
    val reportEmails: net.barnflix.proxic.report.ReportEmailSwitch? = null,
    /** Spec 0048 — the Belt and records tab; none without a database. */
    val recordsDesk: AdminRecordsDesk? = null,
    /** Spec 0041 Amendment 3 — renaming a player; none without a database. */
    val renames: net.barnflix.proxic.auth.Renames? = null,
    /** Spec 0041 Amendment 3 — a renamed player who is here is told at once. */
    val renamed: suspend (UUID) -> Unit = {},
    /**
     * Spec 0056, 0146 — "Update coming": the hold (in memory; off at every
     * start), the games and rooms it waits for, and the email when it is safe.
     */
    val updates: UpdateDesk = UpdateDesk(UpdateWaiting()),
    /** Spec 0154 decision 2 — the accounts to fix before email sign-in; none without a database. */
    val emailSwitch: AdminEmailSwitch? = null,
    /** Spec 0155 Amendment 1 — the Discord box (Server and Checks); none without a database. */
    val discord: net.barnflix.proxic.discord.DiscordSwitch? = null,
)

fun Route.adminRoutes(admin: AdminServices) {
    route("/admin") {
        get("/accounts") {
            call.asAdmin(admin) ?: return@get
            val waiting = admin.emailSwitch?.let { withContext(Dispatchers.IO) { it.view() } }
            call.respond(
                AccountsResponse(admin.adminAccounts.list(), waiting?.takeUnless { it.switched }?.accounts),
            )
        }
        post("/accounts") { createAccount(admin) }
        put("/accounts/{userId}/status") { changeStatus(admin) }
        put("/accounts/{userId}/role") { changeRole(admin) }
        // Spec 0041 Amendment 3 — the display name.
        adminRenameRoutes(admin)
        // Spec 0026 — a reset link by email; there is no route that sets a password.
        adminResetRoutes(admin)
        // Spec 0027 — the Computers tab.
        adminComputerRoutes(admin)
        post("/accounts/{userId}/sign-out") { signOut(admin) }

        get("/rooms") {
            call.asAdmin(admin) ?: return@get
            call.respond(AdminRoomsResponse(admin.rooms.list()))
        }
        post("/rooms/{roomId}/close") { forceClose(admin) }

        adminInviteRoutes(admin)
        adminEmailRoutes(admin)
        // Spec 0155 Amendment 1 — the Discord box.
        adminDiscordRoutes(admin)
        // Spec 0039 — the Reports tab.
        adminReportRoutes(admin)
        // Spec 0048 — the Belt and records tab.
        adminPurgeRoutes(admin)

        // Spec 0056 — an update waits for games to finish.
        adminUpdateRoutes(admin)

        // P11-E7 — the tiles' and tabs' numbers in one small answer.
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
                    ?: return@get call.respond(
                        HttpStatusCode.BadRequest,
                        ErrorResponse("INVALID_MATCH_ID", "That is not a match id.", null),
                    )
            admin.records.matches.download(call, matchId)
        }
    }
}

/** An administrator, from the session; CSRF on anything that changes something. */
internal suspend fun ApplicationCall.asAdmin(admin: AdminServices): Principal? {
    val principal = requireAdmin(admin.sessions) ?: return null
    if (!csrfOk(admin.config)) return null
    return principal
}

internal suspend fun ApplicationCall.userIdParam(): UUID? =
    parameters["userId"]?.let { runCatching { UUID.fromString(it) }.getOrNull() }
        ?: run {
            respond(HttpStatusCode.NotFound, ErrorResponse("ACCOUNT_NOT_FOUND", "No such account.", null))
            null
        }

/** Spec 0011 — the changes that alter who is listed in the lobby (creating one says so itself). */
private val LIST_CHANGES = setOf(AdminAction.DISABLE_ACCOUNT, AdminAction.ENABLE_ACCOUNT)

/**
 * Turn an account change into an answer, recording it when it happened.
 *
 * [detail] is the audit log's text ("sessions=3"); the reply's `detail`
 * is [said]'s sentence for the account's display name (spec 0115, W3-018),
 * never the audit text or the action's enum name.
 */
internal suspend fun ApplicationCall.answer(
    admin: AdminServices,
    by: Principal,
    change: AdminChange,
    action: AdminAction,
    detail: String? = null,
    said: (String) -> String,
) {
    when (change) {
        AdminChange.NotFound -> {
            respond(HttpStatusCode.NotFound, ErrorResponse("ACCOUNT_NOT_FOUND", "No such account.", null))
        }

        is AdminChange.Refused -> {
            respond(
                if (change.code == "LAST_ADMIN") HttpStatusCode.Conflict else HttpStatusCode.UnprocessableEntity,
                ErrorResponse(change.code, change.detail, null),
            )
        }

        is AdminChange.Done -> {
            admin.records.actions.record(by.user.userId, by.user.label, action, change.label, detail)
            respond(DoneResponse(change.name, said(change.name)))
            if (action in LIST_CHANGES) admin.accountsChanged()
        }
    }
}

private suspend fun io.ktor.server.routing.RoutingContext.createAccount(admin: AdminServices) {
    val by = call.asAdmin(admin) ?: return
    val body =
        runCatching { call.receive<CreateAccountRequest>() }.getOrNull()
            ?: return call.respond(
                HttpStatusCode.BadRequest,
                ErrorResponse("INVALID_REQUEST", "Expected an email, display name, password and role.", null),
            )
    val role = Role.entries.firstOrNull { it.name == body.role } ?: Role.PLAYER
    val created =
        try {
            admin.adminAccounts.accounts.createUser(body.email, body.password, role, body.displayName)
        } catch (e: AccountRefused) {
            // The email, name and password rules explain themselves (§3.30, spec 0154).
            val taken = e.code == "EMAIL_TAKEN" || e.code == "DISPLAY_NAME_TAKEN"
            return call.respond(
                if (taken) HttpStatusCode.Conflict else HttpStatusCode.UnprocessableEntity,
                ErrorResponse(e.code, e.message ?: "That account cannot be created.", null),
            )
        }
    admin.records.actions.record(
        by.user.userId,
        by.user.label,
        AdminAction.CREATE_ACCOUNT,
        created.label,
        "role=$role",
    )
    call.respond(HttpStatusCode.Created, DoneResponse(created.displayName, "Account created."))
    admin.accountsChanged()
}

private suspend fun io.ktor.server.routing.RoutingContext.changeStatus(admin: AdminServices) {
    val by = call.asAdmin(admin) ?: return
    val userId = call.userIdParam() ?: return
    val status =
        runCatching { call.receive<StatusRequest>() }
            .getOrNull()
            ?.status
            ?.let { s -> AccountStatus.entries.firstOrNull { it.name == s } }
            ?: return call.respond(
                HttpStatusCode.BadRequest,
                ErrorResponse("INVALID_REQUEST", "Choose Active or Disabled.", null),
            )
    val action = if (status == AccountStatus.DISABLED) AdminAction.DISABLE_ACCOUNT else AdminAction.ENABLE_ACCOUNT
    call.answer(admin, by, admin.adminAccounts.setStatus(userId, status), action) { name ->
        if (status == AccountStatus.DISABLED) "$name is now disabled." else "$name is now active."
    }
}

private suspend fun io.ktor.server.routing.RoutingContext.changeRole(admin: AdminServices) {
    val by = call.asAdmin(admin) ?: return
    val userId = call.userIdParam() ?: return
    val role =
        runCatching { call.receive<RoleRequest>() }
            .getOrNull()
            ?.role
            ?.let { r -> Role.entries.firstOrNull { it.name == r } }
            ?: return call.respond(
                HttpStatusCode.BadRequest,
                ErrorResponse("INVALID_REQUEST", "Choose Admin or Player.", null),
            )
    val action = if (role == Role.ADMIN) AdminAction.MAKE_ADMIN else AdminAction.MAKE_PLAYER
    call.answer(admin, by, admin.adminAccounts.setRole(userId, role), action) { name ->
        if (role == Role.ADMIN) "$name is now an administrator." else "$name is now a player."
    }
}

private suspend fun io.ktor.server.routing.RoutingContext.signOut(admin: AdminServices) {
    val by = call.asAdmin(admin) ?: return
    val userId = call.userIdParam() ?: return
    val (change, revoked) = admin.adminAccounts.signOutEverywhere(userId)
    call.answer(admin, by, change, AdminAction.SIGN_OUT_EVERYWHERE, "sessions=$revoked") { name ->
        signedOutWords(name, revoked)
    }
}

private suspend fun io.ktor.server.routing.RoutingContext.forceClose(admin: AdminServices) {
    val by = call.asAdmin(admin) ?: return
    val roomId =
        call.parameters["roomId"]?.let { runCatching { UUID.fromString(it) }.getOrNull() }
            ?: return call.respond(HttpStatusCode.NotFound, ErrorResponse("ROOM_NOT_FOUND", "No such room.", null))
    val closed =
        admin.rooms.forceClose(roomId)
            ?: return call.respond(HttpStatusCode.NotFound, ErrorResponse("ROOM_NOT_FOUND", "No such room.", null))
    admin.records.actions.record(
        by.user.userId,
        by.user.label,
        AdminAction.FORCE_CLOSE_ROOM,
        roomId.toString(),
        "name=${closed.name}; matchEnded=${closed.matchEnded}",
    )
    val detail = if (closed.matchEnded) "Closed. The game in it ended with no winner." else "Closed."
    call.respond(DoneResponse(closed.name, detail))
}
