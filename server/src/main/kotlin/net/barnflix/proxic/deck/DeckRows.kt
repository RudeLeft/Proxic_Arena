package net.barnflix.proxic.deck

import net.barnflix.proxic.deck.check.resolutionKey
import net.barnflix.proxic.deck.pack.PreparedImport
import net.barnflix.proxic.deck.pictures.StoredArt
import net.barnflix.proxic.deck.pictures.isPrintingKey
import net.barnflix.proxic.deck.pictures.pictureFor
import java.util.UUID

// A deck's rows in Deck Depot, on the caller's transaction: the import's
// (DeckImporter, PHASE_02 §2.18: all of them or none) and, since spec 0272,
// the Deck Builder's Put in Deck Depot (WorkingDeckPut), which writes the same
// rows from the card list and the picture copy, and an Update's again in place.

/** §2.14 — the manifest shape, so a change can be detected later. */
private const val MANIFEST_SCHEMA_VERSION = 1

/** Every row of one deck, on the caller's transaction: all of them or none. */
internal fun saveDeck(
    connection: java.sql.Connection,
    prepared: PreparedImport,
) {
    val deckId = prepared.deckId
    val displayName = prepared.displayName
    val originalFilename = prepared.sourceFilename
    val checksum = prepared.checksum
    val deck = prepared.deck
    val resolutions = prepared.resolutions
    val art = prepared.art
    connection
        .prepareStatement(
            """
            INSERT INTO imported_deck
              (deck_id, display_name, source_filename, package_sha256,
               total_cards, distinct_cards, import_schema_version, owner_user_id,
               faces_checked, colors, words_checked)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, TRUE, ?, TRUE)
            """.trimIndent(),
        ).use { statement ->
            statement.setObject(1, deckId)
            statement.setString(2, displayName)
            statement.setString(3, originalFilename)
            statement.setString(4, checksum)
            statement.setInt(5, deck.totalCards)
            statement.setInt(6, deck.entries.size)
            statement.setInt(7, MANIFEST_SCHEMA_VERSION)
            statement.setObject(8, prepared.ownerUserId)
            // Spec 0012 — for the icon the Deck Depot suggests.
            // Spec 0215 -- the deck's own cards: a sideboard's do not colour it.
            statement.setString(
                9,
                DeckIcons.deckColors(deck.entries.mapNotNull { resolutions[it.resolutionKey] }),
            )
            statement.executeUpdate()
        }
    saveDeckLines(connection, prepared)
}

/**
 * A deck's lines, their pictures, face pictures, tokens and art crops, on the
 * caller's transaction. Spec 0272: also what an Update writes again, in place.
 */
internal fun saveDeckLines(
    connection: java.sql.Connection,
    prepared: PreparedImport,
) {
    val deckId = prepared.deckId
    val deck = prepared.deck
    val resolutions = prepared.resolutions
    val art = prepared.art
    saveArtRows(connection, art.values + prepared.crops.values)

    for (entry in deck.allEntries) {
        val resolution = resolutions[entry.resolutionKey]
        connection
            .prepareStatement(
                """
                INSERT INTO deck_entry
                  (deck_id, line_number, quantity, card_name, set_code,
                   collector_number, source_text, resolution_status,
                   resolved_set, resolved_number, art_sha256, card_category,
                   back_face_name, section, type_line, rules_text)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """.trimIndent(),
            ).use { statement ->
                statement.setObject(1, deckId)
                statement.setInt(2, entry.lineNumber)
                statement.setInt(3, entry.quantity)
                statement.setString(4, entry.name)
                statement.setString(5, entry.setCode)
                statement.setString(6, entry.collectorNumber)
                statement.setString(7, entry.sourceText)
                statement.setString(8, resolution?.status?.name ?: "UNAVAILABLE")
                statement.setString(9, resolution?.actualSet)
                statement.setString(10, resolution?.actualNumber)
                statement.setString(11, pictureFor(art, entry)?.sha256)
                statement.setString(12, resolution?.category)
                statement.setString(13, resolution?.backFace)
                // Spec 0215 -- the deck's own line, or its sideboard's.
                statement.setString(14, if (entry.sideboard) "SIDEBOARD" else "MAIN")
                // Spec 0233 -- Forge's words for the card, for the Deck Depot's
                // words when its picture fails to load.
                statement.setString(15, resolution?.typeLine)
                statement.setString(16, resolution?.rulesText)
                statement.executeUpdate()
            }
    }

    insertFaceArt(connection, deckId, deck, art)
    insertTokens(connection, deckId, deck.tokens, art)
    insertCrops(connection, deckId, prepared.crops)
}

/**
 * The rows of [pictures], those already there left as they are: another deck
 * may have the same picture. In the order of their hashes, so two decks being
 * saved at once never each wait for a picture the other has written.
 */
internal fun saveArtRows(
    connection: java.sql.Connection,
    pictures: Collection<StoredArt>,
) {
    for (stored in pictures.distinctBy { it.sha256 }.sortedBy { it.sha256 }) {
        connection
            .prepareStatement(
                "INSERT INTO art_asset (content_sha256, byte_size) VALUES (?, ?) ON CONFLICT DO NOTHING",
            ).use {
                it.setString(1, stored.sha256)
                it.setLong(2, stored.byteSize)
                it.executeUpdate()
            }
    }
}

/** Spec 0022 -- the token section's rows, each with the picture filed under its name. */
private fun insertTokens(
    connection: java.sql.Connection,
    deckId: UUID,
    tokens: List<DeckEntry>,
    art: Map<String, StoredArt>,
) {
    for (token in tokens) {
        connection
            .prepareStatement(
                """
                INSERT INTO deck_token
                  (deck_id, line_number, quantity, token_name, set_code, collector_number,
                   source_text, art_sha256)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """.trimIndent(),
            ).use { statement ->
                statement.setObject(1, deckId)
                statement.setInt(2, token.lineNumber)
                statement.setInt(3, token.quantity)
                statement.setString(4, token.name)
                statement.setString(5, token.setCode)
                statement.setString(6, token.collectorNumber)
                statement.setString(7, token.sourceText)
                statement.setString(8, art[token.frontFaceName.lowercase()]?.sha256)
                statement.executeUpdate()
            }
    }
}

/**
 * §7.59 — a picture that is no entry's front face: the back of a card that
 * turns over, kept by that face's name. Not a printing's own picture (spec
 * 0053): its line has it.
 */
private fun insertFaceArt(
    connection: java.sql.Connection,
    deckId: UUID,
    deck: ParsedDeck,
    art: Map<String, StoredArt>,
) {
    val fronts = (deck.allEntries + deck.tokens).map { it.frontFaceName.lowercase() }.toSet()
    for ((face, stored) in art.filterKeys { it !in fronts && !isPrintingKey(it) }) {
        connection
            .prepareStatement(
                """
                INSERT INTO deck_face_art (deck_id, face_name, art_sha256)
                VALUES (?, ?, ?) ON CONFLICT (deck_id, face_name) DO NOTHING
                """.trimIndent(),
            ).use { statement ->
                statement.setObject(1, deckId)
                statement.setString(2, face)
                statement.setString(3, stored.sha256)
                statement.executeUpdate()
            }
    }
}

/** Spec 0051 -- each picture's art crop, for the table, by the picture's name. */
private fun insertCrops(
    connection: java.sql.Connection,
    deckId: UUID,
    crops: Map<String, StoredArt>,
) {
    for ((face, stored) in crops) {
        connection
            .prepareStatement(
                "INSERT INTO deck_crop_art (deck_id, face_name, art_sha256) VALUES (?, ?, ?)",
            ).use { statement ->
                statement.setObject(1, deckId)
                statement.setString(2, face)
                statement.setString(3, stored.sha256)
                statement.executeUpdate()
            }
    }
}

/**
 * A deck's lines as a game plays them; empty when there is no such deck.
 *
 * With the printing Forge resolved at import, not the one the player asked
 * for: a card kept in the player's own printing plays as Forge's. The check
 * before a game and the game itself both ask here, so what was checked is
 * what is played.
 */
internal fun linesAsPlayed(
    connection: java.sql.Connection,
    deckId: UUID,
): List<DeckEntry> =
    connection
        .prepareStatement(
            """
            SELECT quantity, card_name, resolved_set, resolved_number,
                   source_text, line_number, section
              FROM deck_entry
             WHERE deck_id = ?
             ORDER BY line_number
            """.trimIndent(),
        ).use { statement ->
            statement.setObject(1, deckId)
            statement.executeQuery().use { rows ->
                buildList {
                    while (rows.next()) {
                        add(
                            DeckEntry(
                                quantity = rows.getInt(1),
                                name = rows.getString(2),
                                setCode = rows.getString(3),
                                collectorNumber = rows.getString(4),
                                sourceText = rows.getString(5),
                                lineNumber = rows.getInt(6),
                                sideboard = rows.getString(7) == "SIDEBOARD",
                            ),
                        )
                    }
                }
            }
        }
