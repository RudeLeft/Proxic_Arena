package net.barnflix.proxic.cards

import net.barnflix.proxic.deck.pictures.ArtStore
import net.barnflix.proxic.deck.pictures.placed
import java.io.File
import java.time.Instant
import java.util.concurrent.Semaphore

// Fetching, making, placing and recording one printing's pictures.

/** Fetches, makes, places and records one printing's pictures (for [PictureCopy]). */
internal class PictureCopier(
    parts: PictureParts,
    /** [PictureCopy.CONVERSIONS] at once, for the fill and first looks together. */
    private val converting: Semaphore,
    private val clock: () -> Instant,
) {
    private val store = parts.store
    private val scryfall = parts.scryfall
    private val maker = parts.maker
    private val artStore = parts.artStore
    private val temp = parts.temp

    /** Fetch, make, place and record one printing's pictures; the downloads go whatever happens. */
    fun copy(
        work: PictureWork,
        by: String,
    ) {
        val folder = File(temp, work.printingId.toString() + "-" + by.lowercase())
        folder.deleteRecursively()
        try {
            val fetched =
                work.faces.map { face ->
                    val png = File(folder, "${face.face}.png").also { scryfall.download(face.png, it) }
                    val crop =
                        face.crop?.let { url ->
                            File(folder, "${face.face}-crop.jpg").also { scryfall.download(url, it) }
                        }
                    Triple(face.face, png, crop)
                }
            val made =
                converting.acquire().let {
                    try {
                        fetched.map { (face, png, crop) -> face to maker.make(png, crop, File(folder, "made")) }
                    } finally {
                        converting.release()
                    }
                }
            store.save(work, made.map { (face, pictures) -> place(face, pictures) }, by, clock())
        } finally {
            folder.deleteRecursively()
        }
    }

    /** The pictures into the store: the close-up an original, its table copy, the crop an original. */
    private fun place(
        face: Int,
        pictures: FacePictures,
    ): StoredFace {
        val fullSha = ArtStore.sha256Of(pictures.closeUp)
        val sizes = Triple(pictures.closeUp.length(), pictures.table.length(), pictures.crop?.length() ?: 0L)
        placed(pictures.closeUp, artStore.originalPath(fullSha))
        placed(pictures.table, artStore.displayPath(fullSha))
        val cropSha =
            pictures.crop?.let { crop -> ArtStore.sha256Of(crop).also { placed(crop, artStore.originalPath(it)) } }
        return StoredFace(face, fullSha, cropSha, sizes.first, sizes.second, sizes.third)
    }
}
