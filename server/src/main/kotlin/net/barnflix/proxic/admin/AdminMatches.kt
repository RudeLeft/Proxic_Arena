package net.barnflix.proxic.admin

import io.ktor.http.ContentDisposition
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.ApplicationCall
import io.ktor.server.response.header
import io.ktor.server.response.respondFile
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import net.barnflix.proxic.hall.HallGame
import net.barnflix.proxic.match.records.GameRecords
import net.barnflix.proxic.match.records.STILL_PLAYED
import net.barnflix.proxic.match.records.stillPlayed
import net.barnflix.proxic.web.respondError
import java.sql.Timestamp
import java.time.Instant
import java.util.UUID
import javax.sql.DataSource

// Game records, for an administrator.
//
// The recent matches, each with its record if one is still kept, and
// the record itself as a download. A record holds BOTH players' hidden
// information, which is exactly why this is the only way out of the
// server for it: administrators only, never a player.

@Serializable
data class AdminMatchView(
    val matchId: String,
    val status: String,
    val createdAt: String,
    val endedAt: String?,
    /** "RudeLeft vs Pat", in seat order. */
    val players: String,
    /** The record's size in bytes; null when none is kept (too old, or never written) and while the game is played. */
    val recordBytes: Long?,
    /**
     * How it ended, in a line: Forge's result, or the stored code of why
     * it stopped ("Stopped: WORKER_STOPPED"), which the page words. Admin
     * only. The worker's own detail is [failureDetail]
     * (W3-022 had kept it to the server log and the record).
     */
    val ending: String? = null,
    /** (review #14) the turns a finished game lasted; null when unknown. */
    val turns: Int? = null,
    /**
     * The owner's choice ("Makes sure that the logging on the
     * issue is good so that the admin can determine the problem later"): for a game that stopped while it was played,
     * the worker's record of why: the engine question, the card, the turn, the step and the stack
     * (`failure_detail`, V016). Admin only, never a player's screen. Null for
     * every other ending.
     */
    val failureDetail: String? = null,
)

@Serializable
data class AdminMatchesResponse(
    val matches: List<AdminMatchView>,
    val keepDays: Long,
)

/** [AdminMatches.countSince]. */
data class GamesBegun(
    val all: Int,
    val didNotStart: Int,
)

class AdminMatches(
    private val dataSource: DataSource,
    private val records: GameRecords,
) {
    /** The most recent matches, newest first. */
    fun list(limit: Int = RECENT): List<AdminMatchView> =
        dataSource.connection.use { connection ->
            connection
                .prepareStatement(
                    """
                    SELECT m.match_id, m.status, m.created_at, m.ended_at,
                           m.result_summary, m.failure_code, m.failure_detail,
                           p.players, p.seats
                      FROM (SELECT * FROM match ORDER BY created_at DESC LIMIT ?) m
                      LEFT JOIN LATERAL (
                           SELECT string_agg(display_name_snapshot, ' vs ' ORDER BY seat_number) AS players,
                                  json_object_agg(seat_number, display_name_snapshot) AS seats
                             FROM match_participant WHERE match_id = m.match_id) p ON true
                     ORDER BY m.created_at DESC
                    """.trimIndent(),
                ).use { statement ->
                    statement.setInt(1, limit)
                    statement.executeQuery().use { rows ->
                        buildList {
                            while (rows.next()) {
                                val id = rows.getObject("match_id", UUID::class.java)
                                val file = records.fileFor(id)
                                add(
                                    AdminMatchView(
                                        matchId = id.toString(),
                                        status = rows.getString("status"),
                                        createdAt = rows.getTimestamp("created_at").toInstant().toString(),
                                        endedAt = rows.getTimestamp("ended_at")?.toInstant()?.toString(),
                                        players = rows.getString("players").orEmpty(),
                                        recordBytes =
                                            file
                                                .takeIf { it.isFile && rows.getString("status") !in STILL_PLAYED }
                                                ?.length(),
                                        ending =
                                            endingOf(
                                                rows.getString("status"),
                                                rows.getString("result_summary"),
                                                rows.getString("failure_code"),
                                                seatNames(rows.getString("seats")),
                                            ),
                                        turns = turnsOf(rows.getString("status"), rows.getString("result_summary")),
                                        failureDetail =
                                            rows.getString("failure_detail").takeIf {
                                                rows.getString("status") == "FAILED_RUNTIME"
                                            },
                                    ),
                                )
                            }
                        }
                    }
                }
        }

    /** Every game begun since [since], and those that never started: counted, not listed. */
    fun countSince(since: Instant): GamesBegun =
        dataSource.connection.use { connection ->
            connection
                .prepareStatement(
                    "SELECT count(*), count(*) FILTER (WHERE status = 'FAILED_STARTUP') " +
                        "FROM match WHERE created_at >= ?",
                ).use { statement ->
                    statement.setTimestamp(1, Timestamp.from(since))
                    statement.executeQuery().use { rows ->
                        rows.next()
                        GamesBegun(rows.getInt(1), rows.getInt(2))
                    }
                }
        }

    val keepDays: Long get() = records.keep.toDays()

    /** The record as a download, 404 when none is kept, or 409 while the game is played. */
    suspend fun download(
        call: ApplicationCall,
        matchId: UUID,
    ) {
        val file = records.fileFor(matchId)
        if (!file.isFile) {
            call.respondError(HttpStatusCode.NotFound, "NO_RECORD", "No record is kept for that game.")
            return
        }
        if (dataSource.stillPlayed(matchId)) {
            call.respondError(HttpStatusCode.Conflict, "GAME_RUNNING", STILL_ON)
            return
        }
        call.response.header(
            HttpHeaders.ContentDisposition,
            ContentDisposition.Attachment
                .withParameter(ContentDisposition.Parameters.FileName, "proxic-match-$matchId.jsonl.gz")
                .toString(),
        )
        call.response.header(HttpHeaders.ContentType, ContentType.Application.GZip.toString())
        call.respondFile(file)
    }

    internal companion object {
        private const val RECENT = 50
        const val STILL_ON = "That game is still being played. Its record opens when it is over."

        /**
         * How a match ended, for the Admin list: a game
         * that stopped at Eldrazi Monument's trigger said only "Stopped".
         *
         * The stored code only, which the page turns
         * into words (`games.ts` `REASON_WORDS`). The worker's detail goes
         * beside it as `failureDetail` (the owner's choice).
         */
        fun endingOf(
            status: String,
            summary: String?,
            failureCode: String?,
            names: Map<Int, String> = emptyMap(),
        ): String? =
            when (status) {
                "ENDED" -> finishedWords(summary, names)
                "FAILED_RUNTIME" -> failureCode?.let { "Stopped: $it" }
                "FAILED_STARTUP" -> failureCode?.let { "Did not start: $it" }
                else -> null
            }

        /** (review #14) a finished game's turns, from Forge's result; null otherwise. */
        fun turnsOf(
            status: String,
            summary: String?,
        ): Int? = if (status == "ENDED") HallGame.result(summary)?.second else null

        /** The names by seat, from the database's {"1": "RudeLeft", "2": "Pat"}. */
        fun seatNames(seats: String?): Map<Int, String> = seats?.let { Json.decodeFromString(it) } ?: emptyMap()

        private val REASON = Regex("""\(([^)]*)\)""")

        /**
         * A finished game in words, by name: "RudeLeft won
         * on turn 19", "… · Pat conceded", "… · Laboratory Maniac" (a card's
         * own rule won it), "Draw on turn 17". Null for a record it cannot
         * read: the page then says "Finished" alone, never the raw record.
         */
        private fun finishedWords(
            summary: String?,
            names: Map<Int, String>,
        ): String? {
            val (winner, turn, conceded) = HallGame.result(summary) ?: return null
            if (winner == null) return "Draw on turn $turn"
            // Never "Seat 2", a code word, when a name is missing.
            val name = names[winner] ?: "Someone"
            val reason =
                HallGame.alternateWinCard(summary)
                    ?: REASON.findAll(summary!!).map { it.groupValues[1] }.firstOrNull { !it.endsWith("conceded") }
            return buildString {
                append("$name won on turn $turn")
                conceded?.let { append(" · ${names[it] ?: "Someone"} conceded") }
                reason?.let { append(" · $it") }
            }
        }
    }
}
