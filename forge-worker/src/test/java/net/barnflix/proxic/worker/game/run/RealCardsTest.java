package net.barnflix.proxic.worker.game.run;

import static org.junit.jupiter.api.Assertions.assertNotNull;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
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
import forge.game.spellability.SpellAbility;
import forge.game.zone.ZoneType;
import forge.item.PaperCard;
import org.junit.jupiter.api.BeforeAll;

import net.barnflix.proxic.worker.ForgeRuntime;
import net.barnflix.proxic.worker.game.view.PlayerStates;
import net.barnflix.proxic.worker.game.view.States;

import java.io.File;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** A game of real cards with no match behind it: Alice and Bob, cards put where a test needs them. */
public abstract class RealCardsTest {

    @BeforeAll
    protected static void loadForge() {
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

    protected static final class TestSeat extends LobbyPlayer implements IGameEntitiesFactory {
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

    protected Game game;
    protected Player alice;
    protected Player bob;
    protected Map<Player, Integer> seats;

    protected void newGame() {
        List<RegisteredPlayer> regs = List.of(
                new RegisteredPlayer(new Deck()).setPlayer(new TestSeat("Alice")),
                new RegisteredPlayer(new Deck()).setPlayer(new TestSeat("Bob")));
        Match match = new Match(GameHost.matchRules(), regs, getClass().getSimpleName());
        game = new Game(regs, GameHost.matchRules(), match);
        alice = game.getPlayers().get(0);
        bob = game.getPlayers().get(1);
        seats = new LinkedHashMap<>();
        seats.put(alice, 1);
        seats.put(bob, 2);
    }

    protected Card make(Player owner, String name) {
        PaperCard paper = StaticData.instance().getCommonCards().getCard(name);
        assertNotNull(paper, name + " is not in Forge's cards");
        Card card = CardFactory.getCard(paper, owner, game);
        card.setGameTimestamp(game.getNextTimestamp());
        return card;
    }

    protected Card onBattlefield(Player owner, String name) {
        Card card = make(owner, name);
        game.getAction().moveTo(owner.getZone(ZoneType.Battlefield), card, null, null);
        game.getAction().checkStaticAbilities();
        return game.findById(card.getId());
    }

    /** [name]'s spell, its card in the graveyard (where it goes as it resolves: a public zone). */
    protected SpellAbility spell(Player owner, String name) {
        Card card = make(owner, name);
        Card there = game.getAction().moveTo(owner.getZone(ZoneType.Graveyard), card, null, null);
        SpellAbility sa = there.getFirstSpellAbility();
        sa.setActivatingPlayer(owner);
        return sa;
    }

    protected JsonObject states(Card card) {
        return States.of(card, seats, true);
    }

    protected static boolean has(JsonObject o, String key) {
        return o != null && o.has(key);
    }

    protected JsonObject player(Player p, String kind) {
        JsonArray all = PlayerStates.of(game, p, seats);
        if (all == null) {
            return null;
        }
        for (var e : all) {
            if (kind.equals(e.getAsJsonObject().get("kind").getAsString())) {
                return e.getAsJsonObject();
            }
        }
        return null;
    }
}
