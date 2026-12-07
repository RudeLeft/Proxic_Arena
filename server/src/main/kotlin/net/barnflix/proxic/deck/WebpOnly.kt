package net.barnflix.proxic.deck

import kotlinx.serialization.Serializable
import org.slf4j.Logger
import java.awt.image.BufferedImage
import java.io.File
import java.lang.management.ManagementFactory
import java.nio.file.Files
import java.nio.file.StandardCopyOption
import java.time.Clock
import java.time.Duration
import javax.sql.DataSource
import kotlin.concurrent.thread

// Card pictures as WebP only -- spec 0161, step 1 (owner 2026-12-07, by
// prompt: "Two steps"; "Keep 30 days"; "Everything needs to be webp format").
//
// The server kept every picture as it was first sent: PNG scans from Deck
// Builders before 1.4.0, JPEGs from 1.4.0-1.4.7 and every art crop, WebP since
// 1.4.8. This one-time job, run by itself after the update on a low-priority
// thread one picture at a time, leaves only WebP card pictures:
//
//   PNG original          a WebP at quality 90 made from the PNG (Deck Builder
//                         1.4.8's setting) becomes the original AND its own
//                         close-up; the WebP-80 close-up is retired
//   JPEG original         its WebP-80 close-up becomes the original (no new
//                         encode, no new loss); a JPEG with no WebP close-up
//                         (`.nowebp`) gets a WebP at 90 from the JPEG, or at
//                         80 when it is an art crop
//   JPEG or PNG copies    the table's copy made again as WebP from the
//                         original; the old one retired
//
// Every new file is written beside the old one, read back by `dwebp` (its size
// must match) and renamed into place BEFORE the old one moves, so a picture's
// address always answers. The old files are not deleted: they move to
// `art/retired/` and the weekly clean-up deletes them after 30 days. A
// picture keeps its address, the hash of its bytes as first sent, though the
// file under it now holds other bytes. Done = no PNG or JPEG original or copy
// left, so a second start finds nothing, and a start after a crash carries on.

/** Admin -> Server and Checks: the card pictures line (spec 0161). */
@Serializable
data class CardPicturesView(
    /** CHECKING, CONVERTING, DONE, UNFINISHED (some could not be converted) or TOOLS_MISSING. */
    val state: String,
    val done: Int = 0,
    val total: Int = 0,
)

/** Where the job is, for the Admin page; one per server. */
class WebpOnlyProgress {
    @Volatile
    var view: CardPicturesView = CardPicturesView(CHECKING)
        internal set

    companion object {
        const val CHECKING = "CHECKING"
        const val CONVERTING = "CONVERTING"
        const val DONE = "DONE"
        const val UNFINISHED = "UNFINISHED"
        const val TOOLS_MISSING = "TOOLS_MISSING"

        /** The server's own. */
        val shared = WebpOnlyProgress()
    }
}

class WebpOnly(
    private val store: ArtStore,
    private val log: Logger,
    /** The art crops' hashes: a crop with no WebP copy is made at 80, a card picture at 90. */
    private val crops: () -> Set<String> = { emptySet() },
    /** A picture's stored size changed (art_asset.byte_size). */
    private val resized: (String, Long) -> Unit = { _, _ -> },
    private val progress: WebpOnlyProgress = WebpOnlyProgress.shared,
    /** How long an old file stays live after its WebP is in place: a request that just found it still reads it. */
    private val graceMillis: Long = GRACE_MILLIS,
    private val clock: Clock = Clock.systemUTC(),
) {
    /** What one run did. */
    data class Report(
        val looked: Int,
        /** Made a new WebP original from a PNG or a JPEG. */
        val encoded: Int,
        /** A JPEG's WebP close-up became its original. */
        val promoted: Int,
        /** Only copies (or a crash's leftovers) put right. */
        val copiesOnly: Int,
        val failed: Int,
        val retired: Int,
        val bytesBefore: Long,
        val bytesAfter: Long,
        val millis: Long,
    )

    private enum class Outcome { ENCODED, PROMOTED, COPIES_ONLY }

    private val folders = store.liveFolders
    private val artRoot = store.retired.parentFile
    private val pending = ArrayDeque<Pair<Long, List<File>>>()
    private var retiredCount = 0
    private val files = { folder: String -> folders.getValue(folder).walkTopDown().filter { it.isFile } }

    /** The hashes with a PNG or JPEG original or copy left (and an original to work from). */
    fun waiting(): List<String> {
        val shas = sortedSetOf<String>()
        val stale = clock.millis() - STALE_PART_MILLIS
        files("original").forEach { file ->
            when {
                file.name.endsWith(".part") -> if (file.lastModified() < stale) file.delete()
                file.extension in OLD_KINDS -> shas += file.name.substringBefore('.')
            }
        }
        files("display").filter { it.extension in OLD_KINDS }.forEach { shas += it.name.substringBefore('.') }
        files("zoom").forEach { file ->
            val sha = file.name.substringBefore('.')
            val webpOriginal = file.extension == WEBP && original(sha, WEBP).isFile
            if (file.extension == "jpg" || webpOriginal) shas += sha
        }
        return shas.filter { sha -> (OLD_KINDS + WEBP).any { original(sha, it).isFile } }
    }

    /** Runs the job on a low-priority background thread, then spec 0121's copy pass; returns at once. */
    fun runInBackground(afterwards: () -> Unit = {}) {
        thread(name = "picture-webp-only", isDaemon = true, priority = Thread.MIN_PRIORITY) {
            runCatching { run() }.onFailure { log.warn("card pictures to WebP stopped: {}", it.toString()) }
            afterwards()
        }
    }

    fun run(): Report {
        val waiting = waiting()
        if (waiting.isEmpty()) {
            progress.view = CardPicturesView(WebpOnlyProgress.DONE)
            return Report(0, 0, 0, 0, 0, 0, 0, 0, 0)
        }
        if (!store.toolsReady) {
            progress.view = CardPicturesView(WebpOnlyProgress.TOOLS_MISSING, 0, waiting.size)
            log.warn("card pictures to WebP: {} pictures wait, but the WebP tools are missing", waiting.size)
            return Report(waiting.size, 0, 0, 0, waiting.size, 0, 0, 0, 0)
        }
        val bytesBefore = waiting.sumOf(::liveBytes)
        log.info(
            "card pictures to WebP: {} pictures to convert ({} KB); one at a time, below the games",
            waiting.size,
            bytesBefore / KB,
        )
        val cropSet = runCatching { crops() }.getOrElse { emptySet() }
        val counts = IntArray(Outcome.entries.size)
        var failed = 0
        val started = System.nanoTime()
        val threadCpu = ManagementFactory.getThreadMXBean()
        val ownBefore = threadCpu.currentThreadCpuTime
        val childBefore = ZoomCopy.childCpuMillis()
        waiting.forEachIndexed { index, sha ->
            progress.view = CardPicturesView(WebpOnlyProgress.CONVERTING, index, waiting.size)
            retireDue()
            runCatching { convert(sha, sha in cropSet) }
                .onSuccess { counts[it.ordinal]++ }
                .onFailure {
                    failed++
                    log.warn("card picture {} not converted to WebP: {}", sha, it.message ?: it.javaClass.simpleName)
                }
        }
        retireDue(all = true)
        val millis = (System.nanoTime() - started) / ZoomCopy.NANOS_PER_MILLI
        val ownMillis = (threadCpu.currentThreadCpuTime - ownBefore) / ZoomCopy.NANOS_PER_MILLI
        val childMillis = childBefore?.let { before -> ZoomCopy.childCpuMillis()?.minus(before) }
        val left = waiting()
        progress.view =
            if (left.isEmpty()) {
                CardPicturesView(WebpOnlyProgress.DONE, waiting.size, waiting.size)
            } else {
                CardPicturesView(WebpOnlyProgress.UNFINISHED, waiting.size - left.size, waiting.size)
            }
        val report =
            Report(
                looked = waiting.size,
                encoded = counts[Outcome.ENCODED.ordinal],
                promoted = counts[Outcome.PROMOTED.ordinal],
                copiesOnly = counts[Outcome.COPIES_ONLY.ordinal],
                failed = failed,
                retired = retiredCount,
                bytesBefore = bytesBefore,
                bytesAfter = waiting.sumOf(::liveBytes),
                millis = millis,
            )
        log.info(
            "card pictures to WebP: {} of {} converted ({} new WebP, {} close-ups kept as the original, " +
                "{} copies only), {} failed, {} old files retired; {} KB -> {} KB; in {} ms: {} ms a picture; " +
                "CPU {} ms here + {} ms in the WebP tools: {} ms a picture",
            report.looked - failed,
            report.looked,
            report.encoded,
            report.promoted,
            report.copiesOnly,
            failed,
            report.retired,
            report.bytesBefore / KB,
            report.bytesAfter / KB,
            millis,
            millis / waiting.size,
            ownMillis,
            childMillis ?: "?",
            (ownMillis + (childMillis ?: 0)) / waiting.size,
        )
        return report
    }

    /** One picture: its WebP original in place first, its copies, then its old files queued to retire. */
    private fun convert(
        sha: String,
        crop: Boolean,
    ): Outcome {
        val webp = original(sha, WEBP)
        val old = OLD_KINDS.map { original(sha, it) }.filter { it.isFile }
        var image: BufferedImage? = null
        var outcome = Outcome.COPIES_ONLY
        if (!webp.isFile) {
            val source = old.first()
            val pixels = store.decode(source) ?: error("its ${source.extension} could not be read")
            image = pixels
            outcome =
                if (source.extension == "jpg" && promote(sha, pixels, webp)) {
                    Outcome.PROMOTED
                } else {
                    val quality =
                        if (source.extension == "jpg" && crop) CwebpEncoder.QUALITY else CwebpEncoder.ORIGINAL_QUALITY
                    store.webpOriginals.write(pixels, webp, quality)
                    Outcome.ENCODED
                }
        }
        val oldCopies =
            listOf(
                store.copies.webp(sha, closeUp = true),
                store.copies.jpegCloseUp(sha),
                store.copies.jpegTable(sha),
                store.copies.pngTable(sha),
            )
        // The WebP original is its own close-up (as spec 0147's are); its table copy is a WebP.
        val tableDone =
            store.copies.ownOriginal(sha, webp) {
                image ?: store.decode(webp) ?: error("its WebP could not be read")
            }
        check(tableDone) { "its table copy was not made" }
        pending.addLast(System.nanoTime() to (old + oldCopies).filter { it.isFile })
        resized(sha, webp.length())
        return outcome
    }

    /**
     * A JPEG's WebP-80 close-up as its original, when it is there and the
     * JPEG's size: copied beside it, read back, renamed into place.
     */
    private fun promote(
        sha: String,
        image: BufferedImage,
        webp: File,
    ): Boolean {
        val closeUp = store.copies.webp(sha, closeUp = true)
        val size = image.width to image.height
        if (!closeUp.isFile || runCatching { webpSize(closeUp) }.getOrNull() != size) return false
        val partial = File(webp.parentFile, "${webp.name}.part")
        closeUp.copyTo(partial, overwrite = true)
        return runCatching { store.webpOriginals.placeChecked(partial, webp, size) }
            .onFailure { partial.delete() }
            .isSuccess
    }

    /** Retires the old files whose grace has passed; [all] waits out the last one's and retires every one. */
    private fun retireDue(all: Boolean = false) {
        val last = pending.lastOrNull()?.first ?: return
        if (all) {
            val wait = graceMillis - (System.nanoTime() - last) / ZoomCopy.NANOS_PER_MILLI
            if (wait > 0) Thread.sleep(wait)
        }
        val now = System.nanoTime()
        while (pending.isNotEmpty() && (all || now - pending.first().first >= graceMillis * ZoomCopy.NANOS_PER_MILLI)) {
            pending.removeFirst().second.forEach(::retire)
        }
    }

    /** Moves a live file to `art/retired/<folder>/xx/`, dated now, for the weekly clean-up's 30 days. */
    private fun retire(file: File) {
        if (!file.isFile) return
        val target = File(store.retired, file.relativeTo(artRoot).path)
        target.parentFile.mkdirs()
        Files.move(file.toPath(), target.toPath(), StandardCopyOption.REPLACE_EXISTING)
        target.setLastModified(clock.millis())
        retiredCount++
    }

    private fun original(
        sha: String,
        kind: String,
    ): File = File(File(folders.getValue("original"), sha.substring(0, 2)), "$sha.$kind")

    /** A picture's live files' bytes, in every folder. */
    private fun liveBytes(sha: String): Long =
        folders.values.sumOf { folder ->
            (OLD_KINDS + WEBP).sumOf {
                File(File(folder, sha.substring(0, 2)), "$sha.$it").takeIf(File::isFile)?.length()
                    ?: 0L
            }
        }

    companion object {
        private const val WEBP = "webp"
        private val OLD_KINDS = listOf("png", "jpg")
        private const val KB = 1024L

        /** A second is far longer than a request takes from finding a file to opening it. */
        const val GRACE_MILLIS = 1_000L

        /** A `.part` this old is a crash's, not a send in flight. */
        private val STALE_PART_MILLIS = Duration.ofHours(1).toMillis()

        /**
         * The server's job, wired to the database: the art crops' hashes and
         * each picture's new size (art_asset.byte_size).
         */
        fun forServer(
            store: ArtStore,
            dataSource: DataSource,
            log: Logger,
        ) = WebpOnly(
            store,
            log,
            crops = {
                dataSource.connection.use { connection ->
                    connection.prepareStatement("SELECT DISTINCT art_sha256 FROM deck_crop_art").use { statement ->
                        statement.executeQuery().use { rows -> buildSet { while (rows.next()) add(rows.getString(1)) } }
                    }
                }
            },
            resized = { sha, bytes ->
                dataSource.connection.use { connection ->
                    connection
                        .prepareStatement("UPDATE art_asset SET byte_size = ? WHERE content_sha256 = ?")
                        .use { statement ->
                            statement.setLong(1, bytes)
                            statement.setString(2, sha)
                            statement.executeUpdate()
                        }
                }
            },
        )
    }
}
