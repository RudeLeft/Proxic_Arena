package net.barnflix.proxic.cards

import io.ktor.server.application.ApplicationStopped
import io.ktor.server.application.log
import io.ktor.server.routing.Route
import io.ktor.server.routing.application
import net.barnflix.proxic.deck.pictures.ArtStore
import net.barnflix.proxic.start.BuildInfo
import net.barnflix.proxic.start.ServerConfig
import java.io.File
import java.time.ZoneId
import javax.sql.DataSource

/**
 * Spec 0268 -- the card list, and (when [ServerConfig.cardListHours] is above 0) its daily check;
 * spec 0270 -- and the picture copy, when [ServerConfig.pictureCopy] is on.
 */
class CardList(
    val store: CardListStore,
    private val update: CardListUpdate?,
    val pictures: PictureCopy? = null,
    /** Spec 0279 -- the one client every Scryfall request goes through (its pace): print proxies fetch with it too. */
    val scryfall: Scryfall? = null,
) {
    fun view(): CardListView = update?.view() ?: store.record.view()

    /** The Admin page's Check Now: started, already running, or checks are off. */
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

/**
 * Spec 0268 -- the card list's store, and its daily check started unless it
 * is off; spec 0270 -- the picture copy started when on, topped up after each
 * new list.
 */
fun Route.startCardList(
    config: ServerConfig,
    dataSource: DataSource,
): CardList {
    val store = CardListStore(dataSource)
    val stand = config.testScryfallUrl
    val scryfall = Scryfall(api = stand ?: SCRYFALL_API, userAgent = "ProxicArena/${BuildInfo.PROXIC_VERSION}")
    val pictures = if (config.pictureCopy) startPictureCopy(config, dataSource, scryfall) else null
    if (config.cardListHours <= 0) {
        application.log.info("card list: no check of Scryfall (PROXIC_CARD_LIST_HOURS=0)")
        return CardList(store, null, pictures, scryfall)
    }
    val update =
        CardListUpdate(
            store = store,
            scryfall = scryfall,
            folder = File(config.dataRoot, "temp/card-list"),
            rulesPage = stand?.let { "$it/rules" } ?: WIZARDS_RULES_PAGE,
            minimumPrintings = CardListUpdate.MINIMUM_PRINTINGS,
            zone = checkZone(config),
            onNewList = { pictures?.start(0) },
        )
    update.start(config.cardListHours)
    application.monitor.subscribe(ApplicationStopped) { update.stop() }
    return CardList(store, update, pictures, scryfall)
}

/** Spec 0270 -- the picture copy, its first run a little after start. */
private fun Route.startPictureCopy(
    config: ServerConfig,
    dataSource: DataSource,
    scryfall: Scryfall,
): PictureCopy {
    val data = File(config.dataRoot)
    val copy =
        PictureCopy(
            PictureParts(
                store = PictureCopyStore(dataSource),
                scryfall = scryfall,
                maker = CwebpPictureMaker(),
                artStore = ArtStore(data),
                temp = File(data, "temp/picture-copy").apply { deleteRecursively() },
            ),
            floorBytes = config.pictureFloorGb * GB,
            freeBytes = { data.usableSpace },
        )
    application.log.info("picture copy: on (stops below {} GB free)", config.pictureFloorGb)
    copy.start()
    application.monitor.subscribe(ApplicationStopped) { copy.close() }
    return copy
}

private const val GB = 1_000_000_000L
