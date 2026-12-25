package net.barnflix.proxic.cards

import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.call
import io.ktor.server.request.header
import io.ktor.server.response.respond
import io.ktor.server.response.respondBytes
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import net.barnflix.proxic.auth.Sessions
import net.barnflix.proxic.auth.requireAuth
import net.barnflix.proxic.deck.DeckRules
import net.barnflix.proxic.inTransaction
import net.barnflix.proxic.respondError
import org.slf4j.LoggerFactory
import java.security.MessageDigest
import java.sql.Connection
import java.sql.ResultSet
import java.util.zip.GZIPInputStream
import javax.sql.DataSource

// Spec 0273 (P13-04) -- the search file (SearchFile.kt), made once per card
// list update and kept in memory, and its two routes:
//
//   GET /api/cards/search        where the current file is: its address
//                                carries the update's id, so a new list (or
//                                new deck rules) is a new address;
//   GET /api/cards/search/{id}   the file, gzipped, kept by the browser for a
//                                year (an old id is never served again).
//
// Any signed-in player, like the Deck Builder page itself since Gate A
// (Decision 158). Only that page asks for it.

/** The current search file: its id (part of its address) and its gzipped bytes. */
class SearchFileBuilt(
    val id: String,
    val gzip: ByteArray,
)

class CardSearch(
    private val dataSource: DataSource,
    /** The engine's deck rules (spec 0021); null when no worker could answer. */
    private val rules: () -> DeckRules.Document?,
) {
    private val log = LoggerFactory.getLogger(CardSearch::class.java)
    private val lock = Any()

    @Volatile
    private var built: SearchFileBuilt? = null

    /** Why there is no file: no list yet, or no deck rules. */
    enum class Missing { NO_LIST, NO_RULES }

    /** The current file, made now if the list or the rules changed since; or why there is none. */
    fun current(): Result {
        val document = rules() ?: return Result(missing = Missing.NO_RULES)
        val live = liveList() ?: return Result(missing = Missing.NO_LIST)
        val id = idOf(live, document.version)
        built?.takeIf { it.id == id }?.let { return Result(it) }
        synchronized(lock) {
            built?.takeIf { it.id == id }?.let { return Result(it) }
            val started = System.nanoTime()
            val names = playableNames(Json.parseToJsonElement(String(document.json, Charsets.UTF_8)) as JsonObject)
            val file =
                read(live) { printings, catalogs -> searchFile(id, live.date, printings, catalogs, names::contains) }
                    // The list switched while it was read: the next ask makes the new one.
                    ?: return Result(missing = Missing.NO_LIST)
            log.info(
                "search file {} made: {} bytes gzipped in {} ms",
                id,
                file.size,
                (System.nanoTime() - started) / NANOS_PER_MS,
            )
            return Result(SearchFileBuilt(id, file).also { built = it })
        }
    }

    class Result(
        val file: SearchFileBuilt? = null,
        val missing: Missing? = null,
    )

    private class Live(
        val slot: Int,
        val date: String?,
        val switchedAt: String?,
    )

    private fun liveList(): Live? =
        dataSource.connection.use { c ->
            c.createStatement().use { s ->
                s.executeQuery(LIVE_LIST).use { r ->
                    if (!r.next()) return null
                    val slot = (r.getObject(1) as? Number)?.toInt() ?: return null
                    Live(slot, r.getString(2), r.getTimestamp(3)?.toInstant()?.toString())
                }
            }
        }

    /** Every printing and catalog of [live], in one read that sees the list whole; null if it switched meanwhile. */
    private fun <T> read(
        live: Live,
        make: (List<SearchPrinting>, Map<String, List<String>>) -> T,
    ): T? =
        dataSource.inTransaction { c ->
            c.transactionIsolation = Connection.TRANSACTION_REPEATABLE_READ
            val slot =
                c.prepareStatement("SELECT live_slot FROM card_list_state WHERE id = 1").use { s ->
                    s.executeQuery().use { r -> if (r.next()) (r.getObject(1) as? Number)?.toInt() else null }
                }
            if (slot != live.slot) return@inTransaction null
            val printings = ArrayList<SearchPrinting>()
            c.prepareStatement(PRINTINGS).use { s ->
                s.fetchSize = FETCH
                s.setInt(1, slot)
                s.executeQuery().use { r -> while (r.next()) printings.add(r.printing()) }
            }
            val catalogs = LinkedHashMap<String, MutableList<String>>()
            c
                .prepareStatement(
                    "SELECT catalog, value FROM card_catalog WHERE slot = ? ORDER BY catalog, position",
                ).use { s ->
                    s.setInt(1, slot)
                    s.executeQuery().use { r ->
                        while (r.next()) catalogs.getOrPut(r.getString(1)) { mutableListOf() }.add(r.getString(2))
                    }
                }
            make(printings, catalogs)
        }

    private fun ResultSet.printing(): SearchPrinting {
        fun int(column: String): Int? = (getObject(column) as? Number)?.toInt()
        return SearchPrinting(
            id = getString("id"),
            oracleId = getString("oracle_id"),
            name = getString("name"),
            nameSearch = getString("name_search"),
            typeLine = getString("type_line"),
            oracleTextSearch = getString("oracle_text_search"),
            manaCost = getString("mana_cost"),
            backManaCost = getString("back_mana_cost"),
            cmc = getDouble("cmc"),
            power = getString("power"),
            toughness = getString("toughness"),
            loyalty = getString("loyalty"),
            defense = getString("defense"),
            backPower = getString("back_power"),
            backToughness = getString("back_toughness"),
            backLoyalty = getString("back_loyalty"),
            backDefense = getString("back_defense"),
            colorsMask = getInt("colors_mask"),
            backColorsMask = int("back_colors_mask"),
            identityMask = getInt("identity_mask"),
            producedMask = getInt("produced_mask"),
            traitFlags = getInt("trait_flags"),
            keywords = getString("keywords"),
            layout = getString("layout"),
            contentKind = getString("content_kind"),
            hasManaCost = SearchPrinting.hasManaCost(getString("mana_cost"), getString("card_faces")),
            reserved = getBoolean("reserved"),
            gameChanger = getBoolean("game_changer"),
            legalities = getString("legalities"),
            setCode = getString("set_code"),
            setName = getString("set_name"),
            setType = getString("set_type"),
            universesBeyond = getBoolean("universes_beyond"),
            collectorNumber = getString("collector_number"),
            rarity = getString("rarity"),
            releasedAt = getString("released_at"),
            lang = getString("lang"),
            games = getString("games"),
        )
    }

    companion object {
        private const val FETCH = 2_000
        private const val NANOS_PER_MS = 1_000_000
        private const val ID_HEX = 16
        private const val LIVE_LIST = "SELECT live_slot, scryfall_date, switched_at FROM card_list_state WHERE id = 1"

        private val PRINTINGS =
            """
            SELECT id, oracle_id, name, name_search, type_line, oracle_text_search, mana_cost, back_mana_cost, cmc,
                   power, toughness, loyalty, defense, back_power, back_toughness, back_loyalty, back_defense,
                   colors_mask, back_colors_mask, identity_mask, produced_mask, trait_flags, keywords::text AS keywords,
                   layout, content_kind, card_faces::text AS card_faces, reserved, game_changer,
                   legalities::text AS legalities, set_code, set_name, set_type, universes_beyond, collector_number, rarity, released_at, lang, games
            FROM card_printing WHERE slot = ?
            """.trimIndent()

        private fun idOf(
            live: Live,
            rulesVersion: String,
        ): String {
            val digest = MessageDigest.getInstance("SHA-256")
            digest.update(
                "$SEARCH_FILE_FORMAT\n${live.slot}\n${live.date}\n${live.switchedAt}\n$rulesVersion".toByteArray(),
            )
            return digest.digest().joinToString("") { "%02x".format(it) }.take(ID_HEX)
        }
    }
}

/** The playable names in a deck rules document (its `cards`). */
internal fun playableNames(document: JsonObject): Set<String> =
    playableNames(document["cards"] as? JsonArray ?: JsonArray(emptyList()))

@Serializable
data class SearchFileAddress(
    val file: String,
    val bytes: Int,
    /** Spec 0274 -- its size unzipped, so the page can say how much has arrived. */
    val unpacked: Long,
)

/** A gzip file's size unzipped, from its last four bytes (exact below 4 GB). */
internal fun unpackedSize(gzip: ByteArray): Long =
    if (gzip.size < GZIP_TRAILER) {
        0
    } else {
        (0 until GZIP_TRAILER).fold(0L) { size, i ->
            size or ((gzip[gzip.size - GZIP_TRAILER + i].toLong() and BYTE) shl (BITS * i))
        }
    }

private const val GZIP_TRAILER = 4
private const val BYTE = 0xFFL
private const val BITS = 8

fun Route.cardSearchRoutes(
    search: CardSearch,
    sessions: Sessions,
) {
    get("/cards/search") {
        call.requireAuth(sessions) ?: return@get
        val result = withContext(Dispatchers.IO) { search.current() }
        val file = result.file ?: return@get call.missing(result.missing)
        call.respond(SearchFileAddress("/api/cards/search/${file.id}", file.gzip.size, unpackedSize(file.gzip)))
    }
    get("/cards/search/{id}") {
        call.requireAuth(sessions) ?: return@get
        val result = withContext(Dispatchers.IO) { search.current() }
        val file = result.file ?: return@get call.missing(result.missing)
        if (call.parameters["id"] != file.id) {
            return@get call.respondError(
                HttpStatusCode.NotFound,
                "OLD_SEARCH_FILE",
                "That card list has been replaced.",
            )
        }
        // The address names this list: kept by the browser until the next one.
        call.response.headers.append(HttpHeaders.CacheControl, "private, max-age=31536000, immutable")
        call.response.headers.append(HttpHeaders.Vary, HttpHeaders.AcceptEncoding)
        if (call.request.header(HttpHeaders.AcceptEncoding)?.contains("gzip") == true) {
            call.response.headers.append(HttpHeaders.ContentEncoding, "gzip")
            call.respondBytes(file.gzip, ContentType.Application.Json)
        } else {
            call.respondBytes(
                GZIPInputStream(file.gzip.inputStream()).use { it.readBytes() },
                ContentType.Application.Json,
            )
        }
    }
}

private suspend fun io.ktor.server.application.ApplicationCall.missing(missing: CardSearch.Missing?) =
    when (missing) {
        CardSearch.Missing.NO_RULES -> {
            respondError(
                HttpStatusCode.ServiceUnavailable,
                "RULES_UNAVAILABLE",
                "The deck rules could not be prepared just now. Try again in a minute.",
            )
        }

        else -> {
            respondError(HttpStatusCode.NotFound, "NO_CARD_LIST", "There is no card list yet.")
        }
    }
