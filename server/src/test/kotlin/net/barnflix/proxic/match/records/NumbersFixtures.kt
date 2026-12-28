package net.barnflix.proxic.match.records

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import net.barnflix.proxic.match.worker.GameOutcome
import net.barnflix.proxic.match.worker.WorkerEvent
import java.io.File

/**
 * Spec 0136 -- recorded Mechanics Lab games for the numbers' tests
 * (protocol/fixtures/numbers/): each a real game's boards, both seats', in the
 * order the worker sent them, cut down to what a test of the tally needs (the
 * players, the round's life changes and moves, the turn, each seat's own hand,
 * and the battlefield, stack and graveyards on the boards with a life change),
 * and the GAME_ENDED where the game reached one. Made from the traces of
 * `scripts/lab/check-life-changes.py`, `check-game-flow.py krenko`,
 * `check-mulligan.py` and `check-combat-choices.py trample-two-blockers`.
 * Spec 0141 added the `board-*` games (only the fields the tally reads), cut
 * from the Lab's `wipes-wrath`, `combat-choices` trample-two-blockers and
 * `player-state` traces.
 */
object NumbersFixtures {
    private val folder = File("../protocol/fixtures/numbers")

    private fun frames(name: String): List<JsonObject> =
        File(
            folder,
            "$name.jsonl",
        ).readLines().filter { it.isNotBlank() }.map { Json.parseToJsonElement(it).jsonObject }

    /** Every board of the game, both seats, as the pump hands them on. */
    fun boards(name: String): List<WorkerEvent.Snapshot> =
        frames(name)
            .filter { it["type"]?.jsonPrimitive?.content == "MATCH_SNAPSHOT" }
            .map { WorkerEvent.Snapshot(it["seat"]!!.jsonPrimitive.int, it["state"]!!.jsonObject) }

    /** The game's end as GAME_ENDED said it, or null when the scenario stopped first. */
    fun ended(name: String): GameOutcome? =
        frames(name).firstOrNull { it["type"]?.jsonPrimitive?.content == "GAME_ENDED" }?.let {
            GameOutcome(
                it["outcome"]!!.jsonPrimitive.content,
                it["winningSeat"]?.jsonPrimitive?.int,
                it["turn"]!!.jsonPrimitive.int,
                lossReason = it["lossReason"]?.jsonPrimitive?.content,
            )
        }
}
