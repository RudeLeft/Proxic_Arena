package net.barnflix.proxic.hall

import net.barnflix.proxic.hall.HallFixtures.game
import net.barnflix.proxic.hall.HallFixtures.id
import java.time.Instant
import java.time.ZoneId
import java.util.UUID
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

/** Commander games for 3 and 4 in the Hall: the winner gains a game for 2's worth and the losers share it. */
class HallForFourTest {
    private val zone = ZoneId.of("UTC")
    private val now = Instant.parse("2026-12-30T20:00:00Z")

    /** The first of [players] beat the rest; [quit] conceded while the others played on. */
    private fun four(
        vararg players: String,
        at: String = "2026-12-29T18:00:00Z",
        draw: Boolean = false,
        quit: Set<String> = emptySet(),
    ) = HallGame(
        UUID.randomUUID(),
        Instant.parse(at),
        players.mapIndexed { index, who ->
            HallSeat(id(who), index + 1, HallDeck("$who deck", "$who deck", null, null), HallNumbers(damageDealt = 30))
        },
        if (draw) null else 1,
        40,
        null,
        startedAt = Instant.parse(at).minusSeconds(3600),
        commander = true,
        quitSeats = quit.map { players.indexOf(it) + 1 }.toSet(),
    )

    private fun view(
        games: List<HallGame>,
        out: Set<String> = emptySet(),
    ) = Hall(games, zone) { who -> out.none { id(it) == who } }.view(now, id("Pat"))

    @Test
    fun `the winner gains what a game for 2 gives, and the losers share the cost`() {
        val table = RatingTable()
        assertEquals(16, table.play(four("Pat", "Sam", "Ash", "Cole")))
        assertEquals(1016, table.line(id("Pat")).rating)
        // 16 over 3: 6, 5 and 5, so no point is made or lost.
        val cost = listOf("Sam", "Ash", "Cole").map { 1000 - table.line(id(it)).rating }
        assertEquals(listOf(5, 5, 6), cost.sorted())
        assertEquals(listOf(1, 1, 1), listOf("Sam", "Ash", "Cole").map { table.line(id(it)).losses })
    }

    @Test
    fun `an odd point is the best rated loser's`() {
        assertEquals(listOf(5, 6, 5), Elo.shares(16, listOf(990, 1100, 1000)))
        assertEquals(listOf(6, 6), Elo.shares(12, listOf(900, 1100)))
        assertEquals(listOf(16), Elo.shares(16, listOf(1000)))
    }

    @Test
    fun `whoever wins a game the Belt holder played in takes it`() {
        val games =
            listOf(
                game("Sam", "Ash", "2026-10-20T12:00:00Z"),
                four("Pat", "Ash", "Cole", "Sam", at = "2026-10-28T12:00:00Z"),
            )
        assertEquals(id("Pat"), Hall(games, zone) { true }.belt(Instant.parse("2026-10-28T13:00:00Z")).holder)
    }

    @Test
    fun `one game for 4 is one game, and Latest names everybody the winner beat`() {
        val view = view(listOf(four("Pat", "Sam", "Ash", "Cole")))
        assertEquals(1, view.season.games)
        assertEquals(listOf("Pat", "Sam", "Ash", "Cole").map { id(it).toString() }, view.latest.single().players)
        assertEquals(
            listOf("Sam", "Ash", "Cole").joinToString(" ") { id(it).toString() },
            view.records.single { it.key == RecordCounts.LONGEST_GAME }.detail,
        )
        // Who Sam last played: the one who won. Who Pat did: all 3.
        val last = view.qualifying.associate { it.userId to it.last!!.opponents }
        assertEquals(listOf(id("Pat").toString()), last[id("Sam").toString()])
        assertEquals(3, last[id("Pat").toString()]!!.size)
    }

    @Test
    fun `a rivalry is between the winner and each player they beat, never between 2 losers`() {
        val view = view(listOf(four("Pat", "Sam", "Ash")))
        val names = listOf("Pat", "Sam", "Ash").associateBy { id(it).toString() }
        assertEquals(
            setOf(setOf("Pat", "Sam"), setOf("Pat", "Ash")),
            view.rivalries.map { setOf(names[it.a], names[it.b]) }.toSet(),
        )
        assertTrue(view.rivalries.all { it.aWins + it.bWins == 1 && it.draws == 0 })
        // A player who has gone takes only their own pairs along.
        assertEquals(1, view(listOf(four("Pat", "Sam", "Ash")), out = setOf("Ash")).rivalries.size)
    }

    @Test
    fun `a draw is a draw for everybody and moves no rating`() {
        val table = RatingTable()
        assertEquals(0, table.play(four("Pat", "Sam", "Ash", draw = true)))
        assertTrue(table.all.all { it.rating == 1000 && it.draws == 1 })
    }

    @Test
    fun `who conceded while the others played on earns nothing by it, and has conceded`() {
        val games =
            List(10) { four("Pat", "Sam", "Ash", at = "2026-12-29T1$it:00:00Z", quit = setOf("Sam")) }
        val walk = HallWalk(games, Seasons(games, zone), java.time.YearMonth.parse("2026-12"), zone) { true }
        assertEquals(listOf(10, 0, 10), listOf("Pat", "Sam", "Ash").map { walk.counts.playedOut(id(it)) })
        assertTrue(walk.counts.hasConceded(id("Sam")))
        assertFalse(walk.counts.hasConceded(id("Ash")))
        // A loss for them all the same.
        assertEquals(10, walk.season.line(id("Sam")).losses)
    }

    @Test
    fun `the saved result says who left early`() {
        val saved = "winner:seat 2 on turn 44 (seat 4 conceded) (seat 1 left early) (seat 3 left early)"
        assertEquals(setOf(1, 3), HallGame.quitSeats(saved))
        assertEquals(Triple(2, 44, 4), HallGame.result(saved))
        assertEquals(emptySet(), HallGame.quitSeats("winner:seat 2 on turn 9 (seat 1 conceded)"))
    }
}
