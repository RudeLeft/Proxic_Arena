package net.barnflix.proxic.worker.game.report;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.google.gson.JsonObject;
import forge.LobbyPlayer;
import forge.StaticData;
import forge.card.CardStateName;
import forge.deck.Deck;
import forge.game.Game;
import forge.game.Match;
import forge.game.ability.ApiType;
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

import net.barnflix.proxic.worker.ForgeRuntime;
import net.barnflix.proxic.worker.game.run.GameHost;
import net.barnflix.proxic.worker.game.ask.MatchController;
import net.barnflix.proxic.worker.game.ask.Looking;
import net.barnflix.proxic.worker.game.ask.PlayLines;
import net.barnflix.proxic.worker.game.view.States;
import net.barnflix.proxic.worker.game.view.ViewerSnapshot;
import net.barnflix.proxic.worker.game.view.CardNames;

import java.io.File;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Spec 0205 -- Gate 9's word, window and mark fixes, on Forge's own cards:
 * the glued "fromBoot Nipper" (B4-D2), a locked Room named "Face-down"
 * (B5-D3, both seats, a real face-down card still hidden), "CARDNAME" in a
 * "choose what it does" label (Petals of Insight), the put-back report's
 * place (B5-D2), and a dashed or blitzed creature's "leaves at end of turn"
 * state after a real cast and resolve (B4-D1).
 */
class WordFixes0205Test {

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
    private Map<Player, Integer> seats;

    private void newGame() {
        TestSeat aliceSeat = new TestSeat("Alice");
        TestSeat bobSeat = new TestSeat("Bob");
        List<RegisteredPlayer> regs = List.of(
                new RegisteredPlayer(new Deck()).setPlayer(aliceSeat),
                new RegisteredPlayer(new Deck()).setPlayer(bobSeat));
        Match match = new Match(GameHost.matchRules(), regs, "spec 0205");
        game = new Game(regs, GameHost.matchRules(), match);
        alice = game.getPlayers().get(0);
        bob = game.getPlayers().get(1);
        GameHost host = new GameHost();
        alice.setFirstController(new MatchController(game, alice, aliceSeat, host, 1, 1));
        bob.setFirstController(new MatchController(game, bob, bobSeat, host, 2, 2));
        seats = new LinkedHashMap<>();
        seats.put(alice, 1);
        seats.put(bob, 2);
    }

    private Card make(Player owner, String name) {
        PaperCard paper = StaticData.instance().getCommonCards().getCard(name);
        assertNotNull(paper, name + " is not in Forge's cards");
        Card card = CardFactory.getCard(paper, owner, game);
        card.setGameTimestamp(game.getNextTimestamp());
        return card;
    }

    private Card onBattlefield(Player owner, String name) {
        Card card = make(owner, name);
        game.getAction().moveTo(owner.getZone(ZoneType.Battlefield), card, null, null);
        return game.findById(card.getId());
    }

    private Card inHand(Player owner, String name) {
        Card card = make(owner, name);
        game.getAction().moveTo(owner.getZone(ZoneType.Hand), card, null, null);
        return game.findById(card.getId());
    }

    // --- 1. B4-D2: "Remove a counter fromBoot Nipper." -------------------------------------

    /** F-0205-A -- Forge's own glued words, mended; anything else unchanged. */
    @Test
    void removeACounterFromIsSpaced() {
        assertEquals("Remove a counter from Boot Nipper.",
                PlainWords.stackDescription("Remove a counter fromBoot Nipper.", "Thrull Parasite"));
        assertEquals("Remove 2 counters from Boot Nipper (57).",
                PlainWords.tidyJoins("Remove 2  counters fromBoot Nipper (57)."));
        assertEquals("Remove all counters from Pentad Prism.",
                PlainWords.stackDescription("Remove all counters fromPentad Prism.", null));
        // Never inside a word, never a lower-case join, never a correct one.
        assertEquals("Draw a card from your library.",
                PlainWords.stackDescription("Draw a card from your library.", null));
        assertEquals("Remove a counter from Boot Nipper.",
                PlainWords.stackDescription("Remove a counter from Boot Nipper.", null));
    }

    // --- 2. B5-D3: a locked Room is not "Face-down" ------------------------------------------

    /** F-0205-B -- both doors locked: the Room's own name to both seats, in the snapshot and the worker's words. */
    @Test
    void aLockedRoomIsNamedToBothSeats() {
        newGame();
        Card room = onBattlefield(alice, "Bottomless Pool // Locker Room");
        room.updateRooms();
        assertEquals(CardStateName.EmptyRoom, room.getCurrentStateName(), "both doors locked");
        assertFalse(room.isFaceDown());
        assertEquals("", room.getName(), "Forge's locked Room has no name of its own (the trap)");
        String full = "Bottomless Pool // Locker Room";
        for (Player viewer : List.of(alice, bob)) {
            JsonObject entry = ViewerSnapshot.describe(room, viewer.getView(), seats);
            assertEquals(full, entry.get("name").getAsString(), "seat " + seats.get(viewer) + ": " + entry);
            assertEquals(full, CardNames.nameFor(room, viewer.getView()));
        }
        assertEquals(full, CardNames.cardName(room.getView()));
        assertEquals(full, Looking.revealName(room.getView()));
    }

    /** F-0205-B -- HID: a real face-down card stays hidden from the other seat and known to its own (HID-003). */
    @Test
    void aFaceDownCardIsStillHidden() {
        newGame();
        Card morph = onBattlefield(alice, "Willbender");
        morph.turnFaceDown(true);
        game.getAction().checkStaticAbilities();
        assertTrue(morph.isFaceDown());
        JsonObject bobs = ViewerSnapshot.describe(morph, bob.getView(), seats);
        assertFalse(bobs.toString().contains("Willbender"), "Bob is told what Alice's face-down card is: " + bobs);
        assertEquals("Face-down", bobs.get("name").getAsString());
        assertEquals("Face-down", CardNames.nameFor(morph, bob.getView()));
        assertEquals("Face-down card", Looking.revealName(morph.getView()));
        JsonObject alices = ViewerSnapshot.describe(morph, alice.getView(), seats);
        assertEquals("Willbender", alices.get("name").getAsString(), "Alice knows her own: " + alices);
    }

    // --- 3. CARDNAME / NICKNAME ----------------------------------------------------------

    /** F-0205-C -- Petals of Insight's "choose what it does" labels say its name. */
    @Test
    void petalsOfInsightsChoicesSayItsName() {
        newGame();
        Card petals = inHand(alice, "Petals of Insight");
        SpellAbility choice = null;
        for (SpellAbility sa = petals.getFirstSpellAbility(); sa != null; sa = sa.getSubAbility()) {
            if (sa.getApi() == ApiType.GenericChoice) {
                choice = sa;
            }
        }
        assertNotNull(choice, "Petals of Insight's GenericChoice");
        List<SpellAbility> options = new ArrayList<>(choice.getAdditionalAbilityList("Choices"));
        assertEquals(2, options.size());
        List<String> labels = PlayLines.describe(options);
        for (String label : labels) {
            assertFalse(label.contains("CARDNAME") || label.contains("NICKNAME"), label);
        }
        assertTrue(labels.get(0).contains("return Petals of Insight to its owner's hand"), labels.get(0));
    }

    /** F-0205-C -- the one helper: the name, and Forge's short name for NICKNAME. */
    @Test
    void theNamedHelper() {
        assertEquals("Sacrifice Raffine, Scheming Seer: Raffine deals 1 damage.",
                PlainWords.named("Sacrifice CARDNAME: NICKNAME deals 1 damage.", "Raffine, Scheming Seer"));
        assertEquals("No placeholder.", PlainWords.named("No placeholder.", "Raffine, Scheming Seer"));
        assertEquals("You gain 1 life.", PlainWords.effectWords("Sacrifice CARDNAME: You gain 1 life.", "Bob"));
    }

    // --- 4. B5-D2: where a put-back goes ------------------------------------------------------

    private static SpellAbility changeZoneOf(Card card) {
        for (SpellAbility sa = card.getFirstSpellAbility(); sa != null; sa = sa.getSubAbility()) {
            if (sa.getApi() == ApiType.ChangeZone || sa.getApi() == ApiType.ChangeZoneAll) {
                return sa;
            }
        }
        throw new AssertionError("no hand-to-library move on " + card);
    }

    private static List<SpellAbility> chainOf(Card card) {
        List<SpellAbility> chain = new ArrayList<>();
        for (SpellAbility sa = card.getFirstSpellAbility(); sa != null; sa = sa.getSubAbility()) {
            chain.add(sa);
        }
        return chain;
    }

    /** F-0205-D -- Seek New Knowledge on the bottom, Perish the Thought shuffled in, Brainstorm on top. */
    @Test
    void putBackSaysWhereTheCardsWent() {
        newGame();
        Card seek = inHand(alice, "Seek New Knowledge");
        assertEquals("bottom", WhoChooses.putBackPlace(changeZoneOf(seek), chainOf(seek)));
        Card perish = inHand(alice, "Perish the Thought");
        assertEquals("shuffled", WhoChooses.putBackPlace(changeZoneOf(perish), chainOf(perish)));
        Card brainstorm = inHand(alice, "Brainstorm");
        assertEquals("top", WhoChooses.putBackPlace(changeZoneOf(brainstorm), chainOf(brainstorm)));

        assertEquals("Alice put a card from their hand on the bottom of their library.",
                ReportWords.putBackWords("Alice", "their", "a card", 0, "bottom"));
        assertEquals("Bob shuffled a card from your hand into your library.",
                ReportWords.putBackWords("Bob", "your", "a card", 0, "shuffled"));
        assertEquals("You drew 3 cards, then put 2 cards from your hand on top of your library.",
                ReportWords.putBackWords("You", "your", "2 cards", 3, "top"));
    }

    // --- 6. B4-D1: dash and blitz leave at end of turn ------------------------------------------

    private Card castAndResolve(String name, java.util.function.Predicate<SpellAbility> how) {
        Card card = inHand(alice, name);
        SpellAbility spell = null;
        for (SpellAbility sa : card.getSpellAbilities()) {
            if (sa.isSpell() && how.test(sa)) {
                spell = sa;
            }
        }
        assertNotNull(spell, name + ": no such spell");
        spell.setActivatingPlayer(alice);
        game.getStack().addAndUnfreeze(spell);
        game.getStack().resolveStack();
        Card now = null;
        for (Card c : alice.getCardsIn(ZoneType.Battlefield)) {
            if (name.equals(c.getName())) {
                now = c;
            }
        }
        assertNotNull(now, name + " did not resolve onto the battlefield");
        return now;
    }

    /** F-0205-E -- a real dash cast: Forge's earlier "AtEOT" mark no longer hides the dash. */
    @Test
    void aDashedCreatureLeavesToTheHand() {
        newGame();
        Card scout = castAndResolve("Mardu Scout", SpellAbility::isDash);
        assertEquals("AtEOT", scout.getSVar("EndOfTurnLeavePlay"),
                "Forge's earliest mark is still AtEOT (why the SVar alone failed)");
        JsonObject s = States.of(scout, seats, true);
        assertNotNull(s, "no states at all on a dashed Mardu Scout");
        assertEquals("hand", s.getAsJsonObject("leaves").get("to").getAsString(), s.toString());
    }

    /** F-0205-E -- a real blitz cast: sacrificed at end of turn. */
    @Test
    void aBlitzedCreatureIsSacrificed() {
        newGame();
        Card requisitioner = castAndResolve("Riveteers Requisitioner", SpellAbility::isBlitz);
        JsonObject s = States.of(requisitioner, seats, true);
        assertNotNull(s, "no states at all on a blitzed Riveteers Requisitioner");
        assertEquals("sacrifice", s.getAsJsonObject("leaves").get("to").getAsString(), s.toString());
    }

    /** F-0205-E -- cast normally: no leaves state. */
    @Test
    void castNormallyItStays() {
        newGame();
        Card scout = castAndResolve("Mardu Scout", sa -> !sa.isDash());
        JsonObject s = States.of(scout, seats, true);
        assertFalse(s != null && s.has("leaves"), String.valueOf(s));
    }

    /** F-0205-E -- one failed read loses only its own state, and is counted (said on the worker's log). */
    @Test
    void oneFailedReadKeepsTheOthers() {
        newGame();
        Card bears = onBattlefield(alice, "Grizzly Bears");
        JsonObject out = new JsonObject();
        int before = States.FAILED.get();
        States.read("test", bears, () -> {
            throw new IllegalStateException("planted");
        });
        States.read("test2", bears, () -> out.addProperty("kept", true));
        assertEquals(before + 1, States.FAILED.get());
        assertTrue(out.has("kept"));
    }
}
