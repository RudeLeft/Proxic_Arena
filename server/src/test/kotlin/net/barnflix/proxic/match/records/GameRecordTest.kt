package net.barnflix.proxic.match.records

import net.barnflix.proxic.base.linkFolder
import net.barnflix.proxic.start.sweepGameFiles
import org.slf4j.LoggerFactory
import java.io.File
import java.nio.file.Files
import java.time.Duration
import java.time.Instant
import java.util.UUID
import java.util.zip.GZIPInputStream
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

/** PHASE_07 §7.56 — the game record file, and how long it is kept. */
class GameRecordTest {
    private val log = LoggerFactory.getLogger(GameRecordTest::class.java)

    /**
     * Every complete line. A record still being written has no gzip
     * trailer yet, so reading it ends in an EOF after the last line --
     * as `zcat` would say "unexpected end of file" after printing it all.
     */
    private fun lines(file: File): List<String> {
        val bytes = java.io.ByteArrayOutputStream()
        GZIPInputStream(file.inputStream()).use { input ->
            val chunk = ByteArray(CHUNK)
            try {
                while (true) {
                    val n = input.read(chunk)
                    if (n < 0) break
                    bytes.write(chunk, 0, n)
                }
            } catch (_: java.io.EOFException) {
                // the end of what has been written so far
            }
        }
        return bytes.toString(Charsets.UTF_8).lines().filter { it.isNotEmpty() }
    }

    private companion object {
        const val CHUNK = 512
    }

    @Test
    fun `every frame each way, and a note, in order with the time`() {
        val records = GameRecords(Files.createTempDirectory("records").toString())
        val matchId = UUID.randomUUID()
        val record = GameRecord.open(records, matchId, log)
        record.toWorker("""{"type":"DECISION_RESPONSE","decisionId":1,"actionId":"a"}""")
        record.fromWorker("""{"type":"DECISION_ACCEPTED","decisionId":"1"}""")
        record.note("""{"refusedAnswer":"STALE_DECISION"}""")
        // Readable BEFORE close: a server that died mid-match keeps its record.
        assertEquals(3, lines(records.fileFor(matchId)).size)
        record.close()

        val read = lines(records.fileFor(matchId))
        assertTrue(read[0].startsWith("{\"ms\":"), read[0])
        assertTrue(read[0].contains("\"from\":\"server\",\"frame\":{\"type\":\"DECISION_RESPONSE\""), read[0])
        assertTrue(read[1].contains("\"from\":\"worker\""), read[1])
        assertTrue(read[2].contains("\"from\":\"note\",\"frame\":{\"refusedAnswer\":\"STALE_DECISION\"}"), read[2])
    }

    @Test
    fun `a record past its keep date is deleted, a recent one is not`() {
        val records = GameRecords(Files.createTempDirectory("records").toString(), Duration.ofDays(30))
        val old = UUID.randomUUID()
        val recent = UUID.randomUUID()
        for (id in listOf(old, recent)) GameRecord.open(records, id, log).close()
        records.fileFor(old).setLastModified(Instant.now().minus(Duration.ofDays(31)).toEpochMilli())

        assertEquals(1, records.sweep())
        assertFalse(records.fileFor(old).exists())
        assertTrue(records.fileFor(recent).exists())
    }

    /** Spec 0246: the engine's log of a game goes with its record. */
    @Test
    fun `a game's log goes with its record, and never a played, kept or unknown one`() {
        val root = Files.createTempDirectory("logs").toFile()
        val records = GameRecords(root.path, Duration.ofDays(30))
        val now = Instant.now()
        val logs = java.io.File(root, "match-logs").apply { mkdirs() }

        fun age(
            file: java.io.File,
            days: Long,
        ) = file.apply { assertTrue(setLastModified(now.minus(Duration.ofDays(days)).toEpochMilli())) }

        fun logOf(
            id: UUID,
            days: Long,
        ) = age(java.io.File(logs, "$id.log").apply { writeText("engine") }, days)

        fun recordOf(
            id: UUID,
            days: Long,
        ) {
            GameRecord.open(records, id, log).close()
            age(records.fileFor(id), days)
        }
        val (both, played, kept) = List(3) { UUID.randomUUID() }
        val (alone, fresh, unrecorded) = List(3) { UUID.randomUUID() }
        recordOf(both, 31)
        recordOf(played, 31)
        recordOf(kept, 29)
        val gone = listOf(logOf(both, 31), logOf(alone, 31))
        val stays =
            listOf(
                logOf(played, 31),
                // Being played, and its record could not be written.
                logOf(unrecorded, 31),
                // Its record is still kept: both go on a later sweep.
                logOf(kept, 31),
                logOf(fresh, 29),
                age(java.io.File(logs, "notes.log").apply { writeText("mine") }, 400),
                age(java.io.File(logs, "$alone.log.gz").apply { writeText("mine") }, 400),
                // Everything a player keeps is elsewhere, however old.
                age(java.io.File(root, "${UUID.randomUUID()}.log").apply { writeText("x") }, 400),
                age(
                    java.io.File(root, "art/original/ab/$alone.log").apply {
                        parentFile.mkdirs()
                        writeText("x")
                    },
                    400,
                ),
            )

        sweepGameFiles(records, log, { it in setOf(played, unrecorded) }, now)

        assertEquals(emptyList(), gone.filter { it.exists() })
        assertEquals(emptyList(), stays.filterNot { it.exists() })
        assertFalse(records.fileFor(both).exists())
        assertTrue(records.fileFor(played).exists(), "a game still played keeps its record, however old")
        assertTrue(records.fileFor(kept).exists())
        // The kept one's day comes: both go.
        sweepGameFiles(records, log, { it == played }, now.plus(Duration.ofDays(2)))
        assertFalse(java.io.File(logs, "$kept.log").exists() || records.fileFor(kept).exists())
    }

    @Test
    fun `a match-logs folder that leads elsewhere is not swept`() {
        val root = Files.createTempDirectory("logs").toFile()
        val elsewhere = Files.createTempDirectory("elsewhere").toFile()
        val old = java.io.File(elsewhere, "${UUID.randomUUID()}.log").apply { writeText("not ours") }
        old.setLastModified(0)
        linkFolder(java.io.File(root, "match-logs"), elsewhere)
        assertEquals(0, GameRecords(root.path, Duration.ofDays(30)).sweepLogs())
        assertTrue(old.exists())
    }

    @Test
    fun `a record that cannot be written stays silent and never throws`() {
        val blocked = Files.createTempFile("not-a-directory", "")
        val record = GameRecord.open(GameRecords(blocked.toString()), UUID.randomUUID(), log)
        record.fromWorker("""{"type":"X"}""")
        record.close()
    }

    @Test
    fun `refused answers without end are kept short, and only the first of them`() {
        val records = GameRecords(Files.createTempDirectory("records").toString())
        val matchId = UUID.randomUUID()
        val record = GameRecord.open(records, matchId, log)
        repeat(1_000) { record.refused("STALE_DECISION", UUID.randomUUID(), 1, "x".repeat(60_000)) }
        record.close()
        val read = lines(records.fileFor(matchId))
        assertEquals(500, read.size)
        assertTrue(read.all { it.length < 500 }, "an answer's id is cut short")
        assertTrue(read[0].contains("STALE_DECISION"), read[0])
    }
}
