package net.barnflix.proxic.deck.pack

import net.barnflix.proxic.base.errorCoded
import net.barnflix.proxic.base.inTransaction
import net.barnflix.proxic.deck.DeckListParser
import net.barnflix.proxic.deck.DeckNames
import net.barnflix.proxic.deck.DeckParseResult
import net.barnflix.proxic.deck.ParsedDeck
import net.barnflix.proxic.deck.check.CardResolution
import net.barnflix.proxic.deck.check.CardResolver
import net.barnflix.proxic.deck.check.OpenFormat
import net.barnflix.proxic.deck.check.SideboardUse
import net.barnflix.proxic.deck.pictures.ArtStore
import net.barnflix.proxic.deck.pictures.StoredArt
import net.barnflix.proxic.deck.pictures.pictureFor
import net.barnflix.proxic.deck.saveDeck
import net.barnflix.proxic.start.ServerConfig
import org.slf4j.LoggerFactory
import java.io.File
import java.util.UUID
import java.util.zip.ZipFile
import javax.sql.DataSource

// The import pipeline — PHASE_02 §2.17, §2.18, §2.37, §2.38.
//
// §2.18 is the rule everything here serves: a deck must not appear
// imported when half its files copied, the insert failed, Forge
// resolution failed or the manifest was not written. So the work
// happens in a staging directory, the database write is one
// transaction, and the deck becomes visible only when all of it
// succeeded.

sealed interface ImportResult {
    data class Imported(
        val deckId: UUID,
        val displayName: String,
        val totalCards: Int,
        val distinctCards: Int,
        val artStored: Int,
        val entriesWithoutArt: Int,
        /** Spec 0022 -- the token cards that brought a picture. */
        val tokenPictures: Int = 0,
        /** Spec 0215 -- the cards the deck's sideboard holds (0 when it has none, or it was left out). */
        val sideboardCards: Int = 0,
        /** Spec 0215 -- what the sender is told beside "added": "Sideboard left out: nothing in this deck uses it." */
        val notes: List<String> = emptyList(),
    ) : ImportResult

    /** One reason, or many: a player fixing one problem per upload is worse. */
    data class Rejected(
        val code: String,
        val detail: String,
        val problems: List<String>,
    ) : ImportResult

    data class Duplicate(
        val existingDeckId: UUID,
        val displayName: String,
    ) : ImportResult

    /** PHASE_07 §7.65 — the owner already has a deck by this name. */
    data class NameTaken(
        val displayName: String,
    ) : ImportResult
}

/**
 * Everything a validated import needs to become rows.
 *
 * Introduced because `persist` had grown to seven parameters, which
 * detekt flagged and which was genuinely hard to call correctly: two
 * of them were Strings that could be swapped without the compiler
 * noticing.
 */
internal data class PreparedImport(
    val deckId: UUID,
    /** §4.52 — bound at import, from the SESSION, never from the request. */
    val ownerUserId: UUID,
    val displayName: String,
    val sourceFilename: String,
    /** Null for a deck the Deck Builder put in Deck Depot (spec 0272): it came from no package. */
    val checksum: String?,
    val deck: ParsedDeck,
    val resolutions: Map<String, CardResolution>,
    val art: Map<String, StoredArt>,
    /** Spec 0051 -- each picture's art crop, by the same name. */
    val crops: Map<String, StoredArt> = emptyMap(),
    /** Spec 0215 -- what the sender is told beside "added". */
    val notes: List<String> = emptyList(),
)

class DeckImporter(
    private val config: ServerConfig,
    internal val dataSource: DataSource,
    private val resolver: CardResolver,
) {
    internal val log = LoggerFactory.getLogger(DeckImporter::class.java)

    private val dataRoot = File(config.dataRoot)
    internal val artStore = ArtStore(dataRoot)

    /**
     * @param ownerUserId PHASE_04 §4.52, §4.6 -- the authenticated
     *   caller, resolved from their session by the route. It is a
     *   required parameter rather than an optional one so that an
     *   ownerless import cannot be written by accident (§4.53), and
     *   it is never read from the request body: a client that can
     *   name the owner can give a deck to somebody else.
     * @param requestedName PHASE_07 §7.65 -- the name the player typed,
     *   already cleaned by [DeckNames.typed]; null to take the
     *   package's own name.
     */
    fun import(
        upload: File,
        originalFilename: String,
        ownerUserId: UUID,
        requestedName: String? = null,
    ): ImportResult {
        // §2.37 — one isolated staging directory per import, under
        // /data and NEVER /tmp: the production container runs with a
        // read-only root and /tmp on a tmpfs, so extracting there
        // would consume RAM rather than disk.
        val importId = UUID.randomUUID()
        val staging = File(dataRoot, "temp/deck-imports/$importId")

        return try {
            staging.mkdirs()
            runImport(upload, originalFilename, staging, ownerUserId, requestedName)
        } catch (e: Exception) {
            log.errorCoded("IMPORT_FAILED", "import {} failed unexpectedly", importId, e)
            ImportResult.Rejected(
                "IMPORT_FAILED",
                // §2.76 — no stack trace, no path, to the client.
                "The deck could not be added. Try sending it again.",
                emptyList(),
            )
        } finally {
            // §2.38 — cleaned up after success, failure, exception
            // and abandonment alike. A staging directory that
            // survives a crash is a disk leak nobody watches.
            staging.deleteRecursively()
        }
    }

    private fun runImport(
        upload: File,
        originalFilename: String,
        staging: File,
        ownerUserId: UUID,
        requestedName: String?,
    ): ImportResult {
        // 1-3. Structure and limits, before anything is extracted.
        val inspected =
            when (val result = PackageInspector.inspect(upload)) {
                is PackageResult.Rejected -> {
                    return ImportResult.Rejected(result.code, result.detail, emptyList())
                }

                is PackageResult.Ok -> {
                    result.inspected
                }
            }

        // §2.72 — the checksum, and the owner's D3 duplicate rule.
        val checksum = ArtStore.sha256Of(upload)
        existingDeck(checksum, ownerUserId)?.let { return it }

        // 4-6. Extract and parse.
        // The size a zip DECLARES is the uploader's word; what is read is
        // capped at one byte past the limit whatever it says (2026-10-22).
        val deckText =
            ZipFile(upload).use { zip ->
                val entry = zip.getEntry(inspected.deckTextEntry)
                val bytes =
                    zip.getInputStream(entry).use {
                        it.readNBytes((PackageLimits.MAX_DECK_TEXT_BYTES + 1).toInt())
                    }
                if (entry.size > PackageLimits.MAX_DECK_TEXT_BYTES ||
                    bytes.size > PackageLimits.MAX_DECK_TEXT_BYTES
                ) {
                    return ImportResult.Rejected(
                        "DECK_TEXT_TOO_LARGE",
                        "The deck list is too long to import. Remove some lines and send it again.",
                        emptyList(),
                    )
                }
                bytes.toString(Charsets.UTF_8)
            }

        val sent =
            when (val parsed = DeckListParser.parse(deckText)) {
                is DeckParseResult.Invalid -> return ImportResult.Rejected(
                    "INVALID_DECK_LIST",
                    // Spec 0114: no "Line 0:" for a list with no cards in it.
                    if (parsed.line > 0) "Line ${parsed.line}: ${parsed.reason}" else parsed.reason,
                    emptyList(),
                )

                is DeckParseResult.Ok -> parsed.deck
            }

        // §2.44, §2.45 — Open Format legality, the part that needs no
        // Forge: resolving 100 cards costs a worker; refusing a 40-card
        // deck costs nothing.
        val certain = OpenFormat.certainViolations(sent)
        if (certain.isNotEmpty()) {
            return notLegal(certain.map { it.detail })
        }

        // PHASE_07 §7.65 -- one of your names already? Asked here,
        // before Forge and the artwork, so a clash costs nothing;
        // asked again under the owner's lock when the row is written.
        val displayName =
            requestedName ?: DeckNames.derived(sent.declaredName ?: originalFilename.removeSuffix(".zip"))
        if (DeckNames.taken(dataSource, ownerUserId, displayName)) {
            return ImportResult.NameTaken(displayName)
        }

        // 7. Forge resolution (§2.46–§2.49). Asked BEFORE the rest of
        // legality since Phase 8 Amendment 3: which cards are Contraptions
        // or Attractions -- and so outside the 60–100 -- is Forge's reading
        // of the card.
        // Spec 0053 — by card AND printing: four Mountain printings are four
        // answers, so each line keeps the printing Forge plays for it.
        val resolutions = resolver.resolve(sent.allEntries).associateBy { it.key }
        // Spec 0215 (Phase 12 Decision 90, "Leave them out") -- a sideboard
        // nothing in the deck can use is dropped here, before its rules are
        // checked: no lines, no pictures, and the sender is told.
        val sideboard = SideboardUse.of(sent, resolutions)
        val deck = sideboard.deck
        val violations = legalityByForge(deck, resolutions.values)
        if (violations.isNotEmpty()) {
            return notLegal(violations.map { it.detail })
        }
        cardsRefused(deck, resolutions)?.let { return it }

        // 8. Artwork. Spec 0215 -- none for a sideboard left out.
        val artByFrontName = mutableMapOf<String, StoredArt>()
        val cropsByName = mutableMapOf<String, StoredArt>()
        artwork(
            upload,
            inspected,
            staging,
            ownerUserId,
            Artwork(artByFrontName, cropsByName, sideboard.skippedPictures),
        )?.let { return it }

        // 9-10. One transaction. Either the whole deck exists or
        // none of it does (§2.18).
        val deckId = UUID.randomUUID()
        return persist(
            PreparedImport(
                deckId = deckId,
                ownerUserId = ownerUserId,
                displayName = displayName,
                sourceFilename = originalFilename,
                checksum = checksum,
                deck = deck,
                resolutions = resolutions,
                art = artByFrontName,
                crops = cropsByName,
                notes = sideboard.notes,
            ),
        )
    }

    private fun persist(prepared: PreparedImport): ImportResult {
        // Named access rather than destructuring: seven positional
        // names is exactly the readability problem the value type
        // was introduced to solve.
        val deckId = prepared.deckId
        val displayName = prepared.displayName
        val checksum = prepared.checksum
        val deck = prepared.deck
        val art = prepared.art
        val taken =
            try {
                dataSource.inTransaction { connection ->
                    DeckNames.lockOwner(connection, prepared.ownerUserId)
                    if (DeckNames.taken(connection, prepared.ownerUserId, displayName)) return@inTransaction true
                    saveDeck(connection, prepared)
                    false
                }
            } catch (e: Exception) {
                // A unique violation here is the duplicate rule
                // winning a race: two uploads of one package by the
                // SAME owner, both past the earlier check. The
                // constraint is (owner, checksum) since PHASE 4
                // AMENDMENT 4, so its name changed with it.
                if (e.toString().contains("package_sha256", ignoreCase = true) ||
                    e.toString().contains("owner_package_unique", ignoreCase = true)
                ) {
                    return checksum?.let { existingDeck(it, prepared.ownerUserId) }
                        ?: ImportResult.Rejected("DUPLICATE_PACKAGE", "You already have this deck.", emptyList())
                }
                log.errorCoded("IMPORT_FAILED", "persisting deck {} failed", deckId, e)
                return ImportResult.Rejected(
                    "IMPORT_FAILED",
                    "The deck could not be added. Try sending it again.",
                    emptyList(),
                )
            }
        if (taken) return ImportResult.NameTaken(displayName)

        return ImportResult.Imported(
            deckId = deckId,
            displayName = displayName,
            totalCards = deck.totalCards,
            distinctCards = deck.entries.size,
            artStored = art.size,
            entriesWithoutArt = deck.entries.count { pictureFor(art, it) == null },
            tokenPictures = deck.tokens.count { art[it.frontFaceName.lowercase()] != null },
            sideboardCards = deck.sideboardCards,
            notes = prepared.notes,
        )
    }

    /**
     * Has THIS owner already imported this package?
     *
     * PHASE 4 AMENDMENT 4. Scoped to the owner, for two reasons
     * measured on the running server: a global lookup told a second
     * user the name and id of a private deck they had no access to
     * (§4.65), and it meant whoever imported a file first owned it
     * forever.
     *
     * The answer still names the deck, because for the owner it IS
     * their deck -- being told "you already have this, here it is"
     * is the whole value of the check (§2.72, owner decision D3).
     */
    private fun existingDeck(
        checksum: String,
        ownerUserId: UUID,
    ): ImportResult.Duplicate? {
        dataSource.connection.use { connection ->
            connection
                .prepareStatement(
                    "SELECT deck_id, display_name FROM imported_deck " +
                        "WHERE package_sha256 = ? AND owner_user_id = ?",
                ).use { statement ->
                    statement.setString(1, checksum)
                    statement.setObject(2, ownerUserId)
                    statement.executeQuery().use { rows ->
                        if (rows.next()) {
                            return ImportResult.Duplicate(
                                rows.getObject(1, UUID::class.java),
                                rows.getString(2),
                            )
                        }
                    }
                }
        }
        return null
    }
}
