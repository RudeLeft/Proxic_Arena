package net.barnflix.proxic

import io.ktor.server.application.ApplicationStopped
import io.ktor.server.routing.Route
import io.ktor.server.routing.application
import net.barnflix.proxic.auth.Sessions
import net.barnflix.proxic.cards.CardList
import net.barnflix.proxic.cards.CardLookup
import net.barnflix.proxic.cards.CardSearch
import net.barnflix.proxic.cards.cardLookupRoutes
import net.barnflix.proxic.cards.cardSearchRoutes
import net.barnflix.proxic.deck.ArtStore
import net.barnflix.proxic.deck.CardResolver
import net.barnflix.proxic.deck.DeckAccessListener
import net.barnflix.proxic.deck.DeckPictureParts
import net.barnflix.proxic.deck.DeckPictures
import net.barnflix.proxic.deck.DeckRules
import net.barnflix.proxic.deck.DepotReprint
import net.barnflix.proxic.deck.ProxyPrints
import net.barnflix.proxic.deck.TurnedPicture
import net.barnflix.proxic.deck.WorkingDeckCheck
import net.barnflix.proxic.deck.WorkingDeckPut
import net.barnflix.proxic.deck.proxyRoutes
import net.barnflix.proxic.deck.workingDeckRoutes
import net.barnflix.proxic.hall.HallCache
import net.barnflix.proxic.match.MatchRuntime
import java.io.File
import java.time.Instant

// Phase 13 -- the Deck Builder page's routes, wired from Application.kt's database routes.

/** Spec 0289 -- every Depot deck's pictures replaced once by the picture copy's; carries on after a restart. */
internal fun startDeckPictures(
    config: ServerConfig,
    database: Database,
    cardList: CardList,
    runtime: MatchRuntime,
): DeckPictures {
    val store = ArtStore(File(config.dataRoot))
    val parts =
        DeckPictureParts(
            dataSource = database.dataSource(),
            store = store,
            resolver = CardResolver(config),
            copy = cardList.pictures,
            turn = TurnedPicture(store),
            inPlay = { runtime.games.flatMap { game -> game.match.participants.mapNotNull { it.deckId } }.toSet() },
        )
    val decks =
        DeckPictures(
            parts,
            ready = {
                cardList.pictures?.view(Instant.now())?.let { it.listReady && it.done >= it.total } == true
            },
        )
    decks.resume()
    return decks
}

/** Phase 13 -- the Deck Builder page's routes (every signed-in player since Gate A, Decision 158). */
@Suppress("LongParameterList") // the page's routes read what the Depot's read
internal fun Route.deckBuilderPageRoutes(
    config: ServerConfig,
    database: Database,
    sessions: Sessions,
    deckRules: DeckRules,
    cardList: CardList,
    deckAccess: DeckAccessListener,
    hall: HallCache?,
) {
    val dataSource = database.dataSource()
    // Spec 0273 -- the search file, playable from the same deck rules, and the exact look-ups.
    cardSearchRoutes(CardSearch(dataSource, deckRules::document), sessions)
    cardLookupRoutes(CardLookup(dataSource), sessions)
    // Spec 0272 -- working decks and Put in Deck Depot; spec 0275 -- the deck column's check, which Put runs too.
    val check = WorkingDeckCheck(dataSource, deckRules::document)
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
