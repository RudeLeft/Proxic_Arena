package net.barnflix.proxic.hall

import kotlinx.serialization.json.boolean
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import net.barnflix.proxic.lobby.GameResult
import net.barnflix.proxic.lobby.StandingsSource
import net.barnflix.proxic.lobby.standingsMessage
import org.postgresql.ds.PGSimpleDataSource
import java.time.Instant
import java.time.ZoneOffset
import java.util.UUID
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertSame

/**
 * Spec 0133 -- "Around the Arena" on the Lobby: STANDINGS carries the Belt
 * holder's defences and the last three finished results, worked out inside
 * the kept answer (F-0133-F: once per Hall generation, P11-E10), so the
 * Lobby needs no read of its own.
 */
class StandingsAroundTest {
    private fun id(name: String) = UUID.nameUUIDFromBytes(name.toByteArray())

    private fun game(
        a: String,
        b: String,
        winner: String?,
        at: Instant,
        turn: Int = 9,
        concededBy: String? = null,
    ): HallGame {
        val seats =
            listOf(
                HallSeat(id(a), 1, HallDeck("$a deck", "$a deck", null, null)),
                HallSeat(id(b), 2, HallDeck("$b deck", "$b deck", null, null)),
            )
        return HallGame(
            UUID.randomUUID(),
            at,
            seats,
            winner?.let { w -> seats.first { it.userId == id(w) }.seat },
            turn,
            concededBy?.let { c -> seats.first { it.userId == id(c) }.seat },
        )
    }

    private val start = Instant.parse("2026-11-10T12:00:00Z")

    private fun at(hours: Long) = start.plusSeconds(3600L * hours)

    // Nobody holds the Belt before these games, so Pat, the first winner, takes
    // it and then defends it twice. The last three are newest first, with a
    // draw and a concession among them; a game after "now" is not counted.
    private val games =
        listOf(
            game("Pat", "Rude", "Pat", at(0)),
            game("Pat", "Ash", "Pat", at(1), turn = 7),
            game("Pat", "Rude", "Pat", at(2), turn = 12, concededBy = "Rude"),
            game("Ash", "Cole", "Ash", at(3), turn = 9),
            game("Dana", "Bree", null, at(4), turn = 15),
            game("Rude", "Pat", "Rude", at(100), turn = 4),
        )

    @Test
    fun `STANDINGS is built once per Hall generation, defences and results included (F-0133-F)`() {
        var reads = 0
        val cache = HallCache { Hall(games, ZoneOffset.UTC) { true }.also { reads++ } }
        val now = at(5)
        val source = StandingsSource(PGSimpleDataSource(), cache) { now }

        val first = source.standings()
        // Every connection asks; the answer is worked out once.
        repeat(5) { assertSame(first, source.standings(), "handed out again, not rebuilt") }
        assertEquals(1, source.builds, "one build for one generation")
        assertEquals(1, reads, "one read of the games")

        assertEquals(id("Pat"), first.belt)
        assertEquals(2, first.beltDefences, "Pat won the Belt, then defended it twice")
        assertEquals(
            listOf(
                GameResult(id("Dana"), id("Bree"), 15, draw = true, conceded = false),
                GameResult(id("Ash"), id("Cole"), 9, draw = false, conceded = false),
                GameResult(id("Pat"), id("Rude"), 12, draw = false, conceded = true),
            ),
            first.results,
            "the last three finished games, newest first; nothing after now",
        )

        // A game ends: the Hall says so, and the next ask builds once more.
        cache.invalidate()
        source.standings()
        source.standings()
        assertEquals(2, source.builds, "one more build for the new generation")
    }

    @Test
    fun `the message carries the defences and the results, and no defences with no holder`() {
        val cache = HallCache { Hall(games, ZoneOffset.UTC) { true } }
        val message = standingsMessage(StandingsSource(PGSimpleDataSource(), cache) { at(5) }.standings())
        assertEquals(2, message["beltDefences"]!!.jsonPrimitive.int)
        val results = message["results"]!!.jsonArray
        assertEquals(3, results.size)
        val draw = results[0].jsonObject
        assertEquals(id("Dana").toString(), draw["winner"]!!.jsonPrimitive.content)
        assertEquals(true, draw["draw"]!!.jsonPrimitive.boolean)
        assertEquals(15, draw["turn"]!!.jsonPrimitive.int)
        assertEquals(true, results[2].jsonObject["conceded"]!!.jsonPrimitive.boolean)

        val empty = HallCache { Hall(emptyList(), ZoneOffset.UTC) { true } }
        val nobody = standingsMessage(StandingsSource(PGSimpleDataSource(), empty) { at(5) }.standings())
        assertNull(nobody["beltDefences"], "no holder: no defences field")
        assertEquals(0, nobody["results"]!!.jsonArray.size)
    }
}
