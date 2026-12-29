package net.barnflix.proxic.report

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import net.barnflix.proxic.auth.signin.LoginThrottle
import net.barnflix.proxic.base.warnCoded
import net.barnflix.proxic.match.records.GameRecords
import net.barnflix.proxic.match.records.STILL_PLAYED
import org.slf4j.LoggerFactory
import java.io.File
import java.io.OutputStream
import java.time.Duration
import java.util.UUID
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream
import javax.sql.DataSource

// Bug reports and ideas.
//
// A player's report is a row (what they answered, what their page knew)
// and a folder of files beside it: the picture, the page's log, and
// COPIES of the game record, the server's lines and the engine's errors
// as they were when it was sent, so the report outlives the 30-day
// record sweep. The game record holds both players' hidden cards, so
// none of this ever goes back to a player: administrators only, as game
// records are.

class Reports(
    internal val dataSource: DataSource,
    dataRoot: String,
    private val records: GameRecords,
    /** Reports one player may send in an hour: each may bring megabytes, kept until an administrator deletes it. */
    private val limit: LoginThrottle = LoginThrottle(PER_HOUR, Duration.ofHours(1)),
) {
    private val log = LoggerFactory.getLogger(Reports::class.java)
    private val rows = ReportRows(dataSource)
    private val folder = File(dataRoot, "bug-reports")
    private val engineLogs = File(dataRoot, "match-logs")

    fun folderOf(number: Int): File = File(folder, number.toString())

    /** Save a player's report and its files; its number. Refused whole, never half-saved. */
    fun submit(
        userId: UUID,
        submission: ReportSubmission,
        now: Long = System.currentTimeMillis(),
    ): Int {
        val valid = validated(submission)
        val sender = userId.toString()
        val refused = if (rows.unread(userId) >= UNREAD) WAITING else limit.begin(SENDER, sender)?.let(::tooMany)
        refused?.let { throw ReportRefused(it) }
        val picture = valid.picture?.let(CleanPicture::of)
        // An idea carries its words, picture, page
        // and version, and nothing else -- whatever the page sent with it.
        val idea = valid.kind == "IDEA"
        val context =
            if (idea) JsonObject(valid.context.filterKeys { it in IDEA_CONTEXT }) else valid.context
        val matchId =
            submission.matchId
                ?.takeUnless { idea }
                ?.let { runCatching { UUID.fromString(it) }.getOrNull() }
        // Only a game the reporter played in: anything else is not theirs to point at.
        val game = matchId?.takeIf { rows.playedIn(userId, it) }
        // Its files first, then its row with what came with it: a report Admin lists is whole.
        val number = rows.nextNumber()
        val dir = folderOf(number)
        try {
            dir.mkdirs()
            val attached = mutableListOf<String>()
            picture?.let {
                // The screen is sent as a JPEG: kept
                // under its own name, so a PNG-reader never gets a JPEG.
                File(dir, pictureName(it)).writeBytes(it)
                attached += "picture"
            }
            valid.log?.takeUnless { idea }?.let {
                File(dir, BROWSER_LOG).writeText(it)
                attached += "log"
            }
            if (game != null) attached += copyGame(dir, game, submission.includeRecord)
            val lines =
                if (idea) {
                    emptyList()
                } else {
                    RecentLogLines.about(game?.toString(), userId.toString(), now - SERVER_WINDOW_MS)
                }
            if (lines.isNotEmpty()) File(dir, SERVER_LOG).writeText(lines.joinToString("\n", postfix = "\n"))
            rows.insert(
                number,
                NewReport(userId, valid.kind, valid.summary, valid.answers, context, game, attached),
            )
            return number
        } catch (e: Exception) {
            dir.deleteRecursively()
            log.warnCoded("RECORD_NOT_WRITTEN", "report #{} not saved", number, e)
            throw ReportRefused("Your report could not be saved. Try again.").also { it.initCause(e) }
        }
    }

    /** The game record (when the player left it ticked) and the engine's errors, copied. */
    private fun copyGame(
        dir: File,
        matchId: UUID,
        includeRecord: Boolean,
    ): List<String> {
        val engine = File(engineLogs, "$matchId.log")
        if (engine.isFile && engine.length() > 0) File(dir, ENGINE_ERRORS).writeText(tail(engine))
        val record = records.fileFor(matchId)
        if (!includeRecord || !record.isFile) return emptyList()
        val copy = File(dir, GAME_RECORD)
        try {
            copyRecordSealed(record, copy)
        } catch (e: java.io.IOException) {
            // A damaged record is no use to anybody: the report goes without it.
            log.warnCoded("RECORD_NOT_WRITTEN", "game {}'s record not copied to a report: {}", matchId, e.toString())
            copy.delete()
            return emptyList()
        }
        return listOf("record")
    }

    fun list(): ReportsResponse =
        dataSource.connection.use { connection ->
            connection
                .prepareStatement(
                    """
                    SELECT r.number, r.kind, r.status, r.summary, u.display_name AS who, u.email AS who_email,
                           r.created_at, r.context, r.attached
                      FROM bug_report r JOIN app_user u ON u.user_id = r.user_id
                     ORDER BY r.created_at DESC
                     LIMIT $LIST
                    """.trimIndent(),
                ).use { statement ->
                    statement.executeQuery().use { rows ->
                        val items =
                            buildList {
                                while (rows.next()) {
                                    add(
                                        ReportListItem(
                                            number = rows.getInt("number"),
                                            kind = rows.getString("kind"),
                                            status = rows.getString("status"),
                                            summary = rows.getString("summary"),
                                            displayName = rows.getString("who"),
                                            email = rows.getString("who_email"),
                                            createdAt = rows.getTimestamp("created_at").toInstant().toString(),
                                            where = whereOf(contextOf(rows.getString("context"))),
                                            attached = rows.getString("attached").split(',').filter { it.isNotEmpty() },
                                        ),
                                    )
                                }
                            }
                        ReportsResponse(items, countsOn(connection).new)
                    }
                }
        }

    /**
     * One report, as [viewer] may see it. While its game is still played, an
     * administrator seated in it does not see the other player's screen or
     * page. No viewer is every administrator at once: the email.
     */
    fun detail(
        number: Int,
        viewer: UUID? = null,
    ): ReportDetail? =
        dataSource.connection.use { connection ->
            connection
                .prepareStatement(
                    """
                    SELECT r.*, u.display_name AS who, u.email AS who_email, m.status AS game_status,
                           EXISTS (SELECT 1 FROM match_participant p JOIN app_user a ON a.user_id = p.user_id
                                    WHERE p.match_id = r.match_id AND p.user_id <> r.user_id
                                      AND a.role = 'ADMIN' AND p.user_id = COALESCE(?, p.user_id)) AS seated
                      FROM bug_report r
                      JOIN app_user u ON u.user_id = r.user_id
                      LEFT JOIN match m ON m.match_id = r.match_id
                     WHERE r.number = ?
                    """.trimIndent(),
                ).use { statement ->
                    statement.setObject(1, viewer, java.sql.Types.OTHER)
                    statement.setInt(2, number)
                    statement.executeQuery().use { rows ->
                        if (!rows.next()) return null
                        // While the reported game is still being played, what shows both hands is nobody's to read.
                        val open =
                            when {
                                rows.getString("game_status") !in STILL_PLAYED -> FILES
                                rows.getBoolean("seated") -> emptyList()
                                else -> FILES - BOTH_HANDS
                            }
                        ReportDetail(
                            number = number,
                            kind = rows.getString("kind"),
                            status = rows.getString("status"),
                            summary = rows.getString("summary"),
                            displayName = rows.getString("who"),
                            email = rows.getString("who_email"),
                            createdAt = rows.getTimestamp("created_at").toInstant().toString(),
                            answers = json.parseToJsonElement(rows.getString("answers")) as JsonObject,
                            context = json.parseToJsonElement(rows.getString("context")) as JsonObject,
                            matchId = rows.getObject("match_id", UUID::class.java)?.toString(),
                            adminNote = rows.getString("admin_note"),
                            files =
                                open.mapNotNull { name ->
                                    File(
                                        folderOf(number),
                                        name,
                                    ).takeIf { it.isFile }?.let { ReportFile(name, it.length()) }
                                },
                        )
                    }
                }
        }

    /** Status and the private note; false when there is no such report or the status is not one. */
    fun change(
        number: Int,
        change: ReportChange,
    ): Boolean {
        if (change.status != null && change.status !in STATUSES) return false
        val note = change.adminNote?.take(MAX_ANSWER)
        return dataSource.connection.use { connection ->
            connection
                .prepareStatement(
                    """
                    UPDATE bug_report SET status = COALESCE(?, status), admin_note = COALESCE(?, admin_note)
                     WHERE number = ?
                    """.trimIndent(),
                ).use {
                    it.setString(1, change.status)
                    it.setString(2, note)
                    it.setInt(3, number)
                    it.executeUpdate() == 1
                }
        }
    }

    /** The row and its folder; false when there was none. */
    fun delete(number: Int): Boolean {
        val gone =
            dataSource.connection.use { connection ->
                connection.prepareStatement("DELETE FROM bug_report WHERE number = ?").use {
                    it.setInt(1, number)
                    it.executeUpdate() == 1
                }
            }
        folderOf(number).deleteRecursively()
        return gone
    }

    /** One of the report's files, by its known name only. */
    fun file(
        number: Int,
        name: String,
        viewer: UUID? = null,
    ): File? = File(folderOf(number), name).takeIf { detail(number, viewer)?.files.orEmpty().any { it.name == name } }

    /** The report's stored screen (JPEG or PNG) for the email, or none. */
    fun picture(number: Int): File? = file(number, PICTURE_JPEG) ?: file(number, PICTURE)

    /** The zip: README.md first, the report as data, then every file it has. */
    fun zip(
        number: Int,
        out: OutputStream,
        viewer: UUID? = null,
    ): Boolean {
        val report = detail(number, viewer) ?: return false
        ZipOutputStream(out).use { zip ->
            fun put(
                name: String,
                bytes: ByteArray,
            ) {
                zip.putNextEntry(ZipEntry("proxic-report-$number/$name"))
                zip.write(bytes)
                zip.closeEntry()
            }
            put("README.md", ReportReadme.of(report).toByteArray())
            put("report.json", json.encodeToString(ReportDetail.serializer(), report).toByteArray())
            for (file in report.files) put(file.name, File(folderOf(number), file.name).readBytes())
        }
        return true
    }

    companion object {
        const val PER_HOUR = 20

        /** One player's reports nobody has read yet: Admin lists the newest 200 of everybody's. */
        const val UNREAD = 50
        private const val WAITING =
            "You have $UNREAD reports waiting to be read. Try again when an administrator has read some."
        private const val SENDER = "report"

        private fun tooMany(seconds: Long): String {
            val minutes = (seconds + 59) / 60
            return "You have sent $PER_HOUR reports in the last hour. Try again in $minutes " +
                if (minutes == 1L) "minute." else "minutes."
        }

        val KINDS = setOf("PROBLEM", "IDEA")
        val STATUSES = setOf("NEW", "SEEN", "FIXED", "WONT_FIX", "PLANNED")
        const val PICTURE = "screen.png"

        /** The screen as the page now sends it. */
        const val PICTURE_JPEG = "screen.jpg"

        /** The file a picture is kept as: a JPEG is screen.jpg, a PNG screen.png. */
        fun pictureName(bytes: ByteArray): String =
            if (bytes.size > 3 && bytes[0] == 0xFF.toByte() && bytes[1] == 0xD8.toByte()) PICTURE_JPEG else PICTURE

        const val BROWSER_LOG = "browser-log.jsonl"
        const val GAME_RECORD = "game-record.jsonl.gz"
        const val SERVER_LOG = "server-log.txt"
        const val ENGINE_ERRORS = "engine-errors.txt"
        private val BOTH_HANDS = setOf(GAME_RECORD, ENGINE_ERRORS)
        val FILES = listOf(PICTURE, PICTURE_JPEG, BROWSER_LOG, GAME_RECORD, SERVER_LOG, ENGINE_ERRORS)

        /** What an idea keeps of the page's context. */
        private val IDEA_CONTEXT = setOf("page", "version")

        internal const val MAX_ANSWER = 4_000

        /** The page's log, in characters. */
        const val MAX_LOG = 3_000_000

        /**
         * A report's picture, in bytes: 10 MB (by prompt;
         * 6 MB until then). The page refuses a bigger one before sending
         * (ReportDialog.tsx `MAX_PICTURE_BYTES`), and the route's body limit
         * (Limits.REPORT_BODY_BYTES) fits one this size with a full log, so
         * a player always gets these words, never a 413.
         */
        const val MAX_PICTURE = 10_000_000

        /** The refusal for a picture over [MAX_PICTURE], the page's words too. */
        const val PICTURE_TOO_LARGE = "That picture is too large. Pictures can be up to 10 MB."
        private const val MAX_ENGINE = 2_000_000L
        private const val LIST = 200
        private const val SERVER_WINDOW_MS = 30 * 60 * 1000L

        private val json = Json { ignoreUnknownKeys = true }

        private fun tail(file: File): String {
            val length = file.length()
            if (length <= MAX_ENGINE) return file.readText()
            java.io.RandomAccessFile(file, "r").use { raf ->
                raf.seek(length - MAX_ENGINE)
                val bytes = ByteArray(MAX_ENGINE.toInt())
                raf.readFully(bytes)
                return "… (earlier lines left out)\n" + String(bytes)
            }
        }

        private fun contextOf(text: String): JsonObject = json.parseToJsonElement(text) as JsonObject

        /** "In a game · turn 7 · Main 1", from what the page sent. */
        internal fun whereOf(context: JsonObject): String {
            fun field(key: String) = (context[key] as? JsonPrimitive)?.contentOrNull
            return listOfNotNull(field("page") ?: "Somewhere", field("turn")?.let { "turn $it" }, field("step"))
                .joinToString(" · ")
        }
    }
}
