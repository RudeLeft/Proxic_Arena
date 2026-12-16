package net.barnflix.proxic.deck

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
import net.barnflix.proxic.ServerConfig
import org.slf4j.LoggerFactory
import java.io.File
import java.util.Locale
import java.util.UUID
import java.util.concurrent.TimeUnit

// Card resolution through the Forge worker — PHASE_02 §2.46–§2.49.
//
// The server does not own a card database and never will: Forge is
// the authority on what a card is (AGENTS ARCH-001). Resolution is a
// question asked of a worker process, not a lookup done here.

/** Spec 0012 — colour identity letters, in WUBRG order. */
private val COLOR_LETTERS = Regex("^W?U?B?R?G?$")

/** The worker's " (NOT_FOUND)" after an unresolved name in BUILD_DECK's reply. */
private val STATUS_SUFFIX = Regex("""\s*\([A-Z_]+\)$""")

/** Spec 0215 -- a deck line's section word for the worker: a sideboard card. */
internal const val SIDEBOARD_SECTION = "SIDEBOARD"

/** Spec 0129 -- the worker's status for a card that uses stickers, after its name in BUILD_DECK's reply. */
private const val STICKERS_SUFFIX = " (USES_STICKERS)"

/** What Forge said about one requested entry. */
data class CardResolution(
    val name: String,
    val status: Status,
    val detail: String?,
    val actualSet: String? = null,
    val actualNumber: String? = null,
    /** PHASE_07 Amendment 10 — LAND, CREATURE or SPELL, as Forge reads the card. */
    val category: String? = null,
    /**
     * Phase 8 Amendment 3 — CONTRAPTIONS or ATTRACTIONS for a card that goes
     * to its own deck, as Forge reads it; null for the main deck.
     */
    val section: String? = null,
    /** Spec 0008 — the face a two-faced card turns over to, as Forge names it. */
    val backFace: String? = null,
    /** Spec 0012 — the card's colour identity as Forge reads it, "WUBRG" letters ("" colourless). */
    val colors: String? = null,
    /**
     * Spec 0024 — the card's printing changes what it does (an Attraction's
     * lights), as Forge reads it; such a card must come in a printing Forge has.
     */
    val printingMatters: Boolean = false,
    /**
     * Spec 0053 — the printing this answer was asked for: a deck line's own
     * set and collector number. Two lines of one card in two printings are
     * two questions, and each line keeps its own answer.
     */
    val requestedSet: String? = null,
    val requestedNumber: String? = null,
    /**
     * Spec 0215 -- how the card uses a sideboard, as Forge's script reads it:
     * [USES_SIDEBOARD] (it reaches outside the game, or puts a card there) or
     * [COMPANION]; null for neither.
     */
    val sideboard: String? = null,
) {
    /** Spec 0053 — the key the asking deck line finds this answer by. */
    val key: String get() = resolutionKey(name, requestedSet, requestedNumber)

    /**
     * Spec 0024 — a deck may hold this card as the entry asks. Forge knows the
     * printing, or knows the card and the printing does not change it: the
     * player's printing and picture are kept and Forge plays the one it
     * recorded (`actualSet`/`actualNumber`). Supersedes PHASE_02 D2/§2.94 for
     * printings, by owner decision 2026-10-27.
     */
    val playable: Boolean
        get() = status == Status.RESOLVED || (status == Status.PRINTING_MISMATCH && !printingMatters)

    /**
     * Spec 0129: USES_STICKERS -- Forge has the card, and it uses stickers,
     * which aren't playable yet (owner 2026-11-29): refused like a card
     * Forge does not know, in its own words.
     */
    enum class Status { RESOLVED, NOT_FOUND, PRINTING_MISMATCH, UNAVAILABLE, USES_STICKERS }

    companion object {
        /** Spec 0114 (W2-099, W2-100): the card checker could not be asked, said once for the deck. */
        const val NOT_CHECKED = "The cards could not be checked just now. Try sending the deck again in a minute."

        /**
         * Spec 0114 (W2-001, W2-101) -- a player's words for each answer,
         * keyed on the answer's status, so no text of the rules engine's
         * reaches a player unmapped. Null when there is nothing to say.
         */
        fun wordsFor(status: Status): String? =
            when (status) {
                Status.RESOLVED -> null
                Status.NOT_FOUND -> "Arena doesn't know this card yet."
                Status.PRINTING_MISMATCH -> "Arena doesn't have this printing of this card."
                Status.UNAVAILABLE -> "The cards could not be checked just now."
                Status.USES_STICKERS -> "This card uses stickers, which aren't playable yet."
            }

        /**
         * Spec 0129 -- a card that uses stickers, by name, in the owner's
         * words (2026-11-29 canvas, Option A): "_____ Goblin uses stickers,
         * which aren't playable yet. Take it out to play this deck."
         */
        fun stickerWords(name: String): String = "$name $STICKER_WORDS"

        private const val STICKER_WORDS = "uses stickers, which aren't playable yet. Take it out to play this deck."

        /** Spec 0215 -- the worker's word for a card that reaches outside the game or puts a card there. */
        const val USES_SIDEBOARD = "USES"

        /** Spec 0215 -- the worker's word for a companion. */
        const val COMPANION = "COMPANION"
    }
}

/**
 * Spec 0053 — one card in one printing: the name and the line's own set and
 * collector number, lowercase. Four Mountain printings are four keys.
 */
internal fun resolutionKey(
    name: String,
    set: String?,
    number: String?,
): String = listOf(name, set.orEmpty(), number.orEmpty()).joinToString("|").lowercase(Locale.ROOT)

/** Spec 0053 — the key this line's answer is filed under. */
internal val DeckEntry.resolutionKey: String get() = resolutionKey(name, setCode, collectorNumber)

/**
 * Spec 0053 — each answer labelled with the printing it was asked for. The
 * worker answers the cards in the order they were asked, one each.
 */
private fun List<CardResolution>.asked(entries: List<DeckEntry>): List<CardResolution> =
    mapIndexed { index, answer ->
        val entry = entries.getOrNull(index)
        if (entry == null || !entry.name.equals(answer.name, ignoreCase = true)) {
            answer
        } else {
            answer.copy(requestedSet = entry.setCode, requestedNumber = entry.collectorNumber)
        }
    }

/** What Forge's own deck contains (PHASE_02 §2.92–§2.94). */
data class ForgeDeckBuild(
    val totalCards: Int,
    val countsByName: Map<String, Int>,
    val unresolved: List<String>,
    /** Spec 0129 -- of [unresolved], the cards that use stickers. */
    val stickers: List<String> = emptyList(),
    /** Phase 8 Amendment 3 — contraption and attraction cards: name to section. */
    val sections: Map<String, String> = emptyMap(),
    /** False when the card checker could not be asked at all (spec 0114: said once, not as a card). */
    val checked: Boolean = true,
)

class CardResolver(
    private val config: ServerConfig,
    /**
     * Spec 0126 -- the command that starts one card checker for a jar.
     * Production always uses [workerCommand]; only a test passes a
     * stand-in checker process here.
     */
    private val command: (File) -> List<String> = { workerCommand(it, config.forgeResRoot) },
) {
    private val log = LoggerFactory.getLogger(CardResolver::class.java)
    private val json = Json { ignoreUnknownKeys = true }

    /**
     * Resolve every distinct entry in a deck: each card in each printing the
     * deck holds it in (spec 0053), so a line keeps the printing it asked
     * for. Find a line's answer by [DeckEntry.resolutionKey].
     *
     * One worker per call. Loading Forge costs ~2.8 s and ~611 MB,
     * so the whole deck is asked in ONE request rather than one
     * process per card — sixty-five workers would be 40 GB.
     *
     * Never throws. A worker that cannot start produces
     * [CardResolution.Status.UNAVAILABLE] for every entry, because
     * an import failing is a result and a 500 is not (§1.66).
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

        return runCatching { ask(distinct, File(jar), timeoutSeconds) }
            .getOrElse { failure ->
                log.warn("card resolution failed: {}", failure.javaClass.simpleName)
                unavailable(distinct, "the card checker could not be reached")
            }.asked(distinct)
    }

    private fun unavailable(
        entries: List<DeckEntry>,
        why: String,
    ): List<CardResolution> {
        // The reason is for the log; a player is told the same words whatever it was (W2-100).
        log.warn("card checker unavailable: {}", why)
        val words = CardResolution.wordsFor(CardResolution.Status.UNAVAILABLE)
        return entries.map { CardResolution(it.name, CardResolution.Status.UNAVAILABLE, words) }
    }

    /**
     * Build the deck in Forge and report what FORGE sees.
     *
     * PHASE_02 §2.92-§2.94. The counts come from Forge's own card
     * pool, not from the numbers Arena sent: comparing Arena's
     * numbers to Arena's numbers would prove nothing.
     */
    fun buildDeck(
        entries: List<DeckEntry>,
        timeoutSeconds: Long = 120,
    ): ForgeDeckBuild {
        val jar = config.forgeWorkerJar
        if (jar.isNullOrBlank() || !File(jar).isFile) {
            log.warn("card checker unavailable: not configured")
            return ForgeDeckBuild(0, emptyMap(), emptyList(), checked = false)
        }
        val request =
            buildJsonObject {
                put("protocolVersion", net.barnflix.proxic.BuildInfo.PROTOCOL_VERSION)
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
                                    // Spec 0215 -- a sideboard card goes to Forge's sideboard.
                                    if (entry.sideboard) put("section", SIDEBOARD_SECTION)
                                },
                            )
                        }
                    },
                )
            }

        val reply =
            runCatching { exchange(request, File(jar), timeoutSeconds) }
                .onFailure { log.warn("card checker failed: request=BUILD_DECK {}", it.toString()) }
                .getOrNull()
                ?: return ForgeDeckBuild(0, emptyMap(), emptyList(), checked = false)

        if (reply["type"]?.jsonPrimitive?.content != "DECK_BUILT") {
            log.warn("card checker could not build the deck: reply type {}", reply["type"]?.jsonPrimitive?.content)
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
            // The worker writes "Name (NOT_FOUND)"; a player reads the name only (W2-107).
            unresolved =
                reply["unresolved"]
                    ?.jsonArray
                    ?.map { it.jsonPrimitive.content.replace(STATUS_SUFFIX, "") }
                    .orEmpty(),
            stickers =
                reply["unresolved"]
                    ?.jsonArray
                    ?.map { it.jsonPrimitive.content }
                    ?.filter { it.endsWith(STICKERS_SUFFIX) }
                    ?.map { it.removeSuffix(STICKERS_SUFFIX) }
                    .orEmpty(),
            sections =
                reply["sections"]
                    ?.jsonObject
                    ?.mapValues { it.value.jsonPrimitive.content }
                    ?.filterValues { it in OpenFormat.SIDE_DECKS }
                    .orEmpty(),
        )
    }

    /**
     * Spec 0021 -- every card and printing this Forge accepts, as the
     * worker loaded them (CARD_POOL), or null when no worker answered.
     *
     * Generous on time: the answer is the whole card pool, ~3.5 MB.
     */
    fun cardPool(timeoutSeconds: Long = 180): JsonObject? {
        val jar = config.forgeWorkerJar
        if (jar.isNullOrBlank() || !File(jar).isFile) return null
        val request =
            buildJsonObject {
                put("protocolVersion", net.barnflix.proxic.BuildInfo.PROTOCOL_VERSION)
                put("type", "CARD_POOL")
                put("messageId", UUID.randomUUID().toString())
            }
        val reply =
            runCatching { exchange(request, File(jar), timeoutSeconds) }
                .onFailure { log.warn("card pool failed: {}", it.javaClass.simpleName) }
                .getOrNull() ?: return null
        return reply.takeIf { it["type"]?.jsonPrimitive?.content == "CARD_POOL" }
    }

    /**
     * Send one request to a fresh worker and return its reply frame.
     *
     * One process per exchange. Forge costs ~2.8 s and ~611 MB to
     * load, so the caller asks for a whole deck at once rather than
     * a card at a time.
     */
    private fun exchange(
        request: JsonObject,
        jar: File,
        timeoutSeconds: Long,
    ): JsonObject? {
        // Spec 0126: the tail of stderr is kept (a few KB) so a silent
        // checker can say why; it was discarded before.
        val run =
            CheckerRun(
                request = request["type"]?.jsonPrimitive?.content ?: "?",
                process = ProcessBuilder(command(jar)).start(),
                timeoutSeconds = timeoutSeconds,
            )
        val process = run.process
        try {
            val reader = process.inputStream.bufferedReader()
            val writer = process.outputStream.bufferedWriter()
            // The worker announces WORKER_READY unprompted.
            if (readLine(reader, process, timeoutSeconds) == null) {
                log.warn(run.silence("WORKER_READY"))
                return null
            }
            writer.write(json.encodeToString(JsonObject.serializer(), request))
            writer.write("\n")
            writer.flush()
            val reply = readLine(reader, process, timeoutSeconds)
            val frame = reply?.let { runCatching { json.parseToJsonElement(it).jsonObject }.getOrNull() }
            if (frame == null) {
                val step = if (reply == null) "reply" else "unreadable reply"
                log.warn(run.silence(step))
            }
            return frame
        } finally {
            shutdown(process)
        }
    }

    private fun ask(
        entries: List<DeckEntry>,
        jar: File,
        timeoutSeconds: Long,
    ): List<CardResolution> {
        val process =
            ProcessBuilder(command(jar))
                // Forge logs its 33,980-script load to stderr. Discarded
                // here; a match's worker keeps its own, in match-logs/
                // (MatchWorker.kt's stderrTarget).
                .redirectError(ProcessBuilder.Redirect.DISCARD)
                .start()

        try {
            val reader = process.inputStream.bufferedReader()
            val writer = process.outputStream.bufferedWriter()

            // The worker announces WORKER_READY unprompted.
            readLine(reader, process, timeoutSeconds)
                ?: return unavailable(entries, "the card checker did not start")

            val messageId = UUID.randomUUID().toString()
            writer.write(json.encodeToString(JsonObject.serializer(), resolveCardsRequest(entries, messageId)))
            writer.write("\n")
            writer.flush()

            // The first load of the card database is ~2.8 s, and a
            // cold filesystem on the Unraid array is slower, so the
            // timeout is generous rather than tight.
            val reply =
                readLine(reader, process, timeoutSeconds)
                    ?: return unavailable(entries, "the card checker did not answer in time")

            return parse(reply, entries)
        } finally {
            shutdown(process)
        }
    }

    private fun parse(
        reply: String,
        entries: List<DeckEntry>,
    ): List<CardResolution> {
        val frame =
            runCatching { json.parseToJsonElement(reply).jsonObject }.getOrNull()
                ?: return unavailable(entries, "the card checker sent an unreadable reply")

        if (frame["type"]?.jsonPrimitive?.content != "CARDS_RESOLVED") {
            return unavailable(entries, "the card checker could not resolve the deck")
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
                // Spec 0114 (W2-101): fixed words by status; the worker's own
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
            )
        }
    }

    private fun readLine(
        reader: java.io.BufferedReader,
        process: Process,
        seconds: Long,
    ): String? {
        val deadline = System.currentTimeMillis() + seconds * 1000
        while (System.currentTimeMillis() < deadline) {
            if (reader.ready()) return reader.readLine()
            if (!process.isAlive && !reader.ready()) return null
            Thread.sleep(50)
        }
        return null
    }

    private fun shutdown(process: Process) {
        runCatching {
            process.outputStream.use { it.write("{\"type\":\"SHUTDOWN\"}\n".toByteArray()) }
        }
        if (!process.waitFor(5, TimeUnit.SECONDS)) {
            // ~611 MB per worker: a leaked one is not a small leak.
            process.destroyForcibly()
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
        put("protocolVersion", net.barnflix.proxic.BuildInfo.PROTOCOL_VERSION)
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
