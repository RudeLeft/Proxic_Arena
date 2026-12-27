package net.barnflix.proxic.match.records

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import net.barnflix.proxic.match.launch.Match
import net.barnflix.proxic.match.launch.MatchParticipant
import net.barnflix.proxic.match.launch.MatchStatus
import net.barnflix.proxic.match.live.DecisionAnnouncer
import net.barnflix.proxic.match.live.LiveMatch
import net.barnflix.proxic.match.live.MatchDecisions
import net.barnflix.proxic.match.worker.MatchWorker
import net.barnflix.proxic.start.ServerConfig
import java.util.UUID
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse

/**
 * Spec 0136 -- each game's numbers, counted from the boards.
 *
 * F-0136-A: recorded Mechanics Lab games (NumbersFixtures), both seats' boards
 * handed to the real routing (MatchDecisions.handle) as the pump does, give
 * the numbers each scenario was built to make -- each change counted once,
 * though every change is on both seats' boards. F-0136-D: nothing hidden is
 * read or kept.
 */
class GameNumbersTest {
    private val alice = UUID.randomUUID()
    private val bob = UUID.randomUUID()

    private fun live() =
        LiveMatch(
            Match(
                matchId = UUID.randomUUID(),
                setupId = UUID.randomUUID(),
                roomId = UUID.randomUUID(),
                status = MatchStatus.RUNNING,
                presetId = "OPEN_FORMAT_1V1",
                participants =
                    listOf(
                        MatchParticipant(alice, 1, UUID.randomUUID(), "One", "Alice"),
                        MatchParticipant(bob, 2, UUID.randomUUID(), "Two", "Bob"),
                    ),
            ),
            worker = NO_WORKER,
        ) { _, _, _, _ -> true }

    /** The game through the real routing: every board of both seats, in order. */
    private fun played(name: String): Map<Int, PlayerNumbers> {
        val live = live()
        val decisions = MatchDecisions(DecisionAnnouncer.NONE)
        NumbersFixtures.boards(name).forEach { decisions.handle(live, it) }
        return live.numbers.rows().associateBy { it.seat }
    }

    /** The same game, read from one seat's boards only. */
    private fun fromSeat(
        name: String,
        seat: Int,
    ): Map<Int, PlayerNumbers> {
        val numbers = GameNumbers(seat)
        NumbersFixtures.boards(name).forEach { numbers.board(it.seat, it.state) }
        return numbers.rows().associateBy { it.seat }
    }

    @Test
    fun `F-0136-A Lightning Bolt at Bob -- three damage dealt by Alice, once`() {
        val n = played("life-bolt")
        assertEquals(3, n.getValue(1).damageDealt)
        assertEquals(3, n.getValue(1).mostDamageInTurn)
        assertEquals(0, n.getValue(2).damageDealt)
        assertEquals(3, n.getValue(2).lifeLost)
        assertEquals(17, n.getValue(2).lowestLife)
        assertEquals(20, n.getValue(2).highestLife)
        assertEquals(1, n.getValue(1).spellsCast)
        assertEquals(17, n.getValue(1).opponentLifeAtEnd)
        assertEquals(17, n.getValue(2).lifeAtEnd)
    }

    @Test
    fun `F-0136-A combat damage, trampling over two blockers -- three, from the attacker's side`() {
        val n = played("combat-trample-two-blockers")
        assertEquals(3, n.getValue(1).damageDealt)
        assertEquals(3, n.getValue(2).lifeLost)
        assertEquals(0, n.getValue(2).damageDealt)
    }

    @Test
    fun `F-0136-A Soul Warden -- three life gained, highest life 23`() {
        val n = played("life-warden")
        assertEquals(3, n.getValue(1).lifeGained)
        assertEquals(23, n.getValue(1).highestLife)
        assertEquals(0, n.getValue(1).lifeLost)
        // Forge's own count of the spells cast: three, two of them in one turn.
        assertEquals(3, n.getValue(1).spellsCast)
        assertEquals(2, n.getValue(1).mostSpellsInTurn)
    }

    @Test
    fun `F-0136-A Gray Merchant -- a loss of five is life lost, not damage dealt, and five gained`() {
        val n = played("life-merchant")
        assertEquals(5, n.getValue(2).lifeLost)
        assertEquals(0, n.getValue(1).damageDealt)
        assertEquals(5, n.getValue(1).lifeGained)
        assertEquals(25, n.getValue(1).highestLife)
        assertEquals(15, n.getValue(2).lowestLife)
    }

    @Test
    fun `F-0136-A Glistener Elves -- ten poison given, no life lost, and the game ended by poison`() {
        val n = played("life-infect")
        assertEquals(10, n.getValue(1).poisonGiven)
        assertEquals(0, n.getValue(2).lifeLost)
        assertEquals(0, n.getValue(1).damageDealt)
        assertEquals(20, n.getValue(2).lowestLife)
        assertEquals("Poisoned", NumbersFixtures.ended("life-infect")!!.lossReason)
    }

    @Test
    fun `F-0136-A Krenko -- 31 Goblins made (1, 2, 4, 8, 16), all Alice's`() {
        val n = played("flow-krenko")
        assertEquals(31, n.getValue(1).tokensCreated)
        assertEquals(0, n.getValue(2).tokensCreated)
    }

    @Test
    fun `F-0136-A a mulligan -- Alice one, Bob none`() {
        val n = played("mulligan")
        assertEquals(1, n.getValue(1).mulligans)
        assertEquals(0, n.getValue(2).mulligans)
    }

    @Test
    fun `F-0136-A each change once -- either seat's boards alone give the same numbers`() {
        for (name in GAMES) {
            val first = fromSeat(name, 1)
            assertEquals(first, fromSeat(name, 2), name)
            assertEquals(first, played(name), "$name: reading both seats' boards counted something twice")
        }
    }

    @Test
    fun `a damage source the hurt player controls is no one's damage dealt, an unnamed one is the opponent's`() {
        val numbers = GameNumbers(1)
        numbers.board(1, board(turn = 3, life = """[{"player":1,"kind":"damage","amount":1,"source":"card:5"}]"""))
        numbers.board(1, board(turn = 3, life = """[{"player":1,"kind":"damage","amount":4,"combat":true}]"""))
        val n = numbers.rows().associateBy { it.seat }
        assertEquals(0, n.getValue(1).damageDealt)
        assertEquals(4, n.getValue(2).damageDealt)
        assertEquals(5, n.getValue(1).lifeLost)
    }

    @Test
    fun `the most damage and spells in one turn are each turn's, added up at the turn's change`() {
        val numbers = GameNumbers(1)
        numbers.board(1, board(turn = 2, life = """[{"player":2,"kind":"damage","amount":6}]""", spells = 2))
        numbers.board(1, board(turn = 2, life = """[{"player":2,"kind":"damage","amount":9}]""", spells = 3))
        numbers.board(1, board(turn = 3, life = """[{"player":2,"kind":"damage","amount":10}]""", spells = 1))
        val alice = numbers.rows().first { it.seat == 1 }
        assertEquals(25, alice.damageDealt)
        assertEquals(15, alice.mostDamageInTurn)
        assertEquals(4, alice.spellsCast)
        assertEquals(3, alice.mostSpellsInTurn)
    }

    /**
     * F-0136-D -- a board carrying a hand, another player's revealed hand
     * card, a card looked at and moves out of a library, with ids, and a life
     * change naming a hand card as its source: the numbers are exactly those
     * of the same board without any of it, and the tally keeps no id at all.
     */
    @Test
    fun `F-0136-D nothing hidden is read or kept`() {
        val hidden =
            """
            "hand":[{"id":"card:77","seat":1,"name":"Lightning Bolt","token":true},{"id":"card:78","seat":1}],
            "otherHands":[{"id":"card:79","seat":2,"name":"Island"}],
            "looking":[{"id":"card:80","seat":2}],
            "library":[{"id":"card:81","seat":1}],
            "exile":[{"id":"card:82","seat":1,"faceDown":true}],
            """.trimIndent()
        val moves =
            """
            [{"card":"card:83","from":{"zone":"library","seat":1},"to":{"zone":"hand","seat":1}},
             {"from":{"zone":"library","seat":2},"to":{"zone":"hand","seat":2}}]
            """.trimIndent()
        // card:77, in seat 1's hand, is named as the source of a hit on seat 1.
        val life = """[{"player":1,"kind":"damage","amount":3,"source":"card:77"}]"""
        val withHidden = GameNumbers(1)
        withHidden.board(1, board(turn = 4, life = life, extra = hidden, moves = moves))
        val without = GameNumbers(1)
        without.board(1, board(turn = 4, life = life.replace("card:77", "card:999"), moves = "[]"))

        assertEquals(without.rows(), withHidden.rows())
        // Read from the hand, card:77 would have made this seat 1's own damage.
        assertEquals(3, withHidden.rows().first { it.seat == 2 }.damageDealt)
        val kept = withHidden.kept()
        for (id in 77..83) assertFalse(kept.contains("$id"), "the tally kept $id: $kept")
        assertFalse(kept.contains("card:"), kept)
    }

    private fun board(
        turn: Int,
        life: String = "[]",
        spells: Int = 0,
        extra: String = "",
        moves: String = "[]",
    ): JsonObject =
        Json
            .parseToJsonElement(
                """
                {"gameEpoch":0,"turn":$turn,"seat":1,$extra
                 "players":[{"seat":1,"life":20,"mulligans":0,"thisTurn":{"spells":$spells}},
                            {"seat":2,"life":20,"mulligans":0,"thisTurn":{"spells":0}}],
                 "battlefield":[{"id":"card:5","seat":1,"name":"Sulfurous Springs"}],
                 "life":{"key":"life:$turn","changes":$life},
                 "moves":$moves}
                """.trimIndent(),
            ).jsonObject

    private companion object {
        val GAMES =
            listOf(
                "life-bolt",
                "life-warden",
                "life-merchant",
                "life-infect",
                "flow-krenko",
                "mulligan",
                "combat-trample-two-blockers",
            )

        val NO_WORKER =
            MatchWorker(
                ServerConfig(
                    host = "0.0.0.0",
                    port = 0,
                    databaseUrl = null,
                    forgeWorkerJar = null,
                    dataRoot = "build/test-game-numbers",
                ),
                UUID.randomUUID(),
            )
    }
}
