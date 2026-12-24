package net.barnflix.proxic.cards

import java.util.Locale

// Spec 0268 (P13-01) -- the card list's colour masks, pip counts and trait
// flags, as the Windows Deck Builder works them out (its semantics.py). For
// search only (CARD-001): counting symbols, never a rule. See CardRow.

// -- mana and traits ------------------------------------------------------

private val COLOR_BITS = mapOf("W" to 1, "U" to 2, "B" to 4, "R" to 8, "G" to 16, "C" to 32)
private val PIP_COLORS = listOf("W", "U", "B", "R", "G", "C")
private val MANA_SYMBOL = Regex("""\{([^}]+)}""")

internal fun colorMask(letters: List<String>): Int = letters.sumOf { COLOR_BITS[it.trim().uppercase(Locale.ROOT)] ?: 0 }

private fun symbols(manaCost: String): List<List<String>> =
    MANA_SYMBOL.findAll(manaCost).map { it.groupValues[1].uppercase(Locale.ROOT).split("/") }.toList()

/** Coloured symbols, once per colour: {G/W} counts green and white, {G/P} green. */
internal fun manaPips(manaCost: String): List<Int> {
    val parts = symbols(manaCost).flatten()
    return PIP_COLORS.map { colour -> parts.count { it == colour } }
}

internal fun combinedManaCost(
    front: String,
    back: String,
): String = if (front.isNotEmpty() && back.isNotEmpty()) "$front // $back" else front.ifEmpty { back }

const val TRAIT_MULTI_FACED = 1
const val TRAIT_HYBRID_MANA = 2
const val TRAIT_PHYREXIAN_MANA = 4
const val TRAIT_HAS_X_COST = 8
const val TRAIT_VARIABLE_STATS = 16
const val TRAIT_TOP_HEAVY = 32
const val TRAIT_COLOR_INDICATOR = 64

private val NOT_NUMERIC = Regex("[^0-9.\\-]")
private val NUMERIC_PREFIX = Regex("""[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?""")

private fun numeric(text: String) = text.isNotEmpty() && !NOT_NUMERIC.containsMatchIn(text)

/** Power above toughness, both plain numbers ("*" and "1+*" are not). */
private fun topHeavy(
    power: String,
    toughness: String,
) = numeric(power) && numeric(toughness) && number(power) > number(toughness)

private fun number(text: String) = NUMERIC_PREFIX.matchAt(text.trim(), 0)?.value?.toDoubleOrNull() ?: 0.0

internal fun traitFlags(
    multiFaced: Boolean,
    manaCost: String,
    stats: List<Pair<String?, String?>>,
    colorIndicator: String,
): Int {
    var flags = if (multiFaced) TRAIT_MULTI_FACED else 0
    val symbols = symbols(manaCost)
    if (symbols.any { parts -> parts.count { it != "P" } >= 2 }) flags = flags or TRAIT_HYBRID_MANA
    if (symbols.any { "P" in it }) flags = flags or TRAIT_PHYREXIAN_MANA
    if ("{X}" in manaCost.uppercase(Locale.ROOT)) flags = flags or TRAIT_HAS_X_COST
    for ((p, t) in stats) {
        val power = p.orEmpty()
        val toughness = t.orEmpty()
        if ('*' in power || '*' in toughness) flags = flags or TRAIT_VARIABLE_STATS
        if (topHeavy(power, toughness)) flags = flags or TRAIT_TOP_HEAVY
    }
    if (colorIndicator.isNotEmpty()) flags = flags or TRAIT_COLOR_INDICATOR
    return flags
}
