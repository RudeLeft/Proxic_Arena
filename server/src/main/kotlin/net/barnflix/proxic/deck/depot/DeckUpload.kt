package net.barnflix.proxic.deck.depot

import io.ktor.http.HttpStatusCode
import io.ktor.http.content.PartData
import io.ktor.http.content.forEachPart
import io.ktor.server.application.call
import io.ktor.server.request.path
import io.ktor.server.request.receiveMultipart
import io.ktor.server.response.respond
import io.ktor.server.routing.RoutingContext
import io.ktor.utils.io.readAvailable
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import net.barnflix.proxic.base.PlayerWords
import net.barnflix.proxic.deck.DeckNames
import net.barnflix.proxic.deck.pack.DeckImporter
import net.barnflix.proxic.deck.pack.ImportResult
import net.barnflix.proxic.deck.pack.PackageInspector
import net.barnflix.proxic.deck.pack.PackageLimits
import net.barnflix.proxic.start.ServerConfig
import net.barnflix.proxic.web.Limits
import net.barnflix.proxic.web.respondError
import java.io.File
import java.util.UUID

// Taking in a deck file sent to the server.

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
