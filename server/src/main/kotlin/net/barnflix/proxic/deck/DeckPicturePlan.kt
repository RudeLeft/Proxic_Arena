package net.barnflix.proxic.deck

import net.barnflix.proxic.cards.CardLookup
import net.barnflix.proxic.cards.FoundPrinting
import net.barnflix.proxic.cards.PictureCopy
import net.barnflix.proxic.deck.PicturePlace.Kind
import java.util.Locale
import java.util.UUID
import javax.sql.DataSource

// Spec 0289 (Decision 141 Q5) -- what replacing one deck's pictures comes to:
// each picture the deck wears and the picture copy's own for it. A line with
// no printing, or a printing the card list doesn't have, keeps its picture; a
// printing Scryfall has no picture for is swapped by the decklist rule.

/** A line's picture-less printing and the one it becomes. */
internal data class PictureSwap(
    val was: WorkingLine,
    val into: FoundPrinting,
)

internal class DeckPicturePlan(
    /** The deck as read. */
    val rows: Map<PicturePlace, PictureRow>,
    /** The places whose picture changes, with the new one; null: still to be copied (a check fetches nothing). */
    val changes: Map<PicturePlace, StoredArt?>,
    val swaps: List<PictureSwap>,
    private val keptUnnamed: List<String>,
    private val keptUnlisted: List<String>,
    private val keptNoPicture: List<String>,
) {
    private val swapped = swaps.map { DeckPictureRows.nameKey(it.was.cardName) }.toSet()

    /** The pictures of the deck: a line's, a face's, a token's; an art crop is part of its card's. */
    val pictures = rows.keys.count { it.kind != Kind.CROP }

    val replaced =
        rows.entries.count { (place, row) ->
            place.kind != Kind.CROP &&
                (
                    place in changes ||
                        (place.kind == Kind.ENTRY && DeckPictureRows.nameKey(row.line!!.cardName) in swapped)
                )
        }

    /** What the administrator is told about the deck, a sentence each. */
    fun notes(done: Boolean): List<String> {
        val swapNotes =
            swaps.map { swap ->
                val name = swap.was.cardName
                val sameSet = swap.into.set.equals(swap.was.setCode, ignoreCase = true)
                val why = if (sameSet) "a printing in the same set" else "the newest English printing"
                "$name (${swap.was.setCode?.uppercase(Locale.ROOT)} ${swap.was.collectorNumber}) has no picture. " +
                    "It ${if (done) "became" else "becomes"} $name (${swap.into.set.uppercase(Locale.ROOT)} " +
                    "${swap.into.number}), $why that has one."
            }
        val keptNotes =
            listOfNotNull(
                kept(keptUnnamed, done, "this deck names no printing for"),
                kept(keptUnlisted, done, "Scryfall's card list doesn't have the printing this deck names for"),
                kept(keptNoPicture, done, "Scryfall has no picture for any printing of"),
            )
        val sharp = "Its pictures are already the sharp ones.".takeIf { replaced == 0 && keptNotes.isEmpty() }
        return swapNotes + keptNotes + listOfNotNull(sharp)
    }

    private fun kept(
        names: List<String>,
        done: Boolean,
        why: String,
    ): String? {
        if (names.isEmpty()) return null
        val one = names.size == 1
        val keep =
            when {
                done -> if (one) "1 card kept the picture it had" else "${names.size} cards kept the pictures they had"
                one -> "1 card keeps the picture it has now"
                else -> "${names.size} cards keep the pictures they have now"
            }
        return "$keep, because $why ${if (one) "it" else "them"}: ${names.joinToString()}."
    }
}

internal class DeckPicturePlanner(
    private val dataSource: DataSource,
    private val copy: PictureCopy?,
    private val turn: TurnedPicture?,
) {
    private val cards = BuilderCards(dataSource)
    private val checks = CheckCards(dataSource)
    private val lookup = CardLookup(dataSource)

    /** [deckId]'s plan; [fetch]: a picture not copied yet is fetched and a Role's turned one made. */
    fun plan(
        deckId: UUID,
        fetch: Boolean,
    ): DeckPicturePlan {
        val rows = dataSource.connection.use { DeckPictureRows.read(it, deckId) }
        return Reading(rows, fetch).plan()
    }

    /** The picture found for a place: [picture] null is one still to be copied. */
    private class Found(
        val picture: StoredArt?,
    )

    private inner class Reading(
        private val rows: Map<PicturePlace, PictureRow>,
        private val fetch: Boolean,
    ) {
        private val lines = rows.filterKeys { it.kind == Kind.ENTRY }
        private val tokens = rows.filterKeys { it.kind == Kind.TOKEN }
        private val brought =
            BroughtCards.of(
                checks.forLines(lines.values.map { working(it.line!!) }).filterNotNull(),
                checks,
            )
        private val printings =
            printingsAt(
                (lines.values + tokens.values).mapNotNull { placeOf(it.line!!) } +
                    brought.mapNotNull { it.printing }.map { it.setCode.lowercase(Locale.ROOT) to it.number },
                fetch,
            )
        private val changes = LinkedHashMap<PicturePlace, StoredArt?>()
        private val swaps = mutableListOf<PictureSwap>()
        private val unnamed = mutableListOf<String>()
        private val unlisted = mutableListOf<String>()
        private val noPicture = mutableListOf<String>()

        /** Back faces, meld results and Specialize faces, and their art crops, by the name each is filed under. */
        private val faces = HashMap<String, Pair<Found, StoredArt?>>()

        /** Back faces of lines that keep their picture or are swapped: said once, with their line. */
        private val saidFaces = mutableSetOf<String>()

        fun plan(): DeckPicturePlan {
            for ((place, row) in lines) line(place, row)
            for ((place, row) in tokens) token(place, row)
            for (item in brought) {
                if (item.kind != BroughtKind.MELD && item.kind != BroughtKind.SPECIALIZE) continue
                val printing =
                    item.printing?.let { printings[it.setCode.lowercase(Locale.ROOT) to it.number] } ?: continue
                val name = DeckPictureRows.nameKey(item.name.substringBefore(" // "))
                face(printing, 0)?.let { faces.putIfAbsent(name, it to printing.faces[0]?.crop) }
            }
            for ((place, row) in rows.filterKeys { it.kind == Kind.FACE }) {
                val found = faces[place.key]
                when {
                    found != null -> change(place, row, found.first)
                    place.key !in saidFaces -> unlisted += place.key.replaceFirstChar { it.titlecase(Locale.ROOT) }
                }
            }
            for ((place, row) in rows.filterKeys { it.kind == Kind.CROP }) {
                faces[place.key]?.second?.let { change(place, row, Found(it)) }
            }
            return DeckPicturePlan(
                rows,
                changes,
                swaps.distinct(),
                unnamed.distinct(),
                unlisted.distinct(),
                noPicture.distinct(),
            )
        }

        private fun line(
            place: PicturePlace,
            row: PictureRow,
        ) {
            val line = row.line!!
            val front = line.cardName.substringBefore(" // ").trim()
            val at = placeOf(line)
            val printing =
                at?.let { printings[it] }?.takeIf {
                    BuilderCards.front(
                        it.name,
                    ) == BuilderCards.front(front)
                }
            if (printing?.hasPicture != true) line.backFace?.let { saidFaces += DeckPictureRows.nameKey(it) }
            if (at == null) {
                unnamed += front
            } else if (printing == null) {
                unlisted += front
            } else if (!printing.hasPicture) {
                val into = dataSource.connection.use { c -> with(lookup) { c.withPicture(printing.name, at.first) } }
                if (into == null) noPicture += front else swaps += PictureSwap(working(line), into)
            } else {
                face(printing, 0)?.let { change(place, row, it) }
                val key = printingKey(front, at.first, at.second)
                printing.faces[0]?.crop?.let { crop ->
                    for (name in listOf(key, DeckPictureRows.nameKey(front))) {
                        val cropPlace = PicturePlace(Kind.CROP, name)
                        val held = rows[cropPlace]
                        // The printing's own crop is always kept; one by name alone only where the deck has it.
                        if ((held != null || name == key) && cropPlace !in changes) {
                            change(cropPlace, held ?: PictureRow(null), Found(crop))
                        }
                    }
                }
                line.backFace?.let { back ->
                    face(printing, 1)?.let {
                        faces.putIfAbsent(DeckPictureRows.nameKey(back), it to printing.faces[1]?.crop)
                    }
                }
            }
        }

        private fun token(
            place: PicturePlace,
            row: PictureRow,
        ) {
            val line = row.line!!
            val name = line.cardName.trim()
            val printing = placeOf(line)?.let { printings[it] }
            val names =
                printing
                    ?.name
                    ?.split(" // ")
                    ?.map(DeckPictureRows::nameKey)
                    .orEmpty()
            val face = names.indexOf(DeckPictureRows.nameKey(name.substringBefore(" // ")))
            when {
                placeOf(line) == null -> {
                    unnamed += name
                }

                printing == null || face < 0 || !printing.hasPicture -> {
                    unlisted += name
                }

                else -> {
                    val own = face(printing, face)
                    val found = own ?: printing.faces[0]?.let { Found(if (fetch) turn?.of(it.full) else null) }
                    if (found != null && (found.picture != null || !fetch)) change(place, row, found)
                }
            }
        }

        private fun change(
            place: PicturePlace,
            row: PictureRow,
            found: Found,
        ) {
            if (found.picture == null || found.picture.sha256 != row.sha) changes[place] = found.picture
        }
    }

    /** A printing's face: its copied picture, or still to be copied; null when the printing has no such face. */
    private fun face(
        printing: BuilderPrinting,
        face: Int,
    ): Found? {
        printing.faces[face]?.let { return Found(it.full) }
        return if (printing.hasPicture && printing.faces.isEmpty()) Found(null) else null
    }

    private fun printingsAt(
        places: List<Pair<String, String>>,
        fetch: Boolean,
    ): Map<Pair<String, String>, BuilderPrinting> {
        val found = cards.printingsAt(places.toSet())
        val missing = found.values.filter { it.hasPicture && it.faces.isEmpty() }
        if (!fetch || copy == null || missing.isEmpty()) return found
        missing.forEach { copy.look(it.printingId, 0) }
        return cards.printingsAt(places.toSet())
    }

    private companion object {
        fun placeOf(line: LinePrinting): Pair<String, String>? =
            line.set?.let { set -> line.number?.let { set.lowercase(Locale.ROOT) to it } }

        fun working(line: LinePrinting) = WorkingLine(1, line.cardName, line.set, line.number)
    }
}
