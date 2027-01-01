package net.barnflix.proxic.match.worker

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.add
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import net.barnflix.proxic.deck.DeckEntry
import net.barnflix.proxic.start.BuildInfo
import java.util.UUID

// Reading and writing the worker's wire
//
// Split out of MatchWorker, which owns a process, a pipe and two
// threads and should not also own a parser. Everything here is a
// pure function over one frame, which is what makes it testable
// without spawning a 611 MB JVM.
//
// Nothing throws. A frame that does not read is null, and the
// caller drops it: the worker's stdout also carries Forge's own
// output, and a server that fell over on an unexpected line would
// be a server that fell over whenever Forge logged something new.

/** The question Forge is blocked on. */
fun readDecisionFrame(frame: JsonObject): DecisionRequest? =
    runCatching {
        DecisionRequest(
            decisionId =
                frame
                    .getValue("decisionId")
                    .jsonPrimitive.content
                    .toLong(),
            // BOTH seats, and neither inferred from the
            // other. A frame missing either is unreadable rather
            // than half-understood: guessing the authorised seat
            // is how a Mindslavered player answers for themselves.
            actedForSeat = frame.getValue("actedForSeat").jsonPrimitive.int,
            authorisedSeat = frame.getValue("authorisedSeat").jsonPrimitive.int,
            kind = frame["kind"]?.jsonPrimitive?.content ?: "unknown",
            stateVersion =
                frame
                    .getValue("stateVersion")
                    .jsonPrimitive.content
                    .toLong(),
            options = readOptions(frame["options"]),
            // Absent means optional, which is the safe default:
            // an older worker that does not send it cannot
            // accidentally make a decision unrefusable.
            mandatory = frame["mandatory"]?.jsonPrimitive?.contentOrNull?.toBoolean() ?: false,
            prompt = frame["prompt"]?.jsonPrimitive?.contentOrNull,
            searchable = frame["searchable"]?.jsonPrimitive?.contentOrNull?.toBoolean() ?: false,
            optionCount = frame["optionCount"]?.jsonPrimitive?.contentOrNull?.toIntOrNull() ?: 0,
            gameEpoch = frame["gameEpoch"]?.jsonPrimitive?.contentOrNull?.toIntOrNull() ?: 1,
            // Object id to reason; anything not a string pair is dropped.
            unavailable =
                (frame["unavailable"] as? JsonObject)
                    .orEmpty()
                    .mapNotNull { (objectId, reason) ->
                        (reason as? JsonPrimitive)?.contentOrNull?.let { objectId to it }
                    }.toMap(),
            notNow = frame["notNow"] as? JsonObject,
            owing = (frame["owing"] as? JsonPrimitive)?.contentOrNull,
            refused = (frame["refused"] as? JsonPrimitive)?.contentOrNull,
            about =
                (frame["about"] as? JsonObject)
                    .orEmpty()
                    .mapNotNull { (key, value) ->
                        (value as? JsonPrimitive)?.contentOrNull?.let { key to it }
                    }.toMap(),
            resolving = (frame["resolving"] as? JsonPrimitive)?.contentOrNull,
            subjectFor =
                (frame["subjectFor"] as? JsonObject)
                    .orEmpty()
                    .mapNotNull { (seat, id) ->
                        seat.toIntOrNull()?.let { at -> (id as? JsonPrimitive)?.contentOrNull?.let { at to it } }
                    }.toMap(),
            looking = (frame["looking"] as? JsonArray).orEmpty().mapNotNull { it as? JsonObject },
            arrange = frame["arrange"] as? JsonObject,
            window = (frame["window"] as? JsonPrimitive)?.booleanOrNull == true,
            picking = frame["picking"] as? JsonObject,
            // Seat numbers only; anything else is dropped.
            nextSeats =
                (frame["nextSeats"] as? JsonArray).orEmpty().mapNotNull {
                    (it as? JsonPrimitive)?.contentOrNull?.toIntOrNull()
                },
            earlier = (frame["earlier"] as? JsonArray)?.takeIf { it.isNotEmpty() },
        )
    }.getOrNull()

/** What a search found, for the seat that searched. */
fun readOptionsFrame(frame: JsonObject): WorkerEvent.Options? =
    runCatching {
        WorkerEvent.Options(
            decisionId =
                frame
                    .getValue("decisionId")
                    .jsonPrimitive.content
                    .toLong(),
            seat = frame.getValue("seat").jsonPrimitive.int,
            query = frame["query"]?.jsonPrimitive?.contentOrNull.orEmpty(),
            options = readOptions(frame["options"]),
            total = frame["total"]?.jsonPrimitive?.contentOrNull?.toIntOrNull() ?: 0,
        )
    }.getOrNull()

private fun readOptions(value: JsonElement?): List<DecisionOption> =
    (value as? JsonArray).orEmpty().mapNotNull { entry ->
        val option = entry as? JsonObject ?: return@mapNotNull null
        val actionId = option["actionId"]?.jsonPrimitive?.contentOrNull ?: return@mapNotNull null
        DecisionOption(
            actionId,
            option["label"]?.jsonPrimitive?.contentOrNull,
            objectId = option["objectId"]?.jsonPrimitive?.contentOrNull,
            // Only an explicit false: absent means payable.
            payable = option["payable"]?.jsonPrimitive?.contentOrNull != "false",
            missing = option["missing"]?.jsonPrimitive?.contentOrNull?.toIntOrNull(),
            yours = option["yours"]?.jsonPrimitive?.contentOrNull?.toIntOrNull(),
            cost = option["cost"]?.jsonPrimitive?.contentOrNull,
            types = option["types"]?.jsonPrimitive?.contentOrNull,
            use = option["use"] as? JsonObject,
            fight = option["fight"] as? JsonObject,
            role = option["role"]?.jsonPrimitive?.contentOrNull,
        )
    }

/** What Forge said, read without interpretation. */
fun readOutcomeFrame(frame: JsonObject): GameOutcome? =
    runCatching {
        GameOutcome(
            kind = frame.getValue("outcome").jsonPrimitive.content,
            // Absent for a draw, for a game with no outcome and
            // for a failure. Absent is NOT seat zero.
            winningSeat = frame["winningSeat"]?.jsonPrimitive?.contentOrNull?.toIntOrNull(),
            turn = frame["turn"]?.jsonPrimitive?.contentOrNull?.toIntOrNull() ?: 0,
            detail = frame["detail"]?.jsonPrimitive?.contentOrNull,
            reason = frame["reason"]?.jsonPrimitive?.contentOrNull,
            concededSeat = frame["concededSeat"]?.jsonPrimitive?.contentOrNull?.toIntOrNull(),
            lossReason = frame["lossReason"]?.jsonPrimitive?.contentOrNull,
            losses =
                (frame["losses"] as? JsonArray).orEmpty().map { it as JsonObject }.map { loss ->
                    SeatLoss(
                        seat = loss.getValue("seat").jsonPrimitive.int,
                        reason = loss.getValue("reason").jsonPrimitive.content,
                        turn = loss.getValue("turn").jsonPrimitive.int,
                    )
                },
        )
    }.getOrNull()

fun readDecisionId(frame: JsonObject): Long? = frame["decisionId"]?.jsonPrimitive?.contentOrNull?.toLongOrNull()

/**
 * The gate's reason, as this side's vocabulary.
 *
 * An unknown reason becomes NOT_PENDING rather than being
 * invented: both mean "your answer did not take", and the
 * alternative is a client told something the server made up.
 */
fun readRefusal(frame: JsonObject): DecisionRefusal =
    runCatching {
        DecisionRefusal.valueOf(frame.getValue("detail").jsonPrimitive.content)
    }.getOrDefault(DecisionRefusal.NOT_PENDING)

/**
 * What the worker is told to start.
 *
 * Card NAMES and printings, not deck ids: the worker has no database, and
 * its decks are built from the stored resolution.
 */
fun startGameFrame(
    matchId: UUID,
    seats: List<WorkerSeat>,
): JsonObject =
    buildJsonObject {
        put("protocolVersion", BuildInfo.PROTOCOL_VERSION)
        put("type", "START_GAME")
        put("messageId", UUID.randomUUID().toString())
        put("matchId", matchId.toString())
        putJsonArray("players") {
            seats.forEach { seat ->
                add(
                    buildJsonObject {
                        put("displayName", seat.displayName)
                        // The identity the worker routes decisions on.
                        put("seatNumber", seat.seatNumber)
                        put("cards", cardsOf(seat))
                        if (seat.stops) put("stops", true)
                        seat.computer?.let { put("computer", it) }
                        // TEST ONLY. Only MatchRuntime attaches
                        // one, and only with PROXIC_TEST_DEALS on.
                        seat.deal?.let { deal ->
                            put(
                                "labDeal",
                                buildJsonObject {
                                    putJsonArray("hand") { deal.hand.forEach { add(it) } }
                                    putJsonArray("top") { deal.top.forEach { add(it) } }
                                    // Only when named, so an older worker's deal is unchanged.
                                    if (deal.battlefield.isNotEmpty()) {
                                        putJsonArray("battlefield") { deal.battlefield.forEach { add(it) } }
                                    }
                                    // The same: only when named.
                                    if (deal.cantPayYet.isNotEmpty()) {
                                        putJsonArray("cantPayYet") { deal.cantPayYet.forEach { add(it) } }
                                    }
                                    // The random picks and dice, only when named.
                                    if (deal.contraptions.isNotEmpty()) {
                                        putJsonArray("contraptions") { deal.contraptions.forEach { add(it) } }
                                    }
                                    if (deal.attractions.isNotEmpty()) {
                                        putJsonArray("attractions") { deal.attractions.forEach { add(it) } }
                                    }
                                    if (deal.dice.isNotEmpty()) {
                                        putJsonArray("dice") { deal.dice.forEach { add(it) } }
                                    }
                                },
                            )
                        }
                    },
                )
            }
        }
    }

private fun cardsOf(seat: WorkerSeat): JsonArray =
    buildJsonArray {
        seat.cards.forEach { card ->
            add(
                buildJsonObject {
                    put("name", card.name)
                    card.setCode?.let { put("set", it) }
                    card.collectorNumber?.let { put("number", it) }
                    put("quantity", card.quantity)
                    // A sideboard card is dealt to the player's sideboard, a commander to the command zone.
                    if (card.section != DeckEntry.MAIN) put("section", card.section)
                },
            )
        }
    }

/**
 * A search, for the seat the SERVER authorised.
 *
 * Not an answer: the gate is not touched and nothing in the game
 * moves. The seat is the server's for the same reason an answer's
 * is.
 */
fun decisionSearchFrame(
    decisionId: Long,
    seat: Int,
    query: String,
): JsonObject =
    buildJsonObject {
        put("protocolVersion", BuildInfo.PROTOCOL_VERSION)
        put("type", "DECISION_SEARCH")
        put("messageId", UUID.randomUUID().toString())
        put("decisionId", decisionId)
        put("seat", seat)
        put("query", query)
    }

/**
 * An answer the SERVER authorised.
 *
 * `seat` and `stateVersion` are the server's, never the browser's. A client
 * that could name its own state version could defeat the staleness check
 * simply by naming the current one.
 */
fun decisionResponseFrame(
    decisionId: Long,
    seat: Int,
    stateVersion: Long,
    actionId: String?,
): JsonObject =
    buildJsonObject {
        put("protocolVersion", BuildInfo.PROTOCOL_VERSION)
        put("type", "DECISION_RESPONSE")
        put("messageId", UUID.randomUUID().toString())
        put("decisionId", decisionId)
        put("seat", seat)
        put("stateVersion", stateVersion)
        // Absent means PASS, which is an answer and not the
        // absence of one.
        actionId?.let { put("actionId", it) }
    }
