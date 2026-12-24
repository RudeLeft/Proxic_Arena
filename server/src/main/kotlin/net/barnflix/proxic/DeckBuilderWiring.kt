package net.barnflix.proxic

import io.ktor.server.routing.Route
import net.barnflix.proxic.auth.Sessions
import net.barnflix.proxic.cards.CardLookup
import net.barnflix.proxic.cards.CardSearch
import net.barnflix.proxic.cards.PictureCopy
import net.barnflix.proxic.cards.cardLookupRoutes
import net.barnflix.proxic.cards.cardSearchRoutes
import net.barnflix.proxic.deck.CardResolver
import net.barnflix.proxic.deck.DeckAccessListener
import net.barnflix.proxic.deck.DeckRules
import net.barnflix.proxic.deck.WorkingDeckPut
import net.barnflix.proxic.deck.workingDeckRoutes
import net.barnflix.proxic.hall.HallCache

// Phase 13 -- the Deck Builder page's routes, wired from Application.kt's database routes.

/** Phase 13 -- the Deck Builder page's routes (administrators only until Gate A). */
@Suppress("LongParameterList") // the page's routes read what the Depot's read
internal fun Route.deckBuilderPageRoutes(
    config: ServerConfig,
    database: Database,
    sessions: Sessions,
    deckRules: DeckRules,
    pictures: PictureCopy?,
    deckAccess: DeckAccessListener,
    hall: HallCache?,
) {
    val dataSource = database.dataSource()
    // Spec 0273 -- the search file, playable from the same deck rules, and the exact look-ups.
    cardSearchRoutes(CardSearch(dataSource, deckRules::document), sessions)
    cardLookupRoutes(CardLookup(dataSource), sessions)
    // Spec 0272 -- working decks and Put in Deck Depot.
    workingDeckRoutes(dataSource, WorkingDeckPut(dataSource, CardResolver(config), pictures, deckAccess), hall)
}
