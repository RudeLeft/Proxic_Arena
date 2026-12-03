package net.barnflix.proxic.hall

import java.time.Instant
import java.util.UUID
import javax.sql.DataSource

// The finished games the Hall of Champions is counted from — spec 0018.
//
// Everything the Hall shows is worked out from the record of finished
// games that is already kept: no table of its own, so the first season
// counts the games played before the page existed, and nothing can
// drift out of step with the games themselves. A game counts when it
// ENDED with Forge's result (spec 0011's rule); an abandoned, failed or
// administrator-closed game counts for nobody.

/** The deck a player used, as the Hall may show it (spec 0018 H8: name and icon, never cards). */
data class HallDeck(
    /** Stable for counting "decks": the deck's id, or its name when the deck has gone. */
    val key: String,
    val name: String,
    val icon: String?,
    val colors: String?,
)

data class HallSeat(
    val userId: UUID,
    val seat: Int,
    val deck: HallDeck,
)

/** One finished two-player game. [winnerSeat] null is a draw. */
data class HallGame(
    val matchId: UUID,
    val endedAt: Instant,
    val seats: List<HallSeat>,
    val winnerSeat: Int?,
    val turn: Int?,
    val concededSeat: Int?,
    /** Spec 0135 -- when the game started (Longest game by time); null when it was never written. */
    val startedAt: Instant? = null,
    /** Spec 0135 -- the card an alternate win came from (Forge's "has won due to effect of 'X'"). */
    val altWinCard: String? = null,
) {
    val winner: HallSeat? get() = seats.firstOrNull { it.seat == winnerSeat }
    val loser: HallSeat? get() = winnerSeat?.let { w -> seats.firstOrNull { it.seat != w } }

    fun seatOf(userId: UUID): HallSeat? = seats.firstOrNull { it.userId == userId }

    /** Spec 0134: played to its end, not ended by a concession (records and badges count only these). */
    val playedOut: Boolean get() = concededSeat == null

    companion object {
        private val WIN = Regex("""^winner:seat (\d+) on turn (\d+)""")
        private val DRAW = Regex("""^draw on turn (\d+)""")
        private val CONCEDED = Regex("""\(seat (\d+) conceded\)""")
        private val ALTERNATE = Regex("""^winner:seat \d+ on turn \d+ \(has won due to (?:the )?effect of '(.+?)'\)""")

        /**
         * Spec 0135 (Alternate Ending) -- the card named in an alternate win's
         * reason, which MatchRecords keeps in the summary as Forge said it
         * (P6-AP); null for any other result.
         */
        fun alternateWinCard(summary: String?): String? = summary?.let { ALTERNATE.find(it)?.groupValues?.get(1) }

        /** The result as MatchRecords wrote it; null for anything that is not a result. */
        fun result(summary: String?): Triple<Int?, Int?, Int?>? {
            if (summary == null) return null
            val conceded =
                CONCEDED
                    .find(summary)
                    ?.groupValues
                    ?.get(1)
                    ?.toInt()
            WIN.find(summary)?.let { return Triple(it.groupValues[1].toInt(), it.groupValues[2].toInt(), conceded) }
            DRAW.find(summary)?.let { return Triple(null, it.groupValues[1].toInt(), null) }
            return null
        }
    }
}

/** A finished game's own row: when it ended, Forge's result, and when it started. */
private class Head(
    val endedAt: Instant,
    val summary: String?,
    val startedAt: Instant?,
)

/** Every finished two-player game, oldest first; and who may appear on the boards. */
class HallGameSource(
    private val dataSource: DataSource,
) {
    /** Active accounts: a disabled one leaves the boards (spec 0011's rule, kept). */
    fun activeUsers(): Set<UUID> =
        dataSource.connection.use { connection ->
            connection.prepareStatement("SELECT user_id FROM app_user WHERE status = 'ACTIVE'").use { statement ->
                statement.executeQuery().use { rows ->
                    buildSet { while (rows.next()) add(rows.getObject(1, UUID::class.java)) }
                }
            }
        }

    /** The Hall as it stands, for this server's clock. */
    fun hall(zone: java.time.ZoneId = java.time.ZoneId.systemDefault()): Hall {
        val active = activeUsers()
        return Hall(games(), zone, resets()) { it in active }
    }

    /** Spec 0048 -- the admin's belt resets, oldest first. */
    fun resets(): List<java.time.Instant> =
        dataSource.connection.use { connection ->
            connection.prepareStatement("SELECT reset_at FROM belt_reset ORDER BY reset_at").use { statement ->
                statement.executeQuery().use { rows ->
                    buildList { while (rows.next()) add(rows.getTimestamp(1).toInstant()) }
                }
            }
        }

    fun games(): List<HallGame> =
        dataSource.connection.use { connection ->
            connection
                .prepareStatement(
                    """
                    SELECT m.match_id, m.ended_at, m.result_summary, m.started_at,
                           p.user_id, p.seat_number, p.deck_id, p.deck_name_snapshot, d.icon, d.colors
                      FROM match m
                      JOIN match_participant p ON p.match_id = m.match_id
                      LEFT JOIN imported_deck d ON d.deck_id = p.deck_id
                     WHERE m.status = 'ENDED' AND m.ended_at IS NOT NULL
                     ORDER BY m.ended_at, m.match_id, p.seat_number
                    """.trimIndent(),
                ).use { statement ->
                    statement.executeQuery().use { rows ->
                        val seats = LinkedHashMap<UUID, MutableList<HallSeat>>()
                        val heads = LinkedHashMap<UUID, Head>()
                        while (rows.next()) {
                            val matchId = rows.getObject(1, UUID::class.java)
                            heads[matchId] =
                                Head(
                                    rows.getTimestamp(2).toInstant(),
                                    rows.getString(3),
                                    rows.getTimestamp(4)?.toInstant(),
                                )
                            val deckId = rows.getObject(7, UUID::class.java)
                            val name = rows.getString(8)
                            seats.getOrPut(matchId) { mutableListOf() } +=
                                HallSeat(
                                    userId = rows.getObject(5, UUID::class.java),
                                    seat = rows.getInt(6),
                                    deck =
                                        HallDeck(
                                            key = deckId?.toString() ?: "name:$name",
                                            name = name,
                                            icon = rows.getString(9),
                                            colors = rows.getString(10),
                                        ),
                                )
                        }
                        heads.mapNotNull { (matchId, head) ->
                            val (winner, turn, conceded) = HallGame.result(head.summary) ?: return@mapNotNull null
                            val players = seats.getValue(matchId)
                            if (players.size != 2) return@mapNotNull null
                            HallGame(
                                matchId,
                                head.endedAt,
                                players,
                                winner,
                                turn,
                                conceded,
                                head.startedAt,
                                HallGame.alternateWinCard(head.summary),
                            )
                        }
                    }
                }
        }
}
