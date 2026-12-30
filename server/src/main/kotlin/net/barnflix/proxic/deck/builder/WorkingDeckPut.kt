package net.barnflix.proxic.deck.builder

import net.barnflix.proxic.base.errorCoded
import net.barnflix.proxic.base.inTransaction
import net.barnflix.proxic.cards.Formats
import net.barnflix.proxic.cards.PictureCopy
import net.barnflix.proxic.deck.DeckAccessListener
import net.barnflix.proxic.deck.DeckEntry
import net.barnflix.proxic.deck.DeckIcons
import net.barnflix.proxic.deck.DeckNames
import net.barnflix.proxic.deck.ParsedDeck
import net.barnflix.proxic.deck.check.CardResolver
import net.barnflix.proxic.deck.check.DeckLegality
import net.barnflix.proxic.deck.check.SideboardUse
import net.barnflix.proxic.deck.check.resolutionKey
import net.barnflix.proxic.deck.frontFaceOf
import net.barnflix.proxic.deck.pack.ImportResult
import net.barnflix.proxic.deck.pack.PreparedImport
import net.barnflix.proxic.deck.pack.cardsRefused
import net.barnflix.proxic.deck.pack.legalityByForge
import net.barnflix.proxic.deck.pack.notLegal
import net.barnflix.proxic.deck.pack.notSupported
import net.barnflix.proxic.deck.pictures.StoredArt
import net.barnflix.proxic.deck.saveDeck
import net.barnflix.proxic.deck.saveDeckLines
import org.slf4j.LoggerFactory
import java.sql.Connection
import java.util.Locale
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import javax.sql.DataSource

// Put in Deck Depot.
//
// The deck is built from the working deck's lines, the card list's printings
// and the picture copy (no package upload), and then passes the same checks as
// an import, in the import's own words (DeckImporter): Open Format's size and
// copies, the unique name, the engine's resolve through the card checker, the
// sideboard rule, Open Format again with the engine's reading. One check at a
// time per player. A deck that passes becomes a new Deck Depot deck, or
// (Update) replaces the cards and pictures of the one it came from in place:
// same id, name, icon and shares; its version goes up by one on any card
// change, so its record starts again at 0-0 (hall/DeckRecords).

sealed interface PutResult {
    data class Put(
        val deckId: UUID,
        val displayName: String,
        val updated: Boolean,
        /** The update changed its cards, not only its name or pictures. */
        val otherCards: Boolean = false,
    ) : PutResult

    /** Refused, in the import's words. */
    data class Refused(
        val code: String,
        val detail: String,
        val problems: List<String>,
    ) : PutResult

    data class NameTaken(
        val displayName: String,
        val suggestion: String,
    ) : PutResult

    /** Another of the player's decks is being checked now. */
    data object Busy : PutResult

    /** No such working deck of theirs, or (Update) its Depot deck has gone. */
    data object Gone : PutResult
}

class WorkingDeckPut(
    private val dataSource: DataSource,
    private val resolver: CardResolver,
    /** The picture copy, to fetch a printing's picture not copied yet (the owner's choice); null when it is off. */
    private val pictures: PictureCopy?,
    private val deckAccess: DeckAccessListener = DeckAccessListener.NONE,
    /** The deck column's own check: its stops refuse here too, word for word. */
    private val deckCheck: WorkingDeckCheck? = null,
    /** Where a Role sheet's second Role is turned upright; null: it goes without a picture. */
    private val turn: TurnedPicture? = null,
) {
    private val log = LoggerFactory.getLogger(WorkingDeckPut::class.java)
    private val cards = BuilderCards(dataSource)
    private val legality = DeckLegality(dataSource)
    private val checking = ConcurrentHashMap.newKeySet<UUID>()

    /**
     * The owner's choice: the cards of [lines] that no printing has a picture
     * of yet: Put in Deck Depot waits for them (front face names, as written).
     */
    fun waits(lines: List<WorkingLine>): List<String> {
        val known = cards.pictureOnAnyPrinting(lines.map { it.cardName })
        return lines
            .map { frontFaceOf(it.cardName) }
            .distinctBy { it.lowercase(Locale.ROOT) }
            .filter { known[BuilderCards.front(it)] == false }
    }

    /**
     * Put working deck [workingId] in Deck Depot: [update] replaces the deck it
     * came from; otherwise a new deck, named [name] (the working deck's name
     * when null).
     */
    suspend fun put(
        owner: UUID,
        workingId: UUID,
        update: Boolean,
        name: String?,
    ): PutResult {
        if (!checking.add(owner)) return PutResult.Busy
        return try {
            val result = check(owner, workingId, update, name)
            if (result is PutResult.Put && result.updated) {
                if (result.otherCards) deckAccess.deckChanged(result.deckId)
                deckAccess.deckRenamed(result.deckId)
                deckAccess.deckShown(result.deckId)
            }
            result
        } catch (e: Exception) {
            log.errorCoded("IMPORT_FAILED", "putting working deck {} in Deck Depot failed", workingId, e)
            PutResult.Refused("IMPORT_FAILED", "The deck could not be added. Try sending it again.", emptyList())
        } finally {
            checking.remove(owner)
        }
    }

    private fun check(
        owner: UUID,
        workingId: UUID,
        update: Boolean,
        name: String?,
    ): PutResult {
        val working = dataSource.connection.use { WorkingDecks.read(it, owner, workingId) } ?: return PutResult.Gone
        val target = if (update) working.originDeckId ?: return PutResult.Gone else null
        val displayName = name ?: working.displayName
        val sent = parsed(working.lines)

        val commander = Formats.isCommander(working.format) || sent.commanders.isNotEmpty()
        val waiting = waits(working.lines)
        if (waiting.isNotEmpty()) {
            return PutResult.Refused("PICTURE_WAITING", "", waiting.map { "Waits for the picture of $it" })
        }
        val stops = deckCheck?.stops(working.lines, working.format)
        if (stops != null) {
            if (stops.reasons.isNotEmpty()) return refused(refusedBy(stops, commander))
        } else {
            val certain = legality.certain(sent, commander)
            if (certain.isNotEmpty()) return refused(notLegal(certain.map { it.detail }, commander))
        }
        nameTaken(owner, displayName, target, workingId)?.let { return it }

        val resolutions = resolver.resolve(sent.allEntries).associateBy { it.key }
        val sideboard = SideboardUse.of(sent, resolutions)
        val deck = sideboard.deck
        val violations = legalityByForge(legality, deck, resolutions.values, commander)
        if (violations.isNotEmpty()) return refused(notLegal(violations.map { it.detail }, commander))
        cardsRefused(deck, resolutions)?.let { return refused(it) }

        val art = mutableMapOf<String, StoredArt>()
        val crops = mutableMapOf<String, StoredArt>()
        val problems =
            BuiltPictures(
                dataSource,
                cards,
                pictures,
            ).fill(deck, resolutions, working.originDeckId, art, crops)
        if (problems.isNotEmpty()) {
            return PutResult.Refused("PICTURE_MISSING", "Some cards in this deck have no picture:", problems)
        }
        // What the deck's cards bring, with their pictures (never a reason to refuse).
        val kept = working.lines.filter { !it.sideboard || deck.sideboard.isNotEmpty() }
        val tokens =
            deckCheck
                ?.let {
                    val brought = it.brought(kept, working.tokens)
                    BroughtPictures(cards, pictures, turn).fill(brought, art, working.lines.size)
                }.orEmpty()

        val prepared =
            PreparedImport(
                deckId = target ?: UUID.randomUUID(),
                ownerUserId = owner,
                displayName = displayName,
                sourceFilename = SOURCE,
                checksum = null,
                deck = deck.copy(tokens = tokens),
                resolutions = resolutions,
                art = art,
                crops = crops,
            )
        return if (target == null) addNew(prepared, working, name) else replace(prepared, working, name)
    }

    private fun refused(rejected: ImportResult.Rejected) =
        PutResult.Refused(rejected.code, rejected.detail, rejected.problems)

    private fun nameTaken(
        owner: UUID,
        name: String,
        target: UUID?,
        workingId: UUID,
    ): PutResult.NameTaken? =
        dataSource.connection.use { c ->
            if (!DeckNames.taken(c, owner, name, except = target, exceptWorking = workingId)) return null
            PutResult.NameTaken(name, DeckNames.nextFree(c, owner, name, except = target, exceptWorking = workingId))
        }

    /**
     * A new Depot deck; the working deck now belongs with it (changes since are counted against it). [typed] is the
     * name the player gave it; without one it takes the working deck's as it is now, not as the check began.
     */
    private fun addNew(
        checked: PreparedImport,
        working: WorkingDeck,
        typed: String?,
    ): PutResult =
        dataSource.inTransaction { c ->
            DeckNames.lockOwner(c, checked.ownerUserId)
            val nameNow = lockedName(c, working) ?: return@inTransaction PutResult.Gone
            val prepared = checked.copy(displayName = typed ?: nameNow)
            if (DeckNames.taken(c, prepared.ownerUserId, prepared.displayName, exceptWorking = working.id)) {
                return@inTransaction nameTakenNow(c, prepared, null, working.id)
            }
            if (depotCount(c, prepared.ownerUserId) >= WorkingDecks.MOST) {
                val full = "You have ${WorkingDecks.MOST} decks in Deck Depot. Delete one first."
                return@inTransaction PutResult.Refused("DECK_DEPOT_FULL", full, listOf(full))
            }
            saveDeck(c, prepared)
            if (working.icon != null) {
                c.prepareStatement("UPDATE imported_deck SET icon = ? WHERE deck_id = ?").use {
                    it.setString(1, working.icon)
                    it.setObject(2, prepared.deckId)
                    it.executeUpdate()
                }
            }
            relink(c, working.id, prepared.deckId, prepared.displayName, 1)
            PutResult.Put(prepared.deckId, prepared.displayName, updated = false)
        }

    /** Update: the Depot deck's cards and pictures replaced in place; its icon and shares stay. */
    private fun replace(
        checked: PreparedImport,
        working: WorkingDeck,
        typed: String?,
    ): PutResult =
        dataSource.inTransaction { c ->
            val deckId = checked.deckId
            DeckNames.lockOwner(c, checked.ownerUserId)
            val version = lockedVersion(c, deckId, checked.ownerUserId) ?: return@inTransaction PutResult.Gone
            val nameNow = lockedName(c, working) ?: return@inTransaction PutResult.Gone
            val prepared = checked.copy(displayName = typed ?: nameNow)
            if (DeckNames.taken(c, prepared.ownerUserId, prepared.displayName, deckId, working.id)) {
                return@inTransaction nameTakenNow(c, prepared, deckId, working.id)
            }
            val kept =
                prepared.deck.allEntries.map {
                    WorkingLine(it.quantity, it.name, it.setCode, it.collectorNumber, it.sideboard, it.commander)
                }
            val cardChange = WorkingDecks.changed(WorkingDecks.depotLines(c, deckId), kept) > 0
            for (table in listOf("deck_entry", "deck_face_art", "deck_crop_art")) {
                c.prepareStatement("DELETE FROM $table WHERE deck_id = ?").use {
                    it.setObject(1, deckId)
                    it.executeUpdate()
                }
            }
            // Its own token cards stay, but one now in another picture picked for it is replaced;
            // what the deck's cards bring is added beside them.
            for (token in prepared.deck.tokens) {
                if (working.tokens.any { it.names(token) }) dropOtherPicture(c, deckId, token)
            }
            val held = heldTokens(c, deckId)
            val last = held.values.maxOrNull() ?: 0
            val brought =
                prepared.deck.tokens
                    .filter { it.name.lowercase(Locale.ROOT) !in held }
                    .mapIndexed { i, token -> token.copy(lineNumber = last + i + 1) }
            saveDeckLines(c, prepared.copy(deck = prepared.deck.copy(tokens = brought)))
            val next = if (cardChange) version + 1 else version
            c
                .prepareStatement(
                    """
                    UPDATE imported_deck
                       SET display_name = ?, total_cards = ?, distinct_cards = ?, colors = ?, version = ?,
                           faces_checked = TRUE, words_checked = TRUE
                     WHERE deck_id = ?
                    """.trimIndent(),
                ).use {
                    it.setString(1, prepared.displayName)
                    it.setInt(2, prepared.deck.totalCards)
                    it.setInt(3, prepared.deck.entries.size)
                    it.setString(
                        4,
                        DeckIcons.deckColors(
                            prepared.deck.entries.mapNotNull { e ->
                                prepared.resolutions[e.resolutionKey]
                            },
                        ),
                    )
                    it.setInt(5, next)
                    it.setObject(6, deckId)
                    it.executeUpdate()
                }
            relink(c, working.id, deckId, prepared.displayName, next)
            PutResult.Put(deckId, prepared.displayName, updated = true, otherCards = cardChange)
        }

    private fun nameTakenNow(
        c: Connection,
        prepared: PreparedImport,
        except: UUID?,
        workingId: UUID,
    ) = PutResult.NameTaken(
        prepared.displayName,
        DeckNames.nextFree(c, prepared.ownerUserId, prepared.displayName, except, workingId),
    )

    private fun lockedVersion(
        c: Connection,
        deckId: UUID,
        owner: UUID,
    ): Int? =
        c.prepareStatement("SELECT version FROM imported_deck WHERE deck_id = ? AND owner_user_id = ? FOR UPDATE").use {
            it.setObject(1, deckId)
            it.setObject(2, owner)
            it.executeQuery().use { r -> if (r.next()) r.getInt(1) else null }
        }

    private fun relink(
        c: Connection,
        workingId: UUID,
        deckId: UUID,
        name: String,
        version: Int,
    ) {
        c
            .prepareStatement(
                """
                UPDATE working_deck SET origin_deck_id = ?, origin_version = ?, display_name = ?, updated_at = now()
                 WHERE working_deck_id = ?
                """.trimIndent(),
            ).use {
                it.setObject(1, deckId)
                it.setInt(2, version)
                it.setString(3, name)
                it.setObject(4, workingId)
                it.executeUpdate()
            }
    }

    companion object {
        /** imported_deck.source_filename for a deck the Deck Builder put in Deck Depot: it came from no file. */
        const val SOURCE = "Deck Builder"

        /** The working deck's lines as a decklist the checks read: a line each, as an import numbers them. */
        fun parsed(lines: List<WorkingLine>): ParsedDeck =
            ParsedDeck.of(
                lines.mapIndexed { i, line ->
                    val printing =
                        line.setCode?.let { set -> "[$set" + (line.collectorNumber?.let { ":$it" } ?: "") + "]" }
                    DeckEntry(
                        quantity = line.quantity,
                        name = line.cardName,
                        setCode = line.setCode,
                        collectorNumber = line.collectorNumber,
                        sourceText = listOfNotNull(line.quantity.toString(), line.cardName, printing).joinToString(" "),
                        lineNumber = i + 1,
                        sideboard = line.sideboard,
                        commander = line.commander,
                    )
                },
            )
    }
}

/** The column's stops, as the import words a refusal of each kind. */
private fun refusedBy(
    stops: DeckStops,
    commander: Boolean,
): ImportResult.Rejected {
    val reasons = stops.reasons.map { it.text }
    return if (stops.notLegal) notLegal(reasons, commander) else notSupported(reasons)
}

/** The working deck's name as it is now; null when it was deleted since it was read. */
private fun lockedName(
    c: Connection,
    working: WorkingDeck,
): String? =
    c.prepareStatement("SELECT display_name FROM working_deck WHERE working_deck_id = ? FOR UPDATE").use {
        it.setObject(1, working.id)
        it.executeQuery().use { r -> if (r.next()) r.getString(1) else null }
    }

private fun depotCount(
    c: Connection,
    owner: UUID,
): Int =
    c.prepareStatement("SELECT count(*) FROM imported_deck WHERE owner_user_id = ?").use {
        it.setObject(1, owner)
        it.executeQuery().use { r -> if (r.next()) r.getInt(1) else 0 }
    }

/** This pick is [token]'s printing. */
private fun WorkingLine.names(token: DeckEntry) =
    cardName.equals(token.name, ignoreCase = true) && setCode.equals(token.setCode, ignoreCase = true) &&
        collectorNumber == token.collectorNumber

/** Takes the deck's token of [token]'s name out, unless it is that printing already. */
private fun dropOtherPicture(
    c: Connection,
    deckId: UUID,
    token: DeckEntry,
) = c
    .prepareStatement(
        """
        DELETE FROM deck_token WHERE deck_id = ? AND lower(token_name) = lower(?)
           AND (lower(set_code), collector_number) IS DISTINCT FROM (lower(?), ?)
        """.trimIndent(),
    ).use {
        it.setObject(1, deckId)
        it.setString(2, token.name)
        it.setString(3, token.setCode)
        it.setString(4, token.collectorNumber)
        it.executeUpdate()
    }

/** The deck's own token cards: name (lowercase) to line. */
private fun heldTokens(
    c: Connection,
    deckId: UUID,
): Map<String, Int> =
    c.prepareStatement("SELECT lower(token_name), line_number FROM deck_token WHERE deck_id = ?").use {
        it.setObject(1, deckId)
        it.executeQuery().use { r -> buildMap { while (r.next()) put(r.getString(1), r.getInt(2)) } }
    }
