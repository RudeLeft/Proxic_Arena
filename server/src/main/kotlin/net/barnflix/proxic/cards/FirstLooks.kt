package net.barnflix.proxic.cards

import kotlinx.coroutines.future.asDeferred
import kotlinx.coroutines.withTimeout
import net.barnflix.proxic.base.warnCoded
import net.barnflix.proxic.web.slowWork
import org.slf4j.LoggerFactory
import java.util.UUID
import java.util.concurrent.CompletableFuture
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

// First looks: pictures somebody opens before the copy has reached them.

/** Pictures somebody opens before the fill has reached them (for [PictureCopy]). */
class FirstLooks internal constructor(
    private val store: PictureCopyStore,
    private val copier: PictureCopier,
    downloads: Int,
) {
    private val log = LoggerFactory.getLogger(PictureCopy::class.java)
    private val inFlight = ConcurrentHashMap<UUID, CompletableFuture<Unit>>()

    // The fill's download count: a page of uncopied cards queues, never a thread per card.
    private val looks: ExecutorService =
        Executors.newFixedThreadPool(downloads) { PictureCopy.thread(it, "proxic-picture-look") }

    fun close() {
        looks.shutdownNow()
    }

    /**
     * First look (the owner's choice): the face's copied pictures, fetched and
     * made now when the copy has none yet; or that the list does not know the
     * printing, Scryfall has no picture for it (or for that face), or it could
     * not be copied. Holds no thread while it waits for the pictures.
     */
    suspend fun opened(
        printingId: UUID,
        face: Int,
    ): PictureCopy.LookResult {
        slowWork { store.copied(printingId, face) }?.let { return PictureCopy.LookResult.Copied(it) }
        val work =
            when (val found = slowWork { store.printing(printingId) }) {
                PictureCopyStore.NotInList -> return PictureCopy.LookResult.NotInList
                PictureCopyStore.NoPicture -> return PictureCopy.LookResult.NoPicture
                is PictureCopyStore.ToCopy -> found.work
            }
        if (work.faces.none { it.face == face }) return PictureCopy.LookResult.NoPicture
        // Far more than any page shows; past it the page asks again later.
        if (inFlight.size >= MOST_WAITING) return PictureCopy.LookResult.Failed
        val future =
            inFlight.computeIfAbsent(printingId) {
                CompletableFuture
                    .supplyAsync({
                        // Another look may have ended since this one asked.
                        if (store.copied(printingId, face) == null) copier.copy(work, PictureCopy.LOOK)
                    }, looks)
                    .whenComplete { _, _ -> inFlight.remove(printingId) }
            }
        // Through a Deferred: a page that leaves stops waiting, and the copy goes on for the others.
        val failure =
            runCatching { withTimeout(LOOK_MILLIS) { future.asDeferred().await() } }.exceptionOrNull()
        failure?.let {
            log.warnCoded(
                "PICTURE_COPY_FAILED",
                "first look at {} not copied: {}",
                printingId,
                it.toString(),
            )
        }
        return slowWork { store.copied(printingId, face) }?.let { PictureCopy.LookResult.Copied(it) }
            ?: PictureCopy.LookResult.Failed
    }

    private companion object {
        const val LOOK_MILLIS = 60_000L
        const val MOST_WAITING = 1_000
    }
}
