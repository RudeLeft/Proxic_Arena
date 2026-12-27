package net.barnflix.proxic.deck.pack

import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.auth.accounts.Accounts
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.auth.signin.CSRF_COOKIE
import net.barnflix.proxic.auth.signin.CSRF_HEADER
import net.barnflix.proxic.auth.signin.SESSION_COOKIE
import net.barnflix.proxic.base.Database
import net.barnflix.proxic.base.linkFolder
import net.barnflix.proxic.createUser
import net.barnflix.proxic.module
import net.barnflix.proxic.signInBody
import net.barnflix.proxic.start.ServerConfig
import net.barnflix.proxic.web.RawServer
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.slf4j.LoggerFactory
import org.testcontainers.DockerClientFactory
import java.io.ByteArrayOutputStream
import java.io.File
import java.net.Socket
import java.nio.file.Files
import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.time.ZoneOffset
import java.util.Random
import java.util.UUID
import java.util.concurrent.TimeUnit
import java.util.zip.Deflater
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream
import kotlin.test.AfterTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/** Spec 0246 -- the daily check clears what a killed server left of a send, and never a send in progress. */
class UploadCleanupTest {
    private val root = Files.createTempDirectory("upload-cleanup").toFile()
    private val now: Instant = Instant.now()
    private var container: FreshDatabase? = null

    @AfterTest
    fun stop() {
        container?.stop()
    }

    private fun file(
        path: String,
        hours: Long,
    ) = File(root, path).apply {
        parentFile.mkdirs()
        writeText("half a deck")
        assertTrue(setLastModified(now.minus(Duration.ofHours(hours)).toEpochMilli()))
    }

    private fun folderIsOld(path: String) =
        File(root, path).setLastModified(now.minus(Duration.ofHours(30)).toEpochMilli())

    private fun cleanup(at: Instant = now) = UploadCleanup(root, Clock.fixed(at, ZoneOffset.UTC))

    @Test
    fun `what nothing has written to for a day goes, from the two folders and the half-written pictures only`() {
        val sha = "ab".repeat(32)
        val picture = "art/original/ab/$sha.jpg"
        val gone =
            listOf(
                file("temp/uploads/upload-${UUID.randomUUID()}.zip", 25),
                file("temp/deck-imports/${UUID.randomUUID()}/deck/one.png", 25),
                file("$picture.${UUID.randomUUID()}.part", 25),
                file("art/display/ab/$sha.webp.${UUID.randomUUID()}.part", 25),
                file("art/zoom/ab/$sha.jpg.part", 400),
            )
        val stays =
            listOf(
                file("temp/uploads/upload-${UUID.randomUUID()}.zip", 23),
                file("temp/deck-imports/new/deck/one.png", 23),
                file(picture, 4000),
                file("art/display/ab/$sha.webp", 4000),
                file("art/original/ab/$sha.jpg.${UUID.randomUUID()}.part", 23),
                // Not the server's names, or not its folders.
                file("art/original/ab/notes.part", 4000),
                file("art/original/other/$sha.jpg.${UUID.randomUUID()}.part", 4000),
                file("art/retired/ab/$sha.jpg.${UUID.randomUUID()}.part", 4000),
                file("temp/elsewhere/old.zip", 4000),
                file("match-records/${UUID.randomUUID()}.jsonl.gz", 4000),
            )
        listOf("temp/deck-imports", "temp/uploads").forEach { top ->
            File(root, top).walk().filter { it.isDirectory }.forEach { folderIsOld(it.relativeTo(root).path) }
        }

        assertEquals(UploadCleanupReport(uploads = 2, pictures = 3), cleanup().run())
        assertEquals(emptyList(), gone.filter { it.exists() })
        assertEquals(emptyList(), stays.filterNot { it.exists() })
        assertEquals(UploadCleanupReport(0, 0), cleanup().run(), "nothing left to do")
    }

    @Test
    fun `spec 0279 -- the proxy sheets' pictures and PDFs a day old go, today's stay`() {
        val gone =
            listOf(
                file("temp/print-png/${UUID.randomUUID()}-0.png", 25),
                file("temp/print-pdf/${UUID.randomUUID()}.pdf", 25),
            )
        val stays =
            listOf(
                file("temp/print-png/${UUID.randomUUID()}-1.png", 23),
                file("temp/print-pdf/${UUID.randomUUID()}.pdf", 1),
            )
        assertEquals(UploadCleanupReport(uploads = 0, pictures = 0, prints = 2), cleanup().run())
        assertEquals(emptyList(), gone.filter { it.exists() })
        assertEquals(emptyList(), stays.filterNot { it.exists() })
    }

    @Test
    fun `an unpacking folder is as old as the newest thing in it`() {
        file("temp/deck-imports/one/deck/first.png", 30)
        val newest = file("temp/deck-imports/one/deck/last.png", 2)
        listOf("temp/deck-imports/one/deck", "temp/deck-imports/one").forEach(::folderIsOld)
        assertEquals(0, cleanup().run().uploads)
        assertTrue(newest.exists())
        assertEquals(1, cleanup(now.plus(Duration.ofHours(23))).run().uploads)
    }

    @Test
    fun `a link out of the folder is not followed, and stops nothing else`() {
        val elsewhere = Files.createTempDirectory("elsewhere").toFile()
        val precious = File(elsewhere, "precious.zip").apply { writeText("a deck") }
        precious.setLastModified(0)
        val old = file("temp/deck-imports/old/in.txt", 30)
        folderIsOld("temp/deck-imports/old")
        linkFolder(File(root, "temp/uploads"), elsewhere)
        linkFolder(File(root, "temp/deck-imports/away"), elsewhere)
        assertEquals(1, cleanup().run().uploads)
        assertTrue(precious.exists() && !old.exists())
    }

    /** Off at the usual time makes no difference: it counts from the start, not from an hour of the day. */
    @Test
    fun `the check runs soon after every start and then daily`() {
        assertTrue(UploadCleanupSchedule.FIRST_RUN_MINUTES in 1..60)
        val old = file("temp/uploads/upload-${UUID.randomUUID()}.zip", 100)
        val schedule = UploadCleanupSchedule(cleanup(), LoggerFactory.getLogger(javaClass), firstMinutes = 0)
        schedule.start()
        try {
            val until = System.nanoTime() + TimeUnit.SECONDS.toNanos(20)
            while (old.exists() && System.nanoTime() < until) Thread.sleep(20)
            assertTrue(!old.exists(), "the first run after a start cleared it")
        } finally {
            schedule.stop()
        }
    }

    /**
     * A real send over a real connection, so slow that it lasts longer than
     * the age the check goes by (here [SHORT], a day on the live server),
     * with the check running all along: the send arrives whole.
     */
    @Test
    fun `a slow send is never touched while the check runs`() {
        assumeTrue(
            runCatching { DockerClientFactory.instance().isDockerAvailable }.getOrDefault(false),
            "SKIPPED: Docker is not available (ADR 0001)",
        )
        container = TestPostgres.fresh()
        val config =
            ServerConfig(
                host = "127.0.0.1",
                port = 0,
                databaseUrl = container!!.jdbcUrl,
                forgeWorkerJar = null,
                dataRoot = root.path,
                secureCookies = false,
                sessionSecretValue = "test-only-session-secret-0123456789abcdef",
                databasePasswordValue = container!!.password,
                databaseUserValue = container!!.username,
            )
        Database.connect(config)!!.use {
            Accounts(it.dataSource()).createUser("Pat", PASSWORD, Role.PLAYER)
        }
        RawServer(module = { module(config) }).use { server ->
            val json = mapOf("Content-Type" to "application/json")
            val signedIn = server.ask("/api/auth/login", "POST", json, signInBody("Pat", PASSWORD))
            val cookies = signedIn.headers.filter { it.startsWith("Set-Cookie:", true) }.joinToString()
            val cookie = { name: String -> cookies.substringAfter("$name=").substringBefore(';') }

            val head =
                "--cut\r\nContent-Disposition: form-data; name=\"file\"; filename=\"slow.zip\"\r\n" +
                    "Content-Type: application/zip\r\n\r\n"
            val body = head.toByteArray() + slowPackage() + "\r\n--cut--\r\n".toByteArray()
            val check = UploadCleanup(root, idle = SHORT)
            val left = file("temp/uploads/upload-${UUID.randomUUID()}.zip", 100)
            var seen = 0
            Socket("127.0.0.1", server.port).use { socket ->
                socket.soTimeout = 60_000
                val out = socket.getOutputStream()
                out.write(
                    (
                        "POST /api/decks/import HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n" +
                            "Cookie: $SESSION_COOKIE=${cookie(
                                SESSION_COOKIE,
                            )}; $CSRF_COOKIE=${cookie(CSRF_COOKIE)}\r\n" +
                            "$CSRF_HEADER: ${cookie(CSRF_COOKIE)}\r\n" +
                            "Content-Type: multipart/form-data; boundary=cut\r\nContent-Length: ${body.size}\r\n\r\n"
                    ).toByteArray(),
                )
                val step = body.size / STEPS + 1
                for (from in body.indices step step) {
                    out.write(body, from, minOf(step, body.size - from))
                    out.flush()
                    Thread.sleep(SHORT.toMillis() / 5)
                    // Windows does not delete an open file: a closed one written to at the same moment shows
                    // there too what the check makes of it.
                    val coming = File(root, "temp/uploads").listFiles().orEmpty().firstOrNull { it.name != left.name }
                    val twin = File(root, "temp/deck-imports/twin").apply { parentFile.mkdirs() }
                    twin.writeText("x")
                    coming?.let { twin.setLastModified(it.lastModified()) }
                    check.run { throw it }
                    assertTrue(twin.exists(), "the check would take a send in progress")
                    if (coming?.exists() == true) seen++
                }
                val answer = socket.getInputStream().readBytes().toString(Charsets.UTF_8)
                // Opened and read to its end (a zip's table of contents), and refused for its 40 cards alone.
                assertTrue(answer.contains("DECK_NOT_LEGAL"), answer.take(2_000))
            }
            assertTrue(seen > STEPS / 2, "the half-sent file was there to be taken: seen $seen times")
            assertTrue(!left.exists(), "and the check did clear the old one beside it")
            assertEquals(emptyList(), File(root, "temp/uploads").list().orEmpty().toList(), "the send cleared its own")
        }
    }

    private fun slowPackage(): ByteArray {
        val bytes = ByteArrayOutputStream()
        ZipOutputStream(bytes).use { zip ->
            zip.setLevel(Deflater.NO_COMPRESSION)
            zip.putNextEntry(ZipEntry("Slow.txt"))
            zip.write("// Slow\n\n40 Forest\n".toByteArray())
            zip.closeEntry()
            zip.putNextEntry(ZipEntry("real_cards/Picture.webp"))
            zip.write(ByteArray(8 * 1024 * 1024).also { Random(246L).nextBytes(it) })
            zip.closeEntry()
        }
        return bytes.toByteArray()
    }

    private companion object {
        const val PASSWORD = "a perfectly fine passphrase"
        const val STEPS = 20

        /** The whole send takes about four times this. */
        val SHORT: Duration = Duration.ofSeconds(2)
    }
}
