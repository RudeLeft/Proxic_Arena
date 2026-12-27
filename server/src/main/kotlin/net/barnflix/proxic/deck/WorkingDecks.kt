package net.barnflix.proxic.deck

import kotlinx.serialization.Serializable
import net.barnflix.proxic.inTransaction
import java.sql.Connection
import java.util.Locale
import java.util.UUID
import javax.sql.DataSource

// Spec 0272 (Phase 13 P13-03; Decisions 140, 149) -- working decks: every deck
// a player is building in the Deck Builder, finished or not, kept on the
// server (V054__working_decks.sql) until the player deletes it.
//
// Never in Deck Depot, never pickable in a room, never shared, never in the
// Hall: those all read imported_deck, and a working deck is not in it. Every
// query here names its owner, so another player can neither read, save nor
// delete one.

/** One line of a working deck: a card, in one printing, so many copies, in the main deck or the sideboard. */
@Serializable
data class WorkingLine(
    val quantity: Int,
    val cardName: String,
    val setCode: String? = null,
    val collectorNumber: String? = null,
    val sideboard: Boolean = false,
)

/** A working deck as stored. */
data class WorkingDeck(
    val id: UUID,
    val owner: UUID,
    val displayName: String,
    val icon: String?,
    val originDeckId: UUID?,
    val revision: Long,
    val lines: List<WorkingLine>,
    /** Spec 0287 -- the format it is built for, by Scryfall's key; null for any format. */
    val format: String? = null,
    /** Spec 0294 -- the pictures picked for the tokens it brings. */
    val tokens: List<WorkingLine> = emptyList(),
)

/** A working deck in the page's list. */
@Serializable
data class WorkingDeckSummary(
    val workingDeckId: String,
    val displayName: String,
    val cards: Int,
    val updatedAt: String,
    /** Spec 0284 -- its place among the open tabs; null while it is put away. */
    val tab: Int? = null,
    /** It came from a Deck Depot deck, or was put there. */
    val inDepot: Boolean = false,
    /** Cards changed since (Decision 149 Q5); counted for an open tab only. */
    val changed: Int = 0,
)

sealed interface SaveResult {
    data class Saved(
        val revision: Long,
    ) : SaveResult

    /** The page saw an older revision than the one stored: the newer one stays. */
    data object Stale : SaveResult

    data object Gone : SaveResult
}

sealed interface WorkingRename {
    data object Renamed : WorkingRename

    /** Taken: [suggestion] is the next free name ("Goblins 2"). */
    data class Taken(
        val suggestion: String,
    ) : WorkingRename

    data object Gone : WorkingRename
}

/** A new working deck's name, icon and the Depot deck (and its version) it came from. */
internal class WorkingHead(
    val name: String,
    val icon: String? = null,
    val origin: Pair<UUID, Int>? = null,
    val format: String? = null,
    val tokens: List<WorkingLine> = emptyList(),
)

class WorkingDecks(
    private val dataSource: DataSource,
    /** A deck's lines as Put in Deck Depot would keep them ([WorkingDeckCheck.kept]). */
    private val kept: (List<WorkingLine>) -> List<WorkingLine> = { it },
) {
    /** A working deck with the count of its cards changed since it was put in Deck Depot (0 when it never was). */
    fun getWithChanged(
        owner: UUID,
        id: UUID,
    ): Pair<WorkingDeck, Int>? {
        val (deck, depot) =
            dataSource.connection.use { c ->
                val deck = read(c, owner, id) ?: return null
                deck to deck.originDeckId?.let { depotLines(c, it) }
            }
        return deck to (depot?.let { changed(it, kept(deck.lines)) } ?: 0)
    }

    fun list(owner: UUID): List<WorkingDeckSummary> =
        dataSource.connection
            .use { c ->
                c
                    .prepareStatement(
                        """
                        SELECT w.working_deck_id, w.display_name, w.updated_at,
                               coalesce((SELECT sum(quantity) FROM working_deck_line l
                                          WHERE l.working_deck_id = w.working_deck_id AND NOT l.sideboard), 0),
                               w.tab_position, w.origin_deck_id
                          FROM working_deck w WHERE w.owner_user_id = ?
                         ORDER BY lower(w.display_name)
                        """.trimIndent(),
                    ).use { s ->
                        s.setObject(1, owner)
                        s.executeQuery().use { r ->
                            buildList {
                                while (r.next()) {
                                    add(
                                        WorkingDeckSummary(
                                            r.getObject(1).toString(),
                                            r.getString(2),
                                            r.getInt(4),
                                            r.getTimestamp(3).toInstant().toString(),
                                            (r.getObject(5) as Number?)?.toInt(),
                                            r.getObject(6) != null,
                                        ),
                                    )
                                }
                            }
                        }
                    }
            }.map { deck ->
                if (deck.tab == null || !deck.inDepot) return@map deck
                deck.copy(changed = getWithChanged(owner, UUID.fromString(deck.workingDeckId))?.second ?: 0)
            }

    /** A new, empty working deck named "New Deck" (or the next free name). */
    fun create(owner: UUID): UUID =
        dataSource.inTransaction { c ->
            DeckNames.lockOwner(c, owner)
            insert(c, owner, WorkingHead(DeckNames.nextFree(c, owner, NEW_DECK)), emptyList())
        }

    fun get(
        owner: UUID,
        id: UUID,
    ): WorkingDeck? = dataSource.connection.use { read(it, owner, id) }

    /** Replaces the whole list, if [seen] is still the stored revision. */
    fun save(
        owner: UUID,
        id: UUID,
        seen: Long,
        lines: List<WorkingLine>,
    ): SaveResult =
        dataSource.inTransaction { c ->
            val current =
                c
                    .prepareStatement(
                        "SELECT revision FROM working_deck WHERE working_deck_id = ? AND owner_user_id = ? FOR UPDATE",
                    ).use { s ->
                        s.setObject(1, id)
                        s.setObject(2, owner)
                        s.executeQuery().use { r -> if (r.next()) r.getLong(1) else null }
                    } ?: return@inTransaction SaveResult.Gone
            if (seen != current) return@inTransaction SaveResult.Stale
            writeLines(c, id, lines)
            c
                .prepareStatement(
                    "UPDATE working_deck SET revision = revision + 1, updated_at = now() WHERE working_deck_id = ?",
                ).use { s ->
                    s.setObject(1, id)
                    s.executeUpdate()
                }
            SaveResult.Saved(current + 1)
        }

    fun rename(
        owner: UUID,
        id: UUID,
        name: String,
    ): WorkingRename =
        dataSource.inTransaction { c ->
            DeckNames.lockOwner(c, owner)
            val deck = read(c, owner, id) ?: return@inTransaction WorkingRename.Gone
            // Its own Depot deck is the same deck, not a clash.
            if (DeckNames.taken(c, owner, name, except = deck.originDeckId, exceptWorking = id)) {
                return@inTransaction WorkingRename.Taken(
                    DeckNames.nextFree(c, owner, name, except = deck.originDeckId, exceptWorking = id),
                )
            }
            c
                .prepareStatement(
                    "UPDATE working_deck SET display_name = ?, updated_at = now() WHERE working_deck_id = ?",
                ).use { s ->
                    s.setString(1, name)
                    s.setObject(2, id)
                    s.executeUpdate()
                }
            WorkingRename.Renamed
        }

    fun delete(
        owner: UUID,
        id: UUID,
    ): Boolean =
        dataSource.connection.use { c ->
            c.prepareStatement("DELETE FROM working_deck WHERE working_deck_id = ? AND owner_user_id = ?").use { s ->
                s.setObject(1, id)
                s.setObject(2, owner)
                s.executeUpdate() == 1
            }
        }

    /**
     * Edit on one's own Depot deck (Decision 149 Q1): its working deck,
     * made from the deck's lines the first time and reopened after. Null
     * when [owner] does not own [deckId].
     */
    fun editOwn(
        owner: UUID,
        deckId: UUID,
    ): UUID? =
        dataSource.inTransaction { c ->
            DeckNames.lockOwner(c, owner)
            val depot = depotDeck(c, deckId)?.takeIf { it.owner == owner } ?: return@inTransaction null
            workingOf(c, deckId)?.let { return@inTransaction it }
            val head =
                WorkingHead(
                    depot.name,
                    depot.icon,
                    deckId to depot.version,
                    tokens = TokenPictures.ofDepot(c, deckId),
                )
            insert(c, owner, head, depotLines(c, deckId))
        }

    /**
     * Edit a copy of a deck shared with [owner] (Decision 140 Q8): a working
     * deck of their own named like it (or the next free name), linked to
     * nothing, so it can only be added as a new deck. The owner's deck is
     * only read.
     */
    fun editCopy(
        owner: UUID,
        deckId: UUID,
    ): UUID? =
        dataSource.inTransaction { c ->
            DeckNames.lockOwner(c, owner)
            val depot = depotDeck(c, deckId) ?: return@inTransaction null
            val name = DeckNames.nextFree(c, owner, depot.name)
            val head = WorkingHead(name, depot.icon, tokens = TokenPictures.ofDepot(c, deckId))
            insert(c, owner, head, depotLines(c, deckId))
        }

    private class Depot(
        val owner: UUID,
        val name: String,
        val icon: String?,
        val version: Int,
    )

    private fun depotDeck(
        c: Connection,
        deckId: UUID,
    ): Depot? =
        c
            .prepareStatement(
                "SELECT owner_user_id, display_name, icon, version FROM imported_deck WHERE deck_id = ?",
            ).use { s ->
                s.setObject(1, deckId)
                s.executeQuery().use { r ->
                    if (r.next()) Depot(r.getObject(1) as UUID, r.getString(2), r.getString(3), r.getInt(4)) else null
                }
            }

    companion object {
        const val NEW_DECK = "New Deck"

        /** The most lines a working deck holds: far past any 100-card deck and its sideboard. */
        const val MAX_LINES = 250

        /** The most copies one line holds (a deck of basic lands is under 100). */
        const val MAX_QUANTITY = 250

        internal fun insert(
            c: Connection,
            owner: UUID,
            head: WorkingHead,
            lines: List<WorkingLine>,
        ): UUID {
            val id = UUID.randomUUID()
            c
                .prepareStatement(
                    """
                    INSERT INTO working_deck
                      (working_deck_id, owner_user_id, display_name, icon, origin_deck_id, origin_version, format)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                    """.trimIndent(),
                ).use { s ->
                    s.setObject(1, id)
                    s.setObject(2, owner)
                    s.setString(3, head.name)
                    s.setString(4, head.icon)
                    s.setObject(5, head.origin?.first)
                    s.setObject(6, head.origin?.second)
                    s.setString(7, head.format)
                    s.executeUpdate()
                }
            writeLines(c, id, lines)
            TokenPictures.write(c, id, head.tokens)
            return id
        }

        /** The working deck made from Depot deck [deckId], if any. */
        fun workingOf(
            c: Connection,
            deckId: UUID,
        ): UUID? =
            c.prepareStatement("SELECT working_deck_id FROM working_deck WHERE origin_deck_id = ?").use { s ->
                s.setObject(1, deckId)
                s.executeQuery().use { r -> if (r.next()) r.getObject(1) as UUID else null }
            }

        fun read(
            c: Connection,
            owner: UUID,
            id: UUID,
        ): WorkingDeck? {
            val head =
                c
                    .prepareStatement(
                        """
                        SELECT display_name, icon, origin_deck_id, revision, format
                          FROM working_deck WHERE working_deck_id = ? AND owner_user_id = ?
                        """.trimIndent(),
                    ).use { s ->
                        s.setObject(1, id)
                        s.setObject(2, owner)
                        s.executeQuery().use { r ->
                            if (!r.next()) return null
                            WorkingDeck(
                                id,
                                owner,
                                r.getString(1),
                                r.getString(2),
                                r.getObject(3) as UUID?,
                                r.getLong(4),
                                emptyList(),
                                r.getString(5),
                            )
                        }
                    }
            val lines =
                c
                    .prepareStatement(
                        """
                        SELECT quantity, card_name, set_code, collector_number, sideboard
                          FROM working_deck_line WHERE working_deck_id = ? ORDER BY position
                        """.trimIndent(),
                    ).use { s ->
                        s.setObject(1, id)
                        s.executeQuery().use { r ->
                            buildList {
                                while (r.next()) {
                                    add(
                                        WorkingLine(
                                            r.getInt(1),
                                            r.getString(2),
                                            r.getString(3),
                                            r.getString(4),
                                            r.getBoolean(5),
                                        ),
                                    )
                                }
                            }
                        }
                    }
            return head.copy(lines = lines, tokens = TokenPictures.of(c, id))
        }

        /** A Depot deck's lines as a working deck holds them: each card's set and number come with it. */
        fun depotLines(
            c: Connection,
            deckId: UUID,
        ): List<WorkingLine> =
            c
                .prepareStatement(
                    """
                    SELECT quantity, card_name, set_code, collector_number, section
                      FROM deck_entry WHERE deck_id = ? ORDER BY line_number
                    """.trimIndent(),
                ).use { s ->
                    s.setObject(1, deckId)
                    s.executeQuery().use { r ->
                        buildList {
                            while (r.next()) {
                                add(
                                    WorkingLine(
                                        r.getInt(1),
                                        r.getString(2),
                                        r.getString(3),
                                        r.getString(4),
                                        r.getString(5) == "SIDEBOARD",
                                    ),
                                )
                            }
                        }
                    }
                }

        fun writeLines(
            c: Connection,
            id: UUID,
            lines: List<WorkingLine>,
        ) {
            c.prepareStatement("DELETE FROM working_deck_line WHERE working_deck_id = ?").use { s ->
                s.setObject(1, id)
                s.executeUpdate()
            }
            c
                .prepareStatement(
                    """
                    INSERT INTO working_deck_line
                      (working_deck_id, position, quantity, card_name, set_code, collector_number, sideboard)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                    """.trimIndent(),
                ).use { s ->
                    lines.forEachIndexed { i, line ->
                        s.setObject(1, id)
                        s.setInt(2, i + 1)
                        s.setInt(3, line.quantity)
                        s.setString(4, line.cardName)
                        s.setString(5, line.setCode)
                        s.setString(6, line.collectorNumber)
                        s.setBoolean(7, line.sideboard)
                        s.addBatch()
                    }
                    s.executeBatch()
                }
        }

        /**
         * Decision 149 Q5 -- how many cards differ between a Depot deck's
         * lines and a working deck's: per card (name, set and number; main
         * deck and sideboard apart), the copies taken out and the copies put
         * in, and the larger of the two, so each card swapped, added or taken
         * out counts once.
         */
        fun changed(
            depot: List<WorkingLine>,
            working: List<WorkingLine>,
        ): Int {
            val was = counts(depot)
            val now = counts(working)
            var out = 0
            var into = 0
            for (key in was.keys + now.keys) {
                val diff = (now[key] ?: 0) - (was[key] ?: 0)
                if (diff > 0) into += diff else out -= diff
            }
            return maxOf(out, into)
        }

        private fun counts(lines: List<WorkingLine>): Map<String, Int> =
            lines
                .groupBy {
                    listOf(
                        it.cardName.trim(),
                        it.setCode.orEmpty(),
                        it.collectorNumber.orEmpty(),
                        it.sideboard.toString(),
                    ).joinToString("|")
                        .lowercase(Locale.ROOT)
                }.mapValues { (_, same) -> same.sumOf { it.quantity } }
    }
}
