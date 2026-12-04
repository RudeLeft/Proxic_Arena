package net.barnflix.proxic.hall

import java.time.Instant
import java.time.ZoneOffset
import java.util.UUID
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

/**
 * Spec 0141 (F-0141-A) -- the 17 new badges: for each, games that just earn
 * it and games that just miss it; a game ended by a concession earns none
 * (spec 0134); a game from before the board counts were kept earns none of
 * the five that read them ("start empty"). Also the tiers: 12 in each.
 */
class HallBadges0141Test {
    private val ids = HashMap<String, UUID>()
    private val names = HashMap<UUID, String>()

    private fun id(name: String): UUID {
        val made = ids.getOrPut(name) { UUID.nameUUIDFromBytes(name.toByteArray()) }
        names[made] = name
        return made
    }

    private fun name(id: String?) = id?.let { names[UUID.fromString(it)] }

    /** The moment the Hall is looked at: December, so November is a finished season. */
    private val now = Instant.parse("2026-12-20T12:00:00Z")

    private var clock = Instant.parse("2026-11-02T12:00:00Z")

    /** The next game's end: an hour after the last, or at [at]. */
    private fun next(at: Instant? = null): Instant {
        clock = at ?: clock.plusSeconds(HOUR)
        return clock
    }

    private fun numbers(
        damage: Int = 5,
        gained: Int = 0,
        life: Int = 12,
        board: HallBoard? = HallBoard(attackTurns = 3, mostDiedAtOnce = 1, landsAtEnd = 6, mostBasicTypes = 2),
    ) = HallNumbers(
        damageDealt = damage,
        mostDamageInTurn = 3,
        lowestLife = life,
        lifeLost = 20 - life,
        lifeGained = gained,
        mostSpellsInTurn = 1,
        lifeAtEnd = life,
        opponentLifeAtEnd = 0,
        board = board,
    )

    /** [winner] beat [loser] (seat 1 and 2); [draw] makes it a draw. */
    private fun game(
        winner: String = "Pat",
        loser: String = "Ash",
        winnerNumbers: HallNumbers? = numbers(),
        loserNumbers: HallNumbers? = numbers(life = 0),
        colors: String? = "RG",
        conceded: Boolean = false,
        draw: Boolean = false,
        at: Instant? = null,
    ): HallGame =
        HallGame(
            UUID.randomUUID(),
            next(at),
            listOf(
                HallSeat(id(winner), 1, HallDeck("$winner-$colors", "$winner deck", null, colors), winnerNumbers),
                HallSeat(id(loser), 2, HallDeck("$loser-deck", "$loser deck", null, "U"), loserNumbers),
            ),
            if (draw) null else 1,
            9,
            if (conceded) 2 else null,
        )

    private fun view(
        games: List<HallGame>,
        shares: Map<UUID, Instant> = emptyMap(),
        viewer: String = "Pat",
    ) = Hall(games, ZoneOffset.UTC, emptyList(), shares) { true }.view(now, id(viewer))

    private fun HallView.has(
        who: String,
        key: String,
    ) = badges
        .firstOrNull { it.key == key }
        ?.holders
        .orEmpty()
        .any { name(it.userId) == who }

    private fun earnedAndMissed(
        key: String,
        hit: List<HallGame>,
        miss: List<HallGame>,
        who: String = "Pat",
    ) {
        assertTrue(view(hit).has(who, key), "$key was not earned")
        assertFalse(view(miss).has(who, key), "$key was earned by games that miss it")
    }

    // --- from data already saved ----------------------------------------------

    @Test
    fun `Perfect Season -- five games or more in a finished season, none lost`() {
        val unbeaten = List(5) { game() }
        earnedAndMissed("perfect-season", unbeaten, unbeaten + game("Ash", "Pat"))
        // Four games: not a season of five.
        assertFalse(view(List(4) { game() }).has("Pat", "perfect-season"))
        // A draw is not a loss.
        assertTrue(view(List(4) { game() } + game(draw = true)).has("Pat", "perfect-season"))
        // This season is not finished yet.
        clock = Instant.parse("2026-12-02T12:00:00Z")
        assertFalse(view(List(6) { game() }).has("Pat", "perfect-season"))
    }

    @Test
    fun `Grand Slam -- a one-colour win in each of the five colours`() {
        val four = listOf("W", "U", "B", "R").map { game(colors = it) }
        earnedAndMissed("grand-slam", four + game(colors = "G"), four + game(colors = "RG"))
        // A concession earns none: the fifth colour won by a concession.
        assertFalse(view(four + game(colors = "G", conceded = true)).has("Pat", "grand-slam"))
        // Its progress: four of five.
        assertEquals(4, view(four).progress.first { it.key == "grand-slam" }.have)
    }

    @Test
    fun `Dynasty -- two seasons won`() {
        val october = List(5) { game(at = Instant.parse("2026-10-0${it + 1}T12:00:00Z")) }
        val november = List(5) { game(at = Instant.parse("2026-11-0${it + 1}T12:00:00Z")) }
        earnedAndMissed("dynasty", october + november, november)
        assertTrue(view(october + november).has("Pat", "season-champion"))
    }

    @Test
    fun `Clean Sweep -- a played-out win over every other ranked player in one season`() {
        // Three ranked players: Pat 6 games, Ash 5, Cole 5.
        val others = List(2) { game("Ash", "Cole") }
        val sweep = List(3) { game("Pat", "Ash") } + List(3) { game("Pat", "Cole") } + others
        val ashOnly = List(3) { game("Pat", "Ash") } + List(3) { game("Cole", "Pat") } + others
        earnedAndMissed("clean-sweep", sweep, ashOnly)
        val coleConceded = List(3) { game("Pat", "Ash") } + List(3) { game("Pat", "Cole", conceded = true) } + others
        assertFalse(view(coleConceded).has("Pat", "clean-sweep"), "a concession earns none")
    }

    @Test
    fun `Infinite -- 100 damage or 100 life gained in one game`() {
        earnedAndMissed(
            "infinite",
            listOf(game(winnerNumbers = numbers(damage = 100))),
            listOf(game(winnerNumbers = numbers(damage = 99))),
        )
        earnedAndMissed(
            "infinite",
            listOf(game(winnerNumbers = numbers(gained = 100))),
            listOf(game(winnerNumbers = numbers(gained = 99))),
        )
    }

    @Test
    fun `By a Thread -- won at exactly one life`() {
        earnedAndMissed(
            "by-a-thread",
            listOf(game(winnerNumbers = numbers(life = 1))),
            listOf(game(winnerNumbers = numbers(life = 2))),
        )
        // The loser at one life does not earn it.
        assertFalse(view(listOf(game("Ash", "Pat", loserNumbers = numbers(life = 1)))).has("Pat", "by-a-thread"))
    }

    @Test
    fun `Hat-trick -- three wins in one day, the server's zone`() {
        val day = Instant.parse("2026-11-10T08:00:00Z")
        val sameDay = listOf(0L, 5L, 10L).map { game(at = day.plusSeconds(it * HOUR)) }
        val acrossMidnight = listOf(0L, 5L, 17L).map { game(at = day.plusSeconds(it * HOUR)) }
        earnedAndMissed("hat-trick", sameDay, acrossMidnight)
    }

    @Test
    fun `Old Rivals -- 25 played-out games against the same player, both earn it`() {
        val many = List(25) { if (it % 2 == 0) game("Pat", "Ash") else game("Ash", "Pat") }
        val short = many.dropLast(1) + game("Pat", "Ash", conceded = true)
        earnedAndMissed("old-rivals", many, short)
        assertTrue(view(many).has("Ash", "old-rivals"))
        // 25 games, but against two players: neither pairing has 25.
        assertFalse(view(List(13) { game("Pat", "Ash") } + List(12) { game("Pat", "Cole") }).has("Pat", "old-rivals"))
    }

    @Test
    fun `Blackjack -- exactly 21 damage in a game`() {
        earnedAndMissed(
            "blackjack",
            listOf(game(winnerNumbers = numbers(damage = 21))),
            listOf(game(winnerNumbers = numbers(damage = 22))),
        )
        assertFalse(view(listOf(game(winnerNumbers = numbers(damage = 20)))).has("Pat", "blackjack"))
    }

    @Test
    fun `Mono Mage -- a win with a one-colour deck`() {
        earnedAndMissed("mono-mage", listOf(game(colors = "B")), listOf(game(colors = "BG")))
        // Colourless, or a deck deleted since (no colours): not one colour.
        assertFalse(view(listOf(game(colors = ""))).has("Pat", "mono-mage"))
        assertFalse(view(listOf(game(colors = null))).has("Pat", "mono-mage"))
        // The loser's one-colour deck earns nothing.
        assertFalse(view(listOf(game())).has("Ash", "mono-mage"))
    }

    @Test
    fun `Life to Spare -- won with 30 life or more`() =
        earnedAndMissed(
            "life-to-spare",
            listOf(game(winnerNumbers = numbers(life = 30))),
            listOf(game(winnerNumbers = numbers(life = 29))),
        )

    @Test
    fun `Generous -- shared a deck with another player, dated by the first share`() {
        val shared = Instant.parse("2026-11-20T09:00:00Z")
        val hall = view(listOf(game()), shares = mapOf(id("Pat") to shared))
        assertTrue(hall.has("Pat", "generous"))
        assertEquals(
            shared.toString(),
            hall.badges
                .first { it.key == "generous" }
                .holders
                .single()
                .at,
        )
        assertFalse(view(listOf(game())).has("Pat", "generous"))
        // A share in the future of the moment asked about is not counted yet.
        assertFalse(view(listOf(game()), shares = mapOf(id("Pat") to now.plusSeconds(HOUR))).has("Pat", "generous"))
    }

    // --- from the board counts (V041) -------------------------------------------

    private fun board(
        attacks: Int = 3,
        died: Int = 1,
        lands: Int = 6,
        basics: Int = 2,
    ) = numbers(board = HallBoard(attacks, died, lands, basics))

    @Test
    fun `Pacifist -- won without attacking once`() {
        earnedAndMissed(
            "pacifist",
            listOf(game(winnerNumbers = board(attacks = 0))),
            listOf(game(winnerNumbers = board(attacks = 1))),
        )
        // A game from before the counts were kept: none, not zero attacks.
        assertFalse(view(listOf(game(winnerNumbers = numbers(board = null)))).has("Pat", "pacifist"))
        // The loser who never attacked earns nothing.
        assertFalse(view(listOf(game("Ash", "Pat", loserNumbers = board(attacks = 0)))).has("Pat", "pacifist"))
    }

    @Test
    fun `Board Wipe -- five creatures died at once, for both players of the game`() {
        val wipe = listOf(game(winnerNumbers = board(died = 5), loserNumbers = board(died = 5)))
        earnedAndMissed(
            "board-wipe",
            wipe,
            listOf(game(winnerNumbers = board(died = 4), loserNumbers = board(died = 4))),
        )
        assertTrue(view(wipe).has("Ash", "board-wipe"))
    }

    @Test
    fun `Mana Screwed -- won with two lands or fewer`() =
        earnedAndMissed(
            "mana-screwed",
            listOf(game(winnerNumbers = board(lands = 2))),
            listOf(game(winnerNumbers = board(lands = 3))),
        )

    @Test
    fun `Domain -- all five basic land types at once`() {
        earnedAndMissed(
            "domain",
            listOf(game(winnerNumbers = board(basics = 5))),
            listOf(game(winnerNumbers = board(basics = 4))),
        )
        // Anyone in the game: the loser too.
        assertTrue(view(listOf(game("Ash", "Pat", loserNumbers = board(basics = 5)))).has("Pat", "domain"))
    }

    @Test
    fun `Mana Flooded -- won with twelve lands or more`() =
        earnedAndMissed(
            "mana-flooded",
            listOf(game(winnerNumbers = board(lands = 12))),
            listOf(game(winnerNumbers = board(lands = 11))),
        )

    @Test
    fun `Overkill -- now the winner's (its words say "Won with")`() {
        val overkill = numbers().copy(opponentLifeAtEnd = -10)
        assertTrue(view(listOf(game(winnerNumbers = overkill))).has("Pat", "overkill"))
        assertFalse(view(listOf(game(draw = true, winnerNumbers = overkill))).has("Pat", "overkill"))
    }

    // --- concessions, and the tiers ----------------------------------------------

    @Test
    fun `a game ended by a concession earns none of the new game badges`() {
        val everything =
            numbers(
                damage = 21,
                life = 1,
                board = HallBoard(attackTurns = 0, mostDiedAtOnce = 9, landsAtEnd = 1, mostBasicTypes = 5),
            )
        val conceded = view(listOf(game(winnerNumbers = everything, colors = "W", conceded = true)))
        val played = view(listOf(game(winnerNumbers = everything, colors = "W")))
        val keys = listOf("blackjack", "by-a-thread", "pacifist", "board-wipe", "mana-screwed", "domain", "mono-mage")
        keys.forEach { key ->
            assertTrue(played.has("Pat", key), "$key played out")
            assertFalse(conceded.has("Pat", key), "$key from a concession")
        }
        val big = numbers(damage = 100, life = 30)
        assertFalse(view(listOf(game(winnerNumbers = big, conceded = true))).has("Pat", "infinite"))
        assertFalse(view(listOf(game(winnerNumbers = big, conceded = true))).has("Pat", "life-to-spare"))
        val flooded = board(lands = 12)
        assertFalse(view(listOf(game(winnerNumbers = flooded, conceded = true))).has("Pat", "mana-flooded"))
        val hat = List(3) { game(conceded = true, at = Instant.parse("2026-11-10T0${it + 1}:00:00Z")) }
        assertFalse(view(hat).has("Pat", "hat-trick"))
    }

    @Test
    fun `12 badges in each tier, as the canvas sets them`() {
        val byTier = BadgeKind.entries.groupBy { it.tier }.mapValues { (_, kinds) -> kinds.map { it.key }.toSet() }
        assertEquals(
            setOf(
                "belt",
                "season-champion",
                "flawless",
                "nemesis",
                "iron-wall",
                "against-the-odds",
                "back-from-the-brink",
                "perfect-season",
                "grand-slam",
                "dynasty",
                "clean-sweep",
                "infinite",
            ),
            byTier[Tier.LEGENDARY],
        )
        assertEquals(
            setOf(
                "speed-demon",
                "giant-slayer",
                "loyal",
                "library-burner",
                "haymaker",
                "spellslinger",
                "deck-master",
                "alternate-ending",
                "by-a-thread",
                "pacifist",
                "board-wipe",
                "mana-screwed",
            ),
            byTier[Tier.EPIC],
        )
        assertEquals(
            setOf(
                "on-fire",
                "podium",
                "upset",
                "fountain-of-youth",
                "overkill",
                "usurper",
                "peacemaker",
                "venomous",
                "domain",
                "hat-trick",
                "old-rivals",
                "blackjack",
            ),
            byTier[Tier.RARE],
        )
        assertEquals(
            setOf(
                "first-blood",
                "games",
                "night-owl",
                "iron-man",
                "wooden-spoon",
                "never-conceded",
                "marathon",
                "swarm",
                "mono-mage",
                "life-to-spare",
                "generous",
                "mana-flooded",
            ),
            byTier[Tier.COMMON],
        )
        // Regular is Common at every level.
        assertEquals(listOf(Tier.COMMON, Tier.COMMON, Tier.COMMON), (1..3).map { BadgeKind.gamesTier(it) })
    }

    @Test
    fun `the rivalries carry their last game, and past seasons their number of games`() {
        val games =
            List(5) { game() } + game("Ash", "Pat") + game(draw = true, at = Instant.parse("2026-12-03T10:00:00Z"))
        val hall = view(games)
        val pairing = hall.rivalries.single()
        assertEquals(null, pairing.lastWinner, "the last game was a draw")
        assertEquals("2026-12-03T10:00:00Z", pairing.lastAt)
        assertEquals(9, pairing.lastTurn)
        assertEquals(6, hall.past.single().games)
        assertEquals(1, hall.season.games)
    }

    private companion object {
        const val HOUR = 3600L
    }
}
