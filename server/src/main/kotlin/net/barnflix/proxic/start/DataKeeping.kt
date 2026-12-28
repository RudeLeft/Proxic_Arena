package net.barnflix.proxic.start

import io.ktor.server.routing.Route
import net.barnflix.proxic.base.Database
import net.barnflix.proxic.cards.CardList
import net.barnflix.proxic.cards.startCardList
import net.barnflix.proxic.deck.pack.startUploadCleanup
import java.io.File

// Background keeping of the data folder and the card list, split from
// Application.kt (detekt counts its function's lines).

/**
 * The upload folders' clean-up; the card list, its
 * daily check started (the Admin API reads its state).
 */
internal fun Route.startDataKeeping(
    config: ServerConfig,
    database: Database,
): CardList {
    startUploadCleanup(File(config.dataRoot))
    return startCardList(config, database.dataSource())
}
