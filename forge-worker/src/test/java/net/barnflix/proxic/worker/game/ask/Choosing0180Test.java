package net.barnflix.proxic.worker.game.ask;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.google.gson.JsonObject;
import forge.LobbyPlayer;
import forge.StaticData;
import forge.card.CardRules;
import forge.card.ICardFace;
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
import forge.game.trigger.Trigger;
import forge.game.trigger.WrappedAbility;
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
import java.util.Set;
import java.util.TreeSet;

/**
 * Spec 0180 (Decision 55) -- the worker's half of Cancel at a spell's first
 * "Choose one": who may cancel (F-0180-A), what the question then says
 * (F-0180-B), and the check that no card's other half is a modal spell
 * (F-0180-D). The game itself: the Lab's check-modes "cancel" scenarios.
 */
class Choosing0180Test {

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
        Match match = new Match(GameHost.matchRules(), seats, "spec 0180");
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

    /** F-0180-A -- the caster's first pick of a spell cast from priority: Cancel. */
    @Test
    void theCastersFirstPickCancels() {
        Game game = game();
        Player alice = game.getPlayers().get(0);
        Card abrade = inHand(game, alice, "Abrade");
        SpellAbility sa = spell(abrade, alice);
        assertTrue(MatchController.cancelsAtModes(sa, alice, abrade.getId(), 0, 1),
                "Abrade's Choose one, cast by Alice from her move: Cancel");
        // Escalate's and "one or more"'s first pick too (min 1, several in all).
        assertTrue(MatchController.cancelsAtModes(sa, alice, abrade.getId(), 0, 2), "choose two's first pick");
    }

    /** F-0180-A -- every other mode question keeps today's answer: no Cancel. */
    @Test
    void nothingElseCancels() {
        Game game = game();
        Player alice = game.getPlayers().get(0);
        Player bob = game.getPlayers().get(1);
        Card abrade = inHand(game, alice, "Abrade");
        SpellAbility sa = spell(abrade, alice);
        int id = abrade.getId();
        assertFalse(MatchController.cancelsAtModes(sa, alice, -1, 0, 1),
                "not cast from priority (an effect casts it, or nothing is being cast)");
        assertFalse(MatchController.cancelsAtModes(sa, alice, id + 1000, 0, 1),
                "another card is the one being cast");
        assertFalse(MatchController.cancelsAtModes(sa, alice, id, 1, 1),
                "a later pick: Pass means no more modes");
        assertFalse(MatchController.cancelsAtModes(sa, alice, id, 0, 0),
                "choose up to: Pass means no mode");
        assertFalse(MatchController.cancelsAtModes(sa, bob, id, 0, 1),
                "another player asked the modes (an opponent chooses)");
        assertFalse(MatchController.cancelsAtModes(null, alice, id, 0, 1), "no ability");

        SpellAbility copy = sa.copy(abrade, alice, false, true);
        copy.setCopied(true);
        assertFalse(MatchController.cancelsAtModes(copy, alice, id, 0, 1), "a copy of the spell");
    }

    /** F-0180-A -- a modal trigger, even of the card being cast: no Cancel. */
    @Test
    void aModalTriggerNeverCancels() {
        Game game = game();
        Player alice = game.getPlayers().get(0);
        Card prince = inHand(game, alice, "Charming Prince");
        Trigger trigger = prince.getTriggers().iterator().next();
        SpellAbility sa = trigger.ensureAbility().copy(prince, alice, false, true);
        sa.setTrigger(trigger);
        sa.setActivatingPlayer(alice);
        WrappedAbility wrapped = new WrappedAbility(trigger, sa, null);
        wrapped.setActivatingPlayer(alice);
        assertTrue(wrapped.isTrigger());
        assertFalse(MatchController.cancelsAtModes(wrapped, alice, prince.getId(), 0, 1),
                "Charming Prince's enter trigger is not a spell being cast");
    }

    /** F-0180-B -- the question says Cancel cancels the cast, back to where it was, nothing spent. */
    @Test
    void theQuestionSaysWhatComesBack() {
        Game game = game();
        Player alice = game.getPlayers().get(0);
        Card abrade = inHand(game, alice, "Abrade");
        JsonObject about = new JsonObject();
        about.addProperty("name", "Abrade");
        about.addProperty("kind", "spell");
        // A payment backed out of before leaves its mana abilities on the
        // ability until the next payment: never said at the mode step.
        about.addProperty("untap", "true");
        about.addProperty("kept", "Treasure");
        GameHost.backsOutOfCast(about, abrade);
        assertEquals("cast", about.get("cancel").getAsString());
        assertEquals("hand", about.get("from").getAsString());
        assertNull(about.get("untap"), "nothing is paid at the mode step");
        assertNull(about.get("kept"), "nothing is paid at the mode step");

        Card fromGrave = CardFactory.getCard(StaticData.instance().getCommonCards().getCard("Abrade"), alice, game);
        fromGrave.setZone(alice.getZone(ZoneType.Graveyard));
        JsonObject again = new JsonObject();
        GameHost.backsOutOfCast(again, fromGrave);
        assertEquals("graveyard", again.get("from").getAsString(), "cast from a graveyard goes back there");

        GameHost.backsOutOfCast(null, abrade); // nothing asked about: no harm
    }

    /**
     * F-0180-D (the research's open check) -- a modal spell on a card's other
     * half (an adventure, an omen, a split half, a modal double-faced back)
     * would be cast with the card's state switched first, and a Cancel would
     * have to switch it back. Forge has none: every modal spell is a main
     * face. If a Forge update adds one, this fails and the Cancel's clean-up
     * must be checked for it.
     */
    @Test
    void noModalSpellOnACardsOtherHalf() {
        Set<String> found = new TreeSet<>();
        int mainFaces = 0;
        for (PaperCard paper : StaticData.instance().getCommonCards().getUniqueCards()) {
            CardRules rules = paper.getRules();
            for (ICardFace face : rules.getAllFaces()) {
                if (face == null) {
                    continue;
                }
                for (String ability : face.getAbilities()) {
                    if (!ability.contains("SP$ Charm")) {
                        continue;
                    }
                    if (face == rules.getMainPart()) {
                        mainFaces++;
                    } else {
                        found.add(paper.getName() + " // " + face.getName());
                    }
                }
            }
        }
        // The scan sees modal spells at all (Abrade, Izzet Charm, ...: over 500).
        assertTrue(mainFaces > 400, "modal spells read from Forge's cards: " + mainFaces);
        assertTrue(found.isEmpty(), "modal spells on a card's other half: " + found);
    }
}
