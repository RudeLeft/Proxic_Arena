package net.barnflix.proxic.deck.check

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import net.barnflix.proxic.base.warnCoded
import net.barnflix.proxic.deck.DeckEntry
import net.barnflix.proxic.start.BuildInfo
import net.barnflix.proxic.start.ServerConfig
import org.slf4j.LoggerFactory
import java.io.File
import java.util.UUID
import java.util.concurrent.TimeUnit

// Card resolution through the Forge worker.
//
// The engine decides what is playable; the card list is for search only
// (AGENTS CARD-001): Forge is the authority on what a card is
// (ARCH-001). Resolution is a question asked of a worker process, never a
// lookup in the card list.

/** Colour identity letters, in WUBRG order. */
private val COLOR_LETTERS = Regex("^W?U?B?R?G?$")

/** The worker's " (NOT_FOUND)" after an unresolved name in BUILD_DECK's reply. */
private val STATUS_SUFFIX = Regex("""\s*\([A-Z_]+\)$""")

/** The most of a card's type line or rules text kept (the longest printed text is ~1,000). */
internal const val WORDS_MAX = 4000

/** A deck line's section word for the worker: a sideboard card. */
internal const val SIDEBOARD_SECTION = "SIDEBOARD"

class CardResolver(
    private val config: ServerConfig,
    /**
     * The command that starts one card checker for a jar.
     * Production always uses [workerCommand]; only a test passes a
     * stand-in checker process here.
     */
    internal val command: (File) -> List<String> = { workerCommand(it, config.forgeResRoot) },
) {
    internal val log = LoggerFactory.getLogger(CardResolver::class.java)
    internal val json = Json { ignoreUnknownKeys = true }

    /**
     * Resolve every distinct entry in a deck: each card in each printing the
     * deck holds it in, so a line keeps the printing it asked
     * for. Find a line's answer by [DeckEntry.resolutionKey].
     *
     * One worker per call. Loading Forge costs ~2.8 s and ~611 MB,
     * so the whole deck is asked in ONE request rather than one
     * process per card — sixty-five workers would be 40 GB.
     *
     * A checker that dies without an answer (Java itself crashed
     * on one) is asked once more in the time that is left: one
     * that stayed silent to the end leaves none.
     *
     * Never throws. A worker that cannot start produces
     * [CardResolution.Status.UNAVAILABLE] for every entry, because
     * an import failing is a result and a 500 is not.
     */
    fun resolve(
        entries: List<DeckEntry>,
        timeoutSeconds: Long = 120,
    ): List<CardResolution> {
        val distinct = entries.distinctBy { it.resolutionKey }
        if (distinct.isEmpty()) return emptyList()

        val jar = config.forgeWorkerJar
        if (jar.isNullOrBlank() || !File(jar).isFile) {
            return unavailable(distinct, "the card checker is not configured").asked(distinct)
        }

        val request = resolveCardsRequest(distinct, UUID.randomUUID().toString())
        val deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(timeoutSeconds)
        val ask = {
            runCatching { exchange(request, File(jar), TimeUnit.NANOSECONDS.toSeconds(deadline - System.nanoTime())) }
                .onFailure { log.warnCoded("CARD_CHECK_FAILED", "card resolution failed: {}", it.toString()) }
                .getOrNull()
        }
        val frame = ask() ?: if (System.nanoTime() < deadline) ask() else null
        return parse(frame, distinct).asked(distinct)
    }

    private fun unavailable(
        entries: List<DeckEntry>,
        why: String,
    ): List<CardResolution> {
        // The reason is for the log; a player is told the same words whatever it was.
        log.warnCoded("CARD_CHECKER_UNAVAILABLE", "card checker unavailable: {}", why)
        val words = CardResolution.wordsFor(CardResolution.Status.UNAVAILABLE)
        return entries.map { CardResolution(it.name, CardResolution.Status.UNAVAILABLE, words) }
    }

    /**
     * Build the deck in Forge and report what FORGE sees.
     *
     * The counts come from Forge's own card
     * pool, not from the numbers Arena sent: comparing Arena's
     * numbers to Arena's numbers would prove nothing.
     */
    fun buildDeck(
        entries: List<DeckEntry>,
        timeoutSeconds: Long = 120,
    ): ForgeDeckBuild {
        val jar = config.forgeWorkerJar
        if (jar.isNullOrBlank() || !File(jar).isFile) {
            log.warnCoded("CARD_CHECKER_UNAVAILABLE", "card checker unavailable: not configured")
            return ForgeDeckBuild(0, emptyMap(), emptyList(), checked = false)
        }
        val request =
            buildJsonObject {
                put("protocolVersion", BuildInfo.PROTOCOL_VERSION)
                put("type", "BUILD_DECK")
                put("messageId", UUID.randomUUID().toString())
                put(
                    "cards",
                    buildJsonArray {
                        entries.forEach { entry ->
                            add(
                                buildJsonObject {
                                    put("name", entry.name)
                                    entry.setCode?.let { put("set", it) }
                                    entry.collectorNumber?.let { put("number", it) }
                                    put("quantity", entry.quantity)
                                    // A sideboard card goes to Forge's sideboard.
                                    if (entry.sideboard) put("section", SIDEBOARD_SECTION)
                                },
                            )
                        }
                    },
                )
            }

        val reply =
            runCatching { exchange(request, File(jar), timeoutSeconds) }
                .onFailure {
                    log.warnCoded(
                        "CARD_CHECK_FAILED",
                        "card checker failed: request=BUILD_DECK {}",
                        it.toString(),
                    )
                }.getOrNull()
                ?: return ForgeDeckBuild(0, emptyMap(), emptyList(), checked = false)

        if (reply["type"]?.jsonPrimitive?.content != "DECK_BUILT") {
            log.warnCoded(
                "CARD_CHECK_FAILED",
                "card checker could not build the deck: reply type {}",
                reply["type"]?.jsonPrimitive?.content,
            )
            return ForgeDeckBuild(0, emptyMap(), emptyList(), checked = false)
        }
        return ForgeDeckBuild(
            totalCards = reply["totalCards"]?.jsonPrimitive?.content?.toIntOrNull() ?: 0,
            countsByName =
                reply["countsByName"]
                    ?.jsonObject
                    ?.mapValues {
                        it.value.jsonPrimitive.content
                            .toIntOrNull() ?: 0
                    }.orEmpty(),
            // The worker writes "Name (NOT_FOUND)"; a player reads the name only.
            unresolved =
                reply["unresolved"]
                    ?.jsonArray
                    ?.map { it.jsonPrimitive.content.replace(STATUS_SUFFIX, "") }
                    .orEmpty(),
            sections =
                reply["sections"]
                    ?.jsonObject
                    ?.mapValues { it.value.jsonPrimitive.content }
                    ?.filterValues { it in OpenFormat.SIDE_DECKS }
                    .orEmpty(),
            names =
                reply["names"]
                    ?.jsonObject
                    ?.mapValues { it.value.jsonPrimitive.content }
                    .orEmpty(),
        )
    }

    /**
     * Every card and printing this Forge accepts, as the
     * worker loaded them (CARD_POOL), or null when no worker answered.
     *
     * Generous on time: the answer is the whole card pool, ~3.5 MB.
     */
    fun cardPool(timeoutSeconds: Long = 180): JsonObject? {
        val jar = config.forgeWorkerJar
        if (jar.isNullOrBlank() || !File(jar).isFile) return null
        val request =
            buildJsonObject {
                put("protocolVersion", BuildInfo.PROTOCOL_VERSION)
                put("type", "CARD_POOL")
                put("messageId", UUID.randomUUID().toString())
            }
        val reply =
            runCatching { exchange(request, File(jar), timeoutSeconds) }
                .onFailure { log.warnCoded("CARD_POOL_FAILED", "card pool failed: {}", it.toString()) }
                .getOrNull() ?: return null
        val type = reply["type"]?.jsonPrimitive?.content
        if (type != "CARD_POOL") log.warnCoded("CARD_POOL_FAILED", "card pool failed: reply type {}", type)
        return reply.takeIf { type == "CARD_POOL" }
    }

    private fun parse(
        frame: JsonObject?,
        entries: List<DeckEntry>,
    ): List<CardResolution> {
        if (frame == null) return unavailable(entries, "the card checker gave no answer")

        val type = frame["type"]?.jsonPrimitive?.content
        if (type != "CARDS_RESOLVED") {
            return unavailable(entries, "the card checker could not resolve the deck: reply type $type")
        }

        val cards: JsonArray =
            frame["cards"]?.jsonArray
                ?: return unavailable(entries, "the card checker sent no results")

        return cards.map { element ->
            val card = element.jsonObject
            val status =
                runCatching {
                    CardResolution.Status.valueOf(
                        card["status"]?.jsonPrimitive?.content ?: "UNAVAILABLE",
                    )
                }.getOrDefault(CardResolution.Status.UNAVAILABLE)
            CardResolution(
                name = card["name"]?.jsonPrimitive?.content ?: "",
                status = status,
                // Fixed words by status; the worker's own
                // detail is never passed on to a player.
                detail = CardResolution.wordsFor(status),
                actualSet = (card["actualSet"] as? JsonPrimitive)?.content,
                actualNumber = (card["actualNumber"] as? JsonPrimitive)?.content,
                category =
                    (card["category"] as? JsonPrimitive)
                        ?.content
                        ?.takeIf { it in setOf("LAND", "CREATURE", "SPELL") },
                backFace = (card["backFace"] as? JsonPrimitive)?.content,
                colors =
                    (card["colors"] as? JsonPrimitive)
                        ?.content
                        ?.takeIf { COLOR_LETTERS.matches(it) },
                section =
                    (card["section"] as? JsonPrimitive)
                        ?.content
                        ?.takeIf { it in OpenFormat.SIDE_DECKS },
                printingMatters = (card["printingMatters"] as? JsonPrimitive)?.booleanOrNull == true,
                sideboard =
                    (card["sideboard"] as? JsonPrimitive)
                        ?.content
                        ?.takeIf { it == CardResolution.USES_SIDEBOARD || it == CardResolution.COMPANION },
                typeLine = (card["typeLine"] as? JsonPrimitive)?.content?.take(WORDS_MAX),
                rulesText = (card["rulesText"] as? JsonPrimitive)?.content?.take(WORDS_MAX),
                cardName = (card["cardName"] as? JsonPrimitive)?.content,
            )
        }
    }
}

/**
 * The RESOLVE_CARDS frame for one deck's distinct entries. Outside the
 * class: detekt counts a class's functions, and this one needs nothing of it.
 */
private fun resolveCardsRequest(
    entries: List<DeckEntry>,
    messageId: String,
): JsonObject =
    buildJsonObject {
        put("protocolVersion", BuildInfo.PROTOCOL_VERSION)
        put("type", "RESOLVE_CARDS")
        put("messageId", messageId)
        put(
            "cards",
            buildJsonArray {
                entries.forEach { entry ->
                    add(
                        buildJsonObject {
                            put("name", entry.name)
                            entry.setCode?.let { put("set", it) }
                            entry.collectorNumber?.let { put("number", it) }
                        },
                    )
                }
            },
        )
    }
