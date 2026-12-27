package net.barnflix.proxic.match.socket

import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.add
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import kotlinx.serialization.json.putJsonObject
import net.barnflix.proxic.match.worker.DecisionRefusal
import net.barnflix.proxic.match.worker.DecisionRequest
import net.barnflix.proxic.match.worker.WorkerEvent
import net.barnflix.proxic.match.worker.putLayout
import net.barnflix.proxic.start.BuildInfo
import java.util.UUID

// The messages a player's page gets, as they are written.

/** A message's head: the protocol's version, its type and its own id. Then its [body]. */
internal fun envelope(
    type: String,
    body: kotlinx.serialization.json.JsonObjectBuilder.() -> Unit,
): JsonObject =
    buildJsonObject {
        put("protocolVersion", BuildInfo.PROTOCOL_VERSION)
        put("type", type)
        put("messageId", UUID.randomUUID().toString())
        body()
    }

/**
 * §6.99 — the question, as the browser sees it.
 *
 * `actedForSeat` is included and `authorisedSeat` is not, which is
 * deliberate rather than an omission. The client is told WHOSE
 * decision this is, because under Mindslaver you need to know you
 * are playing somebody else's turn. It is not told who is
 * authorised, because that is the server's conclusion and the
 * client never gets to act on it (§6.38, §6.100) — this frame
 * only ever reaches the authorised user in the first place.
 */
fun decisionMessage(request: DecisionRequest): JsonObject =
    envelope("DECISION_REQUEST") {
        put("decisionId", request.decisionId)
        put("actedForSeat", request.actedForSeat)
        put("kind", request.kind)
        put("stateVersion", request.stateVersion)
        put("gameEpoch", request.gameEpoch)
        put("mandatory", request.mandatory)
        request.prompt?.let { put("prompt", it) }
        if (request.searchable) {
            put("searchable", true)
            put("optionCount", request.optionCount)
        }
        if (request.unavailable.isNotEmpty()) {
            putJsonObject("unavailable") { request.unavailable.forEach { (id, why) -> put(id, why) } }
        }
        request.notNow?.let { put("notNow", it) }
        request.owing?.let { put("owing", it) }
        // Spec 0097 -- why the last answer was refused, where the player acted.
        request.refused?.let { put("refused", it) }
        if (request.about.isNotEmpty()) {
            putJsonObject("about") { request.about.forEach { (key, value) -> put(key, value) } }
        }
        // Spec 0173 (Decision 35) -- the stack entry it belongs to while that resolves.
        request.resolving?.let { put("resolving", it) }
        // Spec 0005 — a response window: the asked player's own spell or
        // trigger is on top; their page counts down (Phase 8 Amendment 4).
        if (request.window) put("window", true)
        if (request.looking.isNotEmpty()) {
            putJsonArray("looking") { request.looking.forEach { add(it) } }
        }
        putLayout(request)
        putJsonArray("options") {
            request.options.forEach { option ->
                add(option.toJson())
            }
        }
    }

/**
 * P6-AG — what a search matched.
 *
 * `total` is how many names matched, of which `options` are the
 * best few: "and 212 more" tells the player to type more.
 */
fun decisionOptionsMessage(found: WorkerEvent.Options): JsonObject =
    envelope("DECISION_OPTIONS") {
        put("decisionId", found.decisionId)
        put("query", found.query)
        put("total", found.total)
        putJsonArray("options") {
            found.options.forEach { option ->
                add(option.toJson())
            }
        }
    }

/** A search that could not be made. Not an answer refused: nothing was answered. */
fun searchRefusedMessage(
    decisionId: Long,
    reason: DecisionRefusal,
): JsonObject =
    envelope("DECISION_SEARCH_REFUSED") {
        put("decisionId", decisionId)
        put("reason", reason.name)
    }

fun refusalMessage(
    decisionId: Long,
    reason: DecisionRefusal,
): JsonObject =
    envelope("DECISION_REFUSED") {
        put("decisionId", decisionId)
        put("reason", reason.name)
    }

/**
 * §6.40 — the viewer's own state, forwarded as the worker built it.
 *
 * Not rebuilt and not re-filtered. The worker removed what this
 * viewer may not see before serialising it (§6.42); re-deriving
 * anything here would be a second opinion about visibility.
 */
fun snapshotMessage(
    state: JsonObject,
    sentAt: Long? = null,
): JsonObject =
    envelope("MATCH_SNAPSHOT") {
        // P11-D6 (spec 0119) -- when this board was first sent to the seat
        // (ms, the server's clock): kept with it, so a board resent on a
        // resume carries the time it really happened. A time, nothing else.
        sentAt?.let { put("sentAt", it) }
        put("state", state)
    }

/** Nothing is waiting on you. Carries no game information at all. */
fun clearedMessage(): JsonObject = envelope("DECISION_CLEARED") { }

/**
 * Spec 0002 — the seat being asked, or `null`: nobody, the rules engine
 * is working. A seat number, and (Phase 9 Amendment 21) a fixed word for
 * what they are doing ([doingWord]); the question itself goes only to the
 * player it is for.
 */
fun askingMessage(
    seat: Int?,
    doing: String? = null,
    subject: String? = null,
): JsonObject =
    envelope("MATCH_ASKING") {
        if (seat == null) put("seat", kotlinx.serialization.json.JsonNull) else put("seat", seat)
        if (seat != null && doing != null) put("doing", doing)
        // Spec 0173 (Decision 39) -- what everyone can see it is about ([subjectWord]).
        if (seat != null && doing != null && subject != null) put("subject", subject)
    }

/** §6.110 — the greeting, before any decision. */
fun matchHelloMessage(
    matchId: UUID,
    seat: Int,
    away: java.time.Duration = net.barnflix.proxic.room.RoomTimeouts.active.away,
): JsonObject =
    envelope("MATCH_HELLO") {
        put("matchId", matchId.toString())
        put("seat", seat)
        // Spec 0047 — seat 0 is nobody's: a spectator.
        if (seat == 0) put("spectator", true)
        // Spec 0054 — when the page may offer "End the game": the
        // server's own setting, so the offer and the check agree.
        put("awayMinutes", away.toMinutes())
    }

/** The answer went in. Not a game event — a receipt. */
fun decisionAcceptedMessage(decisionId: Long): JsonObject =
    envelope("DECISION_ACCEPTED") {
        put("decisionId", decisionId)
    }
