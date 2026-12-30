package net.barnflix.proxic.admin

import io.ktor.http.HttpStatusCode
import io.ktor.server.application.call
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.put
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import net.barnflix.proxic.setup.WebAddress
import net.barnflix.proxic.web.respondError

// Admin → Server and Checks, the Web Address box, on a server started by one
// of the files in install/. Any other server's address is in its settings,
// and it has no box.

@Serializable
data class WebAddressInput(
    val address: String = "",
)

/** [saved]: the https address; until then people sign in on the home network at [origin]. */
@Serializable
data class WebAddressView(
    val origin: String,
    val saved: Boolean,
)

internal fun WebAddress.view(): WebAddressView? = if (home) WebAddressView(origin, saved != null) else null

private const val NOT_AN_ADDRESS = "Enter a web address like https://arena.example.com."

fun Route.adminWebAddressRoutes(admin: AdminServices) {
    val address = admin.config.address
    if (!address.home) return

    put("/web-address") {
        val (by, sent) = call.adminBody<WebAddressInput>(admin) ?: return@put
        val origin =
            WebAddress.parse(sent?.address.orEmpty())
                ?: return@put call.respondError(
                    HttpStatusCode.UnprocessableEntity,
                    "INVALID_WEB_ADDRESS",
                    NOT_AN_ADDRESS,
                )
        // Asked first: a wrong address would lock everybody out.
        if (!withContext(Dispatchers.IO) { address.check.reaches(origin) }) {
            return@put call.respondError(
                HttpStatusCode.UnprocessableEntity,
                "WEB_ADDRESS_NOT_REACHED",
                "$origin doesn't reach this Arena yet. " +
                    "Check that the tunnel is running and points at it, then try again.",
            )
        }
        // The check can take seconds: still an administrator?
        call.asAdmin(admin) ?: return@put
        withContext(Dispatchers.IO) { address.save(origin) }
        admin.records.actions.record(by.user.userId, by.user.email, AdminAction.WEB_ADDRESS_SAVED, origin)
        call.respond(WebAddressView(origin, saved = true))
    }
}
