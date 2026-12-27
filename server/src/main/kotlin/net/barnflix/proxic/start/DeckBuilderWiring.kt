package net.barnflix.proxic.start

import io.ktor.server.application.ApplicationStopped
import io.ktor.server.routing.Route
import io.ktor.server.routing.application
import net.barnflix.proxic.base.Database
import net.barnflix.proxic.cards.CardList
import net.barnflix.proxic.cards.CardLookup
import net.barnflix.proxic.cards.CardSearch
import net.barnflix.proxic.cards.cardLookupRoutes
import net.barnflix.proxic.cards.cardSearchRoutes
import net.barnflix.proxic.deck.DeckAccessListener
import net.barnflix.proxic.deck.builder.TurnedPicture
import net.barnflix.proxic.deck.builder.WorkingDeckCheck
import net.barnflix.proxic.deck.builder.WorkingDeckPut
import net.barnflix.proxic.deck.builder.workingDeckRoutes
import net.barnflix.proxic.deck.check.CardResolver
import net.barnflix.proxic.deck.check.DeckRules
import net.barnflix.proxic.deck.depot.DepotReprint
import net.barnflix.proxic.deck.pictures.ArtStore
import net.barnflix.proxic.deck.print.ProxyPrints
import net.barnflix.proxic.deck.print.proxyRoutes
import net.barnflix.proxic.hall.HallCache
import java.io.File

// Phase 13 -- the Deck Builder page's routes, wired from Application.kt's database routes.

/** Phase 13 -- the Deck Builder page's routes (every signed-in player since Gate A, Decision 158). */
@Suppress("LongParameterList") // the page's routes read what the Depot's read
internal fun Route.deckBuilderPageRoutes(
    config: ServerConfig,
    database: Database,
    deckRules: DeckRules,
    cardList: CardList,
    deckAccess: DeckAccessListener,
    hall: HallCache?,
) {
    val dataSource = database.dataSource()
    // Spec 0273 -- the search file, playable from the same deck rules, and the exact look-ups.
    cardSearchRoutes(CardSearch(dataSource, deckRules::document))
    cardLookupRoutes(CardLookup(dataSource))
    // Spec 0272 -- working decks and Put in Deck Depot; spec 0275 -- the deck column's check, which Put runs too.
    val check = WorkingDeckCheck(dataSource, deckRules::ready, deckRules::document)
    val turn = TurnedPicture(ArtStore(File(config.dataRoot)))
    val depot = WorkingDeckPut(dataSource, CardResolver(config), cardList.pictures, deckAccess, check, turn)
    workingDeckRoutes(dataSource, depot, hall, check)
    // Spec 0279 -- Print proxies: the pictures through the server's own Scryfall client.
    cardList.scryfall?.let { scryfall ->
        val prints = ProxyPrints(File(config.dataRoot, "temp")) { url, into -> scryfall.download(url, into) }
        application.monitor.subscribe(ApplicationStopped) { prints.close() }
        proxyRoutes(dataSource, prints, DepotReprint(dataSource, CardResolver(config), cardList.pictures))
    }
}
