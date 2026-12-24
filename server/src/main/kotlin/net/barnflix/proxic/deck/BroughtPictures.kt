package net.barnflix.proxic.deck

import net.barnflix.proxic.cards.CwebpPictureMaker
import net.barnflix.proxic.cards.PictureCopy
import net.barnflix.proxic.cards.PictureMaker
import java.awt.image.BufferedImage
import java.nio.file.Files
import java.util.Locale
import javax.imageio.ImageIO

// Spec 0275 (Phase 13 step 6) -- Put in Deck Depot brings what the deck's
// cards need (BroughtCards) with their pictures, as the Windows Deck Builder
// sends them: each token and each Role as one of the deck's token cards
// (deck_token, matched by name in a game), a meld result or Specialize face
// as a picture filed under its own name. The pictures come from the picture
// copy, fetched there and then when not copied yet. A Role sheet carries two
// Roles: the first wears the sheet as printed, the second the sheet turned
// upright (Decision 100), made here once. One with no picture is left out:
// it plays without one, and never stops the deck.

internal class BroughtPictures(
    private val cards: BuilderCards,
    private val copy: PictureCopy?,
    private val turn: TurnedPicture?,
) {
    /** Files each brought picture in [art]; the token cards to keep, numbered after line [after]. */
    fun fill(
        brought: List<Brought>,
        art: MutableMap<String, StoredArt>,
        after: Int,
    ): List<DeckEntry> {
        val pictures = pictures(brought.mapNotNull { it.printing })
        val tokens = mutableListOf<DeckEntry>()

        fun token(
            name: String,
            printing: CheckRow,
            picture: StoredArt?,
        ) {
            picture ?: return
            if (art.putIfAbsent(name.lowercase(Locale.ROOT), picture) != null) return
            val set = printing.setCode.uppercase(Locale.ROOT)
            val number = printing.number
            tokens += DeckEntry(1, name, set, number, "1 $name [$set:$number]", after + tokens.size + 1)
        }
        for (item in brought) {
            val printing = item.printing ?: continue
            val picture = pictures[printing.setCode.lowercase(Locale.ROOT) to printing.number]
            when (item.kind) {
                BroughtKind.TOKEN -> {
                    token(item.name, printing, picture)
                }

                BroughtKind.ROLES -> {
                    val (first, second) =
                        item.name
                            .split(" // ")
                            .map { it.trim() }
                            .let { it[0] to it.getOrNull(1) }
                    token(first, printing, picture)
                    if (second != null) token(second, printing, picture?.let { turn?.of(it) })
                }

                BroughtKind.MELD, BroughtKind.SPECIALIZE -> {
                    val key =
                        item.name
                            .substringBefore(" // ")
                            .trim()
                            .lowercase(Locale.ROOT)
                    picture?.let { art.putIfAbsent(key, it) }
                }
            }
        }
        return tokens
    }

    /** The close-up of each printing's front, fetched first when it has a picture not copied yet. */
    private fun pictures(printings: List<CheckRow>): Map<Pair<String, String>, StoredArt> {
        val places = printings.map { it.setCode.lowercase(Locale.ROOT) to it.number }.toSet()
        var found = cards.printingsAt(places)
        val fetch = found.values.filter { it.hasPicture && it.faces.isEmpty() }
        if (copy != null && fetch.isNotEmpty()) {
            fetch.forEach { copy.look(it.printingId, 0) }
            found = cards.printingsAt(places)
        }
        return found.mapNotNull { (place, p) -> p.faces[0]?.let { place to it.full } }.toMap()
    }
}

/** Decision 100 -- a Role sheet's second Role: the sheet's close-up turned upright, kept in the picture store. */
class TurnedPicture(
    private val store: ArtStore,
    private val decoder: WebpDecoder = DwebpDecoder.shared,
    private val maker: PictureMaker = CwebpPictureMaker(),
) {
    /** The turned picture, or null when it could not be made (the Role then plays without one). */
    fun of(picture: StoredArt): StoredArt? {
        val source = store.fileFor(picture.sha256, closeUp = true) ?: return null
        val folder = Files.createTempDirectory("proxic-turn-").toFile()
        return try {
            runCatching {
                val image = decoder.decode(source)
                val turned = BufferedImage(image.width, image.height, BufferedImage.TYPE_INT_ARGB)
                for (y in 0 until image.height) {
                    for (x in 0 until image.width) {
                        turned.setRGB(image.width - 1 - x, image.height - 1 - y, image.getRGB(x, y))
                    }
                }
                val png = java.io.File(folder, "turned.png")
                check(ImageIO.write(turned, "png", png)) { "no PNG writer" }
                val made = maker.make(png, null, java.io.File(folder, "made"))
                val sha = ArtStore.sha256Of(made.closeUp)
                val size = made.closeUp.length()
                keep(made.closeUp, store.originalPath(sha))
                keep(made.table, store.displayPath(sha))
                StoredArt(sha, size, image.width, image.height)
            }.getOrNull()
        } finally {
            folder.deleteRecursively()
        }
    }

    private fun keep(
        file: java.io.File,
        target: java.io.File,
    ) {
        if (target.isFile) return
        target.parentFile.mkdirs()
        check(movedInto(file, target) || file.copyTo(target, overwrite = true).isFile) { "could not keep $target" }
    }
}
