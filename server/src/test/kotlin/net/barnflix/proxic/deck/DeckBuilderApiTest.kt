package net.barnflix.proxic.deck

import io.ktor.client.request.forms.MultiPartFormDataContent
import io.ktor.client.request.forms.formData
import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.client.statement.HttpResponse
import io.ktor.client.statement.bodyAsText
import io.ktor.client.statement.readRawBytes
import io.ktor.http.ContentType
import io.ktor.http.Headers
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import io.ktor.server.testing.ApplicationTestBuilder
import io.ktor.server.testing.testApplication
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import net.barnflix.proxic.Database
import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.ServerConfig
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.auth.Accounts
import net.barnflix.proxic.auth.CSRF_COOKIE
import net.barnflix.proxic.auth.CSRF_HEADER
import net.barnflix.proxic.auth.Role
import net.barnflix.proxic.auth.SESSION_COOKIE
import net.barnflix.proxic.createUser
import net.barnflix.proxic.emailOf
import net.barnflix.proxic.module
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.testcontainers.DockerClientFactory
import java.awt.image.BufferedImage
import java.io.ByteArrayOutputStream
import java.io.File
import java.security.MessageDigest
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream
import javax.imageio.ImageIO
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotNull
import kotlin.test.assertTrue

/**
 * Spec 0022 — a linked computer sends decks: the three Deck Builder routes,
 * with a real PostgreSQL and a real Forge worker.
 *
 * The package is built here (basics and Lightning Bolt, with generated
 * pictures) rather than taken from the real export, which is gitignored:
 * this test proves the routes, so it must run on CI (ci/expected-skips.txt).
 * Since spec 0165 the pictures are [TestWebp]'s, which the real `dwebp`
 * reads (CI installs it; this PC skips the class anyway, with no worker).
 */
class DeckBuilderApiTest {
    private val workerJar = File("../forge-worker/target/forge-worker-0.1.0.jar")
    private val resRoot = File("../spikes/forge-phase0a/forge-upstream/forge-gui/res")
    private val password = "a perfectly fine passphrase"
    private val json = Json { ignoreUnknownKeys = true }

    private var container: FreshDatabase? = null
    private lateinit var dataRoot: File

    @BeforeTest
    fun start() {
        assumeTrue(
            runCatching { DockerClientFactory.instance().isDockerAvailable }.getOrDefault(false),
            "SKIPPED: Docker is not available (ADR 0001)",
        )
        assumeTrue(workerJar.isFile, "SKIPPED: build the worker first")
        assumeTrue(resRoot.isDirectory, "SKIPPED: no Forge resource checkout")
        container = TestPostgres.fresh()
        dataRoot = File("build/test-deck-builder-${System.currentTimeMillis()}")
        Database.connect(config())!!.use { database ->
            database.migrate()
            val accounts = Accounts(database.dataSource())
            accounts.createUser("Pat", password, Role.PLAYER)
            accounts.createUser("Sam", password, Role.PLAYER)
        }
    }

    @AfterTest
    fun stop() {
        container?.stop()
        if (::dataRoot.isInitialized) dataRoot.deleteRecursively()
    }

    private fun config() =
        ServerConfig(
            host = "0.0.0.0",
            port = 0,
            databaseUrl = container!!.jdbcUrl,
            forgeWorkerJar = workerJar.path,
            dataRoot = dataRoot.path,
            forgeResRoot = resRoot.path,
            secureCookies = false,
            sessionSecretValue = "test-only-session-secret-0123456789abcdef",
            databasePasswordValue = container!!.password,
            databaseUserValue = container!!.username,
        )

    // --- a legal package, taken apart so a test can change one piece ---

    /** A solid-colour card-shaped WebP, distinct per colour (spec 0165: the only kind taken). */
    private fun picture(rgb: Int): ByteArray = TestWebp.solid(60, 84, rgb)

    /** A solid-colour card-shaped PNG, as Deck Builders before 1.4.8 sent (spec 0165: refused). */
    private fun pngPicture(rgb: Int): ByteArray {
        val image = BufferedImage(60, 84, BufferedImage.TYPE_INT_RGB)
        for (x in 0 until 60) for (y in 0 until 84) image.setRGB(x, y, rgb)
        return ByteArrayOutputStream().also { ImageIO.write(image, "png", it) }.toByteArray()
    }

    private val exportEntries: Map<String, ByteArray> by lazy {
        mapOf(
            "Builder Test.txt" to
                // By name only: a made-up set would be a printing Arena refuses.
                "// Builder Test (constructed)\n\n56 Mountain\n4 Lightning Bolt\n".toByteArray(),
            "real_cards/Mountain [CI].webp" to picture(0x8a3b2a),
            "real_cards/Lightning Bolt [CI].webp" to picture(0xd9a441),
        )
    }
    private val deckText get() = exportEntries.entries.single { it.key.endsWith(".txt") }
    private val images get() = exportEntries.filterKeys { it.endsWith(".webp") }

    // Built once: a zip records when it was made, so two builds are two packages.
    private val packageBytes by lazy { zip(exportEntries) }

    private fun zip(entries: Map<String, ByteArray>): ByteArray =
        ByteArrayOutputStream()
            .also { bytes ->
                ZipOutputStream(bytes).use { out ->
                    for ((name, content) in entries) {
                        out.putNextEntry(ZipEntry(name))
                        out.write(content)
                        out.closeEntry()
                    }
                }
            }.toByteArray()

    private fun sha256(bytes: ByteArray): String {
        val digest = MessageDigest.getInstance("SHA-256").digest(bytes)
        return digest.joinToString("") { "%02x".format(it) }
    }

    private fun withDeckText(text: String): Map<String, ByteArray> {
        val others = exportEntries - deckText.key
        return others + (deckText.key to text.toByteArray())
    }

    // --- linking, as the Account page and the Deck Builder do it ---

    private class Signed(
        val token: String,
        val csrf: String,
    ) {
        val cookies get() = "$SESSION_COOKIE=$token; $CSRF_COOKIE=$csrf"
    }

    private fun HttpResponse.cookie(name: String): String =
        headers
            .getAll(HttpHeaders.SetCookie)!!
            .first { it.startsWith("$name=") }
            .substringAfter("=")
            .substringBefore(";")

    private suspend fun HttpResponse.field(name: String): String =
        Json
            .parseToJsonElement(bodyAsText())
            .jsonObject[name]!!
            .jsonPrimitive.content

    private suspend fun ApplicationTestBuilder.signIn(username: String): Signed {
        val response =
            client.post("/api/auth/login") {
                contentType(ContentType.Application.Json)
                setBody("""{"email":"${emailOf(username)}","password":"$password"}""")
            }
        return Signed(response.cookie(SESSION_COOKIE), response.cookie(CSRF_COOKIE))
    }

    private suspend fun ApplicationTestBuilder.linkedToken(who: Signed): String {
        val code =
            client
                .post("/api/auth/device-codes") {
                    header(HttpHeaders.Cookie, who.cookies)
                    header(CSRF_HEADER, who.csrf)
                }.field("code")
        return client
            .post("/api/auth/device-link") {
                contentType(ContentType.Application.Json)
                setBody("""{"code":"$code","deviceName":"Desktop"}""")
            }.field("token")
    }

    private suspend fun ApplicationTestBuilder.send(
        token: String?,
        packageBytes: ByteArray,
        name: String? = null,
    ): HttpResponse =
        client.post("/api/deck-builder/decks") {
            token?.let { header(HttpHeaders.Authorization, "Bearer $it") }
            setBody(
                MultiPartFormDataContent(
                    formData {
                        name?.let { append("name", it) }
                        append(
                            "package",
                            packageBytes,
                            Headers.build {
                                append(HttpHeaders.ContentType, "application/zip")
                                append(HttpHeaders.ContentDisposition, "filename=\"deck.zip\"")
                            },
                        )
                    },
                ),
            )
        }

    private suspend fun ApplicationTestBuilder.names(token: String?): HttpResponse =
        client.get("/api/deck-builder/deck-names") { token?.let { header(HttpHeaders.Authorization, "Bearer $it") } }

    private suspend fun ApplicationTestBuilder.known(
        token: String?,
        hashes: List<String>,
    ): HttpResponse =
        client.post("/api/deck-builder/pictures/known") {
            token?.let { header(HttpHeaders.Authorization, "Bearer $it") }
            contentType(ContentType.Application.Json)
            setBody(json.encodeToString(PicturesKnownRequest.serializer(), PicturesKnownRequest(hashes)))
        }

    /** F-0022-D: a token opens the routes; nobody, a wrong token or a browser session does not. */
    @Test
    fun `only a linked computer's token opens the Deck Builder routes`() =
        testApplication {
            application { module(config()) }
            val pat = signIn("Pat")
            val token = linkedToken(pat)

            assertEquals(HttpStatusCode.Unauthorized, names(null).status)
            assertEquals(HttpStatusCode.Unauthorized, names("not-a-token").status)
            val bySession = client.get("/api/deck-builder/deck-names") { header(HttpHeaders.Cookie, pat.cookies) }
            assertEquals(HttpStatusCode.Unauthorized, bySession.status, "a browser imports through the Deck Depot")
            assertEquals(HttpStatusCode.Unauthorized, known(null, emptyList()).status)
            assertEquals(HttpStatusCode.Unauthorized, send(null, packageBytes).status)

            val listed = names(token)
            assertEquals(HttpStatusCode.OK, listed.status, listed.bodyAsText())
            val names = json.decodeFromString(DeckNamesResponse.serializer(), listed.bodyAsText())
            assertEquals(DeckNamesResponse(emptyList()), names)
            assertEquals(HttpStatusCode.BadRequest, known(token, listOf("not-a-hash")).status)
        }

    /** S1, S2, F-0022-F: a send lands in the sender's Deck Depot; a taken name or the same package is refused. */
    @Test
    fun `a sent deck lands in the Deck Depot, and a taken name asks for another`() =
        testApplication {
            application { module(config()) }
            val token = linkedToken(signIn("Pat"))

            val sent = send(token, packageBytes)
            assertEquals(HttpStatusCode.Created, sent.status, sent.bodyAsText())
            val accepted = json.decodeFromString(ImportAcceptedResponse.serializer(), sent.bodyAsText())
            assertEquals(60, accepted.totalCards)
            val deckName = accepted.displayName
            assertTrue(names(token).bodyAsText().contains(deckName))

            val again = send(token, packageBytes)
            assertEquals(HttpStatusCode.Conflict, again.status)
            assertTrue(again.bodyAsText().contains("DUPLICATE_PACKAGE"), again.bodyAsText())

            // The same name, different cards: a new deck, under a new name.
            val changed = zip(withDeckText(deckText.value.decodeToString() + "\n"))
            val taken = send(token, changed)
            assertEquals(HttpStatusCode.Conflict, taken.status)
            assertTrue(taken.bodyAsText().contains("DECK_NAME_TAKEN"), taken.bodyAsText())
            val renamed = send(token, changed, name = "$deckName 2")
            assertEquals(HttpStatusCode.Created, renamed.status, renamed.bodyAsText())
            assertTrue(names(token).bodyAsText().contains("$deckName 2"))
        }

    /** F-0022-E: pictures already held need not be sent; pictures somebody else holds must be. */
    @Test
    fun `a picture already in your decks is not sent again, and another player's is not yours`() =
        testApplication {
            application { module(config()) }
            val pat = linkedToken(signIn("Pat"))
            val sam = linkedToken(signIn("Sam"))
            val hashes = images.values.map(::sha256)

            assertEquals(HttpStatusCode.Created, send(pat, packageBytes).status)
            val patKnows = json.decodeFromString(PicturesKnownResponse.serializer(), known(pat, hashes).bodyAsText())
            assertEquals(hashes.toSet(), patKnows.known.toSet())
            val samKnows = json.decodeFromString(PicturesKnownResponse.serializer(), known(sam, hashes).bodyAsText())
            assertEquals(emptyList(), samKnows.known, "a hash must not tell Sam what Pat's decks hold")

            val pictures =
                images.entries.joinToString(",", "{", "}") { (name, bytes) -> "\"$name\":\"${sha256(bytes)}\"" }
            val light =
                zip(
                    mapOf(
                        deckText.key to (deckText.value.decodeToString() + "\n").toByteArray(),
                        "pictures.json" to pictures.toByteArray(),
                    ),
                )
            val samSends = send(sam, light, name = "Sam's copy")
            assertEquals(HttpStatusCode.UnprocessableEntity, samSends.status)
            assertTrue(samSends.bodyAsText().contains("PICTURE_NOT_HELD"), samSends.bodyAsText())

            val patSends = send(pat, light, name = "Pat's light copy")
            assertEquals(HttpStatusCode.Created, patSends.status, patSends.bodyAsText())
            val accepted = json.decodeFromString(ImportAcceptedResponse.serializer(), patSends.bodyAsText())
            assertEquals(0, accepted.entriesWithoutArt, "every card has its picture without sending one")
        }

    /** F-0022-A: a token line is a picture, never a card: not resolved, not counted. */
    @Test
    fun `a token card travels as a picture and shows on the deck's page`() =
        testApplication {
            application { module(config()) }
            val pat = signIn("Pat")
            val token = linkedToken(pat)
            val apeBytes = picture(0x4f7a3a)
            val withApe =
                withDeckText(deckText.value.decodeToString().trimEnd() + "\n\n// Tokens\n1 Ape [TMH1:2]\n") +
                    ("real_cards/Ape [TMH1].webp" to apeBytes)

            val sent = send(token, zip(withApe))
            assertEquals(HttpStatusCode.Created, sent.status, sent.bodyAsText())
            val accepted = json.decodeFromString(ImportAcceptedResponse.serializer(), sent.bodyAsText())
            assertEquals(60, accepted.totalCards, "the token is outside the 60 to 100")
            assertEquals(1, accepted.tokenPictures)

            val detail =
                json.decodeFromString(
                    DeckDetail.serializer(),
                    client
                        .get("/api/decks/${accepted.deckId}") { header(HttpHeaders.Cookie, pat.cookies) }
                        .bodyAsText(),
                )
            val ape = detail.tokens.single()
            assertEquals("Ape", ape.name)
            assertEquals(sha256(apeBytes), ape.artUrl?.substringAfterLast('/'))
            assertTrue(detail.entries.none { it.cardName == "Ape" })
            val picture = client.get(assertNotNull(ape.artUrl)) { header(HttpHeaders.Cookie, pat.cookies) }
            assertEquals(HttpStatusCode.OK, picture.status, "a deck's token picture is its picture too")
        }

    /** A solid-colour JPEG, as Deck Builders 1.4.0 to 1.4.8 sent (art crops to 1.4.8; spec 0165: refused). */
    private fun jpegPicture(rgb: Int): ByteArray {
        val image = BufferedImage(60, 84, BufferedImage.TYPE_INT_RGB)
        for (x in 0 until 60) for (y in 0 until 84) image.setRGB(x, y, rgb)
        return ByteArrayOutputStream().also { ImageIO.write(image, "jpg", it) }.toByteArray()
    }

    /**
     * Spec 0051, F-0051-A and F-0051-C: a 100-card deck of pictures and art
     * crops (WebP since spec 0165; JPEG when written) is accepted; its crops count as pictures the sender holds, so
     * a re-send may name them instead; 101 cards are refused.
     */
    @Test
    fun `a 100-card deck of pictures and art crops is accepted, and 101 cards are not`() =
        testApplication {
            application { module(config()) }
            val token = linkedToken(signIn("Pat"))
            val crop = TestWebp.solid(96, 72, 0x335577)
            val entries =
                mapOf(
                    "Hundred.txt" to "96 Mountain\n4 Lightning Bolt\n".toByteArray(),
                    "real_cards/Mountain [CI].webp" to picture(0x8a3b2a),
                    "real_cards/Lightning Bolt [CI].webp" to picture(0xd9a441),
                    "art_crops/Lightning Bolt [CI].webp" to crop,
                )

            val sent = send(token, zip(entries))
            assertEquals(HttpStatusCode.Created, sent.status, sent.bodyAsText())
            val accepted = json.decodeFromString(ImportAcceptedResponse.serializer(), sent.bodyAsText())
            assertEquals(100, accepted.totalCards)
            assertEquals(0, accepted.entriesWithoutArt)

            val asked = known(token, listOf(sha256(crop))).bodyAsText()
            val knows = json.decodeFromString(PicturesKnownResponse.serializer(), asked)
            assertEquals(listOf(sha256(crop)), knows.known, "an art crop is a picture the sender holds")
            val light =
                zip(
                    mapOf(
                        "Hundred.txt" to "96 Mountain\n4 Lightning Bolt\n\n".toByteArray(),
                        "real_cards/Mountain [CI].webp" to entries.getValue("real_cards/Mountain [CI].webp"),
                        "real_cards/Lightning Bolt [CI].webp" to
                            entries.getValue(
                                "real_cards/Lightning Bolt [CI].webp",
                            ),
                        "pictures.json" to
                            """{"art_crops/Lightning Bolt [CI].webp":"${sha256(
                                crop,
                            )}"}""".toByteArray(),
                    ),
                )
            val again = send(token, light, name = "Hundred again")
            assertEquals(HttpStatusCode.Created, again.status, again.bodyAsText())

            val oneMore = entries + ("Hundred.txt" to "97 Mountain\n4 Lightning Bolt\n".toByteArray())
            val tooMany = send(token, zip(oneMore), "Too many")
            assertEquals(HttpStatusCode.UnprocessableEntity, tooMany.status, tooMany.bodyAsText())
            assertTrue(tooMany.bodyAsText().contains("at most 100"), tooMany.bodyAsText())
        }

    /**
     * Spec 0052, F-0052-A: a deck page hands out each picture's one address,
     * which any signed-in player may load and a stranger may not; the
     * browser may keep it a year, and nothing in between may keep it.
     */
    @Test
    fun `a picture has one address, for signed-in players only`() =
        testApplication {
            application { module(config()) }
            val pat = signIn("Pat")
            val sam = signIn("Sam")
            val sent = send(linkedToken(pat), packageBytes)
            val accepted = json.decodeFromString(ImportAcceptedResponse.serializer(), sent.bodyAsText())
            val page = client.get("/api/decks/${accepted.deckId}") { header(HttpHeaders.Cookie, pat.cookies) }
            val detail = json.decodeFromString(DeckDetail.serializer(), page.bodyAsText())
            val address = assertNotNull(detail.entries.first { it.artUrl != null }.artUrl)
            val sha = images.values.map(::sha256).single { address.endsWith(it) }
            assertEquals("/api/pictures/$sha", address)

            // Sam was never shown Pat's deck, and may still load the picture by its address (D1).
            val loaded = client.get(address) { header(HttpHeaders.Cookie, sam.cookies) }
            assertEquals(HttpStatusCode.OK, loaded.status)
            assertEquals("private, max-age=31536000, immutable", loaded.headers[HttpHeaders.CacheControl])
            val closeUp = client.get("$address?size=full") { header(HttpHeaders.Cookie, sam.cookies) }
            assertEquals(HttpStatusCode.OK, closeUp.status)

            assertEquals(HttpStatusCode.Unauthorized, client.get(address).status, "nobody signed in (D2)")
            val unknown = client.get("/api/pictures/${"0".repeat(64)}") { header(HttpHeaders.Cookie, sam.cookies) }
            assertEquals(HttpStatusCode.NotFound, unknown.status)
            val bad = client.get("/api/pictures/..%2F..%2Fsecret") { header(HttpHeaders.Cookie, sam.cookies) }
            assertEquals(HttpStatusCode.NotFound, bad.status)
        }

    /**
     * Spec 0053, F-0053-A and F-0053-C: a package may bring a picture of one
     * printing (`Mountain [DD1-60]`); each deck line wears its own printing's
     * picture, or the name's when it brought none, and no printing picture is
     * mistaken for a back face. Its art crop is kept by the printing too.
     */
    @Test
    fun `each printing of a card wears its own picture`() =
        testApplication {
            application { module(config()) }
            val token = linkedToken(signIn("Pat"))
            val name = picture(0x8a3b2a)
            val sixty = picture(0x2a8a3b)
            val sixtyTwo = picture(0x3b2a8a)
            val text =
                "15 Mountain [DD1:59]\n15 Mountain [DD1:60]\n15 Mountain [DD1:61]\n15 Mountain [DD1:62]\n"
            val entries =
                mapOf(
                    "Printings.txt" to text.toByteArray(),
                    "real_cards/Mountain [DD1].webp" to name,
                    "real_cards/Mountain [DD1-60].webp" to sixty,
                    "real_cards/Mountain [DD1-62].webp" to sixtyTwo,
                    "art_crops/Mountain [DD1].webp" to TestWebp.solid(96, 72, 0x335577),
                    "art_crops/Mountain [DD1-60].webp" to TestWebp.solid(96, 72, 0x553377),
                )

            val sent = send(token, zip(entries))
            assertEquals(HttpStatusCode.Created, sent.status, sent.bodyAsText())
            val accepted = json.decodeFromString(ImportAcceptedResponse.serializer(), sent.bodyAsText())
            // P11-B3: this test failed once under load (1 of 692, a bare AssertionFailedError
            // in this test, no message kept). Every assertion now says which it
            // is, and Forge's check is asserted first: each printing resolved, so a failure
            // below is about the pictures, not about a card checker that did not answer.
            val statuses =
                Database.connect(config())!!.use { database ->
                    database.dataSource().connection.use { connection ->
                        connection
                            .createStatement()
                            .executeQuery("SELECT collector_number, resolution_status FROM deck_entry")
                            .use { buildMap { while (it.next()) put(it.getString(1), it.getString(2)) } }
                    }
                }
            assertEquals(
                mapOf("59" to "RESOLVED", "60" to "RESOLVED", "61" to "RESOLVED", "62" to "RESOLVED"),
                statuses,
                "Forge's check ran: each printing resolved (import answer: ${sent.bodyAsText()})",
            )
            assertEquals(0, accepted.entriesWithoutArt, "every line has a picture: ${sent.bodyAsText()}")
            val page = client.get("/api/decks/${accepted.deckId}") { header(HttpHeaders.Cookie, signIn("Pat").cookies) }
            assertEquals(HttpStatusCode.OK, page.status, "the deck's page: ${page.bodyAsText()}")
            val detail = json.decodeFromString(DeckDetail.serializer(), page.bodyAsText())
            val worn = detail.entries.associate { it.collectorNumber to it.artUrl?.substringAfterLast('/') }
            assertEquals(
                mapOf<String?, String?>(
                    "59" to sha256(name),
                    "60" to sha256(sixty),
                    "61" to sha256(name),
                    "62" to sha256(sixtyTwo),
                ),
                worn,
                "its own printing's picture, else the name's",
            )

            Database.connect(config())!!.use { database ->
                database.dataSource().connection.use { connection ->
                    val faces =
                        connection.createStatement().executeQuery("SELECT face_name FROM deck_face_art").use {
                            buildList { while (it.next()) add(it.getString(1)) }
                        }
                    assertEquals(emptyList<String>(), faces, "a printing picture is not a back face")
                    val crops =
                        connection.createStatement().executeQuery("SELECT face_name FROM deck_crop_art").use {
                            buildSet { while (it.next()) add(it.getString(1)) }
                        }
                    assertEquals(setOf("mountain", "mountain [dd1-60]"), crops, "the art crops kept, by name")
                    // Each line keeps the printing it asked for, so in a game
                    // each Mountain is built from its own printing.
                    val played =
                        connection
                            .createStatement()
                            .executeQuery("SELECT collector_number, resolved_number FROM deck_entry")
                            .use { buildMap { while (it.next()) put(it.getString(1), it.getString(2)) } }
                    assertEquals(
                        mapOf("59" to "59", "60" to "60", "61" to "61", "62" to "62"),
                        played,
                        "each line keeps the printing it asked for",
                    )
                }
            }
        }

    /**
     * Spec 0161, F-0161-C, end to end: a deck with a WebP art crop (as Deck
     * Builder 1.4.9 sends) is accepted; the crop is kept as it came and
     * answers at its address as `image/webp`, as does each card picture.
     * Needs the real WebP tools (CI installs them; the Docker image has them).
     */
    @Test
    fun `a WebP art crop is accepted and served as sent`() =
        testApplication {
            assumeTrue(
                CwebpEncoder.shared.available && DwebpDecoder.shared.available,
                "SKIPPED: cwebp and dwebp are not installed here (CI's server-tests job installs them)",
            )
            application { module(config()) }
            val pat = signIn("Pat")
            val art = BufferedImage(626, 457, BufferedImage.TYPE_INT_RGB)
            for (x in 0 until 626) for (y in 0 until 457) art.setRGB(x, y, (x * 7 + y * 13) and 0xffffff)
            val cropFile = File.createTempFile("crop", ".webp")
            CwebpEncoder.shared.encode(art, cropFile)
            val crop = cropFile.readBytes().also { cropFile.delete() }
            val mountain = picture(0x8a3b2a)
            val entries =
                mapOf(
                    "WebP Crops.txt" to "56 Mountain\n4 Lightning Bolt\n".toByteArray(),
                    "real_cards/Mountain [CI].webp" to mountain,
                    "real_cards/Lightning Bolt [CI].webp" to picture(0xd9a441),
                    "art_crops/Lightning Bolt [CI].webp" to crop,
                )

            val sent = send(linkedToken(pat), zip(entries))
            assertEquals(HttpStatusCode.Created, sent.status, sent.bodyAsText())

            val signedIn: io.ktor.client.request.HttpRequestBuilder.() -> Unit = {
                header(HttpHeaders.Cookie, pat.cookies)
            }
            val answer = client.get("/api/pictures/${sha256(crop)}?size=full", signedIn)
            assertEquals(HttpStatusCode.OK, answer.status)
            assertEquals("image/webp", answer.headers[HttpHeaders.ContentType])
            assertTrue(crop.contentEquals(answer.readRawBytes()), "the crop as it came")
            val picture = client.get("/api/pictures/${sha256(mountain)}?size=full", signedIn)
            assertEquals("image/webp", picture.headers[HttpHeaders.ContentType])
            assertTrue(mountain.contentEquals(picture.readRawBytes()), "the card picture as it came")
        }

    /**
     * Spec 0165, F-0165-A end to end, through the Deck Builder's own route: a
     * deck from Deck Builder 1.4.8 (WebP card pictures, a JPEG art crop) or
     * older (PNG pictures), or one naming such pictures in `pictures.json`,
     * is refused whole, 422, with the one sentence and no list of problems --
     * what the Deck Builder shows in the red box at the top of its Proxic
     * Arena Export window -- and nothing of it is kept.
     */
    @Test
    fun `a deck with PNG or JPEG pictures is refused whole with one sentence`() =
        testApplication {
            application { module(config()) }
            val token = linkedToken(signIn("Pat"))
            val list = "Old.txt" to "56 Mountain\n4 Lightning Bolt\n".toByteArray()
            val older =
                mapOf(
                    list,
                    "real_cards/Mountain [CI].png" to pngPicture(0x8a3b2a),
                    "real_cards/Lightning Bolt [CI].png" to pngPicture(0xd9a441),
                )
            val oneFourEight =
                mapOf(
                    list,
                    "real_cards/Mountain [CI].webp" to picture(0x8a3b2a),
                    "real_cards/Lightning Bolt [CI].webp" to picture(0xd9a441),
                    "art_crops/Lightning Bolt [CI].jpg" to jpegPicture(0x335577),
                )
            // 1.4.8 again, its pictures held already: only named in pictures.json.
            val named =
                mapOf(
                    list,
                    "pictures.json" to """{"art_crops/Lightning Bolt [CI].jpg":"${"a".repeat(64)}"}""".toByteArray(),
                )
            for (entries in listOf(older, oneFourEight, named)) {
                val sent = send(token, zip(entries))
                assertEquals(HttpStatusCode.UnprocessableEntity, sent.status, sent.bodyAsText())
                val refused = json.decodeFromString(ImportRejectedResponse.serializer(), sent.bodyAsText())
                assertEquals(
                    ImportRejectedResponse(
                        "OLD_PICTURE_FORMAT",
                        "This deck's pictures are in an older format that Proxic Arena no longer takes. " +
                            "Update Proxic Deck Builder to 1.4.9 or later, then send the deck again.",
                    ),
                    refused.copy(requestId = null),
                )
            }
            assertEquals(
                DeckNamesResponse(emptyList()),
                json.decodeFromString(DeckNamesResponse.serializer(), names(token).bodyAsText()),
            )
            assertTrue(File(dataRoot, "art/original").walkTopDown().none { it.isFile }, "no picture kept")
        }
}
