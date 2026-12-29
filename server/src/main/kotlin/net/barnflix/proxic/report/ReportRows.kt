package net.barnflix.proxic.report

import kotlinx.serialization.json.JsonObject
import java.sql.Connection
import java.util.UUID
import javax.sql.DataSource

// The rows of the reports kept: numbered, written and counted.

/** A new report's row. */
internal data class NewReport(
    val userId: UUID,
    val kind: String,
    val summary: String,
    val answers: JsonObject,
    val context: JsonObject,
    val matchId: UUID?,
    /** What came with it: "picture", "log", "record". */
    val attached: List<String>,
)

/** Every report kept, and those not yet looked at. */
data class ReportCounts(
    val all: Int,
    val new: Int,
)

/** The counts of every report; [Reports.list] stops at the newest 200. */
fun Reports.counts(): ReportCounts = dataSource.connection.use(::countsOn)

internal fun countsOn(connection: Connection): ReportCounts =
    connection
        .prepareStatement("SELECT count(*), count(*) FILTER (WHERE status = 'NEW') FROM bug_report")
        .use {
            it.executeQuery().use { rows ->
                rows.next()
                ReportCounts(rows.getInt(1), rows.getInt(2))
            }
        }

/** The rows that are not a query of the Admin page. */
internal class ReportRows(
    private val dataSource: DataSource,
) {
    /** The next report's number, taken: a report that is not saved leaves a gap. */
    fun nextNumber(): Int =
        dataSource.connection.use { connection ->
            connection.prepareStatement("SELECT nextval(pg_get_serial_sequence('bug_report', 'number'))").use {
                it.executeQuery().use { row ->
                    row.next()
                    row.getInt(1)
                }
            }
        }

    fun insert(
        number: Int,
        report: NewReport,
    ) {
        dataSource.connection.use { connection ->
            connection
                .prepareStatement(
                    """
                    INSERT INTO bug_report (user_id, kind, summary, answers, context, match_id, attached, number)
                    VALUES (?, ?, ?, ?::jsonb, ?::jsonb, ?, ?, ?)
                    """.trimIndent(),
                ).use {
                    it.setObject(1, report.userId)
                    it.setString(2, report.kind)
                    it.setString(3, report.summary)
                    it.setString(4, report.answers.toString())
                    it.setString(5, report.context.toString())
                    it.setObject(6, report.matchId)
                    it.setString(7, report.attached.joinToString(","))
                    it.setInt(8, number)
                    it.executeUpdate()
                }
        }
    }

    /** How many of [userId]'s reports nobody has read yet. */
    fun unread(userId: UUID): Int =
        dataSource.connection.use { connection ->
            connection.prepareStatement("SELECT count(*) FROM bug_report WHERE user_id = ? AND status = 'NEW'").use {
                it.setObject(1, userId)
                it.executeQuery().use { row ->
                    row.next()
                    row.getInt(1)
                }
            }
        }

    fun playedIn(
        userId: UUID,
        matchId: UUID,
    ): Boolean =
        dataSource.connection.use { connection ->
            connection.prepareStatement("SELECT 1 FROM match_participant WHERE match_id = ? AND user_id = ?").use {
                it.setObject(1, matchId)
                it.setObject(2, userId)
                it.executeQuery().use { row -> row.next() }
            }
        }
}
