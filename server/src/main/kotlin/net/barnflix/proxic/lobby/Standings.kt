package net.barnflix.proxic.lobby

import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonObjectBuilder
import kotlinx.serialization.json.add
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import kotlinx.serialization.json.putJsonObject
import net.barnflix.proxic.hall.HallCache
import net.barnflix.proxic.hall.HallGame
import net.barnflix.proxic.hall.HallGameSource
import net.barnflix.proxic.hall.RatingLine
import java.time.Instant
import java.util.UUID
import java.util.concurrent.atomic.AtomicInteger
import java.util.concurrent.atomic.AtomicReference
import javax.sql.DataSource

// Spec 0011 — the Hall of Champions; since spec 0018 the season's places
// (the Hall page has the rest).
//
// Wins are FORGE's: a finished game (status ENDED) whose recorded result
// names the player's seat ("winner:seat N ..."). A draw is a game played
// and won by nobody; an abandoned, failed or administrator-closed game is
// not ENDED and counts for nobody (§6.153: Arena declares no winner).

/** One player's record: finished games, and how many of them they won. */
data class PlayerRecord(
    val userId: UUID,
    val wins: Int,
    val games: Int,
    /** When they reached their current number of wins; null with none. */
    val lastWinAt: Instant?,
)

/**
 * The season's places for the lobby's rings: 1st to 3rd and Last place
 * (spec 0018 replaced spec 0011's "most wins" with the season rating).
 */
data class Standings(
    val podium: List<PlayerRecord>,
    val last: PlayerRecord?,
    /** Spec 0019 F1 — who holds the Champion's Belt; null when nobody. */
    val belt: UUID? = null,
    /** Spec 0048 — when the holder must finish a game by, for their reminder. */
    val beltDefendBy: Instant? = null,
    /** Spec 0133 — how many times the holder has defended the Belt. */
    val beltDefences: Int = 0,
    /** Spec 0133 — the newest finished games, newest first (at most [LATEST_RESULTS]). */
    val results: List<GameResult> = emptyList(),
) {
    companion object {
        /** Spec 0133 — "Around the Arena" shows the last three results. */
        const val LATEST_RESULTS = 3
    }
}

/**
 * Spec 0133 — one finished game, as everybody may see it (results are
 * public): who won and who lost (for a draw, the two players), on which
 * turn, and whether the loser conceded. Names come from `PLAYERS`.
 */
data class GameResult(
    val winner: UUID,
    val loser: UUID,
    val turn: Int?,
    val draw: Boolean,
    val conceded: Boolean,
)

/**
 * Every active account's record, from the matches table; and the season's
 * places, from the Hall ([hall]: kept since P11-E10, read every time when
 * none is given).
 */
class StandingsSource(
    private val dataSource: DataSource,
    private val hall: HallCache = HallCache.uncached(HallGameSource(dataSource)),
    private val clock: () -> Instant = Instant::now,
) {
    /** P11-E10 -- the places last worked out: under which Hall, and until when they hold. */
    private class Kept(
        val generation: Long,
        val until: Instant,
        val standings: Standings,
    )

    private val kept = AtomicReference<Kept?>(null)
    private val built = AtomicInteger()

    /** Spec 0133 (F-0133-F) — how many times the places have been worked out, not handed out again. */
    val builds: Int get() = built.get()

    fun records(): List<PlayerRecord> =
        dataSource.connection.use { connection ->
            connection
                .prepareStatement(
                    """
                    SELECT p.user_id,
                           count(*) FILTER (WHERE m.result_summary LIKE 'winner:seat ' || p.seat_number || ' %'),
                           count(*),
                           max(m.ended_at) FILTER (WHERE m.result_summary LIKE 'winner:seat ' || p.seat_number || ' %')
                      FROM match_participant p
                      JOIN match m ON m.match_id = p.match_id
                      JOIN app_user u ON u.user_id = p.user_id
                     WHERE m.status = 'ENDED' AND u.status = 'ACTIVE'
                     GROUP BY p.user_id
                    """.trimIndent(),
                ).use { statement ->
                    statement.executeQuery().use { rows ->
                        buildList {
                            while (rows.next()) {
                                add(
                                    PlayerRecord(
                                        userId = rows.getObject(1, UUID::class.java),
                                        wins = rows.getInt(2),
                                        games = rows.getInt(3),
                                        lastWinAt = rows.getTimestamp(4)?.toInstant(),
                                    ),
                                )
                            }
                        }
                    }
                }
        }

    /**
     * This season's places (spec 0018). P11-E10: the same answer is handed
     * out again while nothing it is counted from has changed (the Hall's
     * generation) and the moment it holds to (Hall.steadyUntil) is still to
     * come.
     */
    fun standings(): Standings {
        val now = clock()
        val generation = hall.current
        kept.get()?.takeIf { it.generation == generation && now.isBefore(it.until) }?.let { return it.standings }
        val hall = hall.hall()
        val places = hall.places(now)

        fun record(line: RatingLine) = PlayerRecord(line.userId, line.wins, line.games, null)
        val belt = hall.belt(now)
        // Spec 0133 — the Belt's defences and the last results ride in the same
        // kept answer: worked out once per Hall generation (P11-E10), never per
        // connection.
        val results =
            hall.games
                .asReversed()
                .asSequence()
                .filter { !it.endedAt.isAfter(now) }
                .take(Standings.LATEST_RESULTS)
                .mapNotNull(::resultOf)
                .toList()
        built.incrementAndGet()
        val standings =
            Standings(
                places.podium.map(::record),
                places.last?.let(::record),
                belt.holder,
                belt.defendBy,
                if (belt.holder != null) belt.defences else 0,
                results,
            )
        kept.set(Kept(generation, hall.steadyUntil(now), standings))
        return standings
    }
}

/** Spec 0133 — a finished game as STANDINGS says it; null for anything that is not one. */
private fun resultOf(game: HallGame): GameResult? {
    val winner = game.winner
    val loser = game.loser
    if (winner != null && loser != null) {
        val conceded = game.concededSeat == loser.seat
        return GameResult(winner.userId, loser.userId, game.turn, draw = false, conceded = conceded)
    }
    if (game.winnerSeat != null || game.seats.size != 2) return null
    return GameResult(game.seats[0].userId, game.seats[1].userId, game.turn, draw = true, conceded = false)
}

/** `STANDINGS` — the same for everybody (spec 0011). */
fun standingsMessage(standings: Standings): JsonObject =
    envelope("STANDINGS") {
        putJsonArray("podium") {
            standings.podium.forEachIndexed { index, record ->
                add(
                    buildJsonObject {
                        put("place", index + 1)
                        putRecord(record)
                    },
                )
            }
        }
        standings.last?.let { record -> putJsonObject("last") { putRecord(record) } }
        // Spec 0019 F1 — absent when nobody holds the Belt.
        standings.belt?.let { put("belt", it.toString()) }
        // Spec 0048 — the holder's defend-by date, for the lobby's reminder.
        standings.beltDefendBy?.let { put("beltDefendBy", it.toString()) }
        // Spec 0133 — for "Around the Arena": the holder's defences, and the
        // last finished games (public results; names come from PLAYERS).
        standings.belt?.let { put("beltDefences", standings.beltDefences) }
        putJsonArray("results") {
            standings.results.forEach { result ->
                add(
                    buildJsonObject {
                        put("winner", result.winner.toString())
                        put("loser", result.loser.toString())
                        result.turn?.let { put("turn", it) }
                        put("draw", result.draw)
                        put("conceded", result.conceded)
                    },
                )
            }
        }
    }

private fun JsonObjectBuilder.putRecord(record: PlayerRecord) {
    put("userId", record.userId.toString())
    put("wins", record.wins)
    put("games", record.games)
}
