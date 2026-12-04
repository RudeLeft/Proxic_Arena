package net.barnflix.proxic.hall

import java.time.Duration
import java.time.Instant
import java.time.YearMonth
import java.time.ZoneOffset
import java.util.UUID
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

/**
 * Spec 0142 -- the Belt's clock is three days (F-0142-A), and a season is two
 * months from December 2026 (F-0142-C, F-0142-D); the Hall's kept walk is
 * worked out again when a two-month season ends (Phase 11 limits).
 */
class HallSeasons0142Test {
    private val ids = HashMap<String, UUID>()
    private val names = HashMap<UUID, String>()

    private fun id(name: String): UUID {
        val made = ids.getOrPut(name) { UUID.nameUUIDFromBytes(name.toByteArray()) }
        names[made] = name
        return made
    }

    private fun name(id: String?) = id?.let { names[UUID.fromString(it)] }

    /** [winner] beat [loser] at [at], on [turn]. */
    private fun game(
        winner: String,
        loser: String,
        at: Instant,
        turn: Int = 10,
    ) = HallGame(
        UUID.randomUUID(),
        at,
        listOf(
            HallSeat(id(winner), 1, HallDeck("$winner deck", "$winner deck", null, null)),
            HallSeat(id(loser), 2, HallDeck("$loser deck", "$loser deck", null, null)),
        ),
        1,
        turn,
        null,
    )

    /** [count] games an hour apart from [from]: [winner] beating [loser]. */
    private fun games(
        winner: String,
        loser: String,
        from: String,
        count: Int = 5,
        turn: Int = 10,
    ): List<HallGame> {
        val start = Instant.parse(from)
        return (0 until count).map { game(winner, loser, start.plus(Duration.ofHours(it.toLong())), turn) }
    }

    private fun hall(
        games: List<HallGame>,
        resets: List<Instant> = emptyList(),
    ) = Hall(games, ZoneOffset.UTC, resets) { true }

    private fun HallView.holders(key: String): List<Pair<String?, String>> =
        badges
            .firstOrNull { it.key == key }
            ?.holders
            .orEmpty()
            .map { name(it.userId) to it.at }

    // --- F-0142-A: the Belt's three days ---------------------------------------

    @Test
    fun `F-0142-A an idle holder hands the Belt on after three days, not at two days and 23 hours`() {
        assertEquals(Duration.ofDays(3), Belt.IDLE)
        val taken = Instant.parse("2026-12-07T20:00:00Z")
        val played =
            listOf(game("Pat", "Ash", taken)) +
                // Bree leads the season, in games Pat is not in.
                games("Bree", "Ash", "2026-12-08T10:00:00Z", count = 2)
        val hall = hall(played)
        val due = taken.plus(Duration.ofDays(3))
        val before = hall.view(taken.plus(Duration.ofDays(2)).plus(Duration.ofHours(23)), id("Pat"))
        assertEquals("Pat", name(before.belt.holder), "two days and 23 hours: still Pat's")
        assertEquals(due.toString(), before.belt.defendBy, "defend by: three days after the last game")
        assertEquals(3, before.belt.idleDays)
        assertEquals("Pat", name(hall.view(due.minusSeconds(1), id("Pat")).belt.holder))
        val after = hall.view(due.plusSeconds(1), id("Pat"))
        assertEquals("Bree", name(after.belt.holder), "three days idle: the season's leader takes it")
        assertEquals("belt", after.latest.first().kind)
        assertEquals(due.toString(), after.latest.first().at)
    }

    @Test
    fun `F-0142-A a game in time keeps the Belt and moves the date on three days`() {
        val taken = Instant.parse("2026-12-07T20:00:00Z")
        val again = taken.plus(Duration.ofDays(2))
        val played =
            listOf(game("Pat", "Ash", taken), game("Pat", "Ash", again)) +
                games("Bree", "Ash", "2026-12-08T10:00:00Z", count = 2)
        val view = hall(played).view(taken.plus(Duration.ofDays(4)), id("Pat"))
        assertEquals("Pat", name(view.belt.holder))
        assertEquals(1, view.belt.defences)
        assertEquals(again.plus(Duration.ofDays(3)).toString(), view.belt.defendBy)
    }

    // --- F-0142-C: two-month seasons ----------------------------------------------

    @Test
    fun `F-0142-C months to seasons -- one month through November 2026, then pairs from December`() {
        fun start(month: String) = Seasons.startOf(YearMonth.parse(month)).toString()
        assertEquals(YearMonth.of(2026, 12), Seasons.TWO_MONTHS_FROM)
        assertEquals("2026-10", start("2026-10"))
        assertEquals("2026-11", start("2026-11"))
        assertEquals("2026-12", start("2026-12"))
        assertEquals("2026-12", start("2027-01"))
        assertEquals("2027-02", start("2027-02"))
        assertEquals("2027-02", start("2027-03"))
        assertEquals("2027-04", start("2027-05"))
        assertEquals("2027-10", start("2027-11"))
        assertEquals("2027-12", start("2027-12"))
        assertEquals("2027-12", start("2028-01"))
        assertEquals("2026-11", Seasons.label(YearMonth.of(2026, 11)))
        assertEquals("2026-12/2027-01", Seasons.label(YearMonth.of(2026, 12)))
        val seasons = Seasons(emptyList(), ZoneOffset.UTC)
        assertEquals(Instant.parse("2026-12-01T00:00:00Z"), seasons.endsAt(YearMonth.of(2026, 11)))
        assertEquals(Instant.parse("2027-02-01T00:00:00Z"), seasons.endsAt(YearMonth.of(2026, 12)))
        assertEquals(Instant.parse("2027-04-01T00:00:00Z"), seasons.endsAt(YearMonth.of(2027, 2)))
        assertEquals(Instant.parse("2028-02-01T00:00:00Z"), seasons.endsAt(YearMonth.of(2027, 12)))
    }

    /** Games in October and November (one-month seasons), December and January (one), February. */
    private val acrossTheChange =
        games("Pat", "Ash", "2026-10-05T10:00:00Z") +
            games("Ash", "Pat", "2026-11-05T10:00:00Z") +
            // December + January: Pat three in December and three in January; Ash two then five.
            games("Pat", "Ash", "2026-12-05T10:00:00Z", count = 3) +
            games("Ash", "Pat", "2026-12-20T10:00:00Z", count = 2) +
            games("Pat", "Ash", "2027-01-05T10:00:00Z", count = 3) +
            games("Ash", "Pat", "2027-01-20T10:00:00Z", count = 5) +
            games("Bree", "Ash", "2027-02-03T10:00:00Z", count = 1)

    @Test
    fun `F-0142-C December and January are one season, numbered on from November, with its trophies`() {
        val hall = hall(acrossTheChange)
        val january = hall.view(Instant.parse("2027-01-25T12:00:00Z"), id("Pat"))
        assertEquals(3, january.season.number, "October 1, November 2, December and January 3")
        assertEquals("2026-12", january.season.month)
        assertEquals("2027-01", january.season.lastMonth)
        assertEquals("2027-02-01T00:00:00Z", january.season.endsAt)
        assertEquals(13, january.season.games, "December's five and January's eight")
        assertEquals(listOf("2026-10", "2026-11"), january.past.map { it.month }, "Past seasons unchanged")
        assertEquals(listOf(null, null), january.past.map { it.lastMonth }, "one month each")
        assertEquals(listOf(1, 2), january.past.map { it.number })
        assertEquals("2026-11-01T00:00:00Z", january.past.first().endsAt)
        assertEquals("2026-12-01T00:00:00Z", january.past.last().endsAt)
        assertEquals(listOf("Pat", "Ash"), january.past.map { name(it.places.first().userId) })

        val february = hall.view(Instant.parse("2027-02-10T12:00:00Z"), id("Pat"))
        assertEquals(4, february.season.number)
        assertEquals("2027-02" to "2027-03", february.season.month to february.season.lastMonth)
        assertEquals("2027-04-01T00:00:00Z", february.season.endsAt)
        val twoMonths = february.past.last()
        assertEquals(3 to "2026-12", twoMonths.number to twoMonths.month)
        assertEquals("2027-01", twoMonths.lastMonth)
        assertEquals(13, twoMonths.games)
        // Pat won six of the season's 13, Ash seven: Ash first, over both months.
        assertEquals(listOf("Ash", "Pat"), twoMonths.places.map { name(it.userId) })
        assertEquals(listOf(7, 6), twoMonths.places.map { it.wins })
    }

    @Test
    fun `F-0142-C a November view is the one-month season it always was`() {
        val november = hall(acrossTheChange).view(Instant.parse("2026-11-20T12:00:00Z"), id("Pat"))
        assertEquals(2 to "2026-11", november.season.number to november.season.month)
        assertNull(november.season.lastMonth)
        assertEquals("2026-12-01T00:00:00Z", november.season.endsAt)
    }

    // --- F-0142-D: season badges and records --------------------------------------

    @Test
    fun `F-0142-D Podium and the other season badges are earned at the end of January, not December`() {
        // Cole and Dee play only in December: one-month seasons would have
        // handed out their trophies on 1 January.
        val hall = hall(acrossTheChange + games("Cole", "Dee", "2026-12-10T10:00:00Z"))
        val midJanuary = hall.view(Instant.parse("2027-01-15T12:00:00Z"), id("Pat"))
        assertTrue(midJanuary.holders("podium").none { it.first == "Cole" || it.first == "Dee" })
        assertTrue(midJanuary.holders("season-champion").none { it.first == "Cole" })
        assertTrue(midJanuary.holders("perfect-season").none { it.first == "Cole" })
        // October's and November's seasons ended on 1 November and 1 December, as they always did.
        assertTrue(("Pat" to "2026-11-01T00:00:00Z") in midJanuary.holders("season-champion"))
        assertTrue(("Ash" to "2026-12-01T00:00:00Z") in midJanuary.holders("season-champion"))

        val march = hall.view(Instant.parse("2027-03-01T12:00:00Z"), id("Pat"))
        val ended = "2027-02-01T00:00:00Z"
        assertTrue(("Cole" to ended) in march.holders("podium"), "Podium at the end of January")
        assertTrue(("Cole" to ended) in march.holders("season-champion"), "five won, none lost: first")
        assertTrue(("Cole" to ended) in march.holders("perfect-season"))
        assertTrue(("Dee" to ended) in march.holders("wooden-spoon"), "last of the four ranked")
        assertTrue(march.badges.flatMap { it.holders }.none { it.at.startsWith("2027-01-01") })
    }

    @Test
    fun `F-0142-D Most wins in a season counts both months, and Speed Demon this season reaches back to December`() {
        val games =
            games("Pat", "Ash", "2026-12-05T10:00:00Z", count = 4, turn = 4) +
                games("Pat", "Ash", "2027-01-05T10:00:00Z", count = 4)
        val january = hall(games).view(Instant.parse("2027-01-20T12:00:00Z"), id("Pat"))
        val most = january.records.first { it.key == "season-wins" }
        assertEquals("Pat" to 8, name(most.userId) to most.value, "December's four and January's four")
        assertEquals("2026-12/2027-01", most.detail)
        val pat = january.board.first { name(it.userId) == "Pat" }
        assertTrue("speed-demon" in pat.badges.map { it.key }, "a December turn-four win is this season's")
    }

    // --- Phase 11 limits: the kept walk and the season's end ---------------------

    @Test
    fun `the kept walk holds until the two-month season ends, not the end of December`() {
        val played = games("Pat", "Ash", "2026-12-05T10:00:00Z")
        // A reset leaves nobody holding the Belt: no defend-by date, no open reign.
        val resets = listOf(Instant.parse("2026-12-06T10:00:00Z"))
        val seasons = Seasons(played, ZoneOffset.UTC)
        val kept = HallKept(played, seasons, ZoneOffset.UTC, resets, { true })
        val now = Instant.parse("2026-12-20T12:00:00Z")
        val walked = kept.at(now, seasons.seasonOf(now))
        assertEquals(Instant.parse("2027-02-01T00:00:00Z"), walked.holds.second)
        val hall = hall(played, resets)
        assertEquals("2026-12", hall.view(Instant.parse("2027-01-01T00:01:00Z"), id("Pat")).season.month)
        val after = hall.view(Instant.parse("2027-02-01T00:01:00Z"), id("Pat"))
        assertEquals("2027-02", after.season.month, "worked out again when the season ended")
        assertEquals(listOf("2026-12"), after.past.map { it.month })
        assertTrue(after.holders("podium").any { it.first == "Pat" }, "and its trophies handed out")
    }
}
