package net.barnflix.proxic.web

import io.ktor.server.application.*
import io.ktor.server.routing.*
import io.ktor.server.websocket.*
import io.ktor.websocket.*
import kotlinx.serialization.json.Json
import net.barnflix.proxic.auth.signin.originAcceptable
import net.barnflix.proxic.base.LogContext
import net.barnflix.proxic.base.warnCoded
import net.barnflix.proxic.start.BuildInfo
import net.barnflix.proxic.start.ServerConfig
import java.util.UUID
import java.util.concurrent.atomic.AtomicLong

// The infrastructure WebSocket, /ws/system.

/** Counts connections so logs can be correlated (§1.30). */
private val connectionSequence = AtomicLong(0)

/**
 * Currently open /ws/system connections (§1.100).
 *
 * Separate from [connectionSequence], which only ever increases and
 * exists to name connections. This one goes down again, and a leak
 * here would quietly refuse every future connection.
 */
private val openConnections =
    java.util.concurrent.atomic
        .AtomicInteger(0)

/**
 * The ONE serializer used for WebSocket frames.
 *
 * `encodeDefaults = true` is load-bearing, not a style choice. The
 * default `Json` omits properties that equal their default, so
 * `Envelope.protocolVersion` — which always equals its default —
 * vanished from the wire. The server was emitting a HELLO that its
 * own client parser correctly rejected as malformed.
 *
 * Caught by driving the live server with a real WebSocket client. The
 * shared-fixture tests could not catch it: they prove the two MODELS
 * agree with the FIXTURES, not that the running server emits
 * conformant frames.
 */
private val wireJson =
    Json {
        encodeDefaults = true
        ignoreUnknownKeys = true
    }

private suspend fun DefaultWebSocketServerSession.sendEnvelope(
    type: String,
    payload: Map<String, String>,
    correlatesTo: String? = null,
) {
    send(
        Frame.Text(
            wireJson.encodeToString(
                Envelope.serializer(),
                Envelope(
                    type = type,
                    messageId = correlatesTo ?: UUID.randomUUID().toString(),
                    payload = payload,
                ),
            ),
        ),
    )
}

/**
 * The infrastructure WebSocket (§1.29–§1.32, §1.100).
 *
 * Extracted from installRoutes because that function had grown
 * past 120 lines. The connection lifecycle, the protocol guard and
 * the ceiling belong together and read better on their own.
 */

internal fun Route.systemWebSocket(config: ServerConfig) {
    webSocket("/ws/system") {
        // Our own pages only, as every other socket (AuthGates).
        if (!call.originAcceptable(config)) {
            close(CloseReason(CloseReason.Codes.VIOLATED_POLICY, "unexpected origin"))
            return@webSocket
        }
        // §1.100 — concurrent connection ceiling. Counted on
        // entry and released in the finally below, so a client
        // that disconnects rudely does not leak a slot.
        if (openConnections.incrementAndGet() > config.maxSystemConnections) {
            openConnections.decrementAndGet()
            application.log.warnCoded("SOCKET_CEILING", "refusing ws: at the connection ceiling")
            close(CloseReason(CloseReason.Codes.TRY_AGAIN_LATER, "too many connections"))
            return@webSocket
        }

        val connectionId = "conn-${connectionSequence.incrementAndGet()}"
        // Wrapped around the LOG CALL, not the whole handler:
        // MDC is thread-local and this body suspends, so a value
        // set across a suspension point can resume on another
        // thread and attach itself to an unrelated connection's
        // lines (§1.41).
        try {
            LogContext.withFields(LogContext.CONNECTION_ID to connectionId) {
                application.log.info("ws open")
            }
            sendEnvelope(
                "HELLO",
                mapOf("serverVersion" to BuildInfo.PROXIC_VERSION, "connectionId" to connectionId),
            )
            for (frame in incoming) {
                if (frame !is Frame.Text) continue
                val text = frame.readText()
                val msg =
                    runCatching {
                        wireJson.decodeFromString(Envelope.serializer(), text)
                    }.getOrNull()

                if (msg == null) {
                    sendEnvelope("ERROR", mapOf("errorCode" to "MALFORMED_MESSAGE"))
                    continue
                }
                // §1.32: a protocol mismatch fails clearly rather
                // than being guessed at.
                if (msg.protocolVersion != BuildInfo.PROTOCOL_VERSION) {
                    sendEnvelope(
                        "ERROR",
                        mapOf(
                            "errorCode" to "PROTOCOL_VERSION_MISMATCH",
                            "expected" to BuildInfo.PROTOCOL_VERSION.toString(),
                            "received" to msg.protocolVersion.toString(),
                        ),
                    )
                    close(CloseReason(CloseReason.Codes.CANNOT_ACCEPT, "protocol version"))
                    return@webSocket
                }

                when (msg.type) {
                    "PING" -> {
                        sendEnvelope("PONG", emptyMap(), msg.messageId)
                    }

                    else -> {
                        sendEnvelope(
                            "ERROR",
                            mapOf("errorCode" to "UNKNOWN_TYPE", "type" to msg.type),
                        )
                    }
                }
            }
        } finally {
            openConnections.decrementAndGet()
            LogContext.withFields(LogContext.CONNECTION_ID to connectionId) {
                application.log.info("ws close")
            }
        }
    }
}
