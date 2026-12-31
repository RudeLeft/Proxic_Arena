package net.barnflix.proxic.worker.game.ask;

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
import forge.game.spellability.SpellAbility;
import forge.game.zone.ZoneType;
import forge.item.PaperCard;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import net.barnflix.proxic.worker.ForgeFiles;
import net.barnflix.proxic.worker.ForgeRuntime;
import net.barnflix.proxic.worker.game.run.GameHost;
import net.barnflix.proxic.worker.game.view.SpellChoices;

import java.util.List;

/** The owner's choice: the words of a cast offer, a spell's mode and an Aura's target window. */
class QuestionLooksTest {

    @BeforeAll
    static void loadForge() {
        new ForgeRuntime(ForgeFiles.res().toFile()).ensureLoaded();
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
        Match match = new Match(GameHost.matchRules(), seats, "test");
        return new Game(seats, GameHost.matchRules(), match);
    }

    private static Card inHand(Game game, Player owner, String name) {
        PaperCard paper = StaticData.instance().getCommonCards().getCard(name);
        assertNotNull(paper, name + " is not in Forge's cards");
        Card card = CardFactory.getCard(paper, owner, game);
        card.setZone(owner.getZone(ZoneType.Hand));
        return card;
    }

    /** The card's spell, cast by [caster], as Forge holds it when it asks the modes. */
    private static SpellAbility spell(Card card, Player caster) {
        SpellAbility sa = card.getFirstSpellAbility();
        sa.setActivatingPlayer(caster);
        return sa;
    }

    /** The words describe() puts after a cast offer's name and cost. */
    private static String castWords(Game game, Player owner, String name) {
        Card card = inHand(game, owner, name);
        SpellAbility sa = spell(card, owner);
        return PlayLines.castLine(sa, PlayLines.wordsWithoutName(sa, name));
    }

    /** A permanent spell's List choices row says what the card does. */
    @Test
    void aPermanentSpellSaysItsWords() {
        Game game = game();
        Player alice = game.getPlayers().get(0);
        assertEquals("Cast Bonesplitter. Equipped creature gets +2/+0. Equip {1}",
                castWords(game, alice, "Bonesplitter"));
        assertEquals("Cast Pacifism. Enchant creature. Enchanted creature can't attack or block.",
                castWords(game, alice, "Pacifism"));
        assertEquals("Cast Grizzly Bears.", castWords(game, alice, "Grizzly Bears"));
        assertEquals("Cast Serra Angel. Flying, vigilance", castWords(game, alice, "Serra Angel"));
        // An instant keeps today's line (describe's own words).
        assertNull(castWords(game, alice, "Lightning Bolt"));
    }

    /** A Room is offered once a door: each says its own words, never the other door's. */
    @Test
    void eachDoorSaysItsOwnWords() {
        Game game = game();
        Player alice = game.getPlayers().get(0);
        Card room = inHand(game, alice, "Bottomless Pool // Locker Room");
        java.util.List<String> said = new java.util.ArrayList<>();
        for (SpellAbility sa : room.getSpellAbilities()) {
            said.add(PlayLines.castLine(sa, ""));
        }
        assertEquals(List.of(
                "Cast Bottomless Pool. When you unlock this door, return up to one target creature to its owner's hand.",
                "Cast Locker Room. Whenever one or more creatures you control deal combat damage to a player,"
                        + " draw a card."), said);
    }

    /** Collective Brutality's first mode, as the stack sends it to both seats. */
    @Test
    void collectiveBrutalitysFirstModeSaysAnInstant() {
        Game game = game();
        Player alice = game.getPlayers().get(0);
        SpellAbility sa = spell(inHand(game, alice, "Collective Brutality"), alice);
        String first = SpellChoices.modes(sa).get(0).getAsJsonObject().get("text").getAsString();
        assertEquals("Target opponent reveals their hand. You choose an instant or sorcery card from it."
                + " That player discards that card.", first);
    }

    /** An Aura's target window: the game says what it enchants ("Choose a creature to enchant"). */
    @Test
    void anAurasTargetWindowSaysWhatItEnchants() {
        Game game = game();
        Player alice = game.getPlayers().get(0);
        SpellAbility umbra = spell(inHand(game, alice, "Hyena Umbra"), alice);
        assertEquals("Hyena Umbra: Enchant creature", Targets.targetPrompt(umbra));
        SpellAbility animate = spell(inHand(game, alice, "Animate Dead"), alice);
        assertEquals("Animate Dead: Enchant creature card in a graveyard", Targets.targetPrompt(animate));
    }
}
