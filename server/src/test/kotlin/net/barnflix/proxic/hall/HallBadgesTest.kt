package net.barnflix.proxic.hall

import java.time.Duration
import java.time.Instant
import java.time.ZoneOffset
import java.util.UUID
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

/**
 * Spec 0135 -- the fifteen new badges and seven new records, from the games
 * already saved. F-0135-A: for each, a game list that just earns it and one
 * that just misses it. F-0135-B: a game ended by a concession earns no badge
 * and sets no record.
 */
class HallBadgesTest {
    private val ids = HashMap<String, UUID>()
    private val names = HashMap<UUID, String>()

    private fun id(name: String): UUID {
        val made = ids.getOrPut(name) { UUID.nameUUIDFromBytes(name.toByteArray()) }
        names[made] = name
        return made
    }

    private fun name(id: String?) = id?.let { names[UUID.fromString(it)] }

    private var clock = Instant.parse("2026-11-02T12:00:00Z")

    /** A game [a] against [b], an hour after the last; [won] names the winner, null for a draw. */
    private fun game(
        a: String,
        b: String,
        won: String?,
        turn: Int = 10,
        deckA: String = "$a deck",
        conceded: String? = null,
        at: Instant? = null,
        minutes: Long? = 20,
        card: String? = null,
    ): HallGame {
        clock = at ?: clock.plusSeconds(3600)
        val seats =
            listOf(
                HallSeat(id(a), 1, HallDeck(deckA, deckA, null, null)),
                HallSeat(id(b), 2, HallDeck("$b deck", "$b deck", null, null)),
            )
        val seatOf = { who: String? -> seats.firstOrNull { it.userId == who?.let(::id) }?.seat }
        val started = minutes?.let { clock.minus(Duration.ofMinutes(it)) }
        return HallGame(UUID.randomUUID(), clock, seats, seatOf(won), turn, seatOf(conceded), started, card)
    }

    private fun view(
        games: List<HallGame>,
        now: Instant = clock,
        viewer: String = "Pat",
    ) = Hall(games, ZoneOffset.UTC) { true }.view(now, id(viewer))

    /** Who has [key] on the wall. */
    private fun HallView.holders(key: String) = badges.firstOrNull { it.key == key }?.holders.orEmpty()

    private fun HallView.has(
        who: String,
        key: String,
    ) = holders(key).any { name(it.userId) == who }

    private fun HallView.record(key: String) =
        records.firstOrNull { it.key == key }?.let { name(it.userId) to it.value }

    private fun wins(
        n: Int,
        by: String = "Pat",
        over: String = "Ash",
        turn: Int = 10,
    ) = (1..n).map { game(by, over, by, turn = turn) }

    // --- F-0135-A, badges -------------------------------------------------

    @Test
    fun `First Blood -- the first win earns it, a draw does not`() {
        val earned = view(listOf(game("Pat", "Ash", null), game("Pat", "Ash", "Pat")))
        assertTrue(earned.has("Pat", "first-blood"))
        assertFalse(earned.has("Ash", "first-blood"), "losing earns nothing")
        val missed = view(listOf(game("Pat", "Ash", null), game("Pat", "Ash", null)))
        assertFalse(missed.has("Pat", "first-blood"))
        assertEquals(earned.latest.first().at, earned.holders("first-blood").single().at, "the date it was earned")
    }

    @Test
    fun `Regular, Veteran, Centurion -- 10, 25 and 100 games, one badge that levels up`() {
        fun level(n: Int) =
            view((1..n).map { game("Pat", "Ash", if (it % 2 == 0) "Pat" else "Ash") })
                .holders("games")
                .firstOrNull { name(it.userId) == "Pat" }
                ?.level
        assertNull(level(9), "nine games: not yet")
        assertEquals(1, level(10))
        assertEquals(1, level(24))
        assertEquals(2, level(25))
        assertEquals(2, level(99))
        assertEquals(3, level(100))
        val nine = view((1..9).map { game("Pat", "Ash", "Pat") })
        val progress = nine.progress.first { it.key == "games" }
        assertEquals(9 to 10, progress.have to progress.need, "how close Pat is")
        assertEquals(
            "Veteran",
            view((1..25).map { game("Pat", "Ash", "Pat") })
                .board
                .first()
                .badges
                .first {
                    it.key ==
                        "games"
                }.label,
        )
    }

    @Test
    fun `Usurper -- taking the Belt from its holder, not from nobody`() {
        // No game before the Belt began: the first winner takes it from nobody.
        val missed = view(listOf(game("Pat", "Ash", "Pat")))
        assertEquals("Pat", name(missed.belt.holder))
        assertFalse(missed.has("Pat", "usurper"), "taken from nobody")
        val earned = view(listOf(game("Pat", "Ash", "Pat"), game("Ash", "Pat", "Ash")))
        assertTrue(earned.has("Ash", "usurper"))
        val kept = view(listOf(game("Pat", "Ash", "Pat"), game("Ash", "Pat", "Ash"), game("Pat", "Ash", "Pat")))
        assertTrue(kept.has("Ash", "usurper"), "kept for ever, after the Belt is gone again")
    }

    @Test
    fun `Iron Wall -- three defences in one reign`() {
        val earned = view(wins(4))
        assertEquals(3, earned.belt.defences)
        assertTrue(earned.has("Pat", "iron-wall"))
        val missed = view(wins(3))
        assertFalse(missed.has("Pat", "iron-wall"), "two defences")
        // Two, lose it, take it back, one more: never three in one reign.
        val split = view(wins(3) + game("Ash", "Pat", "Ash") + wins(2))
        assertFalse(split.has("Pat", "iron-wall"))
        assertEquals(
            2 to 3,
            missed.progress
                .first {
                    it.key == "iron-wall"
                }.let { it.have to it.need },
            "the holder's progress",
        )
    }

    /** October: A, B, C and D ranked (four), with A first and D last. */
    private fun october(players: List<String> = listOf("A", "B", "C")): List<HallGame> {
        var day = 1
        return (1..5).flatMap { round ->
            players.mapIndexed { index, p ->
                // A wins all five, B four, C three: A first.
                val won = if (round <= 5 - index) p else "D"
                game(p, "D", won, at = Instant.parse("2026-10-%02dT10:00:00Z".format(day++)))
            }
        }
    }

    @Test
    fun `Season Champion, Podium and Wooden Spoon -- finished seasons only`() {
        val games = october()
        val november = view(games, Instant.parse("2026-11-03T00:00:00Z"), "A")
        val places =
            november.past
                .single()
                .places
                .associate { it.place to name(it.userId) }
        assertTrue(november.has(places[1]!!, "season-champion"))
        assertFalse(november.has(places[2]!!, "season-champion"))
        listOf(1, 2, 3).forEach { assertTrue(november.has(places[it]!!, "podium"), "place $it") }
        assertFalse(november.has(places[4]!!, "podium"))
        assertTrue(november.has(places[4]!!, "wooden-spoon"))
        assertEquals(
            "2026-11-01T00:00:00Z",
            november.holders("season-champion").single().at,
            "earned when the season ended",
        )
        // The same games, the season not yet over: nothing yet.
        val stillOctober = view(games, Instant.parse("2026-10-31T23:00:00Z"), "A")
        listOf(
            "season-champion",
            "podium",
            "wooden-spoon",
        ).forEach { assertTrue(stillOctober.holders(it).isEmpty(), it) }
        // Three ranked: no Last place, so no Wooden Spoon.
        val three = view(october(listOf("A", "B")), Instant.parse("2026-11-03T00:00:00Z"), "A")
        assertEquals(
            3,
            three.past
                .single()
                .places.size,
        )
        assertTrue(three.holders("wooden-spoon").isEmpty())
    }

    @Test
    fun `Marathon -- a win that reached turn 20`() {
        assertTrue(view(wins(1, turn = 20)).has("Pat", "marathon"))
        assertFalse(view(wins(1, turn = 19)).has("Pat", "marathon"))
        assertFalse(view(listOf(game("Pat", "Ash", "Ash", turn = 25))).has("Pat", "marathon"), "a loss")
    }

    /** Ash beats Cole until Ash is rated [gap] or more above 1000, then Pat (1000) beats Ash. */
    private fun upset(gap: Int): List<HallGame> {
        val table = RatingTable()
        val climb = mutableListOf<HallGame>()
        while (table.line(id("Ash")).rating - Elo.START < gap) climb += game("Ash", "Cole", "Ash").also(table::play)
        return climb
    }

    @Test
    fun `Upset -- beating a player rated 100 or more above you at the time`() {
        val climb = upset(100)
        assertTrue(view(climb + game("Pat", "Ash", "Pat")).has("Pat", "upset"))
        // One win fewer: Ash is under 100 above Pat.
        assertFalse(view(climb.dropLast(1) + game("Pat", "Ash", "Pat")).has("Pat", "upset"))
        // Exactly 100 above counts: Ash beats Cole three times, Pat loses four to Dee.
        val exact = (1..3).map { game("Ash", "Cole", "Ash") } + (1..4).map { game("Dee", "Pat", "Dee") }
        val table = RatingTable.of(exact)
        assertEquals(100, table.line(id("Ash")).rating - table.line(id("Pat")).rating, "the gap is exactly 100")
        assertTrue(view(exact + game("Pat", "Ash", "Pat")).has("Pat", "upset"))
    }

    @Test
    fun `Nemesis -- the same player beaten five times in a row`() {
        assertTrue(view(wins(5)).has("Pat", "nemesis"))
        assertFalse(view(wins(4)).has("Pat", "nemesis"))
        assertFalse(view(wins(4) + game("Pat", "Ash", null) + wins(1)).has("Pat", "nemesis"), "a draw ends it")
        assertTrue(
            view(wins(3) + wins(1, over = "Bree") + wins(2)).has("Pat", "nemesis"),
            "games with others don't break it",
        )
        assertEquals(4, view(wins(4)).progress.first { it.key == "nemesis" }.have)
    }

    @Test
    fun `Loyal -- ten wins with the same deck`() {
        val same = (1..10).map { game("Pat", "Ash", "Pat", deckA = "Burn") }
        assertTrue(view(same).has("Pat", "loyal"))
        val other = same.dropLast(1) + game("Pat", "Ash", "Pat", deckA = "Elves")
        assertFalse(view(other).has("Pat", "loyal"))
        assertEquals(9 to 10, view(other).progress.first { it.key == "loyal" }.let { it.have to it.need })
    }

    @Test
    fun `Alternate Ending -- a win through a card's own you-win-the-game`() {
        val maniac = listOf(game("Pat", "Ash", "Pat", card = "Laboratory Maniac"))
        assertTrue(view(maniac).has("Pat", "alternate-ending"))
        assertFalse(view(wins(1)).has("Pat", "alternate-ending"))
        // The card comes from the summary MatchRecords writes.
        assertEquals(
            "Laboratory Maniac",
            HallGame.alternateWinCard("winner:seat 1 on turn 7 (has won due to effect of 'Laboratory Maniac')"),
        )
        assertEquals(
            "Jace's Triumph",
            HallGame.alternateWinCard("winner:seat 2 on turn 9 (has won due to effect of 'Jace's Triumph')"),
        )
        assertNull(HallGame.alternateWinCard("winner:seat 1 on turn 7 (has won because all opponents have lost)"))
        assertNull(HallGame.alternateWinCard("winner:seat 1 on turn 7 (seat 2 conceded)"))
    }

    @Test
    fun `Night Owl -- a game finished from midnight to 04 59, the server's time`() {
        val late = listOf(game("Pat", "Ash", "Ash", at = Instant.parse("2026-11-03T04:59:00Z")))
        assertTrue(view(late).has("Pat", "night-owl"), "losing counts: it is finishing a game")
        assertTrue(view(late).has("Ash", "night-owl"))
        assertFalse(
            view(listOf(game("Pat", "Ash", "Pat", at = Instant.parse("2026-11-03T05:00:00Z")))).has("Pat", "night-owl"),
        )
        assertFalse(
            view(listOf(game("Pat", "Ash", "Pat", at = Instant.parse("2026-11-02T23:59:00Z")))).has("Pat", "night-owl"),
        )
        // The server's zone: 04:00 in UTC is 23:00 the day before in New York.
        val york = Hall(late, java.time.ZoneId.of("America/New_York")) { true }.view(clock, id("Pat"))
        assertTrue(york.holders("night-owl").isEmpty())
    }

    @Test
    fun `Iron Man -- five games in one day, the server's time`() {
        fun on(
            day: Int,
            hour: Int,
        ) = game("Pat", "Ash", "Pat", at = Instant.parse("2026-11-%02dT%02d:00:00Z".format(day, hour)))
        assertTrue(view((10..14).map { on(5, it) }).has("Pat", "iron-man"))
        val missed = view((10..13).map { on(5, it) } + on(6, 1))
        assertFalse(missed.has("Pat", "iron-man"))
        assertEquals(4, missed.progress.first { it.key == "iron-man" }.have, "the best day so far")
    }

    @Test
    fun `Peacemaker -- drawing a game`() {
        val drawn = view(listOf(game("Pat", "Ash", null)))
        assertTrue(drawn.has("Pat", "peacemaker") && drawn.has("Ash", "peacemaker"))
        assertFalse(view(wins(1)).has("Pat", "peacemaker"))
    }

    @Test
    fun `every badge has its tier, and the leaderboard lists the best first`() {
        val games = wins(5, turn = 4) + game("Pat", "Ash", null)
        val pat = view(games).board.first { name(it.userId) == "Pat" }
        // Spec 0141: a row's badge carries its tier only where it is not the badge's own.
        val tierOf = { badge: BadgeView ->
            badge.tier ?: BadgeKind.entries
                .first { it.key == badge.key }
                .tier.name
                .lowercase()
        }
        val tiers = pat.badges.map(tierOf)
        assertEquals(tiers.sortedByDescending { listOf("common", "rare", "epic", "legendary").indexOf(it) }, tiers)
        assertEquals("legendary", tierOf(pat.badges.first()))
        assertTrue(pat.badges.any { it.key == "belt" && tierOf(it) == "legendary" })
        assertTrue(pat.badges.all { it.tier == null && it.label == null }, "nothing the catalogue already says")
        assertEquals(
            mapOf(
                "first-blood" to Tier.COMMON,
                "games" to Tier.COMMON,
                // Spec 0141: Nemesis up to Legendary.
                "nemesis" to Tier.LEGENDARY,
                "season-champion" to Tier.LEGENDARY,
            ),
            listOf("first-blood", "games", "nemesis", "season-champion").associateWith { k ->
                BadgeKind.entries
                    .first {
                        it.key ==
                            k
                    }.tier
            },
        )
        assertEquals(
            48,
            BadgeKind.entries.size,
            "today's six, fifteen new (0135), ten from the numbers (0136) and 17 more (0141)",
        )
    }

    @Test
    fun `badges are kept for ever, but On Fire is right now`() {
        val hot = wins(3)
        assertTrue(view(hot).has("Pat", "on-fire"))
        val cooled = view(hot + game("Ash", "Bree", "Ash") + game("Pat", "Ash", "Ash"))
        assertFalse(cooled.has("Pat", "on-fire"), "a loss ends the run")
        assertTrue(cooled.has("Pat", "first-blood"))
        assertEquals(
            view(hot).holders("first-blood").first { name(it.userId) == "Pat" }.at,
            cooled
                .holders("first-blood")
                .first {
                    name(it.userId) ==
                        "Pat"
                }.at,
        )
    }

    @Test
    fun `the wall names nobody new`() {
        val games = (1..5).flatMap { listOf(game("A", "D", "A"), game("B", "D", "B")) } + game("Old", "A", "Old")
        val view = view(games, viewer = "A")
        val bare = view.copy(badges = emptyList(), progress = emptyList())
        assertEquals(bare.named(), view.named(), "the wall's players are not added to named()")
        assertTrue(view.has("Old", "first-blood"), "Old is on the wall, and the page counts them without a face")
    }

    // --- F-0135-A, records ------------------------------------------------

    @Test
    fun `Most games played -- a tie goes to whoever got there first`() {
        val base = listOf(game("Pat", "Ash", "Pat"), game("Pat", "Ash", "Ash"), game("Pat", "Bree", "Pat"))
        assertEquals("Pat" to 3, view(base).record("most-games"))
        // Ash reaches three later: a tie, so Pat keeps it.
        assertEquals("Pat" to 3, view(base + game("Ash", "Cole", "Ash")).record("most-games"))
        assertEquals(
            "Ash" to 4,
            view(base + game("Ash", "Cole", "Ash") + game("Ash", "Cole", "Ash")).record("most-games"),
        )
    }

    @Test
    fun `Most wins in a season -- the best single month`() {
        val oct = (1..3).map { game("Pat", "Ash", "Pat", at = Instant.parse("2026-10-0${it}T10:00:00Z")) }
        val nov = (1..3).map { game("Ash", "Pat", "Ash", at = Instant.parse("2026-11-0${it}T10:00:00Z")) }
        val tie = view(oct + nov)
        assertEquals("Pat" to 3, tie.record("season-wins"))
        assertEquals("2026-10", tie.records.first { it.key == "season-wins" }.detail)
        val more = view(oct + nov + game("Ash", "Pat", "Ash"))
        assertEquals("Ash" to 4, more.record("season-wins"))
    }

    @Test
    fun `Highest rating ever -- the peak, and when`() {
        val climb = wins(3)
        val peakRating = RatingTable.of(climb).line(id("Pat")).rating
        val view = view(climb + wins(1, by = "Ash", over = "Pat"))
        val peak = view.records.first { it.key == "peak-rating" }
        assertEquals("Pat" to peakRating, name(peak.userId) to peak.value, "the peak, not the rating now")
        assertEquals(climb.last().endedAt.toString(), peak.at, "when it was reached")
        // Bree reaches the same rating later: a tie, Pat set it first.
        val tie = view(climb + wins(3, by = "Bree", over = "Cole"))
        assertEquals("Pat", name(tie.records.first { it.key == "peak-rating" }.userId))
        assertEquals(
            "Bree",
            name(
                view(climb + wins(4, by = "Bree", over = "Cole"))
                    .records
                    .first {
                        it.key ==
                            "peak-rating"
                    }.userId,
            ),
        )
    }

    @Test
    fun `Biggest upset -- the largest gap a lower-rated player overcame`() {
        val climb = upset(100)
        val gap = RatingTable.of(climb).line(id("Ash")).rating - Elo.START
        val view = view(climb + game("Pat", "Ash", "Pat"))
        assertEquals("Pat" to gap, view.record("biggest-upset"))
        assertEquals("Ash", name(view.records.first { it.key == "biggest-upset" }.detail))
        // A win by the higher-rated player is no upset.
        assertNull(view(climb).record("biggest-upset"))
    }

    @Test
    fun `Longest Belt reign -- the most days held`() {
        val start = Instant.parse("2026-11-01T10:00:00Z")
        val games =
            listOf(
                game("Pat", "Ash", "Pat", at = start),
                // Spec 0142: a holder must finish a game every three days, so each defends in time.
                game("Pat", "Ash", "Pat", at = start.plus(Duration.ofDays(2))),
                game("Pat", "Ash", "Pat", at = start.plus(Duration.ofDays(4))),
                game("Ash", "Pat", "Ash", at = start.plus(Duration.ofDays(5))),
                game("Ash", "Pat", "Ash", at = start.plus(Duration.ofDays(7))),
                game("Ash", "Pat", "Ash", at = start.plus(Duration.ofDays(9))),
            )
        // Pat held it five days; Ash has held it four so far.
        val now = start.plus(Duration.ofDays(9)).plusSeconds(60)
        assertEquals("Pat" to 5, view(games, now).record("belt-reign"))
        // Ash reaches five days a day later: a tie, Pat set it first.
        assertEquals("Pat" to 5, view(games, start.plus(Duration.ofDays(10)).plusSeconds(60)).record("belt-reign"))
        assertEquals("Ash" to 6, view(games, start.plus(Duration.ofDays(11)).plusSeconds(60)).record("belt-reign"))
    }

    @Test
    fun `Most Belt defences -- wins while holding it, in one reign`() {
        assertEquals("Pat" to 3, view(wins(4)).record("belt-defences"))
        val later = wins(4) + game("Ash", "Pat", "Ash") + wins(3, by = "Ash", over = "Pat")
        assertEquals("Pat" to 3, view(later).record("belt-defences"), "Ash's three is a tie, set later")
        assertNull(view(wins(1)).record("belt-defences"), "no defence yet")
    }

    @Test
    fun `Longest game by time -- start to end, a game with no start time skipped`() {
        val games = listOf(game("Pat", "Ash", "Pat", minutes = 90), game("Ash", "Pat", "Ash", minutes = 89))
        assertEquals("Pat" to 90, view(games).record("longest-time"))
        assertEquals("Pat" to 90, view(games + game("Ash", "Pat", "Ash", minutes = 90)).record("longest-time"), "a tie")
        assertEquals("Ash" to 91, view(games + game("Ash", "Pat", "Ash", minutes = 91)).record("longest-time"))
        assertNull(view(listOf(game("Pat", "Ash", "Pat", minutes = null))).record("longest-time"))
        // Pat equals their own record later: the date stays the first time.
        val again = view(games + game("Pat", "Ash", "Pat", minutes = 90)).records.first { it.key == "longest-time" }
        assertEquals(games.first().endedAt.toString(), again.at)
    }

    // --- F-0135-B, concessions ---------------------------------------------

    @Test
    fun `F-0135-B a game ended by a concession earns no badge`() {
        fun conceded(
            won: String = "Pat",
            turn: Int = 10,
            at: Instant? = null,
            card: String? = null,
        ) = game("Pat", "Ash", won, turn = turn, conceded = if (won == "Pat") "Ash" else "Pat", at = at, card = card)
        assertFalse(view(listOf(conceded())).has("Pat", "first-blood"))
        assertFalse(view(listOf(conceded(turn = 30))).has("Pat", "marathon"))
        assertFalse(
            view(listOf(conceded(at = Instant.parse("2026-11-03T02:00:00Z")))).holders("night-owl").isNotEmpty(),
        )
        assertFalse(view(wins(4) + conceded()).has("Pat", "nemesis"))
        assertTrue(view(wins(4) + conceded() + wins(1)).has("Pat", "nemesis"), "a conceded win is passed over")
        assertFalse(view(wins(4) + conceded(won = "Ash") + wins(1)).has("Pat", "nemesis"), "a conceded loss ends it")
        assertFalse(view((1..9).map { game("Pat", "Ash", "Pat") } + conceded()).holders("games").isNotEmpty())
        assertFalse(
            view(
                (1..9).map { game("Pat", "Ash", "Pat", deckA = "Burn") } +
                    game("Pat", "Ash", "Pat", deckA = "Burn", conceded = "Ash"),
            ).has("Pat", "loyal"),
        )
        assertFalse(view(upset(100) + game("Pat", "Ash", "Pat", conceded = "Ash")).has("Pat", "upset"))
        val day = (10..13).map { game("Pat", "Ash", "Pat", at = Instant.parse("2026-11-05T%02d:00:00Z".format(it))) }
        assertFalse(
            view(
                day + game("Pat", "Ash", "Pat", conceded = "Ash", at = Instant.parse("2026-11-05T14:00:00Z")),
            ).has("Pat", "iron-man"),
        )
        // The Belt still changes hands and counts the defence; the badges don't.
        val usurped = view(listOf(game("Pat", "Ash", "Pat"), game("Ash", "Pat", "Ash", conceded = "Pat")))
        assertEquals("Ash", name(usurped.belt.holder))
        assertFalse(usurped.has("Ash", "usurper"))
        val wall = view(wins(3) + game("Pat", "Ash", "Pat", conceded = "Ash"))
        assertEquals(3, wall.belt.defences)
        assertFalse(wall.has("Pat", "iron-wall"))
        assertFalse(view(listOf(conceded(card = "Laboratory Maniac"))).has("Pat", "alternate-ending"))
    }

    @Test
    fun `F-0135-B a game ended by a concession sets no record`() {
        val base =
            listOf(
                game("Pat", "Ash", "Pat", minutes = 30),
                game("Ash", "Pat", "Ash", minutes = 30),
                game("Pat", "Cole", "Pat", minutes = 30),
            )
        val conceded =
            listOf(
                game("Ash", "Bree", "Ash", minutes = 300, conceded = "Bree"),
                game("Ash", "Bree", "Ash", conceded = "Bree"),
            )
        val view = view(base + conceded)
        assertEquals("Pat" to 3, view.record("most-games"), "Ash's conceded games don't count (Ash would have four)")
        assertEquals(30, view.record("longest-time")!!.second, "not the 300-minute concession")
        assertEquals("Pat" to 2, view.record("season-wins"), "Ash would have three")
        val climb = upset(100)
        assertNull(view(climb + game("Pat", "Ash", "Pat", conceded = "Ash")).record("biggest-upset"))
        // A peak reached by a conceded win is not the record.
        val peak = view(wins(1) + wins(1, by = "Bree", over = "Cole") + game("Pat", "Ash", "Pat", conceded = "Ash"))
        assertEquals(1016, peak.records.first { it.key == "peak-rating" && name(it.userId) == "Pat" }.value)
        assertEquals("Pat" to 1, view(wins(2) + game("Pat", "Ash", "Pat", conceded = "Ash")).record("belt-defences"))
    }
}
