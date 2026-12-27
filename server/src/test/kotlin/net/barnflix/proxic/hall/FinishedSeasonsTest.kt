package net.barnflix.proxic.hall

import net.barnflix.proxic.hall.HallFixtures.game
import net.barnflix.proxic.hall.HallFixtures.id
import net.barnflix.proxic.hall.HallFixtures.wins
import java.time.Instant
import java.time.ZoneOffset
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

/** What a finished season keeps, whose accounts count, and who is ahead on a tie. */
class FinishedSeasonsTest {
    private fun view(
        games: List<HallGame>,
        now: String,
        disabled: String? = null,
    ) = Hall(games, ZoneOffset.UTC) { it != disabled?.let(::id) }.view(Instant.parse(now), id("Bree"))

    private fun HallView.holders(key: String) = badges.firstOrNull { it.key == key }?.holders.orEmpty()

    private fun HallView.has(
        who: String,
        badge: String,
    ) = holders(badge).any { it.userId == id(who).toString() }

    @Test
    fun `disabling a finished season's champion changes no trophy, no badge and no Belt history`() {
        // Ash had the most wins before the Belt began, won October, and was handed the Belt once more in November.
        val games =
            wins("Ash", "Cole", "2026-10-05T10:00:00Z") + wins("Bree", "Dee", "2026-10-06T10:00:00Z") +
                game("Ash", "Bree", "2026-10-07T10:00:00Z") + wins("Ash", "Dee", "2026-11-02T10:00:00Z") +
                wins("Bree", "Cole", "2026-11-03T10:00:00Z") + game("Cole", "Ash", "2026-11-04T10:00:00Z") +
                wins("Bree", "Dee", "2026-12-05T10:00:00Z") + wins("Ash", "Dee", "2026-12-06T10:00:00Z", count = 6)

        fun beltAndResults(disabled: String?) =
            view(games, "2026-12-04T10:00:00Z", disabled).let { it.belt to it.latest }
        val quiet = beltAndResults(null)
        assertTrue(
            quiet.second.any { it.kind == "belt" && it.players.first() == id("Ash").toString() },
            "the Belt passed on to Ash without a game",
        )
        assertEquals(quiet, beltAndResults("Ash"))

        val now = "2026-12-06T18:00:00Z"
        val before = view(games, now)
        val after = view(games, now, disabled = "Ash")
        assertEquals(
            id("Ash").toString(),
            before.past
                .first()
                .places
                .first()
                .userId,
            "Ash won October",
        )
        assertEquals(before.past, after.past, "every place, Ash's too")
        assertEquals(before.belt, after.belt)
        assertEquals(before.latest, after.latest)
        for (badge in listOf("season-champion", "podium", "wooden-spoon", "perfect-season", "clean-sweep", "usurper")) {
            assertEquals(
                before.holders(badge).filter { it.userId != id("Ash").toString() },
                after.holders(badge),
                "$badge: nobody gains or loses it",
            )
        }
        assertFalse(after.board.any { it.userId == id("Ash").toString() }, "but Ash leaves this season's board")
        assertFalse(after.season.places.any { it.userId == id("Ash").toString() }, "and its podium")
    }

    @Test
    fun `a draw does not lose a tie to somebody who got there later`() {
        val table =
            RatingTable.of(
                listOf(
                    game("Ash", "Cole", "2026-12-01T10:00:00Z"),
                    game("Bree", "Dee", "2026-12-03T10:00:00Z"),
                    game("Ash", "Eve", "2026-12-05T10:00:00Z", draw = true),
                ),
            )
        val (first, second) = table.ranked(1)
        assertEquals(first.rating to first.wins, second.rating to second.wins, "level with each other")
        assertEquals(id("Ash"), first.userId, "Ash got there first")
    }

    @Test
    fun `beating the leader the board shows is a Giant Slayer, with a disabled player rated higher`() {
        val games =
            wins("Zed", "Dee", "2026-12-01T10:00:00Z", count = 9) + wins("Ash", "Dee", "2026-12-02T10:00:00Z") +
                game("Bree", "Ash", "2026-12-03T10:00:00Z")
        val now = "2026-12-03T11:00:00Z"
        assertTrue(view(games, now, disabled = "Zed").has("Bree", "giant-slayer"))
        assertFalse(view(games, now).has("Bree", "giant-slayer"), "with Zed on the board, Zed leads")
    }

    @Test
    fun `Latest lists two results of the same second newest first`() {
        val games = listOf(game("Ash", "Bree", "2026-12-01T10:00:00Z"), game("Cole", "Dee", "2026-12-01T10:00:00.500Z"))
        val latest = view(games, "2026-12-01T11:00:00Z").latest
        assertEquals(listOf("Cole", "Ash").map { id(it).toString() }, latest.map { it.players.first() })
    }
}
