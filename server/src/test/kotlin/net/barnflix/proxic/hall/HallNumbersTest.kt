package net.barnflix.proxic.hall

import java.time.Instant
import java.time.ZoneOffset
import java.util.UUID
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

/**
 * The ten badges and seven records from each game's numbers.
 * For each, a game that just earns it and one that just misses it;
 * a game ended by a concession earns none and sets none; a game
 * from before the numbers were kept earns none ("start empty").
 */
class HallNumbersTest {
    private val ids = HashMap<String, UUID>()
    private val names = HashMap<UUID, String>()

    private fun id(name: String): UUID {
        val made = ids.getOrPut(name) { UUID.nameUUIDFromBytes(name.toByteArray()) }
        names[made] = name
        return made
    }

    private fun name(id: String?) = id?.let { names[UUID.fromString(it)] }

    private var clock = Instant.parse("2026-12-04T12:00:00Z")

    /** Ordinary numbers for a game: a twenty-life game, nothing special. */
    private fun plain(
        seat: Int,
        life: Int = 20,
    ) = HallNumbers(
        damageDealt = 5,
        mostDamageInTurn = 3,
        lowestLife = life,
        lifeLost = 20 - life,
        mostSpellsInTurn = 1,
        lifeAtEnd = life,
        opponentLifeAtEnd = 0,
    ).also { check(seat in 1..2) }

    /**
     * RudeLeft (seat 1) against Ash (seat 2); [won] names the winner, null a
     * draw. [rude] and [ash] are their numbers, null for a game from before.
     */
    private fun game(
        won: String? = "RudeLeft",
        rude: HallNumbers? = plain(1),
        ash: HallNumbers? = plain(2, life = 0),
        conceded: String? = null,
        lossReason: String? = null,
    ): HallGame {
        clock = clock.plusSeconds(3600)
        val seats =
            listOf(
                HallSeat(id("RudeLeft"), 1, HallDeck("rude", "Boros Rush", null, null), rude),
                HallSeat(id("Ash"), 2, HallDeck("ash", "Ash deck", null, null), ash),
            )
        val seatOf = { who: String? -> seats.firstOrNull { it.userId == who?.let(::id) }?.seat }
        return HallGame(
            UUID.randomUUID(),
            clock,
            seats,
            seatOf(won),
            10,
            seatOf(conceded),
            lossReason = lossReason,
        )
    }

    private fun view(vararg games: HallGame) = Hall(games.toList(), ZoneOffset.UTC) { true }.view(clock, id("RudeLeft"))

    private fun HallView.has(
        who: String,
        key: String,
    ) = badges
        .firstOrNull { it.key == key }
        ?.holders
        .orEmpty()
        .any { name(it.userId) == who }

    private fun HallView.record(key: String) =
        records.firstOrNull { it.key == key }?.let { name(it.userId) to it.value }

    /** [key] earned by RudeLeft with [hit], and not with [miss]. */
    private fun earnedAndMissed(
        key: String,
        hit: HallGame,
        miss: HallGame,
    ) {
        assertTrue(view(hit).has("RudeLeft", key), "$key was not earned")
        assertFalse(view(miss).has("RudeLeft", key), "$key was earned by a game that misses it")
    }

    // --- badges ------------------------------------------------------------

    @Test
    fun `Haymaker -- 15 damage in one turn, not 14`() =
        earnedAndMissed(
            "haymaker",
            game(rude = plain(1).copy(mostDamageInTurn = 15)),
            game(rude = plain(1).copy(mostDamageInTurn = 14)),
        )

    @Test
    fun `Overkill -- the opponent finished at -10, not -9`() =
        earnedAndMissed(
            "overkill",
            game(rude = plain(1).copy(opponentLifeAtEnd = -10)),
            game(rude = plain(1).copy(opponentLifeAtEnd = -9)),
        )

    @Test
    fun `Flawless -- a win without losing any life, one life lost, or not the winner, misses it`() {
        earnedAndMissed(
            "flawless",
            game(rude = plain(1).copy(lifeLost = 0)),
            game(rude = plain(1).copy(lifeLost = 1)),
        )
        assertFalse(view(game(won = "Ash", rude = plain(1).copy(lifeLost = 0))).has("RudeLeft", "flawless"))
    }

    @Test
    fun `Back from the Brink -- a win after falling to 3, not 4`() {
        earnedAndMissed(
            "back-from-the-brink",
            game(rude = plain(1).copy(lowestLife = 3)),
            game(rude = plain(1).copy(lowestLife = 4)),
        )
        assertFalse(
            view(game(won = "Ash", rude = plain(1).copy(lowestLife = 1))).has("RudeLeft", "back-from-the-brink"),
        )
    }

    @Test
    fun `Fountain of Youth -- reaching 40 life, not 39, win or lose`() {
        earnedAndMissed(
            "fountain-of-youth",
            game(won = "Ash", rude = plain(1).copy(highestLife = 40)),
            game(rude = plain(1).copy(highestLife = 39)),
        )
    }

    @Test
    fun `Venomous -- a win by poison, a win by life misses it, and so does losing by poison`() {
        earnedAndMissed(
            "venomous",
            game(lossReason = "Poisoned"),
            game(lossReason = "LifeReachedZero"),
        )
        assertFalse(view(game(won = "Ash", lossReason = "Poisoned")).has("RudeLeft", "venomous"))
    }

    @Test
    fun `Library Burner -- a win by an empty library, not by poison`() =
        earnedAndMissed("library-burner", game(lossReason = "Milled"), game(lossReason = "Poisoned"))

    @Test
    fun `Swarm -- 10 tokens in a game, not 9`() =
        earnedAndMissed(
            "swarm",
            game(won = "Ash", rude = plain(1).copy(tokensCreated = 10)),
            game(rude = plain(1).copy(tokensCreated = 9)),
        )

    @Test
    fun `Spellslinger -- 5 spells in one turn, not 4`() =
        earnedAndMissed(
            "spellslinger",
            game(rude = plain(1).copy(mostSpellsInTurn = 5)),
            game(rude = plain(1).copy(mostSpellsInTurn = 4)),
        )

    @Test
    fun `Against the Odds -- a win after two mulligans, not one, and not a loss`() {
        earnedAndMissed(
            "against-the-odds",
            game(rude = plain(1).copy(mulligans = 2)),
            game(rude = plain(1).copy(mulligans = 1)),
        )
        assertFalse(view(game(won = "Ash", rude = plain(1).copy(mulligans = 3))).has("RudeLeft", "against-the-odds"))
    }

    @Test
    fun `the ten badges' tiers, as the spec lists them`() {
        val tiers =
            listOf(
                BadgeKind.HAYMAKER,
                BadgeKind.OVERKILL,
                BadgeKind.FLAWLESS,
                BadgeKind.BACK_FROM_THE_BRINK,
                BadgeKind.FOUNTAIN_OF_YOUTH,
                BadgeKind.VENOMOUS,
                BadgeKind.LIBRARY_BURNER,
                BadgeKind.SWARM,
                BadgeKind.SPELLSLINGER,
                BadgeKind.AGAINST_THE_ODDS,
            ).map { it.tier }
        val (e, r, l) = Triple(Tier.EPIC, Tier.RARE, Tier.LEGENDARY)
        // The tiers: Back from the Brink and Against the Odds are
        // Legendary, Library Burner is Epic, Swarm is Common.
        assertEquals(listOf(e, r, l, l, r, r, e, Tier.COMMON, e, l), tiers)
    }

    // --- records -----------------------------------------------------------

    @Test
    fun `Most damage in one game and in one turn -- beaten only by more, and zero sets nothing`() {
        val first = game(rude = plain(1).copy(damageDealt = 47, mostDamageInTurn = 17))
        val equal =
            game(won = "Ash", rude = plain(1, life = 0), ash = plain(2).copy(damageDealt = 47, mostDamageInTurn = 17))
        val hall = view(first, equal)
        assertEquals("RudeLeft" to 47, hall.record("damage-game"), "a tie goes to whoever set it first")
        assertEquals("RudeLeft" to 17, hall.record("damage-turn"))
        assertEquals(
            "Ash" to 48,
            view(first, game(won = "Ash", ash = plain(2).copy(damageDealt = 48))).record("damage-game"),
        )
        val none = HallNumbers(opponentLifeAtEnd = 20)
        assertNull(view(game(rude = none, ash = none)).record("damage-game"))
        assertEquals(id("Ash").toString(), view(first).records.first { it.key == "damage-game" }.detail, "against whom")
    }

    @Test
    fun `Highest life, Most life gained, Most spells in a turn, Biggest army -- each the best, with the deck`() {
        val hall =
            view(
                game(rude = plain(1).copy(highestLife = 63, lifeGained = 40, mostSpellsInTurn = 7, tokensCreated = 31)),
                game(rude = plain(1).copy(highestLife = 62, lifeGained = 39, mostSpellsInTurn = 6, tokensCreated = 30)),
            )
        assertEquals("RudeLeft" to 63, hall.record("highest-life"))
        assertEquals("RudeLeft" to 40, hall.record("life-gained"))
        assertEquals("RudeLeft" to 7, hall.record("spells-turn"))
        assertEquals("RudeLeft" to 31, hall.record("biggest-army"))
        assertEquals("Boros Rush", hall.records.first { it.key == "highest-life" }.detail)
        val missed =
            view(
                game(rude = plain(1).copy(highestLife = 63)),
                game(won = "Ash", ash = plain(2).copy(highestLife = 63)),
            )
        assertEquals("RudeLeft" to 63, missed.record("highest-life"), "equalling it later does not take it")
    }

    @Test
    fun `equalling your own record later keeps its first date`() {
        val first = game(rude = plain(1).copy(damageDealt = 47, tokensCreated = 12))
        val again = game(rude = plain(1).copy(damageDealt = 47, tokensCreated = 12))
        val hall = view(first, again)
        for (key in listOf("damage-game", "biggest-army")) {
            assertEquals(first.endedAt.toString(), hall.records.first { it.key == key }.at, key)
        }
    }

    @Test
    fun `Closest call -- the lowest life a winner finished on, a loser's life does not count`() {
        val hall =
            view(
                game(rude = plain(1).copy(lifeAtEnd = 2)),
                game(won = "Ash", rude = plain(1).copy(lifeAtEnd = -3), ash = plain(2).copy(lifeAtEnd = 1)),
            )
        assertEquals("Ash" to 1, hall.record("closest-call"))
        assertEquals(
            "RudeLeft" to 2,
            view(game(rude = plain(1).copy(lifeAtEnd = 2)), game(won = "Ash", ash = plain(2).copy(lifeAtEnd = 2)))
                .record("closest-call"),
            "a tie goes to whoever set it first",
        )
    }

    // --- Commander -----------------------------------------------------------

    private fun HallView.commanders(key: String) =
        records.firstOrNull { it.key == key && it.commander }?.let { name(it.userId) to it.value }

    @Test
    fun `Commander keeps its own five records, and shares the others`() {
        val open =
            game(rude = plain(1).copy(damageDealt = 21, highestLife = 25))
                .copy(turn = 6, startedAt = clock.minusSeconds(1200))
        val commander =
            game(won = "Ash", ash = plain(2).copy(damageDealt = 44, highestLife = 52, mostSpellsInTurn = 9))
                .copy(turn = 14, startedAt = clock.minusSeconds(3000), commander = true)
        val hall = view(open, commander)
        val own =
            listOf("fastest-win" to 14, "longest-game" to 14, "longest-time" to 50, "damage-game" to 44) +
                ("highest-life" to 52)
        for ((key, value) in own) assertEquals("Ash" to value, hall.commanders(key), key)
        assertEquals(own.map { it.first }, hall.records.filter { it.commander }.map { it.key })
        val shared = hall.records.filterNot { it.commander }.associate { it.key to (name(it.userId) to it.value) }
        assertEquals("RudeLeft" to 6, shared["fastest-win"])
        assertEquals("RudeLeft" to 6, shared["longest-game"])
        assertEquals("RudeLeft" to 20, shared["longest-time"])
        assertEquals("RudeLeft" to 21, shared["damage-game"])
        assertEquals("RudeLeft" to 25, shared["highest-life"])
        assertEquals("Ash" to 9, shared["spells-turn"])
        assertEquals(emptyList(), view(open).records.filter { it.commander })
    }

    @Test
    fun `the two life badges are as far above Commander's 40 as above 20`() {
        fun won(
            life: Int,
            highest: Int,
        ) = view(game(rude = plain(1, life = life).copy(highestLife = highest)).copy(commander = true))
        assertTrue(won(50, 60).has("RudeLeft", "fountain-of-youth"))
        assertTrue(won(50, 60).has("RudeLeft", "life-to-spare"))
        assertFalse(won(49, 59).has("RudeLeft", "fountain-of-youth"))
        assertFalse(won(49, 59).has("RudeLeft", "life-to-spare"))
    }

    // --- concessions, and games from before ---------------------------------

    private val everything =
        HallNumbers(60, 20, 45, 1, 0, 25, 6, 12, 3, 1, -15)

    /** Won by poison, and by an empty library: between them they earn all ten and set all seven. */
    private fun bothWays(conceded: String?) =
        view(
            game(rude = everything, conceded = conceded, lossReason = "Poisoned"),
            game(rude = everything, conceded = conceded, lossReason = "Milled"),
        )

    @Test
    fun `a game ended by a concession earns none of the ten and sets none of the seven`() {
        val hall = bothWays(conceded = "Ash")
        for (key in KEYS) assertFalse(hall.has("RudeLeft", key), "a concession earned $key")
        for (key in RECORDS) assertNull(hall.record(key), "a concession set $key")
        // The same games, played out, earn every one (the test can fail).
        val played = bothWays(conceded = null)
        for (key in KEYS) assertTrue(played.has("RudeLeft", key), "played out, $key was not earned")
        for (key in RECORDS) assertEquals("RudeLeft", played.record(key)?.first, "played out, $key was not set")
        assertEquals("RudeLeft" to 60, played.record("damage-game"))
    }

    @Test
    fun `a game from before the numbers were kept earns none and sets none -- they start empty`() {
        val hall = view(game(rude = null, ash = null, lossReason = null))
        for (key in KEYS) assertFalse(hall.has("RudeLeft", key))
        for (key in RECORDS) assertNull(hall.record(key))
        assertTrue(hall.has("RudeLeft", "first-blood"), "the game still counts for the rest")
    }

    @Test
    fun `the Hall reads each player's numbers from one packed column`() {
        assertEquals(
            HallNumbers(47, 17, 63, -3, 23, 40, 7, 31, 2, -12, 1),
            HallNumbers.parse("47,17,63,-3,23,40,7,31,2,-12,1"),
        )
        assertNull(HallNumbers.parse(""), "a game from before: no numbers")
        assertNull(HallNumbers.parse(null))
        assertNull(HallNumbers.parse("1,2,3"), "not eleven: not read")
        assertNull(HallNumbers.parse("1,2,3,4,5,6,7,8,9,10,11,12"))
    }

    private companion object {
        val KEYS =
            listOf(
                "haymaker",
                "overkill",
                "flawless",
                "back-from-the-brink",
                "fountain-of-youth",
                "venomous",
                "library-burner",
                "swarm",
                "spellslinger",
                "against-the-odds",
            )
        val RECORDS =
            listOf(
                "damage-game",
                "damage-turn",
                "highest-life",
                "closest-call",
                "life-gained",
                "spells-turn",
                "biggest-army",
            )
    }
}
