package net.barnflix.proxic.cards

import io.ktor.http.HttpStatusCode
import io.ktor.server.application.call
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import net.barnflix.proxic.auth.Sessions
import net.barnflix.proxic.auth.requireAuth
import net.barnflix.proxic.cards.PictureCopyStore.Companion.HAS_PICTURE
import net.barnflix.proxic.deck.CardFormats
import net.barnflix.proxic.deck.WhereItCanBePlayed
import net.barnflix.proxic.respondError
import java.sql.Connection
import java.sql.ResultSet
import javax.sql.DataSource

// Spec 0273 (P13-04) -- the exact look-ups stay on the server, from the live
// card list: every printing under a card's exact name, and a pasted list's
// lines. Both as the Windows Deck Builder answers them (its
// mtgdb/database/queries.py printings_named / get_by_name and mtgdb/deck/io.py
// deck_from_text; ported, ISO-002). Names match as SQLite's COLLATE NOCASE
// does: A-Z case ignored, nothing else folded.

@Serializable
data class FoundPrinting(
    val id: String,
    val name: String,
    val set: String,
    val number: String,
    val lang: String,
    val released: String?,
    /** Scryfall gives it a picture (Decision 141: not "missing" or "placeholder"). */
    val hasPicture: Boolean,
)

/** Spec 0274 -- one printing in the Deck Builder's printings window. */
@Serializable
data class WindowPrinting(
    val id: String,
    val set: String,
    val setName: String?,
    val number: String,
    val released: String?,
    val artist: String,
    val lang: String,
    val paper: Boolean,
    /** Scryfall gives it a picture (Decision 141: not "missing" or "placeholder"). */
    val hasPicture: Boolean,
    /** Its second face has a picture of its own (a two-faced card): Flip shows it. */
    val backFace: Boolean,
    val layout: String?,
)

@Serializable
data class CardPrintings(
    val name: String,
    /** Newest first. */
    val printings: List<WindowPrinting>,
    /** Spec 0292 -- the formats it can be played in, by how many copies. */
    val formats: List<CardFormats>,
)

/** Spec 0278 -- what one card line of a pasted list read as. */
sealed interface ReadLine

/** A line of a pasted list that named a card. */
@Serializable
data class ListLine(
    /** Its place in the list, counted from 0 (the page marks it in the box). */
    val line: Int,
    val quantity: Int,
    /** "main" or "side". */
    val board: String,
    val printing: FoundPrinting,
    /** Spec 0278 -- the printing the line named had no picture: that one (and [printing] is the swap). */
    val swappedFrom: FoundPrinting? = null,
) : ReadLine

/** Spec 0278 -- a line that named no card, as it was typed. */
@Serializable
data class MissingLine(
    val line: Int,
    val text: String,
    val quantity: Int,
    val board: String,
) : ReadLine

/** Spec 0278 -- a section not read (Maybeboard and the like): its heading as typed and how many lines it had. */
@Serializable
data class SkippedSection(
    val line: Int,
    val heading: String,
    val lines: Int,
)

@Serializable
data class ReadList(
    /** The deck's name from a "// Name" first line; null when there is none. */
    val name: String?,
    /** Spec 0292 -- the format in brackets after that name ("// Burn (modern)"). */
    val format: DeckFormat?,
    val lines: List<ListLine>,
    /** Every line that named no card (spec 0278: all of them, never only the first 30). */
    val notFound: List<MissingLine>,
    val skipped: List<SkippedSection>,
)

@Serializable
data class PastedList(
    val text: String,
)

class CardLookup(
    private val dataSource: DataSource,
) {
    /** Every printing under exactly [name] (A-Z case ignored), tokens and art cards left out. */
    fun named(name: String): List<FoundPrinting> =
        dataSource.connection.use { c ->
            c
                .prepareStatement(
                    "SELECT $COLUMNS FROM card_printing p WHERE $LIVE AND $NAME_IS AND $NOT_TOKEN ORDER BY $UNRANKED",
                ).use { s ->
                    s.setString(1, name)
                    s.setString(2, name)
                    s.executeQuery().use { r -> buildList { while (r.next()) add(r.found()) } }
                }
        }

    /**
     * Spec 0274 -- every printing of the card named exactly [name] (A-Z case
     * ignored), newest first, for the printings window; null when there is
     * none. Spec 0294: with [tokens], of the token of that name alone (some
     * tokens are named like a card).
     */
    fun printings(
        name: String,
        tokens: Boolean = false,
    ): CardPrintings? =
        dataSource.connection.use { c ->
            c.prepareStatement(WINDOW).use { s ->
                s.setString(1, name)
                s.setString(2, name)
                s.setBoolean(3, tokens)
                s.executeQuery().use { r ->
                    var named: String? = null
                    val formats = CardWords()
                    val found =
                        buildList {
                            while (r.next()) {
                                named = named ?: r.getString("name")
                                formats.read(r)
                                add(
                                    WindowPrinting(
                                        id = r.getString("id"),
                                        set = r.getString("set_code"),
                                        setName = r.getString("set_name"),
                                        number = r.getString("collector_number"),
                                        released = r.getString("released_at"),
                                        artist = r.getString("artist"),
                                        lang = r.getString("lang"),
                                        paper = r.getBoolean("paper"),
                                        hasPicture = r.getBoolean("has_picture"),
                                        backFace = r.getBoolean("back_face"),
                                        layout = r.getString("layout"),
                                    ),
                                )
                            }
                        }
                    named?.let { CardPrintings(it, found, formats.of(it)) }
                }
            }
        }

    /**
     * A pasted list, line by line (Windows deck_from_text, with its
     * whole-library defaults). Spec 0278 adds: the deck's name from a
     * "// Name" first line; every line that names nothing, by its place;
     * each skipped section with its line count; Attractions and
     * Contraptions read into the deck (the card's own type puts it in its
     * side deck); and a printing with no picture swapped for one with a
     * picture (Decision 141 Q3).
     */
    fun read(text: String): ReadList =
        dataSource.connection.use { c ->
            val lines = mutableListOf<ListLine>()
            val notFound = mutableListOf<MissingLine>()
            val skipped = mutableListOf<SkippedSection>()
            var name: String? = null
            var format: DeckFormat? = null
            var board: String? = "main"
            val rows = text.trimStart(BOM).lines()
            val first = rows.indexOfFirst { it.trim(BOM, ' ', '\t').isNotEmpty() }
            rows.forEachIndexed { index, raw ->
                val line = raw.trim().trim(BOM).trim()
                when {
                    line.isEmpty() || line.startsWith("#") -> {}

                    line.startsWith("//") -> {
                        if (index == first) {
                            name = deckName(line)
                            format = c.deckFormat(line)
                        }
                    }

                    section(line) != null -> {
                        board = section(line)!!.board
                        if (board == null) skipped += SkippedSection(index, line.trimEnd(':').trim(), 0)
                    }

                    board == null -> {
                        skipped[skipped.lastIndex] = skipped.last().let { it.copy(lines = it.lines + 1) }
                    }

                    else -> {
                        when (val read = c.readLine(index, line, board!!)) {
                            is ListLine -> {
                                lines += read
                            }

                            is MissingLine -> {
                                notFound += read
                            }

                            null -> {}
                        }
                    }
                }
            }
            ReadList(name, format, lines, notFound, skipped)
        }

    /** One card line: what it named, or the line itself when it named nothing; null for "0 Island" or a heading. */
    private fun Connection.readLine(
        index: Int,
        line: String,
        board: String,
    ): ReadLine? {
        val counted = LINE.matchEntire(line)
        val quantity = counted?.groupValues?.get(1)?.toIntOrNull() ?: if (counted == null) 1 else 0
        if (quantity <= 0) return null
        val printing = resolve(counted?.groupValues?.get(2)?.trim() ?: line)
        return when {
            printing != null -> {
                val pictured = if (printing.hasPicture) null else withPicture(printing)
                ListLine(index, quantity, board, pictured ?: printing, pictured?.let { faceless(printing) })
            }

            // A bare line nothing matches that reads as a heading ("Creatures (24)", "Lands:") is not a card.
            counted == null && HEADING.matches(line) -> {
                null
            }

            else -> {
                MissingLine(index, line, quantity, board)
            }
        }
    }

    /** Spec 0292 -- "// Burn (modern)": Modern, by Scryfall's word for it or its name; null for anything else. */
    private fun Connection.deckFormat(line: String): DeckFormat? {
        val said =
            NAMED
                .matchEntire(line.removePrefix("//").trim())
                ?.groupValues
                ?.get(2)
                ?.trim() ?: return null
        return prepareStatement(FORMATS)
            .use { s ->
                s.executeQuery().use { r -> buildList { while (r.next()) add(Formats.of(r.getString(1))) } }
            }.firstOrNull { said.equals(it.key, ignoreCase = true) || said.equals(it.name, ignoreCase = true) }
    }

    /** What a card's formats are read from: its printings' statuses, and its own words on copies. */
    private class CardWords {
        private var typeLine = ""
        private var rules = ""
        private val legalities = mutableSetOf<String>()

        fun read(r: ResultSet) {
            typeLine = r.getString("type_line")
            rules = r.getString("oracle_text_search")
            legalities += r.getString("legalities")
        }

        fun of(name: String) = WhereItCanBePlayed.of(name, typeLine, rules, legalities)
    }

    /** A section heading: Deck / Sideboard start a board, Maybeboard and the like are skipped. */
    private class Section(
        val board: String?,
    )

    private fun section(line: String): Section? =
        when (line.lowercase().trimEnd(':').trim()) {
            in MAIN_HEADERS -> Section("main")
            in SIDE_HEADERS -> Section("side")
            in SKIP_HEADERS -> Section(null)
            else -> null
        }

    /**
     * One line's printing: the one it names, else that set's, else the whole
     * line as a name: a paper printing, or a digital-only card's (spec 0292).
     */
    private fun Connection.resolve(spec: String): FoundPrinting? {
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
     * picture (Decision 141 Q2, as BuilderCards.defaultPrinting); null when no
     * printing of the card has one yet (the deck then waits for it).
     */
    private fun Connection.withPicture(printing: FoundPrinting): FoundPrinting? {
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
    private fun faceless(printing: FoundPrinting): FoundPrinting {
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
                repeat(if (where == NAME_IS) 2 else 1) { s.setString(++i, value) }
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

    companion object {
        private const val COLUMNS =
            "id, name, set_code, collector_number, lang, released_at, ($HAS_PICTURE) AS has_picture"
        private const val BOM = '\uFEFF'
        private const val LIVE = "slot = (SELECT live_slot FROM card_list_state WHERE id = 1)"
        private const val ASCII_UPPER = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
        private const val ASCII_LOWER = "abcdefghijklmnopqrstuvwxyz"
        private const val FOLDED_NAME = "translate(name, '$ASCII_UPPER', '$ASCII_LOWER')"

        /** SQLite's `name = ? COLLATE NOCASE`: the index finds the lower-case name; translate keeps it A-Z only. */
        private const val NAME_IS =
            "lower(name) = lower(?) AND $FOLDED_NAME = translate(?, '$ASCII_UPPER', '$ASCII_LOWER')"
        private const val FRONT_FACE = "$FOLDED_NAME LIKE translate(?, '$ASCII_UPPER', '$ASCII_LOWER')"
        private const val NOT_TOKEN =
            "(layout IS NULL OR layout NOT IN ('art_series', 'front_card', 'token', 'double_faced_token', 'emblem'))"
        private const val UNRANKED = "released_at DESC NULLS LAST, set_code, collector_number, id"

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

        private val WINDOW =
            """
            SELECT p.id, p.name, p.set_code, p.set_name, p.collector_number, p.released_at, p.artist, p.lang,
                   p.paper, p.layout, (${PictureCopyStore.HAS_PICTURE}) AS has_picture,
                   (p.card_faces -> 1 -> 'image_uris') IS NOT NULL AS back_face,
                   p.type_line, p.oracle_text_search, p.legalities
              FROM card_printing p
             WHERE $LIVE AND $NAME_IS AND (NOT ? OR p.content_kind = 'token')
             ORDER BY p.released_at DESC NULLS LAST, p.set_code,
                      COALESCE(substring(p.collector_number from '^\s*\d{1,9}')::int, 0), p.collector_number, p.id
            """.trimIndent()

        /** Every format of the live list: Scryfall gives each card a status in all of them. */
        private const val FORMATS =
            "SELECT jsonb_object_keys(legalities) FROM " +
                "(SELECT legalities FROM card_printing WHERE $LIVE AND legalities <> '{}' LIMIT 1) one"

        private val LINE = Regex("""^\s*(\d+)\s*[xX]?\s+(.+?)\s*$""")
        private val SET_TAG = Regex("""^(.*?)\s+\[([A-Za-z0-9]{2,12})(?::([^\]]+))?\]\s*$""")
        private val PAREN_SET =
            Regex("""^(.*?)\s+\(([A-Za-z0-9]{2,12})\)(?:\s+([^\s*()\[\]]+))?(?:\s*\*[A-Za-z]+\*)*\s*$""")
        private val ARENA_SUFFIX = Regex("""\s*\([A-Za-z0-9]{2,6}\)\s+[\w-]+(?:\s*\*[A-Za-z]+\*)?\s*$""")
        private val BRACKET_TAGS = Regex("""(?:\s*\[[^\]]*\])+\s*$""")
        private val SLASHES = Regex("""\s*/+\s*""")
        private val SIDE_HEADERS = setOf("sideboard", "side", "sb")

        // Spec 0278 (Decision 151 Q3): Attractions and Contraptions are read into the deck, where each card's
        // own type puts it in its side deck; the Windows app skipped Attractions.
        private val MAIN_HEADERS =
            setOf("deck", "main", "maindeck", "mainboard", "commander", "companion", "attractions", "contraptions")
        private val SKIP_HEADERS = setOf("maybeboard", "maybe", "considering", "tokens", "stickers", "about")

        /** A bare line that reads as a heading: ends in a count in brackets or a colon. */
        private val HEADING = Regex("""^\D.*(\(\d+\)|:)$""")
        private val NAMED = Regex("""^(.+?)\s*\(([^()]+)\)$""")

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

        /** "// Rakdos Goblins" or "// Burn (modern)": the name, without a format or count in brackets. */
        private fun deckName(line: String): String? {
            val body = line.removePrefix("//").trim()
            return (NAMED.matchEntire(body)?.groupValues?.get(1) ?: body).trim().ifEmpty { null }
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
    }
}

/** Largest pasted list read at once (a 100-card deck with a sideboard is ~120 lines). */
private const val MAX_LIST_CHARS = 20_000

fun Route.cardLookupRoutes(
    lookup: CardLookup,
    sessions: Sessions,
) {
    get("/cards/named") {
        call.requireAuth(sessions) ?: return@get
        val name =
            call.request.queryParameters["name"]
                ?.trim()
                .orEmpty()
        if (name.isEmpty()) return@get call.respondError(HttpStatusCode.BadRequest, "NO_NAME", "Type a card's name.")
        call.respond(withContext(Dispatchers.IO) { lookup.named(name) })
    }
    // Spec 0274 -- the printings window.
    get("/cards/printings") {
        call.requireAuth(sessions) ?: return@get
        val name =
            call.request.queryParameters["name"]
                ?.trim()
                .orEmpty()
        val tokens = call.request.queryParameters["tokens"] == "true"
        val found = if (name.isEmpty()) null else withContext(Dispatchers.IO) { lookup.printings(name, tokens) }
        if (found == null) {
            return@get call.respondError(HttpStatusCode.NotFound, "CARD_NOT_FOUND", "No card has that exact name.")
        }
        call.respond(found)
    }
    post("/cards/lines") {
        call.requireAuth(sessions) ?: return@post
        val pasted = call.receive<PastedList>()
        if (pasted.text.length > MAX_LIST_CHARS) {
            return@post call.respondError(
                HttpStatusCode.PayloadTooLarge,
                "LIST_TOO_LONG",
                "That list is too long to read at once.",
            )
        }
        call.respond(withContext(Dispatchers.IO) { lookup.read(pasted.text) })
    }
}
