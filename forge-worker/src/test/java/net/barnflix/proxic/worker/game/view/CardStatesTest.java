package net.barnflix.proxic.worker.game.view;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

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
import forge.game.zone.ZoneType;
import forge.item.PaperCard;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import net.barnflix.proxic.worker.ForgeFiles;
import net.barnflix.proxic.worker.ForgeRuntime;
import net.barnflix.proxic.worker.game.combat.Attacks;
import net.barnflix.proxic.worker.game.run.GameHost;

import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * The states the worker sends
 * (States), read from Forge's own state in a real Forge game with Forge
 * 2.0.16's own cards: can't attack / block, must attack, lure, goaded,
 * detained, exerted, doesn't untap, borrowed (with how long and from what,
 * never guessed), monstrous, renowned, suspected, saddled, a Class level, a
 * chosen colour and type, leaves at end of turn; the face-down branch sends
 * only what the rules make public, from both seats (HID-003).
 */
class CardStatesTest {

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

    private Game game;
    private Player alice;
    private Player bob;
    private Map<Player, Integer> seats;

    private void newGame() {
        List<RegisteredPlayer> regs = List.of(
                new RegisteredPlayer(new Deck()).setPlayer(new TestSeat("Alice")),
                new RegisteredPlayer(new Deck()).setPlayer(new TestSeat("Bob")));
        Match match = new Match(GameHost.matchRules(), regs, "test");
        game = new Game(regs, GameHost.matchRules(), match);
        alice = game.getPlayers().get(0);
        bob = game.getPlayers().get(1);
        seats = new LinkedHashMap<>();
        seats.put(alice, 1);
        seats.put(bob, 2);
    }

    private Card onBattlefield(Player owner, String name) {
        PaperCard paper = StaticData.instance().getCommonCards().getCard(name);
        assertNotNull(paper, name + " is not in Forge's cards");
        Card card = CardFactory.getCard(paper, owner, game);
        card.setGameTimestamp(game.getNextTimestamp());
        game.getAction().moveTo(owner.getZone(ZoneType.Battlefield), card, null, null);
        return game.findById(card.getId());
    }

    private Card attach(Player owner, String aura, Card to) {
        Card a = onBattlefield(owner, aura);
        a.attachToEntity(to, null);
        game.getAction().checkStaticAbilities();
        return a;
    }

    private JsonObject states(Card card) {
        return States.of(card, seats, true);
    }

    private static boolean has(JsonObject o, String key) {
        return o != null && o.has(key);
    }

    /** Pacifism: can't attack and can't block, from Forge's own statics; none without it. */
    @Test
    void pacifismCantAttackOrBlock() {
        newGame();
        Card bears = onBattlefield(alice, "Grizzly Bears");
        onBattlefield(bob, "Grizzly Bears");
        assertNull(states(bears), "a plain Grizzly Bears has no state");
        attach(bob, "Pacifism", bears);
        JsonObject s = states(bears);
        assertTrue(has(s, "cantAttack"), "Pacifism: can't attack " + s);
        assertTrue(has(s, "cantBlock"), "Pacifism: can't block " + s);
    }

    /** A defender's own "can't attack" is its defender sigil, never a second one; decayed too. */
    @Test
    void defenderAndDecayedAreTheirOwnSigils() {
        newGame();
        Card wall = onBattlefield(alice, "Wall of Stone");
        assertFalse(has(states(wall), "cantAttack"), "the defender sigil says it");
        Card zombie = onBattlefield(alice, "Grizzly Bears");
        zombie.addChangedCardKeywords(List.of("Decayed"), List.of(), false, game.getNextTimestamp(), null);
        game.getAction().checkStaticAbilities();
        assertFalse(has(states(zombie), "cantBlock"), "the decayed sigil says it");
    }

    /** Must attack (Akoum Firebird's static) and Lure's "must be blocked". */
    @Test
    void mustAttackAndLure() {
        newGame();
        Card bird = onBattlefield(alice, "Akoum Firebird");
        assertTrue(has(states(bird), "mustAttack"), states(bird) + "");
        Card bears = onBattlefield(alice, "Grizzly Bears");
        attach(alice, "Lure", bears);
        assertEquals("all", states(bears).get("lure").getAsString());
        assertFalse(has(states(bears), "mustAttack"));
    }

    /** Goaded names who goaded it; detained, exerted. */
    @Test
    void goadedDetainedExerted() {
        newGame();
        Card bears = onBattlefield(alice, "Grizzly Bears");
        bears.addGoad(game.getNextTimestamp(), bob);
        JsonArray by = states(bears).getAsJsonArray("goadedBy");
        assertEquals(1, by.size());
        assertEquals(2, by.get(0).getAsInt(), "goaded by Bob (seat 2)");
        assertFalse(has(states(bears), "mustAttack"), "goad is its own sigil, not 'must attack'");

        Card nighthawk = onBattlefield(alice, "Vampire Nighthawk");
        nighthawk.detain(bob);
        assertTrue(has(states(nighthawk), "detained"));
        assertFalse(has(states(nighthawk), "cantAttack"), "detained says it, not can't attack");

        Card crasher = onBattlefield(alice, "Ahn-Crop Crasher");
        crasher.tap(true, null, null);
        crasher.exert(alice);
        JsonObject s = states(crasher);
        assertTrue(has(s, "exerted"), s + "");
        assertFalse(has(s, "noUntap"), "exerted is its own sigil");
    }

    /** Doesn't untap: Frost Breath's "next untap step", Mana Vault's always; only while tapped. */
    @Test
    void doesntUntap() {
        newGame();
        Card bears = onBattlefield(alice, "Grizzly Bears");
        bears.addHiddenExtrinsicKeywords(game.getNextTimestamp(), 0, List.of(States.NO_UNTAP_NEXT));
        assertFalse(has(states(bears), "noUntap"), "untapped: it doesn't matter yet");
        bears.tap(true, null, null);
        assertEquals("next", states(bears).get("noUntap").getAsString());

        Card vault = onBattlefield(alice, "Mana Vault");
        assertFalse(has(states(vault), "noUntap"), "an untapped Mana Vault");
        vault.tap(true, null, null);
        assertEquals("always", states(vault).get("noUntap").getAsString());
        Card mountain = onBattlefield(alice, "Mountain");
        mountain.tap(true, null, null);
        assertFalse(has(states(mountain), "noUntap"), "a tapped Mountain untaps");
    }

    /** Borrowed: owner and controller differ; how long and from what only when seen. */
    @Test
    void borrowedSaysOnlyWhatItKnows() {
        newGame();
        Card angel = onBattlefield(bob, "Serra Angel");
        assertFalse(has(states(angel), "borrowed"), "its owner controls it");
        angel.addTempController(alice, game.getNextTimestamp());
        JsonObject b = states(angel).getAsJsonObject("borrowed");
        assertNotNull(b, "Alice controls Bob's Angel");
        assertFalse(b.has("until") || b.has("from"), "nothing seen resolve: no duration, no source " + b);

        // The effect seen resolving (Act of Treason): until end of turn.
        States.Lends.of(game).record(angel.getId(),
                new States.Lend(alice, States.until("EOT"), "Act of Treason"));
        b = states(angel).getAsJsonObject("borrowed");
        assertEquals("EOT", b.getAsJsonArray("until").get(0).getAsString());
        assertEquals("Act of Treason", b.get("from").getAsString());

        // A record for a controller that no longer controls it is not read.
        States.Lends.of(game).record(angel.getId(),
                new States.Lend(bob, States.until("EOT"), "Act of Treason"));
        assertFalse(states(angel).getAsJsonObject("borrowed").has("from"), "stale record never read");
    }

    /** Control Magic's lasting control: "Static", from Control Magic. */
    @Test
    void controlMagicIsALastingSource() {
        newGame();
        Card angel = onBattlefield(bob, "Serra Angel");
        attach(alice, "Control Magic", angel);
        angel = game.findById(angel.getId());
        assertEquals(alice, angel.getController(), "Control Magic took it");
        JsonObject b = states(angel).getAsJsonObject("borrowed");
        assertEquals("Static", b.getAsJsonArray("until").get(0).getAsString());
        assertEquals("Control Magic", b.get("from").getAsString());
    }

    /** Forge's LoseControl words, kept to those the page says. */
    @Test
    void untilWords() {
        assertEquals(List.of("EOT"), States.until("EOT"));
        assertEquals(List.of("LeavesPlay", "LoseControl"), States.until("LeavesPlay,LoseControl"));
        assertEquals(List.of(), States.until("StaticCommandCheck"));
        assertEquals(List.of(), States.until(null));
    }

    /** Monstrous, renowned, suspected, saddled, Class level, chosen colour and type. */
    @Test
    void theRest() {
        newGame();
        Card bears = onBattlefield(alice, "Grizzly Bears");
        bears.setMonstrous(true);
        bears.setRenowned(true);
        bears.setSaddled(true);
        JsonObject s = states(bears);
        assertTrue(has(s, "monstrous") && has(s, "renowned") && has(s, "saddled"), s + "");
        Card suspect = onBattlefield(alice, "Grizzly Bears");
        suspect.setSuspected(true);
        game.getAction().checkStaticAbilities();
        s = states(suspect);
        assertTrue(has(s, "suspected"), s + "");
        assertTrue(has(s, "cantBlock"), "suspected: can't block shows too " + s);

        Card ranger = onBattlefield(alice, "Ranger Class");
        ranger.setClassLevel(2);
        assertEquals(2, states(ranger).get("classLevel").getAsInt());
        assertFalse(has(States.of(ranger, seats, false), "classLevel"), "only for a card the viewer may know");

        Card cavern = onBattlefield(alice, "Cavern of Souls");
        cavern.setChosenType("Elf");
        assertEquals("Elf", states(cavern).get("chosenType").getAsString());
        Card servant = onBattlefield(alice, "Painter's Servant");
        servant.setChosenColors(List.of("red"));
        assertEquals("red", states(servant).getAsJsonArray("chosenColors").get(0).getAsString());
        assertFalse(has(States.of(servant, seats, false), "chosenColors"));
    }

    /** Leaves at end of turn: Ball Lightning's own trigger, unearth, dash; a conditional one is not. */
    @Test
    void leavesAtEndOfTurn() {
        newGame();
        JsonObject l = states(onBattlefield(alice, "Ball Lightning")).getAsJsonObject("leaves");
        assertEquals("end", l.get("at").getAsString());
        assertEquals("sacrifice", l.get("to").getAsString());
        Card bears = onBattlefield(alice, "Grizzly Bears");
        assertFalse(has(states(bears), "leaves"));
        bears.setUnearthed(true);
        assertEquals("exile", states(bears).getAsJsonObject("leaves").get("to").getAsString());
        Card dashed = onBattlefield(alice, "Goblin Heelcutter");
        dashed.addChangedSVars(Map.of("EndOfTurnLeavePlay", "Dash"), game.getNextTimestamp(), 0);
        assertEquals("hand", states(dashed).getAsJsonObject("leaves").get("to").getAsString());
        // A card with no end-step sacrifice (Mogg Fanatic) is not marked, nor one
        // whose end-step sacrifice has a condition: Curious Obsession goes only
        // "if you didn't attack with a creature this turn" (never guessed).
        assertFalse(has(states(onBattlefield(alice, "Mogg Fanatic")), "leaves"));
        assertFalse(has(states(onBattlefield(alice, "Curious Obsession")), "leaves"));
    }

    /** HID-003 -- a face-down card with ward {2}: both seats see the ward, neither the real card's flying. */
    @Test
    void faceDownShowsOnlyWhatIsPublic() {
        newGame();
        Card angel = onBattlefield(alice, "Serra Angel");
        angel.turnFaceDown(true);
        angel.getFaceDownState().addIntrinsicKeywords(List.of("Ward:2"));
        angel.updateKeywordsCache();
        attach(bob, "Pacifism", angel);
        angel.setChosenColors(List.of("red"));
        for (Player viewer : List.of(alice, bob)) {
            JsonObject entry = CardFacts.describeShown(angel, viewer.getView(), seats);
            String json = entry.toString();
            assertFalse(json.contains("Flying"), viewer + " sees no flying: " + json);
            assertTrue(entry.has("keywords") && json.contains("Ward"), viewer + " sees the ward: " + json);
            assertTrue(entry.getAsJsonObject("states").has("cantAttack"), viewer + ": Pacifism is public " + json);
        }
        // A choice made for it is known only to who may look at it.
        assertFalse(CardFacts.describeShown(angel, bob.getView(), seats).getAsJsonObject("states")
                .has("chosenColors"), "Bob is not told the choice made for a face-down card");
        assertTrue(CardFacts.describeShown(angel, alice.getView(), seats).getAsJsonObject("states")
                .has("chosenColors"), "Alice may know it");
        JsonObject theirs = CardFacts.describeShown(angel, bob.getView(), seats);
        assertFalse(theirs.toString().contains("Serra"), "Bob is never told what it is: " + theirs);
        assertEquals("Face-down", theirs.get("name").getAsString());
        JsonObject mine = CardFacts.describeShown(angel, alice.getView(), seats);
        assertEquals("Serra Angel", mine.get("name").getAsString(), "Alice may look at her own (CR 708.5)");
    }

    /**
     * "can't attack" only when it can attack no one: Blazing Archon's
     * "Creatures can't attack you" is can't attack while its controller is the
     * only thing to attack, not once a planeswalker could be attacked.
     */
    @Test
    void cantAttackMeansNoOne() {
        newGame();
        Card bears = onBattlefield(bob, "Grizzly Bears");
        onBattlefield(alice, "Blazing Archon");
        game.getAction().checkStaticAbilities();
        assertTrue(has(states(bears), "cantAttack"), "only Alice to attack: " + states(bears));
        onBattlefield(alice, "Ajani Goldmane");
        game.getAction().checkStaticAbilities();
        assertFalse(has(states(bears), "cantAttack"), "it may attack Ajani: " + states(bears));
    }

    /** The refusal names the goaded creature left at home, and a must-attack one. */
    @Test
    void refusalNamesWhoMustAttack() {
        newGame();
        Card bears = onBattlefield(alice, "Grizzly Bears");
        bears.setSickness(false);
        game.getPhaseHandler().devModeSet(forge.game.phase.PhaseType.COMBAT_DECLARE_ATTACKERS, alice);
        forge.game.combat.Combat combat = new forge.game.combat.Combat(alice);
        assertNull(Attacks.mustAttackLeftOut(combat), "nothing must attack");
        bears.addGoad(game.getNextTimestamp(), bob);
        // Forge reads who must attack as the combat begins.
        combat = new forge.game.combat.Combat(alice);
        game.getPhaseHandler().setCombat(combat);
        String[] left = Attacks.mustAttackLeftOut(combat);
        assertNotNull(left, "the goaded Bears were left home");
        assertEquals("Grizzly Bears", left[0]);
        assertEquals("goaded", left[1]);
        // "No Attacks" is not offered while it stays home.
        assertEquals("Grizzly Bears", Attacks.mustAttack(combat));
        combat.addAttacker(bears, bob);
        assertNull(Attacks.mustAttack(combat));
        assertNull(Attacks.mustAttackLeftOut(combat), "it attacks: nothing left home");
        Card bird = onBattlefield(alice, "Akoum Firebird");
        bird.setSickness(false);
        String[] must = Attacks.mustAttackLeftOut(combat);
        assertNotNull(must, "the Firebird must attack");
        assertEquals("must", must[1]);
    }

    /** Each creature that may block is sent with the attackers it can block, and no other. */
    @Test
    void whoCanBlockWhat() {
        newGame();
        Card bears = onBattlefield(alice, "Grizzly Bears");
        Card angel = onBattlefield(alice, "Serra Angel");
        Card mine = onBattlefield(bob, "Grizzly Bears");
        Card bird = onBattlefield(bob, "Storm Crow");
        game.getPhaseHandler().devModeSet(forge.game.phase.PhaseType.COMBAT_DECLARE_BLOCKERS, alice);
        forge.game.combat.Combat combat = new forge.game.combat.Combat(alice);
        combat.addAttacker(bears, bob);
        combat.addAttacker(angel, bob);
        com.google.gson.JsonObject block = net.barnflix.proxic.worker.game.combat.CombatChoices
                .blockLayout(java.util.List.of(mine, bird), combat).getAsJsonObject("block");
        assertEquals("[\"card:" + bears.getId() + "\"]", block.get("card:" + mine.getId()).toString());
        assertEquals(2, block.getAsJsonArray("card:" + bird.getId()).size());
    }

    /** The bytes: each state object, measured (sent only on change). */
    @Test
    void theBytes() {
        newGame();
        Card bears = onBattlefield(alice, "Grizzly Bears");
        attach(bob, "Pacifism", bears);
        int pacifism = States.of(bears, seats, true).toString().getBytes(StandardCharsets.UTF_8).length;
        Card angel = onBattlefield(bob, "Serra Angel");
        angel.addTempController(alice, game.getNextTimestamp());
        States.Lends.of(game).record(angel.getId(), new States.Lend(alice, States.until("EOT"), "Act of Treason"));
        int borrowed = States.of(angel, seats, true).toString().getBytes(StandardCharsets.UTF_8).length;
        Card goaded = onBattlefield(alice, "Grizzly Bears");
        goaded.addGoad(game.getNextTimestamp(), bob);
        int goad = States.of(goaded, seats, true).toString().getBytes(StandardCharsets.UTF_8).length;
        System.out.println("bytes: pacifism " + pacifism + ", borrowed " + borrowed + ", goaded " + goad);
        // "states" plus its key and quotes is 9 more; each well under 80 bytes.
        assertTrue(pacifism < 80 && borrowed < 80 && goad < 80, pacifism + " " + borrowed + " " + goad);
    }

    /** A refused attack names the creature that must attack. */
    @Test
    void theRefusalNamesIt() {
        assertEquals("Grizzly Bears is goaded: it must attack this combat. Change your attackers.",
                Attacks.attackRefused(new String[] {"Grizzly Bears", "goaded"}));
        assertEquals("Akoum Firebird must attack this combat. Change your attackers.",
                Attacks.attackRefused(new String[] {"Akoum Firebird", "must"}));
        assertEquals(Attacks.ATTACK_REFUSED, Attacks.attackRefused(null));
    }

    /** A Killer Among Us: a creature type chosen in secret is told to nobody until the card says it is revealed. */
    @Test
    void aTypeChosenInSecretIsNotSaidUntilItIsRevealed() {
        newGame();
        Card killer = onBattlefield(alice, "A Killer Among Us");
        killer.setSecretChosenType("Goblin");
        assertFalse(String.valueOf(states(killer)).contains("Goblin"), String.valueOf(states(killer)));
        killer.revealChosenType();
        assertTrue(String.valueOf(states(killer)).contains("Goblin"), String.valueOf(states(killer)));
    }

    /** A creature mutated onto while face down: only its controller is told what lies under the pile. */
    @Test
    void aFaceDownCardUnderAMutatedPileIsNamedToItsControllerOnly() {
        newGame();
        Card pile = onBattlefield(alice, "Gemrazer");
        Card under = onBattlefield(alice, "Serra Angel");
        under.turnFaceDown(true);
        pile.addMergedCard(pile);
        pile.addMergedCard(under);
        String bobs = CardFacts.describeShown(pile, bob.getView(), seats).getAsJsonArray("merged").toString();
        assertFalse(bobs.contains("Serra"), bobs);
        assertTrue(bobs.contains("Gemrazer"), bobs);
        String alices = CardFacts.describeShown(pile, alice.getView(), seats).getAsJsonArray("merged").toString();
        assertTrue(alices.contains("Serra Angel"), alices);
    }

    @Test
    void jumpStartAndRetraceCardsCanBeCastFromTheirOwnersGraveyard() {
        newGame();
        for (String name : List.of("Radical Idea", "Raven's Crime", "Think Twice", "Lightning Bolt")) {
            Card played = onBattlefield(alice, name);
            game.getAction().moveTo(alice.getZone(ZoneType.Graveyard), played, null, null);
            Card card = game.findById(played.getId());
            assertEquals("Lightning Bolt".equals(name) ? null : "cast", PileUses.how(card, alice), name);
            assertNull(PileUses.how(card, bob), name);
        }
    }
}
