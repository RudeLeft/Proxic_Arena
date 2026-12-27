package net.barnflix.proxic.web

import io.ktor.server.application.Application
import io.ktor.server.engine.EmbeddedServer
import io.ktor.server.engine.connector
import io.ktor.server.engine.embeddedServer
import io.ktor.server.netty.Netty
import io.ktor.server.netty.NettyApplicationEngine
import kotlinx.coroutines.runBlocking
import java.net.InetSocketAddress
import java.net.Socket

/**
 * Spec 0241 -- a real server on a real socket, for what Ktor's test engine
 * cannot show: an address exactly as it was sent (its client tidies one
 * first), and which threads a request holds. Listens on 127.0.0.1 only.
 */
class RawServer(
    configure: NettyApplicationEngine.Configuration.() -> Unit = {},
    module: Application.() -> Unit,
) : AutoCloseable {
    private val server: EmbeddedServer<NettyApplicationEngine, NettyApplicationEngine.Configuration> =
        embeddedServer(
            Netty,
            configure = {
                connector {
                    port = 0
                    host = "127.0.0.1"
                }
                configure()
            },
            module = module,
        ).start(wait = false)

    val port: Int =
        runBlocking {
            server.engine
                .resolvedConnectors()
                .first()
                .port
        }

    /** What came back: the status, the headers as sent, and the body. */
    data class Answer(
        val status: Int,
        val headers: List<String>,
        val body: String,
    ) {
        fun header(name: String): String? =
            headers.firstOrNull { it.startsWith("$name:", ignoreCase = true) }?.substringAfter(':')?.trim()
    }

    /** One request with [target] written as it is, nothing tidied. */
    fun ask(
        target: String,
        method: String = "GET",
        headers: Map<String, String> = emptyMap(),
        body: String = "",
        waitMs: Int = 20_000,
    ): Answer =
        Socket().use { socket ->
            socket.connect(InetSocketAddress("127.0.0.1", port), 5_000)
            socket.soTimeout = waitMs
            val all =
                mapOf("Host" to "127.0.0.1", "Connection" to "close", "Content-Length" to "${body.length}") + headers
            val head = all.entries.joinToString("") { "${it.key}: ${it.value}\r\n" }
            socket.getOutputStream().write("$method $target HTTP/1.1\r\n$head\r\n$body".toByteArray(Charsets.UTF_8))
            val text = socket.getInputStream().readBytes().toString(Charsets.UTF_8)
            val lines = text.substringBefore("\r\n\r\n").split("\r\n")
            Answer(lines.first().split(' ')[1].toInt(), lines.drop(1), text.substringAfter("\r\n\r\n"))
        }

    override fun close() = server.stop(0, 1_000)
}
