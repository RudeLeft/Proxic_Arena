package net.barnflix.proxic.deck.print

import kotlinx.serialization.Serializable
import net.barnflix.proxic.cards.PictureCopyStore
import net.barnflix.proxic.deck.builder.BroughtCards
import net.barnflix.proxic.deck.builder.BuilderCards
import net.barnflix.proxic.deck.builder.CheckCards
import net.barnflix.proxic.deck.builder.CheckRow
import net.barnflix.proxic.deck.builder.WorkingLine
import net.barnflix.proxic.deck.frontFaceOf
import java.util.Locale
import java.util.UUID
import javax.sql.DataSource

// Spec 0279 (Phase 13 step 9; Decisions 140 Q10, 141 Q4/Q6, 155) -- what a
// deck's proxy sheet holds: every main-deck copy, then the sideboard, each
// face with its own picture its own proxy (PRN-005, the Windows app's
// service.py expand_faces), then what the deck brings (its tokens, apart by
// look, and Role sheets): one of each, then the last page's empty places
// filled with more of them in turn, never a page more (Q3 B). A printing with
// no picture is never printed (Decision 141): its card waits for a pick, or,
// with no pictured printing at all, is left out and named.

/** A picture to print: one face of a printing, its PNG address (with Scryfall's date), and its face's name. */
data class PrintFace(
    val printingId: UUID,
    val face: Int,
    val png: String,
    val name: String,
)

/** A card or a brought thing to print: its faces (each its own proxy) and how many copies. */
data class PrintItem(
    val name: String,
    val copies: Int,
    val faces: List<PrintFace>,
    /** A brought thing's: the cards that make it, named. */
    val makers: String = "",
)

/** One set of ticks' sheet: each page's places by part (main deck, sideboard, brought), each brought thing's copies. */
@Serializable
data class SheetLayout(
    val main: Boolean,
    val side: Boolean,
    val brought: Boolean,
    val pages: List<List<Int>>,
    val tokens: List<Int>,
)

@Serializable
data class PrintCount(
    val name: String,
    val copies: Int,
)

@Serializable
data class PrintBroughtView(
    val name: String,
    /** The cards that make it, named. */
    val makers: String,
    val faces: Int,
)

/** A deck line whose printing has no picture (Decision 141 Q6). */
@Serializable
data class NoPictureView(
    val cardName: String,
    val setCode: String? = null,
    val collectorNumber: String? = null,
    val copies: Int,
    /** Some printing of the card has a picture to pick; false: it is left out of this PDF. */
    val canPick: Boolean,
)

@Serializable
data class LeftOutView(
    val name: String,
    val why: String,
)

/** The print window's reading of a deck (Q2 A). */
@Serializable
data class PrintPlanView(
    val deckName: String,
    val mainCards: Int,
    val mainProxies: Int,
    val twoFaced: List<PrintCount>,
    val sideProxies: Int,
    val sideCards: List<PrintCount>,
    val brought: List<PrintBroughtView>,
    val noPicture: List<NoPictureView>,
    val leftOut: List<LeftOutView>,
    /** All eight sets of ticks. */
    val layouts: List<SheetLayout>,
)

/** A deck read for printing. */
class PrintPlan(
    val main: List<PrintItem>,
    val side: List<PrintItem>,
    val brought: List<PrintItem>,
    val noPicture: List<NoPictureView>,
    val leftOut: List<LeftOutView>,
) {
    /** A block is left: a printing with no picture whose card has one to pick. Make the PDF waits. */
    val waitsForPick: Boolean get() = noPicture.any { it.canPick }

    fun layout(
        withMain: Boolean,
        withSide: Boolean,
        withBrought: Boolean,
    ): SheetLayout =
        ProxySheet.layout(
            proxiesOf(main),
            proxiesOf(side),
            brought.map { it.faces.size },
            withMain,
            withSide,
            withBrought,
        )

    /** One set of ticks' proxies in the sheet's order: main deck, sideboard, brought (each one's copies together). */
    fun proxies(layout: SheetLayout): List<PrintFace> {
        fun copies(items: List<PrintItem>) = items.flatMap { item -> List(item.copies) { item.faces }.flatten() }
        return (if (layout.main) copies(main) else emptyList()) +
            (if (layout.side) copies(side) else emptyList()) +
            brought.flatMapIndexed { i, item -> List(layout.tokens.getOrElse(i) { 0 }) { item.faces }.flatten() }
    }

    fun view(deckName: String): PrintPlanView =
        PrintPlanView(
            deckName = deckName,
            mainCards = main.sumOf { it.copies },
            mainProxies = proxiesOf(main),
            twoFaced = counted(main.filter { it.faces.size > 1 }),
            sideProxies = proxiesOf(side),
            sideCards = counted(side),
            brought = brought.map { PrintBroughtView(it.name, it.makers, it.faces.size) },
            noPicture = noPicture,
            leftOut = leftOut,
            layouts = TICKS.map { (m, s, b) -> layout(m, s, b) },
        )

    private companion object {
        val TICKS =
            listOf(true, false).flatMap { m ->
                listOf(true, false).flatMap { s -> listOf(true, false).map { b -> Triple(m, s, b) } }
            }

        fun proxiesOf(items: List<PrintItem>) = items.sumOf { it.copies * it.faces.size }

        fun counted(items: List<PrintItem>): List<PrintCount> =
            items
                .groupBy { it.name.lowercase(Locale.ROOT) }
                .values
                .map { same -> PrintCount(same.first().name, same.sumOf { it.copies }) }
    }
}

object ProxySheet {
    /**
     * The pages one set of ticks makes from [main] and [side] proxies and
     * the brought things' face counts [brought]: one of each brought thing,
     * then the empty places left on the cards' last page dealt to them in
     * turn while one fits (Q3 B: never a page more).
     */
    @Suppress("LongParameterList") // the three parts' counts and their three ticks
    fun layout(
        main: Int,
        side: Int,
        brought: List<Int>,
        withMain: Boolean,
        withSide: Boolean,
        withBrought: Boolean,
    ): SheetLayout {
        val m = if (withMain) main else 0
        val s = if (withSide) side else 0
        val counts = IntArray(brought.size) { if (withBrought) 1 else 0 }
        if (withBrought && brought.isNotEmpty()) {
            // The cards' last page's empty places, less one of each: a deck that fills its page gets one of each only.
            var empty = (ProxyPdf.PER_PAGE - (m + s) % ProxyPdf.PER_PAGE) % ProxyPdf.PER_PAGE - brought.sum()
            var i = 0
            var misses = 0
            while (empty > 0 && misses < brought.size) {
                if (brought[i] in 1..empty) {
                    counts[i]++
                    empty -= brought[i]
                    misses = 0
                } else {
                    misses++
                }
                i = (i + 1) % brought.size
            }
        }
        val parts = List(m) { 0 } + List(s) { 1 } + brought.indices.flatMap { i -> List(counts[i] * brought[i]) { 2 } }
        val pages = parts.chunked(ProxyPdf.PER_PAGE).map { page -> (0..2).map { part -> page.count { it == part } } }
        return SheetLayout(withMain, withSide, withBrought, pages, counts.toList())
    }
}

/** Reads a deck's lines for printing, from the card list (search and deck building only, CARD-001). */
internal class PrintCards(
    private val dataSource: DataSource,
) {
    private val cards = CheckCards(dataSource)
    private val builder = BuilderCards(dataSource)

    fun plan(lines: List<WorkingLine>): PrintPlan {
        val rows = cards.forLines(lines)
        val known = builder.pictureOnAnyPrinting(lines.map { it.cardName })
        val brought = BroughtCards.printed(rows.filterNotNull(), cards)
        val faces = facesOf(rows.filterNotNull().filter { it.hasPicture } + brought.mapNotNull { it.printing })
        val main = mutableListOf<PrintItem>()
        val side = mutableListOf<PrintItem>()
        val noPicture = mutableListOf<NoPictureView>()
        val leftOut = mutableListOf<LeftOutView>()
        lines.forEachIndexed { i, line ->
            val row = rows[i]
            val name = frontFaceOf(line.cardName)
            when {
                row == null -> {
                    leftOut += LeftOutView(name, "Arena's card list doesn't have it")
                }

                !row.hasPicture -> {
                    val canPick = known[BuilderCards.front(name)] == true
                    noPicture +=
                        NoPictureView(name, row.setCode.uppercase(Locale.ROOT), row.number, line.quantity, canPick)
                    if (canPick) {
                        // Counted as it will print once a printing is picked: one proxy a copy.
                        val stand = PrintFace(row.id, 0, "", name)
                        (if (line.sideboard) side else main) += PrintItem(row.name, line.quantity, listOf(stand))
                    } else {
                        leftOut += LeftOutView(name, "no printing of it has a picture yet")
                    }
                }

                else -> {
                    (if (line.sideboard) side else main) += PrintItem(row.name, line.quantity, faces[row.id].orEmpty())
                }
            }
        }
        val things =
            brought.mapNotNull { thing ->
                val picture = thing.printing?.takeIf { it.hasPicture }?.let { faces[it.id] }
                if (picture.isNullOrEmpty()) {
                    leftOut += LeftOutView(thing.name, "no picture yet")
                    null
                } else {
                    PrintItem(thing.name, 1, picture, thing.why)
                }
            }
        return PrintPlan(main, side, things, noPicture, leftOut)
    }

    /** Each printing's faces with their own pictures (the Windows app's face_image_urls), by printing. */
    private fun facesOf(rows: List<CheckRow>): Map<UUID, List<PrintFace>> {
        val byId = rows.associateBy { it.id }
        if (byId.isEmpty()) return emptyMap()
        return dataSource.connection.use { c ->
            c
                .prepareStatement(
                    "SELECT id, image_png, image_art_crop, card_faces::text FROM card_printing WHERE id = ANY (?)",
                ).use { s ->
                    s.setArray(1, c.createArrayOf("uuid", byId.keys.toTypedArray()))
                    s.executeQuery().use { r ->
                        buildMap {
                            while (r.next()) {
                                val id = r.getObject(1) as UUID
                                val png = r.getString(2) ?: continue
                                val names =
                                    byId
                                        .getValue(id)
                                        .name
                                        .split(" // ")
                                        .map { it.trim() }
                                val sources = PictureCopyStore.facesOf(png, r.getString(3), r.getString(4) ?: "[]")
                                put(
                                    id,
                                    sources.map { f ->
                                        PrintFace(id, f.face, f.png, names.getOrElse(f.face) { names[0] })
                                    },
                                )
                            }
                        }
                    }
                }
        }
    }
}
