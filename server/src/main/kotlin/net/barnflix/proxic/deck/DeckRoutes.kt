package net.barnflix.proxic.deck

import io.ktor.http.HttpStatusCode
import io.ktor.http.content.PartData
import io.ktor.http.content.forEachPart
import io.ktor.server.application.ApplicationCall
import io.ktor.server.application.call
import io.ktor.server.request.path
import io.ktor.server.request.receiveMultipart
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.RoutingContext
import io.ktor.server.routing.delete
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.route
import io.ktor.utils.io.readAvailable
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import net.barnflix.proxic.ErrorWords
import net.barnflix.proxic.Limits
import net.barnflix.proxic.PRINCIPAL_KEY
import net.barnflix.proxic.PlayerWords
import net.barnflix.proxic.ServerConfig
import net.barnflix.proxic.cards.PictureCopy
import net.barnflix.proxic.cards.cardPictureRoutes
import net.barnflix.proxic.hall.DeckRecords
import net.barnflix.proxic.hall.HallCache
import net.barnflix.proxic.respondError
import java.io.File
import java.util.UUID
import javax.sql.DataSource

// Deck import and discovery API — PHASE_02 §2.19, §2.61, §2.74–§2.80.
//
// Every response here is a declared shape, never an exception that
// escaped: §2.75 forbids an opaque 500 for an invalid package, and a
// stack trace reaching a client is both a bug and a leak (§2.76).

@Serializable
data class ImportAcceptedResponse(
    val deckId: String,
    val displayName: String,
    val status: String,
    val totalCards: Int,
    val distinctCards: Int,
    val artStored: Int,
    val entriesWithoutArt: Int,
    /** Spec 0022 -- the token cards that brought a picture. */
    val tokenPictures: Int = 0,
    /** Spec 0215 -- the cards the deck's sideboard holds (0: none, or left out). */
    val sideboardCards: Int = 0,
    /** Spec 0215 -- sentences for the sender beside "added": "Sideboard left out: nothing in this deck uses it." */
    val notes: List<String> = emptyList(),
)

@Serializable
data class ImportRejectedResponse(
    val errorCode: String,
    val detail: String,
    /** Every problem, so a player fixes them in one pass (§2.75). */
    val problems: List<String> = emptyList(),
    val requestId: String? = null,
)

@Serializable
data class DeckSummary(
    val deckId: String,
    val displayName: String,
    val totalCards: Int,
    val distinctCards: Int,
    val importedAt: String,
    // PHASE_04 §4.73, §4.98 — who owns it. Present on both lists so
    // a shared deck can say "shared by Alice" (§4.59) without a
    // second request, and so the client never has to infer it.
    val ownerDisplayName: String,
    /**
     * PHASE_07 §7.65 — "shared with 2", on YOUR decks only. Always 0
     * on a deck shared with you: who else holds it is the owner's
     * business (§4.99).
     */
    val shareCount: Int = 0,
    /** Spec 0012 — the deck's colours in WUBRG order; null until Forge has been asked. */
    val colors: String? = null,
    /** Spec 0012 — the owner's chosen icon; null shows the suggestion from [colors]. */
    val icon: String? = null,
    /**
     * Spec 0137 — the asking player's wins and losses with this deck, from the
     * games already saved (concessions count; a draw is neither). From the
     * Hall's kept games ([withRecords]), not a read of their own.
     */
    val wins: Int = 0,
    val losses: Int = 0,
)

/**
 * Spec 0137 — [library] with [userId]'s record on each deck, from the Hall's
 * kept games: one pass over them, no read and no query per deck. Null [hall]
 * (the tests that mount the deck routes alone) leaves every record at 0–0.
 */
fun withRecords(
    library: DeckLibrary,
    hall: HallCache?,
    userId: UUID,
): DeckLibrary {
    if (hall == null || (library.mine.isEmpty() && library.sharedWithMe.isEmpty())) return library
    val records = DeckRecords.of(hall.hall().games, userId)
    if (records.isEmpty()) return library

    fun DeckSummary.scored() = records[deckId]?.let { copy(wins = it.wins, losses = it.losses) } ?: this
    return DeckLibrary(library.mine.map { it.scored() }, library.sharedWithMe.map { it.scored() })
}

@Serializable
data class ShareRecipientView(
    val userId: String,
    val displayName: String,
    val sharedAt: String,
    /** P11-E2 — see [ShareRecipient.avatar]. */
    val avatar: String? = null,
)

/** §4.99, §4.100 — the owner's view of who holds this deck. */
@Serializable
data class ShareListResponse(
    val shares: List<ShareRecipientView>,
    val shareCount: Int,
    /**
     * PHASE_07 Amendment 10 — the players the owner can still share
     * with, for the Share list. Owner only, like the rest of this.
     */
    val candidates: List<ShareCandidate> = emptyList(),
)

@Serializable
data class ShareRequest(
    /** Spec 0154 — the player picked from the list, by id (by username until then). */
    val userId: String = "",
)

/**
 * The Deck Depot library — PHASE_04 §4.58, §4.59, §4.61.
 *
 * Two named lists rather than one flat array with a flag: §4.60 asks
 * that the UI never let someone assume they may manage a deck that
 * is merely shared with them, and a shape that cannot express
 * "mixed" is a better guarantee of that than a field the page has to
 * remember to read.
 */
@Serializable
data class DeckLibrary(
    val mine: List<DeckSummary>,
    val sharedWithMe: List<DeckSummary>,
)

@Serializable
data class DeckEntryView(
    val lineNumber: Int,
    val quantity: Int,
    val cardName: String,
    val setCode: String? = null,
    val collectorNumber: String? = null,
    val resolutionStatus: String,
    /** An Arena asset URL, never a filesystem path (§2.57, §2.59). */
    val artUrl: String? = null,
    /**
     * PHASE_07 Amendment 10 — LAND, CREATURE or SPELL, from Forge.
     * Null for a deck imported before the column, until the fill.
     */
    val category: String? = null,
    /** Spec 0008 — the face it turns over to, when the deck has that face's picture. */
    val backFaceName: String? = null,
    val backArtUrl: String? = null,
    /** Spec 0215 -- a line of the deck's sideboard (Phase 12 Decision 90), not of the deck. */
    val sideboard: Boolean = false,
    /**
     * Spec 0233 -- the printed card's type line and rules text, as Forge
     * answered them at import: the words the Deck Depot shows in a card's
     * picture's place when the picture fails to load. Null when Forge has not
     * said (a deck still waiting for the fill) or the card has none.
     */
    val typeLine: String? = null,
    val rulesText: String? = null,
    /**
     * Spec 0259 item 9 -- the rules engine could not build this card at the
     * Lobby's last deck check (room/MatchPreflight.kt): Deck Depot marks it
     * "Not playable yet" in its name line and names it under the deck's name.
     */
    val notPlayable: Boolean = false,
)

/** Spec 0022 — a token card the deck brought for its picture. */
@Serializable
data class DeckTokenView(
    val quantity: Int,
    val name: String,
    val setCode: String? = null,
    val collectorNumber: String? = null,
    val artUrl: String? = null,
)

@Serializable
data class DeckDetail(
    val deckId: String,
    val displayName: String,
    val totalCards: Int,
    val distinctCards: Int,
    val importedAt: String,
    val entries: List<DeckEntryView>,
    val ownerDisplayName: String,
    /** OWNER or SHARED (§4.41). The server's answer, not a claim. */
    val access: String,
    /** Spec 0022 — the token pictures it brought, outside the card count. */
    val tokens: List<DeckTokenView> = emptyList(),
)

/**
 * Register the deck API.
 *
 * [importEnabled] implements §2.21. PHASE 2 AMENDMENT 1 turns it ON
 * in production by owner decision, but the switch stays: an operator
 * who wants import off should not have to redeploy a different build.
 * (When the switch was made the endpoint was unauthenticated; since
 * PHASE 3 AMENDMENT 1 it needs a session, and the Deck Builder's own
 * send, deckBuilderRoutes, needs a linked device token.)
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
        post("/import") { handleImport(config, importer, importEnabled, callerId()) }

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

            // §4.76, §4.80. Three outcomes, and the difference
            // between the last two is deliberate:
            //
            //   owner      -> delete it
            //   recipient  -> 403, because they CAN see the deck and
            //                 telling them "no such deck" would be a
            //                 lie they can disprove (§4.66)
            //   stranger   -> 404, because they cannot (§4.65)
            when (authorization.accessFor(callerId(), deckId)) {
                DeckAccess.NO_ACCESS -> {
                    return@delete call.respondError(HttpStatusCode.NotFound, "DECK_NOT_FOUND", ErrorWords.NO_DECK)
                }

                DeckAccess.SHARED -> {
                    return@delete call.respondError(
                        HttpStatusCode.Forbidden,
                        "DECK_OWNER_REQUIRED",
                        ErrorWords.DECK_OWNER_ONLY,
                    )
                }

                DeckAccess.OWNER -> {
                    Unit
                }
            }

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

internal fun ShareRecipient.view(): ShareRecipientView =
    ShareRecipientView(
        userId = userId.toString(),
        displayName = displayName,
        sharedAt = sharedAt,
        avatar = avatar,
    )

/**
 * The caller, from the session the Phase 3 intercept resolved.
 *
 * `/api/decks` is behind that intercept, so a request without a
 * principal cannot reach any of these routes — but this reads the
 * attribute rather than taking a user id from anywhere a client can
 * influence (§4.6).
 */
internal fun RoutingContext.callerId(): UUID = call.attributes[PRINCIPAL_KEY].user.userId

private fun deckDetail(
    dataSource: DataSource,
    deckId: UUID,
    access: DeckAccess,
): DeckDetail? =
    dataSource.connection.use { connection ->
        val summary =
            connection
                .prepareStatement(
                    """
                    SELECT d.display_name, d.total_cards, d.distinct_cards, d.imported_at,
                           u.display_name
                      FROM imported_deck d
                      JOIN app_user u ON u.user_id = d.owner_user_id
                     WHERE d.deck_id = ?
                    """.trimIndent(),
                ).use { statement ->
                    statement.setObject(1, deckId)
                    statement.executeQuery().use { rows ->
                        if (!rows.next()) return@use null
                        listOf(
                            rows.getString(1),
                            rows.getInt(2),
                            rows.getInt(3),
                            rows.getTimestamp(4).toInstant().toString(),
                            rows.getString(5),
                        )
                    }
                } ?: return@use null

        val entries =
            connection
                .prepareStatement(
                    """
                    SELECT e.line_number, e.quantity, e.card_name, e.set_code, e.collector_number,
                           e.resolution_status, e.art_sha256, e.card_category,
                           e.back_face_name, f.art_sha256, e.section, e.type_line, e.rules_text,
                           e.not_playable
                      FROM deck_entry e
                      LEFT JOIN deck_face_art f
                        ON f.deck_id = e.deck_id AND f.face_name = lower(e.back_face_name)
                     WHERE e.deck_id = ? ORDER BY e.line_number
                    """.trimIndent(),
                ).use { statement ->
                    statement.setObject(1, deckId)
                    statement.executeQuery().use { rows ->
                        buildList {
                            while (rows.next()) {
                                val art = rows.getString(7)
                                val backArt = rows.getString(10)
                                add(
                                    DeckEntryView(
                                        lineNumber = rows.getInt(1),
                                        quantity = rows.getInt(2),
                                        cardName = rows.getString(3),
                                        setCode = rows.getString(4),
                                        collectorNumber = rows.getString(5),
                                        resolutionStatus = rows.getString(6),
                                        artUrl = art?.let { "/api/pictures/$it" },
                                        category = rows.getString(8),
                                        backFaceName = backArt?.let { rows.getString(9) },
                                        backArtUrl = backArt?.let { "/api/pictures/$it" },
                                        sideboard = rows.getString(11) == "SIDEBOARD",
                                        typeLine = rows.getString(12),
                                        rulesText = rows.getString(13),
                                        notPlayable = rows.getBoolean(14),
                                    ),
                                )
                            }
                        }
                    }
                }

        DeckDetail(
            deckId = deckId.toString(),
            displayName = summary[0] as String,
            totalCards = summary[1] as Int,
            distinctCards = summary[2] as Int,
            importedAt = summary[3] as String,
            entries = entries,
            ownerDisplayName = summary[4] as String,
            // §4.41 — the server states the relationship; the client
            // uses it to decide what to SHOW, never what to allow.
            access = access.name,
            tokens = deckTokens(connection, deckId),
        )
    }

/** Spec 0022 — the deck's token section, in its order. */
private fun deckTokens(
    connection: java.sql.Connection,
    deckId: UUID,
): List<DeckTokenView> =
    connection
        .prepareStatement(
            """
            SELECT quantity, token_name, set_code, collector_number, art_sha256
              FROM deck_token WHERE deck_id = ? ORDER BY line_number
            """.trimIndent(),
        ).use { statement ->
            statement.setObject(1, deckId)
            statement.executeQuery().use { rows ->
                buildList {
                    while (rows.next()) {
                        add(
                            DeckTokenView(
                                quantity = rows.getInt(1),
                                name = rows.getString(2),
                                setCode = rows.getString(3),
                                collectorNumber = rows.getString(4),
                                artUrl = rows.getString(5)?.let { "/api/pictures/$it" },
                            ),
                        )
                    }
                }
            }
        }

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

/** The Ktor handler receiver, aliased so the signature fits a line. */
internal typealias ImportContext = RoutingContext

/**
 * The import handler, extracted because `deckRoutes` had grown past
 * what detekt accepts — and past what reads well. Registering routes
 * and performing an upload are different jobs.
 */
internal suspend fun ImportContext.handleImport(
    config: ServerConfig,
    importer: DeckImporter,
    importEnabled: Boolean,
    // The caller's account: the session's, or a linked computer's (spec 0022).
    owner: UUID,
) {
    if (!importEnabled) {
        call.respondError(HttpStatusCode.ServiceUnavailable) {
            ImportRejectedResponse(
                "IMPORT_DISABLED",
                "Deck import is disabled on this server.",
                requestId = it,
            )
        }
        return
    }

    // §2.37 — the upload lands in /data, never /tmp: the
    // container's root is read-only and /tmp is a tmpfs, so
    // a 150 MB upload there would be 150 MB of RAM.
    val staging = File(config.dataRoot, "temp/uploads").apply { mkdirs() }
    val upload = File(staging, "upload-${UUID.randomUUID()}.zip")
    var originalName = "upload.zip"
    // PHASE_07 §7.65 -- an optional name the player typed, sent when
    // the package's own name is one they already use.
    var typedName: String? = null

    try {
        var bytes = 0L
        var tooLarge = false
        // Ktor 3 caps one part at 50 MiB unless told otherwise, and a deck
        // package is up to 150 MB (spec 0130 step 4). The cap is set to the
        // route's own body limit, which the whole body is counted against
        // (BodySizeLimit): no part can reach it, so the limits that refuse an
        // upload stay ours -- that count, and MAX_ARCHIVE_BYTES below.
        call.receiveMultipart(formFieldLimit = Limits.bodyLimitFor(call.request.path())).forEachPart { part ->
            if (part is PartData.FormItem && part.name == "name") {
                typedName = part.value
            }
            if (part is PartData.FileItem) {
                // The uploaded filename is a LABEL, never a
                // path: it is used for display and nothing
                // else (§2.61).
                originalName = part.originalFileName
                    ?.substringAfterLast('/')
                    ?.substringAfterLast('\\') ?: originalName
                // Ktor 3: the part's bytes as a channel (`provider`), read
                // a piece at a time as before (`streamProvider` is deprecated).
                val input = part.provider()
                upload.outputStream().use { out ->
                    val buffer = ByteArray(64 * 1024)
                    while (true) {
                        val read = input.readAvailable(buffer, 0, buffer.size)
                        if (read < 0) break
                        bytes += read
                        // Carry-forward C1: the route's
                        // OWN limit. The global body
                        // limit is 1 MB and must stay
                        // there, or every endpoint would
                        // accept a deck-sized body.
                        if (bytes > PackageLimits.MAX_ARCHIVE_BYTES) {
                            tooLarge = true
                            return@use
                        }
                        out.write(buffer, 0, read)
                    }
                }
            }
            part.dispose()
        }

        if (tooLarge) {
            call.respondError(HttpStatusCode.PayloadTooLarge) {
                ImportRejectedResponse(
                    "ARCHIVE_TOO_LARGE",
                    "This deck file is too big. The most Arena takes is " +
                        "${PlayerWords.megabytes(PackageLimits.MAX_ARCHIVE_BYTES)}.",
                    requestId = it,
                )
            }
            return
        }
        if (!upload.isFile || upload.length() == 0L) {
            call.respondError(HttpStatusCode.BadRequest) {
                ImportRejectedResponse(
                    "NO_FILE",
                    PackageInspector.NO_DECK_FILE,
                    requestId = it,
                )
            }
            return
        }

        importAndRespond(importer, ImportRequest(upload, originalName, owner, typedName))
    } finally {
        // The upload is ours and temporary whatever happened.
        upload.delete()
    }
}

/** One upload, as the import handler received it. */
private class ImportRequest(
    val upload: File,
    val originalName: String,
    val owner: UUID,
    /** PHASE_07 §7.65 — what the player typed in the name field, if anything. */
    val typedName: String?,
)

/**
 * Run the import and answer it. Split from [handleImport] when the
 * name field (PHASE_07 §7.65) took that function past detekt's
 * complexity limit: receiving an upload and answering for it are two
 * jobs.
 */
private suspend fun ImportContext.importAndRespond(
    importer: DeckImporter,
    request: ImportRequest,
) {
    // A blank field means "use the package's name", not an error.
    val typed = request.typedName?.takeIf { it.isNotBlank() }
    val requestedName = typed?.let { DeckNames.typed(it) }
    if (typed != null && requestedName == null) {
        call.respondError(HttpStatusCode.UnprocessableEntity) {
            ImportRejectedResponse(
                "INVALID_DECK_NAME",
                DeckNames.RULE,
                requestId = it,
            )
        }
        return
    }

    // Spec 0051 -- off the request threads: an import unzips, decodes and
    // re-encodes pictures, asks Forge and writes the database, seconds of
    // blocking work that held a call thread.
    val outcome =
        withContext(Dispatchers.IO) {
            importer.import(request.upload, request.originalName, request.owner, requestedName)
        }
    when (val result = outcome) {
        is ImportResult.Imported -> {
            call.respond(
                HttpStatusCode.Created,
                ImportAcceptedResponse(
                    deckId = result.deckId.toString(),
                    displayName = result.displayName,
                    status = "ready",
                    totalCards = result.totalCards,
                    distinctCards = result.distinctCards,
                    artStored = result.artStored,
                    entriesWithoutArt = result.entriesWithoutArt,
                    tokenPictures = result.tokenPictures,
                    sideboardCards = result.sideboardCards,
                    notes = result.notes,
                ),
            )
        }

        is ImportResult.Duplicate -> {
            call.respondError(
                // 409: the request was understood and refused
                // because the deck already exists (owner
                // decision D3). The existing id is returned so
                // the client can show it rather than guess.
                HttpStatusCode.Conflict,
            ) {
                ImportRejectedResponse(
                    "DUPLICATE_PACKAGE",
                    "You already have this deck: \"${result.displayName}\".",
                    listOf(result.existingDeckId.toString()),
                    requestId = it,
                )
            }
        }

        is ImportResult.NameTaken -> {
            call.respondError(
                // 409 like a duplicate package, but a different
                // code: this one is fixed by choosing a name.
                HttpStatusCode.Conflict,
            ) {
                ImportRejectedResponse(
                    "DECK_NAME_TAKEN",
                    DeckNames.takenMessage(result.displayName),
                    listOf(result.displayName),
                    requestId = it,
                )
            }
        }

        is ImportResult.Rejected -> {
            call.respondError(HttpStatusCode.UnprocessableEntity) {
                ImportRejectedResponse(
                    result.code,
                    result.detail,
                    result.problems,
                    requestId = it,
                )
            }
        }
    }
}
