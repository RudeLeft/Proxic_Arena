package net.barnflix.proxic.deck.depot

import net.barnflix.proxic.deck.DeckAccess
import net.barnflix.proxic.deck.DeckEntry
import net.barnflix.proxic.hall.DeckRecords
import net.barnflix.proxic.hall.HallCache
import java.util.UUID
import javax.sql.DataSource

// Reading a deck, its tokens and its records for the routes.

/**
 * [library] with [userId]'s record on each deck, from the Hall's
 * kept games: one pass over them, no read and no query per deck. Null [hall]
 * (the tests that mount the deck routes alone) leaves every record at 0–0.
 */
fun withRecords(
    library: DeckLibrary,
    hall: HallCache?,
    userId: UUID,
): DeckLibrary {
    if (hall == null || (library.mine.isEmpty() && library.sharedWithMe.isEmpty())) return library
    val kept = hall.hall()
    val records = DeckRecords.of(kept.games, userId)
    val tests = DeckRecords.of(kept.testGames, userId)
    if (records.isEmpty() && tests.isEmpty()) return library

    fun DeckSummary.scored(): DeckSummary {
        val people = records[deckId]
        val computer = tests[deckId]
        return copy(
            wins = people?.wins ?: 0,
            losses = people?.losses ?: 0,
            computerWins = computer?.wins ?: 0,
            computerLosses = computer?.losses ?: 0,
        )
    }
    return DeckLibrary(library.mine.map { it.scored() }, library.sharedWithMe.map { it.scored() })
}

internal fun ShareRecipient.view(): ShareRecipientView =
    ShareRecipientView(
        userId = userId.toString(),
        displayName = displayName,
        sharedAt = sharedAt,
        avatar = avatar,
    )

internal fun deckDetail(
    dataSource: DataSource,
    deckId: UUID,
    access: DeckAccess,
): DeckDetail? =
    dataSource.connection.use { connection ->
        val summary =
            connection
                .prepareStatement(
                    """
                    SELECT d.display_name, d.total_cards, d.distinct_cards, d.imported_at,
                           u.display_name
                      FROM imported_deck d
                      JOIN app_user u ON u.user_id = d.owner_user_id
                     WHERE d.deck_id = ?
                    """.trimIndent(),
                ).use { statement ->
                    statement.setObject(1, deckId)
                    statement.executeQuery().use { rows ->
                        if (!rows.next()) return@use null
                        listOf(
                            rows.getString(1),
                            rows.getInt(2),
                            rows.getInt(3),
                            rows.getTimestamp(4).toInstant().toString(),
                            rows.getString(5),
                        )
                    }
                } ?: return@use null

        val entries =
            connection
                .prepareStatement(
                    """
                    SELECT e.line_number, e.quantity, e.card_name, e.set_code, e.collector_number,
                           e.resolution_status, e.art_sha256, e.card_category,
                           e.back_face_name, f.art_sha256, e.section, e.type_line, e.rules_text,
                           e.not_playable
                      FROM deck_entry e
                      LEFT JOIN deck_face_art f
                        ON f.deck_id = e.deck_id AND f.face_name = lower(e.back_face_name)
                     WHERE e.deck_id = ? ORDER BY e.line_number
                    """.trimIndent(),
                ).use { statement ->
                    statement.setObject(1, deckId)
                    statement.executeQuery().use { rows ->
                        buildList {
                            while (rows.next()) {
                                val art = rows.getString(7)
                                val backArt = rows.getString(10)
                                add(
                                    DeckEntryView(
                                        lineNumber = rows.getInt(1),
                                        quantity = rows.getInt(2),
                                        cardName = rows.getString(3),
                                        setCode = rows.getString(4),
                                        collectorNumber = rows.getString(5),
                                        resolutionStatus = rows.getString(6),
                                        artUrl = art?.let { "/api/pictures/$it" },
                                        category = rows.getString(8),
                                        backFaceName = backArt?.let { rows.getString(9) },
                                        backArtUrl = backArt?.let { "/api/pictures/$it" },
                                        sideboard = rows.getString(11) == DeckEntry.SIDEBOARD,
                                        commander = rows.getString(11) == DeckEntry.COMMANDER,
                                        typeLine = rows.getString(12),
                                        rulesText = rows.getString(13),
                                        notPlayable = rows.getBoolean(14),
                                    ),
                                )
                            }
                        }
                    }
                }

        DeckDetail(
            deckId = deckId.toString(),
            displayName = summary[0] as String,
            totalCards = summary[1] as Int,
            distinctCards = summary[2] as Int,
            importedAt = summary[3] as String,
            entries = entries,
            ownerDisplayName = summary[4] as String,
            // The server states the relationship; the client
            // uses it to decide what to SHOW, never what to allow.
            access = access.name,
            tokens = deckTokens(connection, deckId),
        )
    }

/** The deck's token section, in its order. */
private fun deckTokens(
    connection: java.sql.Connection,
    deckId: UUID,
): List<DeckTokenView> =
    connection
        .prepareStatement(
            """
            SELECT quantity, token_name, set_code, collector_number, art_sha256
              FROM deck_token WHERE deck_id = ? ORDER BY line_number
            """.trimIndent(),
        ).use { statement ->
            statement.setObject(1, deckId)
            statement.executeQuery().use { rows ->
                buildList {
                    while (rows.next()) {
                        add(
                            DeckTokenView(
                                quantity = rows.getInt(1),
                                name = rows.getString(2),
                                setCode = rows.getString(3),
                                collectorNumber = rows.getString(4),
                                artUrl = rows.getString(5)?.let { "/api/pictures/$it" },
                            ),
                        )
                    }
                }
            }
        }
