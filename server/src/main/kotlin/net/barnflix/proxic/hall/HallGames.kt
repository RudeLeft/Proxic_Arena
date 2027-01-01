package net.barnflix.proxic.hall

import net.barnflix.proxic.room.RoomFormat
import java.time.Instant
import java.util.UUID
import javax.sql.DataSource

// The finished games the Hall of Champions is counted from.
//
// Everything the Hall shows is worked out from the record of finished games that is already
// kept (its one table of its own holds the Belt's resets), so the first season counts the
// games played before the page existed, and nothing can drift out of step with the games
// themselves. A game counts when it ENDED with Forge's result; an abandoned, failed or
// administrator-closed game counts for nobody.

/** The deck a player used, as the Hall may show it (name and icon, never cards). */
data class HallDeck(
    /**
     * What counts as one deck: the deck's id, kept with the game; its name
     * for a game whose deck was deleted before ids were kept.
     */
    val key: String,
    val name: String,
    val icon: String?,
    /** The deck's colors now, for its picture; null when it has gone. */
    val colors: String?,
    /** Its colors as played, for the color badges; [colors] for a game from before they were kept. */
    val playedColors: String? = colors,
)

data class HallSeat(
    val userId: UUID,
    val seat: Int,
    val deck: HallDeck,
    /** This player's numbers for the game; null for a game from before they were kept. */
    val numbers: HallNumbers? = null,
    /**
     * The deck was played in the version it has now: no Update
     * has changed its cards since (true when the deck has gone). A deck's
     * record in Deck Depot counts only these games (DeckRecords).
     */
    val currentDeck: Boolean = true,
)

/** One finished game for 2, or Commander for 3 or 4. [winnerSeat] null is a draw. */
data class HallGame(
    val matchId: UUID,
    val endedAt: Instant,
    val seats: List<HallSeat>,
    val winnerSeat: Int?,
    val turn: Int?,
    val concededSeat: Int?,
    /** When the game started (Longest game by time); null when it was never written. */
    val startedAt: Instant? = null,
    /** The card an alternate win came from (Forge's "has won due to effect of 'X'"). */
    val altWinCard: String? = null,
    /** Why the loser lost, Forge's name ("Poisoned", "Milled"...); null when not kept. */
    val lossReason: String? = null,
    /** A Commander game: 40 life to start with, so it has some records and lines of its own. */
    val commander: Boolean = false,
    /** Who conceded while 2 or more others played on (a game for 3 or 4); [concededSeat] ended the game. */
    val quitSeats: Set<Int> = emptySet(),
) {
    val winner: HallSeat? get() = seats.firstOrNull { it.seat == winnerSeat }

    /** Everybody the winner beat, by seat; empty for a draw. */
    val losers: List<HallSeat> get() = if (winner == null) emptyList() else seats.filter { it.seat != winnerSeat }

    fun seatOf(userId: UUID): HallSeat? = seats.firstOrNull { it.userId == userId }

    /** Played to its end, not ended by a concession (records and badges count only these). */
    val playedOut: Boolean get() = concededSeat == null

    /** Who played it to its end: nobody in a game a concession ended, and never somebody who left it early. */
    val playedBy: List<HallSeat> get() = if (playedOut) seats.filter { it.seat !in quitSeats } else emptyList()

    companion object {
        private val WIN = Regex("""^winner:seat (\d+) on turn (\d+)""")
        private val DRAW = Regex("""^draw on turn (\d+)""")
        private val CONCEDED = Regex("""\(seat (\d+) conceded\)""")
        private val QUIT = Regex("""\(seat (\d+) left early\)""")
        private val ALTERNATE = Regex("""^winner:seat \d+ on turn \d+ \(has won due to (?:the )?effect of '(.+?)'\)""")

        /**
         * The card named in an alternate win's reason, which MatchRecords
         * keeps in the summary as Forge said it; null for any other result.
         */
        fun alternateWinCard(summary: String?): String? = summary?.let { ALTERNATE.find(it)?.groupValues?.get(1) }

        /** Who conceded while the others played on, as MatchRecords wrote it. */
        fun quitSeats(summary: String?): Set<Int> =
            QUIT.findAll(summary ?: "").map { it.groupValues[1].toInt() }.toSet()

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
    val lossReason: String?,
    val commander: Boolean,
)

/** Every finished game, oldest first; and who may appear on the boards. */
class HallGameSource(
    private val dataSource: DataSource,
) {
    /** Active accounts: a disabled one leaves the boards. */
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
        return Hall(games(), zone, resets(), shares(), testGames = games(computer = true)) { it in active }
    }

    /**
     * (Generous) when each player first shared one of their decks
     * with another player (a share still standing: one taken back is gone).
     */
    fun shares(): Map<UUID, Instant> =
        dataSource.connection.use { connection ->
            connection
                .prepareStatement(
                    "SELECT created_by_user_id, min(created_at) FROM deck_share " +
                        "WHERE shared_with_user_id <> created_by_user_id GROUP BY created_by_user_id",
                ).use { statement ->
                    statement.executeQuery().use { rows ->
                        buildMap {
                            while (rows.next()) {
                                put(
                                    rows.getObject(1, UUID::class.java),
                                    rows.getTimestamp(2).toInstant(),
                                )
                            }
                        }
                    }
                }
        }

    /** The admin's belt resets, oldest first. */
    fun resets(): List<java.time.Instant> =
        dataSource.connection.use { connection ->
            connection.prepareStatement("SELECT reset_at FROM belt_reset ORDER BY reset_at").use { statement ->
                statement.executeQuery().use { rows ->
                    buildList { while (rows.next()) add(rows.getTimestamp(1).toInstant()) }
                }
            }
        }

    /** The games between players, which is all the Hall counts; or, [computer], those against the computer. */
    fun games(computer: Boolean = false): List<HallGame> =
        dataSource.connection.use { connection ->
            connection
                .prepareStatement(
                    """
                    SELECT m.match_id, m.ended_at, m.result_summary, m.started_at,
                           p.user_id, p.seat_number, coalesce(p.played_deck_id, p.deck_id), p.deck_name_snapshot, d.icon, d.colors,
                           m.loss_reason,
                           concat_ws(',', n.damage_dealt, n.most_damage_in_turn, n.highest_life, n.lowest_life,
                                     n.life_lost, n.life_gained, n.most_spells_in_turn, n.tokens_created,
                                     n.mulligans, n.life_at_end, n.opponent_life_at_end),
                           concat_ws(',', n.attack_turns, n.most_died_at_once, n.lands_at_end, n.most_basic_types),
                           d.version IS NULL OR d.version = p.deck_version,
                           coalesce(p.played_colors, d.colors), m.preset_id
                      FROM match m
                      JOIN match_participant p ON p.match_id = m.match_id
                      LEFT JOIN imported_deck d ON d.deck_id = p.deck_id
                      LEFT JOIN match_player_numbers n ON n.match_id = p.match_id AND n.user_id = p.user_id
                     WHERE m.status = 'ENDED' AND m.ended_at IS NOT NULL
                       AND ? = EXISTS (SELECT 1 FROM match_participant c
                                        WHERE c.match_id = m.match_id AND c.computer IS NOT NULL)
                     ORDER BY m.ended_at, m.match_id, p.seat_number
                    """.trimIndent(),
                ).use { statement ->
                    statement.setBoolean(1, computer)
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
                                    rows.getString(11),
                                    rows.getString(PRESET_AT) == RoomFormat.COMMANDER.presetId,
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
                                            playedColors = rows.getString(PLAYED_COLORS_AT),
                                        ),
                                    numbers = HallNumbers.parse(rows.getString(NUMBERS_AT), rows.getString(BOARD_AT)),
                                    currentDeck = rows.getBoolean(CURRENT_DECK_AT),
                                )
                        }
                        heads.mapNotNull { (matchId, head) ->
                            val (winner, turn, conceded) = HallGame.result(head.summary) ?: return@mapNotNull null
                            val players = seats.getValue(matchId)
                            if (players.size < 2) return@mapNotNull null
                            HallGame(
                                matchId,
                                head.endedAt,
                                players,
                                winner,
                                turn,
                                conceded,
                                head.startedAt,
                                HallGame.alternateWinCard(head.summary),
                                head.lossReason,
                                head.commander,
                                HallGame.quitSeats(head.summary),
                            )
                        }
                    }
                }
        }
}

/**
 * A player's numbers for one game, as the Hall reads them: only
 * what its badges and records use (match_player_numbers keeps more). Read as
 * one column, packed by the query, because 20,000 rows of eleven columns
 * each -- or of eleven empty ones, for the games from before -- cost the
 * Hall's load more than the numbers themselves (HallMeasure, As built).
 */
data class HallNumbers(
    val damageDealt: Int = 0,
    val mostDamageInTurn: Int = 0,
    val highestLife: Int = 20,
    val lowestLife: Int = 20,
    val lifeLost: Int = 0,
    val lifeGained: Int = 0,
    val mostSpellsInTurn: Int = 0,
    val tokensCreated: Int = 0,
    val mulligans: Int = 0,
    val lifeAtEnd: Int = 20,
    val opponentLifeAtEnd: Int = 20,
    /** The board counts; null for a game from before they were kept (V041). */
    val board: HallBoard? = null,
) {
    companion object {
        /**
         * The query's packed columns ("47,17,20,..." and "2,5,7,3"); null or
         * empty: no numbers (a game from before). An empty [board]: a game
         * from before the board was counted, which has the rest.
         */
        fun parse(
            packed: String?,
            board: String? = null,
        ): HallNumbers? {
            val n = ints(packed, FIELDS) ?: return null
            val b = ints(board, HallBoard.FIELDS)?.let { HallBoard(it[0], it[1], it[2], it[3]) }
            return HallNumbers(n[0], n[1], n[2], n[3], n[4], n[5], n[6], n[7], n[8], n[9], n[10], b)
        }

        /** [fields] numbers read in place (no list or string per number); null when not exactly that many. */
        private fun ints(
            packed: String?,
            fields: Int,
        ): IntArray? {
            if (packed.isNullOrEmpty()) return null
            val n = IntArray(fields)
            var field = 0
            var value = 0
            var negative = false
            for (char in packed) {
                when (char) {
                    ',' -> {
                        if (field >= fields - 1) return null
                        n[field++] = if (negative) -value else value
                        value = 0
                        negative = false
                    }

                    '-' -> {
                        negative = true
                    }

                    else -> {
                        value = value * DECIMAL + (char - '0')
                    }
                }
            }
            if (field != fields - 1) return null
            n[field] = if (negative) -value else value
            return n
        }

        private const val FIELDS = 11
        private const val DECIMAL = 10
    }
}

/** A player's board counts for one game (match_player_numbers, V041). */
data class HallBoard(
    /** Turns in which the player attacked. */
    val attackTurns: Int = 0,
    /** The most creatures that died in one go in the game. */
    val mostDiedAtOnce: Int = 0,
    /** Lands on the battlefield as the game ended. */
    val landsAtEnd: Int = 0,
    /** The most basic land types among the player's lands at once. */
    val mostBasicTypes: Int = 0,
) {
    companion object {
        internal const val FIELDS = 4
    }
}

/** The packed numbers' column in the Hall's query. */
private const val NUMBERS_AT = 12

/** The packed board counts' column. */
private const val BOARD_AT = 13

/** The column saying the seat played its deck's current version. */
private const val CURRENT_DECK_AT = 14

/** The deck's colors as played. */
private const val PLAYED_COLORS_AT = 15

/** The game type the match was played as. */
private const val PRESET_AT = 16
