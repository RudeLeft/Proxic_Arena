package net.barnflix.proxic.worker.game.run;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;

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
import net.barnflix.proxic.worker.ForgeRuntime;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import java.io.File;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

/**
 * Spec 0173 (Phase 12 Decisions 35 and 39) -- what a question's subject is,
 * as everyone may be told it (`about.seen`), and the stack entry it belongs
 * to while that resolves (`resolving`). Never a card in a hand, never a
 * face-down card (HID-001). The real game is the browser's 0173 shots.
 */
class Subject0173Test {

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

    private static Game game() {
        List<RegisteredPlayer> seats = List.of(
                new RegisteredPlayer(new Deck()).setPlayer(new TestSeat("Alice")),
                new RegisteredPlayer(new Deck()).setPlayer(new TestSeat("Bob")));
        Match match = new Match(GameHost.matchRules(), seats, "spec 0173");
        return new Game(seats, GameHost.matchRules(), match);
    }

    private static Card card(Game game, Player owner, String name) {
        PaperCard paper = StaticData.instance().getCommonCards().getCard(name);
        assertNotNull(paper, name + " is not in Forge's cards");
        return CardFactory.getCard(paper, owner, game);
    }

    /** F-0173-D: a face-up battlefield card is seen by everyone; a hand card and a face-down card never. */
    @Test
    void theSeenSubjectIsOnlyWhatEveryoneCanSee() {
        Game game = game();
        Player alice = game.getPlayers().get(0);
        Card shenanigans = card(game, alice, "Boggart Shenanigans");
        assertEquals("card:" + shenanigans.getId(),
                QuestionFacts.seenSubject(game, shenanigans, ZoneType.Battlefield));
        // In a hand: never.
        assertNull(QuestionFacts.seenSubject(game, shenanigans, ZoneType.Hand));
        assertNull(QuestionFacts.seenSubject(game, shenanigans, ZoneType.Library));
        assertNull(QuestionFacts.seenSubject(game, shenanigans, ZoneType.Graveyard));
        // Face down on the battlefield: never.
        Card morph = card(game, alice, "Raging Goblin");
        morph.turnFaceDown(true);
        assertNull(QuestionFacts.seenSubject(game, morph, ZoneType.Battlefield));
        assertNull(QuestionFacts.seenSubject(game, null, ZoneType.Battlefield));
    }

    /** F-0173-D: the spell being cast (in the stack zone, not yet an entry) is "casting". */
    @Test
    void theSpellBeingCastIsCasting() {
        Game game = game();
        Card shock = card(game, game.getPlayers().get(0), "Shock");
        assertEquals("casting", QuestionFacts.seenSubject(game, shock, ZoneType.Stack));
    }

    /** F-0173-E: nothing resolving, no stack entry; resolving over an empty stack, none either. */
    @Test
    void resolvingNamesNoEntryWhenNothingResolves() {
        Game game = game();
        assertNull(QuestionFacts.resolvingOf(null, false, null));
        assertNull(QuestionFacts.resolvingOf(game, false, null));
        game.getStack().setResolving(true);
        assertNull(QuestionFacts.resolvingOf(game, false, null), "an empty stack has no top");
        game.getStack().setResolving(false);
        assertNull(new GameHost().questionFacts.resolving(), "no game yet");
    }

    /** F-0173-A: a spell from the asker's hand, not yet an entry (Abrade's "Choose one"), is named for the asker. */
    @Test
    void aSpellCastFromTheHandIsTheAskersHandCardUntilItIsAnEntry() {
        Game game = game();
        Player alice = game.getPlayers().get(0);
        Card abrade = card(game, alice, "Abrade");
        abrade.setCastFrom(alice.getZone(ZoneType.Hand));
        org.junit.jupiter.api.Assertions.assertTrue(QuestionFacts.castFromHand(game, abrade, ZoneType.Stack));
        // Not in the stack zone: not this case.
        org.junit.jupiter.api.Assertions.assertFalse(QuestionFacts.castFromHand(game, abrade, ZoneType.Hand));
        // Cast from the graveyard (flashback): not a hand card.
        abrade.setCastFrom(alice.getZone(ZoneType.Graveyard));
        org.junit.jupiter.api.Assertions.assertFalse(QuestionFacts.castFromHand(game, abrade, ZoneType.Stack));
    }
}
