package net.barnflix.proxic.admin

import io.ktor.http.HttpStatusCode
import io.ktor.server.application.call
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import kotlinx.serialization.Serializable
import net.barnflix.proxic.auth.accounts.AccountRefused
import net.barnflix.proxic.auth.accounts.AccountStatus
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.auth.accounts.signedOutWords
import net.barnflix.proxic.web.respondError

// Admin's changes to one account: made, switched on or off, its role, signed out.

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

internal suspend fun io.ktor.server.routing.RoutingContext.createAccount(admin: AdminServices) {
    val by = call.asAdmin(admin) ?: return
    val body =
        runCatching { call.receive<CreateAccountRequest>() }.getOrNull()
            ?: return call.respondError(
                HttpStatusCode.BadRequest,
                "INVALID_REQUEST",
                "Enter an email, a display name and a password, and choose a role.",
            )
    val role = Role.entries.firstOrNull { it.name == body.role } ?: Role.PLAYER
    val created =
        try {
            admin.adminAccounts.accounts.createUser(body.email, body.password, role, body.displayName)
        } catch (e: AccountRefused) {
            // The email, name and password rules explain themselves (§3.30, spec 0154).
            val taken = e.code == "EMAIL_TAKEN" || e.code == "DISPLAY_NAME_TAKEN"
            return call.respondError(
                if (taken) HttpStatusCode.Conflict else HttpStatusCode.UnprocessableEntity,
                e.code,
                e.message ?: "That account can't be created.",
            )
        }
    admin.records.actions.record(
        by.user.userId,
        by.user.email,
        AdminAction.CREATE_ACCOUNT,
        created.email,
        "role=$role",
    )
    admin.accountsChanged()
    call.respond(HttpStatusCode.Created, DoneResponse(created.displayName, "Account created."))
}

internal suspend fun io.ktor.server.routing.RoutingContext.changeStatus(admin: AdminServices) {
    val by = call.asAdmin(admin) ?: return
    val userId = call.userIdParam() ?: return
    val status =
        runCatching { call.receive<StatusRequest>() }
            .getOrNull()
            ?.status
            ?.let { s -> AccountStatus.entries.firstOrNull { it.name == s } }
            ?: return call.respondError(HttpStatusCode.BadRequest, "INVALID_REQUEST", "Choose Active or Disabled.")
    val action = if (status == AccountStatus.DISABLED) AdminAction.DISABLE_ACCOUNT else AdminAction.ENABLE_ACCOUNT
    call.answer(admin, by, admin.adminAccounts.setStatus(userId, status), action) { name ->
        if (status == AccountStatus.DISABLED) "$name is now disabled." else "$name is now active."
    }
}

internal suspend fun io.ktor.server.routing.RoutingContext.changeRole(admin: AdminServices) {
    val by = call.asAdmin(admin) ?: return
    val userId = call.userIdParam() ?: return
    val role =
        runCatching { call.receive<RoleRequest>() }
            .getOrNull()
            ?.role
            ?.let { r -> Role.entries.firstOrNull { it.name == r } }
            ?: return call.respondError(HttpStatusCode.BadRequest, "INVALID_REQUEST", "Choose Admin or Player.")
    val action = if (role == Role.ADMIN) AdminAction.MAKE_ADMIN else AdminAction.MAKE_PLAYER
    call.answer(admin, by, admin.adminAccounts.setRole(userId, role), action) { name ->
        if (role == Role.ADMIN) "$name is now an administrator." else "$name is now a player."
    }
}

internal suspend fun io.ktor.server.routing.RoutingContext.signOut(admin: AdminServices) {
    val by = call.asAdmin(admin) ?: return
    val userId = call.userIdParam() ?: return
    val (change, revoked) = admin.adminAccounts.signOutEverywhere(userId)
    call.answer(admin, by, change, AdminAction.SIGN_OUT_EVERYWHERE, "sessions=$revoked") { name ->
        signedOutWords(name, revoked)
    }
}
