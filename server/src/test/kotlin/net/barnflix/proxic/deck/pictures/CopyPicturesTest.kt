package net.barnflix.proxic.deck.pictures

import net.barnflix.proxic.cards.PictureCopyStore.PrintingPicture
import net.barnflix.proxic.deck.depot.DeckDetail
import net.barnflix.proxic.deck.depot.DeckEntryView
import java.util.UUID
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

/**
 * Spec 0270, F-0270-K -- Deck Depot takes pictures from the copy: a line with
 * no picture of its own whose printing the card list knows wears the copy's
 * close-up when it is copied, else the first-look address (drawn with the
 * spinning ring); a deck's own pictures are never replaced.
 */
class CopyPicturesTest {
    private val copied = UUID.randomUUID()
    private val waiting = UUID.randomUUID()
    private val sha = "a".repeat(64)

    private fun line(
        n: Int,
        set: String?,
        number: String?,
        art: String? = null,
    ) = DeckEntryView(n, 1, "Card $n", set, number, "RESOLVED", artUrl = art)

    private val detail =
        DeckDetail(
            deckId = UUID.randomUUID().toString(),
            displayName = "Goblins",
            totalCards = 60,
            distinctCards = 4,
            importedAt = "2026-12-23T00:00:00Z",
            entries =
                listOf(
                    line(1, "LEA", "161", art = "/api/pictures/own"),
                    line(2, "M10", "146"),
                    line(3, "4ED", "208"),
                    line(4, null, null),
                    line(5, "XYZ", "1"),
                ),
            ownerDisplayName = "Pat",
            access = "OWNER",
        )

    @Test
    fun `F-0270-K lines without a picture of their own wear the copy's`() {
        var asked: Set<Pair<String, String>> = emptySet()
        val out =
            copyPictures(detail) { places ->
                asked = places
                mapOf(
                    ("m10" to "146") to PrintingPicture(copied, sha),
                    ("4ed" to "208") to PrintingPicture(waiting, null),
                )
            }
        assertEquals(
            setOf("m10" to "146", "4ed" to "208", "xyz" to "1"),
            asked,
            "only lines with no picture, by set and number",
        )
        val urls = out.entries.map { it.artUrl }
        assertEquals("/api/pictures/own", urls[0], "the deck's own picture stays")
        assertEquals("/api/pictures/$sha", urls[1], "copied: the picture's own address")
        assertEquals("/api/card-pictures/$waiting", urls[2], "not copied yet: the first-look address")
        assertNull(urls[3], "no printing named: nothing")
        assertNull(urls[4], "a printing the list does not know: nothing")
        assertEquals(detail, copyPictures(detail, null), "the copy off: the deck as it is")
    }
}
