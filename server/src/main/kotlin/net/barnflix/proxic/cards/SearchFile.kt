package net.barnflix.proxic.cards

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonPrimitive
import java.io.ByteArrayOutputStream
import java.io.OutputStreamWriter
import java.io.Writer
import java.util.zip.GZIPOutputStream

// Spec 0273 (Phase 13 P13-04) -- the Deck Builder's search file.
//
// The page searches in the player's browser (Decision 140 Q2): it downloads
// this file once per card list update, builds the Windows Deck Builder's
// bitset index from it in a background worker (frontend/src/search/), and
// answers every filter, count and result there. The file carries what every
// filter and the results read, and nothing else:
//
//   cards      one entry per distinct card (the same card in several sets and
//              languages is written once): names, type line, rules text for
//              matching, costs, stats of both faces, colour masks, trait flags,
//              keywords, layout, and whether the engine can play it;
//   sets       one entry per set: code, name, type, crossover mark;
//   printings  one entry per printing, in the Windows app's result order
//              (name, ASCII case ignored), each naming its card, set and
//              legality;
//   formats    Scryfall's formats, in the lists' order (spec 0287);
//   legalities the distinct sets of statuses: a letter for each format;
//   catalogs   Scryfall's catalogs and the rules' supertypes, as kept.
//
// "Playable" is the engine's answer, read from the deck rules document
// (spec 0021, the same source the Windows Deck Builder used): a card is
// playable when its front face's name key is one of the engine's card or face
// names. Nothing in a game or a deck check reads this file (AGENTS CARD-001).

/** The search file's shape; raised when what it carries changes, so every browser fetches it again. */
const val SEARCH_FILE_FORMAT = 2

/**
 * The Windows app's result order: `name COLLATE NOCASE` (A-Z folded, every
 * other character by its code point). It names no order among printings of
 * one name; Arena's is the newest first, then set code, collector number and id.
 */
val SEARCH_ORDER: Comparator<SearchPrinting> =
    Comparator<SearchPrinting> { a, b -> noCase(a.name, b.name) }
        .thenComparing({ p -> p.releasedAt.orEmpty() }, Comparator.reverseOrder())
        .thenComparing { p: SearchPrinting -> p.setCode }
        .thenComparing { p: SearchPrinting -> p.collectorNumber }
        .thenComparing { p: SearchPrinting -> p.id }

private fun noCase(
    a: String,
    b: String,
): Int {
    val x = a.codePoints().map(::asciiLower).toArray()
    val y = b.codePoints().map(::asciiLower).toArray()
    for (i in 0 until minOf(x.size, y.size)) {
        if (x[i] != y[i]) return x[i].compareTo(y[i])
    }
    return x.size.compareTo(y.size)
}

private fun asciiLower(c: Int) = if (c in 'A'.code..'Z'.code) c + ('a' - 'A') else c

/** The search file as gzipped JSON. */
fun searchFile(
    id: String,
    listDate: String?,
    printings: List<SearchPrinting>,
    catalogs: Map<String, List<String>>,
    playable: (String) -> Boolean,
): ByteArray {
    val ordered = printings.sortedWith(SEARCH_ORDER)
    val cards = LinkedHashMap<List<Any?>, Int>()
    val sets = LinkedHashMap<List<Any?>, Int>()
    val cardOf = IntArray(ordered.size)
    val setOf = IntArray(ordered.size)
    val statuses = ordered.map { it.legalities }.distinct().associateWith(Formats::statuses)
    val formats = Formats.ordered(statuses.values.flatMap { it.keys }.toSet())
    val letters = statuses.mapValues { (_, of) -> formats.joinToString("") { STATUS_LETTERS[of[it.key]] ?: "-" } }
    val legalities = letters.values.distinct().sorted()
    ordered.forEachIndexed { i, p ->
        cardOf[i] = cards.getOrPut(cardTuple(p)) { cards.size }
        setOf[i] = sets.getOrPut(listOf(p.setCode, p.setName, p.setType, p.universesBeyond)) { sets.size }
    }
    val out = ByteArrayOutputStream()
    OutputStreamWriter(GZIPOutputStream(out), Charsets.UTF_8).buffered(1 shl 16).use { w ->
        w.write("{\"format\":$SEARCH_FILE_FORMAT,\"id\":")
        w.string(id)
        w.write(",\"list\":")
        w.string(listDate)
        w.write(",\"catalogs\":{")
        catalogs.entries.sortedBy { it.key }.forEachIndexed { i, (name, values) ->
            if (i > 0) w.write(",")
            w.string(name)
            w.write(":")
            w.strings(values)
        }
        w.write("},\"cards\":{")
        val tuples = cards.keys.toList()
        CARD_COLUMNS.forEachIndexed { column, name ->
            if (column > 0) w.write(",")
            w.string(name)
            w.write(":")
            w.column(tuples.map { it[column] })
        }
        w.write(",\"playable\":")
        w.column(tuples.map { playable(cardKey(it[0] as String)) })
        w.write("},\"sets\":{")
        val setRows = sets.keys.toList()
        listOf("code", "name", "type", "universesBeyond").forEachIndexed { column, name ->
            if (column > 0) w.write(",")
            w.string(name)
            w.write(":")
            w.column(setRows.map { it[column] })
        }
        w.write("},\"formats\":{\"key\":")
        w.strings(formats.map { it.key })
        w.write(",\"name\":")
        w.strings(formats.map { it.name })
        w.write("},\"legalities\":")
        w.strings(legalities)
        w.write(",\"printings\":{\"card\":")
        w.column(cardOf.toList())
        w.write(",\"set\":")
        w.column(setOf.toList())
        w.write(",\"legality\":")
        val at = legalities.withIndex().associate { (i, one) -> one to i }
        w.column(ordered.map { at[letters[it.legalities]] })
        w.write(",\"id\":")
        w.column(ordered.map { it.id })
        w.write(",\"number\":")
        w.column(ordered.map { it.collectorNumber })
        w.write(",\"rarity\":")
        w.column(ordered.map { it.rarity })
        w.write(",\"released\":")
        w.column(ordered.map { it.releasedAt })
        w.write(",\"lang\":")
        w.column(ordered.map { it.lang })
        w.write(",\"games\":")
        w.column(ordered.map { p -> GAMES.withIndex().sumOf { (bit, game) -> if (game in p.games) 1 shl bit else 0 } })
        w.write("}}")
    }
    return out.toByteArray()
}

/** Scryfall's games, as bits 1, 2 and 4 of a printing's `games`. */
private val GAMES = listOf("paper", "arena", "mtgo")

/** A status in the file's `legalities`; "-" where Scryfall gives none. */
private val STATUS_LETTERS = mapOf("legal" to "l", "restricted" to "r", "banned" to "b", "not_legal" to "n")

/** The per-card columns, in [cardTuple]'s order. `name` must stay first (the playable key reads it). */
private val CARD_COLUMNS =
    listOf(
        "name",
        "nameSearch",
        "oracleId",
        "typeLine",
        "oracleText",
        "manaCost",
        "backManaCost",
        "cmc",
        "power",
        "toughness",
        "loyalty",
        "defense",
        "backPower",
        "backToughness",
        "backLoyalty",
        "backDefense",
        "colors",
        "backColors",
        "identity",
        "produced",
        "traits",
        "keywords",
        "layout",
        "kind",
        "hasManaCost",
        "reserved",
        "gameChanger",
    )

private fun cardTuple(p: SearchPrinting): List<Any?> =
    listOf(
        p.name,
        p.nameSearch,
        p.oracleId,
        p.typeLine,
        p.oracleTextSearch,
        p.manaCost,
        p.backManaCost,
        p.cmc,
        p.power,
        p.toughness,
        p.loyalty,
        p.defense,
        p.backPower,
        p.backToughness,
        p.backLoyalty,
        p.backDefense,
        p.colorsMask,
        p.backColorsMask,
        p.identityMask,
        p.producedMask,
        p.traitFlags,
        keywordList(p.keywords),
        p.layout,
        p.contentKind,
        p.hasManaCost,
        p.reserved,
        p.gameChanger,
    )

private fun keywordList(json: String): List<String> =
    (runCatching { Json.parseToJsonElement(json) }.getOrNull() as? JsonArray)
        ?.mapNotNull { (it as? JsonPrimitive)?.content?.takeIf(String::isNotEmpty) }
        .orEmpty()

private fun Writer.column(values: List<Any?>) {
    write("[")
    values.forEachIndexed { i, value ->
        if (i > 0) write(",")
        value(value)
    }
    write("]")
}

@Suppress("UNCHECKED_CAST")
private fun Writer.value(value: Any?) {
    when (value) {
        null -> {
            write("null")
        }

        is String -> {
            string(value)
        }

        is Boolean -> {
            write(if (value) "1" else "0")
        }

        is Int -> {
            write(value.toString())
        }

        is Double -> {
            write(
                if (value == Math.rint(value) &&
                    !value.isInfinite()
                ) {
                    value.toLong().toString()
                } else {
                    value.toString()
                },
            )
        }

        is List<*> -> {
            strings(value as List<String>)
        }

        else -> {
            error("no JSON for ${value::class}")
        }
    }
}

private fun Writer.strings(values: List<String>) {
    write("[")
    values.forEachIndexed { i, value ->
        if (i > 0) write(",")
        string(value)
    }
    write("]")
}

private fun Writer.string(value: String?) {
    if (value == null) return write("null")
    write("\"")
    for (c in value) {
        when {
            c == '"' -> write("\\\"")
            c == '\\' -> write("\\\\")
            c == '\n' -> write("\\n")
            c < ' ' -> write("\\u%04x".format(c.code))
            else -> write(c.code)
        }
    }
    write("\"")
}
