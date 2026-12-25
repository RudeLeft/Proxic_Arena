package net.barnflix.proxic.deck

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.add
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonObject
import net.barnflix.proxic.BuildInfo
import net.barnflix.proxic.ServerConfig
import net.barnflix.proxic.warnCoded
import org.slf4j.LoggerFactory
import java.io.File
import java.nio.file.Files
import java.nio.file.StandardCopyOption
import java.security.MessageDigest

// The deck rules the Deck Builder follows — spec 0021 (owner 2026-10-27).
//
// The Deck Builder page's card search and deck check read this document
// (specs 0273 and 0276), so a Forge update reaches both by itself. Until
// spec 0291 the Windows app downloaded it too. Two halves, from their two
// owners:
//
//   format  -- OpenFormat's own constants and its basic-land list (and, spec
//              0215, its sideboard rules), so this
//              document and import can never disagree (FMT-002, FMT-004);
//   cards, editions, setCodes -- the Forge worker's CARD_POOL answer, the
//              cards and printings this Forge loaded and the set codes its
//              own lookup accepts (ARCH-001: no Forge in this process).
//
// Asking the worker costs a process (~3 s, ~611 MB), so the pool is asked
// once per Forge commit and kept under /data/deck-rules. Import stays the
// authority: this document only lets the Deck Builder say it first.

/** The document as the server builds it, from its data root and worker. */
fun deckRulesOf(config: ServerConfig) = DeckRules(File(config.dataRoot), CardResolver(config)::cardPool)

class DeckRules(
    dataRoot: File,
    /** Asks a worker for CARD_POOL; null when none answered. */
    private val pool: () -> JsonObject?,
    private val forgeCommit: String = BuildInfo.FORGE_COMMIT,
    private val forgeRelease: String = BuildInfo.FORGE_RELEASE,
    private val arenaVersion: String = BuildInfo.PROXIC_VERSION,
) {
    /** One built document: its version (changes when the rules do), and its bytes. */
    class Document(
        val version: String,
        val json: ByteArray,
    )

    private val log = LoggerFactory.getLogger(DeckRules::class.java)
    private val folder = File(dataRoot, "deck-rules")
    private val lock = Any()

    @Volatile
    private var built: Document? = null

    /** The document, built on first use; null when no worker could answer. */
    fun document(): Document? {
        built?.let { return it }
        synchronized(lock) {
            built?.let { return it }
            val cards = storedPool() ?: askPool() ?: return null
            return assemble(cards).also { built = it }
        }
    }

    /** Where this Forge's pool is kept. A new worker revision asks again. */
    private fun poolFile() = File(folder, "pool-r$POOL_REVISION-$forgeCommit.json")

    private fun storedPool(): JsonObject? {
        val file = poolFile()
        if (!file.isFile) return null
        return runCatching { JSON.parseToJsonElement(file.readText()) as JsonObject }
            .onFailure { log.warnCoded("CARD_POOL_FAILED", "ignoring an unreadable deck-rules pool at {}", file) }
            .getOrNull()
    }

    private fun askPool(): JsonObject? {
        val answer = pool() ?: return null
        val cards =
            buildJsonObject {
                POOL_PARTS.forEach { part -> answer[part]?.let { put(part, it) } }
            }
        if (POOL_PARTS.any { cards[it] == null }) {
            log.warnCoded("CARD_POOL_FAILED", "the card pool answer was missing a part; not keeping it")
            return null
        }
        // Written beside its destination and moved over it, so a crash
        // never leaves half a pool that would be read back as a whole one.
        folder.mkdirs()
        val temporary = File(folder, poolFile().name + ".tmp")
        temporary.writeText(JSON.encodeToString(JsonObject.serializer(), cards))
        Files.move(
            temporary.toPath(),
            poolFile().toPath(),
            StandardCopyOption.REPLACE_EXISTING,
            StandardCopyOption.ATOMIC_MOVE,
        )
        return cards
    }

    private fun assemble(cards: JsonObject): Document {
        val format = formatPart()
        val version = versionOf(format)
        val document =
            buildJsonObject {
                put("rulesVersion", version)
                put("arenaVersion", arenaVersion)
                put("forgeRelease", forgeRelease)
                put("forgeCommit", forgeCommit)
                put("format", format)
                POOL_PARTS.forEach { part -> put(part, cards.getValue(part)) }
            }
        val json = JSON.encodeToString(JsonObject.serializer(), document).toByteArray(Charsets.UTF_8)
        log.info(
            "deck rules {} ready: {} cards, {} bytes",
            version,
            (cards["cards"] as? JsonArray)?.size ?: 0,
            json.size,
        )
        return Document(version, json)
    }

    /** Changes whenever the Forge, the pool's shape or any format rule can. */
    private fun versionOf(format: JsonElement): String {
        val digest = MessageDigest.getInstance("SHA-256")
        digest.update("$forgeCommit\nr$POOL_REVISION\n$format".toByteArray(Charsets.UTF_8))
        return digest.digest().take(8).joinToString("") { "%02x".format(it) }
    }

    companion object {
        /**
         * Raised when CARD_POOL's answer changes shape or meaning, so a kept pool
         * is asked again. 2: printings in Forge's preferred order (spec 0022).
         * 3: each edition's own type, so that order is real (spec 0023), and
         * `printingMatters` on a card whose printing changes it (spec 0024).
         * Neither changes the Forge commit, so without this the kept pool and
         * the ETag would never refresh. 4: `sideboard` (USES or COMPANION) on a
         * card that uses one (spec 0215). 5: cards that use stickers are in the
         * pool (spec 0218).
         */
        const val POOL_REVISION = 5

        private val POOL_PARTS = listOf("cards", "editions", "setCodes")
        private val JSON = kotlinx.serialization.json.Json { ignoreUnknownKeys = true }

        /** Open Format as the Deck Builder needs it, from OpenFormat's own constants. */
        fun formatPart(): JsonObject =
            buildJsonObject {
                put("name", "Open Format")
                put("minCards", OpenFormat.MIN_CARDS)
                put("maxCards", OpenFormat.MAX_CARDS)
                put("maxCopies", OpenFormat.MAX_COPIES)
                // FMT-004: the names exempt from the copy limit, and only
                // those -- never "any number" cards like Relentless Rats.
                put(
                    "unlimitedCopies",
                    buildJsonArray { OpenFormat.BASIC_LAND_NAMES.sorted().forEach { add(it) } },
                )
                // Spec 0215 (Phase 12 Decision 90): an optional sideboard, after a
                // `// Sideboard` line, of up to `maxCards` (a companion one of
                // them), with at most `maxCopies` of a card in the deck and
                // sideboard together (`unlimitedCopies` exempt). Kept only when
                // something in the deck uses it: a card the pool marks
                // `sideboard` "USES" in the deck, or one marked "COMPANION" in
                // the sideboard; otherwise left out at import, no pictures kept.
                // Was `false` (no sideboard) until this spec.
                putJsonObject("sideboard") {
                    put("maxCards", OpenFormat.MAX_SIDEBOARD)
                    put("copiesCountWithMain", true)
                    put("companionCounts", true)
                    put("marker", DeckListParser.SIDEBOARD_MARKER)
                    put("onlyWhenUsed", true)
                    put("leftOutNote", SIDEBOARD_LEFT_OUT)
                }
                // Spec 0024: import keeps any printing of a listed card, so
                // the Deck Builder need not swap one -- except a card marked
                // `printingMatters`, which must be a printing listed for it.
                put("anyPrinting", true)
                putJsonObject("sideDecks") {
                    OpenFormat.SIDE_DECKS.toSortedMap().forEach { (section, least) ->
                        putJsonObject(section) {
                            put("minCards", least)
                            put("maxCopies", OpenFormat.SIDE_DECK_MAX_COPIES)
                        }
                    }
                }
            }
    }
}
