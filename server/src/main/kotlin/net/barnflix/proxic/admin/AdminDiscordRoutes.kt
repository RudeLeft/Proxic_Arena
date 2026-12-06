package net.barnflix.proxic.admin

import io.ktor.http.HttpStatusCode
import io.ktor.server.application.call
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.delete
import io.ktor.server.routing.get
import io.ktor.server.routing.put
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import net.barnflix.proxic.ErrorResponse
import net.barnflix.proxic.auth.label
import net.barnflix.proxic.discord.DiscordSave
import net.barnflix.proxic.discord.DiscordSettingsInput

// Spec 0155 Amendment 1 (owner, by prompt, 2026-12-06) — Admin → Server and
// Checks, the Discord box. Administrators only. The bot's key goes one way:
// saved or replaced here, never sent back (the view says only whether one is
// saved), never in the action record or the log, never in an error.

fun Route.adminDiscordRoutes(admin: AdminServices) {
    val discord = admin.discord ?: return

    get("/discord") {
        call.asAdmin(admin) ?: return@get
        call.respond(withContext(Dispatchers.IO) { discord.settingsView() })
    }

    put("/discord") {
        val by = call.asAdmin(admin) ?: return@put
        val input =
            runCatching { call.receive<DiscordSettingsInput>() }.getOrNull()
                ?: return@put call.respond(
                    HttpStatusCode.BadRequest,
                    ErrorResponse("INVALID_REQUEST", "Expected the Discord settings.", null),
                )
        when (val result = withContext(Dispatchers.IO) { discord.save(input, by.user.userId) }) {
            is DiscordSave.Refused -> {
                call.respond(
                    HttpStatusCode.UnprocessableEntity,
                    ErrorResponse("INVALID_DISCORD_SETTINGS", result.detail, null),
                )
            }

            is DiscordSave.Saved -> {
                // Whether the key changed, never the key.
                val detail =
                    (if (result.keyReplaced) "key replaced" else "key kept") +
                        // Spec 0156 — and whether the Client Secret changed, never the secret.
                        if (result.secretReplaced) ", client secret replaced" else ""
                admin.records.actions.record(
                    by.user.userId,
                    by.user.label,
                    AdminAction.DISCORD_SETTINGS_SAVED,
                    "discord",
                    detail,
                )
                call.respond(withContext(Dispatchers.IO) { discord.settingsView() })
            }
        }
    }

    delete("/discord") {
        val by = call.asAdmin(admin) ?: return@delete
        val result = withContext(Dispatchers.IO) { discord.turnOff(by.user.userId) }
        if (result is DiscordSave.Refused) {
            return@delete call.respond(
                HttpStatusCode.UnprocessableEntity,
                ErrorResponse("INVALID_DISCORD_SETTINGS", result.detail, null),
            )
        }
        admin.records.actions.record(by.user.userId, by.user.label, AdminAction.DISCORD_TURNED_OFF, "discord")
        call.respond(withContext(Dispatchers.IO) { discord.settingsView() })
    }
}
