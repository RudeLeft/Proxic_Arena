package net.barnflix.proxic.cards

import io.ktor.server.application.ApplicationStopped
import io.ktor.server.application.log
import io.ktor.server.routing.Route
import io.ktor.server.routing.application
import net.barnflix.proxic.BuildInfo
import net.barnflix.proxic.ServerConfig
import java.io.File
import java.time.ZoneId
import javax.sql.DataSource

/** Spec 0268 -- the card list, and (when [ServerConfig.cardListHours] is above 0) its daily check. */
class CardList(
    val store: CardListStore,
    private val update: CardListUpdate?,
) {
    fun view(): CardListView = update?.view() ?: store.record.view()

    /** The Admin page's Check now: started, already running, or checks are off. */
    fun checkNow(): CheckNow =
        when {
            update == null -> CheckNow.OFF
            update.checkSoon() -> CheckNow.STARTED
            else -> CheckNow.RUNNING
        }

    enum class CheckNow { STARTED, RUNNING, OFF }
}

/**
 * The zone the daily check's 04:00 is in: PROXIC_CARD_LIST_ZONE, America/Denver
 * unless named (Decision 145: 4 AM in the owner's time, not the container's UTC
 * clock). A name Java does not know falls back to Denver.
 */
fun checkZone(config: ServerConfig): ZoneId =
    runCatching { ZoneId.of(config.cardListZone) }.getOrElse { ZoneId.of(ServerConfig.DEFAULT_CARD_LIST_ZONE) }

/** Spec 0268 -- the card list's store, and its daily check started unless it is off. */
fun Route.startCardList(
    config: ServerConfig,
    dataSource: DataSource,
): CardList {
    val store = CardListStore(dataSource)
    if (config.cardListHours <= 0) {
        application.log.info("card list: no check of Scryfall (PROXIC_CARD_LIST_HOURS=0)")
        return CardList(store, null)
    }
    val stand = config.testScryfallUrl
    val update =
        CardListUpdate(
            store = store,
            scryfall = Scryfall(api = stand ?: SCRYFALL_API, userAgent = "ProxicArena/${BuildInfo.PROXIC_VERSION}"),
            folder = File(config.dataRoot, "temp/card-list"),
            rulesPage = stand?.let { "$it/rules" } ?: WIZARDS_RULES_PAGE,
            minimumPrintings = CardListUpdate.MINIMUM_PRINTINGS,
            zone = checkZone(config),
        )
    update.start(config.cardListHours)
    application.monitor.subscribe(ApplicationStopped) { update.stop() }
    return CardList(store, update)
}
