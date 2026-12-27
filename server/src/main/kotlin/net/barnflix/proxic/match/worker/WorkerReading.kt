package net.barnflix.proxic.match.worker

import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonPrimitive

/** Spec 0236 -- the messages a game can't go on without (MatchWorker.lostFrame). */
internal val NEEDED = setOf("DECISION_REQUEST", "GAME_ENDED", "GAME_STARTED")

/** The messages that become an event each ([readEvent]). */
internal val READ_AS_EVENTS =
    setOf("DECISION_REQUEST", "MATCH_SNAPSHOT", "MATCH_STEP", "GAME_ENDED", "DECISION_ACCEPTED", "DECISION_OPTIONS")

internal const val UNREADABLE_FIELD = "a field is missing or of the wrong kind"

/** A worker line that is cut short: which message it was; null for a line that is not the worker's. */
internal fun brokenFrame(line: String): String? =
    // Forge may print a line of its own that starts with a brace.
    if (line.contains("\"protocolVersion\"")) NEEDED.firstOrNull { line.contains("\"$it\"") } ?: "a message" else null

/** What a message of a [READ_AS_EVENTS] type says happened; null when it can't be read. */
internal fun readEvent(
    type: String?,
    frame: JsonObject,
): WorkerEvent? =
    when (type) {
        "DECISION_REQUEST" -> readDecisionFrame(frame)?.let { WorkerEvent.Decision(it) }

        "GAME_ENDED" -> readOutcomeFrame(frame)?.let { WorkerEvent.Ended(it) }

        "DECISION_ACCEPTED" -> readDecisionId(frame)?.let { WorkerEvent.Answered(it) }

        "DECISION_OPTIONS" -> readOptionsFrame(frame)

        // A board for one seat, or (AMENDMENT 13) a step for everyone.
        else -> readState(frame)
    }

/** §6.40 — one seat's view, carried through unchanged. */
private fun readState(frame: JsonObject): WorkerEvent? =
    if (frame["type"]?.jsonPrimitive?.content == "MATCH_STEP") {
        (frame["state"] as? JsonObject)?.let { WorkerEvent.Step(it) }
    } else {
        readSnapshot(frame)
    }

private fun readSnapshot(frame: JsonObject): WorkerEvent.Snapshot? {
    val seat = frame["seat"]?.jsonPrimitive?.content?.toIntOrNull() ?: return null
    val state = frame["state"] as? JsonObject ?: return null
    return WorkerEvent.Snapshot(seat, state)
}
