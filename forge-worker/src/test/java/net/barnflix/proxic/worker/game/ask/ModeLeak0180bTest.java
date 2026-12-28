package net.barnflix.proxic.worker.game.ask;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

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
import net.barnflix.proxic.worker.game.run.GameHost;

import java.io.File;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

/**
 * Spec 0180b -- a mode question asked of a player who does not control the
 * card (Library of Lat-Nam: "An opponent chooses one") never names the card's
 * id while it is in its caster's hand (HiddenIds; the Lab's check-hidden-hands
 * over check-modes' chooser-lat-nam game).
 */
class ModeLeak0180bTest {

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
        Match match = new Match(GameHost.matchRules(), seats, "spec 0180b");
        return new Game(seats, GameHost.matchRules(), match);
    }

    private static Card in(Game game, Player owner, String name, ZoneType zone) {
        PaperCard paper = StaticData.instance().getCommonCards().getCard(name);
        assertNotNull(paper, name + " is not in Forge's cards");
        Card card = CardFactory.getCard(paper, owner, game);
        card.setZone(owner.getZone(zone));
        return card;
    }

    /** The leak: Bob picks the mode of Alice's Library of Lat-Nam, still in her hand. */
    @Test
    void anOpponentsPickNeverNamesAHandCard() {
        Game game = game();
        Player alice = game.getPlayers().get(0);
        Player bob = game.getPlayers().get(1);
        Card lib = in(game, alice, "Library of Lat-Nam", ZoneType.Hand);
        assertEquals("mode:0", MatchController.modeId(0, lib, bob));
        assertEquals("mode:2", MatchController.modeId(2, lib, bob));
        assertFalse(MatchController.choosesOwn(lib, bob), "Bob's subject is named as Bob may know it");
        // Nor from her library, or the stack zone while it is still being cast.
        assertEquals("mode:1", MatchController.modeId(1, in(game, alice, "Library of Lat-Nam", ZoneType.Library), bob));
        Card casting = in(game, alice, "Library of Lat-Nam", ZoneType.Hand);
        casting.setZone(game.getStackZone());
        assertEquals(ZoneType.Stack, casting.getZone().getZoneType());
        assertEquals("mode:1", MatchController.modeId(1, casting, bob));
    }

    /** Today's ids are kept where nothing is hidden: the chooser's own card, or a public one. */
    @Test
    void theCastersOwnAndPublicCardsKeepTheirIds() {
        Game game = game();
        Player alice = game.getPlayers().get(0);
        Player bob = game.getPlayers().get(1);
        Card abrade = in(game, alice, "Abrade", ZoneType.Hand);
        assertEquals("mode:0:card:" + abrade.getId(), MatchController.modeId(0, abrade, alice));
        assertTrue(MatchController.choosesOwn(abrade, alice));
        Card prince = in(game, alice, "Charming Prince", ZoneType.Battlefield);
        assertEquals("mode:1:card:" + prince.getId(), MatchController.modeId(1, prince, bob),
                "a face-up permanent is everyone's");
        prince.turnFaceDown(true);
        assertEquals("mode:1", MatchController.modeId(1, prince, bob), "a face-down one is not");
        assertEquals("mode:0", MatchController.modeId(0, null, alice), "no card");
    }
}
