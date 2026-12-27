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

/** What happens to a Belt whose holder did not play in time. */
class BeltOverdueTest {
    private val names = listOf("Ash", "Bree", "Cole", "Dee", "Eve").associateBy { id(it) }

    private fun view(
        games: List<HallGame>,
        now: String,
    ) = Hall(games, ZoneOffset.UTC) { true }.view(Instant.parse(now), id("Ash"))

    private fun HallView.holder() = belt.holder?.let { names[java.util.UUID.fromString(it)] }

    /** Each time the Belt passed on without a game, newest first: who got it, and when. */
    private fun HallView.passedOn() =
        latest
            .filter { it.kind == "belt" }
            .map { names[java.util.UUID.fromString(it.players.first())] to it.at }

    private fun HallView.has(
        who: String,
        badge: String,
    ) = badges.any { wall -> wall.key == badge && wall.holders.any { it.userId == id(who).toString() } }

    // Ash's Belt falls due on 2 February, in a new season nobody has played in yet.
    private val taken = game("Ash", "Bree", "2027-01-30T12:00:00Z")

    @Test
    fun `an overdue holder who wins the season's first game has defended the Belt`() {
        val after = view(listOf(taken, game("Ash", "Bree", "2027-02-05T12:00:00Z")), "2027-02-05T13:00:00Z")
        assertEquals("Ash", after.holder())
        assertEquals(1, after.belt.defences)
        assertEquals("2027-01-30T12:00:00Z", after.belt.since, "one reign, not two")
        assertEquals("2027-02-08T12:00:00Z", after.belt.defendBy)
        assertEquals(emptyList(), after.passedOn())
        assertFalse(after.has("Ash", "usurper"), "Ash took it from nobody")
    }

    @Test
    fun `an overdue holder who loses the season's first game has lost the Belt to the winner`() {
        val after = view(listOf(taken, game("Bree", "Ash", "2027-02-05T12:00:00Z")), "2027-02-05T13:00:00Z")
        assertEquals("Bree", after.holder())
        assertEquals(0, after.belt.defences)
        assertTrue(after.latest.first().beltTaken, "Latest says the win took it")
        assertEquals(emptyList(), after.passedOn())
        assertTrue(after.has("Bree", "usurper"))
    }

    @Test
    fun `a season's first game without the overdue holder passes the Belt to its winner`() {
        val after = view(listOf(taken, game("Cole", "Dee", "2027-02-05T12:00:00Z")), "2027-02-05T13:00:00Z")
        assertEquals("Cole", after.holder())
        assertEquals(listOf("Cole" to "2027-02-05T12:00:00Z"), after.passedOn())
        assertEquals("belt", after.latest.first().kind, "the game first, then the Belt passed on")
    }

    @Test
    fun `an overdue holder's own game counts first before December 28 too`() {
        val games = listOf(game("Ash", "Bree", "2026-11-27T12:00:00Z"), game("Ash", "Bree", "2026-12-05T12:00:00Z"))
        val after = view(games, "2026-12-05T13:00:00Z")
        assertEquals("Ash" to 1, after.holder() to after.belt.defences)
        assertEquals(emptyList(), after.passedOn())
    }

    @Test
    fun `a game finished at the very moment the Belt falls due is in time`() {
        val games = listOf(game("Ash", "Bree", "2027-01-10T12:00:00Z"), game("Ash", "Bree", "2027-01-13T12:00:00Z"))
        val after = view(games, "2027-01-13T13:00:00Z")
        assertEquals("Ash" to 1, after.holder() to after.belt.defences)
    }

    @Test
    fun `with nobody playing for two weeks the holder keeps the Belt, overdue`() {
        // Bree played too, but three days before it fell due, not since.
        val quiet = view(listOf(game("Ash", "Bree", "2027-01-05T12:00:00Z")), "2027-01-19T12:00:00Z")
        assertEquals("Ash", quiet.holder())
        assertEquals("2027-01-08T12:00:00Z", quiet.belt.defendBy, "still due")
        assertEquals(emptyList(), quiet.passedOn())
    }

    @Test
    fun `after a quiet spell the Belt passes to the best rated of those playing again`() {
        // Eve is the best rated, but has not played for two weeks.
        val before =
            listOf(game("Ash", "Bree", "2027-01-03T12:00:00Z")) + wins("Eve", "Bree", "2027-01-04T01:00:00Z") +
                game("Ash", "Bree", "2027-01-05T12:00:00Z")
        val after = view(before + game("Cole", "Dee", "2027-01-20T12:00:00Z"), "2027-01-20T13:00:00Z")
        assertEquals("Cole", after.holder())
        assertEquals(listOf("Cole" to "2027-01-20T12:00:00Z"), after.passedOn())
    }

    @Test
    fun `when it falls due the Belt passes to the best rated player who played in the last three days`() {
        val games =
            listOf(game("Ash", "Bree", "2027-01-03T12:00:00Z")) + wins("Eve", "Bree", "2027-01-04T01:00:00Z") +
                game("Ash", "Bree", "2027-01-05T12:00:00Z") + game("Cole", "Dee", "2027-01-06T12:00:00Z")
        val after = view(games, "2027-01-08T13:00:00Z")
        assertEquals("Cole", after.holder())
        assertEquals(listOf("Cole" to "2027-01-08T12:00:00Z"), after.passedOn())
    }

    @Test
    fun `hand-overs before December 28 stay as they were made, and stop there`() {
        // One game, then nothing: until the change the Belt went back and forth every three days.
        val games = listOf(game("Ash", "Bree", "2026-12-15T12:00:00Z"))
        val made =
            listOf(
                "Ash" to "2026-12-27T12:00:00Z",
                "Bree" to "2026-12-24T12:00:00Z",
                "Ash" to "2026-12-21T12:00:00Z",
                "Bree" to "2026-12-18T12:00:00Z",
            )
        assertEquals(made, view(games, "2026-12-28T06:00:00Z").passedOn())
        val later = view(games, "2027-01-20T12:00:00Z")
        assertEquals(made, later.passedOn(), "none after the change")
        assertEquals("Ash", later.holder())
    }
}
