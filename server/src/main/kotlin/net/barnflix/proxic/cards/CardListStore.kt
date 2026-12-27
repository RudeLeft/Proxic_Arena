package net.barnflix.proxic.cards

import net.barnflix.proxic.base.inTransaction
import java.sql.Connection
import java.sql.PreparedStatement
import java.sql.Timestamp
import java.sql.Types
import java.time.Instant
import java.util.Locale
import javax.sql.DataSource

// Spec 0268 (P13-01) -- the card list in PostgreSQL (V052__card_list.sql).
//
// Two slots, one live. A new list is loaded into the other, checked, and
// switched to by one UPDATE of card_list_state.live_slot; until then the live
// list is untouched, and a failed or partial load never reaches it (AGENTS
// CARD-001). A reader asks for the live slot and the rows in one statement
// (`JOIN card_list_state ON live_slot = slot`), so a switch is seen whole.
// The old slot is emptied after the switch.

/** A new list that failed its checks: the live one stays. */
class ListRefused(
    message: String,
) : IllegalStateException(message)

class CardListStore(
    private val dataSource: DataSource,
) {
    /** The live list's details and the last check. */
    val record = CardListRecord(dataSource)

    /** The slot a new list is loaded into, emptied. */
    fun emptySpare(): Int {
        val spare = if (record.liveSlot() == 1) 2 else 1
        empty(spare)
        return spare
    }

    /** Every printing in [cards] into [slot], then the set-wide crossover mark; one transaction. */
    fun load(
        slot: Int,
        cards: Sequence<CardRow>,
    ): Int =
        dataSource.inTransaction { c ->
            var count = 0
            c.prepareStatement(INSERT).use { insert ->
                for (card in cards) {
                    insert.bind(slot, card)
                    insert.addBatch()
                    if (++count % BATCH == 0) insert.executeBatch()
                }
                insert.executeBatch()
            }
            c
                .prepareStatement(
                    """
                    UPDATE card_printing SET universes_beyond = TRUE
                    WHERE slot = ? AND set_code IN (
                        SELECT DISTINCT set_code FROM card_printing
                        WHERE slot = ? AND (security_stamp = 'triangle' OR promo_types @> '["universesbeyond"]'))
                    """.trimIndent(),
                ).use {
                    it.setInt(1, slot)
                    it.setInt(2, slot)
                    it.executeUpdate()
                }
            count
        }

    /** The catalogs (and the supertypes, as catalog "supertypes") for [slot]. */
    fun saveCatalogs(
        slot: Int,
        catalogs: Map<String, List<String>>,
    ) = dataSource.inTransaction { c ->
        c.prepareStatement("INSERT INTO card_catalog (slot, catalog, position, value) VALUES (?, ?, ?, ?)").use { s ->
            for ((catalog, values) in catalogs) {
                values.forEachIndexed { i, value ->
                    s.setInt(1, slot)
                    s.setString(2, catalog)
                    s.setInt(3, i)
                    s.setString(4, value)
                    s.addBatch()
                }
            }
            s.executeBatch()
        }
    }

    /** The live list's supertypes copied to [slot], when the rules could not be read; false when there were none. */
    fun keepSupertypes(slot: Int): Boolean =
        dataSource.connection.use { c ->
            c
                .prepareStatement(
                    """
                    INSERT INTO card_catalog (slot, catalog, position, value)
                    SELECT ?, catalog, position, value FROM card_catalog
                    WHERE catalog = '$SUPERTYPES' AND slot = (SELECT live_slot FROM card_list_state WHERE id = 1)
                    """.trimIndent(),
                ).use {
                    it.setInt(1, slot)
                    it.executeUpdate() > 0
                }
        }

    /**
     * Checks [slot] (at least [minimum] printings, every catalog there) and,
     * when it passes, makes it the live list in one step; [ListRefused] when not.
     * The old slot is emptied afterwards.
     */
    fun switchTo(
        slot: Int,
        scryfallDate: String,
        rulesDate: String?,
        minimum: Int,
        at: Instant,
    ) {
        val old =
            dataSource.inTransaction { c ->
                val kinds = counts(c, slot)
                val printings = kinds.values.sum()
                if (printings < minimum) {
                    throw ListRefused(
                        "the new list held %,d printings, fewer than the %,d expected".format(
                            Locale.US,
                            printings,
                            minimum,
                        ),
                    )
                }
                val missing = SCRYFALL_CATALOGS - catalogsIn(c, slot)
                if (missing.isNotEmpty()) {
                    throw ListRefused(
                        "the new list lacks Scryfall's ${missing.joinToString()} lists",
                    )
                }
                val old =
                    c.prepareStatement("SELECT live_slot FROM card_list_state WHERE id = 1 FOR UPDATE").use { s ->
                        s.executeQuery().use { r -> r.next().let { (r.getObject(1) as? Number)?.toInt() } }
                    }
                c
                    .prepareStatement(
                        """
                        UPDATE card_list_state SET live_slot = ?, scryfall_date = ?, switched_at = ?, printings = ?,
                            cards = ?, tokens = ?, emblems = ?, art_series = ?, rules_date = ? WHERE id = 1
                        """.trimIndent(),
                    ).use {
                        it.setInt(1, slot)
                        it.setString(2, scryfallDate)
                        it.setTimestamp(3, Timestamp.from(at))
                        it.setInt(4, printings)
                        listOf("card", "token", "emblem", "art").forEachIndexed { i, kind ->
                            it.setInt(
                                5 + i,
                                kinds[kind] ?: 0,
                            )
                        }
                        it.setString(9, rulesDate)
                        it.executeUpdate()
                    }
                old
            }
        if (old != null && old != slot) empty(old)
    }

    private fun counts(
        c: Connection,
        slot: Int,
    ): Map<String, Int> =
        c
            .prepareStatement(
                "SELECT content_kind, count(*) FROM card_printing WHERE slot = ? GROUP BY content_kind",
            ).use { s ->
                s.setInt(1, slot)
                s.executeQuery().use { r -> buildMap { while (r.next()) put(r.getString(1), r.getInt(2)) } }
            }

    private fun catalogsIn(
        c: Connection,
        slot: Int,
    ): Set<String> =
        c.prepareStatement("SELECT DISTINCT catalog FROM card_catalog WHERE slot = ?").use { s ->
            s.setInt(1, slot)
            s.executeQuery().use { r -> buildSet { while (r.next()) add(r.getString(1)) } }
        }

    private fun empty(slot: Int) {
        require(slot == 1 || slot == 2)
        dataSource.inTransaction { c ->
            c.createStatement().use { it.execute("TRUNCATE card_printing_$slot") }
            c.prepareStatement("DELETE FROM card_catalog WHERE slot = ?").use {
                it.setInt(1, slot)
                it.executeUpdate()
            }
        }
    }

    companion object {
        const val SUPERTYPES = "supertypes"
        private const val BATCH = 500

        private val COLUMNS =
            listOf(
                "slot",
                "id",
                "oracle_id",
                "name",
                "name_search",
                "mana_cost",
                "cmc",
                "type_line",
                "raw_type_line",
                "oracle_text",
                "oracle_text_search",
                "colors",
                "color_identity",
                "produced_mana",
                "color_indicator",
                "power",
                "toughness",
                "loyalty",
                "defense",
                "rarity",
                "set_code",
                "set_name",
                "set_type",
                "collector_number",
                "lang",
                "released_at",
                "paper",
                "games",
                "promo",
                "promo_types",
                "frame_effects",
                "frame",
                "border_color",
                "finishes",
                "artist",
                "reserved",
                "full_art",
                "game_changer",
                "security_stamp",
                "image_status",
                "image_small",
                "image_normal",
                "image_png",
                "image_art_crop",
                "legalities",
                "keywords",
                "related_parts",
                "card_faces",
                "layout",
                "content_kind",
                "colors_mask",
                "identity_mask",
                "produced_mask",
                "trait_flags",
                "pips_w",
                "pips_u",
                "pips_b",
                "pips_r",
                "pips_g",
                "pips_c",
                "back_mana_cost",
                "back_power",
                "back_toughness",
                "back_loyalty",
                "back_defense",
                "back_colors",
                "back_colors_mask",
            )
        private val JSON_COLUMNS =
            setOf("promo_types", "frame_effects", "finishes", "legalities", "keywords", "related_parts", "card_faces")
        private val INSERT =
            "INSERT INTO card_printing (${COLUMNS.joinToString()}) VALUES (" +
                COLUMNS.joinToString { if (it in JSON_COLUMNS) "?::jsonb" else "?" } + ")"

        private fun PreparedStatement.bind(
            slot: Int,
            card: CardRow,
        ) {
            val values: List<Any?> =
                with(card) {
                    listOf(
                        slot,
                        id,
                        oracleId,
                        name,
                        nameSearch,
                        manaCost,
                        cmc,
                        typeLine,
                        rawTypeLine,
                        oracleText,
                        oracleTextSearch,
                        colors,
                        colorIdentity,
                        producedMana,
                        colorIndicator,
                        power,
                        toughness,
                        loyalty,
                        defense,
                        rarity,
                        setCode,
                        setName,
                        setType,
                        collectorNumber,
                        lang,
                        releasedAt,
                        paper,
                        games,
                        promo,
                        promoTypes,
                        frameEffects,
                        frame,
                        borderColor,
                        finishes,
                        artist,
                        reserved,
                        fullArt,
                        gameChanger,
                        securityStamp,
                        imageStatus,
                        imageSmall,
                        imageNormal,
                        imagePng,
                        imageArtCrop,
                        legalities,
                        keywords,
                        relatedParts,
                        cardFaces,
                        layout,
                        contentKind,
                        colorsMask,
                        identityMask,
                        producedMask,
                        traitFlags,
                    ) + pips +
                        listOf(
                            backManaCost,
                            backPower,
                            backToughness,
                            backLoyalty,
                            backDefense,
                            backColors,
                            backColorsMask,
                        )
                }
            check(values.size == COLUMNS.size)
            values.forEachIndexed { i, value ->
                if (value == null) {
                    setNull(i + 1, Types.OTHER)
                } else {
                    setObject(i + 1, value)
                }
            }
        }
    }
}
