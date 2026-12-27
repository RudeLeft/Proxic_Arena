package net.barnflix.proxic.admin.update

import com.sun.net.httpserver.HttpServer
import kotlinx.coroutines.runBlocking
import net.barnflix.proxic.auth.mail.Delivery
import net.barnflix.proxic.auth.mail.InlineImage
import net.barnflix.proxic.auth.mail.Mailer
import net.barnflix.proxic.match.live.waitForGames
import net.barnflix.proxic.room.Room
import net.barnflix.proxic.room.RoomMember
import net.barnflix.proxic.room.RoomStatus
import java.net.InetSocketAddress
import java.time.Duration
import java.time.Instant
import java.util.UUID
import java.util.concurrent.CompletableFuture
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertIs
import kotlin.test.assertNull
import kotlin.test.assertTrue

/**
 * Spec 0146 — "Update coming", without a database: the release check
 * (newer / same / older / GitHub unreachable, and what it reads), the hold
 * (automatic, by hand, cancelled for one release, the stop), the hold's
 * lock against a room or game half-made, "safe" (games AND rooms), the
 * email once, and the stop-time wait with a short cap.
 */
class UpdateComingTest {
    private fun release(
        tag: String,
        draft: Boolean = false,
        prerelease: Boolean = false,
    ) = """{"tag_name":"$tag","name":"Proxic Arena $tag","draft":$draft,"prerelease":$prerelease}"""

    // --- reading GitHub's answer -------------------------------------------

    @Test
    fun `a release is read from its tag, and drafts, pre-releases and nonsense are not releases`() {
        assertEquals("1.83.0", releaseVersion(release("v1.83.0")))
        assertEquals("1.83.0", releaseVersion(release("1.83.0")))
        assertNull(releaseVersion(release("v1.83.0", draft = true)))
        assertNull(releaseVersion(release("v1.83.0", prerelease = true)))
        assertNull(releaseVersion(release("nightly")))
        assertNull(releaseVersion("not json"))
        assertNull(releaseVersion("""{"message":"Not Found"}"""))
    }

    @Test
    fun `newer is by number, not by text`() {
        assertTrue(isNewer("1.83.0", "1.82.1"))
        assertTrue(isNewer("1.10.0", "1.9.9"))
        assertTrue(isNewer("2.0.0", "1.99.99"))
        assertFalse(isNewer("1.82.1", "1.82.1"))
        assertFalse(isNewer("1.82.0", "1.82.1"))
        assertFalse(isNewer("1.9.0", "1.10.0"))
        assertFalse(isNewer("garbage", "1.0.0"))
        assertFalse(isNewer("1.0.1", "dev"))
    }

    // --- the check turns the automatic hold on and off -----------------------

    @Test
    fun `a newer release holds, the same or an older one does not, and no answer changes nothing`() {
        val hold = UpdateWaiting()
        var answer: ReleaseAnswer = ReleaseAnswer.Latest("1.82.1")
        val check = ReleaseCheck("1.82.1", hold, { answer })

        assertFalse(check.checkOnce(), "the same version")
        assertFalse(hold.on)

        answer = ReleaseAnswer.Latest("1.81.0")
        assertFalse(check.checkOnce(), "an older version")
        assertFalse(hold.on)

        answer = ReleaseAnswer.Latest("1.83.0")
        assertTrue(check.checkOnce(), "a newer version")
        assertTrue(hold.on)
        assertEquals("1.83.0", hold.release)

        // GitHub unreachable, or unchanged: the hold stays as it was.
        answer = ReleaseAnswer.Failed("GitHub could not be reached")
        assertFalse(check.checkOnce())
        assertTrue(hold.on)
        answer = ReleaseAnswer.Unchanged
        assertFalse(check.checkOnce())
        assertTrue(hold.on)

        // The release was withdrawn (the newest is this server's again): no hold.
        answer = ReleaseAnswer.Latest("1.82.1")
        assertTrue(check.checkOnce())
        assertFalse(hold.on)
    }

    @Test
    fun `told to wait for the rate limit, it does not ask again before GitHub's reset`() {
        var now = Instant.parse("2026-12-04T12:00:00Z")
        var asked = 0
        val check =
            ReleaseCheck(
                "1.82.1",
                UpdateWaiting(),
                {
                    asked++
                    ReleaseAnswer.Failed("GitHub said to wait (HTTP 403)", now.plusSeconds(600))
                },
                clock = { now },
            )
        check.checkOnce()
        check.checkOnce()
        assertEquals(1, asked, "asked again inside the rate-limit window")
        now = now.plusSeconds(601)
        check.checkOnce()
        assertEquals(2, asked)
    }

    // --- the real HTTP ask, against a local stand-in for GitHub ----------------

    @Test
    fun `the ask sends nothing about the server, keeps the ETag, and reads 304 and the rate limit`() {
        val seen = CopyOnWriteArrayList<Map<String, String>>()
        val replies =
            ArrayDeque(
                listOf<(com.sun.net.httpserver.HttpExchange) -> Unit>(
                    { ex ->
                        ex.responseHeaders.add("ETag", "\"abc\"")
                        val body = release("v1.83.0").toByteArray()
                        ex.sendResponseHeaders(200, body.size.toLong())
                        ex.responseBody.use { it.write(body) }
                    },
                    { ex -> ex.sendResponseHeaders(304, -1) },
                    { ex ->
                        ex.responseHeaders.add("x-ratelimit-reset", "1900000000")
                        ex.sendResponseHeaders(403, -1)
                    },
                ),
            )
        val server = HttpServer.create(InetSocketAddress("127.0.0.1", 0), 0)
        server.createContext("/repos/RudeLeft/Proxic_Arena/releases/latest") { ex ->
            seen += ex.requestHeaders.mapValues { it.value.joinToString(",") }.mapKeys { it.key.lowercase() }
            replies.removeFirst()(ex)
            ex.close()
        }
        server.start()
        try {
            val url = "http://127.0.0.1:${server.address.port}/repos/RudeLeft/Proxic_Arena/releases/latest"
            val github = GitHubReleases(url)
            assertEquals(ReleaseAnswer.Latest("1.83.0"), github.ask())
            assertEquals(ReleaseAnswer.Unchanged, github.ask())
            val limited = assertIs<ReleaseAnswer.Failed>(github.ask())
            assertEquals(Instant.ofEpochSecond(1_900_000_000), limited.quietUntil)

            assertEquals("proxic-arena-release-check", seen[0]["user-agent"])
            assertNull(seen[0]["if-none-match"], "the first ask has no ETag yet")
            assertEquals("\"abc\"", seen[1]["if-none-match"])
            // Nothing that names the server, a player or an account.
            for (headers in seen) {
                assertFalse(headers.keys.any { it in setOf("cookie", "authorization", "referer", "from") }, "$headers")
            }
        } finally {
            server.stop(0)
        }
    }

    @Test
    fun `GitHub unreachable is a quiet no-answer`() {
        // A port nothing listens on: bound, then closed.
        val port = java.net.ServerSocket(0).use { it.localPort }
        val answer = GitHubReleases("http://127.0.0.1:$port/releases/latest").ask()
        assertIs<ReleaseAnswer.Failed>(answer)
    }

    // --- the hold ----------------------------------------------------------------

    @Test
    fun `switched off by hand, the automatic hold is cancelled for that release only`() =
        runBlocking {
            val told = mutableListOf<Boolean>()
            val hold = UpdateWaiting()
            hold.onChange { told += it }

            hold.releaseFound("1.83.0")
            assertTrue(hold.on)
            assertTrue(hold.set(false), "the cancel changed nothing")
            assertFalse(hold.on)
            assertTrue(hold.cancelled)
            // The next check finds the same release: still cancelled.
            assertFalse(hold.releaseFound("1.83.0"))
            assertFalse(hold.on)
            // A newer one holds again.
            hold.releaseFound("1.84.0")
            assertTrue(hold.on)
            assertFalse(hold.cancelled)
            assertEquals(listOf(true, false, true), told)

            // A hold by hand, with no release.
            val manual = UpdateWaiting()
            assertTrue(manual.set(true))
            assertTrue(manual.on && manual.manual)
            assertFalse(manual.set(true), "the same switch twice is no change")
            assertTrue(manual.set(false))
            assertFalse(manual.on)

            // The stop holds whatever the switch says.
            val stopping = UpdateWaiting()
            stopping.serverStopping()
            stopping.set(false)
            assertTrue(stopping.on)
        }

    @Test
    fun `a room with no game has 10 minutes from when the hold first saw it`() =
        runBlocking {
            var now = Instant.parse("2026-12-04T12:00:00Z")
            val hold = UpdateWaiting(clock = { now })
            val early = UUID.randomUUID()
            val late = UUID.randomUUID()
            assertNull(hold.roomClosesAt(early), "no hold, no close")

            hold.set(true)
            assertEquals(now.plus(Duration.ofMinutes(10)), hold.roomClosesAt(early))
            now = now.plusSeconds(240)
            // Seen again later: the same deadline. A room back from a game now: its own 10 minutes.
            assertEquals(Instant.parse("2026-12-04T12:10:00Z"), hold.roomClosesAt(early))
            assertEquals(Instant.parse("2026-12-04T12:14:00Z"), hold.roomClosesAt(late))

            // Off and on again: every room starts its 10 minutes again.
            hold.set(false)
            assertNull(hold.roomClosesAt(early))
            hold.set(true)
            assertEquals(Instant.parse("2026-12-04T12:14:00Z"), hold.roomClosesAt(early))
        }

    @Test
    fun `the hold cannot switch on while a room or game is half made`() {
        val hold = UpdateWaiting()
        val inside = CountDownLatch(1)
        val finish = CountDownLatch(1)
        val making =
            CompletableFuture.supplyAsync {
                hold.admitting {
                    val held = hold.held
                    inside.countDown()
                    finish.await(10, TimeUnit.SECONDS)
                    held
                }
            }
        assertTrue(inside.await(10, TimeUnit.SECONDS))
        val switching = CompletableFuture.supplyAsync { runBlocking { hold.set(true) } }
        Thread.sleep(300)
        assertFalse(switching.isDone, "the hold switched on while a room was being made")
        finish.countDown()
        assertFalse(making.get(10, TimeUnit.SECONDS), "the room was made before the hold")
        assertTrue(switching.get(10, TimeUnit.SECONDS))
        assertTrue(hold.admitting { hold.held }, "after the switch, nothing is admitted")
    }

    // --- safe, and the email ---------------------------------------------------------

    private fun room(status: RoomStatus = RoomStatus.OPEN): Room {
        val host = UUID.randomUUID()
        return Room(
            roomId = UUID.randomUUID(),
            hostUserId = host,
            presetId = "OPEN_FORMAT_1V1",
            desiredPlayerCount = 2,
            status = status,
            revision = 1,
            members = listOf(RoomMember(host, "RudeLeft", 1, null, null, false, true)),
            lastActivityAt = Instant.now(),
        )
    }

    private class Outbox : Mailer {
        val sent = CopyOnWriteArrayList<Pair<String, String>>()
        val pages = CopyOnWriteArrayList<String>()

        override fun send(
            to: String,
            subject: String,
            text: String,
            html: String,
            images: List<InlineImage>,
        ): Delivery {
            sent += to to subject
            pages += html
            return Delivery.Sent
        }
    }

    @Test
    fun `safe is no games and no rooms, and the administrators are told once per release`() =
        runBlocking {
            val hold = UpdateWaiting()
            var games = listOf(RunningGameView("m1", "RudeLeft vs Pat", 9))
            var rooms = listOf(room(RoomStatus.IN_MATCH), room())
            var mailReady = true
            val outbox = Outbox()
            val desk =
                UpdateDesk(
                    hold,
                    runningGames = { games },
                    activeRooms = { rooms },
                    adminAddresses = { listOf("owner@example.com", "second@example.com") },
                    mailer = outbox,
                    mailReady = { mailReady },
                    publicOrigin = "https://arena.example",
                )
            hold.releaseFound("1.83.0")

            var view = desk.view()
            assertFalse(view.safe)
            assertEquals("1.83.0", view.release)
            assertEquals(1, view.games.size)
            assertEquals(1, view.rooms.size, "the room with no game")
            assertEquals(2, view.roomsOpen)
            assertFalse(desk.tellIfSafe(), "told while a game is running")

            games = emptyList()
            rooms = listOf(room())
            assertFalse(desk.safe(), "a room is still open")
            assertFalse(desk.tellIfSafe())

            rooms = emptyList()
            mailReady = false
            assertTrue(desk.safe())
            assertFalse(desk.tellIfSafe(), "sent with no email account")
            assertEquals(0, outbox.sent.size)

            mailReady = true
            assertTrue(desk.tellIfSafe())
            assertFalse(desk.tellIfSafe(), "told twice")
            view = desk.view()
            assertTrue(view.safe)
            assertEquals(listOf("owner@example.com", "second@example.com"), outbox.sent.map { it.first })
            assertTrue(outbox.sent.all { it.second.contains("1.83.0") })
            assertTrue(outbox.pages.all { "Proxic Arena &middot; arena.example" in it }, "in the one look")

            // The next release is told again; a cancelled one is not.
            hold.releaseFound("1.84.0")
            hold.set(false)
            assertFalse(desk.tellIfSafe(), "told about a release the owner cancelled")
            hold.releaseFound("1.85.0")
            assertTrue(desk.tellIfSafe())
            assertEquals(4, outbox.sent.size)
        }

    @Test
    fun `a hold by hand never emails, with no release to name`() =
        runBlocking {
            val hold = UpdateWaiting()
            val outbox = Outbox()
            val desk =
                UpdateDesk(
                    hold,
                    adminAddresses = { listOf("owner@example.com") },
                    mailer = outbox,
                    mailReady = { true },
                )
            hold.set(true)
            assertTrue(desk.safe())
            assertFalse(desk.tellIfSafe())
            assertEquals(0, outbox.sent.size)
        }

    // --- the safety net's wait -----------------------------------------------------------

    @Test
    fun `the stop waits until the games end, and no longer than its cap`() {
        var games = 2
        var polls = 0
        val ended =
            waitForGames({ games }, Duration.ofSeconds(5), pollMillis = 10, sleep = {
                Thread.sleep(it)
                if (++polls == 3) games = 0
            })
        assertTrue(ended)
        assertEquals(3, polls)

        val started = System.nanoTime()
        val capped = waitForGames({ 1 }, Duration.ofMillis(300), pollMillis = 20)
        val took = Duration.ofNanos(System.nanoTime() - started)
        assertFalse(capped, "a game that never ends ended")
        assertTrue(took >= Duration.ofMillis(300) && took < Duration.ofSeconds(5), "took $took")

        assertTrue(waitForGames({ 0 }, Duration.ZERO), "no games: no wait")
    }

    @Test
    fun `an email that reached nobody is tried again, a few times`() {
        val hold = UpdateWaiting()
        var works = false
        var asked = 0
        val desk =
            UpdateDesk(
                hold,
                adminAddresses = { listOf("owner@example.com") },
                mailer = { _, _, _, _, _ ->
                    asked++
                    if (works) Delivery.Sent else Delivery.Failed("The email server refused the message.")
                },
                mailReady = { true },
            )
        runBlocking { hold.releaseFound("1.83.0") }
        assertFalse(desk.tellIfSafe(), "nobody was told")
        works = true
        assertTrue(desk.tellIfSafe(), "told the next minute")
        assertFalse(desk.tellIfSafe(), "and once")

        works = false
        asked = 0
        runBlocking { hold.releaseFound("1.84.0") }
        repeat(20) { assertFalse(desk.tellIfSafe()) }
        assertEquals(5, asked, "not for ever")
    }
}
