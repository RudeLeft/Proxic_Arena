package net.barnflix.proxic.deck.builder

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import net.barnflix.proxic.deck.frontFaceOf
import java.util.Locale
import java.util.UUID

// Spec 0275 (Phase 13 step 6, Decision 151 Q5 C) -- "Brought with the deck":
// the tokens, Role sheets, meld results and Specialize faces a deck's cards
// need, worked out from the card list's related parts as the Windows Deck
// Builder's deck/arena_tokens.py and arena_check.py do (ported). Put in Deck
// Depot brings each with its picture: a token or Role as one of the deck's
// token cards (matched by name in a game, ARN-013), a meld result or
// Specialize face as a picture filed under its own name (spec 0207, Decision
// 100). Never counted in the deck's size, never a reason to refuse.

/** What kind of thing a deck brings. */
enum class BroughtKind { TOKEN, ROLES, MELD, SPECIALIZE }

/** One thing brought: its name, why it comes, and the printing whose picture goes with it (null: none). */
data class Brought(
    val kind: BroughtKind,
    val name: String,
    val why: String,
    val printing: CheckRow?,
)

internal object BroughtCards {
    private val JSON = Json { ignoreUnknownKeys = true }

    /** What the cards of [rows] (the deck's lines, in order) bring, read through [cards]; [picks]: spec 0294. */
    fun of(
        rows: List<CheckRow>,
        cards: CheckCards,
        picks: List<WorkingLine> = emptyList(),
    ): List<Brought> {
        val parts = rows.filter { it.contentKind == "card" }.map { it to parts(it.relatedParts) }
        val linked = cards.byIds(parts.flatMap { (_, p) -> p.mapNotNull { it.id } }.toSet())
        return tokens(parts, cards, cards.tokensAt(picks)) + roles(parts, linked) + melds(parts, linked) +
            faces(parts, linked)
    }

    /**
     * Spec 0279 (Decision 155 Q3) -- what a deck brings to its proxy sheet:
     * its tokens apart by look (a token another card makes in another
     * printing is another proxy, even with the same name: Krenko's Goblin and
     * Goblin Rabblemaster's), in the order the deck's cards first make them,
     * then its Role sheets. Each one's why is the cards that make it.
     */
    fun printed(
        rows: List<CheckRow>,
        cards: CheckCards,
    ): List<Brought> {
        val parts = rows.filter { it.contentKind == "card" }.map { it to parts(it.relatedParts) }
        val linked = cards.byIds(parts.flatMap { (_, p) -> p.mapNotNull { it.id } }.toSet())
        val made =
            parts.flatMap { (row, list) ->
                list.filter { it.component == "token" && " // " !in it.name && it.name.isNotEmpty() }.map { row to it }
            }
        val named = cards.tokensNamed(made.map { (_, part) -> part.name.lowercase(Locale.ROOT) }.toSet())
        val found = LinkedHashMap<String, Triple<String, CheckRow?, MutableList<String>>>()
        for ((row, part) in made) {
            val picture =
                part.id?.let { linked[it] }?.takeIf { it.hasPicture } ?: named[part.name.lowercase(Locale.ROOT)]
            val held =
                found.getOrPut(picture?.id?.toString() ?: part.name.lowercase(Locale.ROOT)) {
                    Triple(part.name, picture, mutableListOf())
                }
            frontFaceOf(row.name).let { if (it !in held.third) held.third += it }
        }
        val tokens =
            found.values.map { (name, picture, makers) ->
                Brought(BroughtKind.TOKEN, name, and(makers), picture)
            }
        return tokens + roles(parts, linked).map { it.copy(why = it.why.substringAfter("from ")) }
    }

    /** "A, B and C". */
    private fun and(names: List<String>) =
        if (names.size < 2) names.joinToString() else names.dropLast(1).joinToString(", ") + " and " + names.last()

    private class Part(
        val id: UUID?,
        val component: String,
        val name: String,
        val typeLine: String,
    )

    private fun parts(json: String): List<Part> =
        (runCatching { JSON.parseToJsonElement(json) }.getOrNull() as? JsonArray).orEmpty().mapNotNull {
            val one = it as? JsonObject ?: return@mapNotNull null

            fun text(key: String) = (one[key] as? JsonPrimitive)?.content.orEmpty()
            Part(
                runCatching { UUID.fromString(text("id")) }.getOrNull(),
                text("component"),
                text("name").trim(),
                text("type_line").trim(),
            )
        }

    /** "Bruna" of "Bruna, the Fading Light": how "Meld result of" and "Specialize face of" name a card. */
    private fun short(name: String) = frontFaceOf(name).substringBefore(",").trim()

    /** Ordinary tokens, one line per name, naming every card that makes it, in the picture [picked] or Arena's. */
    private fun tokens(
        parts: List<Pair<CheckRow, List<Part>>>,
        cards: CheckCards,
        picked: Map<String, CheckRow>,
    ): List<Brought> {
        val found = LinkedHashMap<String, Triple<Part, MutableList<String>, MutableList<UUID>>>()
        for ((row, list) in parts) {
            for (part in list.filter { it.component == "token" && " // " !in it.name && it.name.isNotEmpty() }) {
                val held =
                    found.getOrPut(part.name.lowercase(Locale.ROOT)) { Triple(part, mutableListOf(), mutableListOf()) }
                frontFaceOf(row.name).let { if (it !in held.second) held.second += it }
                part.id?.let { held.third += it }
            }
        }
        val ids = cards.byIds(found.values.flatMap { it.third })
        val named = cards.tokensNamed(found.keys)
        return found.entries
            .sortedBy { it.key }
            .map { (key, held) ->
                val (part, makers, partIds) = held
                val kind =
                    part.typeLine
                        .substringBefore(" — ")
                        .trim()
                        .lowercase(Locale.ROOT)
                        .replaceFirstChar { it.uppercase(Locale.ROOT) }
                        .ifEmpty { "Token" }
                val picture =
                    picked[key] ?: partIds.mapNotNull { ids[it] }.firstOrNull { it.hasPicture } ?: named[key]
                Brought(BroughtKind.TOKEN, part.name, "$kind, from ${makers.joinToString(", ")}", picture)
            }
    }

    /** A sheet of Roles a card makes ("Monster // Sorcerer"): every face's type line says Token. */
    private fun roles(
        parts: List<Pair<CheckRow, List<Part>>>,
        linked: Map<UUID, CheckRow>,
    ): List<Brought> {
        val found = LinkedHashMap<UUID, MutableList<String>>()
        for ((row, list) in parts) {
            for (part in list.filter { it.component == "token" && " // " in it.name }) {
                val id = part.id ?: continue
                val sheet = linked[id] ?: continue
                if (!sheet.typeLine.split("//").all { it.trim().lowercase(Locale.ROOT).startsWith("token") }) continue
                found.getOrPut(id) { mutableListOf() }.let {
                    if (frontFaceOf(row.name) !in
                        it
                    ) {
                        it += frontFaceOf(row.name)
                    }
                }
            }
        }
        return found.map { (id, makers) ->
            val sheet = linked.getValue(id)
            Brought(BroughtKind.ROLES, sheet.name, "Role sheet, from ${makers.joinToString(", ")}", sheet)
        }
    }

    /** The melded card of a meld pair, one per name. */
    private fun melds(
        parts: List<Pair<CheckRow, List<Part>>>,
        linked: Map<UUID, CheckRow>,
    ): List<Brought> {
        val found = LinkedHashMap<String, Brought>()
        for ((_, list) in parts) {
            val result = list.firstOrNull { it.component == "meld_result" } ?: continue
            val row = result.id?.let { linked[it] } ?: continue
            val pieces = list.filter { it.component == "meld_part" }.map { short(it.name) }.distinct()
            val why = "Meld result of ${pieces.joinToString(" and ")}"
            val name = frontFaceOf(row.name)
            found.putIfAbsent(name.lowercase(Locale.ROOT), Brought(BroughtKind.MELD, name, why, row))
        }
        return found.values.toList()
    }

    /** The cards a Specialize card turns into, linked from it as combo pieces. */
    private fun faces(
        parts: List<Pair<CheckRow, List<Part>>>,
        linked: Map<UUID, CheckRow>,
    ): List<Brought> {
        val found = LinkedHashMap<String, Brought>()
        for ((row, list) in parts) {
            if (!row.keywords.lowercase(Locale.ROOT).contains("\"specialize\"")) continue
            val own = row.name.lowercase(Locale.ROOT)
            for (part in list.filter { it.component == "combo_piece" && it.name.lowercase(Locale.ROOT) != own }) {
                val face = part.id?.let { linked[it] } ?: continue
                found.putIfAbsent(
                    face.name.lowercase(Locale.ROOT),
                    Brought(BroughtKind.SPECIALIZE, face.name, "Specialize face of ${short(row.name)}", face),
                )
            }
        }
        return found.values.toList()
    }
}
