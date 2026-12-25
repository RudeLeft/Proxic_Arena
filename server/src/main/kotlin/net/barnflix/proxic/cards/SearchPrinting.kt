package net.barnflix.proxic.cards

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import java.text.Normalizer

// Spec 0273 -- one printing as the search file (SearchFile.kt) needs it, and
// the engine's playable names, read from the deck rules document.

/** One printing of the live list, as the search file needs it. */
data class SearchPrinting(
    val id: String,
    val oracleId: String?,
    val name: String,
    val nameSearch: String,
    val typeLine: String,
    val oracleTextSearch: String,
    val manaCost: String,
    val backManaCost: String,
    val cmc: Double,
    val power: String?,
    val toughness: String?,
    val loyalty: String?,
    val defense: String?,
    val backPower: String?,
    val backToughness: String?,
    val backLoyalty: String?,
    val backDefense: String?,
    val colorsMask: Int,
    val backColorsMask: Int?,
    val identityMask: Int,
    val producedMask: Int,
    val traitFlags: Int,
    /** Scryfall's keywords, as its JSON array. */
    val keywords: String,
    val layout: String?,
    val contentKind: String,
    /** A mana cost on the card or on any face (a rules mana value of 0 with no cost is not one). */
    val hasManaCost: Boolean,
    val reserved: Boolean,
    val gameChanger: Boolean,
    /** Scryfall's status by format, as its JSON object. */
    val legalities: String,
    val setCode: String,
    val setName: String?,
    val setType: String?,
    val universesBeyond: Boolean,
    val collectorNumber: String,
    val rarity: String?,
    val releasedAt: String?,
    val lang: String,
    /** Scryfall's games, comma-joined. */
    val games: String,
) {
    companion object {
        /** The same printing from a card the list loaded (tests build the file without a database). */
        fun of(
            row: CardRow,
            universesBeyond: Boolean,
        ) = SearchPrinting(
            id = row.id.toString(),
            oracleId = row.oracleId?.toString(),
            name = row.name,
            nameSearch = row.nameSearch,
            typeLine = row.typeLine,
            oracleTextSearch = row.oracleTextSearch,
            manaCost = row.manaCost,
            backManaCost = row.backManaCost,
            cmc = row.cmc,
            power = row.power,
            toughness = row.toughness,
            loyalty = row.loyalty,
            defense = row.defense,
            backPower = row.backPower,
            backToughness = row.backToughness,
            backLoyalty = row.backLoyalty,
            backDefense = row.backDefense,
            colorsMask = row.colorsMask,
            backColorsMask = row.backColorsMask,
            identityMask = row.identityMask,
            producedMask = row.producedMask,
            traitFlags = row.traitFlags,
            keywords = row.keywords,
            layout = row.layout,
            contentKind = row.contentKind,
            hasManaCost = hasManaCost(row.manaCost, row.cardFaces),
            reserved = row.reserved,
            gameChanger = row.gameChanger,
            legalities = row.legalities,
            setCode = row.setCode,
            setName = row.setName,
            setType = row.setType,
            universesBeyond = universesBeyond,
            collectorNumber = row.collectorNumber,
            rarity = row.rarity,
            releasedAt = row.releasedAt,
            lang = row.lang,
            games = row.games,
        )

        /** The Windows app's `_has_meaningful_mana_cost`: a cost on the card, or on any of its faces. */
        fun hasManaCost(
            manaCost: String,
            cardFaces: String,
        ): Boolean {
            if (manaCost.isNotBlank()) return true
            if (cardFaces.length <= 2) return false
            val faces = runCatching { Json.parseToJsonElement(cardFaces) as? JsonArray }.getOrNull() ?: return false
            return faces.any { face -> (face as? JsonObject)?.text("mana_cost")?.isNotBlank() == true }
        }
    }
}

/** The deck rules' playable names: the key of every card and face the engine can play. */
fun playableNames(cards: JsonArray): Set<String> =
    buildSet {
        for (card in cards) {
            val one = card as? JsonObject ?: continue
            one.text("name")?.let { add(cardKey(it)) }
            (one["faces"] as? JsonArray)?.forEach { face ->
                (face as? JsonPrimitive)?.content?.let { add(cardKey(it)) }
            }
        }
        remove("")
    }

/**
 * The engine's name key, as the Windows Deck Builder derives it (its
 * deck/arena_support.py `card_key`): the front face, accents stripped,
 * lower case, apostrophes and commas dropped, any other run of characters
 * that are not a-z or 0-9 one underscore.
 */
fun cardKey(name: String): String {
    val front = name.split(" // ", limit = 2)[0].trim()
    val out = StringBuilder()
    for (c in Normalizer.normalize(front, Normalizer.Form.NFKD)) {
        if (Character.getType(c) == Character.NON_SPACING_MARK.toInt()) continue
        val lower = c.lowercaseChar()
        if (lower == '\'' || lower == '’' || lower == ',') continue
        if (lower in 'a'..'z' || lower in '0'..'9') {
            out.append(lower)
        } else if (out.isNotEmpty() && out.last() != '_') {
            out.append('_')
        }
    }
    return out.toString().trim('_')
}
