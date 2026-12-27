package net.barnflix.proxic.deck.print

import java.awt.image.BufferedImage
import java.io.File
import java.util.UUID
import java.util.zip.Inflater
import javax.imageio.ImageIO
import kotlin.math.abs
import kotlin.test.AfterTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertTrue

/**
 * Spec 0279 (Phase 13 step 9; Decision 155) -- the proxy sheet measured from
 * the PDF file itself, as the Windows Deck Builder's renderer tests do
 * (its tests/test_printing_architecture.py, ported): the fixed Rakdos Goblins
 * deck of Canvas 81 gives 8 US Letter pages and 72 card places, each 180 x 252
 * points on the 3 x 3 grid with its 2.88-point gaps; both faces of Fell the
 * Profane; the two Goblin tokens apart, filling page 8 (4 and 3); unticking
 * the sideboard and the tokens gives 7 pages; a deck of 9 gives 1 page; no
 * picture is stretched. The pictures are drawn test cards (GIT-001 keeps
 * card artwork out of git), each a different colour so the file tells them
 * apart.
 */
class ProxyPdfTest {
    private val dir = File("build/test-proxy-pdf/" + UUID.randomUUID()).apply { mkdirs() }

    @AfterTest
    fun stop() {
        dir.deleteRecursively()
    }

    /** A drawn card picture: Scryfall's PNG size, see-through rounded corners, one colour. */
    private fun drawn(
        name: String,
        colour: Int,
        width: Int = 745,
        height: Int = 1040,
    ): File {
        val image = BufferedImage(width, height, BufferedImage.TYPE_INT_ARGB)
        for (y in 0 until height) {
            for (x in 0 until width) {
                val corner = (x < 20 || x >= width - 20) && (y < 20 || y >= height - 20)
                image.setRGB(x, y, if (corner) 0 else (0xFF shl 24) or colour or ((x * 7 + y) and 0x3F))
            }
        }
        return File(dir, "$name.png").also { ImageIO.write(image, "png", it) }
    }

    private var colour = 0x102030

    private fun item(
        name: String,
        copies: Int,
        faces: Int = 1,
    ): PrintItem {
        val id = UUID.nameUUIDFromBytes(name.toByteArray())
        val names = name.split(" // ")
        return PrintItem(
            name,
            copies,
            (0 until faces).map { f ->
                colour += 0x0A0B0C
                PrintFace(id, f, drawn("$id-$f", colour and 0xFFFFC0).path, names.getOrElse(f) { names[0] })
            },
        )
    }

    /** Canvas 81's Rakdos Goblins: 60 cards (Fell the Profane's two faces), a sideboard of 3, two different Goblins. */
    private fun rakdos(): PrintPlan {
        val main =
            listOf(
                item("Goblin Bushwhacker", 4),
                item("Goblin Guide", 4),
                item("Mogg Fanatic", 4),
                item("Goblin Chieftain", 4),
                item("Goblin Warchief", 4),
                item("Goblin Ringleader", 4),
                item("Krenko, Mob Boss", 2),
                item("Lightning Bolt", 4),
                item("Thoughtseize", 4),
                item("Terminate", 2),
                item("Kolaghan's Command", 2),
                item("Fell the Profane // Fell Mire", 2, faces = 2),
                item("Blood Crypt", 4),
                item("Dragonskull Summit", 4),
                item("Mountain", 10),
                item("Swamp", 2),
            )
        val side = listOf(item("Smash to Smithereens", 2), item("Goblin Rabblemaster", 1))
        val goblins =
            listOf(
                item("Goblin", 1).copy(makers = "Krenko, Mob Boss"),
                item("Goblin", 1).let { it.copy(faces = listOf(it.faces[0].copy(printingId = UUID.randomUUID()))) },
            )
        // The second Goblin is another printing (another look): its own picture.
        val second = goblins[1].faces[0]
        val secondPicture = drawn("${second.printingId}-0", 0x30A040)
        return PrintPlan(
            main,
            side,
            listOf(goblins[0], goblins[1].copy(faces = listOf(second.copy(png = secondPicture.path)))),
            emptyList(),
            emptyList(),
        )
    }

    private fun write(
        plan: PrintPlan,
        layout: SheetLayout,
        name: String = "sheet",
    ): Sheet {
        val out = File(dir, "$name.pdf")
        ProxyPdf.write(
            plan.proxies(layout).map { ProxyPdf.Proxy(File(it.png), it.name) },
            out,
            "Rakdos Goblins proxies",
        )
        return Sheet.read(out)
    }

    @Test
    fun `the Rakdos Goblins sheet is 8 US Letter pages of 72 real-size cards on the grid`() {
        val plan = rakdos()
        val layout = plan.layout(withMain = true, withSide = true, withBrought = true)
        assertEquals(listOf(4, 3), layout.tokens, "one of each Goblin, then the last page's 5 places dealt in turn")
        assertEquals(List(6) { listOf(9, 0, 0) } + listOf(listOf(8, 1, 0), listOf(0, 2, 7)), layout.pages)
        val sheet = write(plan, layout)

        assertEquals(8, sheet.pages.size)
        assertTrue(sheet.pages.all { it.mediaBox == listOf(0.0, 0.0, 612.0, 792.0) }, "US Letter")
        assertEquals(72, sheet.pages.sumOf { it.borders.size })
        // Each place's border: 180 x 252 points, rounded by 8.64; the grid centred with 2.88-point gaps.
        val xs = listOf(33.12, 216.0, 398.88)
        val ys = listOf(524.88, 270.0, 15.12)
        for (page in sheet.pages) {
            page.borders.forEachIndexed { slot, b ->
                near(xs[slot % 3], b.x, "x of place $slot")
                near(ys[slot / 3], b.y, "y of place $slot")
                near(180.0, b.w, "width")
                near(252.0, b.h, "height")
                near(8.64, b.radius, "corner")
                near(0.2, b.line, "hairline")
            }
        }
        near(216.0 - (33.12 + 180), 2.88, "the cutting gap")
        // Every picture whole and not stretched: drawn at its own shape, inside its place.
        for (page in sheet.pages) {
            page.drawn.forEachIndexed { slot, d ->
                val image = sheet.images.getValue(d.image)
                near(image.first.toDouble() / image.second, d.w / d.h, "picture shape")
                assertTrue(d.w <= 180.0001 && d.h <= 252.0001)
                near(xs[slot % 3] + (180 - d.w) / 2, d.x, "centred")
            }
        }
        // 21 pictures, each written once: 16 main-deck cards, Fell Mire's back, 2 sideboard cards, 2 Goblins.
        assertEquals(21, sheet.images.size)
        val fell = plan.main.single { it.name.startsWith("Fell") }
        assertEquals(2, fell.faces.size)
        assertEquals(
            4,
            sheet.pages.flatMap { it.drawn }.count { d ->
                sheet.pathOf(d.image) in fell.faces.map { it.png }
            },
        )
        val page8 =
            sheet.pages[7]
                .drawn
                .drop(2)
                .map { sheet.pathOf(it.image) }
        assertEquals(
            listOf(plan.brought[0].faces[0].png).let {
                it + it + it + it
            } + List(3) { plan.brought[1].faces[0].png },
            page8,
        )
        assertTrue(sheet.title.contains("Rakdos Goblins proxies"))
    }

    @Test
    fun `unticking the sideboard and the tokens gives 7 pages, and a deck of 9 one page`() {
        val plan = rakdos()
        val seven = write(plan, plan.layout(withMain = true, withSide = false, withBrought = false), "seven")
        assertEquals(7, seven.pages.size)
        assertEquals(62, seven.pages.sumOf { it.borders.size })
        val nine =
            PrintPlan(
                listOf(item("Lightning Bolt", 4), item("Mountain", 5)),
                emptyList(),
                emptyList(),
                emptyList(),
                emptyList(),
            )
        val one = write(nine, nine.layout(withMain = true, withSide = true, withBrought = true), "nine")
        assertEquals(1, one.pages.size)
        assertEquals(
            9,
            one.pages
                .single()
                .borders.size,
        )
        assertEquals(0, ProxyPdf.pages(0))
        assertEquals(1, ProxyPdf.pages(9))
        assertEquals(2, ProxyPdf.pages(10))
    }

    @Test
    fun `brought things fill the last page only, and a full deck still gets one of each`() {
        // 9 cards fill the page: the two tokens get one each, on a page of their own.
        assertEquals(listOf(1, 1), ProxySheet.layout(9, 0, listOf(1, 1), true, true, true).tokens)
        // A Role sheet (two faces) fits only where two places are left; single tokens take the rest in turn.
        assertEquals(listOf(4, 2), ProxySheet.layout(1, 0, listOf(1, 2), true, true, true).tokens)
        assertEquals(listOf(listOf(1, 0, 8)), ProxySheet.layout(1, 0, listOf(1, 2), true, true, true).pages)
        // Nothing ticked: nothing printed.
        assertEquals(emptyList(), ProxySheet.layout(60, 3, listOf(1), false, false, false).pages)
    }

    @Test
    fun `a sideways picture keeps its shape, and a stopped sheet leaves nothing behind`() {
        val wide = drawn("wide", 0x804020, width = 1040, height = 745)
        val sheet =
            File(dir, "wide.pdf").let {
                ProxyPdf.write(listOf(ProxyPdf.Proxy(wide, "Wide")), it, "Wide")
                Sheet.read(it)
            }
        val d =
            sheet.pages
                .single()
                .drawn
                .single()
        near(180.0, d.w, "as wide as the card")
        near(180.0 * 745 / 1040, d.h, "its own height")
        near(524.88 + (252 - d.h) / 2, d.y, "centred in its place")

        val out = File(dir, "stopped.pdf")
        var asked = 0
        assertFailsWith<ProxyPdf.Stopped> {
            ProxyPdf.write(List(20) { ProxyPdf.Proxy(wide, "Wide") }, out, "Wide", stop = { ++asked > 12 })
        }
        assertFalse(out.exists())
        assertEquals(listOf("wide.pdf", "wide.png"), dir.list()!!.sorted(), "no partial file is left")
    }

    @Test
    fun `see-through corners land on white and every other pixel is kept`() {
        val rows = mutableListOf<ByteArray>()
        // One row: a see-through pixel, a half see-through red, an opaque colour.
        ProxyPdfRows.filtered(intArrayOf(0x00000000, 0x80FF0000.toInt(), 0xFF123456.toInt()), 3, 1) {
            rows +=
                it.copyOf()
        }
        val row = unfilter(rows.single(), 9)
        assertEquals(listOf(255, 255, 255, 255, 127, 127, 0x12, 0x34, 0x56), row.map { it.toInt() and 0xFF })
    }

    companion object {
        /** A first row's PNG filter undone (the row above counts as zero). */
        fun unfilter(
            row: ByteArray,
            stride: Int,
        ): ByteArray {
            val out = ByteArray(stride)
            for (i in 0 until stride) {
                val x = row[i + 1].toInt() and 0xFF
                val a = if (i >= 3) out[i - 3].toInt() and 0xFF else 0
                val predicted =
                    when (row[0].toInt()) {
                        0, 2 -> 0
                        1, 4 -> a
                        else -> a / 2
                    }
                out[i] = (x + predicted).toByte()
            }
            return out
        }
    }

    private fun near(
        expected: Double,
        actual: Double,
        what: String,
    ) = assertTrue(abs(expected - actual) < 0.01, "$what: expected $expected, was $actual")
}

/** What the tests read back from a PDF file: its pages' boxes, borders and pictures. */
internal class Sheet(
    val pages: List<Page>,
    /** Image object number to its width and height. */
    val images: Map<Int, Pair<Int, Int>>,
    val title: String,
    private val sources: Lazy<Map<Int, String>>,
) {
    class Border(
        val x: Double,
        val y: Double,
        val w: Double,
        val h: Double,
        val radius: Double,
        val line: Double,
    )

    class Drawn(
        val image: Int,
        val x: Double,
        val y: Double,
        val w: Double,
        val h: Double,
    )

    class Page(
        val mediaBox: List<Double>,
        val borders: List<Border>,
        val drawn: List<Drawn>,
    )

    /** The test picture an image came from, matched by its decoded pixels. */
    fun pathOf(image: Int): String = sources.value.getValue(image)

    companion object {
        private val OBJECT = Regex("(\\d+) 0 obj\\n(.*?)endobj", RegexOption.DOT_MATCHES_ALL)

        fun read(file: File): Sheet {
            val text = String(file.readBytes(), Charsets.ISO_8859_1)
            assertTrue(text.startsWith("%PDF-"))
            assertTrue(text.trimEnd().endsWith("%%EOF"))
            val objects = OBJECT.findAll(text).associate { it.groupValues[1].toInt() to it.groupValues[2] }

            fun stream(body: String): String {
                val length = Regex("/Length (\\d+)").find(body)!!.groupValues[1].toInt()
                val start = body.indexOf("stream\n") + "stream\n".length
                return body.substring(start, start + length)
            }
            val images =
                objects
                    .filterValues { "/Subtype /Image" in it }
                    .mapValues { (_, body) ->
                        Regex("/Width (\\d+)").find(body)!!.groupValues[1].toInt() to
                            Regex("/Height (\\d+)").find(body)!!.groupValues[1].toInt()
                    }
            val kids =
                Regex("/Kids \\[([^]]*)]")
                    .find(objects.getValue(2))!!
                    .groupValues[1]
                    .split(" 0 R")
                    .mapNotNull { it.trim().toIntOrNull() }
            val pages =
                kids.map { number ->
                    val body = objects.getValue(number)
                    val box =
                        Regex(
                            "/MediaBox \\[([^]]*)]",
                        ).find(body)!!.groupValues[1].trim().split(" ").map { it.toDouble() }
                    val content =
                        stream(objects.getValue(Regex("/Contents (\\d+) 0 R").find(body)!!.groupValues[1].toInt()))
                    val drawn =
                        Regex("q (\\S+) 0 0 (\\S+) (\\S+) (\\S+) cm /Im(\\d+) Do Q").findAll(content).map { m ->
                            val n = m.groupValues.drop(1).map { it.toDouble() }
                            Drawn(n[4].toInt(), n[2], n[3], n[0], n[1])
                        }
                    val borders =
                        Regex("q 0 0 0 RG (\\S+) w (.*?) S Q").findAll(content).map { m ->
                            // The path's numbers are its points, x then y: m, l and c take only points.
                            val points = m.groupValues[2].split(" ").mapNotNull { it.toDoubleOrNull() }
                            val xs = points.filterIndexed { i, _ -> i % 2 == 0 }
                            val ys = points.filterIndexed { i, _ -> i % 2 == 1 }
                            val left = xs.min()
                            val bottom = ys.min()
                            Border(
                                left,
                                bottom,
                                xs.max() - left,
                                ys.max() - bottom,
                                xs[0] - left,
                                m.groupValues[1].toDouble(),
                            )
                        }
                    Page(box, borders.toList(), drawn.toList())
                }
            val title =
                Regex("/Title <FEFF([0-9A-F]*)>")
                    .find(text)!!
                    .groupValues[1]
                    .chunked(2)
                    .map {
                        it.toInt(16).toByte()
                    }.toByteArray()
                    .let {
                        String(it, Charsets.UTF_16BE)
                    }
            val sources =
                lazy {
                    images.keys.associateWith { number ->
                        sourceOf(stream(objects.getValue(number)), images.getValue(number), file.parentFile)
                    }
                }
            return Sheet(pages, images, title, sources)
        }

        /** Which drawn test picture (a PNG beside the PDF) an image's first pixels match. */
        private fun sourceOf(
            data: String,
            size: Pair<Int, Int>,
            folder: File,
        ): String {
            val inflater = Inflater()
            inflater.setInput(data.toByteArray(Charsets.ISO_8859_1))
            val row = ByteArray(1 + size.first * 3)
            val got = inflater.inflate(row)
            inflater.end()
            check(got == row.size)
            // Row 0 (the row above it counts as zero), its filter undone, at column 30 (past the see-through corner).
            val pixels = ProxyPdfTest.unfilter(row, size.first * 3)

            fun pixel(column: Int) = (0..2).fold(0) { v, c -> (v shl 8) or (pixels[column * 3 + c].toInt() and 0xFF) }
            val column = minOf(30, size.first - 1)
            val wanted = pixel(column)
            return folder
                .listFiles { f -> f.extension == "png" }!!
                .first { f ->
                    val image = ImageIO.read(f)
                    image.width == size.first && image.height == size.second &&
                        (image.getRGB(column, 0) and 0xFFFFFF) == wanted
                }.path
        }
    }
}
