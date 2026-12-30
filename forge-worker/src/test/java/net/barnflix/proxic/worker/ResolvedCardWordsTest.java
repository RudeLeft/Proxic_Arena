package net.barnflix.proxic.worker;

import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * The owner's choice: the words the Deck Depot shows when a
 * card's picture fails to load come from Forge at import (ARCH-001): each
 * resolved card's printed type line and rules text, one paragraph a line, a
 * split card's halves together; nothing for a card Forge does not know.
 */
class ResolvedCardWordsTest {

    private static ForgeRuntime runtime;

    @BeforeAll
    static void loadForge() {
        runtime = new ForgeRuntime(ForgeFiles.res().toFile());
    }

    private static ForgeRuntime.Resolution of(String name) {
        return runtime.resolve(name, null, null);
    }

    /** A creature's type line and its printed rules text. */
    @Test
    void aCardCarriesItsTypeLineAndRulesText() {
        ForgeRuntime.Resolution giant = of("Bonecrusher Giant");
        assertEquals("Creature - Giant", giant.typeLine);
        assertTrue(giant.rulesText.startsWith("Whenever Bonecrusher Giant becomes the target of a spell"),
                giant.rulesText);
    }

    /** One paragraph a line (Forge's "\n" escapes), a split card's two halves together. */
    @Test
    void paragraphsAreLinesAndASplitCardHasBothHalves() {
        ForgeRuntime.Resolution split = of("Fire // Ice");
        assertEquals("Fire deals 2 damage divided as you choose among one or two targets.\n"
                + "Tap target permanent.\nDraw a card.", split.rulesText);
        assertTrue(split.typeLine.contains("Instant"), split.typeLine);
        assertTrue(!split.rulesText.contains("\\n"), "no escape is left in the words");
    }

    /** An adventure's and a flip card's other half is printed on the same side: its words follow. */
    @Test
    void theOtherHalfOnTheSameSideFollows() {
        assertEquals("Whenever Bonecrusher Giant becomes the target of a spell, Bonecrusher Giant deals 2 damage"
                + " to that spell's controller.\nDamage can't be prevented this turn. Stomp deals 2 damage to any"
                + " target.", of("Bonecrusher Giant").rulesText);
        assertTrue(of("Akki Lavarunner").rulesText.endsWith("deals that much damage plus 1 to that player instead."), of("Akki Lavarunner").rulesText);
        // A card with two sides is its front's words only.
        assertTrue(!of("Delver of Secrets").rulesText.contains("Flying"), of("Delver of Secrets").rulesText);
    }

    /** A vanilla creature has a type line and no words; an unknown card has neither. */
    @Test
    void noWordsWhereThereAreNone() {
        ForgeRuntime.Resolution hill = of("Hill Giant");
        assertEquals("Creature - Giant", hill.typeLine);
        assertNull(hill.rulesText, "a vanilla creature prints no rules text");
        ForgeRuntime.Resolution unknown = of("Not A Real Card Name 0233");
        assertNull(unknown.typeLine);
        assertNull(unknown.rulesText);
    }
}
