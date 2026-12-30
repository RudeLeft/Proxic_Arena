package net.barnflix.proxic.worker.game.ask;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import forge.StaticData;
import forge.game.ability.ApiType;
import forge.game.card.Card;
import forge.game.card.CardFactory;
import forge.game.replacement.ReplacementEffect;
import forge.game.spellability.SpellAbility;
import forge.item.PaperCard;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import net.barnflix.proxic.worker.ForgeFiles;
import net.barnflix.proxic.worker.ForgeRuntime;
import net.barnflix.proxic.worker.game.report.ActionReports;

/**
 * The colour a mana ability made is never a report
 * window; a real choice still is. The abilities are Forge's own, read from
 * the real card scripts, so the test asks what Forge says the ability is
 * rather than restating it. The game itself (Bob taps Dismal Backwater and
 * Birds, Alice gets no window; Voice of All's colour still gives one) is
 * scripts/lab/check-card-actions.py and the browser's match-mana-colours spec.
 */
class ManaValuesTest {

    @BeforeAll
    static void loadForge() {
        new ForgeRuntime(ForgeFiles.res().toFile()).ensureLoaded();
    }

    private static Card card(String name) {
        PaperCard paper = StaticData.instance().getCommonCards().getCard(name);
        assertNotNull(paper, name + " is not in Forge's cards");
        // A real id: Forge leaves a negative-id (view-only) card without its abilities.
        return CardFactory.getCard(paper, null, 1, null);
    }

    private static SpellAbility manaAbility(String name) {
        Card card = card(name);
        assertFalse(card.getManaAbilities().isEmpty(), name + " has no mana ability");
        return card.getManaAbilities().get(0);
    }

    @Test
    void aGainLandTappedForBlackIsNotAWindow() {
        SpellAbility tap = manaAbility("Dismal Backwater");
        assertTrue(ToldValues.isManaValue(tap), "Dismal Backwater's {U} or {B}");
        // Its ability is not an arrival either: no "-> battlefield" under a land already there.
        assertFalse(ActionReports.arrives(tap));
    }

    @Test
    void birdsOfParadiseTappedForGreenIsNotAWindow() {
        assertTrue(ToldValues.isManaValue(manaAbility("Birds of Paradise")));
    }

    @Test
    void voiceOfAllsColourIsStillAWindowAndItArrived() {
        Card voice = card("Voice of All");
        SpellAbility choose = null;
        for (ReplacementEffect re : voice.getReplacementEffects()) {
            SpellAbility sa = re.ensureAbility();
            if (sa != null && sa.getApi() == ApiType.ChooseColor) {
                // As Forge's ReplacementHandler does when the replacement applies.
                sa.setReplacementEffect(re);
                choose = sa;
            }
        }
        assertNotNull(choose, "Voice of All's \"as it enters, choose a color\"");
        assertFalse(ToldValues.isManaValue(choose));
        assertTrue(ActionReports.arrives(choose), "Voice of All arrives on the battlefield");
        // The creature spell itself, if the colour is told while it resolves.
        SpellAbility spell = voice.getFirstSpellAbility();
        assertNotNull(spell);
        assertFalse(ToldValues.isManaValue(spell));
        assertTrue(ActionReports.arrives(spell));
    }

    @Test
    void noAbilityIsNoManaValue() {
        assertFalse(ToldValues.isManaValue(null));
        assertFalse(ActionReports.arrives(null));
    }
}
