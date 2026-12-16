package net.barnflix.proxic.match

import net.barnflix.proxic.deck.DeckEntry
import net.barnflix.proxic.deck.printingKey
import java.sql.Connection
import java.time.Instant
import java.util.UUID
import javax.sql.DataSource

// What a match runtime writes down — PHASE_06 §6.17, §6.18, §6.33.
//
// Split from MatchRuntime when detekt found that class past its
// function limit. The seam is the usual one: MatchRuntime holds the
// POLICY of starting and stopping matches, and this holds the SQL,
// so a lifecycle rule can be read without stepping over a prepared
// statement.

/** The worker's reason a match stopped, as long as anybody needs to read it. */
private const val MAX_FAILURE_DETAIL = 2000

/** Spec 0136 -- a loss reason is one of Forge's enum names; anything longer is not one. */
private const val MAX_LOSS_REASON = 64

/** Spec 0136 -- the first of the numbers' columns in the insert (after match and user). */
private const val FIRST_NUMBER = 3

internal class MatchRecords(
    private val dataSource: DataSource,
) {
    /** §6.17 — Forge reached the running milestone. */
    fun recordRunning(
        matchId: UUID,
        at: Instant,
    ) {
        dataSource.connection.use { connection ->
            connection
                .prepareStatement(
                    "UPDATE match SET status = 'RUNNING', started_at = ? WHERE match_id = ?",
                ).use {
                    it.setTimestamp(1, java.sql.Timestamp.from(at))
                    it.setObject(2, matchId)
                    it.executeUpdate()
                }
        }
    }

    /** §6.15 — it did not start, and the reason is kept. */
    fun recordFailure(
        matchId: UUID,
        code: String,
        at: Instant,
    ): Boolean =
        dataSource.connection.use { connection ->
            // Spec 0128 -- only a start still LAUNCHING: a match ended while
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
     */
    fun releaseRoom(roomId: UUID) {
        // ONE transaction. As two auto-committed statements there was
        // a moment with the room OPEN and its players still ready --
        // a state nothing else allows, and one a Prepare could have
        // acted on. CI's slower runner caught a test reading it.
        net.barnflix.proxic.room.MatchSetupStore(dataSource).inTransaction { connection ->
            val released =
                connection
                    .prepareStatement(
                        // Spec 0054: back in the lobby with a fresh clock -- it was
                        // counted from the game's start, and a room back from a
                        // two-hour game closed at the next sweep.
                        "UPDATE room SET status = 'OPEN', revision = revision + 1, last_activity_at = now() " +
                            "WHERE room_id = ? AND status = 'IN_MATCH'",
                    ).use {
                        it.setObject(1, roomId)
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
     * §6.151, §6.149 — the game finished, and this is Forge's word.
     *
     * `result_summary` holds what FORGE reported and nothing Arena
     * concluded. A failure writes FAILED_RUNTIME with no summary
     * at all rather than a winner: §6.154 is explicit that a
     * crashed match must not record a fake one.
     */
    fun recordEnded(
        matchId: UUID,
        outcome: GameOutcome,
        at: Instant,
        /**
         * Spec 0136 -- each player's numbers ([GameNumbers]), saved with the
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
                        // Spec 0136 -- how the game ended (Forge's loss reason), now kept.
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
     * By SEAT, because a display name is not an identity: two
     * players may share one, and "Pat won" would then be a record
     * of nothing. An alternate win (P6-AP) keeps Forge's sentence
     * for it, so the record says WHICH rule ended the game.
     */
    private fun summaryOf(outcome: GameOutcome): String =
        when (outcome.kind) {
            GameOutcome.WINNER -> {
                "winner:seat ${outcome.winningSeat} on turn ${outcome.turn}" +
                    (outcome.reason?.let { " ($it)" } ?: "") +
                    (outcome.concededSeat?.let { " (seat $it conceded)" } ?: "")
            }

            GameOutcome.DRAW -> {
                "draw on turn ${outcome.turn}"
            }

            else -> {
                "no result on turn ${outcome.turn}"
            }
        }

    /**
     * Spec 0056 — the server stopped under this match: FAILED_RUNTIME,
     * no result. Conditional on the match still being live; returns
     * whether this call was the one that ended it.
     */
    fun recordServerStopped(
        matchId: UUID,
        at: Instant,
    ): Boolean =
        dataSource.connection.use { connection ->
            // Spec 0056 — the restart's own code (MatchRecovery), and no summary: no result.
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
     * §6.17, TERMINATED — somebody ended this match deliberately.
     *
     * "Intentional operational termination that is not itself a
     * Forge game result", in §6.17's words, so `result_summary`
     * stays NULL. §6.153 is explicit that Arena must not declare
     * the opponent the winner without Forge's result, and an
     * abandoned game has none: nobody won it.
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

    /**
     * Each seat's deck, as card entries.
     *
     * Null when ANY seat's deck cannot be read, rather than a
     * partial list: starting a game with one player's deck missing
     * is worse than not starting. §6.12 already refused this at
     * launch, so reaching here means something changed in between.
     */
    fun seatsFor(match: Match): List<WorkerSeat>? =
        dataSource.connection.use { connection ->
            match.participants.map { participant ->
                val deckId = participant.deckId ?: return@use null
                val cards = entriesOf(connection, deckId)
                if (cards.isEmpty()) return@use null
                // The seat NUMBER is what the worker routes on,
                // and it travels from the frozen setup rather than
                // being an index into this list.
                WorkerSeat(
                    participant.displayName,
                    participant.seatNumber,
                    cards,
                    // Spec 0035 — every player follows the one stops rule.
                    stops = true,
                )
            }
        }

    /**
     * Seat → (card name → content hash) — §6.121, §6.126.
     *
     * The art each seat's OWN deck carries, which is what an
     * opponent ends up looking at when that seat plays a card.
     * Entries without art are left out rather than carried as
     * nulls: the exporter omits art it could not fetch and the
     * import succeeds anyway, so "no art" is ordinary.
     */
    fun artFor(match: Match): Map<Int, Map<String, String>> =
        dataSource.connection.use { connection ->
            match.participants
                .mapNotNull { participant ->
                    val deckId = participant.deckId ?: return@mapNotNull null
                    participant.seatNumber to artOf(connection, deckId)
                }.toMap()
        }

    /**
     * §6.33 — the PRINTING travels, not just the name.
     *
     * Phase 2 stored what Forge actually resolved alongside what
     * the package asked for. Sending the resolved values means the
     * match is played with the printing import agreed on, rather
     * than re-deriving it and risking a different answer.
     */
    private fun entriesOf(
        connection: Connection,
        deckId: UUID,
    ): List<DeckEntry> =
        connection
            .prepareStatement(
                """
                SELECT quantity, card_name, resolved_set, resolved_number,
                       source_text, line_number, section
                  FROM deck_entry
                 WHERE deck_id = ?
                 ORDER BY line_number
                """.trimIndent(),
            ).use { statement ->
                statement.setObject(1, deckId)
                statement.executeQuery().use { rows ->
                    buildList {
                        while (rows.next()) {
                            add(
                                DeckEntry(
                                    quantity = rows.getInt(1),
                                    name = rows.getString(2),
                                    setCode = rows.getString(3),
                                    collectorNumber = rows.getString(4),
                                    sourceText = rows.getString(5),
                                    lineNumber = rows.getInt(6),
                                    // Spec 0215 -- a sideboard line goes to the engine's sideboard.
                                    sideboard = rows.getString(7) == "SIDEBOARD",
                                ),
                            )
                        }
                    }
                }
            }
}

/**
 * The art rows of one deck, keyed by the name Forge will use.
 *
 * Top-level rather than a method because MatchRecords is already
 * at detekt's function ceiling, and this needs nothing from it
 * beyond the connection it is handed.
 */
private fun artOf(
    connection: Connection,
    deckId: UUID,
): Map<String, String> =
    connection
        .prepareStatement(
            """
            SELECT card_name, art_sha256, resolved_set, resolved_number
              FROM deck_entry
             WHERE deck_id = ? AND art_sha256 IS NOT NULL
            """.trimIndent(),
        ).use { statement ->
            statement.setObject(1, deckId)
            statement.executeQuery().use { rows ->
                buildMap {
                    while (rows.next()) {
                        put(rows.getString(1), rows.getString(2))
                        // P6-BD -- and by the printing Forge resolved, which
                        // is what a snapshot names ("M10/242"), so two
                        // printings of one card keep their own pictures.
                        val set = rows.getString(3)
                        val number = rows.getString(4)
                        if (set != null && number != null) {
                            put("${MatchArt.PRINTING}$set/$number|${rows.getString(1)}", rows.getString(2))
                        }
                    }
                }
            }
        } + faceArtOf(connection, deckId) + tokenArtOf(connection, deckId) +
        cropArtOf(connection, deckId).let {
            it + printingCropsOf(connection, deckId, it)
        }

/**
 * Spec 0051 — each picture's art crop, by the picture's name (a front
 * face, a back face, a token), lowercase, under a prefix of its own: the
 * table shows it in a card's art window when the card wears that picture.
 */
private fun cropArtOf(
    connection: Connection,
    deckId: UUID,
): Map<String, String> =
    connection.prepareStatement("SELECT face_name, art_sha256 FROM deck_crop_art WHERE deck_id = ?").use { statement ->
        statement.setObject(1, deckId)
        statement.executeQuery().use { rows ->
            buildMap {
                while (rows.next()) put(MatchArt.CROP + rows.getString(1), rows.getString(2))
            }
        }
    }

/**
 * Spec 0053 — a printing's own art crop, filed by the printing Forge built,
 * as [artOf] files its picture, so each Mountain's art window matches its
 * picture. The importer keeps it by the line's own printing
 * (`mountain [dd1-59]`); this finds the line and files it under
 * `crop:printing:DD1/59|mountain`.
 */
private fun printingCropsOf(
    connection: Connection,
    deckId: UUID,
    crops: Map<String, String>,
): Map<String, String> =
    connection
        .prepareStatement(
            """
            SELECT card_name, set_code, collector_number, resolved_set, resolved_number
              FROM deck_entry
             WHERE deck_id = ? AND set_code IS NOT NULL AND collector_number IS NOT NULL
               AND resolved_set IS NOT NULL AND resolved_number IS NOT NULL
            """.trimIndent(),
        ).use { statement ->
            statement.setObject(1, deckId)
            statement.executeQuery().use { rows ->
                buildMap {
                    while (rows.next()) {
                        val front = rows.getString(1).substringBefore(" // ").trim()
                        val crop = crops[MatchArt.CROP + printingKey(front, rows.getString(2), rows.getString(3))]
                        if (crop != null) {
                            val printing = "${rows.getString(4)}/${rows.getString(5)}"
                            put(MatchArt.cropOfPrinting(printing, front), crop)
                        }
                    }
                }
            }
        }

/**
 * §7.59 — the other faces' pictures (a back face, by its own name,
 * lowercase): what a card that has turned over shows. Filed under a
 * prefix of their own, so they never stand in for a front face.
 */
private fun faceArtOf(
    connection: Connection,
    deckId: UUID,
): Map<String, String> =
    connection.prepareStatement("SELECT face_name, art_sha256 FROM deck_face_art WHERE deck_id = ?").use { statement ->
        statement.setObject(1, deckId)
        statement.executeQuery().use { rows ->
            buildMap {
                while (rows.next()) put(MatchArt.FACE + rows.getString(1), rows.getString(2))
            }
        }
    }

/**
 * Spec 0022 — the token pictures a deck brought, by the token's front face
 * name, lowercase, under a prefix of their own: they dress only tokens.
 */
private fun tokenArtOf(
    connection: Connection,
    deckId: UUID,
): Map<String, String> =
    connection
        .prepareStatement(
            "SELECT token_name, art_sha256 FROM deck_token " +
                "WHERE deck_id = ? AND art_sha256 IS NOT NULL ORDER BY line_number",
        ).use { statement ->
            statement.setObject(1, deckId)
            statement.executeQuery().use { rows ->
                buildMap {
                    while (rows.next()) {
                        val name =
                            rows
                                .getString(1)
                                .substringBefore(" // ")
                                .trim()
                                .lowercase()
                        // The first line of a name wins, as a deck lists it.
                        putIfAbsent(MatchArt.TOKEN + name, rows.getString(2))
                    }
                }
            }
        }

/** Spec 0136 -- one batch: a row per player (match_player_numbers, V040; spec 0141's four counts, V041). */
private fun saveNumbers(
    connection: Connection,
    matchId: UUID,
    numbers: List<Pair<UUID, PlayerNumbers>>,
) {
    connection
        .prepareStatement(
            "INSERT INTO match_player_numbers (match_id, user_id, seat_number, damage_dealt, " +
                "most_damage_in_turn, highest_life, lowest_life, life_lost, life_gained, poison_given, " +
                "spells_cast, most_spells_in_turn, tokens_created, mulligans, life_at_end, opponent_life_at_end, " +
                "attack_turns, most_died_at_once, lands_at_end, most_basic_types) " +
                "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        ).use { statement ->
            for ((userId, n) in numbers) {
                statement.setObject(1, matchId)
                statement.setObject(2, userId)
                listOf(
                    n.seat,
                    n.damageDealt,
                    n.mostDamageInTurn,
                    n.highestLife,
                    n.lowestLife,
                    n.lifeLost,
                    n.lifeGained,
                    n.poisonGiven,
                    n.spellsCast,
                    n.mostSpellsInTurn,
                    n.tokensCreated,
                    n.mulligans,
                    n.lifeAtEnd,
                    n.opponentLifeAtEnd,
                    n.attackTurns,
                    n.mostDiedAtOnce,
                    n.landsAtEnd,
                    n.mostBasicTypes,
                ).forEachIndexed { i, value -> statement.setInt(i + FIRST_NUMBER, value) }
                statement.addBatch()
            }
            statement.executeBatch()
        }
}
