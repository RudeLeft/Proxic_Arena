package net.barnflix.proxic.cards

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import java.util.Locale

// The owner's choice: the formats Scryfall keeps a list for, as the Deck
// Builder names and orders them. They help a player build a deck to play
// elsewhere: every Arena game is Open Format (FMT-001).

/** A format by Scryfall's key, with the name players use. */
@Serializable
data class DeckFormat(
    val key: String,
    val name: String,
)

object Formats {
    /** The well-known formats, first in every list. */
    private val FIRST =
        listOf("commander", "standard", "pioneer", "modern", "legacy", "vintage", "pauper", "brawl", "oathbreaker")

    /** Names a key alone does not read as (the Windows app's core/format_names.py). */
    private val NAMES =
        mapOf(
            "competitivebrawl" to "Competitive Brawl",
            "duel" to "Duel Commander",
            "future" to "Future Standard",
            "tlr" to "Tarkir Dragonstorm Limited",
            "penny" to "Penny Dreadful",
            "oldschool" to "Old School",
            "paupercommander" to "Pauper Commander",
            "predh" to "PreDH",
            "standardbrawl" to "Standard Brawl",
        )

    private val KEY = Regex("[a-z0-9_]{1,40}")

    const val COMMANDER = "commander"

    /** A deck built for Commander is held to Commander's rules in Arena too (CommanderFormat). */
    fun isCommander(format: String?) = format == COMMANDER

    fun isKey(value: String) = KEY.matches(value)

    /** A format Arena has never heard of is named from its key, never hidden. */
    fun of(key: String) =
        DeckFormat(
            key,
            NAMES[key]
                ?: key.split("_").joinToString(" ") { w -> w.replaceFirstChar { it.titlecase(Locale.ROOT) } },
        )

    /** These formats in the lists' order: the well-known ones, then by name. */
    fun ordered(keys: Collection<String>): List<DeckFormat> =
        keys.map(::of).sortedWith(
            compareBy({ FIRST.indexOf(it.key).let { at -> if (at < 0) FIRST.size else at } }, { it.name }),
        )

    /** A printing's status by format ("legal", "not_legal", "banned", "restricted"), from Scryfall's JSON. */
    fun statuses(legalities: String): Map<String, String> =
        (Json.parseToJsonElement(legalities) as? JsonObject)
            .orEmpty()
            .mapNotNull { (format, status) -> (status as? JsonPrimitive)?.contentOrNull?.let { format to it } }
            .toMap()
}
