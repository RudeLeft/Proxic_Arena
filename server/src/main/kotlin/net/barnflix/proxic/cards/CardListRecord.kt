package net.barnflix.proxic.cards

import kotlinx.serialization.Serializable
import java.sql.PreparedStatement
import java.sql.Timestamp
import java.time.Instant
import javax.sql.DataSource

// Spec 0268 (P13-01) -- card_list_state: which slot is live, what that list
// is, and how the last check went; what GET /api/admin/card-list answers.

/** What the Admin page's card list line shows (Canvas 73, Decision 144). */
@Serializable
data class CardListView(
    /** The server checks Scryfall at all (PROXIC_CARD_LIST_HOURS above 0). */
    val on: Boolean = false,
    /** Scryfall's date for the file the live list came from; null before the first list. */
    val listDate: String? = null,
    val switchedAt: String? = null,
    val printings: Int? = null,
    val cards: Int? = null,
    val tokens: Int? = null,
    val emblems: Int? = null,
    val artSeries: Int? = null,
    /** The Comprehensive Rules' date the supertypes come from. */
    val rulesDate: String? = null,
    val lastCheckAt: String? = null,
    /** NEW_LIST, UNCHANGED, NOT_YET or FAILED; null before the first check. */
    val lastCheck: String? = null,
    /** Plain words: why the last check failed ("Scryfall didn't answer"), or what the new list lacks. */
    val problem: String? = null,
    /** The first failed check since the last good one; null while checks go fine. */
    val failingSince: String? = null,
    /** The latest failed check, while [failingSince] is set. */
    val failedAt: String? = null,
    /** When the next daily check runs; null when checks are off. */
    val nextCheckAt: String? = null,
    /** The earliest a new file may be downloaded (a day after the last download, CARD-002). */
    val downloadAgainAt: String? = null,
    /** A check or a load is running now. */
    val updating: Boolean = false,
    /** While [updating]: ASKING, DOWNLOADING or LOADING. */
    val step: String? = null,
    /** While DOWNLOADING: how much of the file is in, 0-100. */
    val percent: Int? = null,
    /** While DOWNLOADING or LOADING: Scryfall's date for the new file. */
    val newDate: String? = null,
)

class CardListRecord(
    private val dataSource: DataSource,
) {
    /** The live slot, or null before the first list. */
    fun liveSlot(): Int? = state { it.getObject("live_slot") as? Number }?.toInt()

    /** When a card file was last downloaded, whatever came of it. */
    fun lastDownload(): Instant? = state { it.getTimestamp("last_download_at") }?.toInstant()

    fun view(): CardListView =
        dataSource.connection.use { c ->
            c.prepareStatement("SELECT * FROM card_list_state WHERE id = 1").use { s ->
                s.executeQuery().use { r ->
                    r.next()

                    fun int(column: String) = (r.getObject(column) as? Number)?.toInt()
                    CardListView(
                        listDate = r.getString("scryfall_date"),
                        switchedAt = r.getTimestamp("switched_at")?.toInstant()?.toString(),
                        printings = int("printings"),
                        cards = int("cards"),
                        tokens = int("tokens"),
                        emblems = int("emblems"),
                        artSeries = int("art_series"),
                        rulesDate = r.getString("rules_date"),
                        lastCheckAt = r.getTimestamp("last_check_at")?.toInstant()?.toString(),
                        lastCheck = r.getString("last_check"),
                        problem = r.getString("last_problem"),
                        failingSince = r.getTimestamp("failing_since")?.toInstant()?.toString(),
                        failedAt = r.getTimestamp("failed_at")?.toInstant()?.toString(),
                    )
                }
            }
        }

    /** Scryfall's date for the live list's file. */
    fun liveDate(): String? = state { it.getString("scryfall_date") }

    fun recordDownload(at: Instant) = updateState("last_download_at = ?") { it.setTimestamp(1, Timestamp.from(at)) }

    /**
     * How a check went; [problem] null clears the last one, unless [keepProblem]
     * (a check that waited for tomorrow keeps the failure it follows). A failure
     * starts or continues the run of failed checks; a good check ends it.
     */
    fun recordCheck(
        at: Instant,
        result: String,
        problem: String?,
        keepProblem: Boolean = false,
    ) {
        val run =
            when (result) {
                CardListUpdate.FAILED -> ", failing_since = COALESCE(failing_since, ?), failed_at = ?"
                CardListUpdate.NOT_YET -> ""
                else -> ", failing_since = NULL, failed_at = NULL"
            }
        updateState("last_check_at = ?, last_check = ?" + (if (keepProblem) "" else ", last_problem = ?") + run) {
            val stamp = Timestamp.from(at)
            var i = 0
            it.setTimestamp(++i, stamp)
            it.setString(++i, result)
            if (!keepProblem) it.setString(++i, problem)
            if (result == CardListUpdate.FAILED) {
                it.setTimestamp(++i, stamp)
                it.setTimestamp(++i, stamp)
            }
        }
    }

    private fun <T> state(read: (java.sql.ResultSet) -> T?): T? =
        dataSource.connection.use { c ->
            c.prepareStatement("SELECT * FROM card_list_state WHERE id = 1").use { s ->
                s.executeQuery().use { r -> if (r.next()) read(r) else null }
            }
        }

    private fun updateState(
        set: String,
        bind: (PreparedStatement) -> Unit,
    ) {
        dataSource.connection.use { c ->
            c.prepareStatement("UPDATE card_list_state SET $set WHERE id = 1").use {
                bind(it)
                it.executeUpdate()
            }
        }
    }
}
