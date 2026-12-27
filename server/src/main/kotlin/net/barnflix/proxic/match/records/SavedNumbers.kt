package net.barnflix.proxic.match.records

import java.sql.Connection
import java.util.UUID

/** Spec 0136 -- the first of the numbers' columns in the insert (after match and user). */
private const val FIRST_NUMBER = 3

/** Spec 0136 -- one batch: a row per player (match_player_numbers, V040; spec 0141's four counts, V041). */
internal fun saveNumbers(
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
