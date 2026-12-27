package net.barnflix.proxic.cards

import net.barnflix.proxic.cards.PictureCopyStore.Companion.HAS_PICTURE
import java.sql.Connection
import java.sql.ResultSet

// Finding the printing a line names.

/**
 * One line's printing: the one it names, else that set's, else the whole
 * line as a name: a paper printing, or a digital-only card's (spec 0292).
 */
internal fun Connection.resolve(spec: String): FoundPrinting? {
    val tagged = SET_TAG.matchEntire(spec)
    if (tagged != null) {
        // An explicit [SET] / [SET:NUMBER] is the printing asked for, and may be a token's.
        return byName(
            tagged.groupValues[1].trim(),
            tagged.groupValues[2].trim().lowercase(),
            tagged.groupValues[3].trim().ifEmpty { null },
            Scope(paperOnly = false, allowNonCard = true),
        )
    }
    // "Name (SET) 123": that printing, else that set's, else the whole line as a name.
    val paren = PAREN_SET.matchEntire(spec)
    return paren?.let {
        val name = it.groupValues[1].trim()
        val set = it.groupValues[2].lowercase()
        val number = it.groupValues[3].ifEmpty { null }
        val any = Scope(paperOnly = false, allowNonCard = false)
        number?.let { n ->
            byName(name, set, n, any)
                // Spec 0278: a printing with no picture (an Art Series card) is found, to be swapped and named.
                ?: byName(name, set, n, any.copy(allowNonCard = true))?.takeUnless { p -> p.hasPicture }
        } ?: byName(name, set, null, any)
    } ?: byName(spec, null, null, Scope(paperOnly = true, allowNonCard = false))
        ?: byName(spec, null, null, Scope(paperOnly = false, allowNonCard = false))
}

/**
 * Decision 141 Q3 -- the printing a picture-less one is swapped for: that
 * set's best with a picture, else the newest English paper one with a
 * picture (Decision 141 Q2, as the page picks it: printingPick.ts); null when no
 * printing of the card has one yet (the deck then waits for it).
 */
internal fun Connection.withPicture(printing: FoundPrinting): FoundPrinting? {
    val front = printing.name.split(" // ", limit = 2)[0]
    byName(front, printing.set.lowercase(), null, Scope(false, false, pictured = true))?.let { return it }
    return prepareStatement(
        """
        SELECT $COLUMNS FROM card_printing p
         WHERE $LIVE AND lower(split_part(name, ' // ', 1)) = lower(?)
           AND content_kind = 'card' AND paper AND ($HAS_PICTURE)
         ORDER BY (lang = 'en') DESC, released_at DESC NULLS LAST, set_code, collector_number
         LIMIT 1
        """.trimIndent(),
    ).use { s ->
        s.setString(1, front)
        s.executeQuery().use { r -> if (r.next()) r.found() else null }
    }
}

/** An Art Series card is named "Lightning Bolt // Lightning Bolt": named back as one face. */
internal fun faceless(printing: FoundPrinting): FoundPrinting {
    val faces = printing.name.split(" // ")
    return if (faces.size == 2 && faces[0] == faces[1]) printing.copy(name = faces[0]) else printing
}

/** Which printings a look-up may pick. */
private data class Scope(
    val paperOnly: Boolean,
    val allowNonCard: Boolean,
    /** Spec 0278: only printings with a picture. */
    val pictured: Boolean = false,
)

/** The best printing for a list's name (Windows get_by_name): the name's spellings, then its front face. */
private fun Connection.byName(
    name: String,
    set: String?,
    number: String?,
    within: Scope,
): FoundPrinting? {
    val scope =
        buildList {
            add(LIVE)
            if (!within.allowNonCard) add(NOT_TOKEN)
            if (within.paperOnly) add("paper")
            if (within.pictured) add("($HAS_PICTURE)")
            if (set != null) add("lower(set_code) = ?")
            if (number != null) add("collector_number = ?")
        }.joinToString(" AND ")

    fun first(
        where: String,
        order: String,
        value: String,
    ): FoundPrinting? {
        val sql = "SELECT $COLUMNS FROM card_printing p WHERE $where AND $scope ORDER BY $order LIMIT 1"
        return prepareStatement(sql).use { s ->
            var i = 0
            repeat(2) { s.setString(++i, value) }
            set?.let { s.setString(++i, it) }
            number?.let { s.setString(++i, it) }
            s.executeQuery().use { r -> if (r.next()) r.found() else null }
        }
    }

    val candidates = nameCandidates(name)
    for (candidate in candidates) first(NAME_IS, RANKED, candidate)?.let { return it }
    for (candidate in candidates) {
        val front = candidate.split(SLASHES, limit = 2)[0].trim()
        if (front.isEmpty()) continue
        first(FRONT_FACE, "$RANKED, length(name)", likeEscaped(front) + " //%")?.let { return it }
    }
    return null
}

private const val COLUMNS =
    "id, name, set_code, collector_number, lang, released_at, ($HAS_PICTURE) AS has_picture"

internal const val LIVE = "slot = (SELECT live_slot FROM card_list_state WHERE id = 1)"
private const val ASCII_UPPER = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
private const val ASCII_LOWER = "abcdefghijklmnopqrstuvwxyz"
private const val FOLDED_NAME = "translate(name, '$ASCII_UPPER', '$ASCII_LOWER')"

/** SQLite's `COLLATE NOCASE`: the index finds the lower-case name; translate keeps it A-Z only. */
internal const val NAME_IS =
    "lower(name) = lower(?) AND $FOLDED_NAME = translate(?, '$ASCII_UPPER', '$ASCII_LOWER')"
private const val FRONT_FACE =
    "lower(name) LIKE lower(?) AND $FOLDED_NAME LIKE translate(?, '$ASCII_UPPER', '$ASCII_LOWER')"
private const val NOT_TOKEN =
    "(layout IS NULL OR layout NOT IN ('art_series', 'front_card', 'token', 'double_faced_token', 'emblem'))"

private const val PRIMARY = "'core', 'expansion', 'masters', 'draft_innovation'"
private const val SUPPLEMENTAL =
    "'commander', 'starter', 'duel_deck', 'premium_deck', 'arsenal', 'from_the_vault', 'spellbook', 'box', " +
        "'planechase', 'archenemy'"
private const val SPECIAL =
    "'promo', 'masterpiece', 'funny', 'memorabilia', 'token', 'alchemy', 'treasure_chest', 'minigame', " +
        "'vanguard'"

/** Another set's prefix on the number ("CLB-187"): a booster insert, ranked below the main release. */
private const val BOOSTER_INSERT = "collector_number ~ '[A-Z].*-'"

/**
 * The Windows import ranking: main Magic releases, then supplemental
 * products, other paper, special products, crossovers; newest first;
 * the ordinary treatment before showcase and promo ones.
 */
private val RANKED =
    """
    CASE WHEN universes_beyond THEN 4
         WHEN NOT promo AND set_type IN ($PRIMARY) AND $BOOSTER_INSERT THEN 1
         WHEN NOT promo AND set_type IN ($PRIMARY) THEN 0
         WHEN NOT promo AND set_type IN ($SUPPLEMENTAL) THEN 1
         WHEN set_type IN ($SPECIAL) OR promo THEN 3
         ELSE 2 END,
    released_at DESC NULLS LAST,
    CASE WHEN promo OR frame_effects::text LIKE '%showcase%' OR frame_effects::text LIKE '%extendedart%'
              OR frame_effects::text LIKE '%inverted%' OR frame_effects::text LIKE '%etched%'
              OR promo_types::text <> '[]' THEN 1 ELSE 0 END,
    lower(set_code) DESC,
    COALESCE(substring(collector_number from '^\s*[-+]?\d{1,9}')::int, 0),
    collector_number COLLATE "C",
    id
    """.trimIndent().replace('\n', ' ')

private val SET_TAG = Regex("""^(.*?)\s+\[([A-Za-z0-9]{2,12})(?::([^\]]+))?\]\s*$""")
private val PAREN_SET =
    Regex("""^(.*?)\s+\(([A-Za-z0-9]{2,12})\)(?:\s+([^\s*()\[\]]+))?(?:\s*\*[A-Za-z]+\*)*\s*$""")
private val ARENA_SUFFIX = Regex("""\s*\([A-Za-z0-9]{2,6}\)\s+[\w-]+(?:\s*\*[A-Za-z]+\*)?\s*$""")
private val BRACKET_TAGS = Regex("""(?:\s*\[[^\]]*\])+\s*$""")
private val SLASHES = Regex("""\s*/+\s*""")

/** The spellings to try, most exact first (Windows _name_candidates). */
internal fun nameCandidates(name: String): List<String> {
    val out = mutableListOf<String>()

    fun add(value: String) {
        val trimmed = value.trim()
        if (trimmed.isNotEmpty() && trimmed !in out) out += trimmed
    }
    add(name)
    add(ARENA_SUFFIX.replace(name, ""))
    val bracketless = BRACKET_TAGS.replace(name, "")
    add(bracketless)
    add(ARENA_SUFFIX.replace(bracketless, ""))
    for (base in out.toList()) if ("/" in base) add(SLASHES.replace(base, " // "))
    return out
}

private fun likeEscaped(value: String) = value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")

private fun ResultSet.found() =
    FoundPrinting(
        id = getString("id"),
        name = getString("name"),
        set = getString("set_code"),
        number = getString("collector_number"),
        lang = getString("lang"),
        released = getString("released_at"),
        hasPicture = getBoolean("has_picture"),
    )
