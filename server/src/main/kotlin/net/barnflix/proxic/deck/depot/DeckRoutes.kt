package net.barnflix.proxic.deck.depot

import io.ktor.http.HttpStatusCode
import io.ktor.server.application.call
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.RoutingContext
import io.ktor.server.routing.delete
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.route
import net.barnflix.proxic.cards.PictureCopy
import net.barnflix.proxic.cards.cardPictureRoutes
import net.barnflix.proxic.deck.DeckAccessListener
import net.barnflix.proxic.deck.DeckAuthorization
import net.barnflix.proxic.deck.check.CheckTurns
import net.barnflix.proxic.deck.ownsOrRefused
import net.barnflix.proxic.deck.pack.DeckImporter
import net.barnflix.proxic.deck.pictures.ArtStore
import net.barnflix.proxic.deck.pictures.copyPictures
import net.barnflix.proxic.deck.pictures.pictureRoutes
import net.barnflix.proxic.deck.pictures.respondPicture
import net.barnflix.proxic.hall.HallCache
import net.barnflix.proxic.start.PRINCIPAL_KEY
import net.barnflix.proxic.start.ServerConfig
import net.barnflix.proxic.web.ErrorWords
import net.barnflix.proxic.web.respondError
import java.io.File
import java.util.UUID
import javax.sql.DataSource

// Deck import and discovery API — PHASE_02 §2.19, §2.61, §2.74–§2.80.
//
// Every response here is a declared shape, never an exception that
// escaped: §2.75 forbids an opaque 500 for an invalid package, and a
// stack trace reaching a client is both a bug and a leak (§2.76).

/**
 * Register the deck API.
 *
 * [importEnabled] implements §2.21. PHASE 2 AMENDMENT 1 turns it ON
 * in production by owner decision, but the switch stays: an operator
 * who wants import off should not have to redeploy a different build.
 * (When the switch was made the endpoint was unauthenticated; since
 * PHASE 3 AMENDMENT 1 it needs a session.)
 */
fun Route.deckRoutes(
    config: ServerConfig,
    dataSource: DataSource,
    importer: DeckImporter,
    importEnabled: Boolean,
    // PHASE_05 §5.50, §5.51 — somebody may be sitting in a lobby
    // with this deck selected. Optional so Phase 2's tests, which
    // predate rooms entirely, still describe a Deck Depot on its
    // own.
    deckAccess: DeckAccessListener = DeckAccessListener.NONE,
    // Spec 0137 — the Hall's kept games, for each deck's record. Optional for
    // the same reason as [deckAccess]: tests of the Depot alone have no Hall.
    hall: HallCache? = null,
    // Spec 0270 -- the picture copy: Deck Depot's lines without a picture of
    // their own wear the copy's, and a printing's picture by its id.
    pictures: PictureCopy? = null,
) {
    val artStore = ArtStore(File(config.dataRoot))
    val authorization = DeckAuthorization(dataSource)
    val sharing = DeckSharing(dataSource, authorization)

    // Spec 0052 -- the one address each picture has, which the deck pages
    // below hand out (artUrl) and the game pages use too.
    pictureRoutes(artStore)
    pictures?.let { cardPictureRoutes(it) }

    route("/decks") {
        // §4.52, §4.6 -- the owner comes from the SESSION the Phase 3
        // intercept already resolved and stashed, never from the multipart
        // body. A client that can name an owner can give a deck to somebody
        // else, or take one.
        post("/import") {
            val owner = callerId()
            CheckTurns.inTurn(owner) { handleImport(config, importer, importEnabled, owner) }
        }

        // §2.77, narrowed by §4.58/§4.59/§4.62.
        //
        // This endpoint used to return every deck in the database.
        // It is a live, deployed endpoint whose MEANING changes here
        // (Phase 4 carry-forward C3), not a new feature: a user must
        // not be able to enumerate decks they cannot open.
        get {
            val caller = callerId()
            call.respond(withRecords(authorization.library(caller), hall, caller))
        }

        // §2.78
        get("/{deckId}") {
            val deckId =
                deckIdOrNull()
                    ?: return@get call.respondError(HttpStatusCode.BadRequest, "INVALID_DECK_ID", ErrorWords.NO_DECK)

            // §4.63-§4.65. A deck you may not see and a deck that
            // does not exist answer identically, so a stranger
            // cannot use 403-vs-404 to discover that a private deck
            // exists.
            val access = authorization.accessFor(callerId(), deckId)
            if (!access.mayView()) {
                return@get call.respondError(HttpStatusCode.NotFound, "DECK_NOT_FOUND", ErrorWords.NO_DECK)
            }

            val detail =
                deckDetail(dataSource, deckId, access)
                    ?.let { copyPictures(it, pictures?.let { copy -> copy.parts.store::printingsAt }) }
                    ?: return@get call.respondError(HttpStatusCode.NotFound, "DECK_NOT_FOUND", ErrorWords.NO_DECK)
            call.respond(detail)
        }

        // §2.59, §2.61 — art by Arena asset id, which IS the content
        // hash. The browser never constructs a filesystem path.
        get("/{deckId}/assets/{assetId}") {
            val assetId = call.parameters["assetId"].orEmpty()
            // A hash is 64 hex characters. Validating the SHAPE means
            // no traversal is possible regardless of what was sent.
            if (!assetId.matches(Regex("[0-9a-f]{64}"))) {
                return@get call.respondError(HttpStatusCode.BadRequest, "INVALID_ASSET_ID", ErrorWords.NO_PICTURE)
            }

            val deckId =
                deckIdOrNull()
                    ?: return@get call.respondError(HttpStatusCode.BadRequest, "INVALID_DECK_ID", ErrorWords.NO_DECK)

            // PHASE 4 AMENDMENT 2 — deck access AND the asset being
            // part of THAT deck.
            //
            // The second half is what this URL only pretended to do:
            // before Phase 4 the deck id was never consulted, so a
            // valid asset id under a deck id that did not exist
            // returned 200 and the whole image. Art is
            // content-addressed and shared between decks, so "is
            // this asset yours" is not a meaningful question.
            //
            // 404, not 403: §4.65 again.
            if (!authorization.mayViewAsset(callerId(), deckId, assetId)) {
                return@get call.respondError(HttpStatusCode.NotFound, "ASSET_NOT_FOUND", ErrorWords.NO_PICTURE)
            }

            // Prefer the display derivative; fall back to the
            // original, which is what exists when the derivative was
            // no smaller (see ArtStore). Spec 0008's zoom asks for the
            // close-up (?size=full: the close-up copy, else the scan),
            // as the game's close look does, under the same check -- a
            // size is no more visible than its picture.
            val full = call.request.queryParameters["size"] == "full"
            val file =
                artStore.fileFor(assetId, closeUp = full)
                    ?: return@get call.respondError(HttpStatusCode.NotFound, "ASSET_NOT_FOUND", ErrorWords.NO_PICTURE)

            // PHASE 4 AMENDMENT 3, owner decision D2.
            //
            // `private` keeps deck artwork out of shared caches --
            // Cloudflare sits in front of this server, and a cached
            // private image served to the wrong viewer would defeat
            // the authorization above. The viewer's OWN browser may
            // still cache it for a year, because an asset id is a
            // content hash: those bytes cannot change meaning.
            //
            // §4.36's limit is accepted: a user whose access is
            // revoked may keep a usable copy until their cache
            // expires. Revocation governs the server, not pixels
            // already delivered.
            //
            // Spec 0121: the type is said explicitly, as on /api/pictures --
            // this said PNG for anything not a JPEG. Since spec 0165 every
            // card picture is a WebP.
            call.respondPicture(file)
        }

        // §4.29-§4.35, §4.99 — sharing lives in its own file.
        // Split out when detekt found this function past both its
        // length and complexity limits: a route table that has
        // outgrown one function wants a second function, not a
        // raised threshold.
        shareRoutes(authorization, sharing, deckAccess, hall)

        // PHASE_07 §7.65 — rename, in its own file for the same reason.
        renameRoute(dataSource, authorization, deckAccess)
        // Spec 0012 — the deck's icon, owner only.
        iconRoute(dataSource, authorization, deckAccess)

        // §2.79
        delete("/{deckId}") {
            val deckId =
                deckIdOrNull()
                    ?: return@delete call.respondError(HttpStatusCode.BadRequest, "INVALID_DECK_ID", ErrorWords.NO_DECK)

            if (!ownsOrRefused(authorization, deckId)) return@delete

            // §5.50 — BEFORE the row goes. Afterwards the foreign
            // key has already nulled every selection and there is
            // nothing left to tell a room about.
            deckAccess.deckAccessChanged(deckId, beingDeleted = true)

            val removed = deleteDeck(dataSource, deckId)
            if (removed) {
                // P11-E10 — the Hall shows its games by name now.
                deckAccess.deckShown(deckId)
                call.respond(HttpStatusCode.NoContent)
            } else {
                call.respondError(HttpStatusCode.NotFound, "DECK_NOT_FOUND", ErrorWords.NO_DECK)
            }
        }
    }
}

/** The deck id in the path, or null when it is not a uuid. */
internal fun RoutingContext.deckIdOrNull(): UUID? =
    call.parameters["deckId"]?.let { runCatching { UUID.fromString(it) }.getOrNull() }

/**
 * The signed-in player making this request: from their session, never from
 * anything a client can send. The /api gate refuses anybody signed out.
 */
internal fun RoutingContext.callerId(): UUID = call.attributes[PRINCIPAL_KEY].user.userId

/**
 * §2.79, §2.80 — remove the deck and its entries.
 *
 * Art is deliberately NOT deleted. It is content-addressed and
 * shared, so deleting it here would break every other deck using the
 * same card (§2.135, §2.60). Reclaiming art nothing references is a
 * sweep, not part of a delete.
 */
private fun deleteDeck(
    dataSource: DataSource,
    deckId: UUID,
): Boolean =
    dataSource.connection.use { connection ->
        connection.prepareStatement("DELETE FROM imported_deck WHERE deck_id = ?").use { statement ->
            statement.setObject(1, deckId)
            statement.executeUpdate() > 0
        }
    }
