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

/** What the leaderboard's rows say, how long the short lists are, and what a concession still counts for. */
class HallBoardTest {
    private fun view(
        games: List<HallGame>,
        now: String,
        disabled: String? = null,
    ) = Hall(games, ZoneOffset.UTC) { it != disabled?.let(::id) }.view(Instant.parse(now), id("Ash"))

    private fun ids(vararg names: String) = names.map { id(it).toString() }

    @Test
    fun `a row says how many places its player went up or down since yesterday`() {
        val yesterday =
            wins("Ash", "Dee", "2026-12-01T10:00:00Z", count = 7) + wins("Bree", "Dee", "2026-12-02T10:00:00Z")
        val today =
            wins("Bree", "Dee", "2026-12-05T10:00:00Z", count = 6) + wins("Cole", "Dee", "2026-12-05T20:00:00Z")
        val board = view(yesterday + today, "2026-12-06T09:00:00Z").board
        assertEquals(ids("Bree", "Ash", "Cole", "Dee"), board.map { it.userId })
        assertEquals(listOf(1, -1, null, -1), board.map { it.move }, "up one, down one, new to the board, down one")
    }

    @Test
    fun `All Time ranks every season's games together, with no places gone up or down`() {
        val games =
            wins("Ash", "Dee", "2026-10-05T10:00:00Z", count = 9) + wins("Bree", "Dee", "2026-12-02T10:00:00Z")
        val view = view(games, "2026-12-06T09:00:00Z")
        assertEquals(ids("Bree", "Dee"), view.board.map { it.userId }, "Ash has not played this season")
        assertEquals(ids("Ash", "Bree", "Dee"), view.allTime.map { it.userId })
        assertEquals(14, view.allTime.last().losses, "both seasons' games")
        assertTrue(view.allTime.all { it.move == null })
    }

    @Test
    fun `a disabled player leaves the board, All Time and those still playing in`() {
        val games =
            wins("Ash", "Dee", "2026-12-01T10:00:00Z") + wins("Bree", "Cole", "2026-12-02T10:00:00Z", count = 3)
        val before = view(games, "2026-12-03T09:00:00Z")
        assertTrue(ids("Dee").single() in before.board.map { it.userId } && before.allTime.size == 2)
        val without = view(games, "2026-12-03T09:00:00Z", disabled = "Dee")
        assertEquals(ids("Ash"), without.board.map { it.userId })
        assertEquals(ids("Ash"), without.allTime.map { it.userId })
        assertFalse(
            view(games, "2026-12-03T09:00:00Z", disabled = "Cole").qualifying.any { it.userId == ids("Cole").single() },
        )
        assertTrue(before.qualifying.any { it.userId == ids("Cole").single() })
    }

    @Test
    fun `Latest shows eight results and Rivalries five`() {
        val pairs = listOf("Bree", "Cole", "Dee", "Eve", "Finn", "Gus")
        val games = pairs.flatMapIndexed { day, who -> wins("Ash", who, "2026-12-0${day + 1}T10:00:00Z") }
        val view = view(games, "2026-12-07T09:00:00Z")
        assertEquals(8, view.latest.size)
        assertEquals(games.last().endedAt.toString(), view.latest.first().at, "the newest first")
        assertEquals(5, view.rivalries.size)
    }

    @Test
    fun `a conceded win counts for the season's places and Perfect Season`() {
        val games = wins("Ash", "Dee", "2026-10-05T10:00:00Z").map { it.copy(concededSeat = 2) }
        val view = view(games, "2026-11-02T09:00:00Z")
        assertEquals(
            ids("Ash").single(),
            view.past
                .single()
                .places
                .first()
                .userId,
        )
        val perfect = view.badges.first { it.key == "perfect-season" }
        assertEquals(ids("Ash"), perfect.holders.map { it.userId })
    }

    @Test
    fun `the Belt starts with the most wins, then the fewer games, then who got there first`() {
        val now = "2026-11-01T01:00:00Z"
        val more =
            wins("Bree", "Dee", "2026-10-06T10:00:00Z", count = 3) + wins("Ash", "Dee", "2026-10-07T10:00:00Z", 2)
        assertEquals(ids("Bree").single(), view(more, now).belt.holder)
        val level = wins("Bree", "Dee", "2026-10-06T10:00:00Z", 2) + wins("Ash", "Dee", "2026-10-07T10:00:00Z", 2)
        assertEquals(ids("Bree").single(), view(level, now).belt.holder, "Bree got there first")
        val busier = level + game("Dee", "Bree", "2026-10-08T10:00:00Z")
        assertEquals(ids("Ash").single(), view(busier, now).belt.holder, "Ash needed fewer games")
    }
}
