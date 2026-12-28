package net.barnflix.proxic.worker.game.view;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;

import com.google.gson.JsonObject;
import forge.game.ability.AbilityUtils;
import forge.game.card.Card;
import forge.game.phase.PhaseType;
import forge.game.player.Player;
import forge.game.spellability.SpellAbility;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import net.barnflix.proxic.worker.game.run.RealCardsTest;

/**
 * Spec 0252 (Decision 117) -- the rules on a player, the fuller "this turn"
 * and the combats still waiting, read from Forge's own state with its cards.
 */
class PlayerRules0252Test extends RealCardsTest {

    @BeforeEach
    void aGame() {
        newGame();
        turn(PhaseType.MAIN1, alice, 3);
    }

    private void turn(PhaseType phase, Player active, int number) {
        game.getPhaseHandler().devModeSet(phase, active, number);
        game.getAction().checkStaticAbilities();
    }

    private void resolve(Player by, String name, Player target) {
        SpellAbility sa = spell(by, name);
        if (target != null) {
            sa.getTargets().add(target);
        }
        AbilityUtils.resolve(sa);
        Lasting.resolved(game, sa);
        game.getAction().checkStaticAbilities();
    }

    private void leaves(Card card) {
        game.getAction().moveToGraveyard(card, null);
        game.getAction().checkStaticAbilities();
    }

    /** [p]'s [kind] as "what/n/from/how", "-" for a part not sent; null when the player has none. */
    private String said(Player p, String kind) {
        JsonObject s = player(p, kind);
        return s == null ? null : part(s, "what") + "/" + part(s, "n") + "/" + part(s, "from") + "/" + part(s, "how");
    }

    private static String part(JsonObject s, String key) {
        return s.has(key) ? s.get(key).getAsString() : "-";
    }

    @Test
    void cantGainLife() {
        Card erebos = onBattlefield(alice, "Erebos, God of the Dead");
        assertEquals("-/-/Erebos, God of the Dead/while", said(bob, "cantGainLife"));
        assertNull(said(alice, "cantGainLife"), "only its opponents");
        leaves(erebos);
        assertNull(said(bob, "cantGainLife"));
    }

    @Test
    void cantCastEverySpellOrOneKind() {
        resolve(alice, "Silence", null);
        assertEquals("-/-/Silence/eot", said(bob, "cantCast"));
        assertNull(said(alice, "cantCast"));
        newGame();
        onBattlefield(alice, "Aether Storm");
        assertEquals("creature/-/Aether Storm/while", said(alice, "cantCast"), "it binds both players");
        assertEquals("creature/-/Aether Storm/while", said(bob, "cantCast"));
        newGame();
        resolve(alice, "Abeyance", bob);
        assertEquals("instant,sorcery/-/Abeyance/eot", said(bob, "cantCast"));
    }

    @Test
    void someSpellsInTheCardsOwnWords() {
        onBattlefield(alice, "Drannith Magistrate");
        assertEquals("some/-/Drannith Magistrate/while", said(bob, "cantCast"));
        assertEquals("Your opponents can't cast spells from anywhere other than their hands.",
                player(bob, "cantCast").get("says").getAsString());
        // Timing is the card's own condition too, not "can't cast spells".
        newGame();
        onBattlefield(alice, "Teferi, Time Raveler");
        assertEquals("some/-/Teferi, Time Raveler/while", said(bob, "cantCast"));
        // A card that only limits itself is not a rule on a player.
        newGame();
        onBattlefield(alice, "Hewed Stone Retainers");
        assertNull(said(alice, "cantCast"));
    }

    @Test
    void onlyInTheTurnTheCardNames() {
        onBattlefield(alice, "Dragonlord Dromoka");
        assertEquals("-/-/Dragonlord Dromoka/while", said(bob, "cantCast"), "during Alice's turn");
        turn(PhaseType.MAIN1, bob, 4);
        assertNull(said(bob, "cantCast"), "not in Bob's own");
    }

    @Test
    void oneSpellAndOneDrawATurn() {
        onBattlefield(alice, "Rule of Law");
        assertEquals("-/1/Rule of Law/while", said(alice, "castLimit"));
        assertEquals("-/1/Rule of Law/while", said(bob, "castLimit"));
        onBattlefield(alice, "Deafening Silence");
        assertEquals(2, count(bob, "castLimit"));
        onBattlefield(alice, "Narset, Parter of Veils");
        assertEquals("-/1/Narset, Parter of Veils/while", said(bob, "drawLimit"));
        assertNull(said(alice, "drawLimit"));
    }

    private int count(Player p, String kind) {
        int n = 0;
        for (var e : PlayerStates.of(game, p, seats)) {
            n += kind.equals(e.getAsJsonObject().get("kind").getAsString()) ? 1 : 0;
        }
        return n;
    }

    @Test
    void cantPlayLands() {
        onBattlefield(alice, "Aggressive Mining");
        assertEquals("-/-/Aggressive Mining/while", said(alice, "cantPlayLands"));
        assertNull(said(bob, "cantPlayLands"));
        // Lands from a graveyard only: not "can't play lands".
        onBattlefield(bob, "Tomik, Distinguished Advokist");
        assertEquals(1, count(alice, "cantPlayLands"));
    }

    @Test
    void skipsTurnsAndSteps() {
        resolve(alice, "Meditate", null);
        assertEquals("-/1/Meditate/-", said(alice, "skipTurn"));
        assertNull(said(bob, "skipTurn"));
        resolve(alice, "Fatigue", bob);
        assertEquals("draw/-/Fatigue/-", said(bob, "skipStep"));
        // A permanent that skips a step every turn skips the next one too.
        onBattlefield(alice, "Necropotence");
        assertEquals("draw/-/Necropotence/while", said(alice, "skipStep"));
    }

    @Test
    void aSkipForThisTurnOnlyEndsWithItsStep() {
        turn(PhaseType.UPKEEP, bob, 4);
        resolve(alice, "Moment of Silence", bob);
        assertEquals("combat/-/Moment of Silence/eot", said(bob, "skipStep"));
        turn(PhaseType.MAIN2, bob, 4);
        assertNull(said(bob, "skipStep"), "combat is past");
    }

    @Test
    void smallerHandLimit() {
        Card miser = onBattlefield(alice, "Gnat Miser");
        Card locust = onBattlefield(alice, "Locust Miser");
        assertEquals("-/4/Gnat Miser/while", said(bob, "handLimit"));
        assertEquals(2, count(bob, "handLimit"), "each card that does it");
        assertNull(said(alice, "handLimit"));
        leaves(miser);
        leaves(locust);
        assertNull(said(bob, "handLimit"));
        onBattlefield(bob, "Reliquary Tower");
        onBattlefield(alice, "Gnat Miser");
        assertNull(said(bob, "handLimit"), "no maximum is no limit");
    }

    @Test
    void extraTurns() {
        resolve(alice, "Time Warp", bob);
        assertEquals("-/1/Time Warp/-", said(bob, "extraTurn"), "the target's, not the caster's");
        assertNull(said(alice, "extraTurn"));
        resolve(alice, "Temporal Manipulation", null);
        assertEquals("-/1/Temporal Manipulation/-", said(alice, "extraTurn"));
        newGame();
        turn(PhaseType.MAIN1, alice, 3);
        resolve(alice, "Time Warp", alice);
        resolve(alice, "Time Stretch", alice);
        assertEquals("-/3/Time Warp/-", said(alice, "extraTurn"));
        // Stranglehold: Bob's opponent skips them.
        onBattlefield(bob, "Stranglehold");
        assertNull(said(alice, "extraTurn"));
    }

    @Test
    void preventsAllDamageOrCombatDamage() {
        onBattlefield(alice, "Glacial Chasm");
        assertEquals("-/-/Glacial Chasm/while", said(alice, "preventAll"));
        assertNull(said(bob, "preventAll"));
        resolve(bob, "Fog", null);
        assertEquals("combat/-/Fog/eot", said(bob, "preventAll"));
        // From some sources only is not "all damage".
        newGame();
        onBattlefield(alice, "Energy Field");
        assertNull(said(alice, "preventAll"));
        onBattlefield(alice, "Glacial Chasm");
        onBattlefield(bob, "Leyline of Punishment");
        assertNull(said(alice, "preventAll"), "damage can't be prevented");
    }

    @Test
    void extraCombats() {
        assertEquals(0, Lasting.extraCombats(game));
        resolve(alice, "Relentless Assault", null);
        assertEquals(1, Lasting.extraCombats(game));
        resolve(alice, "Relentless Assault", null);
        assertEquals(2, Lasting.extraCombats(game));
    }

    @Test
    void thisTurn() {
        alice.gainLife(3, null, null);
        alice.loseLife(2, false, false, null);
        alice.addLandPlayedThisTurn();
        alice.commitCrime();
        assertEquals("{\"spells\":0,\"drawn\":0,\"landPlayed\":true,\"lifeGained\":3,\"lifeLost\":2,"
                + "\"attacked\":false,\"leftBattlefield\":false,\"crime\":true}",
                ViewerSnapshot.thisTurn(alice).toString());
        assertFalse(ViewerSnapshot.thisTurn(bob).get("landPlayed").getAsBoolean());
    }
}
