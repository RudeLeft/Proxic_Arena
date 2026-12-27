package net.barnflix.proxic.match.live

import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.auth.accounts.Accounts
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.base.Database
import net.barnflix.proxic.createUser
import net.barnflix.proxic.deck.DeckAuthorization
import net.barnflix.proxic.match.launch.LaunchResult
import net.barnflix.proxic.match.launch.Match
import net.barnflix.proxic.match.launch.MatchLauncher
import net.barnflix.proxic.match.worker.ImpostorWorker
import net.barnflix.proxic.match.worker.WorkerStart
import net.barnflix.proxic.room.DeckCheck
import net.barnflix.proxic.room.DeckVerdict
import net.barnflix.proxic.room.MatchSetupService
import net.barnflix.proxic.room.PrepareResult
import net.barnflix.proxic.room.Room
import net.barnflix.proxic.room.RoomResult
import net.barnflix.proxic.room.RoomService
import net.barnflix.proxic.room.RoomStatus
import net.barnflix.proxic.room.selectDeck
import net.barnflix.proxic.room.setReady
import net.barnflix.proxic.start.BuildInfo
import net.barnflix.proxic.start.ServerConfig
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.testcontainers.DockerClientFactory
import java.io.File
import java.nio.file.Files
import java.sql.Connection
import java.sql.PreparedStatement
import java.sql.SQLException
import java.util.UUID
import java.util.concurrent.CopyOnWriteArrayList
import javax.sql.DataSource
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertIs

/**
 * A game that starts or ends while the database or its worker fails still
 * ends once, with its room given back and one message to its players. The
 * real runtime and a real process ([ImpostorWorker]); only the database's
 * failure is staged ([Staged]).
 */
class StartAndEndFaultsTest {
    /** The real database, with [before] called ahead of every statement: it may throw, or wait. */
    private class Staged(
        private val real: DataSource,
        private val before: (String) -> Unit,
    ) : DataSource by real {
        override fun getConnection(): Connection {
            val connection = real.connection
            return object : Connection by connection {
                override fun prepareStatement(sql: String): PreparedStatement {
                    before(sql)
                    return connection.prepareStatement(sql)
                }
            }
        }
    }

    private lateinit var container: FreshDatabase
    private lateinit var database: Database
    private lateinit var room: Room
    private lateinit var match: Match
    private lateinit var rooms: RoomService
    private val scratch: File = Files.createTempDirectory("proxic-faults").toFile()
    private val told = CopyOnWriteArrayList<String>()

    private fun config() =
        ServerConfig(
            host = "0.0.0.0",
            port = 0,
            databaseUrl = container.jdbcUrl,
            forgeWorkerJar = null,
            dataRoot = File(scratch, "data").path,
            secureCookies = false,
            databasePasswordValue = container.password,
            databaseUserValue = container.username,
        )

    /** Two players, a deck, a room prepared and its match claimed, through the real services. */
    @BeforeTest
    fun start() {
        assumeTrue(
            runCatching { DockerClientFactory.instance().isDockerAvailable }.getOrDefault(false),
            "SKIPPED: Docker is not available (ADR 0001)",
        )
        container = TestPostgres.fresh()
        database = Database.connect(config())!!.also { it.migrate() }
        val source = database.dataSource()
        val accounts = Accounts(source)
        val players =
            listOf("RudeLeft", "Pat").map {
                accounts.createUser(it, "a perfectly fine passphrase", Role.PLAYER).userId
            }
        rooms = RoomService(source, DeckAuthorization(source))
        val roomId = (rooms.create(players[0]) as RoomResult.Ok).room.roomId
        check(rooms.join(roomId, players[1]) is RoomResult.Ok)
        for (player in players) {
            check(rooms.selectDeck(roomId, player, deckOf(player)) is RoomResult.Ok)
            check(rooms.setReady(roomId, player, true) is RoomResult.Ok)
        }
        val setups = MatchSetupService(source, DeckAuthorization(source), { DeckCheck(DeckVerdict.VALID, "") })
        val prepared = assertIs<PrepareResult.Prepared>(setups.prepare(roomId, players[0]))
        val launch =
            MatchLauncher(source, DeckAuthorization(source))
                .launch(UUID.fromString(prepared.setup.setupId), players[0])
        match = assertIs<LaunchResult.Launched>(launch).match
        room = rooms.find(roomId)!!
        assertEquals(RoomStatus.IN_MATCH, room.status)
    }

    @AfterTest
    fun stop() {
        if (::database.isInitialized) database.close()
        if (::container.isInitialized) container.stop()
        scratch.deleteRecursively()
    }

    private fun deckOf(owner: UUID): UUID {
        val deckId = UUID.randomUUID()
        database.dataSource().connection.use { connection ->
            connection.createStatement().use {
                it.executeUpdate(
                    "INSERT INTO imported_deck (deck_id, display_name, source_filename, package_sha256, total_cards, " +
                        "distinct_cards, import_schema_version, owner_user_id) VALUES ('$deckId', 'Deck $deckId', " +
                        "'test.zip', '${deckId.toString().replace("-", "").repeat(2)}', 60, 1, 1, '$owner')",
                )
                it.executeUpdate(
                    "INSERT INTO deck_entry (deck_id, line_number, quantity, card_name, source_text, " +
                        "resolution_status) VALUES ('$deckId', 1, 60, 'Mountain', '60 Mountain', 'RESOLVED')",
                )
            }
        }
        return deckId
    }

    private val heard get() = File(scratch, "heard.txt")

    /** The real runtime over a worker that says [afterStart] and, when [dies], is gone. */
    private fun runtime(
        afterStart: List<String> = listOf(STARTED),
        pauseMillis: Long = 0,
        dies: Boolean = false,
        before: (String) -> Unit = {},
    ): MatchRuntime {
        val greeting =
            "{\"protocolVersion\":${BuildInfo.PROTOCOL_VERSION},\"type\":\"WORKER_READY\"," +
                "\"forgeCommit\":\"${BuildInfo.FORGE_COMMIT}\"}"
        val jar = ImpostorWorker.jar(scratch, greeting, afterStart, pauseMillis, dies)
        return MatchRuntime(
            Staged(database.dataSource(), before),
            config().copy(forgeWorkerJar = jar.path, forgeResRoot = heard.path),
            announcer = { match, code, _, _ -> told += "${match.status} $code" },
            rooms = rooms,
        )
    }

    /** Fails the first statement holding [part], then never again. */
    private fun failsOnce(part: String): (String) -> Unit {
        var left = 1
        return { sql -> if (part in sql && left-- > 0) throw SQLException("the database does not answer") }
    }

    private fun matchRow(): List<String?> =
        database.dataSource().connection.use { connection ->
            connection.createStatement().use { statement ->
                statement
                    .executeQuery(
                        "SELECT status, result_summary, failure_code FROM match WHERE match_id = '${match.matchId}'",
                    ).use { rows ->
                        rows.next()
                        (1..3).map(rows::getString)
                    }
            }
        }

    private fun workerUp(): Boolean =
        ImpostorWorker.pidOf(heard)?.let { pid -> ProcessHandle.of(pid).map { it.isAlive }.orElse(false) } ?: false

    /** Waits until the players were told [last]; then long enough for a second message to come. */
    private fun waitUntilTold(last: String) {
        val deadline = System.currentTimeMillis() + 30_000
        while (System.currentTimeMillis() < deadline && last !in told) Thread.sleep(50)
        Thread.sleep(700)
    }

    /** [row] written, [messages] told and no others, the room open again and no worker left. */
    private fun assertOver(
        row: List<String?>,
        messages: List<String>,
    ) {
        assertEquals(row, matchRow())
        assertEquals(messages, told.toList())
        assertEquals(RoomStatus.OPEN, rooms.find(room.roomId)!!.status)
        assertEquals(false, workerUp(), "the worker outlived the match")
    }

    @Test
    fun `a result the database refuses once is still kept, and the room comes back`() {
        val result = failsOnce("result_summary = ?")
        val release = failsOnce("SET status = 'OPEN'")
        val runtime =
            runtime(listOf(STARTED, WON), pauseMillis = 500) { sql ->
                result(sql)
                release(sql)
            }
        assertIs<WorkerStart.Running>(runtime.beginBlocking(match))
        waitUntilTold("ENDED null")
        assertOver(listOf("ENDED", "winner:seat 1 on turn 4", null), listOf("RUNNING null", "ENDED null"))
    }

    @Test
    fun `a game over in the instant it starts keeps its result`() {
        // The result is read while the start is still being written down.
        val runtime =
            runtime(listOf(STARTED, WON)) { sql -> if ("SET status = 'RUNNING'" in sql) Thread.sleep(1_000) }
        assertIs<WorkerStart.Running>(runtime.beginBlocking(match))
        waitUntilTold("ENDED null")
        assertOver(listOf("ENDED", "winner:seat 1 on turn 4", null), listOf("RUNNING null", "ENDED null"))
    }

    @Test
    fun `a start whose decks cannot be read fails, and the room comes back`() {
        assertIs<WorkerStart.Failed>(runtime(before = failsOnce("deck_entry")).beginBlocking(match))
        assertOver(FAILED_ROW, FAILED_TOLD)
    }

    @Test
    fun `a start that cannot be written down fails, and its worker is stopped`() {
        assertIs<WorkerStart.Failed>(runtime(before = failsOnce("SET status = 'RUNNING'")).beginBlocking(match))
        Thread.sleep(700)
        assertOver(FAILED_ROW, FAILED_TOLD)
    }

    @Test
    fun `a worker that dies while the game starts is told once`() {
        assertIs<WorkerStart.Failed>(runtime(afterStart = emptyList(), dies = true).beginBlocking(match))
        Thread.sleep(700)
        assertOver(FAILED_ROW, FAILED_TOLD)
    }

    private companion object {
        val STARTED = "{\"protocolVersion\":${BuildInfo.PROTOCOL_VERSION},\"type\":\"GAME_STARTED\",\"turn\":1}"
        val WON =
            "{\"protocolVersion\":${BuildInfo.PROTOCOL_VERSION},\"type\":\"GAME_ENDED\"," +
                "\"outcome\":\"WINNER\",\"winningSeat\":1,\"turn\":4}"
        val FAILED_ROW = listOf("FAILED_STARTUP", null, "WORKER_UNREACHABLE")
        val FAILED_TOLD = listOf("FAILED_STARTUP WORKER_UNREACHABLE")
    }
}
