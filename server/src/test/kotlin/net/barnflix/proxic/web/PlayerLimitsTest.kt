package net.barnflix.proxic.web

import io.ktor.client.plugins.websocket.WebSockets
import io.ktor.client.plugins.websocket.webSocketSession
import io.ktor.server.application.install
import io.ktor.server.routing.routing
import io.ktor.server.testing.testApplication
import io.ktor.server.websocket.webSocket
import io.ktor.websocket.CloseReason
import io.ktor.websocket.Frame
import io.ktor.websocket.close
import io.ktor.websocket.readText
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import net.barnflix.proxic.base.PlayerLimit
import net.barnflix.proxic.match.worker.eachLine
import java.io.StringReader
import java.time.Duration
import java.util.UUID
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertTrue

/** How much one player may take of the server, and how a page meets the limit. */
class PlayerLimitsTest {
    private val pat = UUID.randomUUID()

    @Test
    fun `past the burst a turn is waited for, never refused, and only its own player waits`() =
        runBlocking {
            val limit = PlayerLimit(burst = 2, refillEvery = Duration.ofMillis(300))
            val from = System.nanoTime()
            repeat(3) { limit.waitTurn(pat) }
            val waited = Duration.ofNanos(System.nanoTime() - from).toMillis()
            assertTrue(waited in 250..5_000, "waited $waited ms")
            withTimeout(200) { limit.waitTurn(UUID.randomUUID()) }
        }

    @Test
    fun `one page too many is closed, and closing one makes room`() =
        testApplication {
            val sockets = PlayerSockets(opens = PlayerLimit(burst = 100))
            application {
                install(io.ktor.server.websocket.WebSockets)
                routing {
                    webSocket("/ws") {
                        sockets.hold(this, pat) {
                            send(Frame.Text("hello"))
                            closeReason.await()
                        }
                    }
                }
            }
            val client = createClient { install(WebSockets) }
            val pages = List(PlayerSockets.MOST) { client.webSocketSession("/ws") }
            pages.forEach { assertEquals("hello", (it.incoming.receive() as Frame.Text).readText()) }

            val extra = client.webSocketSession("/ws")
            withTimeout(5_000) { assertEquals(CloseReason.Codes.TRY_AGAIN_LATER.code, extra.closeReason.await()?.code) }

            pages.first().close()
            withTimeout(5_000) {
                while (true) {
                    val again = client.webSocketSession("/ws")
                    val first = again.incoming.receiveCatching().getOrNull()
                    if (first is Frame.Text) break
                }
            }
        }

    @Test
    fun `the worker's lines come whole across reads, and one without an end is not kept forever`() {
        val long = "x".repeat(40_000)
        val lines = mutableListOf<String>()
        StringReader("a\r\n\n$long\nlast").eachLine(most = 50_000) { lines += it }
        assertEquals(listOf("a", "", long, "last"), lines)
        assertFailsWith<IllegalStateException> { StringReader("x".repeat(90_000)).eachLine(most = 50_000) {} }
    }
}
