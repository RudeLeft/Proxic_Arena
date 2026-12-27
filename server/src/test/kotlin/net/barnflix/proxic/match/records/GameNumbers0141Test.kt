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
 * Spec 0141 (F-0141-B) -- the four board counts behind the five new badges
 * (Pacifist, Board Wipe, Mana Screwed, Domain, Mana Flooded), from recorded
 * Mechanics Lab games (protocol/fixtures/numbers/board-*.jsonl, cut from the
 * Lab's wipes-wrath, combat-choices trample-two-blockers and player-state
 * traces), both seats' boards handed to the real routing as the pump does:
 * each counted once, though every board is on both seats' streams; and
 * nothing hidden read or kept (as F-0136-D).
 */
class GameNumbers0141Test {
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

    /** The four counts per seat: attack turns, most died at once, lands at the end, most basic types. */
    private fun PlayerNumbers.board() = listOf(attackTurns, mostDiedAtOnce, landsAtEnd, mostBasicTypes)

    private fun played(name: String): Map<Int, List<Int>> {
        val live = live()
        val decisions = MatchDecisions(DecisionAnnouncer.NONE)
        NumbersFixtures.boards(name).forEach { decisions.handle(live, it) }
        return live.numbers.rows().associate { it.seat to it.board() }
    }

    private fun fromSeat(
        name: String,
        seat: Int,
    ): Map<Int, List<Int>> {
        val numbers = GameNumbers(seat)
        NumbersFixtures.boards(name).forEach { numbers.board(it.seat, it.state) }
        return numbers.rows().associate { it.seat to it.board() }
    }

    @Test
    fun `F-0141-B Wrath of God -- fifteen creatures died at once, nobody attacked, six and five Forests`() {
        assertEquals(mapOf(1 to listOf(0, 15, 6, 1), 2 to listOf(0, 15, 5, 1)), played("board-wipe-wrath"))
    }

    @Test
    fun `F-0141-B a trampling attack -- Alice attacked in one turn, Bob never, two creatures died at once`() {
        assertEquals(mapOf(1 to listOf(1, 2, 7, 1), 2 to listOf(0, 2, 6, 1)), played("board-combat-trample"))
    }

    @Test
    fun `F-0141-B mixed lands -- three basic land types for Alice, two for Bob`() {
        assertEquals(mapOf(1 to listOf(1, 0, 6, 3), 2 to listOf(0, 0, 6, 2)), played("board-player-state"))
    }

    @Test
    fun `F-0141-B each counted once -- either seat's boards alone give the same counts`() {
        for (name in GAMES) {
            val both = played(name)
            assertEquals(both, fromSeat(name, 1), "$name: seat 1's boards alone")
            assertEquals(both, fromSeat(name, 2), "$name: seat 2's boards alone")
        }
    }

    @Test
    fun `Domain and Mana Flooded -- five basic types, twelve lands, a land creature is a land`() {
        val lands =
            listOf("Plains", "Island", "Swamp", "Mountain", "Forest").mapIndexed { i, t ->
                """{"id":"card:${i + 1}","seat":1,"types":"Basic Land - $t"}"""
            } +
                (6..11).map { """{"id":"card:$it","seat":1,"types":"Land"}""" } +
                """{"id":"card:12","seat":1,"types":"Land Creature - Forest Dryad"}""" +
                """{"id":"card:13","seat":2,"types":"Creature - Bear"}"""
        val numbers = GameNumbers(1)
        numbers.board(1, board(turn = 7, battlefield = lands.joinToString(",")))
        val alice = numbers.rows().first { it.seat == 1 }
        assertEquals(listOf(0, 0, 12, 5), alice.board())
        // Lands leave: the count is the board's as the game ends; the most types stays.
        numbers.board(1, board(turn = 8, battlefield = lands.take(2).joinToString(",")))
        assertEquals(listOf(0, 0, 2, 5), numbers.rows().first { it.seat == 1 }.board())
    }

    @Test
    fun `Board Wipe counts creatures only -- a land or artifact destroyed with them is not a death`() {
        val off = """"from":{"zone":"battlefield","seat":2}"""
        val graveyard = """"to":{"zone":"graveyard","seat":2},"why":"destroyed""""
        val creature = { id: Int -> """{"card":"card:$id",$off,$graveyard,"last":{"power":2,"toughness":2}}""" }
        val thing = { id: Int -> """{"card":"card:$id",$off,$graveyard}""" }
        val exiled = """{"card":"card:30",$off,"to":{"zone":"exile","seat":2},"last":{"power":3,"toughness":3}}"""
        val numbers = GameNumbers(1)
        val moves = ((1..4).map(creature) + (10..14).map(thing) + exiled).joinToString(",")
        numbers.board(1, board(turn = 6, battlefield = "", extra = "\"moves\":[$moves],"))
        assertEquals(
            4,
            numbers.rows().first().mostDiedAtOnce,
            "four creatures died; five things and an exiled creature did not",
        )
    }

    /**
     * F-0141-B's hidden half -- Alice's own face-down permanent (her board
     * carries its real card: here, a land with every basic type), a hand, a
     * library and an exiled card with land types, and an "attacker" id that is
     * a hand card: the counts equal those of the same board as Bob sees it
     * (the face-down card "Face-down", a creature; nothing else), and the
     * tally keeps no card id.
     */
    @Test
    fun `F-0141-B nothing hidden is read or kept`() {
        val forest = """{"id":"card:1","seat":1,"types":"Basic Land - Forest"}"""
        val everyBasic = "Land - Plains Island Swamp Mountain Forest"
        val realFaceDown = """{"id":"card:2","seat":1,"faceDown":true,"name":"Hidden","types":"$everyBasic"}"""
        val asBobSees = """{"id":"card:2","seat":1,"faceDown":true,"name":"Face-down","types":"Creature"}"""
        val hidden =
            """
            "hand":[{"id":"card:77","seat":1,"types":"Basic Land - Island"}],
            "library":[{"id":"card:78","seat":1,"types":"Basic Land - Swamp"}],
            "exile":[{"id":"card:79","seat":1,"faceDown":true,"types":"Basic Land - Plains"}],
            "combat":{"attackers":[{"id":"card:77","target":{"player":2}}]},
            """.trimIndent()
        val withHidden = GameNumbers(1)
        withHidden.board(1, board(turn = 4, battlefield = "$forest,$realFaceDown", extra = hidden))
        withHidden.board(1, board(turn = 5, battlefield = "$forest,$realFaceDown"))
        val asSeen = GameNumbers(1)
        asSeen.board(1, board(turn = 4, battlefield = "$forest,$asBobSees"))
        asSeen.board(1, board(turn = 5, battlefield = "$forest,$asBobSees"))

        assertEquals(asSeen.rows(), withHidden.rows())
        assertEquals(listOf(0, 0, 1, 1), withHidden.rows().first { it.seat == 1 }.board())
        val kept = withHidden.kept()
        assertFalse(kept.contains("card:"), kept)
        for (id in 77..79) assertFalse(kept.contains("$id"), "the tally kept $id: $kept")
    }

    private fun board(
        turn: Int,
        battlefield: String,
        extra: String = "",
    ): JsonObject =
        Json
            .parseToJsonElement(
                """
                {"gameEpoch":0,"turn":$turn,"seat":1,$extra
                 "players":[{"seat":1,"life":20,"mulligans":0,"thisTurn":{"spells":0}},
                            {"seat":2,"life":20,"mulligans":0,"thisTurn":{"spells":0}}],
                 "battlefield":[$battlefield]}
                """.trimIndent(),
            ).jsonObject

    private companion object {
        val GAMES = listOf("board-wipe-wrath", "board-combat-trample", "board-player-state")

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
