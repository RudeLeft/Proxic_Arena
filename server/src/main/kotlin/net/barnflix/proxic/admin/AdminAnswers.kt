package net.barnflix.proxic.admin

import io.ktor.http.HttpStatusCode
import io.ktor.server.application.ApplicationCall
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import net.barnflix.proxic.auth.accounts.Principal
import net.barnflix.proxic.auth.signin.csrfOk
import net.barnflix.proxic.auth.signin.requireAdmin
import net.barnflix.proxic.web.ErrorWords
import net.barnflix.proxic.web.respondError
import java.util.UUID

// What every Admin route does the same way: ask who is calling, act, record it, answer.

/** An administrator, from the session; CSRF on anything that changes something. */
internal suspend fun ApplicationCall.asAdmin(admin: AdminServices): Principal? {
    val principal = requireAdmin(admin.sessions) ?: return null
    if (!csrfOk(admin.config)) return null
    admin.config.address.usedAt(this)
    return principal
}

/**
 * The administrator and what they sent (null when it can't be read). Asked
 * again once the body is in: sending it can be drawn out for minutes, and
 * their rights may have been taken away meanwhile.
 */
internal suspend inline fun <reified T : Any> ApplicationCall.adminBody(admin: AdminServices): Pair<Principal, T?>? {
    asAdmin(admin) ?: return null
    val body = runCatching { receive<T>() }.getOrNull()
    return asAdmin(admin)?.let { it to body }
}

internal suspend fun ApplicationCall.userIdParam(): UUID? =
    parameters["userId"]?.let { runCatching { UUID.fromString(it) }.getOrNull() }
        ?: run {
            respondError(HttpStatusCode.NotFound, "ACCOUNT_NOT_FOUND", ErrorWords.NO_ACCOUNT)
            null
        }

/** The changes that alter who is listed in the lobby (creating one says so itself). */
private val LIST_CHANGES = setOf(AdminAction.DISABLE_ACCOUNT, AdminAction.ENABLE_ACCOUNT)

/**
 * Turn an account change into an answer, recording it when it happened.
 *
 * [detail] is the audit log's text ("sessions=3"); the reply's `detail`
 * is [said]'s sentence for the account's display name,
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
            respondError(HttpStatusCode.NotFound, "ACCOUNT_NOT_FOUND", ErrorWords.NO_ACCOUNT)
        }

        is AdminChange.Refused -> {
            respondError(
                if (change.code ==
                    "LAST_ADMIN"
                ) {
                    HttpStatusCode.Conflict
                } else {
                    HttpStatusCode.UnprocessableEntity
                },
                change.code,
                change.detail,
            )
        }

        is AdminChange.Done -> {
            admin.records.actions.record(by.user.userId, by.user.email, action, change.email, detail)
            // Told before the answer, which fails when the administrator has gone.
            if (action in LIST_CHANGES) admin.accountsChanged()
            respond(DoneResponse(change.name, said(change.name)))
        }
    }
}
