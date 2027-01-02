package net.barnflix.proxic.cards

import com.sun.net.httpserver.HttpServer
import io.ktor.serialization.kotlinx.json.json
import io.ktor.server.application.ApplicationCallPipeline
import io.ktor.server.application.call
import io.ktor.server.application.install
import io.ktor.server.plugins.contentnegotiation.ContentNegotiation
import io.ktor.server.response.respondText
import io.ktor.server.routing.get
import io.ktor.server.routing.route
import io.ktor.server.routing.routing
import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.auth.accounts.AccountStatus
import net.barnflix.proxic.auth.accounts.Principal
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.auth.accounts.User
import net.barnflix.proxic.auth.signin.SIGNED_IN
import net.barnflix.proxic.base.FailingDataSource
import net.barnflix.proxic.deck.pictures.ArtStore
import net.barnflix.proxic.web.RawServer
import net.barnflix.proxic.web.onSlowThreads
import java.io.File
import java.net.InetSocketAddress
import java.time.Duration
import java.time.Instant
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger
import javax.sql.DataSource
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertIs
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

/**
 * (AGENTS CARD-002, CARD-003) the picture copy, against
 * a stand-in picture server and a real PostgreSQL: each printing fetched once,
 * the downloads gone, a 429 waits, Stop and Resume, the disk floor, a
 * changed picture and new printings (a top-up), "No picture", and a first
 * look. The pictures are made by a stand-in (the real cwebp's are
 * PictureMakerTest's).
 */
class PictureCopyTest {
    private var database: FreshDatabase? = null
    private lateinit var dataSource: DataSource
    private val pictures = PictureStandIn()
    private val root = File("build/test-picture-copy/" + UUID.randomUUID())
    private var now = Instant.parse("2026-12-23T12:00:00Z")
    private var free = 200_000_000_000L
    private val slept = CopyOnWriteArrayList<Duration>()
    private val made = AtomicInteger()

    /** Called inside each making, with the PNG's printing: a test may stop the copy there. */
    @Volatile private var whileMaking: (String) -> Unit = {}

    @BeforeTest
    fun start() {
        database = TestPostgres.fresh()
        dataSource =
            database!!.dataSource()
        loadList(PRINTINGS)
    }

    @AfterTest
    fun stop() {
        pictures.close()
        database?.stop()
        root.deleteRecursively()
    }

    private val store by lazy { PictureCopyStore(dataSource) }

    /** The test card file's first [count] printings as the live list, each picture at the stand-in. */
    private fun loadList(count: Int) {
        val cards = CardListStore(dataSource)
        val rows =
            CardFixtures.cards
                .map(CardRow::from)
                .filter { it.imagePng != null }
                .take(count)
        cards.load(1, rows.asSequence())
        sql(
            """
            UPDATE card_list_state SET live_slot = 1, scryfall_date = '2026-12-21T09:00:00Z';
            UPDATE card_printing SET image_status = 'highres_scan', card_faces = '[]',
                image_png = '${pictures.url}/png/' || id || '.png?1',
                image_art_crop = '${pictures.url}/crop/' || id || '.jpg?1'
            """.trimIndent(),
        )
    }

    private fun copy(
        downloads: Int = 4,
        floor: Long = 50_000_000_000L,
        from: PictureCopyStore = store,
    ) = PictureCopy(
        PictureParts(
            store = from,
            scryfall =
                Scryfall(
                    api = pictures.url,
                    userAgent = "ProxicArena/test",
                    gate = ScryfallGate(clock = { now }, sleep = { slept += it }),
                ),
            maker = standInMaker(),
            artStore = ArtStore(root),
            temp = File(root, "temp/picture-copy"),
        ),
        floorBytes = floor,
        freeBytes = { free },
        clock = { now },
        downloads = downloads,
        conversions = 2,
    )

    /** Writes three small files whose bytes name the printing, so each picture is its own. */
    private fun standInMaker() =
        PictureMaker { png, crop, folder ->
            whileMaking(
                png.parentFile.name
                    .substringBefore("-fill")
                    .substringBefore("-look"),
            )
            made.incrementAndGet()
            folder.mkdirs()
            val body = png.readBytes()

            fun write(
                name: String,
                tag: String,
            ) = File(folder, "${png.nameWithoutExtension}.$name").apply { writeBytes(WEBP + tag.toByteArray() + body) }
            FacePictures(
                write("full.webp", "full"),
                write("table.webp", "table"),
                crop?.let { c ->
                    File(folder, "${png.nameWithoutExtension}.crop.webp").apply {
                        writeBytes(WEBP + c.readBytes())
                    }
                },
            )
        }

    private fun <T> query(
        query: String,
        read: (java.sql.ResultSet) -> T,
    ): T = dataSource.connection.use { c -> c.createStatement().use { s -> s.executeQuery(query).use(read) } }

    private fun sql(statements: String) =
        dataSource.connection.use { c -> c.createStatement().use { s -> s.execute(statements) } }

    private fun int(q: String) =
        query(q) {
            it.next()
            it.getInt(1)
        }

    private fun ids(where: String = "TRUE"): List<UUID> =
        query("SELECT id FROM card_printing WHERE $where ORDER BY id") {
            buildList { while (it.next()) add(it.getObject(1) as UUID) }
        }

    private fun downloadsLeft() = File(root, "temp/picture-copy").walkTopDown().count { it.isFile }

    @Test
    fun `every printing is copied once, its downloads deleted, its pictures in the store`() {
        val end = copy().runOnce()!!
        assertEquals(PRINTINGS, end.copiedNew)
        assertEquals(PRINTINGS, int("SELECT count(*) FROM card_picture"))
        assertEquals(PRINTINGS, pictures.requests("/png/"), "each PNG fetched once")
        assertEquals(PRINTINGS, pictures.requests("/crop/"), "each art crop fetched once")
        assertTrue(pictures.seen.all { it.second == "ProxicArena/test" }, "every request names Arena (CARD-002)")
        assertEquals(0, downloadsLeft(), "the PNGs and crops are deleted once the pictures are made")
        val art = ArtStore(root)
        query("SELECT full_sha256, crop_sha256 FROM card_picture") { r ->
            while (r.next()) {
                assertTrue(art.originalPath(r.getString(1)).isFile, "the close-up is an original")
                assertTrue(art.displayPath(r.getString(1)).isFile, "the table picture is its table copy")
                assertTrue(art.originalPath(r.getString(2)).isFile, "the art crop is an original")
            }
        }
        assertEquals(2 * PRINTINGS, int("SELECT count(*) FROM art_asset"), "an art_asset row per picture")
        assertNotNull(store.record.read().fillDoneAt, "nothing left: the first fill is done")

        assertEquals(0, copy().runOnce()!!.copiedNew, "a second run copies nothing")
        assertEquals(PRINTINGS, pictures.requests("/png/"), "and fetches nothing")
        val view = copy().view(now.minusSeconds(3600))
        assertEquals(PRINTINGS, view.done)
        assertEquals(PRINTINGS, view.total)
        assertTrue(view.fillDone && view.usedBytes > 0)
    }

    @Test
    fun `a 429 waits 30 seconds and tries again, and ten failures in a row pause the run`() {
        val first = ids().first()
        pictures.answer("/png/$first.png", 429)
        val end = copy(downloads = 1).runOnce()!!
        assertTrue(slept.any { it >= Duration.ofSeconds(30) }, "a 429 stops every request 30 s: $slept")
        assertEquals(PRINTINGS, end.copiedNew, "the printing was tried again and copied")

        sql("DELETE FROM card_picture; UPDATE picture_copy_state SET fill_done_at = NULL")
        ids().take(12).forEach { pictures.answer("/png/$it.png", 500) }
        val paused = copy(downloads = 1).runOnce()!!
        assertTrue(paused.paused, "ten failures in a row pause the run")
        assertEquals(now.plus(PictureCopy.PAUSE), paused.retryAt)
        assertTrue(paused.problem!!.contains("HTTP 500"), paused.problem)
        assertNull(store.record.read().fillDoneAt, "a paused fill is not done")
    }

    @Test
    fun `a printing that fails is skipped, said, and tried again an hour later`() {
        val broken = ids()[3]
        pictures.answer("/png/$broken.png", 404)
        val end = copy().runOnce()!!
        assertEquals(PRINTINGS - 1, end.copiedNew)
        assertEquals(1, end.failed)
        assertEquals("Scryfall answered with an error (HTTP 404)", end.problem)
        assertEquals(now.plus(PictureCopy.RETRY), end.retryAt)
        assertNull(store.record.read().fillDoneAt, "one printing missing: not done")
        pictures.answer("/png/$broken.png", 200)
        val again = copy().runOnce()!!
        assertEquals(1, again.copiedNew, "the next run copies only the one that failed")
        assertNotNull(store.record.read().fillDoneAt)
    }

    @Test
    fun `Stop holds across a restart and Resume carries on at the next printing`() {
        val job = copy(downloads = 1)
        val stopAt = ids()[5].toString()
        whileMaking = { if (it == stopAt) job.stop() }
        val end = job.runOnce()!!
        whileMaking = {}
        assertTrue(end.stopped)
        val copied = int("SELECT count(*) FROM card_picture")
        assertTrue(copied in 6..PRINTINGS - 1, "it stopped after the printings in hand: $copied")
        assertEquals("ADMIN", store.record.read().stoppedBy)
        val fetched = pictures.requests("/png/")

        // The server restarts: still stopped, nothing fetched.
        val restarted = copy(downloads = 1)
        assertTrue(restarted.runOnce()!!.stopped)
        assertEquals(fetched, pictures.requests("/png/"))
        assertEquals("ADMIN", restarted.view(now).stoppedBy)

        // Resume: the rest, and none of the copied ones again.
        store.record.resumed()
        val rest = restarted.runOnce()!!
        assertEquals(PRINTINGS - copied, rest.copiedNew)
        assertEquals(PRINTINGS, pictures.distinct("/png/"), "no printing fetched twice")
        assertEquals(fetched + rest.copiedNew, pictures.requests("/png/"))
    }

    @Test
    fun `free space under the floor stops the copy and the view says so`() {
        free = 49_600_000_000L
        val end = copy().runOnce()!!
        assertTrue(end.stopped)
        assertEquals(0, pictures.requests("/png/"), "nothing fetched under the floor")
        val record = store.record.read()
        assertEquals("DISK_FLOOR", record.stoppedBy)
        assertEquals(49_600_000_000L, record.freeAtStop)
        assertEquals(now, record.stoppedAt)
        val view = copy().view(now)
        assertEquals("DISK_FLOOR", view.stoppedBy)
        assertEquals(50_000_000_000L, view.floorBytes)

        // Space freed and Resume pressed: it carries on, and stops again if the floor is reached.
        free = 200_000_000_000L
        store.record.resumed()
        val job = copy(downloads = 1)
        val low = ids()[10].toString()
        whileMaking = { if (it == low) free = 1L }
        val again = job.runOnce()!!
        assertTrue(again.stopped)
        assertEquals("DISK_FLOOR", store.record.read().stoppedBy)
    }

    @Test
    fun `a new list's printings and replaced pictures are a top-up with its counts`() {
        copy().runOnce()
        val (changed, fresh) = ids().let { it.take(3) to it.drop(3).take(5) }
        sql(
            """
            UPDATE card_printing SET image_png = replace(image_png, '.png?1', '.png?2')
             WHERE id IN (${changed.joinToString { "'$it'" }});
            DELETE FROM card_picture WHERE printing_id IN (${fresh.joinToString { "'$it'" }});
            UPDATE card_list_state SET scryfall_date = '2026-12-22T09:00:00Z'
            """.trimIndent(),
        )
        val end = copy().runOnce()!!
        assertEquals(5, end.copiedNew)
        assertEquals(3, end.replaced)
        assertEquals(PRINTINGS + 8, pictures.requests("/png/"), "only the eight are fetched")
        val record = store.record.read()
        assertEquals("2026-12-22T09:00:00Z", record.topUpListDate)
        assertEquals(5, record.topUpNew)
        assertEquals(3, record.topUpReplaced)
        assertEquals(
            changed.size,
            int("SELECT count(*) FROM card_picture WHERE source LIKE '%.png?2'"),
            "the replaced pictures are recorded against their new date",
        )
        // A new list is not recorded before the copy has looked (stopped on the floor).
        sql("UPDATE card_list_state SET scryfall_date = '2026-12-23T09:00:00Z'")
        free = 1L
        // One picture to copy, so the copy meets the floor.
        sql("UPDATE card_printing SET image_png = replace(image_png, '.png?2', '.png?3') WHERE id = '${changed[0]}'")
        copy().runOnce()
        assertEquals("2026-12-22T09:00:00Z", store.record.read().topUpListDate, "stopped before it looked")
        free = 200_000_000_000L
        store.record.resumed()
        copy().runOnce()
        assertEquals(0, store.record.read().topUpNew)
        assertEquals(1, store.record.read().topUpReplaced)
        assertEquals("2026-12-23T09:00:00Z", store.record.read().topUpListDate)
        // A further list that brings nothing: 0 and 0, recorded once it has looked.
        sql("UPDATE card_list_state SET scryfall_date = '2026-12-24T09:00:00Z'")
        copy().runOnce()
        assertEquals(0 to 0, store.record.read().let { it.topUpNew to it.topUpReplaced })
        assertEquals("2026-12-24T09:00:00Z", store.record.read().topUpListDate)
    }

    @Test
    fun `a missing or placeholder picture is never fetched, and copied once it is real`() {
        val (missing, placeholder) = ids().let { it[0] to it[1] }
        sql(
            """
            UPDATE card_printing SET image_status = 'missing' WHERE id = '$missing';
            UPDATE card_printing SET image_status = 'placeholder' WHERE id = '$placeholder'
            """.trimIndent(),
        )
        copy().runOnce()
        assertEquals(0, pictures.requests("/png/$missing") + pictures.requests("/png/$placeholder"))
        val view = copy().view(now)
        assertEquals(2, view.noPicture)
        assertEquals(PRINTINGS - 2, view.total)
        assertEquals(view.total, view.done)
        assertIs<PictureCopy.LookResult.NoPicture>(copy().look(missing, 0))

        sql("UPDATE card_printing SET image_status = 'highres_scan' WHERE id IN ('$missing', '$placeholder')")
        assertEquals(2, copy().runOnce()!!.copiedNew, "Scryfall gave them pictures: the next run copies them")
    }

    @Test
    fun `a first look copies a printing at once, once, and a copied one at once`() {
        val id = ids().first()
        val job = copy()
        val ready = CountDownLatch(1)
        whileMaking = { ready.await(5, TimeUnit.SECONDS) }
        val pool = Executors.newFixedThreadPool(2)
        val both = List(2) { pool.submit<PictureCopy.LookResult> { job.look(id, 0) } }
        Thread.sleep(300)
        ready.countDown()
        val answers = both.map { it.get(30, TimeUnit.SECONDS) }
        pool.shutdown()
        whileMaking = {}
        answers.forEach { assertIs<PictureCopy.LookResult.Copied>(it) }
        assertEquals(1, pictures.requests("/png/$id.png"), "two looks at once fetch it once")
        assertIs<PictureCopy.LookResult.Copied>(job.look(id, 0))
        assertEquals(1, pictures.requests("/png/$id.png"), "a copied printing is never fetched again")
        assertEquals(
            "LOOK",
            query("SELECT copied_by FROM card_picture WHERE printing_id = '$id'") {
                it.next()
                it.getString(1)
            },
        )
        assertEquals(1, job.view(now.minusSeconds(60)).copiedOnLook)
        assertEquals(0, job.view(now.plusSeconds(60)).copiedOnLook, "counted since the moment asked")

        // The fill then skips it.
        job.runOnce()
        assertEquals(1, pictures.requests("/png/$id.png"))
        assertIs<PictureCopy.LookResult.NotInList>(job.look(UUID.randomUUID(), 0))
    }

    @Test
    fun `a two-faced printing with a picture per face is copied face by face`() {
        val id = ids().first()
        sql(
            """
            UPDATE card_printing SET card_faces = '[
              {"name": "Front", "image_uris": {"png": "${pictures.url}/png/front-$id.png?1", "art_crop": "${pictures.url}/crop/front-$id.jpg?1"}},
              {"name": "Back", "image_uris": {"png": "${pictures.url}/png/back-$id.png?1", "art_crop": "${pictures.url}/crop/back-$id.jpg?1"}}
            ]'::jsonb, image_png = '${pictures.url}/png/front-$id.png?1' WHERE id = '$id'
            """.trimIndent(),
        )
        copy().runOnce()
        assertEquals(2, int("SELECT count(*) FROM card_picture WHERE printing_id = '$id'"))
        assertEquals(1, pictures.requests("/png/back-$id.png"))
        val front = assertIs<PictureCopy.LookResult.Copied>(copy().look(id, 0)).face
        val back = assertIs<PictureCopy.LookResult.Copied>(copy().look(id, 1)).face
        assertFalse(front.fullSha == back.fullSha, "each face its own picture")
    }

    @Test
    fun `the faces of a printing come from its own face pictures only when it has two`() {
        val single = PictureCopyStore.facesOf("p.png", "c.jpg", "[]")
        assertEquals(listOf(FaceSource(0, "p.png", "c.jpg")), single)
        val split =
            PictureCopyStore.facesOf("p.png", "c.jpg", """[{"name":"Fire"},{"name":"Ice"}]""")
        assertEquals(listOf(FaceSource(0, "p.png", "c.jpg")), split, "a split card is one picture")
        val two =
            PictureCopyStore.facesOf(
                "f.png",
                "fc.jpg",
                """[{"image_uris":{"png":"f.png","art_crop":"fc.jpg"}},{"image_uris":{"png":"b.png"}}]""",
            )
        assertEquals(listOf(FaceSource(0, "f.png", "fc.jpg"), FaceSource(1, "b.png", null)), two)
    }

    @Test
    fun `asking for a face a printing does not have fetches nothing`() {
        val id = ids().first()
        repeat(2) { assertIs<PictureCopy.LookResult.NoPicture>(copy().look(id, 1)) }
        assertEquals(0, pictures.requests("/"))
    }

    @Test
    fun `a run the database breaks off is said, and comes back`() {
        val broken = FailingDataSource(dataSource, "ORDER BY p.id LIMIT")
        val job = copy(from = PictureCopyStore(broken))
        val end = assertNotNull(job.runOnce())
        assertEquals(1, end.failed)
        assertEquals("the copy broke off", end.problem)
        assertEquals(now.plus(PictureCopy.PAUSE), end.retryAt)
        assertEquals("the copy broke off", job.view(now).problem, "Admin is told")
        broken.failing = false
        assertEquals(PRINTINGS, job.runOnce()!!.copiedNew)
        job.close()
    }

    @Test
    fun `a run starting while Stop is being saved copies nothing`() {
        var end: PictureRunEnd? = null
        lateinit var job: PictureCopy
        val saving = FailingDataSource(dataSource, "SET stopped_by = ?") { end = job.runOnce() }
        job = copy(from = PictureCopyStore(saving))
        job.stop()
        assertTrue(assertNotNull(end).stopped)
        assertEquals(0, pictures.requests("/"))
    }

    @Test
    fun `a picture that another look has just copied is not fetched again`() {
        val id = ids().first()
        lateinit var job: PictureCopy
        var first = true
        val between =
            FailingDataSource(dataSource, "WHERE p.id = ?") {
                if (first) {
                    first = false
                    assertIs<PictureCopy.LookResult.Copied>(job.look(id, 0))
                }
            }
        job = copy(from = PictureCopyStore(between))
        assertIs<PictureCopy.LookResult.Copied>(job.look(id, 0))
        assertEquals(1, pictures.requests("/png/"))
    }

    @Test
    fun `a card's name leads to its picture, a name no card has to nothing`() {
        copy().runOnce()
        val itsPictures =
            query(
                "SELECT c.full_sha256 FROM card_printing p JOIN card_picture c ON c.printing_id = p.id " +
                    "WHERE c.face = 0 AND p.name = 'Brazen Borrower // Petty Theft'",
            ) { buildList { while (it.next()) add("/api/pictures/${it.getString(1)}") } }
        RawServer {
            install(ContentNegotiation) { json() }
            routing { route("/api") { namedPictureRoute(store) } }
        }.use { server ->
            fun named(asked: String) = server.ask("/api/card-pictures/named?name=$asked")
            val whole = named("Brazen%20Borrower%20//%20Petty%20Theft")
            assertEquals(302, whole.status)
            assertTrue(whole.header("Location") in itsPictures)
            // By either half's name, in any case: the one card they are printed on.
            assertEquals(whole.header("Location"), named("brazen%20borrower").header("Location"))
            assertEquals("${whole.header("Location")}?size=full", named("Petty%20Theft&size=full").header("Location"))
            assertEquals(listOf(404, 404, 404), listOf("No%20Card", "", "x".repeat(201)).map { named(it).status })
        }
    }

    @Test
    fun `pictures being fetched hold up no other request`() {
        val job = copy()
        val fetched = CountDownLatch(1)
        whileMaking = { fetched.await(60, TimeUnit.SECONDS) }
        val server =
            RawServer {
                routing {
                    route("/api") {
                        onSlowThreads()
                        // Each look another player's: one player's own wait for each other.
                        intercept(ApplicationCallPipeline.Plugins) {
                            val user =
                                User(UUID.randomUUID(), "pat@example.test", "Pat", Role.PLAYER, AccountStatus.ACTIVE)
                            call.attributes.put(SIGNED_IN, Principal(user, UUID.randomUUID()))
                        }
                        cardPictureRoutes(job)
                        get("/other") { call.respondText("here") }
                    }
                }
            }
        val pool = Executors.newFixedThreadPool(LOOKERS)
        server.use {
            val id = ids().first()
            val looks =
                List(LOOKERS) {
                    pool.submit<Int> { server.ask("/api/card-pictures/$id", waitMs = 60_000).status }
                }
            val until = System.nanoTime() + Duration.ofSeconds(20).toNanos()
            while (pictures.requests("/png/") == 0) check(System.nanoTime() < until) { "nobody looked" }
            Thread.sleep(500)
            assertTrue("here" in server.ask("/api/other", waitMs = 10_000).body)
            fetched.countDown()
            assertEquals(setOf(302), looks.map { it.get(60, TimeUnit.SECONDS) }.toSet())
        }
        pool.shutdownNow()
        assertEquals(1, pictures.requests("/png/"))
    }

    @Test
    fun `failures counted by several fetchers at once are all counted`() {
        val run = PictureRun(topUp = false, total = 1, startedAt = now, listDate = "")
        List(8) { kotlin.concurrent.thread { repeat(50_000) { run.failed("no") } } }.forEach { it.join() }
        assertEquals(400_000, run.failures)
    }

    companion object {
        /** More than the server's threads for slow work. */
        private const val LOOKERS = 80
        private const val PRINTINGS = 24
        private val WEBP = "RIFF\u0000\u0000\u0000\u0000WEBP".toByteArray()
    }
}

/** A stand-in for Scryfall's picture host: every request kept; answers may be forced per path. */
class PictureStandIn : AutoCloseable {
    /** Each request's path and User-Agent. */
    val seen = CopyOnWriteArrayList<Pair<String, String?>>()
    private val forced = ConcurrentHashMap<String, ArrayDeque<Int>>()
    private val always = ConcurrentHashMap<String, Int>()
    private val server = HttpServer.create(InetSocketAddress("127.0.0.1", 0), 0)
    val url: String get() = "http://127.0.0.1:${server.address.port}"

    init {
        server.executor = Executors.newFixedThreadPool(8)
        server.createContext("/") { exchange ->
            val path = exchange.requestURI.rawPath
            seen += path to exchange.requestHeaders.getFirst("User-Agent")
            val status = forced[path]?.removeFirstOrNull() ?: always[path] ?: 200
            val body = if (status == 200) "picture $path".toByteArray() else ByteArray(0)
            if (status == 429) exchange.responseHeaders.add("Retry-After", "1")
            exchange.sendResponseHeaders(status, if (body.isEmpty()) -1 else body.size.toLong())
            exchange.responseBody.use { if (body.isNotEmpty()) it.write(body) }
        }
        server.start()
    }

    /** [path] answers [status] once (429), or always (any other). */
    fun answer(
        path: String,
        status: Int,
    ) {
        if (status == 429) forced.getOrPut(path) { ArrayDeque() }.addLast(status) else always[path] = status
    }

    fun requests(prefix: String) = seen.count { it.first.startsWith(prefix) }

    fun distinct(prefix: String) =
        seen
            .map { it.first }
            .filter { it.startsWith(prefix) }
            .toSet()
            .size

    override fun close() = server.stop(0)
}
