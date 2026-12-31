package net.barnflix.proxic.match.live

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import net.barnflix.proxic.match.launch.Match
import net.barnflix.proxic.match.launch.MatchParticipant
import net.barnflix.proxic.match.launch.MatchStatus
import net.barnflix.proxic.match.worker.MatchWorker
import net.barnflix.proxic.room.ComputerLevel
import net.barnflix.proxic.start.ServerConfig
import java.util.UUID
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** A game for 3 or 4 when a player loses, concedes or stays away: the others play on. */
class PlayersOutTest {
    private var now = 1_000_000L
    private val away = 10 * 60_000L
    private val conceded = mutableListOf<Int>()
    private val send = { seat: Int -> conceded.add(seat) }
    private val live = game(computers = 0)
    private val links get() = live.links

    @Test
    fun `a player gone 10 minutes leaves the game once everyone still here agrees`() {
        everyoneHere()
        links.closed(4, "4")
        now += away - 1
        assertEquals("NOT_AWAY", live.endForAway(user(1), now, send = send))
        now += 1
        assertNull(live.endForAway(user(1), now, send = send))
        assertEquals(listOf<LinkEvent>(LinkEvent.Agreed(pause(4, listOf(1)))), links.tick())
        assertEquals(emptyList(), links.tick(), "told once")
        assertNull(live.endForAway(user(2), now, send = send))
        assertEquals(emptyList(), conceded, "seat 3 has not agreed")
        assertNull(live.endForAway(user(3), now, send = send))
        assertEquals(listOf(4), conceded)
        // The engine has yet to carry it out, and the others already play on.
        assertEquals(listOf<LinkEvent>(LinkEvent.Resumed(setOf(4))), links.tick())
        assertFalse(links.paused)
    }

    @Test
    fun `coming back takes back what the others agreed`() {
        everyoneHere()
        links.closed(4, "4")
        now += away
        live.endForAway(user(1), now, send = send)
        live.endForAway(user(2), now, send = send)
        links.opened(4, "b")
        assertEquals("NOT_AWAY", live.endForAway(user(3), now, send = send))
        links.closed(4, "b")
        live.endForAway(user(3), now, send = send)
        assertEquals(emptyList(), conceded, "seats 1 and 2 agreed about the time before")
    }

    @Test
    fun `the last one who had not agreed goes too, and the rest play on`() {
        everyoneHere()
        links.closed(4, "4")
        now += away
        live.endForAway(user(1), now, send = send)
        live.endForAway(user(2), now, send = send)
        live.endAgreed(now, send = send)
        assertEquals(emptyList(), conceded)
        links.closed(3, "3")
        live.endAgreed(now, send = send)
        assertEquals(listOf(4), conceded)
        assertTrue(links.paused, "seat 3 is waited for in its turn")
    }

    @Test
    fun `whoever is out is never waited for, has no say, and what the computer thinks is not asked`() {
        val live = game(computers = 1)
        everyoneHere(live)
        live.snapshotTaken(1, board(out = 2))
        assertEquals(emptyList(), live.links.closed(2, "2"))
        assertFalse(live.links.paused)
        live.links.closed(3, "3")
        now += away
        live.links.opened(2, "back")
        assertEquals("NOT_A_PLAYER", live.endForAway(user(2), now, send = send))
        assertNull(live.endForAway(user(1), now, send = send))
        assertEquals(listOf(3), conceded, "seat 4 is the computer's: seat 1 is the only one to agree")
    }

    @Test
    fun `going out while dropped ends the pause`() {
        everyoneHere()
        links.closed(2, "2")
        assertTrue(links.paused)
        live.snapshotTaken(1, board(out = 2))
        assertEquals(emptyList(), links.pauses(), "a page that opens now is told of no pause")
        assertEquals(listOf<LinkEvent>(LinkEvent.Resumed(setOf(2))), links.tick())
        assertFalse(links.paused)
    }

    @Test
    fun `conceding and closing the page at once holds nobody up`() {
        everyoneHere()
        assertNull(live.concede(user(2), send))
        assertEquals(emptyList(), links.closed(2, "2"))
        assertFalse(links.paused)
    }

    @Test
    fun `a game left to the computers is over once nobody has watched it for the limit`() {
        val live = game(computers = 2)
        everyoneHere(live)
        live.snapshotTaken(1, board(out = 1))
        live.links.closed(2, "2")
        now += 1_000
        assertTrue(live.match.leftToTheComputer(live.links, now), "only seat 2 still plays, and is gone")
        live.snapshotTaken(1, board(out = 2))
        assertFalse(live.match.leftToTheComputer(live.links, now), "seat 1 is watching")
        live.links.closed(1, "1")
        assertFalse(live.match.leftToTheComputer(live.links, now - 1))
        assertTrue(live.match.leftToTheComputer(live.links, now))
    }

    private fun everyoneHere(live: LiveMatch = this.live) = (1..4).forEach { live.links.opened(it, "$it") }

    private fun pause(
        seat: Int,
        agreed: List<Int>,
    ) = SeatPause(seat, now - away, now, back = false, agreed)

    private fun board(out: Int) =
        Json
            .parseToJsonElement("""{"players":[{"seat":3},{"seat":$out,"out":"Conceded"}]}""")
            .jsonObject

    private fun user(seat: Int) = USERS[seat - 1]

    private fun game(computers: Int): LiveMatch =
        LiveMatch(
            Match(
                matchId = UUID.randomUUID(),
                setupId = UUID.randomUUID(),
                roomId = UUID.randomUUID(),
                status = MatchStatus.RUNNING,
                presetId = "COMMANDER_FFA",
                participants =
                    (1..4).map {
                        MatchParticipant(
                            user(it),
                            it,
                            UUID.randomUUID(),
                            "Deck",
                            "Player $it",
                            computer = ComputerLevel.EASY.takeIf { _ -> it > 4 - computers },
                        )
                    },
            ),
            worker = MatchWorker(CONFIG, UUID.randomUUID()),
            links = SeatLinks({ away }) { now },
        )

    private companion object {
        val USERS = List(4) { UUID.randomUUID() }
        val CONFIG =
            ServerConfig(
                host = "0.0.0.0",
                port = 0,
                databaseUrl = null,
                forgeWorkerJar = null,
                dataRoot = "build/test-players-out",
            )
    }
}
