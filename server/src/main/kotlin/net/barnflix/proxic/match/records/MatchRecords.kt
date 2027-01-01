package net.barnflix.proxic.match.records

import net.barnflix.proxic.match.worker.GameOutcome
import java.time.Instant
import java.util.UUID
import javax.sql.DataSource

// What a match runtime writes down
//
// Split from MatchRuntime when detekt found that class past its
// function limit. The seam is the usual one: MatchRuntime holds the
// POLICY of starting and stopping matches, and this holds the SQL,
// so a lifecycle rule can be read without stepping over a prepared
// statement.

/** The worker's reason a match stopped, as long as anybody needs to read it. */
private const val MAX_FAILURE_DETAIL = 2000

/** A loss reason is one of Forge's enum names; anything longer is not one. */
private const val MAX_LOSS_REASON = 64

internal class MatchRecords(
    internal val dataSource: DataSource,
) {
    /** Whether the match is still waiting for its game to start. */
    fun starting(matchId: UUID): Boolean =
        dataSource.connection.use { connection ->
            connection.prepareStatement("SELECT 1 FROM match WHERE match_id = ? AND status = 'LAUNCHING'").use {
                it.setObject(1, matchId)
                it.executeQuery().use { rows -> rows.next() }
            }
        }

    /**
     * Forge reached the running milestone. False: the match was ended
     * while it started, and stays ended.
     */
    fun recordRunning(
        matchId: UUID,
        at: Instant,
    ): Boolean =
        dataSource.connection.use { connection ->
            connection
                .prepareStatement(
                    "UPDATE match SET status = 'RUNNING', started_at = ? WHERE match_id = ? AND status = 'LAUNCHING'",
                ).use {
                    it.setTimestamp(1, java.sql.Timestamp.from(at))
                    it.setObject(2, matchId)
                    it.executeUpdate() == 1
                }
        }

    /**
     * It did not start, and the reason is kept. Only a match still
     * LAUNCHING changes: one ended while it was starting stays TERMINATED.
     */
    fun recordFailure(
        matchId: UUID,
        code: String,
        at: Instant,
    ): Boolean =
        dataSource.connection.use { connection ->
            // Only a start still LAUNCHING: a match ended while
            // it started (Abandon, or "End the game" before the first turn,
            // which stops the worker and so fails the start) stays TERMINATED.
            connection
                .prepareStatement(
                    "UPDATE match SET status = 'FAILED_STARTUP', failure_code = ?, ended_at = ? " +
                        "WHERE match_id = ? AND status = 'LAUNCHING'",
                ).use {
                    it.setString(1, code)
                    it.setTimestamp(2, java.sql.Timestamp.from(at))
                    it.setObject(3, matchId)
                    it.executeUpdate() == 1
                }
        }

    /**
     * A failed start gives the room back.
     *
     * OPEN with readiness cleared, which is owner decision D4's
     * shape: the players are still seated with their decks, and
     * can prepare again. The setup they used is CONSUMED and stays
     * that way -- it was claimed, and claiming is what stops a
     * second launch.
     *
     * Not while another game is on in the room: a game ended twice at once
     * (its result and Abandon Game) gives the room back twice, and by the
     * second time its players may have started the next one.
     */
    fun releaseRoom(
        roomId: UUID,
        endedMatchId: UUID,
    ) {
        // ONE transaction. As two auto-committed statements there was
        // a moment with the room OPEN and its players still ready --
        // a state nothing else allows, and one a Prepare could have
        // acted on. CI's slower runner caught a test reading it.
        net.barnflix.proxic.room.MatchSetupStore(dataSource).inTransaction { connection ->
            val released =
                connection
                    .prepareStatement(
                        // Back in the lobby with a fresh clock -- it was
                        // counted from the game's start, and a room back from a
                        // two-hour game closed at the next sweep.
                        "UPDATE room SET status = 'OPEN', revision = revision + 1, last_activity_at = now() " +
                            "WHERE room_id = ? AND status = 'IN_MATCH' AND NOT EXISTS (SELECT 1 FROM match m " +
                            "WHERE m.room_id = room.room_id AND m.match_id <> ? " +
                            "AND m.status IN ('LAUNCHING', 'RUNNING'))",
                    ).use {
                        it.setObject(1, roomId)
                        it.setObject(2, endedMatchId)
                        it.executeUpdate()
                    }
            // ONLY if this call is the one that unlocked it. The
            // readiness clear is unconditional SQL and would
            // otherwise un-ready a room that is merely prepared --
            // a release arriving late for a room that had already
            // moved on would quietly undo everybody's tick.
            if (released == 0) return@inTransaction
            connection
                .prepareStatement(
                    "UPDATE room_member SET ready = FALSE WHERE room_id = ?",
                ).use {
                    it.setObject(1, roomId)
                    it.executeUpdate()
                }
        }
    }

    /**
     * The game finished, and this is Forge's word.
     *
     * `result_summary` holds what FORGE reported and nothing Arena
     * concluded. A failure writes FAILED_RUNTIME with no summary at all
     * rather than a winner: a crashed match must not record a fake one.
     */
    fun recordEnded(
        matchId: UUID,
        outcome: GameOutcome,
        at: Instant,
        /**
         * Each player's numbers ([GameNumbers]), saved with the
         * result in the same transaction: one row per player, only when this
         * call is the one that ended it, and never for a game with no result.
         */
        numbers: List<Pair<UUID, PlayerNumbers>> = emptyList(),
    ) {
        val failed = outcome.kind == GameOutcome.FAILED
        net.barnflix.proxic.room.MatchSetupStore(dataSource).inTransaction { connection ->
            val ended =
                connection
                    .prepareStatement(
                        "UPDATE match SET status = ?, result_summary = ?, failure_code = ?, " +
                            "failure_detail = ?, ended_at = ?, loss_reason = ? " +
                            "WHERE match_id = ? AND status = 'RUNNING'",
                    ).use {
                        it.setString(1, if (failed) "FAILED_RUNTIME" else "ENDED")
                        it.setString(2, if (failed) null else summaryOf(outcome))
                        it.setString(3, if (failed) "WORKER_STOPPED" else null)
                        // Why, for the Admin page (V016); never for the players.
                        it.setString(4, if (failed) outcome.detail?.take(MAX_FAILURE_DETAIL) else null)
                        it.setTimestamp(5, java.sql.Timestamp.from(at))
                        // How the game ended (Forge's loss reason), now kept.
                        it.setString(6, if (failed) null else outcome.lossReason?.take(MAX_LOSS_REASON))
                        it.setObject(7, matchId)
                        it.executeUpdate()
                    }
            if (ended == 1 && !failed && numbers.isNotEmpty()) saveNumbers(connection, matchId, numbers)
        }
    }

    /**
     * Forge's result as one readable line.
     *
     * By SEAT, because a display name is not an identity: it can
     * change. An alternate win keeps Forge's sentence
     * for it, so the record says WHICH rule ended the game.
     */
    private fun summaryOf(outcome: GameOutcome): String =
        when (outcome.kind) {
            GameOutcome.WINNER -> {
                "winner:seat ${outcome.winningSeat} on turn ${outcome.turn}" +
                    (outcome.reason?.let { " ($it)" } ?: "") +
                    (outcome.concededSeat?.let { " (seat $it conceded)" } ?: "") +
                    outcome.losses
                        .filter { it.reason == GameOutcome.CONCEDED && it.seat != outcome.concededSeat }
                        .joinToString("") { " (seat ${it.seat} left early)" }
            }

            GameOutcome.DRAW -> {
                "draw on turn ${outcome.turn}"
            }

            else -> {
                "no result on turn ${outcome.turn}"
            }
        }

    /**
     * The server stopped under this match: FAILED_RUNTIME,
     * no result. Conditional on the match still being live; returns
     * whether this call was the one that ended it.
     */
    fun recordServerStopped(
        matchId: UUID,
        at: Instant,
    ): Boolean =
        dataSource.connection.use { connection ->
            // The restart's own code (MatchRecovery), and no summary: no result.
            connection
                .prepareStatement(
                    "UPDATE match SET status = 'FAILED_RUNTIME', failure_code = 'SERVER_RESTARTED', ended_at = ? " +
                        "WHERE match_id = ? AND status IN ('LAUNCHING', 'RUNNING')",
                ).use {
                    it.setTimestamp(1, java.sql.Timestamp.from(at))
                    it.setObject(2, matchId)
                    it.executeUpdate() == 1
                }
        }

    /**
     * TERMINATED — somebody ended this match deliberately.
     *
     * It is not itself a Forge game result, so `result_summary` stays NULL.
     * Arena must not declare the opponent the winner without Forge's
     * result, and an abandoned game has none: nobody won it.
     *
     * Conditional on the match still being live, which makes it
     * idempotent and stops a late abandon overwriting a real
     * result with a termination. Returns whether this call was
     * the one that ended it.
     */
    fun recordTerminated(
        matchId: UUID,
        at: Instant,
    ): Boolean =
        dataSource.connection.use { connection ->
            connection
                .prepareStatement(
                    "UPDATE match SET status = 'TERMINATED', ended_at = ? " +
                        "WHERE match_id = ? AND status IN ('LAUNCHING', 'RUNNING')",
                ).use {
                    it.setTimestamp(1, java.sql.Timestamp.from(at))
                    it.setObject(2, matchId)
                    it.executeUpdate() == 1
                }
        }
}
