package net.barnflix.proxic.deck.check

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import net.barnflix.proxic.cards.cardKey
import java.util.Locale

// The engine's deck rules (DeckRules) read once per version for the deck column's check: which
// cards the engine plays, the side deck each goes to, whether its printing
// matters (and which printings it has), and how it uses a sideboard. The
// same rules the search file's "playable" comes from, so the page and Put in
// Deck Depot read one source.

/** One card the engine plays, as the deck rules list it. */
data class PoolCard(
    val name: String,
    /** CONTRAPTIONS or ATTRACTIONS, as the engine reads it; null for the main deck. */
    val section: String?,
    val printingMatters: Boolean,
    /** USES or COMPANION; null for neither. */
    val sideboard: String?,
    /** "EDITION NUMBER", the engine's own edition codes. */
    val printings: Set<String>,
    /** The engine's computer player doesn't know how to use it. */
    val computerAvoids: Boolean = false,
)

/** The rules' cards by the engine's name key, and the set codes its lookup accepts. */
class DeckPool(
    private val cards: Map<String, PoolCard>,
    /** A set code (upper case) to the engine's edition code. */
    private val setCodes: Map<String, String>,
) {
    /** The card [name] names, by its front face's key; null when the engine does not play it. */
    fun card(name: String): PoolCard? = cards[cardKey(name)]

    /** A printing the engine has for [card]: any, unless its printing matters. */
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
        @Volatile
        private var kept: Pair<String, DeckPool>? = null

        /** The pool of [document], read once per version. */
        fun of(document: DeckRules.Document): DeckPool {
            kept?.takeIf { it.first == document.version }?.let { return it.second }
            val parsed = parse(document)
            kept = document.version to parsed
            return parsed
        }

        private fun parse(document: DeckRules.Document): DeckPool {
            val cards = HashMap<String, PoolCard>()
            for (element in document.cards) {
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
                        computerAvoids = one.text("computerAvoids") == "true",
                    )
                cards.putIfAbsent(cardKey(name), card)
                (one["faces"] as? JsonArray)?.forEach { face ->
                    (face as? JsonPrimitive)?.content?.let { cards.putIfAbsent(cardKey(it), card) }
                }
            }
            cards.remove("")
            val codes =
                document.setCodes
                    .mapNotNull { (code, edition) -> (edition as? JsonPrimitive)?.content?.let { code to it } }
                    .toMap()
            return DeckPool(cards, codes)
        }

        private fun JsonObject.text(key: String): String? = (this[key] as? JsonPrimitive)?.content
    }
}
