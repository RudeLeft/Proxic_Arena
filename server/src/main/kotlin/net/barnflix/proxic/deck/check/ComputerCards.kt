package net.barnflix.proxic.deck.check

import net.barnflix.proxic.deck.linesAsPlayed
import java.util.UUID
import javax.sql.DataSource

/**
 * The cards of a deck the computer doesn't know how to use, by the engine's
 * own list, in the deck's order. None while the engine's cards are not read yet:
 * a room never waits for that.
 */
fun computerAvoids(
    dataSource: DataSource,
    rules: DeckRules,
): (UUID) -> List<String> =
    { deckId ->
        rules
            .ready()
            ?.let(DeckPool::of)
            ?.let { pool ->
                dataSource.connection
                    .use { linesAsPlayed(it, deckId) }
                    .map { it.name }
                    .distinct()
                    .filter { pool.card(it)?.computerAvoids == true }
            }.orEmpty()
    }
