package net.barnflix.proxic.deck.check

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import net.barnflix.proxic.base.warnCoded
import net.barnflix.proxic.start.BuildInfo
import net.barnflix.proxic.start.ServerConfig
import org.slf4j.LoggerFactory
import java.io.File
import java.nio.file.Files
import java.nio.file.StandardCopyOption
import java.security.MessageDigest
import java.util.concurrent.TimeUnit
import java.util.concurrent.locks.ReentrantLock

// The deck rules the Deck Builder follows.
//
// The Deck Builder page's card search and deck check read these,
// so a Forge update reaches both by itself: the Forge worker's
// CARD_POOL answer, the cards this Forge loaded and the set codes its own
// lookup accepts (ARCH-001: no Forge in this process). Open Format's numbers
// stay in OpenFormat, which the check asks; here they only make the version.
//
// Asking the worker costs a process (~3 s, ~611 MB), so the pool is asked
// once per Forge commit and kept under /data/deck-rules. Import stays the
// authority: the page only says it first.

/** The rules as the server reads them, from its data root and worker. */
fun deckRulesOf(config: ServerConfig) = DeckRules(File(config.dataRoot), CardResolver(config)::cardPool)

class DeckRules(
    dataRoot: File,
    /** Asks a worker for CARD_POOL; null when none answered. */
    private val pool: () -> JsonObject?,
    private val forgeCommit: String = BuildInfo.FORGE_COMMIT,
    /** Open Format's numbers and basic lands, as text. */
    private val format: String = OPEN_FORMAT,
    private val nanoTime: () -> Long = System::nanoTime,
) {
    /** The rules read once: their version (changes when they can), the cards, and the set codes. */
    class Document(
        val version: String,
        val cards: JsonArray,
        val setCodes: JsonObject,
    )

    private val log = LoggerFactory.getLogger(DeckRules::class.java)
    private val folder = File(dataRoot, "deck-rules")
    private val lock = ReentrantLock()

    @Volatile
    private var built: Document? = null

    /** When the worker last gave no pool. */
    private var failedAt: Long? = null

    /**
     * The rules, read on first use; null when no worker could answer. Asking can take minutes, so
     * whoever asks within [ASK_AGAIN_NANOS] of a failure is told at once.
     */
    fun document(): Document? {
        built?.let { return it }
        // One asks the worker, for minutes: the others are not kept waiting for it on a thread each.
        if (!lock.tryLock(WAIT_SECONDS, TimeUnit.SECONDS)) return null
        try {
            built?.let { return it }
            if (failedAt?.let { nanoTime() - it < ASK_AGAIN_NANOS } == true) return null
            val cards = storedPool() ?: askPool()
            failedAt = if (cards == null) nanoTime() else null
            return cards?.let(::assemble).also { built = it }
        } finally {
            lock.unlock()
        }
    }

    /** The rules when they can be read at once; null while only a worker, in its minutes, could answer. */
    fun ready(): Document? = built ?: if (poolFile().isFile) document() else null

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
        val document =
            Document(version(), cards.getValue("cards") as JsonArray, cards.getValue("setCodes") as JsonObject)
        log.info("deck rules {} ready: {} cards", document.version, document.cards.size)
        return document
    }

    /** Changes whenever the Forge, the pool's shape or any format rule can. */
    private fun version(): String {
        val digest = MessageDigest.getInstance("SHA-256")
        digest.update("$forgeCommit\nr$POOL_REVISION\n$format".toByteArray(Charsets.UTF_8))
        return digest.digest().take(8).joinToString("") { "%02x".format(it) }
    }

    companion object {
        private const val WAIT_SECONDS = 10L

        /**
         * Raised when CARD_POOL's answer changes shape or meaning, so a kept pool
         * is asked again. 2: printings in Forge's preferred order.
         * 3: each edition's own type, so that order is real, and
         * `printingMatters` on a card whose printing changes it.
         * Neither changes the Forge commit, so without this the kept pool and
         * the version would never change. 4: `sideboard` (USES or COMPANION) on a
         * card that uses one. 5: cards that use stickers are in the
         * pool. 6: `computerAvoids` on a card the engine's computer player
         * can't use well.
         */
        const val POOL_REVISION = 6

        private val ASK_AGAIN_NANOS = TimeUnit.MINUTES.toNanos(1)
        private val POOL_PARTS = listOf("cards", "setCodes")
        private val JSON = Json { ignoreUnknownKeys = true }

        internal val OPEN_FORMAT =
            with(OpenFormat) {
                listOf(
                    MIN_CARDS,
                    MAX_CARDS,
                    MAX_COPIES,
                    MAX_SIDEBOARD,
                    SIDE_DECKS,
                    SIDE_DECK_MAX_COPIES,
                    BASIC_LAND_NAMES,
                ).joinToString("\n")
            }
    }
}
