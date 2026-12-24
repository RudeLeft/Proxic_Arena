package net.barnflix.proxic.deck

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import net.barnflix.proxic.cards.cardKey
import java.util.Locale

// Spec 0275 (Phase 13 step 6) -- the engine's deck rules document (spec 0021,
// /api/deck-rules) read once per version for the deck column's check: which
// cards the engine plays, the side deck each goes to, whether its printing
// matters (and which printings it has), and how it uses a sideboard. The
// same document the import's own check and the search file's "playable" come
// from, so the page and Put in Deck Depot read one source.

/** One card the engine plays, as the deck rules document lists it. */
data class PoolCard(
    val name: String,
    /** CONTRAPTIONS or ATTRACTIONS, as the engine reads it; null for the main deck. */
    val section: String?,
    val printingMatters: Boolean,
    /** USES or COMPANION (spec 0215); null for neither. */
    val sideboard: String?,
    /** "EDITION NUMBER", the engine's own edition codes. */
    val printings: Set<String>,
)

/** The document's cards by the engine's name key, and the set codes its lookup accepts. */
class DeckPool(
    private val cards: Map<String, PoolCard>,
    /** A set code (upper case) to the engine's edition code. */
    private val setCodes: Map<String, String>,
) {
    /** The card [name] names, by its front face's key; null when the engine does not play it. */
    fun card(name: String): PoolCard? = cards[cardKey(name)]

    /** Spec 0024 -- a printing the engine has for [card]: any, unless its printing matters. */
    fun hasPrinting(
        card: PoolCard,
        set: String?,
        number: String?,
    ): Boolean {
        if (!card.printingMatters || set == null) return true
        val edition = setCodes[set.uppercase(Locale.ROOT)] ?: return false
        return if (number == null) {
            card.printings.any { it.startsWith("$edition ") }
        } else {
            "$edition $number" in card.printings
        }
    }

    companion object {
        private val JSON = Json { ignoreUnknownKeys = true }

        @Volatile
        private var kept: Pair<String, DeckPool>? = null

        /** The pool of [document], read once per version. */
        fun of(document: DeckRules.Document): DeckPool {
            kept?.takeIf { it.first == document.version }?.let { return it.second }
            val parsed = parse(JSON.parseToJsonElement(String(document.json, Charsets.UTF_8)) as JsonObject)
            kept = document.version to parsed
            return parsed
        }

        internal fun parse(document: JsonObject): DeckPool {
            val cards = HashMap<String, PoolCard>()
            for (element in document["cards"] as? JsonArray ?: JsonArray(emptyList())) {
                val one = element as? JsonObject ?: continue
                val name = one.text("name") ?: continue
                val card =
                    PoolCard(
                        name = name,
                        section = one.text("section"),
                        printingMatters = one.text("printingMatters") == "true",
                        sideboard = one.text("sideboard"),
                        printings =
                            (one["printings"] as? JsonArray)
                                ?.mapNotNull { (it as? JsonPrimitive)?.content }
                                ?.toSet()
                                .orEmpty(),
                    )
                cards.putIfAbsent(cardKey(name), card)
                (one["faces"] as? JsonArray)?.forEach { face ->
                    (face as? JsonPrimitive)?.content?.let { cards.putIfAbsent(cardKey(it), card) }
                }
            }
            cards.remove("")
            val codes =
                (document["setCodes"] as? JsonObject)
                    ?.mapNotNull { (code, edition) -> (edition as? JsonPrimitive)?.content?.let { code to it } }
                    ?.toMap()
                    .orEmpty()
            return DeckPool(cards, codes)
        }

        private fun JsonObject.text(key: String): String? = (this[key] as? JsonPrimitive)?.content
    }
}
