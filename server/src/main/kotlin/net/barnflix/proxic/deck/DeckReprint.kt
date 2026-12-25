package net.barnflix.proxic.deck

import net.barnflix.proxic.cards.PictureCopy
import net.barnflix.proxic.inTransaction
import java.sql.Connection
import java.util.Locale
import java.util.UUID
import javax.sql.DataSource

// Spec 0279 (Decision 155) -- a Depot deck's printing changed to print it:
// the lines of one card in one printing take another, with the engine's
// answer and the pictures, in place. Not a card change: the version stays,
// so the record stays.

/** A printing picked from Deck Depot: [deckId]'s lines of [was]'s card and printing take [setCode] [number]. */
data class Reprint(
    val deckId: UUID,
    val was: WorkingLine,
    val setCode: String,
    val number: String,
)

sealed interface ReprintResult {
    data object Saved : ReprintResult

    /** Neither the deck's owner nor an administrator: the pick is for this PDF only. */
    data object NotOwner : ReprintResult

    /** The engine's or the picture's refusal, in the import's words. */
    data class Refused(
        val problems: List<String>,
    ) : ReprintResult

    /** No such deck, or no such line in it. */
    data object Gone : ReprintResult
}

/**
 * Spec 0279 (Decision 155) -- a printing picked in the print window from Deck
 * Depot, saved: the lines take the new printing with the engine's answer for
 * it (CardResolver, as Put in Deck Depot asks) and its pictures (BuiltPictures,
 * from the picture copy); the deck's version stays, so its wins and losses
 * stay (the cards are the same; Decision 155 narrows Decision 140 Q7). The
 * working deck made from it follows, so it shows no change. Only the deck's
 * owner or an administrator saves such a pick.
 */
class DepotReprint(
    private val dataSource: DataSource,
    private val resolver: CardResolver,
    /** The picture copy, to fetch the printing's picture not copied yet; null when it is off. */
    private val pictures: PictureCopy?,
) {
    private val cards = BuilderCards(dataSource)

    fun reprint(
        actor: UUID,
        admin: Boolean,
        pick: Reprint,
    ): ReprintResult {
        val owner =
            dataSource.connection.use { c ->
                c.prepareStatement("SELECT owner_user_id FROM imported_deck WHERE deck_id = ?").use {
                    it.setObject(1, pick.deckId)
                    it.executeQuery().use { r -> if (r.next()) r.getObject(1) as UUID else null }
                }
            } ?: return ReprintResult.Gone
        if (owner != actor && !admin) return ReprintResult.NotOwner
        val held =
            dataSource.connection
                .use {
                    WorkingDecks.depotLines(
                        it,
                        pick.deckId,
                    )
                }.filter { DeckReprint.same(it, pick.was) }
        if (held.isEmpty()) return ReprintResult.Gone
        val new = prepared(held.first().cardName, pick.setCode, pick.number)
        if (new.problems.isNotEmpty()) return ReprintResult.Refused(new.problems)
        dataSource.inTransaction { c ->
            c.prepareStatement("SELECT 1 FROM imported_deck WHERE deck_id = ? FOR UPDATE").use {
                it.setObject(1, pick.deckId)
                it.executeQuery().close()
            }
            DeckReprint.write(c, pick, new)
        }
        return ReprintResult.Saved
    }

    /** The printing [setCode] [number] of a card, with the engine's answer and its pictures, or why not. */
    internal fun prepared(
        cardName: String,
        setCode: String,
        number: String,
    ): NewPrinting {
        val entry = WorkingDeckPut.parsed(listOf(WorkingLine(1, cardName, setCode, number))).entries.single()
        val resolution = resolver.resolve(listOf(entry)).single()
        val one = ParsedDeck.of(listOf(entry))
        val resolutions = mapOf(entry.resolutionKey to resolution)
        val art = mutableMapOf<String, StoredArt>()
        val crops = mutableMapOf<String, StoredArt>()
        val problems =
            cardsRefused(one, resolutions)?.let { it.problems.ifEmpty { listOf(it.detail) } }
                ?: BuiltPictures(dataSource, cards, pictures).fill(one, resolutions, null, art, crops)
        return NewPrinting(entry, resolution, art, crops, problems)
    }
}

/** A line's new printing, ready to write; [problems]: why it can't be, in the import's words. */
internal class NewPrinting(
    val entry: DeckEntry,
    val resolution: CardResolution,
    val art: Map<String, StoredArt>,
    val crops: Map<String, StoredArt>,
    val problems: List<String>,
)

internal object DeckReprint {
    /** Same card (as written, any case) in the same printing. */
    fun same(
        a: WorkingLine,
        b: WorkingLine,
    ): Boolean =
        a.cardName.trim().equals(b.cardName.trim(), ignoreCase = true) &&
            a.setCode.orEmpty().equals(b.setCode.orEmpty(), ignoreCase = true) &&
            a.collectorNumber.orEmpty() == b.collectorNumber.orEmpty()

    /** The rows, on the caller's transaction: the lines, their new pictures and the linked working deck's lines. */
    fun write(
        c: Connection,
        pick: Reprint,
        new: NewPrinting,
    ) {
        val entry = new.entry
        val resolution = new.resolution
        val art = new.art
        val crops = new.crops
        val deckId = pick.deckId
        val was = pick.was
        for (stored in (art.values + crops.values).distinctBy { it.sha256 }) {
            c
                .prepareStatement(
                    "INSERT INTO art_asset (content_sha256, byte_size) VALUES (?, ?) ON CONFLICT DO NOTHING",
                ).use {
                    it.setString(1, stored.sha256)
                    it.setLong(2, stored.byteSize)
                    it.executeUpdate()
                }
        }
        val front = entry.frontFaceName.lowercase(Locale.ROOT)
        val picture = pictureFor(art, entry)?.sha256
        c
            .prepareStatement(
                """
                UPDATE deck_entry
                   SET set_code = ?, collector_number = ?,
                       source_text = quantity || ' ' || card_name || ' [' || ? || ':' || ? || ']',
                       resolution_status = ?, resolved_set = ?, resolved_number = ?,
                       art_sha256 = coalesce(?, art_sha256), back_face_name = coalesce(?, back_face_name)
                 WHERE deck_id = ? AND lower(trim(card_name)) = lower(trim(?))
                   AND coalesce(lower(set_code), '') = lower(?) AND coalesce(collector_number, '') = ?
                """.trimIndent(),
            ).use {
                it.setString(1, entry.setCode)
                it.setString(2, entry.collectorNumber)
                it.setString(3, entry.setCode)
                it.setString(4, entry.collectorNumber)
                it.setString(5, resolution.status.name)
                it.setString(6, resolution.actualSet)
                it.setString(7, resolution.actualNumber)
                it.setString(8, picture)
                it.setString(9, resolution.backFace)
                it.setObject(10, deckId)
                it.setString(11, was.cardName)
                it.setString(12, was.setCode.orEmpty())
                it.setString(13, was.collectorNumber.orEmpty())
                it.executeUpdate()
            }
        // A back face's picture is kept by the face's name; an art crop by the picture's key.
        val faces = art.filterKeys { it != front && !isPrintingKey(it) }
        upsert(c, "deck_face_art", deckId, faces)
        upsert(c, "deck_crop_art", deckId, crops)
        WorkingDecks.workingOf(c, deckId)?.let { working ->
            c
                .prepareStatement(
                    """
                    UPDATE working_deck_line SET set_code = ?, collector_number = ?
                     WHERE working_deck_id = ? AND lower(trim(card_name)) = lower(trim(?))
                       AND coalesce(lower(set_code), '') = lower(?) AND coalesce(collector_number, '') = ?
                    """.trimIndent(),
                ).use {
                    it.setString(1, entry.setCode)
                    it.setString(2, entry.collectorNumber)
                    it.setObject(3, working)
                    it.setString(4, was.cardName)
                    it.setString(5, was.setCode.orEmpty())
                    it.setString(6, was.collectorNumber.orEmpty())
                    it.executeUpdate()
                }
        }
    }

    private fun upsert(
        c: Connection,
        table: String,
        deckId: UUID,
        pictures: Map<String, StoredArt>,
    ) {
        for ((face, stored) in pictures) {
            c
                .prepareStatement(
                    """
                    INSERT INTO $table (deck_id, face_name, art_sha256) VALUES (?, ?, ?)
                    ON CONFLICT (deck_id, face_name) DO UPDATE SET art_sha256 = EXCLUDED.art_sha256
                    """.trimIndent(),
                ).use {
                    it.setObject(1, deckId)
                    it.setString(2, face)
                    it.setString(3, stored.sha256)
                    it.executeUpdate()
                }
        }
    }
}
