package net.barnflix.proxic.worker.game.report;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.google.gson.JsonArray;
import forge.LobbyPlayer;
import forge.StaticData;
import forge.deck.Deck;
import forge.game.Game;
import forge.game.Match;
import forge.game.card.Card;
import forge.game.card.CardFactory;
import forge.game.player.IGameEntitiesFactory;
import forge.game.player.Player;
import forge.game.player.PlayerController;
import forge.game.player.RegisteredPlayer;
import forge.game.zone.ZoneType;
import forge.item.PaperCard;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import net.barnflix.proxic.worker.ForgeRuntime;
import net.barnflix.proxic.worker.game.ask.MatchController;
import net.barnflix.proxic.worker.game.run.GameHost;

import java.io.File;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * Cards exiled face down and given back to their owner's hand
 * (Bottled Cloister, Necropotence, Memory Jar ...) stay hidden from the other
 * player as they come back: in the play log and in the report window. Played
 * on Forge's own game and zone moves, in Forge's own order: the card is moved
 * to exile face up, then turned face down (ChangeZoneAllEffect), then moved
 * to the hand, where Forge makes a new, face-up object. Both seats (HID-003).
 */
class FaceDownReturnTest {

    @BeforeAll
    static void loadForge() {
        List<Path> candidates = new ArrayList<>();
        String given = System.getProperty("forge.res", System.getenv("FORGE_RES"));
        if (given != null) {
            candidates.add(Path.of(given));
        }
        candidates.add(Path.of("..", "spikes", "forge-phase0a", "forge-upstream", "forge-gui", "res"));
        candidates.add(Path.of("/forge/forge-gui/res"));
        Path res = candidates.stream().filter(p -> Files.isDirectory(p.resolve("cardsfolder"))).findFirst()
                .orElseThrow(() -> new AssertionError("Forge's resources not found in " + candidates
                        + " -- set -Dforge.res=<forge-gui/res>"));
        new ForgeRuntime(new File(res.toAbsolutePath().toString())).ensureLoaded();
    }

    private static final class TestSeat extends LobbyPlayer implements IGameEntitiesFactory {
        TestSeat(String name) {
            super(name);
        }

        @Override
        public void hear(LobbyPlayer player, String message) {
        }

        @Override
        public PlayerController createMindSlaveController(Player master, Player slave) {
            return null;
        }

        @Override
        public Player createIngamePlayer(Game game, int id) {
            return new Player(getName(), game, id);
        }
    }

    private Game game;
    private Player alice;
    private Player bob;
    private PlayLog log;
    /** The face-down state of each move as Forge announced it, as ActionReports' Move keeps it. */
    private final List<Boolean> movedFaceDown = new ArrayList<>();
    private final List<ZoneType> movedFrom = new ArrayList<>();

    private void newGame() {
        TestSeat aliceSeat = new TestSeat("Alice");
        TestSeat bobSeat = new TestSeat("Bob");
        List<RegisteredPlayer> regs = List.of(
                new RegisteredPlayer(new Deck()).setPlayer(aliceSeat),
                new RegisteredPlayer(new Deck()).setPlayer(bobSeat));
        Match match = new Match(GameHost.matchRules(), regs, "test");
        game = new Game(regs, GameHost.matchRules(), match);
        alice = game.getPlayers().get(0);
        bob = game.getPlayers().get(1);
        // Each seat answering its own decisions, as WorkerLobbyPlayer makes them.
        GameHost host = new GameHost();
        alice.setFirstController(new MatchController(game, alice, aliceSeat, host, 1, 1));
        bob.setFirstController(new MatchController(game, bob, bobSeat, host, 2, 2));
        log = new PlayLog(game, p -> p == alice ? 1 : p == bob ? 2 : null);
        game.subscribeToEvents(log.new Listener());
        game.subscribeToEvents(new Object() {
            @com.google.common.eventbus.Subscribe
            public void on(forge.game.event.GameEventCardChangeZone moved) {
                movedFaceDown.add(moved.card().isFaceDown());
                movedFrom.add(moved.from() == null ? null : moved.from().zoneType());
            }
        });
    }

    private Card inHand(String name) {
        PaperCard paper = StaticData.instance().getCommonCards().getCard(name);
        assertNotNull(paper, name + " is not in Forge's cards");
        Card card = CardFactory.getCard(paper, alice, game);
        card.setGameTimestamp(game.getNextTimestamp());
        game.getAction().moveTo(alice.getZone(ZoneType.Hand), card, null, null);
        return game.findById(card.getId());
    }

    /** Bottled Cloister's two halves, in Forge's order: exile, then face down; later back to the hand. */
    private Card exileFaceDownAndReturn(Card card) {
        Card exiled = game.getAction().moveTo(ZoneType.Exile, card, null, null);
        exiled.turnFaceDown(true); // ChangeZoneAllEffect: after moveTo, as ExileFaceDown says
        Map<Integer, JsonArray> exileRound = log.flush(2);
        assertFalse(exileRound.get(2).toString().contains("Grizzly Bears"),
                "the exile line already hid it from Bob: " + exileRound.get(2));
        movedFaceDown.clear();
        movedFrom.clear();
        game.getAction().moveTo(alice.getZone(ZoneType.Hand), exiled, null, null);
        return game.findById(card.getId());
    }

    @Test
    void theLogNeverNamesAFaceDownExiledCardComingBackToItsOwnersHand() {
        newGame();
        Card bears = inHand("Grizzly Bears");
        log.flush(1);
        exileFaceDownAndReturn(bears);
        Map<Integer, JsonArray> lines = log.flush(3);
        String bobs = String.valueOf(lines.get(2));
        String alices = String.valueOf(lines.get(1));
        String everyone = String.valueOf(lines.get(PlayLog.PUBLIC_SEAT));
        // Bob (and the spectators) are told a card came back, never which.
        assertFalse(bobs.contains("Grizzly Bears"), "Bob's log names Alice's returned card: " + bobs);
        assertFalse(everyone.contains("Grizzly Bears"), "the public log names it: " + everyone);
        assertTrue(bobs.contains("hand"), "Bob is still told something went to Alice's hand: " + bobs);
        // Alice, whose hand it is, still reads its name (HID-003's other half).
        assertTrue(alices.contains("Grizzly Bears"), "Alice's own card is named to her: " + alices);
    }

    @Test
    void aFaceUpExiledCardComingBackIsStillNamedToBoth() {
        // The guard is narrow: a card that was face up in exile was public there.
        newGame();
        Card bears = inHand("Grizzly Bears");
        log.flush(1);
        Card exiled = game.getAction().moveTo(ZoneType.Exile, bears, null, null);
        log.flush(2);
        game.getAction().moveTo(alice.getZone(ZoneType.Hand), exiled, null, null);
        Map<Integer, JsonArray> lines = log.flush(3);
        assertTrue(String.valueOf(lines.get(2)).contains("Grizzly Bears"), "Bob saw it in exile: " + lines.get(2));
        assertTrue(String.valueOf(lines.get(1)).contains("Grizzly Bears"), String.valueOf(lines.get(1)));
    }

    @Test
    void theReportAsksTheMoveNotTheCardNow() {
        newGame();
        Card bears = inHand("Grizzly Bears");
        Card back = exileFaceDownAndReturn(bears);
        // The card now: in Alice's hand, face up -- the question the report used to ask.
        assertEquals(ZoneType.Hand, back.getZone().getZoneType());
        assertFalse(back.isFaceDown(), "Forge gives the card back face up in the hand");
        // The move as Forge announced it (ActionReports' Move.faceDown): out of exile, face down.
        assertEquals(List.of(ZoneType.Exile), movedFrom);
        assertEquals(List.of(true), movedFaceDown, "the move out of exile is announced face down");
        // So the card was not public as it left: Bob's report shows a back.
        assertFalse(ReportReader.returnedInSight(ZoneType.Exile, movedFaceDown.get(0)),
                "a face-down exiled card was public as it came back");
        // Unchanged: face-up exile and the graveyard were public.
        assertTrue(ReportReader.returnedInSight(ZoneType.Exile, false));
        assertTrue(ReportReader.returnedInSight(ZoneType.Graveyard, false));
    }

    /** Beseech the Mirror: out of the library into exile, face down there, and into the hand, all in one effect. */
    @Test
    void theLogNeverNamesACardThatPassedFaceDownFromTheLibraryToTheHand() {
        newGame();
        String bobs = String.valueOf(throughExile(true).get(2));
        assertFalse(bobs.contains("Grizzly Bears"), "Bob's log names it: " + bobs);
        newGame();
        bobs = String.valueOf(throughExile(false).get(2));
        assertTrue(bobs.contains("Grizzly Bears"), "face up in exile it was public: " + bobs);
    }

    private Map<Integer, JsonArray> throughExile(boolean faceDown) {
        Card bears = inHand("Grizzly Bears");
        Card top = game.getAction().moveTo(alice.getZone(ZoneType.Library), bears, null, null);
        log.flush(1);
        Card exiled = game.getAction().moveTo(ZoneType.Exile, top, null, null);
        if (faceDown) {
            exiled.turnFaceDown(true);
        }
        game.getAction().moveTo(alice.getZone(ZoneType.Hand), exiled, null, null);
        return log.flush(2);
    }

    /** A card revealed as a cost, then hidden away by a later effect: the one who saw it is not told where it went. */
    @Test
    void aRevealNoEffectMadeNeverSaysWhereALaterOnePutTheCard() {
        newGame();
        Causes causes = new Causes(game);
        game.subscribeToEvents(causes.new Listener());
        Card bears = inHand("Grizzly Bears");
        causes.revealed(2, List.of(bears.getId()), "Alice revealed", null, false);
        game.getAction().moveTo(alice.getZone(ZoneType.Library), bears, null, null);
        game.fireEvent(new forge.game.event.GameEventTurnBegan(alice.getView(), 2));
        String told = String.valueOf(causes.revealFor(2, card -> new com.google.gson.JsonObject()));
        assertFalse(told.contains("\"top\"") || told.contains("\"bottom\"") || told.contains("\"library\""), told);
    }

    /** Worldpurge: back to the hand in sight, then some shuffled away unseen. Which ones is their owner's to know. */
    @Test
    void aReturnedCardIsSaidToBeInTheHandWhateverItsOwnerDidWithItUnseen() {
        for (String now : List.of("shuffled", "library", "top", "bottom")) {
            assertEquals("hand", ReportReader.lastSeen(ActionReports.Kind.BOUNCE, ZoneType.Hand, now));
            // Put into the library by the card itself (Time Ebb): said as it is.
            assertEquals(now, ReportReader.lastSeen(ActionReports.Kind.BOUNCE, ZoneType.Library, now));
        }
        // Played again in sight.
        assertEquals("battlefield", ReportReader.lastSeen(ActionReports.Kind.BOUNCE, ZoneType.Hand, "battlefield"));
    }

    /** The game restarted: an extra turn given in the old game is not told in the new one. */
    @Test
    void aRestartForgetsTheExtraTurnsOfTheOldGame() {
        newGame();
        ActionReports reports = new ActionReports(game, new java.util.concurrent.atomic.AtomicLong());
        reports.turnReports.extraTurnsFrom.computeIfAbsent(alice, p -> new java.util.ArrayDeque<>());
        reports.forgetAll();
        assertTrue(reports.turnReports.extraTurnsFrom.isEmpty());
    }
}
