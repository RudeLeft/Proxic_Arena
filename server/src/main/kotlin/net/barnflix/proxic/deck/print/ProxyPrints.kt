package net.barnflix.proxic.deck.print

import kotlinx.serialization.Serializable
import net.barnflix.proxic.base.warnCoded
import org.slf4j.LoggerFactory
import java.io.File
import java.net.URI
import java.nio.file.Files
import java.nio.file.StandardCopyOption
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.Future
import java.util.concurrent.atomic.AtomicBoolean
import javax.imageio.ImageIO

// The owner's choice: the print jobs: the
// Windows app's PrintTemplateService and PrintController (service.py, its
// PRN-004 to PRN-008), on the server. One job per player at a time. Step one
// gets each picture once (Scryfall's PNG of each printing and face, through
// the server's Scryfall client and its pace), kept by exact printing under
// temp/print-png; a kept file older than Scryfall's date for the picture is
// fetched again (PRN-006), and one that does not read as a PNG is fetched
// once more, then its card is named as not fetched and left out. Step two
// lays the pages out (ProxyPdf) into temp/print-pdf. Cancel stops either step
// and leaves no partial file (PRN-003, PRN-008); the PDF is offered only once
// whole. The daily clean-up (UploadCleanup) deletes both folders' old files.

/** What the print window shows of a job. */
@Serializable
data class PrintJobView(
    val jobId: String,
    /** PICTURES, LAYOUT, READY, FAILED or CANCELLED. */
    val stage: String,
    val done: Int,
    val total: Int,
    /** The card it is on. */
    val current: String? = null,
    val pictures: Int,
    val pages: Int,
    val cards: Int,
    val main: Int,
    val side: Int,
    val brought: Int,
    /** Cards whose picture could not be fetched: left out of the PDF, named. */
    val notFetched: List<String> = emptyList(),
    val fileName: String,
    val problem: String? = null,
)

class ProxyPrints(
    /** <data>/temp: the pictures go in print-png, the PDFs in print-pdf. */
    temp: File,
    /** Scryfall's download of one picture into a file (the server's client and pace; a stand-in in tests). */
    private val fetch: (url: String, into: File) -> Unit,
) {
    private val log = LoggerFactory.getLogger(ProxyPrints::class.java)
    private val pictures = File(temp, PICTURES)
    private val pdfs = File(temp, PDFS)
    private val jobs = ConcurrentHashMap<UUID, Job>()
    private val workers: ExecutorService =
        Executors.newFixedThreadPool(WORKERS) { Thread(it, "proxic-print").apply { isDaemon = true } }

    /** One player's job. */
    private inner class Job(
        val id: UUID,
        val deckName: String,
        val proxies: List<PrintFace>,
        val layout: SheetLayout,
    ) {
        val stopped = AtomicBoolean(false)

        /** Taken once: by its worker as it begins, or by a cancel while it still waits for one. */
        val begun = AtomicBoolean(false)

        @Volatile var stage = PICTURES_STAGE

        @Volatile var done = 0

        /** The pictures to get, then the cards to place: shown from the start, "0 of 21 pictures". */
        @Volatile var total = proxies.distinctBy { it.printingId to it.face }.size

        @Volatile var current: String? = null

        @Volatile var problem: String? = null

        val notFetched = java.util.concurrent.CopyOnWriteArrayList<String>()

        @Volatile var future: Future<*>? = null

        val pdf get() = File(pdfs, "$id.pdf")
        val running get() = stage == PICTURES_STAGE || stage == LAYOUT_STAGE

        fun view() =
            PrintJobView(
                jobId = id.toString(),
                stage = stage,
                done = done,
                total = total,
                current = current,
                pictures = proxies.distinctBy { it.printingId to it.face }.size,
                pages = layout.pages.size,
                cards = proxies.size,
                main = layout.pages.sumOf { it[0] },
                side = layout.pages.sumOf { it[1] },
                brought = layout.pages.sumOf { it[2] },
                notFetched = notFetched.toList(),
                fileName = "$deckName proxies.pdf",
                problem = problem,
            )
    }

    /** Starts [owner]'s job for these [proxies]; null while their last one is still running. */
    fun start(
        owner: UUID,
        deckName: String,
        proxies: List<PrintFace>,
        layout: SheetLayout,
    ): PrintJobView? {
        val job = Job(UUID.randomUUID(), deckName, proxies, layout)
        val previous = jobs[owner]
        if (previous?.running == true) return null
        if (previous != null && !jobs.replace(owner, previous, job)) return null
        if (previous == null && jobs.putIfAbsent(owner, job) != null) return null
        // Only the last job's PDF can be asked for.
        previous?.pdf?.delete()
        job.future = workers.submit { run(job) }
        return job.view()
    }

    fun view(
        owner: UUID,
        id: UUID,
    ): PrintJobView? = jobs[owner]?.takeIf { it.id == id }?.view()

    /** Cancel (or the window closed): the job stops and leaves no partial file. */
    fun cancel(
        owner: UUID,
        id: UUID,
    ): Boolean {
        val job = jobs[owner]?.takeIf { it.id == id } ?: return false
        if (job.running) {
            job.stopped.set(true)
            if (job.begun.compareAndSet(false, true)) job.stage = CANCELLED
            job.future?.cancel(true)
        }
        return true
    }

    /** The finished PDF, while it is kept. */
    fun pdf(
        owner: UUID,
        id: UUID,
    ): Pair<File, String>? {
        val job = jobs[owner]?.takeIf { it.id == id && it.stage == READY } ?: return null
        return job.pdf.takeIf { it.isFile }?.let { it to job.view().fileName }
    }

    fun close() {
        jobs.values.forEach { it.stopped.set(true) }
        workers.shutdownNow()
    }

    private fun run(job: Job) {
        if (!job.begun.compareAndSet(false, true)) return
        try {
            val faces = job.proxies.distinctBy { it.printingId to it.face }
            job.total = faces.size
            val kept = mutableMapOf<Pair<UUID, Int>, File>()
            faces.forEachIndexed { i, face ->
                stopIfAsked(job)
                // The disk also holds the games and the decks.
                if (pictures.apply { mkdirs() }.usableSpace < MIN_FREE) {
                    log.warnCoded("PRINT_FAILED", "proxy sheet {}: the data disk is almost full", job.id)
                    job.problem = "The server is out of room for card pictures. Try again tomorrow."
                    job.stage = FAILED
                    return
                }
                job.current = face.name
                job.done = i
                picture(face, job)?.let { kept[face.printingId to face.face] = it } ?: job.notFetched.add(face.name)
            }
            job.done = faces.size
            stopIfAsked(job)
            val placed =
                job.proxies.mapNotNull { p ->
                    kept[p.printingId to p.face]?.let { ProxyPdf.Proxy(it, p.name) }
                }
            if (placed.isEmpty()) {
                job.problem = "None of the card pictures could be fetched. Try again later."
                job.stage = FAILED
                return
            }
            job.done = 0
            job.total = placed.size
            job.stage = LAYOUT_STAGE
            ProxyPdf.write(
                placed,
                job.pdf,
                "${job.deckName} proxies",
                placed = { done, _, name ->
                    job.done = done
                    job.current = name
                },
                stop = { job.stopped.get() },
            )
            job.stage = READY
        } catch (_: ProxyPdf.Stopped) {
            job.stage = CANCELLED
        } catch (e: InterruptedException) {
            Thread.currentThread().interrupt()
            job.stage = if (job.stopped.get()) CANCELLED else FAILED
        } catch (e: Throwable) {
            // Out of memory too: a job left running would refuse the player every later one.
            if (job.stopped.get()) {
                job.stage = CANCELLED
            } else {
                log.warnCoded("PRINT_FAILED", "proxy sheet {} failed: {}", job.id, e.toString())
                job.problem = "The PDF could not be made. Try again."
                job.stage = FAILED
            }
        } finally {
            if (job.stage != READY) job.pdf.delete()
        }
    }

    private fun stopIfAsked(job: Job) {
        if (job.stopped.get() || Thread.currentThread().isInterrupted) throw ProxyPdf.Stopped()
    }

    /**
     * A face's PNG, kept by exact printing (PRN-006): a kept one that reads
     * and is not older than Scryfall's date for it; else fetched, and once
     * more if it does not read as a PNG. Null when it could not be had (an
     * outdated kept one is used when the new fetch fails).
     */
    private fun picture(
        face: PrintFace,
        job: Job,
    ): File? {
        val file = File(pictures, "${face.printingId}-${face.face}.png")
        val good = readable(file)
        // Used again: written now, so the daily clean-up keeps it a day more (still newer than Scryfall's date).
        if (good && !outdated(file, face.png)) return file.also { it.setLastModified(System.currentTimeMillis()) }
        repeat(TRIES) {
            stopIfAsked(job)
            if (fetched(face.png, file, job)) return file
        }
        // The old one, or the one another job saved meanwhile (Windows refuses to replace a file being read).
        return file.takeIf { good || readable(it) }
    }

    private fun fetched(
        url: String,
        file: File,
        job: Job,
    ): Boolean {
        // A name of its own: another player's job may be fetching the same printing.
        val download = File(pictures, "${file.name}.${UUID.randomUUID()}.download")
        return try {
            fetch(url, download)
            stopIfAsked(job)
            readable(download) &&
                Files.move(
                    download.toPath(),
                    file.toPath(),
                    StandardCopyOption.REPLACE_EXISTING,
                    StandardCopyOption.ATOMIC_MOVE,
                ) != null
        } catch (e: ProxyPdf.Stopped) {
            throw e
        } catch (e: Exception) {
            stopIfAsked(job)
            log.warnCoded("PRINT_PICTURE", "print picture {} not fetched: {}", file.name, e.toString())
            false
        } finally {
            download.delete()
        }
    }

    companion object {
        private const val MIN_FREE = 2L * 1024 * 1024 * 1024
        const val PICTURES = "print-png"
        const val PDFS = "print-pdf"
        const val PICTURES_STAGE = "PICTURES"
        const val LAYOUT_STAGE = "LAYOUT"
        const val READY = "READY"
        const val FAILED = "FAILED"
        const val CANCELLED = "CANCELLED"

        /** Jobs at once, for all players together (one each). */
        private const val WORKERS = 2

        /** A picture that does not read as a PNG is fetched once more. */
        private const val TRIES = 2
        private val PNG = byteArrayOf(0x89.toByte(), 'P'.code.toByte(), 'N'.code.toByte(), 'G'.code.toByte())

        /** A whole PNG that decodes (the Windows app's _valid_png). */
        internal fun readable(file: File): Boolean =
            file.isFile &&
                file.length() > 0 &&
                runCatching {
                    file.inputStream().use { it.readNBytes(PNG.size) }.contentEquals(PNG) && ImageIO.read(file) != null
                }.getOrDefault(false)

        /**
         * Scryfall dates each picture's address (`...png?1562...`, seconds):
         * a file written before that holds an older picture. An address with
         * no date never makes a file outdated.
         */
        internal fun outdated(
            file: File,
            url: String,
        ): Boolean {
            val stamp = runCatching { URI(url).rawQuery }.getOrNull()?.toLongOrNull() ?: return false
            return file.lastModified() < stamp * MILLIS
        }

        private const val MILLIS = 1000L
    }
}
