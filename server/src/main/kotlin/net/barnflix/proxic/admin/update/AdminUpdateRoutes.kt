package net.barnflix.proxic.admin.update

import io.ktor.http.HttpStatusCode
import io.ktor.server.application.call
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import net.barnflix.proxic.admin.AdminAction
import net.barnflix.proxic.admin.AdminServices
import net.barnflix.proxic.admin.asAdmin
import net.barnflix.proxic.web.ErrorWords
import net.barnflix.proxic.web.respondError

// Spec 0056 — "Update waiting", from the Admin page's Server tab; spec 0146
// — "Update coming": the same switch also cancels the automatic hold for
// the release it is for (UpdateWaiting.set), and GET says what the hold
// waits for (games AND rooms) and whether it is safe (UpdateDesk.view).
//
// GET says whether it is on and which games are still being played (who,
// and the turn when the board has said); POST {on} switches it. Both are
// administrators only, and the switch is CSRF-checked like every admin
// change (asAdmin). A switch that changed something is recorded.

internal fun Route.adminUpdateRoutes(admin: AdminServices) {
    get("/update-waiting") {
        call.asAdmin(admin) ?: return@get
        call.respond(admin.updates.view())
    }
    post("/update-waiting") {
        val by = call.asAdmin(admin) ?: return@post
        val on =
            runCatching { call.receive<UpdateWaitingRequest>() }.getOrNull()?.on
                ?: return@post call.respondError(HttpStatusCode.BadRequest, "INVALID_REQUEST", ErrorWords.ON_OR_OFF)
        if (admin.updates.hold.set(on)) {
            admin.records.actions.record(
                by.user.userId,
                by.user.email,
                if (on) AdminAction.UPDATE_WAITING_ON else AdminAction.UPDATE_WAITING_OFF,
                "server",
                "gamesRunning=${admin.updates.view().games.size}" +
                    (
                        admin.updates.hold.release
                            ?.let { ", release=$it" } ?: ""
                    ),
            )
        }
        call.respond(admin.updates.view())
    }
}
