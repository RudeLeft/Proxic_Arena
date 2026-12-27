package net.barnflix.proxic.auth.signin

import io.ktor.serialization.kotlinx.json.json
import io.ktor.server.application.call
import io.ktor.server.application.install
import io.ktor.server.engine.embeddedServer
import io.ktor.server.netty.Netty
import io.ktor.server.plugins.contentnegotiation.ContentNegotiation
import io.ktor.server.response.respondText
import io.ktor.server.routing.get
import io.ktor.server.routing.routing
import kotlinx.coroutines.runBlocking
import java.io.File
import java.lang.reflect.Proxy
import java.net.InetSocketAddress
import java.net.Socket
import javax.sql.DataSource
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

/**
 * The health checks answer inside the box and are "not found" outside,
 * decided by the peer's address as the socket wrote it (owner
 * 2026-11-29; `remoteHost` could look it up in reverse DNS first).
 *
 * A real server on a real socket: Ktor's test engine names every peer
 * "localhost", so it cannot stand outside. Listening on 127.0.0.1 only
 * (nothing asks the firewall), the outsider is a socket bound to
 * 127.0.0.2 -- an address that is not in the set, as a LAN device's is
 * not. The gate alone is served: module() installs it only with a
 * database, and the health checks never ask for a session.
 */
class HealthInsideTest {
    /** A data source that fails if anything asks it for anything. */
    private val nowhere =
        Proxy.newProxyInstance(DataSource::class.java.classLoader, arrayOf(DataSource::class.java)) { _, _, _ ->
            error("no database in this test")
        } as DataSource

    @Test
    fun `the loopback set is the address forms a socket writes`() {
        for (inside in listOf("127.0.0.1", "::1", "0:0:0:0:0:0:0:1")) assertTrue(isLoopbackAddress(inside), inside)
        for (outside in listOf("192.168.1.20", "172.17.0.1", "10.0.0.5", "fe80:0:0:0:0:0:0:1", "")) {
            assertFalse(isLoopbackAddress(outside), outside)
        }
    }

    @Test
    fun `health answers from inside and is not found from another address`() {
        val server =
            embeddedServer(Netty, port = 0, host = "127.0.0.1") {
                // The gate alone, as module() installs it; the health checks never ask for a session.
                install(ContentNegotiation) { json() }
                installSignedInGate(Sessions(nowhere), File("build/no-static"))
                routing {
                    get("/api/health/live") { call.respondText("ok") }
                    get("/api/health/ready") { call.respondText("ok") }
                }
            }.start(wait = false)
        try {
            val port =
                runBlocking {
                    server.engine
                        .resolvedConnectors()
                        .first()
                        .port
                }
            assertEquals(200, statusFrom(null, port, "/api/health/live"), "from 127.0.0.1")
            assertEquals(200, statusFrom(null, port, "/api/health/ready"), "from 127.0.0.1")
            assertEquals(404, statusFrom("127.0.0.2", port, "/api/health/live"), "from 127.0.0.2")
            assertEquals(404, statusFrom("127.0.0.2", port, "/api/health/ready"), "from 127.0.0.2")
        } finally {
            server.stop(0, 1_000)
        }
    }

    /** One plain HTTP/1.1 GET, from [source] (null: the default, 127.0.0.1); its status code. */
    private fun statusFrom(
        source: String?,
        port: Int,
        path: String,
    ): Int =
        Socket().use { socket ->
            if (source != null) socket.bind(InetSocketAddress(source, 0))
            socket.connect(InetSocketAddress("127.0.0.1", port), 5_000)
            socket.soTimeout = 10_000
            val request = "GET $path HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n"
            socket.getOutputStream().write(request.toByteArray(Charsets.US_ASCII))
            val statusLine = socket.getInputStream().bufferedReader(Charsets.US_ASCII).readLine()
            statusLine.split(' ')[1].toInt()
        }
}
