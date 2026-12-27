package net.barnflix.proxic.deck.print

import java.io.BufferedOutputStream
import java.io.File
import java.io.IOException
import java.io.OutputStream
import java.nio.file.Files
import java.nio.file.StandardCopyOption
import java.util.Locale
import java.util.zip.Deflater
import java.util.zip.DeflaterOutputStream
import javax.imageio.ImageIO
import kotlin.math.abs

// Spec 0279 (Phase 13 step 9; Decision 155) -- the proxy sheet's PDF, by the
// Windows Deck Builder's print rules (its printing/renderer.py, PRN-001 to
// PRN-003, ported): US Letter, cards 2.5 x 3.5 in, a 3 x 3 grid of nine a page
// centred on it, a 0.04 in cutting gap, rounded hairline borders, and each
// picture whole and never stretched (its own shape kept inside the card's
// place). No PDF library (no software downloads): the little a proxy sheet
// needs is written here -- pages, each picture once as an image (its decoded
// pixels, see-through corners on the page's white, PNG row filters and Flate,
// so nothing is lost), and rounded rectangles. Written to a `.part` file and
// renamed when whole: a cancelled or failed sheet leaves nothing (PRN-003).

object ProxyPdf {
    const val INCH = 72.0
    const val CARD_W = 2.5 * INCH
    const val CARD_H = 3.5 * INCH
    const val PAGE_W = 8.5 * INCH
    const val PAGE_H = 11.0 * INCH
    const val COLS = 3
    const val ROWS = 3
    const val PER_PAGE = COLS * ROWS

    /** A small gap so a cutter tells neighbouring cards apart, keeping nine full-size cards on the page. */
    const val GAP = 0.04 * INCH
    const val CORNER = 0.12 * INCH
    const val BORDER = 0.20

    const val GRID_W = COLS * CARD_W + (COLS - 1) * GAP
    const val GRID_H = ROWS * CARD_H + (ROWS - 1) * GAP
    const val MARGIN_X = (PAGE_W - GRID_W) / 2.0
    const val MARGIN_Y = (PAGE_H - GRID_H) / 2.0

    /** The sheets [cards] proxies take. */
    fun pages(cards: Int): Int = (cards.coerceAtLeast(0) + PER_PAGE - 1) / PER_PAGE

    /** Place [slot] (0 to 8, left to right from the top row): its lower-left corner, as PDF counts up from the foot. */
    fun corner(slot: Int): Pair<Double, Double> {
        val column = slot % COLS
        val row = slot / COLS
        return MARGIN_X + column * (CARD_W + GAP) to PAGE_H - MARGIN_Y - (row + 1) * CARD_H - row * GAP
    }

    /** One proxy: its picture, and the card's name for the progress. */
    class Proxy(
        val picture: File,
        val name: String,
    )

    /** Thrown when [write] is told to stop: nothing is left behind. */
    class Stopped : Exception("stopped")

    /**
     * The sheet of [proxies] into [out], whole or not at all. [placed] hears
     * each card placed; [stop] is asked before each one.
     */
    fun write(
        proxies: List<Proxy>,
        out: File,
        title: String,
        placed: (done: Int, total: Int, name: String) -> Unit = { _, _, _ -> },
        stop: () -> Boolean = { false },
    ) {
        require(proxies.isNotEmpty()) { "nothing to print" }
        out.parentFile.mkdirs()
        val part = File(out.parentFile, out.name + ".part")
        try {
            BufferedOutputStream(part.outputStream(), BUFFER).use { stream ->
                Writer(Counted(stream)).sheet(proxies, title, placed, stop)
            }
            Files.move(part.toPath(), out.toPath(), StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE)
        } finally {
            part.delete()
        }
    }

    /** A picture's place inside its card's: as large as fits, its shape kept, centred. */
    fun fitted(
        width: Int,
        height: Int,
    ): Pair<Double, Double> {
        val target = CARD_W / CARD_H
        val ratio = if (height > 0) width.toDouble() / height else target
        return if (ratio > target) CARD_W to CARD_W / ratio else CARD_H * ratio to CARD_H
    }

    private const val BUFFER = 1 shl 16
}

/** Counts what has been written: the cross-reference table needs every object's place. */
private class Counted(
    private val out: OutputStream,
) : OutputStream() {
    var at = 0L
        private set

    override fun write(b: Int) {
        out.write(b)
        at++
    }

    override fun write(
        b: ByteArray,
        off: Int,
        len: Int,
    ) {
        out.write(b, off, len)
        at += len
    }

    override fun flush() = out.flush()
}

/** One sheet's objects: 1 the catalog, 2 the page tree, 3 the title; then pictures, contents and pages as they come. */
private class Writer(
    private val out: Counted,
) {
    private val places = mutableMapOf<Int, Long>()
    private var next = FIRST
    private val images = mutableMapOf<String, Image>()
    private val pages = mutableListOf<Int>()

    private class Image(
        val number: Int,
        val width: Int,
        val height: Int,
    )

    fun sheet(
        proxies: List<ProxyPdf.Proxy>,
        title: String,
        placed: (Int, Int, String) -> Unit,
        stop: () -> Boolean,
    ) {
        text("%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n", Charsets.ISO_8859_1)
        proxies.chunked(ProxyPdf.PER_PAGE).forEachIndexed { page, chunk ->
            val used = linkedMapOf<String, Image>()
            val content = StringBuilder()
            chunk.forEachIndexed { slot, proxy ->
                if (stop()) throw ProxyPdf.Stopped()
                val image = image(proxy.picture)
                used[proxy.picture.canonicalPath] = image
                card(content, image, slot)
                placed(page * ProxyPdf.PER_PAGE + slot + 1, proxies.size, proxy.name)
            }
            val contents = stream(content.toString().toByteArray(Charsets.US_ASCII), "")
            val resources = used.values.joinToString(" ") { "/Im${it.number} ${it.number} 0 R" }
            pages +=
                obj(
                    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(ProxyPdf.PAGE_W)} ${n(ProxyPdf.PAGE_H)}] " +
                        "/Resources << /XObject << $resources >> >> /Contents $contents 0 R >>",
                )
        }
        if (stop()) throw ProxyPdf.Stopped()
        objAt(CATALOG, "<< /Type /Catalog /Pages 2 0 R >>")
        objAt(TREE, "<< /Type /Pages /Kids [${pages.joinToString(" ") { "$it 0 R" }}] /Count ${pages.size} >>")
        objAt(INFO, "<< /Title ${utf16(title)} /Creator (Proxic Arena) >>")
        val xref = out.at
        val total = next
        val table = StringBuilder("xref\n0 $total\n0000000000 65535 f\r\n")
        for (number in 1 until total) table.append("%010d 00000 n\r\n".format(places.getValue(number)))
        table.append("trailer\n<< /Size $total /Root $CATALOG 0 R /Info $INFO 0 R >>\nstartxref\n$xref\n%%EOF\n")
        text(table.toString(), Charsets.US_ASCII)
    }

    /** A card: its picture fitted and centred, then the rounded hairline border round its whole place. */
    private fun card(
        content: StringBuilder,
        image: Image,
        slot: Int,
    ) {
        val (x, y) = ProxyPdf.corner(slot)
        val (w, h) = ProxyPdf.fitted(image.width, image.height)
        val dx = x + (ProxyPdf.CARD_W - w) / 2
        val dy = y + (ProxyPdf.CARD_H - h) / 2
        content.append("q ${n(w)} 0 0 ${n(h)} ${n(dx)} ${n(dy)} cm /Im${image.number} Do Q\n")
        content.append("q 0 0 0 RG ${n(ProxyPdf.BORDER)} w ")
        rounded(content, x, y, ProxyPdf.CARD_W, ProxyPdf.CARD_H, ProxyPdf.CORNER)
        content.append(" S Q\n")
    }

    /** A rounded rectangle's path: four lines and four quarter circles (Bézier curves). */
    @Suppress("LongParameterList") // a rectangle and its corner: the path's own numbers
    private fun rounded(
        b: StringBuilder,
        x: Double,
        y: Double,
        w: Double,
        h: Double,
        r: Double,
    ) {
        val k = r * KAPPA
        val right = x + w
        val top = y + h
        b.append("${n(x + r)} ${n(y)} m ${n(right - r)} ${n(y)} l ")
        b.append("${n(right - r + k)} ${n(y)} ${n(right)} ${n(y + r - k)} ${n(right)} ${n(y + r)} c ")
        b.append("${n(right)} ${n(top - r)} l ")
        b.append("${n(right)} ${n(top - r + k)} ${n(right - r + k)} ${n(top)} ${n(right - r)} ${n(top)} c ")
        b.append("${n(x + r)} ${n(top)} l ")
        b.append("${n(x + r - k)} ${n(top)} ${n(x)} ${n(top - r + k)} ${n(x)} ${n(top - r)} c ")
        b.append("${n(x)} ${n(y + r)} l ")
        b.append("${n(x)} ${n(y + r - k)} ${n(x + r - k)} ${n(y)} ${n(x + r)} ${n(y)} c h")
    }

    /** A picture, written once however many proxies show it. */
    private fun image(file: File): Image {
        images[file.canonicalPath]?.let { return it }
        val picture = ImageIO.read(file) ?: throw IOException("${file.name} is not a picture")
        val width = picture.width
        val height = picture.height
        val pixels = picture.getRGB(0, 0, width, height, null, 0, width)
        val packed = Deflater(Deflater.BEST_COMPRESSION)
        val bytes = java.io.ByteArrayOutputStream()
        try {
            DeflaterOutputStream(bytes, packed, ProxyPdfRows.ROW_BUFFER).use { z ->
                ProxyPdfRows.filtered(pixels, width, height) { row -> z.write(row) }
            }
        } finally {
            packed.end()
        }
        val number =
            stream(
                bytes.toByteArray(),
                "/Type /XObject /Subtype /Image /Width $width /Height $height /ColorSpace /DeviceRGB " +
                    "/BitsPerComponent 8 /Filter /FlateDecode " +
                    "/DecodeParms << /Predictor 15 /Colors 3 /BitsPerComponent 8 /Columns $width >>",
            )
        return Image(number, width, height).also { images[file.canonicalPath] = it }
    }

    private fun stream(
        data: ByteArray,
        dictionary: String,
    ): Int {
        val number = next++
        places[number] = out.at
        text("$number 0 obj\n<< $dictionary /Length ${data.size} >>\nstream\n", Charsets.US_ASCII)
        out.write(data)
        text("\nendstream\nendobj\n", Charsets.US_ASCII)
        return number
    }

    private fun obj(body: String): Int = next++.also { objAt(it, body) }

    private fun objAt(
        number: Int,
        body: String,
    ) {
        places[number] = out.at
        text("$number 0 obj\n$body\nendobj\n", Charsets.US_ASCII)
    }

    private fun text(
        s: String,
        charset: java.nio.charset.Charset,
    ) = out.write(s.toByteArray(charset))

    private companion object {
        const val CATALOG = 1
        const val TREE = 2
        const val INFO = 3
        const val FIRST = 4

        /** A quarter circle's control points, as a share of its radius. */
        const val KAPPA = 0.5522847498

        fun n(value: Double): String =
            String
                .format(Locale.ROOT, "%.4f", value)
                .trimEnd('0')
                .trimEnd('.')
                .let { if (it == "-0") "0" else it }

        /** A PDF text string in UTF-16 (the deck's name may hold any letter). */
        fun utf16(s: String): String =
            "<FEFF" + s.toByteArray(Charsets.UTF_16BE).joinToString("") { "%02X".format(it.toInt() and BYTE) } + ">"

        const val BYTE = 0xFF
    }
}

/**
 * A picture's rows for Flate, as a PNG encoder writes them: each pixel's
 * colour on white (a see-through corner is the page's white), and each row
 * led by the PNG filter that leaves it smallest (PDF's Predictor 15 undoes
 * it). Nothing is lost.
 */
internal object ProxyPdfRows {
    const val ROW_BUFFER = 1 shl 16
    private const val CHANNELS = 3
    private const val FILTERS = 5
    private const val WHITE = 255
    private const val BYTE = 0xFF

    fun filtered(
        argb: IntArray,
        width: Int,
        height: Int,
        row: (ByteArray) -> Unit,
    ) {
        val stride = width * CHANNELS
        var above = ByteArray(stride)
        var current = ByteArray(stride)
        val tries = Array(FILTERS) { ByteArray(stride + 1) }
        for (y in 0 until height) {
            for (x in 0 until width) {
                val p = argb[y * width + x]
                val a = p ushr 24
                for (c in 0 until CHANNELS) {
                    val v = (p shr (16 - 8 * c)) and BYTE
                    current[x * CHANNELS + c] = ((v * a + WHITE * (WHITE - a) + WHITE / 2) / WHITE).toByte()
                }
            }
            var best = 0
            var bestCost = Long.MAX_VALUE
            for (f in 0 until FILTERS) {
                val cost = filter(f, current, above, tries[f])
                if (cost < bestCost) {
                    bestCost = cost
                    best = f
                }
            }
            row(tries[best])
            val swap = above
            above = current
            current = swap
        }
    }

    /** One PNG filter of [now] (the row above is [up]) into [into], led by its type; how big it looks. */
    private fun filter(
        type: Int,
        now: ByteArray,
        up: ByteArray,
        into: ByteArray,
    ): Long {
        into[0] = type.toByte()
        var cost = 0L
        for (i in now.indices) {
            val x = now[i].toInt() and BYTE
            val a = if (i >= CHANNELS) now[i - CHANNELS].toInt() and BYTE else 0
            val b = up[i].toInt() and BYTE
            val c = if (i >= CHANNELS) up[i - CHANNELS].toInt() and BYTE else 0
            val predicted =
                when (type) {
                    0 -> 0
                    1 -> a
                    2 -> b
                    3 -> (a + b) / 2
                    else -> paeth(a, b, c)
                }
            val v = (x - predicted).toByte()
            into[i + 1] = v
            cost += abs(v.toInt())
        }
        return cost
    }

    private fun paeth(
        a: Int,
        b: Int,
        c: Int,
    ): Int {
        val p = a + b - c
        val pa = abs(p - a)
        val pb = abs(p - b)
        val pc = abs(p - c)
        return if (pa <= pb && pa <= pc) {
            a
        } else if (pb <= pc) {
            b
        } else {
            c
        }
    }
}
