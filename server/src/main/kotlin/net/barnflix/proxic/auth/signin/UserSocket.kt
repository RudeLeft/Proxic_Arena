package net.barnflix.proxic.auth.signin

import io.ktor.server.application.log
import io.ktor.server.routing.Route
import io.ktor.server.websocket.DefaultWebSocketServerSession
import io.ktor.server.websocket.webSocket
import io.ktor.websocket.CloseReason
import io.ktor.websocket.Frame
import io.ktor.websocket.close
import io.ktor.websocket.readText
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import net.barnflix.proxic.auth.accounts.Principal
import net.barnflix.proxic.base.LogContext
import net.barnflix.proxic.lobby.LobbySocketHandler
import net.barnflix.proxic.match.socket.fellBehind
import net.barnflix.proxic.start.BuildInfo
import net.barnflix.proxic.start.ServerConfig
import net.barnflix.proxic.web.PlayerSockets
import java.util.UUID
import java.util.concurrent.atomic.AtomicLong

// The authenticated WebSocket.
//
// A proof that the session cookie authenticates an upgrade, and
// that an authorised connection does not stay authorised forever.
// No gameplay messages: a game has its own socket (MatchSocket.kt).

private val userConnectionSequence = AtomicLong(0)

private val wireJson =
    Json {
        encodeDefaults = true
        ignoreUnknownKeys = true
    }

/**
 * How often an open connection is re-checked against the database.
 *
 * A connection must not remain authorised after revocation,
 * account disable or absolute expiry. A WebSocket is long-lived by
 * nature, so "authorised at connect" is not good enough — the
 * interesting case is a session revoked WHILE someone is connected,
 * which is precisely what revocation is for.
 *
 * Thirty seconds is a compromise the specification explicitly
 * allows ("periodic session validation during heartbeat/activity is
 * acceptable"): short enough that a revoked session dies while the
 * operator is still watching, long enough that five connections do
 * not hammer the database.
 */
private const val REVALIDATE_SECONDS = 30L

/**
 * @param lobby presence, invitations and chat ride on THIS socket rather
 * than a second endpoint. The reason: authentication and the 30-second
 * revalidation already live here, and a second socket would have to
 * reimplement both. One of them would eventually drift.
 *
 * Optional so the sign-in socket's tests can describe a socket with no
 * lobby attached.
 */
fun Route.userSocket(
    sessions: Sessions,
    config: ServerConfig,
    lobby: LobbySocketHandler? = null,
) {
    val sockets = PlayerSockets()
    webSocket("/ws/user") {
        val principal = socketPrincipal(sessions, config) ?: return@webSocket
        sockets.hold(this, principal.user.userId) { signedIn(principal, sessions, lobby, sockets) }
    }
}

/** One page's lobby connection, from the hello to its close. */
private suspend fun DefaultWebSocketServerSession.signedIn(
    principal: Principal,
    sessions: Sessions,
    lobby: LobbySocketHandler?,
    sockets: PlayerSockets,
) {
    // Re-checked every REVALIDATE_SECONDS.
    val token = call.authCookie(SESSION_COOKIE)!!

    val connectionId = "uconn-${userConnectionSequence.incrementAndGet()}"
    // Connection, session and user together. NEVER the
    // token: a log is the one place a session secret must not
    // reach, because logs are copied, shipped and kept.
    LogContext.withFields(
        LogContext.CONNECTION_ID to connectionId,
        LogContext.SESSION_ID to principal.sessionId.toString(),
        LogContext.PLAYER_ID to principal.user.userId.toString(),
    ) {
        call.application.log.info("authenticated ws open")
    }

    try {
        sendFrame(
            "HELLO",
            buildJsonObject {
                put("connectionId", connectionId)
                // Safe identity only: who, not what they
                // may do. Authorisation is never a client claim.
                put("userId", principal.user.userId.toString())
                put("displayName", principal.user.displayName)
            },
        )

        // Presence begins once the client has been greeted, so
        // a joining announcement never arrives before the
        // connection knows who it is.
        val session =
            lobby?.open(connectionId, principal.user, outgoing) { waiting, oldest ->
                fellBehind("lobby connection $connectionId", waiting, oldest)
            }

        while (true) {
            // The timeout IS the revalidation clock: a quiet
            // connection is re-checked on schedule rather than
            // only when the client happens to say something.
            // Three outcomes, and conflating two of them was a
            // bug: null means the revalidation timeout fired,
            // a CLOSED result means the peer has gone, and
            // anything else is a frame.
            //
            // A close must never be read as null: the loop would treat
            // a dead connection as a quiet one, spin at once, ask for
            // the session again on every pass and never reach its own
            // cleanup, and the player's departure would never be
            // announced.
            val received =
                withTimeoutOrNull(REVALIDATE_SECONDS * 1000) {
                    incoming.receiveCatching()
                }
            if (received != null && received.isClosed) break

            val frame = received?.getOrNull()

            if (frame != null) sockets.heard(principal.user.userId)
            if (!stillAuthorised(sessions, token, principal.sessionId)) {
                // The session has ended: say so, then close.
                sendFrame("SESSION_ENDED", buildJsonObject { put("reason", "revoked") })
                close(CloseReason(CloseReason.Codes.VIOLATED_POLICY, "session ended"))
                return
            }

            if (frame == null) continue // the revalidation tick
            if (frame !is Frame.Text) continue

            val message =
                runCatching {
                    wireJson.parseToJsonElement(frame.readText()) as JsonObject
                }.getOrNull()
            val type = message?.get("type")?.toString()?.trim('"')
            when {
                type == "PING" -> {
                    sendFrame("PONG", buildJsonObject {})
                }

                // The lobby owns everything else it recognises.
                // It answers the client itself, because most of
                // its replies go to OTHER connections too.
                type != null && session?.handles(type) == true -> {
                    session.handle(type, message)
                }

                else -> {
                    sendFrame(
                        "ERROR",
                        buildJsonObject { put("errorCode", "UNKNOWN_TYPE") },
                    )
                }
            }
        }
    } catch (expected: TimeoutCancellationException) {
        // The loop's own timeout escaping is not an error.
        call.application.log.debug("authenticated ws timeout", expected)
    } finally {
        // Presence must end even when the connection died badly:
        // a user who appears online forever is worse than one
        // who flickers, because somebody will try to invite
        // them.
        lobby?.close(connectionId, principal.user)
        LogContext.withFields(LogContext.CONNECTION_ID to connectionId) {
            call.application.log.info("authenticated ws close")
        }
    }
}

/**
 * Is this connection still allowed?
 *
 * Re-resolved from the database rather than trusted from connect
 * time, and the session id is compared as well: a token that now
 * resolves to a DIFFERENT session is not this connection's session.
 * Off this socket's event loop (authenticateOffLoop): the check runs
 * every 30 s on every open lobby socket.
 */
private suspend fun stillAuthorised(
    sessions: Sessions,
    token: String,
    sessionId: UUID,
): Boolean {
    val current = sessions.authenticateOffLoop(token) ?: return false
    return current.sessionId == sessionId
}

private suspend fun DefaultWebSocketServerSession.sendFrame(
    type: String,
    payload: JsonObject,
) {
    val frame =
        buildJsonObject {
            put("protocolVersion", BuildInfo.PROTOCOL_VERSION)
            put("type", type)
            put("messageId", UUID.randomUUID().toString())
            payload.forEach { (key, value) -> put(key, value) }
        }
    send(Frame.Text(wireJson.encodeToString(JsonObject.serializer(), frame)))
}
