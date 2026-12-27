package net.barnflix.proxic.match.worker

import ch.qos.logback.classic.Level
import ch.qos.logback.classic.Logger
import ch.qos.logback.classic.spi.ILoggingEvent
import ch.qos.logback.core.read.ListAppender
import net.barnflix.proxic.start.BuildInfo
import net.barnflix.proxic.start.HealthChecks
import net.barnflix.proxic.start.ServerConfig
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.slf4j.LoggerFactory
import java.io.File
import java.util.concurrent.CompletableFuture
import java.util.concurrent.TimeUnit
import java.util.zip.ZipEntry
import java.util.zip.ZipFile
import java.util.zip.ZipOutputStream
import javax.tools.ToolProvider
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/**
 * Forge worker handshake and failure handling — PHASE_01 §1.65,
 * §1.66, and acceptance tests P1-J / P1-K.
 *
 * §1.66 lists five failures the server must survive: worker could
 * not start, worker exited unexpectedly, worker incompatible, Forge
 * resources missing, protocol mismatch. Each one is asserted here to
 * produce a DISTINCT state, because "the worker is unhappy" is not
 * an operator-actionable answer — a wrong jar and a stopped jar
 * need different responses.
 *
 * Tests needing the built worker jar are SKIPPED with a reason when
 * it is absent (`cd forge-worker && mvn package`), never silently
 * passed.
 */
class ForgeWorkerTest {
    private val workerJar = File("../forge-worker/target/forge-worker-0.1.0.jar")
    private val resRoot = File("../spikes/forge-phase0a/forge-upstream/forge-gui/res")

    private fun config(
        jar: String?,
        res: String?,
    ) = ServerConfig(
        host = "0.0.0.0",
        port = 0,
        databaseUrl = null,
        forgeWorkerJar = jar,
        dataRoot = "build/test-data",
        forgeResRoot = res,
    )

    // --- failures that need no worker jar ---------------------------

    @Test
    fun `no worker configured is unconfigured, not a failure`() {
        val worker = ForgeWorker(config(null, null))
        assertEquals(ForgeWorker.Result.Unconfigured, worker.probe())
        assertEquals("unconfigured", worker.state())
    }

    /** §1.66 "worker could not start". */
    @Test
    fun `a configured jar that does not exist is missing`() {
        val worker = ForgeWorker(config("/no/such/worker.jar", null))
        assertEquals(ForgeWorker.Result.Missing, worker.probe())
        assertEquals("missing", worker.state())
    }

    /** §1.66 "worker exited unexpectedly" / never spoke. */
    @Test
    fun `a jar that is not a worker does not hang the server`() {
        // A valid jar file that exits immediately: `java -jar` on a
        // file with no Main-Class fails fast. The server must notice
        // rather than block forever on readLine().
        val junk = File("build/not-a-worker.jar")
        junk.parentFile.mkdirs()
        ZipOutputStream(junk.outputStream()).use { it.putNextEntry(ZipEntry("nothing.txt")) }

        val worker = ForgeWorker(config(junk.path, null))
        val result = worker.probe(timeoutSeconds = 20)
        assertTrue(result is ForgeWorker.Result.Unreachable, "got $result")
        assertEquals("unreachable", worker.state())
    }

    /** F-0241-F (C5) -- why the worker can't be used is in the log, with what it wrote as it went. */
    @Test
    fun `a probe that fails says why in the log`() {
        val logger = LoggerFactory.getLogger(ForgeWorker::class.java) as Logger
        val appender = ListAppender<ILoggingEvent>().also { it.start() }
        logger.addAppender(appender)
        try {
            val junk = File("build/not-a-worker-either.jar")
            junk.parentFile.mkdirs()
            ZipOutputStream(junk.outputStream()).use { it.putNextEntry(ZipEntry("nothing.txt")) }
            ForgeWorker(config(junk.path, null)).probe(timeoutSeconds = 20)
            ForgeWorker(config("/no/such/worker.jar", null)).probe()
            ForgeWorker(config(null, null)).probe()
        } finally {
            logger.detachAppender(appender)
        }
        val warned = appender.list.filter { it.level == Level.WARN }.map { it.formattedMessage }
        assertEquals(2, warned.size, "none for a server with no worker set: $warned")
        assertTrue(warned[0].contains("worker exited (code 1) before handshake"), warned[0])
        assertTrue(warned[0].contains("stderr tail: Error: "), "java's own words: ${warned[0]}")
        assertTrue(warned[1].contains("no file at /no/such/worker.jar"), warned[1])
    }

    // --- failures that need the real worker jar ---------------------

    private fun requireWorker() {
        assumeTrue(
            workerJar.isFile,
            "SKIPPED: build the worker first (cd forge-worker && mvn package)",
        )
    }

    /** P1-J — a real handshake against the real worker. */
    @Test
    fun `a real worker reports the pinned Forge commit`() {
        requireWorker()
        assumeTrue(resRoot.isDirectory, "SKIPPED: no Forge resource checkout present")

        val worker = ForgeWorker(config(workerJar.path, resRoot.path))
        val result = worker.probe()
        assertTrue(result is ForgeWorker.Result.Ready, "got $result")
        result as ForgeWorker.Result.Ready
        // The point of §1.61: the worker's OWN claim is compared, not
        // assumed equal to ours.
        assertEquals(BuildInfo.FORGE_COMMIT, result.forgeCommit)
        assertEquals("ok", worker.state())
    }

    /** §1.66 "Forge resources missing". */
    @Test
    fun `a worker without Forge data reports resources-missing, not ok`() {
        requireWorker()
        val worker = ForgeWorker(config(workerJar.path, "/no/such/res"))
        val result = worker.probe()
        assertTrue(result is ForgeWorker.Result.ResourcesMissing, "got $result")
        assertEquals("resources-missing", worker.state())
    }

    /**
     * §1.61, §1.66 "worker incompatible".
     *
     * Builds a worker jar whose declared commit differs by one
     * character. This is the scenario §1.61 names: a jar built
     * against another checkout is otherwise indistinguishable from a
     * current one, and must not silently become the production
     * build.
     */
    @Test
    fun `a worker built against another Forge commit is refused`() {
        requireWorker()
        val tampered = File("build/worker-wrong-commit.jar")
        rewriteWorkerInfo(workerJar, tampered, BuildInfo.FORGE_COMMIT.dropLast(1) + "0")

        val worker = ForgeWorker(config(tampered.path, resRoot.path))
        val result = worker.probe()
        assertTrue(result is ForgeWorker.Result.Incompatible, "got $result")
        assertEquals("incompatible", worker.state())
        // The detail must name what is wrong; "incompatible" alone
        // sends an operator reading source code.
        assertTrue((result as ForgeWorker.Result.Incompatible).detail.contains("commit"))
    }

    /** §1.66 "protocol mismatch", same mechanism. */
    @Test
    fun `a worker speaking another protocol version is refused`() {
        requireWorker()
        val tampered = File("build/worker-wrong-protocol.jar")
        rewriteWorkerInfo(workerJar, tampered, BuildInfo.FORGE_COMMIT, protocol = 99)

        val worker = ForgeWorker(config(tampered.path, resRoot.path))
        val result = worker.probe()
        assertTrue(result is ForgeWorker.Result.Incompatible, "got $result")
        assertTrue((result as ForgeWorker.Result.Incompatible).detail.contains("protocol"))
    }

    /** Readiness must surface the worker state, not invent one. */
    @Test
    fun `readiness degrades when the worker is incompatible`() {
        requireWorker()
        val tampered = File("build/worker-wrong-commit.jar")
        rewriteWorkerInfo(workerJar, tampered, BuildInfo.FORGE_COMMIT.dropLast(1) + "0")

        val config = config(tampered.path, resRoot.path)
        val worker = ForgeWorker(config).also { it.probe() }
        val readiness = HealthChecks(config, null, worker).readiness()

        assertEquals("incompatible", readiness.checks["forgeWorker"])
        assertEquals("degraded", readiness.status)
    }

    /** Copy the jar, replacing the single properties entry. */
    private fun rewriteWorkerInfo(
        source: File,
        destination: File,
        commit: String,
        protocol: Int = BuildInfo.PROTOCOL_VERSION,
    ) {
        destination.parentFile.mkdirs()
        ZipFile(source).use { zip ->
            ZipOutputStream(destination.outputStream()).use { out ->
                for (entry in zip.entries()) {
                    if (entry.isDirectory) continue
                    out.putNextEntry(ZipEntry(entry.name))
                    if (entry.name == "worker-info.properties") {
                        out.write(
                            """
                            worker.version=0.1.0
                            protocol.version=$protocol
                            forge.commit=$commit
                            forge.release=${BuildInfo.FORGE_RELEASE}
                            """.trimIndent().toByteArray(),
                        )
                    } else {
                        zip.getInputStream(entry).use { it.copyTo(out) }
                    }
                    out.closeEntry()
                }
            }
        }
    }

    @Test
    fun `a worker that stops half way through a line is given up in time`() {
        // Compiled here with the JDK's own compiler; it ends by itself, so nothing is left running.
        val dir = File("build/half-a-line").apply { mkdirs() }
        val source = File(dir, "Half.java")
        source.writeText(
            "public class Half { public static void main(String[] a) throws Exception { " +
                "System.out.print(1); System.out.flush(); Thread.sleep(20000); } }",
        )
        assertEquals(0, ToolProvider.getSystemJavaCompiler().run(null, null, null, "-d", dir.path, source.path))
        val jar = File(dir, "half.jar")
        ZipOutputStream(jar.outputStream()).use {
            it.putNextEntry(ZipEntry("META-INF/MANIFEST.MF"))
            it.write("Manifest-Version: 1.0\nMain-Class: Half\n".toByteArray())
            it.putNextEntry(ZipEntry("Half.class"))
            it.write(File(dir, "Half.class").readBytes())
        }
        val probe = CompletableFuture.supplyAsync { ForgeWorker(config(jar.path, null)).probe(timeoutSeconds = 3) }
        val result = probe.get(15, TimeUnit.SECONDS)
        assertEquals(ForgeWorker.Result.Unreachable("no WORKER_READY within 3s"), result)
    }
}
