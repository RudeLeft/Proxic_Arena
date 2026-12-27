package net.barnflix.proxic.deck.builder

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import net.barnflix.proxic.cards.Formats
import net.barnflix.proxic.hall.DeckRecords
import net.barnflix.proxic.hall.HallCache
import java.util.UUID
import javax.sql.DataSource

// What the working deck routes work with, and a working deck as the page gets it.

/** What the routes share: the stores, and a working deck as the page sees it. */
internal class WorkingDesk(
    val dataSource: DataSource,
    val depot: WorkingDeckPut,
    val hall: HallCache?,
    check: WorkingDeckCheck,
) {
    val decks = WorkingDecks(dataSource, check::kept)
    val tabs = WorkingDeckTabs(dataSource)
    val columns = ListColumns(dataSource)
    val formats = DeckFormats(dataSource)
    val tokens = TokenPictures(dataSource)

    suspend fun view(
        owner: UUID,
        id: UUID,
    ): WorkingDeckView? =
        withContext(Dispatchers.IO) {
            val (deck, changed) = decks.getWithChanged(owner, id) ?: return@withContext null
            val origin = deck.originDeckId?.let { originOf(it, owner) }
            WorkingDeckView(
                deck.id.toString(),
                deck.displayName,
                deck.revision,
                deck.lines,
                origin,
                changed,
                depot.waits(deck.lines),
                deck.format?.let(Formats::of),
                deck.tokens,
            )
        }

    /** The Depot deck a working deck came from, with the player's record on it; null once it has gone. */
    private fun originOf(
        deckId: UUID,
        owner: UUID,
    ): WorkingOrigin? {
        val name =
            dataSource.connection.use { c ->
                c.prepareStatement("SELECT display_name FROM imported_deck WHERE deck_id = ?").use { s ->
                    s.setObject(1, deckId)
                    s.executeQuery().use { r -> if (r.next()) r.getString(1) else null }
                }
            } ?: return null
        val record = hall?.let { DeckRecords.of(it.hall().games, owner)[deckId.toString()] }
        return WorkingOrigin(deckId.toString(), name, record?.wins ?: 0, record?.losses ?: 0)
    }
}
