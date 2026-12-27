package net.barnflix.proxic.match.launch

import io.ktor.http.HttpStatusCode
import io.ktor.server.application.call
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import net.barnflix.proxic.deck.pictures.ArtStore
import net.barnflix.proxic.deck.pictures.respondPicture
import net.barnflix.proxic.web.ErrorWords
import net.barnflix.proxic.web.respondError
import java.util.UUID

// The route of a game's pictures.

/**
 * §6.122 — the match-scoped artwork route, on its own.
 *
 * Extracted because matchRoutes was over detekt's complexity
 * ceiling with it inlined, and because it is a different kind of
 * thing from the rest of that file: everything else there changes
 * a match, and this only reads an image.
 */
internal fun Route.matchAssetRoute(
    assets: MatchAssets,
    artStore: ArtStore?,
) {
    // §6.122 — match-scoped artwork.
    //
    // A player may legally see an opponent's card during a
    // match without gaining any access to that opponent's
    // deck, so this cannot be the Deck Depot route with a
    // different name. What it serves is decided by what the
    // viewer's own snapshots have already shown them, which is
    // §6.129: seeing one card does not open the package.
    //
    // §6.123 — the reference is a content hash, never a path,
    // a deck id or an index into anything. The shape is
    // validated before it is used, so traversal is impossible
    // whatever arrives.
    get("/{matchId}/assets/{assetId}") {
        val assetId = call.parameters["assetId"].orEmpty()
        if (!assetId.matches(Regex("[0-9a-f]{64}"))) {
            return@get call.respondError(HttpStatusCode.BadRequest, "INVALID_ASSET_ID", ErrorWords.NO_PICTURE)
        }
        val matchId =
            call.parameters["matchId"]?.let { runCatching { UUID.fromString(it) }.getOrNull() }
                ?: return@get call.respondError(HttpStatusCode.BadRequest, "INVALID_MATCH_ID", ErrorWords.NO_GAME)

        // §4.65's rule, for the sixth phase running: an asset
        // you may not see and one that does not exist are the
        // same answer. A 403 here would confirm that a
        // particular image is in an opponent's deck, which is
        // most of what §6.129 is protecting.
        if (!assets.mayFetch(matchId, callerId(), assetId)) {
            return@get call.respondError(HttpStatusCode.NotFound, "ASSET_NOT_FOUND", ErrorWords.NO_PICTURE)
        }

        val store =
            artStore
                ?: return@get call.respondError(HttpStatusCode.NotFound, "ASSET_NOT_FOUND", ErrorWords.NO_PICTURE)
        // The table gets the 384-px copy made at import (§2.134); the close-up
        // asks for the full scan (?size=full, PHASE_07 AMENDMENT 8), under the
        // same authorisation -- a size is no more visible than its picture.
        val full = call.request.queryParameters["size"] == "full"
        val file =
            store.fileFor(assetId, closeUp = full)
                ?: return@get call.respondError(HttpStatusCode.NotFound, "ASSET_NOT_FOUND", ErrorWords.NO_PICTURE)

        // `private`, for the reason the Deck Depot route gives:
        // Cloudflare sits in front of this server and a shared
        // cache would serve one viewer's authorised image to
        // somebody who was never shown it. The viewer's own
        // browser may keep it, because an asset id is a content
        // hash and those bytes cannot come to mean something
        // else.
        // Spec 0121: the same answer as /api/pictures (its type and this
        // cache rule), WebP for a picture that has its WebP copy.
        call.respondPicture(file)
    }
}
