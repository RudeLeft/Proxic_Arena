package net.barnflix.proxic.lobby

import io.ktor.server.application.Application
import io.ktor.server.application.install
import io.ktor.server.engine.embeddedServer
import io.ktor.server.netty.Netty
import io.ktor.server.routing.routing
import io.ktor.server.websocket.WebSockets
import io.ktor.server.websocket.webSocket
import kotlinx.coroutines.channels.consumeEach
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import net.barnflix.proxic.auth.accounts.AccountStatus
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.auth.accounts.User
import net.barnflix.proxic.match.socket.StuckSocketWireTest
import java.io.DataInputStream
import java.util.UUID
import java.util.concurrent.CopyOnWriteArrayList
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/**
 * Spec 0236 (the lobby's half of spec 0119) -- one lobby page that stops reading
 * holds up nobody else's lobby messages. A real server and real sockets, as
 * StuckSocketWireTest has for the game: Alice's page never reads a byte, Bob's
 * reads everything, and the lobby tells everyone the same [MESSAGES] things.
 */
class StuckLobby0236Test {
    private val hub = LobbyHub()

    private fun user(name: String) = User(UUID.randomUUID(), name, name, Role.PLAYER, AccountStatus.ACTIVE)

    private val alice = user("alice")
    private val bob = user("bob")

    private val app: Application.() -> Unit = {
        install(WebSockets)
        routing {
            webSocket("/m/{who}") {
                val who = call.parameters["who"]!!
                val connection = LobbyConnection(who, if (who == "alice") alice else bob, outgoing)
                hub.register(connection)
                try {
                    incoming.consumeEach { }
                } finally {
                    hub.unregister(connection)
                }
            }
        }
    }

    @Test
    fun `a lobby page that stops reading holds up nobody else`() {
        val server = embeddedServer(Netty, port = 0, host = "127.0.0.1", module = app).start(wait = false)
        try {
            val port =
                runBlocking {
                    server.engine
                        .resolvedConnectors()
                        .first()
                        .port
                }
            StuckSocketWireTest.open(port, "alice", receiveBuffer = 4 * 1024).use {
                StuckSocketWireTest.open(port, "bob").use { reader ->
                    awaitOpen()
                    val got = CopyOnWriteArrayList<Int>()
                    val reading = Thread { read(reader, got) }.apply { start() }
                    val pad = JsonPrimitive("x".repeat(PAD))
                    // Where the kernel holds little (Linux) the old code waited for good; where it holds
                    // a lot (Windows' loopback grows its buffers) it crawled, as in StuckSocketWireTest.
                    var slowest = 0L
                    val began = System.nanoTime()
                    val sent =
                        runBlocking {
                            withTimeoutOrNull(LIMIT) {
                                repeat(MESSAGES) { n ->
                                    val round = System.nanoTime()
                                    hub.sendTo(alice.userId, JsonObject(mapOf("pad" to pad)))
                                    hub.broadcast(JsonObject(mapOf("n" to JsonPrimitive(n))))
                                    slowest = maxOf(slowest, (System.nanoTime() - round) / 1_000_000)
                                }
                                true
                            }
                        }
                    val took = (System.nanoTime() - began) / 1_000_000
                    println("[stuck-lobby] $MESSAGES rounds: done=${sent == true} in $took ms, slowest $slowest ms")
                    assertTrue(sent == true && slowest < 500, "the lobby waited on Alice's page: slowest $slowest ms")
                    assertTrue(took < 3_000, "the lobby took $took ms for $MESSAGES messages")
                    reading.join(20_000)
                    assertEquals((0 until MESSAGES).toList(), got.toList(), "Bob got every message, in order")
                }
            }
        } finally {
            server.stop(0, 1_000)
        }
    }

    private fun awaitOpen() {
        val until = System.currentTimeMillis() + 5_000
        while (hub.online().size < 2) {
            check(System.currentTimeMillis() < until) { "the two pages never opened" }
            Thread.sleep(10)
        }
    }

    private fun read(
        socket: java.net.Socket,
        into: MutableList<Int>,
    ) {
        val input = DataInputStream(socket.getInputStream())
        val number = Regex("\"n\":(\\d+)")
        runCatching {
            while (into.size < MESSAGES) {
                number.find(String(StuckSocketWireTest.readFrame(input)))?.let { into += it.groupValues[1].toInt() }
            }
        }
    }

    private companion object {
        const val MESSAGES = 400
        const val PAD = 64 * 1024

        /** Longer than Ktor's ping timeout (15 + 30 s), so the whole wait is measured. */
        const val LIMIT = 60_000L
    }
}
