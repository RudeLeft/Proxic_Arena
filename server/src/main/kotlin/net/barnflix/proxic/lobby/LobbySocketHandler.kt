package net.barnflix.proxic.lobby

import io.ktor.websocket.Frame
import kotlinx.coroutines.channels.SendChannel
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonPrimitive
import net.barnflix.proxic.auth.accounts.User
import java.util.UUID

// The lobby's half of the authenticated socket.
// PHASE_05 §5.66–§5.70, AMENDMENTS 1 and 2.
//
// The socket owns authentication and revalidation; this owns what a
// signed-in connection may say. The split keeps Phase 3's security
// in one place and stops this file from growing a second copy of it.
//
// One rule runs through everything here: the connection's identity
// comes from the session the socket already authenticated, and
// never from the message. §5.67 says so for authentication, and the
// same applies to every action -- a message asking to invite
// somebody cannot also claim who is doing the inviting.

/** What the socket calls. Kept small so auth does not depend on much. */
interface LobbySocketHandler {
    suspend fun open(
        connectionId: String,
        user: User,
        outgoing: SendChannel<Frame>,
        /** Spec 0236 -- this page stopped reading: nothing more is sent on it; close it. */
        behind: (waiting: Int, oldestMillis: Long) -> Unit = { _, _ -> },
    ): LobbySession

    suspend fun close(
        connectionId: String,
        user: User,
    )
}

/** One connection's view of the lobby. */
interface LobbySession {
    fun handles(type: String?): Boolean

    suspend fun handle(
        type: String,
        message: JsonObject,
    )
}

internal fun JsonObject.text(key: String): String? = runCatching { this[key]?.jsonPrimitive?.content }.getOrNull()

internal fun JsonObject.uuid(key: String): UUID? = text(key)?.let { runCatching { UUID.fromString(it) }.getOrNull() }
