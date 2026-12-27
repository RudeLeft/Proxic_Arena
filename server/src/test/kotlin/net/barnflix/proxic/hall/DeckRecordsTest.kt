package net.barnflix.proxic.hall

import net.barnflix.proxic.deck.depot.DeckLibrary
import net.barnflix.proxic.deck.depot.DeckSummary
import net.barnflix.proxic.deck.depot.withRecords
import java.time.Instant
import java.time.ZoneOffset
import java.util.UUID
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertSame

/**
 * Spec 0137, F-0137-C: a deck's record in the Deck Depot matches the games
 * saved for that deck. Wins and losses of the player asking, with that deck;
 * a concession counts as the game it was; a draw is neither; another
 * player's games with the same (shared) deck are theirs, not yours. Worked
 * out from the Hall's kept games: the Depot's reads add no load of them.
 */
class DeckRecordsTest {
    private val pat = UUID.nameUUIDFromBytes("Pat".toByteArray())
    private val rude = UUID.nameUUIDFromBytes("RudeLeft".toByteArray())
    private val ash = UUID.nameUUIDFromBytes("Ash".toByteArray())
    private var clock = Instant.parse("2026-12-01T08:00:00Z")

    private fun deck(key: String) = HallDeck(key, "name of $key", null, null)

    /** [a] with [deckA] against [b] with [deckB]; [won] is a or b or null (a draw). */
    private fun game(
        a: UUID,
        deckA: String,
        b: UUID,
        deckB: String,
        won: UUID?,
        conceded: UUID? = null,
    ): HallGame {
        clock = clock.plusSeconds(3600)
        val seats = listOf(HallSeat(a, 1, deck(deckA)), HallSeat(b, 2, deck(deckB)))
        val seatOf = { who: UUID? -> seats.firstOrNull { it.userId == who }?.seat }
        return HallGame(UUID.randomUUID(), clock, seats, seatOf(won), 9, seatOf(conceded))
    }

    private val games =
        listOf(
            game(pat, "green", rude, "red", won = pat),
            game(pat, "green", rude, "red", won = rude),
            game(rude, "red", pat, "green", won = pat),
            // RudeLeft concedes: still Pat's win with green.
            game(pat, "green", rude, "red", won = pat, conceded = rude),
            // Pat concedes: still Pat's loss.
            game(pat, "green", rude, "red", won = rude, conceded = pat),
            // A draw: neither.
            game(pat, "green", rude, "red", won = null),
            // Pat with another deck.
            game(pat, "blue", rude, "red", won = rude),
            // Ash plays Pat's green deck (shared with Ash): Ash's game, not Pat's.
            game(ash, "green", rude, "red", won = ash),
        )

    private fun summary(id: String) = DeckSummary(id, "name of $id", 60, 10, "2026-11-28T00:00:00Z", "Pat")

    @Test
    fun `F-0137-C each deck's record is the asking player's wins and losses with it, concessions included`() {
        val records = DeckRecords.of(games, pat)
        assertEquals(DeckRecord(wins = 3, losses = 2), records["green"])
        assertEquals(DeckRecord(wins = 0, losses = 1), records["blue"])
        assertEquals(setOf("green", "blue"), records.keys, "only decks Pat played")

        assertEquals(DeckRecord(wins = 1, losses = 0), DeckRecords.of(games, ash)["green"], "Ash's own game")
        assertEquals(DeckRecord(wins = 3, losses = 4), DeckRecords.of(games, rude)["red"])
    }

    @Test
    fun `F-0137-C the deck list carries the records, from the Hall loaded once for many reads`() {
        var loads = 0
        var saved = games
        val hall =
            HallCache {
                loads++
                Hall(saved, ZoneOffset.UTC, emptyList()) { true }
            }
        val library =
            DeckLibrary(
                mine = listOf(summary("green"), summary("blue"), summary("never-played")),
                sharedWithMe = listOf(summary("red")),
            )

        val first = withRecords(library, hall, pat)
        assertEquals(listOf(3 to 2, 0 to 1, 0 to 0), first.mine.map { it.wins to it.losses })
        assertEquals(listOf(0 to 0), first.sharedWithMe.map { it.wins to it.losses }, "Pat never played red")

        // RudeLeft's view of the same decks: red is his.
        val his = withRecords(library, hall, rude)
        assertEquals(3 to 4, his.sharedWithMe.single().let { it.wins to it.losses })

        repeat(5) { withRecords(library, hall, pat) }
        assertEquals(1, loads, "the kept games are read once, not once per deck list or per deck")

        // A game end drops the kept games; the next deck list sees the new game.
        saved = games + game(pat, "blue", rude, "red", won = pat)
        hall.invalidate()
        assertEquals(1 to 1, withRecords(library, hall, pat).mine[1].let { it.wins to it.losses })
        assertEquals(2, loads)
    }

    @Test
    fun `no Hall, or no decks, leaves the list as it was`() {
        val library = DeckLibrary(listOf(summary("green")), emptyList())
        assertSame(library, withRecords(library, null, pat))
        var loads = 0
        val hall =
            HallCache {
                loads++
                Hall(games, ZoneOffset.UTC, emptyList()) { true }
            }
        val empty = DeckLibrary(emptyList(), emptyList())
        assertSame(empty, withRecords(empty, hall, pat))
        assertEquals(0, loads, "an empty library does not load the games")
    }
}
