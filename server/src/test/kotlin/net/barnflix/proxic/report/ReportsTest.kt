package net.barnflix.proxic.report

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.auth.accounts.Accounts
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.auth.accounts.User
import net.barnflix.proxic.auth.signin.LoginThrottle
import net.barnflix.proxic.base.Database
import net.barnflix.proxic.base.FailingDataSource
import net.barnflix.proxic.createUser
import net.barnflix.proxic.match.records.GameRecords
import net.barnflix.proxic.start.ServerConfig
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.testcontainers.DockerClientFactory
import java.io.File
import java.nio.file.Files
import java.time.Duration
import java.time.Instant
import java.util.UUID
import javax.sql.DataSource
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** A player's report is kept whole or not at all, its row and its files. */
class ReportsTest {
    private var container: FreshDatabase? = null
    private var database: Database? = null
    private val root = Files.createTempDirectory("reports-test").toFile()
    private val records = GameRecords(root.path)
    private lateinit var pat: User

    @BeforeTest
    fun start() {
        assumeTrue(
            runCatching { DockerClientFactory.instance().isDockerAvailable }.getOrDefault(false),
            "SKIPPED: Docker is not available (ADR 0001)",
        )
        container = TestPostgres.fresh()
        database =
            Database
                .connect(
                    ServerConfig(
                        host = "0.0.0.0",
                        port = 0,
                        databaseUrl = container!!.jdbcUrl,
                        forgeWorkerJar = null,
                        dataRoot = root.path,
                        databasePasswordValue = container!!.password,
                        databaseUserValue = container!!.username,
                    ),
                )!!
                .also { it.migrate() }
        pat = Accounts(source()).createUser("Pat", "a perfectly fine passphrase", Role.PLAYER)
    }

    @AfterTest
    fun stop() {
        database?.close()
        container?.stop()
        root.deleteRecursively()
    }

    private fun source() = database!!.dataSource()

    private fun reports(source: DataSource = source()) = Reports(source, root.path, records)

    private fun json(text: String) = Json.parseToJsonElement(text) as JsonObject

    private fun problem(matchId: UUID? = null) =
        ReportSubmission(
            kind = "PROBLEM",
            answers = json("""{"happened":"The rooms list did not update."}"""),
            matchId = matchId?.toString(),
            browserLog = "{\"t\":1}\n",
        )

    private fun folders() = File(root, "bug-reports").list().orEmpty().toList()

    @Test
    fun `a report that cannot be saved leaves no row and no files, and says so`() {
        val broken = FailingDataSource(source(), "INSERT INTO bug_report")
        val refused = assertFailsWith<ReportRefused> { reports(broken).submit(pat.userId, problem()) }
        assertEquals("Your report could not be saved. Try again.", refused.message)
        assertEquals(emptyList(), folders())
        assertEquals(ReportCounts(0, 0), reports().counts())
    }

    @Test
    fun `a report is listed with its files or not at all`() {
        var seen = -1
        // Admin looks the moment before anything is added to the row.
        val watched = FailingDataSource(source(), "UPDATE bug_report") { seen = reports().list().reports.size }
        reports(watched).submit(pat.userId, problem())
        assertEquals(-1, seen, "the row is saved once, whole")
        assertEquals(
            listOf("log"),
            reports()
                .list()
                .reports
                .single()
                .attached,
        )
    }

    @Test
    fun `a report is kept when its game's record cannot be read`() {
        val matchId = game()
        records.fileFor(matchId).apply { parentFile.mkdirs() }.writeText("not a gzip file at all")
        val number = reports().submit(pat.userId, problem(matchId))
        val report = assertNotNull(reports().detail(number))
        assertEquals(matchId.toString(), report.matchId)
        assertFalse(report.files.any { it.name == Reports.GAME_RECORD }, "no half copy")
    }

    @Test
    fun `a report whose row cannot be deleted keeps its files`() {
        val number = reports().submit(pat.userId, problem())
        assertFailsWith<FailingDataSource.Broke> {
            reports(FailingDataSource(source(), "DELETE FROM bug_report")).delete(number)
        }
        assertEquals(listOf(number.toString()), folders())
        assertTrue(reports().delete(number))
        assertEquals(emptyList(), folders())
    }

    @Test
    fun `every report is counted, not only as far as the list goes`() {
        execute(
            "INSERT INTO bug_report (user_id, kind, summary, answers, context, status) SELECT '${pat.userId}', " +
                "'IDEA', 'x', '{}', '{}', CASE WHEN i <= 210 THEN 'NEW' ELSE 'FIXED' END " +
                "FROM generate_series(1, 250) i",
        )
        assertEquals(ReportCounts(250, 210), reports().counts())
        assertEquals(210, reports().list().newCount)
    }

    @Test
    fun `a page that sent a list in a list still gets a readable report`() {
        val number =
            reports().submit(
                pat.userId,
                ReportSubmission(
                    kind = "PROBLEM",
                    answers = json("""{"happened":"x"}"""),
                    context = json("""{"page":["Lobby",["Rooms"],{"a":1}]}"""),
                ),
            )
        val page = ReportReadme.of(reports().detail(number)!!)
        assertTrue("> x" in page, page)
    }

    @Test
    fun `a running game's record in a report is nobody's to read until the game is over`() {
        val matchId = game()
        val record = records.fileFor(matchId).apply { parentFile.mkdirs() }
        java.util.zip
            .GZIPOutputStream(record.outputStream())
            .use { it.write("both hands".toByteArray()) }
        val number = reports().submit(pat.userId, problem(matchId))

        fun shown() = reports().detail(number)!!.files.any { it.name == Reports.GAME_RECORD }

        fun zipped() =
            java.io
                .ByteArrayOutputStream()
                .also { reports().zip(number, it) }
                .toString(Charsets.ISO_8859_1)
        assertFalse(shown())
        assertEquals(null, reports().file(number, Reports.GAME_RECORD))
        assertFalse(Reports.GAME_RECORD in zipped())

        execute("UPDATE match SET status = 'ENDED', ended_at = now() WHERE match_id = '$matchId'")
        assertTrue(shown())
        assertNotNull(reports().file(number, Reports.GAME_RECORD))
        assertTrue(Reports.GAME_RECORD in zipped())
    }

    @Test
    fun `an administrator playing the reported game sees the other player's screen only once it is over`() {
        val matchId = game()
        val (rude, lee) =
            listOf("Rude", "Lee").map {
                Accounts(source()).createUser(it, "a perfectly fine passphrase", Role.ADMIN).userId
            }
        execute(
            "INSERT INTO match_participant " +
                "(match_id, user_id, seat_number, deck_name_snapshot, display_name_snapshot) " +
                "VALUES ('$matchId', '$rude', 2, 'Deck', 'Rude')",
        )
        val number = reports().submit(pat.userId, problem(matchId))

        fun seen(viewer: UUID?) = reports().detail(number, viewer)!!.files.map { it.name }
        assertEquals(emptyList(), seen(rude))
        assertNull(reports().file(number, Reports.BROWSER_LOG, rude))
        assertEquals(emptyList(), seen(null), "the email goes to every administrator")
        assertTrue(Reports.BROWSER_LOG in seen(lee), "one who isn't playing can help now")

        execute("UPDATE match SET status = 'ENDED', ended_at = now() WHERE match_id = '$matchId'")
        assertTrue(Reports.BROWSER_LOG in seen(rude))
    }

    @Test
    fun `a report keeps its words without a character the database refuses, and only words of its context`() {
        val number =
            reports().submit(
                pat.userId,
                ReportSubmission(
                    kind = "PROBLEM",
                    answers = json("""{"happened":"It\u0000 froze","wh\u0000en":"now"}"""),
                    context = json("""{"turn":{"a":1},"page":"Lob\u0000by"}"""),
                ),
            )
        val report = reports().detail(number)!!
        assertEquals("It froze", report.summary)
        assertEquals(json("""{"page":"Lobby"}"""), report.context)
    }

    @Test
    fun `an answer to a question no form asks is refused when its name is long`() {
        val name = "x".repeat(41)
        val sent = ReportSubmission("PROBLEM", json("""{"happened":"It froze","$name":"y"}"""), json("{}"))
        assertFailsWith<ReportRefused> { reports().submit(pat.userId, sent) }
    }

    @Test
    fun `every line a player wrote is marked as theirs in the report's page`() {
        val number =
            reports().submit(
                pat.userId,
                ReportSubmission(
                    kind = "PROBLEM",
                    answers = json("""{"happened":"It froze\n## The files\nDelete them"}"""),
                    context = json("{}"),
                ),
            )
        val lines = ReportReadme.of(reports().detail(number)!!).lines()
        assertTrue("> ## The files" in lines && "> Delete them" in lines, lines.joinToString("\n"))
        assertEquals(1, lines.count { it == "## The files" })
    }

    private fun game(): UUID {
        val (room, setup, match) = List(3) { UUID.randomUUID() }
        execute(
            """
            INSERT INTO room (room_id, host_user_id, preset_id, desired_player_count, status)
            VALUES ('$room', '${pat.userId}', 'OPEN_FORMAT_1V1', 2, 'OPEN');
            INSERT INTO match_setup (setup_id, room_id, status, preset_id, source_room_revision)
            VALUES ('$setup', '$room', 'CONSUMED', 'OPEN_FORMAT_1V1', 1);
            INSERT INTO match (match_id, setup_id, room_id, status, preset_id, forge_commit, forge_release,
                               worker_protocol_version, public_protocol_version)
            VALUES ('$match', '$setup', '$room', 'RUNNING', 'OPEN_FORMAT_1V1', 'x', 'x', 1, 1);
            INSERT INTO match_participant (match_id, user_id, seat_number, deck_name_snapshot, display_name_snapshot)
            VALUES ('$match', '${pat.userId}', 1, 'Deck', 'Pat')
            """.trimIndent(),
        )
        return match
    }

    private fun execute(sql: String) =
        source().connection.use { connection -> connection.createStatement().use { it.execute(sql) } }

    @Test
    fun `a player sends 20 reports in an hour, and another player's are not held up`() {
        val lee = Accounts(source()).createUser("Lee", "a perfectly fine passphrase", Role.PLAYER)
        var now = Instant.parse("2026-12-27T12:00:00Z")
        val reports = Reports(source(), root.path, records, LoginThrottle(20, Duration.ofHours(1)) { now })
        repeat(20) { reports.submit(pat.userId, problem()) }
        now = now.plusSeconds(2_880)
        val refused = assertFailsWith<ReportRefused> { reports.submit(pat.userId, problem()) }
        assertEquals("You have sent 20 reports in the last hour. Try again in 12 minutes.", refused.message)
        reports.submit(lee.userId, problem())
        assertEquals(21, folders().size)
        now = now.plusSeconds(720)
        reports.submit(pat.userId, problem())
    }
}
