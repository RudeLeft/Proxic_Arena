package net.barnflix.proxic.cards

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import java.text.Normalizer
import java.util.Locale

// Spec 0268 (P13-01) -- the card list's folded text and whole type lines, as
// the Windows Deck Builder works them out (its semantics.py). See CardRow.

// -- text folding ---------------------------------------------------------

/** Python's str.casefold for the letters card text holds: whole-string upper (ß to SS), then each letter lower. */
internal fun caseFold(text: String): String {
    val upper = text.uppercase(Locale.ROOT)
    val out = StringBuilder(upper.length)
    upper.codePoints().forEach { out.appendCodePoint(Character.toLowerCase(it)) }
    return out.toString()
}

private val FOLD_LETTERS =
    mapOf('æ' to "ae", 'œ' to "oe", 'ø' to "o", 'ð' to "d", 'þ' to "th", 'đ' to "d", 'ł' to "l")

/** The name as typed on any keyboard: "Éowyn" and "eowyn", "Æther Vial" and "aether vial" are the same. */
fun foldSearchText(value: String): String {
    if (value.all { it.code < ASCII_END }) return value.lowercase(Locale.ROOT)
    val stripped =
        Normalizer
            .normalize(value, Normalizer.Form.NFKD)
            .filter { Character.getType(it) != Character.NON_SPACING_MARK.toInt() }
    return caseFold(stripped).map { FOLD_LETTERS[it] ?: it.toString() }.joinToString("")
}

private val RULES_PUNCTUATION =
    mapOf(
        '\u2018' to '\'',
        '\u2019' to '\'',
        '\u201a' to '\'',
        '\u201b' to '\'',
        '`' to '\'',
        '\u00b4' to '\'',
        '\u2010' to '-',
        '\u2011' to '-',
        '\u2012' to '-',
        '\u2013' to '-',
        '\u2014' to '-',
        '\u2015' to '-',
        '\u2212' to '-',
        '\u00a0' to ' ',
    )
private val SENTENCE_MARKS = Regex("[.,;:!?]+")

/** Python's str.isspace. */
private fun isPythonSpace(c: Char): Boolean =
    c in "\t\n\u000b\u000c\r\u001c\u001d\u001e\u001f \u0085\u00a0\u1680\u2028\u2029\u202f\u205f\u3000" ||
        c in '\u2000'..'\u200a'

/** Rules text for matching typed words: smart punctuation, sentence marks and spacing folded, case folded. */
internal fun normalizeRulesText(value: String): String {
    val plain = SENTENCE_MARKS.replace(value.map { RULES_PUNCTUATION[it] ?: it }.joinToString(""), " ")
    val words =
        plain
            .map { if (isPythonSpace(it)) ' ' else it }
            .joinToString("")
            .split(' ')
            .filter { it.isNotEmpty() }
    return caseFold(words.joinToString(" "))
}

/** Joins faces' rules text; no typed phrase holds it, so a phrase cannot match across two faces. */
private const val FACE_TEXT_BOUNDARY = "\u00b6"

internal fun allOracleText(
    card: JsonObject,
    faces: List<JsonObject>,
): String {
    val parts = (listOf(card.text("oracle_text")) + faces.map { it.text("oracle_text") }).filter { !it.isNullOrEmpty() }
    return normalizeRulesText(parts.distinct().joinToString(" $FACE_TEXT_BOUNDARY "))
}

// -- type lines -----------------------------------------------------------

private const val BFM_NAME = "b.f.m. (big furry monster)"
private const val BFM_TYPE_LINE = "Creature — The-Biggest-Baddest-Nastiest-Scariest-Creature-You'll-Ever-See"

private fun typeKey(value: String?) = caseFold(value.orEmpty().replace('’', '\'').replace('‘', '\''))

/**
 * The whole type line search reads: every face's line joined when only the
 * faces carry one, and Unglued's B.F.M., whose two halves each hold half.
 */
internal fun completeTypeLine(
    card: JsonObject,
    raw: String,
    faces: List<JsonObject>,
): String {
    if (typeKey(card.text("name")) == BFM_NAME && caseFold(card.text("set").orEmpty()) == "ugl") {
        val numbers =
            (card["all_parts"] as? JsonArray)
                ?.filterIsInstance<JsonObject>()
                ?.filter { it.text("component") == "combo_piece" && typeKey(it.text("name")) == BFM_NAME }
                ?.map { it.text("collector_number").orEmpty() }
                ?.toSet()
                .orEmpty()
        if (numbers.containsAll(setOf("28", "29")) || card.text("collector_number") in setOf("28", "29")) {
            return BFM_TYPE_LINE
        }
    }
    val faceLines = faces.mapNotNull { it.text("type_line")?.trim()?.takeIf(String::isNotEmpty) }
    val facesSayMore = raw.isEmpty() || (faceLines.size > 1 && "//" !in raw)
    return if (faceLines.isNotEmpty() && facesSayMore) {
        faceLines.joinToString(" // ")
    } else {
        raw
    }
}

private val ART_LAYOUTS = setOf("art_series", "front_card")

/** Scryfall's layout as the list's kind: card, token, emblem or art (unknown layouts stay cards). */
internal fun contentKind(layout: String?): String =
    when (caseFold(layout.orEmpty()).trim()) {
        in ART_LAYOUTS -> "art"
        "emblem" -> "emblem"
        "token", "double_faced_token" -> "token"
        else -> "card"
    }

private const val ASCII_END = 128
