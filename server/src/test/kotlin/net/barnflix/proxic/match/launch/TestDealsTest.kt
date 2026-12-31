package net.barnflix.proxic.match.launch

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import net.barnflix.proxic.deck.DeckEntry
import net.barnflix.proxic.match.worker.WorkerSeat
import net.barnflix.proxic.match.worker.startGameFrame
import net.barnflix.proxic.match.worker.workerCommand
import net.barnflix.proxic.start.ServerConfig
import java.io.File
import java.time.Duration
import java.time.Instant
import java.util.UUID
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** The test-only deal: the store, the worker's switch, the frame. */
class TestDealsTest {
    private val host = UUID.randomUUID()
    private val guest = UUID.randomUUID()

    private fun config(testDeals: Boolean) =
        ServerConfig(
            host = "0.0.0.0",
            port = 0,
            databaseUrl = null,
            forgeWorkerJar = "worker.jar",
            dataRoot = "data",
            forgeResRoot = "res",
            testDeals = testDeals,
        )

    @Test
    fun `a deal is for the next match between exactly those players, once`() {
        val deals = TestDeals()
        deals.queue(mapOf(host to SeatDeal(hand = listOf("Plains")), guest to SeatDeal()))

        assertNull(deals.take(setOf(host, UUID.randomUUID())), "another pair took it")
        assertNotNull(deals.take(setOf(guest, host)))
        assertNull(deals.take(setOf(host, guest)), "taken twice")
    }

    @Test
    fun `a deal nobody took is forgotten`() {
        var now = Instant.parse("2026-11-16T12:00:00Z")
        val deals = TestDeals(clock = { now }, keep = Duration.ofMinutes(10))
        deals.queue(mapOf(host to SeatDeal(hand = listOf("Plains")), guest to SeatDeal()))
        now = now.plus(Duration.ofMinutes(11))

        assertNull(deals.take(setOf(host, guest)))
    }

    @Test
    fun `a deal must name 2 to 4 players and at most seven for a hand`() {
        val two = listOf(TestDealSeat("RudeLeft"), TestDealSeat("Pat"))
        assertNull(testDealProblem(TestDealRequest(two)))
        assertNotNull(testDealProblem(TestDealRequest(two.take(1))))
        val four = two + TestDealSeat("the-computer") + TestDealSeat("the-computer-2")
        assertNull(testDealProblem(TestDealRequest(four)))
        assertNotNull(testDealProblem(TestDealRequest(four + TestDealSeat("the-computer-3"))))
        assertNotNull(testDealProblem(TestDealRequest(listOf(TestDealSeat("Pat"), TestDealSeat("pat")))))
        val eight = TestDealSeat("RudeLeft", hand = List(8) { "Plains" })
        assertNotNull(testDealProblem(TestDealRequest(listOf(eight, two[1]))))
        val blank = TestDealSeat("RudeLeft", top = listOf(" "))
        assertNotNull(testDealProblem(TestDealRequest(listOf(blank, two[1]))))
    }

    /** The worker refuses any deal unless started with --lab-deal; the server passes it only with the switch on. */
    @Test
    fun `the worker is started with --lab-deal only with the switch on`() {
        val jar = File("worker.jar")
        val off = workerCommand(config(false), jar)
        assertFalse("--lab-deal" in off, "switch off: $off")
        val on = workerCommand(config(true), jar)
        // After the resource root: the worker reads its first argument as that.
        assertEquals(listOf("res", "--lab-deal"), on.takeLast(2))
    }

    @Test
    fun `the switch is off unless the environment says true`() {
        assertFalse(ServerConfig.fromEnvironment { null }.testDeals)
        assertFalse(ServerConfig.fromEnvironment { if (it == "PROXIC_TEST_DEALS") "yes" else null }.testDeals)
        assertTrue(ServerConfig.fromEnvironment { if (it == "PROXIC_TEST_DEALS") "true" else null }.testDeals)
    }

    @Test
    fun `a dealt seat carries labDeal and an undealt one does not`() {
        val cards = listOf(DeckEntry(60, "Plains", null, null, "60 Plains", 1))
        val frame =
            startGameFrame(
                UUID.randomUUID(),
                listOf(
                    WorkerSeat("RudeLeft", 1, cards, deal = SeatDeal(listOf("Plains"), listOf("Plains", "Plains"))),
                    WorkerSeat("Pat", 2, cards),
                ),
            )
        val players = frame.getValue("players") as JsonArray
        assertEquals(
            """{"hand":["Plains"],"top":["Plains","Plains"]}""",
            (players[0] as JsonObject)["labDeal"].toString(),
        )
        assertNull((players[1] as JsonObject)["labDeal"])
    }

    /** The battlefield travels in labDeal only when named, and is held to its own limits. */
    @Test
    fun `a dealt battlefield reaches the worker's labDeal, within its limits`() {
        val cards =
            listOf(
                DeckEntry(56, "Plains", null, null, "56 Plains", 1),
                DeckEntry(4, "Grizzly Bears", null, null, "4 Grizzly Bears", 2),
            )
        val frame =
            startGameFrame(
                UUID.randomUUID(),
                listOf(
                    WorkerSeat("RudeLeft", 1, cards, deal = SeatDeal(battlefield = listOf("Grizzly Bears", "Plains"))),
                    WorkerSeat("Pat", 2, cards),
                ),
            )
        val players = frame.getValue("players") as JsonArray
        assertEquals(
            """{"hand":[],"top":[],"battlefield":["Grizzly Bears","Plains"]}""",
            (players[0] as JsonObject)["labDeal"].toString(),
        )
        val pat = TestDealSeat("Pat")
        val forty = TestDealSeat("RudeLeft", battlefield = List(40) { "Plains" })
        val fortyOne = TestDealSeat("RudeLeft", battlefield = List(41) { "Plains" })
        assertNull(testDealProblem(TestDealRequest(listOf(forty, pat))))
        assertNotNull(testDealProblem(TestDealRequest(listOf(fortyOne, pat))))
        assertNotNull(testDealProblem(TestDealRequest(listOf(TestDealSeat("RudeLeft", battlefield = listOf("")), pat))))
    }

    /** cantPayYet travels in labDeal only when named, at most ten names. */
    @Test
    fun `cards that can't pay yet reach the worker's labDeal, within their limit`() {
        val cards = listOf(DeckEntry(60, "Plains", null, null, "60 Plains", 1))
        val frame =
            startGameFrame(
                UUID.randomUUID(),
                listOf(
                    WorkerSeat("RudeLeft", 1, cards, deal = SeatDeal(cantPayYet = listOf("Royal Herbalist"))),
                    WorkerSeat("Pat", 2, cards, deal = SeatDeal()),
                ),
            )
        val players = frame.getValue("players") as JsonArray
        assertEquals(
            """{"hand":[],"top":[],"cantPayYet":["Royal Herbalist"]}""",
            (players[0] as JsonObject)["labDeal"].toString(),
        )
        assertEquals("""{"hand":[],"top":[]}""", (players[1] as JsonObject)["labDeal"].toString())
        val pat = TestDealSeat("Pat")
        val ten = TestDealSeat("RudeLeft", cantPayYet = List(10) { "Opt" })
        assertNull(testDealProblem(TestDealRequest(listOf(ten, pat))))
        assertNotNull(
            testDealProblem(TestDealRequest(listOf(TestDealSeat("RudeLeft", cantPayYet = List(11) { "Opt" }), pat))),
        )
        assertNotNull(testDealProblem(TestDealRequest(listOf(TestDealSeat("RudeLeft", cantPayYet = listOf(" ")), pat))))
    }

    /** The random picks and dice travel in labDeal only when named, within their limits. */
    @Test
    fun `the random picks and dice reach the worker's labDeal, within their limits`() {
        val cards = listOf(DeckEntry(60, "Plains", null, null, "60 Plains", 1))
        val frame =
            startGameFrame(
                UUID.randomUUID(),
                listOf(
                    WorkerSeat(
                        "RudeLeft",
                        1,
                        cards,
                        deal =
                            SeatDeal(
                                contraptions = listOf("Goblin Slingshot"),
                                attractions = listOf("Pick-a-Beeble"),
                                dice = listOf("d6:6", "d20:1"),
                            ),
                    ),
                    WorkerSeat("Pat", 2, cards, deal = SeatDeal()),
                ),
            )
        val players = frame.getValue("players") as JsonArray
        assertEquals(
            """{"hand":[],"top":[],"contraptions":["Goblin Slingshot"],"attractions":["Pick-a-Beeble"],""" +
                """"dice":["d6:6","d20:1"]}""",
            (players[0] as JsonObject)["labDeal"].toString(),
        )
        assertEquals("""{"hand":[],"top":[]}""", (players[1] as JsonObject)["labDeal"].toString())
        val pat = TestDealSeat("Pat")

        fun problem(seat: TestDealSeat) = testDealProblem(TestDealRequest(listOf(seat, pat)))
        assertNull(problem(TestDealSeat("RudeLeft", contraptions = List(15) { "C$it" }, dice = List(20) { "d6:6" })))
        assertNotNull(problem(TestDealSeat("RudeLeft", contraptions = List(16) { "C$it" })))
        assertNotNull(problem(TestDealSeat("RudeLeft", attractions = List(11) { "A$it" })))
        assertNotNull(problem(TestDealSeat("RudeLeft", dice = List(21) { "d6:6" })))
        assertNotNull(problem(TestDealSeat("RudeLeft", attractions = listOf(" "))))
        for (bad in listOf("6", "d6:7", "d6:0", "d1:1", "d6:6 ", "d6:x")) {
            assertNotNull(problem(TestDealSeat("RudeLeft", dice = listOf(bad))), bad)
        }
        assertNull(problem(TestDealSeat("RudeLeft", dice = listOf("d4:4", "d100:37"))))
    }
}
