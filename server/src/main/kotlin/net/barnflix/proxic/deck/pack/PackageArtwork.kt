package net.barnflix.proxic.deck.pack

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import net.barnflix.proxic.base.PlayerWords
import net.barnflix.proxic.deck.pictures.ArtResult
import net.barnflix.proxic.deck.pictures.StoredArt
import net.barnflix.proxic.deck.pictures.frontNameOf
import net.barnflix.proxic.deck.pictures.pictureKeyOf
import net.barnflix.proxic.deck.pictures.pictureName
import java.io.File
import java.util.UUID
import java.util.zip.ZipFile
import javax.sql.DataSource

// The pictures a deck file brings, or names as already held.

private val SHA256 = Regex("^[0-9a-f]{64}$")

/**
 * `{"real_cards/Pongify [PLC].webp": "<sha-256>", ...}`, or null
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
        // A card picture, or an art crop, as the package files them.
        val isPicture =
            PackageInspector.isPictureIn("real_cards/", member, PackageInspector.IMAGE_EXTENSIONS) ||
                PackageInspector.isPictureIn(PackageInspector.CROP_DIRECTORY, member, PackageInspector.CROP_EXTENSIONS)
        if (!SHA256.matches(sha) || !isPicture) return null
        named[member] = sha
    }
    return named
}

/**
 * Of [hashes], the pictures used by a deck [ownerUserId] owns,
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
 * The pictures a package brings, by name: card pictures
 * (`real_cards/`) and their art crops (`art_crops/`).
 */
internal class Artwork(
    val pictures: MutableMap<String, StoredArt>,
    val crops: MutableMap<String, StoredArt>,
    /** The names (front and back faces, lowercase) whose pictures are not kept. */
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

/**
 * Extract, validate and store each image, returning the problems.
 *
 * Members are extracted ONE AT A TIME into staging and deleted
 * immediately after storing, so a package of many large images
 * never has more than one of them expanded at once.
 */
private fun DeckImporter.storeArtwork(
    upload: File,
    inspected: InspectedPackage,
    staging: File,
    into: Artwork,
): List<String> {
    val problems = mutableListOf<String>()
    // Counted as it unpacks: the sizes the archive declares are only its word.
    var left = PackageLimits.MAX_UNCOMPRESSED_BYTES
    ZipFile(upload).use { zip ->
        for (member in inspected.imageEntries + inspected.cropEntries) {
            // A picture only a left-out sideboard card wears is not kept.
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
            left -= extracted.length()
            if (left < 0) {
                extracted.delete()
                return listOf(
                    "This deck's pictures are too big (more than " +
                        "${PlayerWords.megabytes(PackageLimits.MAX_UNCOMPRESSED_BYTES)}).",
                )
            }
            when (val stored = artStore.store(extracted, member)) {
                // The sentence alone, never its code in front;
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
 * sent; the refusal, or null when every picture is usable.
 */
internal fun DeckImporter.artwork(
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
 * Read `pictures.json` and file each picture it names,
 * returning the ones the owner does not hold.
 *
 * Held means: the stored scan exists AND one of the owner's own decks
 * uses it. Never "any deck on the server": a hash would then tell a
 * player whether somebody else's deck has a picture.
 */
private fun DeckImporter.heldPictures(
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
        // Nor one named for it.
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
