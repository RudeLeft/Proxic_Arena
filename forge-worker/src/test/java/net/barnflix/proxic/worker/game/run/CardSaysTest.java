package net.barnflix.proxic.worker.game.run;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import forge.card.ColorSet;
import forge.game.card.Card;
import forge.game.spellability.SpellAbility;
import forge.game.zone.ZoneType;
import org.junit.jupiter.api.Test;

import net.barnflix.proxic.worker.game.report.EngineWords;

/** What a card says where the engine has no words, or names no card. */
class CardSaysTest extends RealCardsTest {
    @Test
    void aCasualtyTriggerSaysWhatItDoes() {
        newGame();
        Card card = make(alice, "Make Disappear");
        SpellAbility copy = card.getTriggers().get(0).ensureAbility();
        assertEquals("Copy Make Disappear. You may choose new targets for the copy.",
                EngineWords.copiesItself("", copy));
        SpellAbility delver = make(alice, "Delver of Secrets").getTriggers().get(0).ensureAbility();
        assertEquals("Its own words.", EngineWords.copiesItself("Its own words.", delver));
    }

    @Test
    void aPactIsLostForACostNotPaid() {
        newGame();
        assertTrue(EngineWords.losesUnlessPaid("Pact of Negation"));
        assertFalse(EngineWords.losesUnlessPaid("Phage the Untouchable"));
    }

    @Test
    void theColorQuestionNamesItsTreasure() throws Exception {
        newGameWithControllers();
        // Any artifact that makes one mana of any color asks as a Treasure does.
        Card lotus = put(alice, "Lotus Petal", ZoneType.Battlefield);
        String[] named = new String[1];
        whenAsked((question, labels) -> named[0] = String.valueOf(host.questionFacts.subject));
        onItsOwnThread(() -> alice.getController().chooseColor("Choose a color.", lotus.getManaAbilities().get(0),
                ColorSet.fromNames("white", "blue")));
        var asked = nextQuestion();
        assertEquals("chooseColor", asked.kind());
        assertTrue(named[0].contains("\"name\":\"Lotus Petal\""), named[0]);
        answer(asked, asked.options().get(0));
    }
}
