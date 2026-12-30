package net.barnflix.proxic.deck.depot

import net.barnflix.proxic.base.warnCoded
import net.barnflix.proxic.deck.DeckEntry
import net.barnflix.proxic.deck.DeckIcons
import net.barnflix.proxic.deck.check.CardResolution
import net.barnflix.proxic.deck.check.CardResolver
import net.barnflix.proxic.deck.check.resolutionKey
import org.slf4j.Logger
import java.util.UUID
import javax.sql.DataSource
import kotlin.concurrent.thread

// The one-time fill of card categories.
//
// Decks imported before V011 have no LAND / CREATURE / SPELL on their entries. The engine decides what
// is playable; the card list is for search only (CARD-001, ARCH-001), so the answer is asked of Forge,
// the same way an import asks it: one worker per deck, one deck at a time, in the background after
// startup. A worker costs ~600 MB while it runs, so never two at once.
//
// The same one question also asks for the back face (the face a card turns
// over to, for the Depot's zoom) and the card's type line and rules text
// (imported_deck.words_checked, V050): a deck not yet asked about its faces
// (imported_deck.faces_checked, V020) or its words is filled the same way.
//
// Once every entry has a category and every deck its faces this finds
// nothing and costs one query per start. A deck Forge cannot sort is left as it is:
// the page shows those cards in an unsorted band, and the next start tries
// again.

class DeckCategoryFill(
    private val dataSource: DataSource,
    private val resolver: CardResolver,
    private val log: Logger,
    /** Decks were given their colours, which the Hall shows. */
    private val filledSome: () -> Unit = {},
) {
    @Volatile private var stopping = false

    /** Starts the fill on a background thread; returns at once. */
    fun start() {
        thread(name = "deck-category-fill", isDaemon = true) {
            runCatching { fillAll() }
                .onFailure { log.warnCoded("CATEGORY_FILL_STOPPED", "deck category fill stopped: {}", it.toString()) }
        }
    }

    fun stop() {
        stopping = true
    }

    /** Fills every deck that needs it. Returns how many decks were filled. */
    fun fillAll(): Int {
        var filled = 0
        for (deckId in decksNeedingIt()) {
            if (stopping) break
            // Null: Forge did not answer, so there is no point asking for
            // the next deck either. The next start tries again.
            val sorted = fill(deckId)
            if (sorted == null) {
                log.warnCoded(
                    "CATEGORY_FILL_STOPPED",
                    "deck category fill: Forge did not answer for deck {}; stopping",
                    deckId,
                )
                break
            }
            if (sorted) filled++
        }
        if (filled > 0) {
            log.info("deck category fill: {} deck(s) sorted", filled)
            filledSome()
        }
        return filled
    }

    private fun decksNeedingIt(): List<UUID> =
        dataSource.connection.use { connection ->
            connection
                .prepareStatement(
                    """
                    SELECT DISTINCT d.deck_id FROM imported_deck d
                      JOIN deck_entry e ON e.deck_id = d.deck_id
                     WHERE e.card_category IS NULL OR NOT d.faces_checked OR d.colors IS NULL
                        OR NOT d.words_checked
                    """.trimIndent(),
                ).use { statement ->
                    statement.executeQuery().use { rows ->
                        buildList { while (rows.next()) add(rows.getObject(1, UUID::class.java)) }
                    }
                }
        }

    /** Whether Forge sorted at least one card of [deckId]; null when it did not answer. */
    private fun fill(deckId: UUID): Boolean? {
        val entries =
            dataSource.connection.use { connection ->
                connection
                    .prepareStatement(
                        """
                        SELECT line_number, quantity, card_name, set_code, collector_number, source_text, section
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
                                            quantity = rows.getInt(2),
                                            name = rows.getString(3),
                                            setCode = rows.getString(4),
                                            collectorNumber = rows.getString(5),
                                            sourceText = rows.getString(6),
                                            lineNumber = rows.getInt(1),
                                            sideboard = rows.getString(7) == DeckEntry.SIDEBOARD,
                                            commander = rows.getString(7) == DeckEntry.COMMANDER,
                                        ),
                                    )
                                }
                            }
                        }
                    }
            }
        if (entries.isEmpty()) return true

        val resolved = resolver.resolve(entries)
        if (resolved.all { it.status == CardResolution.Status.UNAVAILABLE }) return null
        val answers =
            resolved
                .filter { it.category != null }
                .associateBy { it.name.lowercase() }
        if (answers.isEmpty()) return false

        dataSource.connection.use { connection ->
            connection
                .prepareStatement(
                    "UPDATE deck_entry SET card_category = COALESCE(card_category, ?), back_face_name = ?, " +
                        "type_line = ?, rules_text = ? WHERE deck_id = ? AND line_number = ?",
                ).use { statement ->
                    for (entry in entries) {
                        val answer = answers[entry.name.lowercase()] ?: continue
                        statement.setString(1, answer.category)
                        statement.setString(2, answer.backFace)
                        // The card's words, for the Deck Depot.
                        statement.setString(3, answer.typeLine)
                        statement.setString(4, answer.rulesText)
                        statement.setObject(5, deckId)
                        statement.setInt(6, entry.lineNumber)
                        statement.addBatch()
                    }
                    statement.executeBatch()
                }
            connection
                .prepareStatement(
                    "UPDATE imported_deck SET faces_checked = TRUE, words_checked = TRUE, " +
                        "colors = COALESCE(colors, ?) WHERE deck_id = ?",
                ).use {
                    // The deck's own colours, for its suggested icon: a sideboard's do not count.
                    val own = entries.filterNot { e -> e.sideboard }.map { e -> e.resolutionKey }.toSet()
                    it.setString(1, DeckIcons.deckColors(resolved.filter { r -> r.key in own }))
                    it.setObject(2, deckId)
                    it.executeUpdate()
                }
        }
        return true
    }
}
