package net.barnflix.proxic.worker.game.ask;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import forge.game.ability.ApiType;
import forge.game.card.Card;
import forge.game.combat.AttackRestrictionType;
import forge.game.combat.Combat;
import forge.game.combat.CombatUtil;
import forge.game.phase.PhaseType;
import forge.game.spellability.SpellAbility;
import forge.game.zone.ZoneType;
import org.junit.jupiter.api.Test;

import net.barnflix.proxic.worker.game.combat.Attacks;
import net.barnflix.proxic.worker.game.report.MoveLines;
import net.barnflix.proxic.worker.game.report.PlayLog;
import net.barnflix.proxic.worker.game.run.DecisionGate;
import net.barnflix.proxic.worker.game.run.RealCardsTest;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;

/**
 * The owner's choice of words, in a real Forge game with Forge's own cards:
 * Mogg Flunkies' refusal names the card and the rule broken, the play log is in
 * the active voice with the player who did it ("Shock went to Bob's
 * graveyard."), and a yes-or-no is asked in our sentence for its kind.
 */
class RefusalWordsTest extends RealCardsTest {

    private PlayLog log;

    private void newLoggedGame() {
        newGameWithControllers();
        log = new PlayLog(game, p -> p == alice ? 1 : p == bob ? 2 : null);
        game.subscribeToEvents(log.new Listener());
    }

    private static SpellAbility spellOf(Card card) {
        for (SpellAbility sa : card.getSpellAbilities()) {
            if (sa.isSpell()) {
                return sa;
            }
        }
        throw new AssertionError(card.getName() + " has no spell");
    }

    /** [card]'s spell, cast by its owner at [target] (a card, a player or a spell) and put on the stack. */
    private SpellAbility cast(Card card, Object target) {
        SpellAbility sa = spellOf(card);
        sa.setActivatingPlayer(card.getOwner());
        if (target instanceof SpellAbility spell) {
            sa.getTargets().add(spell);
        } else if (target instanceof forge.game.GameObject object) {
            sa.getTargets().add(object);
        }
        game.getStack().addAndUnfreeze(sa);
        return sa;
    }

    /** The public play log's lines since the last flush, as the page reads them (Alice, Bob, card names). */
    private List<String> said(long revision) {
        Map<Integer, JsonArray> lines = log.flush(revision);
        List<String> out = new ArrayList<>();
        JsonArray mine = lines.get(PlayLog.PUBLIC_SEAT);
        if (mine == null) {
            return out;
        }
        for (JsonElement line : mine) {
            StringBuilder words = new StringBuilder();
            for (JsonElement part : line.getAsJsonObject().getAsJsonArray("parts")) {
                if (part.isJsonPrimitive()) {
                    words.append(part.getAsString());
                } else if (part.getAsJsonObject().has("player")) {
                    words.append(part.getAsJsonObject().get("player").getAsInt() == 1 ? "Alice" : "Bob");
                } else {
                    words.append(part.getAsJsonObject().get("name").getAsString());
                }
            }
            out.add(words.toString());
        }
        return out;
    }

    // --- the attack refusal names the card and the rule ---------------------------------

    /** Mogg Flunkies alone: Forge refuses, and the words say why, naming it; with another attacker, no refusal. */
    @Test
    void moggFlunkiesCantAttackAlone() {
        newLoggedGame();
        Card flunkies = put(alice, "Mogg Flunkies", ZoneType.Battlefield);
        flunkies.setSickness(false);
        Card bears = put(alice, "Grizzly Bears", ZoneType.Battlefield);
        bears.setSickness(false);
        game.getPhaseHandler().devModeSet(PhaseType.COMBAT_DECLARE_ATTACKERS, alice);
        Combat combat = new Combat(alice);
        combat.addAttacker(flunkies, bob);
        assertFalse(CombatUtil.validateAttackers(combat), "Forge refuses Mogg Flunkies attacking alone");
        assertEquals("Mogg Flunkies can't attack alone. Choose another attacker with it.",
                Attacks.restrictionBroken(combat));
        // The words the refused player is shown (Attacks#attacksAccepted offers these).
        assertEquals("Mogg Flunkies can't attack alone. Choose another attacker with it.",
                Attacks.refusalWords(combat));
        combat.addAttacker(bears, bob);
        assertTrue(CombatUtil.validateAttackers(combat), "with the Bears beside it, Forge allows it");
        assertNull(Attacks.restrictionBroken(combat), "no restriction broken: no words");
    }

    /** Silent Arbiter: one attacker at most, said as the rule. */
    @Test
    void silentArbiterAllowsOneAttacker() {
        newLoggedGame();
        put(bob, "Silent Arbiter", ZoneType.Battlefield);
        Card a = put(alice, "Grizzly Bears", ZoneType.Battlefield);
        Card b = put(alice, "Grizzly Bears", ZoneType.Battlefield);
        a.setSickness(false);
        b.setSickness(false);
        game.getAction().checkStaticAbilities();
        game.getPhaseHandler().devModeSet(PhaseType.COMBAT_DECLARE_ATTACKERS, alice);
        Combat combat = new Combat(alice);
        combat.addAttacker(a, bob);
        combat.addAttacker(b, bob);
        assertFalse(CombatUtil.validateAttackers(combat), "Forge refuses two attackers");
        assertEquals("Only one creature can attack this combat. Change your attackers.",
                Attacks.restrictionBroken(combat));
    }

    /** Every restriction Forge has, in words naming the card. */
    @Test
    void everyRestrictionHasItsWords() {
        assertEquals("Mogg Flunkies can't attack alone. Choose another attacker with it.",
                Attacks.restrictionWords("Mogg Flunkies", AttackRestrictionType.NOT_ALONE));
        assertEquals("Ironclaw Orcs can only attack alone. Attack with it alone, or without it.",
                Attacks.restrictionWords("Ironclaw Orcs", AttackRestrictionType.ONLY_ALONE));
        assertEquals("Goblin Goon can't attack unless 2 other creatures attack. Choose 2 more attackers with it.",
                Attacks.restrictionWords("Goblin Goon", AttackRestrictionType.NEED_TWO_OTHERS));
        assertTrue(Attacks.restrictionWords("Goblin Cohort", AttackRestrictionType.NEED_GREATER_POWER)
                .startsWith("Goblin Cohort can't attack unless a creature with greater power also attacks."));
        assertTrue(Attacks.restrictionWords("Pygmy Troll", AttackRestrictionType.NEED_BLACK_OR_GREEN)
                .startsWith("Pygmy Troll can't attack unless a black or green creature also attacks."));
        assertNull(Attacks.restrictionWords("Wall", AttackRestrictionType.NEVER), "no words: recorded");
        assertEquals("Only 2 creatures can attack Bob this combat. Change your attackers.",
                Attacks.tooMany(2, "Bob"));
        assertEquals("No creature can attack Bob this combat. Change your attackers.",
                Attacks.tooMany(0, "Bob"));
    }

    // --- the play log in the active voice ----------------------------------------------

    /** Swords to Plowshares resolving: Alice exiled the Bears; the same exile with nothing resolving stays passive. */
    @Test
    void anExileNamesWhoDidIt() {
        newLoggedGame();
        Card bears = put(bob, "Grizzly Bears", ZoneType.Battlefield);
        Card swords = put(alice, "Swords to Plowshares", ZoneType.Hand);
        said(1);
        cast(swords, bears);
        game.getStack().resolveStack();
        List<String> lines = said(2);
        assertTrue(lines.contains("Alice exiled Grizzly Bears"), "active, with Alice: " + lines);
        assertFalse(lines.toString().contains("was exiled"), "no passive with an actor: " + lines);

        Card other = put(bob, "Grizzly Bears", ZoneType.Battlefield);
        said(3);
        game.getAction().exile(other, null, null);
        assertTrue(said(4).contains("Grizzly Bears was exiled"), "nothing resolving: passive, no actor");
    }

    /** Cancel resolving: Alice countered Bob's Shock (the counter's player did it). */
    @Test
    void aCounterNamesWhoDidIt() {
        newLoggedGame();
        Card shock = put(bob, "Shock", ZoneType.Hand);
        Card cancel = put(alice, "Cancel", ZoneType.Hand);
        said(1);
        SpellAbility shocking = cast(shock, alice);
        cast(cancel, shocking);
        game.getStack().resolveStack();
        List<String> lines = said(2);
        assertTrue(lines.contains("Alice countered Shock"), "active, with Alice: " + lines);
    }

    /** "Shock went to Bob's graveyard." -- a card put into a graveyard, not a death. */
    @Test
    void aCardWentToTheGraveyard() {
        newLoggedGame();
        Card pacifism = put(bob, "Pacifism", ZoneType.Battlefield);
        said(1);
        game.getAction().moveToGraveyard(pacifism, null, null);
        List<String> lines = said(2);
        assertTrue(lines.contains("Pacifism went to Bob's graveyard"), "a card put there, no death: " + lines);
        assertFalse(lines.toString().contains("was put into"), "never the passive: " + lines);
    }

    /** "from their library" when the actor owns it; the other's name otherwise. */
    @Test
    void fromTheirOwnZone() {
        JsonArray mine = MoveLines.leadFrom(1, " exiled ", List.of(new com.google.gson.JsonPrimitive("x")),
                " from ", 1, "'s graveyard");
        assertTrue(mine.toString().endsWith(" from their graveyard\"]"), mine.toString());
        JsonArray theirs = MoveLines.leadFrom(1, " exiled ", List.of(new com.google.gson.JsonPrimitive("x")),
                " from ", 2, "'s graveyard");
        assertTrue(theirs.toString().contains("{\"player\":2}"), theirs.toString());
    }

    // --- a yes-or-no in our words ----------------------------------------------------

    /** Our sentence for each kind; the buttons say what happens; a kind with no pattern keeps the engine's. */
    @Test
    void yesNoInOurWords() {
        assertEquals(new YesNoWords.Words("Draw a card?", "Draw a card", "Don't draw"),
                YesNoWords.forApi(ApiType.Draw, 1));
        assertEquals(new YesNoWords.Words("Draw 2 cards?", "Draw 2 cards", "Don't draw"),
                YesNoWords.forApi(ApiType.Draw, 2));
        assertEquals(new YesNoWords.Words("Scry 2?", "Scry 2", "Don't scry"), YesNoWords.forApi(ApiType.Scry, 2));
        assertEquals("Surveil 1?", YesNoWords.forApi(ApiType.Surveil, 1).title());
        assertEquals("Reveal your hand?", YesNoWords.forApi(ApiType.RevealHand, 1).title());
        assertNull(YesNoWords.forApi(ApiType.ChangeZone, 1), "no pattern: the engine's sentence, recorded");
        assertEquals(new YesNoWords.Words("Use this triggered ability?", "Use it", "Don't use it"),
                YesNoWords.TRIGGER);
        assertEquals(new YesNoWords.Words("Pay {2} for Rhystic Study?", "Pay", "Don't pay"),
                YesNoWords.payment("Pay {2} for Rhystic Study?"));
    }

    /**
     * The question as the page receives it: Alice's controller asked Forge's
     * confirmAction for Divination's draw (its own "Do you want to draw two
     * cards?"); our title goes out as the prompt, the buttons' words as the
     * labels, the yes and the no as their ids (roles). The answer reaches Forge.
     */
    @Test
    void theQuestionGoesOutInOurWords() throws Exception {
        newLoggedGame();
        Card card = make(alice, "Divination");
        SpellAbility sa = spellOf(card);
        sa.setActivatingPlayer(alice);
        AtomicReference<Map<String, String>> labels = new AtomicReference<>();
        whenAsked((pending, l) -> labels.set(l));
        MatchController controller = (MatchController) alice.getController();
        AtomicReference<Boolean> answer = new AtomicReference<>();
        Thread run = onItsOwnThread(() -> answer.set(controller.confirmAction(sa, null,
                "Do you want to draw 2 cards?", null)));
        DecisionGate.Pending q = nextQuestion();
        assertNotNull(q, "the yes-or-no is asked");
        assertEquals("confirmAction", q.kind());
        assertEquals("Draw 2 cards?", q.prompt(), "our sentence for a draw, as the title");
        assertEquals("Draw 2 cards", labels.get().get("confirm:yes"));
        assertEquals("Don't draw", labels.get().get("confirm:no"));
        assertNull(host.gate().submit(new DecisionGate.Response(q.decisionId(), 1, q.stateVersion(), "confirm:no")));
        run.join(5000);
        assertEquals(Boolean.FALSE, answer.get(), "Don't draw is a no");
    }

    /** A real card's "you may draw": its count read from the ability, as its own effect reads it. */
    @Test
    void aRealCardsMayDraw() {
        newLoggedGame();
        Card card = make(alice, "Divination");
        SpellAbility sa = spellOf(card);
        sa.setActivatingPlayer(alice);
        assertEquals(2, YesNoWords.amount(sa), "Divination draws two");
        assertEquals("Draw 2 cards?", YesNoWords.forAction(sa, null).title());
        assertNull(YesNoWords.forAction(sa, forge.game.player.PlayerActionConfirmMode.Random),
                "another mode: no pattern");
    }
}
