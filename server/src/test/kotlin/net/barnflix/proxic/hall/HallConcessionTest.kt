package net.barnflix.proxic.hall

import java.time.Instant
import java.time.ZoneOffset
import java.util.UUID
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

/**
 * Spec 0134 (owner decision 2, "only played-out games"), F-0134-A: a game
 * ended by a concession counts for the rating, wins, form, the board, the
 * Belt and Latest, but for no record and no badge. And the qualifying
 * players' full rows (F-0134-B's data), which name nobody new.
 */
class HallConcessionTest {
    private val ids = HashMap<String, UUID>()
    private val names = HashMap<UUID, String>()

    private fun id(name: String): UUID {
        val made = ids.getOrPut(name) { UUID.nameUUIDFromBytes(name.toByteArray()) }
        names[made] = name
        return made
    }

    private fun name(id: String?) = id?.let { names[UUID.fromString(it)] }

    private var clock = Instant.parse("2026-12-02T08:00:00Z")

    private fun game(
        a: String,
        b: String,
        won: String?,
        turn: Int = 10,
        deckA: String = "$a deck",
        conceded: String? = null,
    ): HallGame {
        clock = clock.plusSeconds(3600)
        val seats =
            listOf(
                HallSeat(id(a), 1, HallDeck(deckA, deckA, null, null)),
                HallSeat(id(b), 2, HallDeck("$b deck", "$b deck", null, null)),
            )
        val seatOf = { who: String? -> seats.firstOrNull { it.userId == who?.let(::id) }?.seat }
        return HallGame(UUID.randomUUID(), clock, seats, seatOf(won), turn, seatOf(conceded))
    }

    private fun view(
        games: List<HallGame>,
        counted: (UUID) -> Boolean = { true },
    ) = Hall(games, ZoneOffset.UTC, emptyList(), counted = counted).view(clock, id("Pat"))

    private fun HallView.row(who: String) = board.first { name(it.userId) == who }

    private fun HallView.badges(who: String) = row(who).badges.map { it.key }

    private fun HallView.record(key: String) = records.first { it.key == key }.let { name(it.userId) to it.value }

    /** Pat wins on turn 8, loses on 12, wins on 9 and 10: then [last]. */
    private fun season(last: (String, String) -> HallGame): List<HallGame> =
        listOf(
            game("Pat", "RudeLeft", "Pat", turn = 8),
            game("Pat", "RudeLeft", "RudeLeft", turn = 12),
            game("Pat", "RudeLeft", "Pat", turn = 9),
            game("Pat", "RudeLeft", "Pat", turn = 10),
        ) + last("Pat", "RudeLeft")

    @Test
    fun `F-0134-A a turn-1 concession win moves the rating and the wins, not Fastest win, Speed Demon or On Fire`() {
        val before = RatingTable.of(season { _, _ -> game("Bree", "Cole", "Bree") }.take(4)).line(id("Pat"))
        val conceded = view(season { pat, rude -> game(pat, rude, pat, turn = 1, conceded = rude) })

        val pat = conceded.row("Pat")
        assertEquals(before.wins + 1, pat.wins, "the win counts")
        assertTrue(pat.rating > before.rating, "the rating moves: ${before.rating} -> ${pat.rating}")
        assertEquals("WLWWW", pat.form, "the form counts it")
        assertEquals("Pat", name(conceded.belt.holder), "the Belt counts it")
        assertEquals(1, conceded.latest.first().turn, "Latest lists it")
        assertEquals(
            listOf("Pat", "RudeLeft"),
            conceded.latest
                .first()
                .players
                .map(::name),
        )

        assertEquals("Pat" to 8, conceded.record("fastest-win"), "Fastest win is not turn 1")
        assertFalse("speed-demon" in conceded.badges("Pat"), "no Speed Demon from a concession")
        assertFalse("on-fire" in conceded.badges("Pat"), "a conceded win does not make three in a row")
        assertEquals("Pat" to 2, conceded.record("win-streak"), "nor a run of three")

        // The same game played to its end does all three: the checks above can fail.
        val played = view(season { pat, rude -> game(pat, rude, pat, turn = 1) })
        assertEquals(pat.rating, played.row("Pat").rating, "the rating is the same either way")
        assertEquals("Pat" to 1, played.record("fastest-win"))
        assertTrue("speed-demon" in played.badges("Pat"))
        assertTrue("on-fire" in played.badges("Pat"))
    }

    @Test
    fun `a conceded win neither adds to a run nor ends it, and a conceded loss ends it`() {
        val wins = (1..3).map { game("Pat", "RudeLeft", "Pat") }
        val passedOver =
            view(wins + game("Pat", "RudeLeft", "Pat", conceded = "RudeLeft") + game("Pat", "RudeLeft", "Pat"))
        assertEquals(
            "On Fire: four wins in a row",
            passedOver
                .row("Pat")
                .badges
                .first { it.key == "on-fire" }
                .label,
        )
        assertEquals("Pat" to 4, passedOver.record("win-streak"))

        val ended = view(wins + game("Pat", "RudeLeft", "RudeLeft", conceded = "Pat") + game("Pat", "RudeLeft", "Pat"))
        assertFalse("on-fire" in ended.badges("Pat"), "the conceded loss ended the run")
        assertEquals("Pat" to 3, ended.record("win-streak"))
    }

    @Test
    fun `Longest game, Most decks won with and Giant Slayer pass over conceded games`() {
        val games =
            (1..4).map { game("Pat", "RudeLeft", "Pat", turn = 12, deckA = "deck $it") } +
                game("Pat", "RudeLeft", "Pat", turn = 40, deckA = "deck 5", conceded = "RudeLeft") +
                (1..5).map { game("Bree", "Cole", "Bree") } +
                // Pat leads the season; Cole beats Pat only by Pat conceding.
                game("Cole", "Pat", "Cole", conceded = "Pat")
        val view = view(games)
        assertEquals("Pat" to 12, view.record("longest-game"), "not the conceded turn-40 win")
        assertEquals("Pat" to 4, view.record("deck-count"), "the fifth deck only won by a concession")
        assertFalse("deck-master" in view.badges("Pat"))
        assertFalse("giant-slayer" in view.badges("Cole"), "beat the leader only by a concession")

        val playedOut = view(games.dropLast(1) + game("Cole", "Pat", "Cole"))
        assertTrue("giant-slayer" in playedOut.badges("Cole"), "the same win played out is a Giant Slayer")
    }

    @Test
    fun `Never Conceded is about your own concessions, so the other player's still count as games`() {
        val games =
            (1..6).map { game("Pat", "RudeLeft", "Pat", conceded = "RudeLeft") } +
                (1..4).map { game("Pat", "RudeLeft", "RudeLeft") }
        assertTrue("never-conceded" in view(games).badges("Pat"), "ten games, never conceded one")
        assertFalse("never-conceded" in view(games).badges("RudeLeft"), "RudeLeft conceded six")
    }

    @Test
    fun `F-0134-B qualifying players come as full rows, and name nobody new`() {
        val games =
            (1..5).map { game("Pat", "Ash", "Pat") } +
                game("Dana", "Cole", "Dana", turn = 9) +
                game("Dana", "Ash", null, turn = 15) +
                game("Bree", "Pat", "Pat", turn = 14) +
                game("Dana", "Cole", "Dana", turn = 9, conceded = "Cole")
        val view = view(games)
        val dana = view.qualifying.first { name(it.userId) == "Dana" }
        assertEquals(listOf(3, 2, 0, 1), listOf(dana.games, dana.wins, dana.losses, dana.draws))
        assertEquals("WDW", dana.form)
        val last = assertNotNull(dana.last)
        assertEquals(listOf("win", "Cole"), listOf(last.result, name(last.opponent)))
        assertEquals(9, last.turn)
        val bree = view.qualifying.first { name(it.userId) == "Bree" }
        assertEquals(listOf("loss", "Pat"), bree.last!!.let { listOf(it.result, name(it.opponent)) })
        assertEquals(14, bree.last!!.turn)

        // The rows add nobody to the faces the Hall names (Phase 11: no new pictures).
        val bare = view.copy(qualifying = view.qualifying.map { QualifyingView(it.userId, it.games, it.wins) })
        assertEquals(bare.named(), view.named())
        val opponents = view.qualifying.mapNotNull { it.last?.opponent }.toSet()
        assertTrue(opponents.all { it in view.named() }, "every last opponent is already named")

        // A disabled opponent is not sent at all.
        val withoutCole = view(games) { it != id("Cole") }
        assertNull(
            withoutCole.qualifying
                .first { name(it.userId) == "Dana" }
                .last!!
                .opponent,
        )
    }

    @Test
    fun `records carry their dates for the cards`() {
        val games = (1..5).map { game("Pat", "Ash", "Pat", turn = 6 + it) }
        val records = view(games).records.associateBy { it.key }
        assertEquals(games.first().endedAt.toString(), records.getValue("fastest-win").at)
        assertEquals(games.last().endedAt.toString(), records.getValue("longest-game").at)
        val run = records.getValue("win-streak")
        assertEquals(games.first().endedAt.toString() to games.last().endedAt.toString(), run.from to run.at)
    }
}
