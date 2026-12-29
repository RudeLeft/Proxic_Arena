package net.barnflix.proxic.auth.signin

import io.ktor.http.HttpStatusCode
import io.ktor.server.application.application
import io.ktor.server.application.call
import io.ktor.server.application.log
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.delete
import io.ktor.server.routing.get
import io.ktor.server.routing.route
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import net.barnflix.proxic.start.ServerConfig
import net.barnflix.proxic.web.respondError
import java.util.UUID
import javax.sql.DataSource

// The Account page's "Where You're Signed In": a player's own sign-ins, and ending one of them.

@Serializable
data class SignedIn(
    val sessionId: String,
    /** [Device.kind], or null when it isn't known. */
    val device: String?,
    val browser: String?,
    val lastUsedAt: String,
    /** The sign-in that asked. */
    val here: Boolean,
)

@Serializable
data class SignedInResponse(
    val signedIn: List<SignedIn>,
)

/** More than anybody has; the test accounts of a long-lived stack have hundreds. */
private const val MOST_SHOWN = 50

/** Whoever a sign-in lets in now is on the list, by the same rule as [Sessions.authenticate]. */
internal class SignedInList(
    private val dataSource: DataSource,
) {
    /** [userId]'s sign-ins, the one asking first, then the last used. */
    fun of(
        userId: UUID,
        here: UUID,
    ): List<SignedIn> =
        dataSource.connection.use { connection ->
            connection
                .prepareStatement(
                    """
                    SELECT session_id, device, browser, last_active_at FROM user_session
                     WHERE user_id = ? AND revoked_at IS NULL AND expires_at > now()
                       AND last_active_at > now() - ?::interval
                     ORDER BY session_id = ? DESC, last_active_at DESC
                     LIMIT $MOST_SHOWN
                    """.trimIndent(),
                ).use { statement ->
                    statement.setObject(1, userId)
                    statement.setString(2, "${SessionPolicy.IDLE.toDays()} days")
                    statement.setObject(3, here)
                    statement.executeQuery().use { rows ->
                        generateSequence { rows.takeIf { it.next() } }
                            .map {
                                val id = it.getObject(1, UUID::class.java)
                                SignedIn(
                                    sessionId = id.toString(),
                                    device = it.getString(2),
                                    browser = it.getString(3),
                                    lastUsedAt = it.getTimestamp(4).toInstant().toString(),
                                    here = id == here,
                                )
                            }.toList()
                    }
                }
        }

    /** Ends one of [userId]'s own sign-ins; false when it is not theirs, or already over. */
    fun end(
        userId: UUID,
        sessionId: UUID,
    ): Boolean =
        dataSource.connection.use { connection ->
            connection
                .prepareStatement(
                    "UPDATE user_session SET revoked_at = now() " +
                        "WHERE session_id = ? AND user_id = ? AND revoked_at IS NULL",
                ).use {
                    it.setObject(1, sessionId)
                    it.setObject(2, userId)
                    it.executeUpdate() == 1
                }
        }
}

internal fun Route.signedInRoutes(
    config: ServerConfig,
    sessions: Sessions,
) {
    val list = sessions.signedIn()
    route("/auth/sessions") {
        get {
            val me = call.requireAuth(sessions) ?: return@get
            val mine = withContext(Dispatchers.IO) { list.of(me.user.userId, me.sessionId) }
            call.respond(SignedInResponse(mine))
        }

        delete("/{sessionId}") {
            if (!call.csrfOk(config)) return@delete
            val me = call.requireAuth(sessions) ?: return@delete
            val id = call.parameters["sessionId"]?.let { runCatching { UUID.fromString(it) }.getOrNull() }
            val ended = id != null && withContext(Dispatchers.IO) { list.end(me.user.userId, id) }
            // Somebody else's and one that never was are answered alike.
            if (!ended) {
                return@delete call.respondError(
                    HttpStatusCode.NotFound,
                    "SESSION_NOT_FOUND",
                    "That device is already signed out.",
                )
            }
            call.application.log.authEvent(
                AuthEvent.SESSION_REVOKED,
                AuthResult.SUCCESS,
                account = me.user.email,
                userId = me.user.userId,
                sessionId = id,
                detail = "from=account-page",
            )
            call.respond(HttpStatusCode.NoContent)
        }
    }
}
