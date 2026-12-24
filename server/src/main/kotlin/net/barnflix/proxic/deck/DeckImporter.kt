package net.barnflix.proxic.deck

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import net.barnflix.proxic.PlayerWords
import net.barnflix.proxic.ServerConfig
import net.barnflix.proxic.errorCoded
import net.barnflix.proxic.inTransaction
import org.slf4j.LoggerFactory
import java.io.File
import java.util.Locale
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
    private val dataSource: DataSource,
    private val resolver: CardResolver,
) {
    private val log = LoggerFactory.getLogger(DeckImporter::class.java)

    private val dataRoot = File(config.dataRoot)
    private val artStore = ArtStore(dataRoot)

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
            return notLegal(certain)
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
            return notLegal(violations)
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

    /**
     * Extract, validate and store each image, returning the problems.
     *
     * Members are extracted ONE AT A TIME into staging and deleted
     * immediately after storing, so a package of many large images
     * never has more than one of them expanded at once.
     */
    private fun storeArtwork(
        upload: File,
        inspected: InspectedPackage,
        staging: File,
        into: Artwork,
    ): List<String> {
        val problems = mutableListOf<String>()
        ZipFile(upload).use { zip ->
            for (member in inspected.imageEntries + inspected.cropEntries) {
                // Spec 0215 -- a picture only a left-out sideboard card wears is not kept.
                if (frontNameOf(member) in into.skipped) continue
                val extracted = File(staging, "art-${into.pictures.size + into.crops.size}")
                // At most one byte past the limit, so ArtStore refuses an
                // entry that inflates past the size its zip header claimed
                // rather than this filling the disk first.
                zip.getInputStream(zip.getEntry(member)).use { input ->
                    extracted.outputStream().use { output ->
                        input.copyAtMost(output, PackageLimits.MAX_ENTRY_BYTES + 1)
                    }
                }
                when (val stored = artStore.store(extracted, member)) {
                    // Spec 0114: the sentence alone, never its code in front;
                    // the code and the file go to the log.
                    is ArtResult.Rejected -> {
                        log.info("picture {} refused: {}", member, stored.code)
                        problems += stored.detail
                    }

                    is ArtResult.Ok -> {
                        into.mapFor(member)[pictureKeyOf(member)] = stored.art
                    }
                }
                extracted.delete()
            }
        }
        return problems
    }

    /**
     * Store the package's pictures, then file the ones it names as already
     * sent (spec 0022); the refusal, or null when every picture is usable.
     */
    private fun artwork(
        upload: File,
        inspected: InspectedPackage,
        staging: File,
        ownerUserId: UUID,
        into: Artwork,
    ): ImportResult.Rejected? {
        val artProblems = storeArtwork(upload, inspected, staging, into)
        if (artProblems.isNotEmpty()) {
            return ImportResult.Rejected(
                "INVALID_ARTWORK",
                "Some pictures in this deck can't be used:",
                artProblems,
            )
        }
        // Pictures the package left out because the sender's own decks
        // already hold them.
        val notHeld = heldPictures(upload, inspected, ownerUserId, into)
        if (notHeld.isNotEmpty()) {
            return ImportResult.Rejected(
                "PICTURE_NOT_HELD",
                "Some pictures were not sent and are not in any of your decks.",
                notHeld,
            )
        }
        return null
    }

    /**
     * Spec 0022 -- read `pictures.json` and file each picture it names,
     * returning the ones the owner does not hold.
     *
     * Held means: the stored scan exists AND one of the owner's own decks
     * uses it. Never "any deck on the server": a hash would then tell a
     * player whether somebody else's deck has a picture.
     */
    private fun heldPictures(
        upload: File,
        inspected: InspectedPackage,
        ownerUserId: UUID,
        into: Artwork,
    ): List<String> {
        val entry = inspected.picturesEntry ?: return emptyList()
        val text =
            ZipFile(upload).use { zip ->
                zip.getInputStream(zip.getEntry(entry)).use {
                    it.readNBytes((PackageLimits.MAX_DECK_TEXT_BYTES + 1).toInt())
                }
            }
        val named =
            picturesNamed(text)
                ?: return listOf("The list of pictures in this deck file could not be read. Send the deck again.")
        val total = named.size + inspected.imageEntries.size + inspected.cropEntries.size
        if (total > PackageLimits.MAX_IMAGE_COUNT) {
            return listOf(
                "This deck has ${PlayerWords.number(total)} pictures, and the most a deck can have is " +
                    "${PlayerWords.number(PackageLimits.MAX_IMAGE_COUNT)}.",
            )
        }
        val held = ownedPictures(dataSource, ownerUserId, named.values.toSet())
        val problems = mutableListOf<String>()
        for ((member, sha) in named) {
            // Spec 0215 -- nor one named for it.
            if (frontNameOf(member) in into.skipped) continue
            val face = pictureKeyOf(member)
            val map = into.mapFor(member)
            // A picture sent in full wins over one named.
            if (face in map) continue
            val size = held[sha]
            if (size == null || !artStore.originalPath(sha).isFile) {
                problems += "${pictureName(member)}: its picture was not sent, and none of your decks has it. " +
                    "Send the deck again with its pictures."
                continue
            }
            map[face] = StoredArt(sha, size, 0, 0)
        }
        return problems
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

/**
 * The rest of Open Format legality, with Forge's reading of which cards
 * are Contraptions or Attractions. With no answer from Forge there is no
 * reading either: nothing is said here, and the cards are reported as
 * not checked -- never a deck with Contraptions as too large.
 */
internal fun legalityByForge(
    deck: ParsedDeck,
    resolutions: Collection<CardResolution>,
): List<DeckViolation> {
    if (resolutions.any { it.status == CardResolution.Status.UNAVAILABLE }) return emptyList()
    val sections = resolutions.mapNotNull { r -> r.section?.let { r.name to it } }.toMap()
    return OpenFormat.validate(deck, sections)
}

internal fun notLegal(violations: List<DeckViolation>) =
    ImportResult.Rejected(
        "DECK_NOT_LEGAL",
        "The deck is not legal in Open Format.",
        violations.map { it.detail },
    )

private val SHA256 = Regex("^[0-9a-f]{64}$")

/** A picture's extension, as frontNameOf drops it. */
internal val PICTURE_EXTENSION = Regex("\\.(png|jpe?g|webp)$", RegexOption.IGNORE_CASE)

/**
 * Spec 0022 -- `{"real_cards/Pongify [PLC].webp": "<sha-256>", ...}`, or null
 * when the text is anything else: a name that is not a picture's, or a
 * value that is not a lowercase SHA-256.
 */
internal fun picturesNamed(text: ByteArray): Map<String, String>? {
    if (text.size > PackageLimits.MAX_DECK_TEXT_BYTES) return null
    val parsed =
        runCatching { Json.parseToJsonElement(text.toString(Charsets.UTF_8)) }.getOrNull() as? JsonObject
            ?: return null
    val named = mutableMapOf<String, String>()
    for ((member, value) in parsed) {
        val sha = (value as? JsonPrimitive)?.takeIf { it.isString }?.content ?: return null
        // A card picture, or (spec 0051) an art crop, as the package files them.
        val isPicture =
            PackageInspector.isPictureIn("real_cards/", member, PackageInspector.IMAGE_EXTENSIONS) ||
                PackageInspector.isPictureIn(PackageInspector.CROP_DIRECTORY, member, PackageInspector.CROP_EXTENSIONS)
        if (!SHA256.matches(sha) || !isPicture) return null
        named[member] = sha
    }
    return named
}

/**
 * Spec 0022 -- of [hashes], the pictures used by a deck [ownerUserId] owns,
 * with each one's size. Shared by the import and the Deck Builder's "which
 * do you have" question, so the two can never disagree.
 */
internal fun ownedPictures(
    dataSource: DataSource,
    ownerUserId: UUID,
    hashes: Set<String>,
): Map<String, Long> {
    if (hashes.isEmpty()) return emptyMap()
    dataSource.connection.use { connection ->
        connection
            .prepareStatement(
                """
                SELECT a.content_sha256, a.byte_size
                  FROM art_asset a
                 WHERE a.content_sha256 = ANY (?)
                   AND EXISTS (
                         SELECT 1 FROM imported_deck d
                          WHERE d.owner_user_id = ?
                            AND (EXISTS (SELECT 1 FROM deck_entry e
                                          WHERE e.deck_id = d.deck_id AND e.art_sha256 = a.content_sha256)
                              OR EXISTS (SELECT 1 FROM deck_face_art f
                                          WHERE f.deck_id = d.deck_id AND f.art_sha256 = a.content_sha256)
                              OR EXISTS (SELECT 1 FROM deck_token t
                                          WHERE t.deck_id = d.deck_id AND t.art_sha256 = a.content_sha256)
                              OR EXISTS (SELECT 1 FROM deck_crop_art c
                                          WHERE c.deck_id = d.deck_id AND c.art_sha256 = a.content_sha256)))
                """.trimIndent(),
            ).use { statement ->
                statement.setArray(1, connection.createArrayOf("text", hashes.toTypedArray()))
                statement.setObject(2, ownerUserId)
                statement.executeQuery().use { rows ->
                    return buildMap {
                        while (rows.next()) put(rows.getString(1), rows.getLong(2))
                    }
                }
            }
    }
}

/**
 * `real_cards/Reckless Stormseeker [MID].png` -> `reckless stormseeker`
 *
 * The art is filed under the FRONT face name with the set
 * stripped, which is how the exporter writes it and how a deck
 * entry finds its image.
 *
 * Internal rather than private so the Mechanics Lab corpus check
 * (P6-AS) maps art by THIS rule, not by a copy of it that could
 * drift.
 */
internal fun frontNameOf(member: String): String =
    member
        .substringAfterLast('/')
        // Spec 0051: a JPEG, and an art crop (art_crops/), are named alike.
        .replace(PICTURE_EXTENSION, "")
        .substringBeforeLast(" [")
        .trim()
        .lowercase(Locale.ROOT)

/**
 * The cards Forge could not answer for, or null when every one plays.
 * Split from [runImport] (detekt's return count) when spec 0114 gave the
 * card checker being down its own one sentence.
 */
internal fun cardsRefused(
    deck: ParsedDeck,
    resolutions: Map<String, CardResolution>,
): ImportResult.Rejected? {
    if (resolutions.values.any { it.status == CardResolution.Status.UNAVAILABLE }) {
        // Spec 0114 (W2-099): the card checker was down, so no card was
        // checked. Said once, never as every card "not supported yet".
        return ImportResult.Rejected("CARDS_NOT_RESOLVED", CardResolution.NOT_CHECKED, emptyList())
    }
    // Spec 0024: a card Forge knows in another printing is kept in the
    // player's, unless its printing changes what it does.
    val unresolved = deck.allEntries.filter { resolutions[it.resolutionKey]?.playable != true }
    if (unresolved.isEmpty()) return null
    // Owner decision D2: one unresolvable card rejects the
    // whole import. Never a degraded or flagged deck, and
    // never a substitution (§2.94) -- of a CARD. A printing
    // is no longer one (spec 0024): the entry keeps the
    // player's printing and picture, and records Forge's.
    return ImportResult.Rejected(
        "CARDS_NOT_RESOLVED",
        "Some cards in this deck are not supported yet.",
        unresolved.map { entry -> notPlayable(entry, resolutions[entry.resolutionKey]) },
    )
}

/** One refused line, naming the card; spec 0024's printing case in game words. */
private fun notPlayable(
    entry: DeckEntry,
    resolution: CardResolution?,
): String {
    val detail =
        if (resolution?.printingMatters == true) {
            "This card works differently in each printing, and Arena doesn't have this one."
        } else {
            // Spec 0114 (W2-001, W2-101): fixed words keyed on the status,
            // never the rules engine's own text.
            resolution?.let { CardResolution.wordsFor(it.status) }
        }
    return "Line ${entry.lineNumber}, ${entry.name}${detail?.let { ": $it" } ?: ""}"
}

/**
 * Spec 0114 -- the card a picture is for, as the player wrote it:
 * `real_cards/Reckless Stormseeker [MID].png` -> `Reckless Stormseeker`.
 * A problem names the card, never the file inside the deck file.
 */
internal fun pictureName(member: String): String =
    member
        .substringAfterLast('/')
        .replace(PICTURE_EXTENSION, "")
        .substringBeforeLast(" [")
        .trim()

/**
 * Spec 0051 -- the pictures a package brings, by name: card pictures
 * (`real_cards/`) and their art crops (`art_crops/`).
 */
private class Artwork(
    val pictures: MutableMap<String, StoredArt>,
    val crops: MutableMap<String, StoredArt>,
    /** Spec 0215 -- the names (front and back faces, lowercase) whose pictures are not kept. */
    val skipped: Set<String> = emptySet(),
) {
    fun mapFor(member: String): MutableMap<String, StoredArt> {
        val crop = member.startsWith(PackageInspector.CROP_DIRECTORY)
        return if (crop) crops else pictures
    }
}

/** Copy until the stream ends or [limit] bytes have been written. */
private fun java.io.InputStream.copyAtMost(
    output: java.io.OutputStream,
    limit: Long,
) {
    val buffer = ByteArray(DEFAULT_BUFFER_SIZE)
    var left = limit
    while (left > 0) {
        val read = read(buffer, 0, minOf(buffer.size.toLong(), left).toInt())
        if (read < 0) return
        output.write(buffer, 0, read)
        left -= read
    }
}
