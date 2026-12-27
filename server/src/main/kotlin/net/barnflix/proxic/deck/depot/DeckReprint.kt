package net.barnflix.proxic.deck.depot

import net.barnflix.proxic.base.inTransaction
import net.barnflix.proxic.cards.PictureCopy
import net.barnflix.proxic.deck.DeckEntry
import net.barnflix.proxic.deck.ParsedDeck
import net.barnflix.proxic.deck.builder.BuilderCards
import net.barnflix.proxic.deck.builder.BuiltPictures
import net.barnflix.proxic.deck.builder.WorkingDeckPut
import net.barnflix.proxic.deck.builder.WorkingDecks
import net.barnflix.proxic.deck.builder.WorkingLine
import net.barnflix.proxic.deck.check.CardResolution
import net.barnflix.proxic.deck.check.CardResolver
import net.barnflix.proxic.deck.check.resolutionKey
import net.barnflix.proxic.deck.pack.cardsRefused
import net.barnflix.proxic.deck.pictures.StoredArt
import net.barnflix.proxic.deck.pictures.isPrintingKey
import net.barnflix.proxic.deck.pictures.pictureFor
import net.barnflix.proxic.deck.saveArtRows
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
        val entry =
            WorkingDeckPut
                .parsed(
                    listOf(WorkingLine(1, held.first().cardName, pick.setCode, pick.number)),
                ).entries
                .single()
        val resolution = resolver.resolve(listOf(entry)).single()
        val one = ParsedDeck.of(listOf(entry))
        val resolutions = mapOf(entry.resolutionKey to resolution)
        cardsRefused(one, resolutions)?.let { return ReprintResult.Refused(it.problems.ifEmpty { listOf(it.detail) }) }
        val art = mutableMapOf<String, StoredArt>()
        val crops = mutableMapOf<String, StoredArt>()
        val problems = BuiltPictures(dataSource, cards, pictures).fill(one, resolutions, null, art, crops)
        if (problems.isNotEmpty()) return ReprintResult.Refused(problems)
        return dataSource.inTransaction { c ->
            c.prepareStatement("SELECT 1 FROM imported_deck WHERE deck_id = ? FOR UPDATE").use {
                it.setObject(1, pick.deckId)
                it.executeQuery().close()
            }
            // The deck may have been updated or deleted while the engine was asked.
            if (WorkingDecks.depotLines(c, pick.deckId).none { DeckReprint.same(it, pick.was) }) {
                return@inTransaction ReprintResult.Gone
            }
            DeckReprint.write(c, pick, entry, resolution, art, crops)
            ReprintResult.Saved
        }
    }
}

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
    @Suppress("LongParameterList") // the pick, the engine's answer and the two picture maps BuiltPictures fills
    fun write(
        c: Connection,
        pick: Reprint,
        entry: DeckEntry,
        resolution: CardResolution,
        art: Map<String, StoredArt>,
        crops: Map<String, StoredArt>,
    ) {
        val deckId = pick.deckId
        val was = pick.was
        saveArtRows(c, art.values + crops.values)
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
        WorkingDecks.workingOf(c, deckId)?.let { working -> writeWorking(c, working, was, entry) }
    }

    /** The linked working deck's lines follow, as a later revision: a page that has it open cannot put the old back. */
    private fun writeWorking(
        c: Connection,
        working: UUID,
        was: WorkingLine,
        entry: DeckEntry,
    ) {
        // The deck's row first, as a save locks it: neither then waits for the other's lines.
        c.prepareStatement("SELECT 1 FROM working_deck WHERE working_deck_id = ? FOR UPDATE").use {
            it.setObject(1, working)
            it.executeQuery().close()
        }
        val lines =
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
        if (lines == 0) return
        c
            .prepareStatement(
                "UPDATE working_deck SET revision = revision + 1, updated_at = now() WHERE working_deck_id = ?",
            ).use {
                it.setObject(1, working)
                it.executeUpdate()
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
