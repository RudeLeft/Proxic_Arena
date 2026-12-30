package net.barnflix.proxic

import io.ktor.client.request.*
import io.ktor.client.statement.*
import io.ktor.http.*
import io.ktor.server.testing.*
import kotlinx.serialization.json.Json
import net.barnflix.proxic.start.ServerConfig
import net.barnflix.proxic.web.ErrorResponse
import net.barnflix.proxic.web.Liveness
import net.barnflix.proxic.web.Readiness
import net.barnflix.proxic.web.VersionInfo
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/**
 * Foundation tests.
 *
 * These assert behaviour everything else depends on, not that the code
 * compiles. In particular they check the things that are easy to get
 * silently wrong: a status endpoint that reports "ok" for something it
 * never checked, and a protocol mismatch that gets interpreted instead of
 * refused.
 */
class FoundationTest {
    private val json = Json { ignoreUnknownKeys = true }

    /** Liveness must not depend on anything else. */
    @Test
    fun `liveness is ok with no dependencies configured`() =
        testApplication {
            application { module(ServerConfig("0.0.0.0", 0, null, null, "build/test-data")) }
            val body = client.get("/api/health/live").bodyAsText()
            val live = json.decodeFromString(Liveness.serializer(), body)
            assertEquals("ok", live.status)
            assertEquals("arena-server", live.service)
        }

    /**
     * Status must be REAL.
     *
     * With no database URL and no worker jar, readiness must say so.
     * A green light nobody earned is the failure mode this guards.
     */
    @Test
    fun `readiness reports unconfigured dependencies honestly`() =
        testApplication {
            application { module(ServerConfig("0.0.0.0", 0, null, null, "build/test-data")) }
            val body = client.get("/api/health/ready").bodyAsText()
            val ready = json.decodeFromString(Readiness.serializer(), body)

            assertEquals("unconfigured", ready.checks["database"])
            assertEquals("unconfigured", ready.checks["forgeWorker"])
            assertEquals("ok", ready.checks["dataRoot"])
            // Unconfigured is expected here and must not look broken.
            assertEquals("ok", ready.status)
        }

    /** A configured-but-absent worker jar is a real failure, not "ok". */
    @Test
    fun `readiness fails when a configured dependency is missing`() =
        testApplication {
            application {
                module(ServerConfig("0.0.0.0", 0, null, "/no/such/worker.jar", "build/test-data"))
            }
            val body = client.get("/api/health/ready").bodyAsText()
            val ready = json.decodeFromString(Readiness.serializer(), body)
            assertEquals("missing", ready.checks["forgeWorker"])
            assertEquals("degraded", ready.status)
        }

    /** The Forge pin lives in one place. */
    @Test
    fun `version reports the accepted Forge pin`() =
        testApplication {
            application { module(ServerConfig("0.0.0.0", 0, null, null, "build/test-data")) }
            val body = client.get("/api/version").bodyAsText()
            val v = json.decodeFromString(VersionInfo.serializer(), body)
            assertEquals(1, v.protocolVersion)
            assertEquals("forge-2.0.16", v.forgeRelease)
            assertEquals("583714b8bfbd9cb04f8bc39ad95861190caf7691", v.forgeCommit)
            assertTrue(v.javaVersion.isNotBlank())
        }

    /** Status must not leak internals. */
    @Test
    fun `system status exposes no secrets or paths`() =
        testApplication {
            application {
                module(ServerConfig("0.0.0.0", 0, "postgres://user:hunter2@db/x", null, "build/test-data"))
            }
            val response = client.get("/api/system/status")
            val body = response.bodyAsText()
            assertEquals(HttpStatusCode.OK, response.status, body)
            assertTrue("hunter2" !in body, "status leaked a credential: $body")
            assertTrue("postgres://" !in body, "status leaked a connection string: $body")
            assertTrue("test-data" !in body, "status leaked a path: $body")
        }

    /** One error shape, and no stack traces. */
    @Test
    fun `unknown endpoint returns the standard error shape`() =
        testApplication {
            application { module(ServerConfig("0.0.0.0", 0, null, null, "build/test-data")) }
            val response = client.get("/api/does-not-exist")
            assertEquals(HttpStatusCode.NotFound, response.status)
            val err = json.decodeFromString(ErrorResponse.serializer(), response.bodyAsText())
            assertEquals("NOT_FOUND", err.errorCode)
            assertTrue("Exception" !in err.detail)
        }
}
