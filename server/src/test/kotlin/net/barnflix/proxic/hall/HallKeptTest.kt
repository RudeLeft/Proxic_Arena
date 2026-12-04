package net.barnflix.proxic.hall

import java.time.Duration
import java.time.Instant
import java.time.ZoneOffset
import java.util.UUID
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotSame
import kotlin.test.assertNull
import kotlin.test.assertSame

/**
 * Spec 0136 -- spec 0135's fallback: the badges, records, Belt and walk are
 * worked out once per Hall (once per game end) and kept while they hold; a
 * request only puts the views together. Kept too long would be wrong, so each
 * way the kept part can go out of date is tested: a day added to an open
 * reign, the season ending, a moment before the kept one.
 */
class HallKeptTest {
    private val pat = UUID.nameUUIDFromBytes("Pat".toByteArray())
    private val ash = UUID.nameUUIDFromBytes("Ash".toByteArray())
    private val start = Instant.parse("2026-12-04T12:00:00Z")

    private fun win(at: Instant) =
        HallGame(
            UUID.randomUUID(),
            at,
            listOf(
                HallSeat(pat, 1, HallDeck("p", "Pat deck", null, null)),
                HallSeat(ash, 2, HallDeck("a", "Ash deck", null, null)),
            ),
            1,
            10,
            null,
        )

    private val hall = Hall(listOf(win(start)), ZoneOffset.UTC) { true }

    private fun reign(now: Instant) =
        hall
            .view(now, pat)
            .records
            .firstOrNull { it.key == "belt-reign" }
            ?.value

    @Test
    fun `a second request in the same stretch reuses what was worked out`() {
        val first = hall.view(start.plusSeconds(60), pat)
        val second = hall.view(start.plusSeconds(120), ash)
        assertSame(first.records, second.records, "the records were worked out again")
        assertSame(first.badges, second.badges, "the badge wall was worked out again")
    }

    @Test
    fun `a game finished after the kept moment is counted`() {
        val two = Hall(listOf(win(start), win(start.plus(Duration.ofHours(2)))), ZoneOffset.UTC) { true }
        assertEquals(1, two.view(start.plus(Duration.ofHours(1)), pat).latest.size)
        val after = two.view(start.plus(Duration.ofHours(3)), pat)
        assertEquals(2, after.latest.size, "the second game")
        assertEquals(2, after.records.first { it.key == "most-games" }.value)
    }

    @Test
    fun `an open reign's new day is worked out again`() {
        assertNull(reign(start.plus(Duration.ofHours(23))), "not a day yet")
        assertEquals(1, reign(start.plus(Duration.ofHours(25))), "a day held, once a day has passed")
        assertEquals(2, reign(start.plus(Duration.ofHours(49))))
    }

    @Test
    fun `a moment before the kept one, or a new season, is worked out again`() {
        val later = hall.view(start.plus(Duration.ofHours(30)), pat)
        val earlier = hall.view(start.plusSeconds(60), pat)
        assertNotSame(later.records, earlier.records)
        assertNull(earlier.records.firstOrNull { it.key == "belt-reign" })
        // Spec 0142: December and January are one season; February starts the next.
        val february = hall.view(Instant.parse("2027-02-02T12:00:00Z"), pat)
        assertEquals("2027-02", february.season.month, "the new season")
        assertEquals(listOf("2026-12"), february.past.map { it.month })
    }
}
