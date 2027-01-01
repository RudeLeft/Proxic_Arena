package net.barnflix.proxic.worker.game.pay;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.Test;

/** One click spends all the made mana of a color that fits: its row shows how much. */
class MadeManaWordsTest {

    @Test
    void theRowShowsWhatOneClickSpends() {
        assertEquals("Use the {U} you already made", ManaPayment.madeWords("U", 1));
        assertEquals("Use the {U}{U} you already made", ManaPayment.madeWords("U", 2));
        assertEquals("Use the 7 {G} you already made", ManaPayment.madeWords("G", 7));
    }
}
