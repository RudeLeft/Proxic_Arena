package net.barnflix.proxic

import io.ktor.client.plugins.websocket.DefaultClientWebSocketSession
import io.ktor.websocket.Frame
import io.ktor.websocket.readText
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlin.test.assertNull
import kotlin.test.fail

/** The next message of [type] that [where] accepts, the others passed over; none in 8 seconds fails the test. */
suspend fun DefaultClientWebSocketSession.await(
    type: String,
    where: (JsonObject) -> Boolean = { true },
): JsonObject = withTimeoutOrNull(8_000) { next(type, where) } ?: fail("no $type came")

/** Fails the test when a message of [type] that [where] accepts comes in the next second and a half. */
suspend fun DefaultClientWebSocketSession.assertNone(
    type: String,
    why: String,
    where: (JsonObject) -> Boolean = { true },
) = assertNull(withTimeoutOrNull(1_500) { next(type, where) }, why)

private suspend fun DefaultClientWebSocketSession.next(
    type: String,
    where: (JsonObject) -> Boolean,
): JsonObject {
    while (true) {
        val frame = incoming.receive() as? Frame.Text ?: continue
        // An empty text frame comes as a connection winds down: not a message.
        val message = runCatching { Json.parseToJsonElement(frame.readText()).jsonObject }.getOrNull() ?: continue
        if (message["type"]?.jsonPrimitive?.content == type && where(message)) return message
    }
}
