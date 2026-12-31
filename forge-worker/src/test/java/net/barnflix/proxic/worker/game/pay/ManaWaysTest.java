package net.barnflix.proxic.worker.game.pay;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import forge.card.mana.ManaAtom;
import forge.game.card.Card;
import forge.game.spellability.SpellAbility;
import java.util.List;
import net.barnflix.proxic.worker.ForgeFiles;
import net.barnflix.proxic.worker.ForgeRuntime;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

/** Which colors a source is asked about: only useful ones, each once, the free way first. */
class ManaWaysTest {

    private static final byte ANY = ManaAtom.ALL_MANA_TYPES;
    private static final byte RED = ManaAtom.RED;
    private static final byte RED_GREEN = ManaAtom.RED | ManaAtom.GREEN;

    @BeforeAll
    static void loadForge() {
        new ForgeRuntime(ForgeFiles.res().toFile()).ensureLoaded();
    }

    private static List<String> offered(String name, int canUse, int needed, boolean counts) {
        Card card = TakeBackManaTest.land(name);
        List<SpellAbility> abilities = List.copyOf(card.getManaAbilities());
        abilities.forEach(one -> one.setActivatingPlayer(card.getController()));
        assertTrue(ManaWays.colorIsAll(abilities), name);
        return ManaWays.of(abilities, (byte) canUse, (byte) needed, counts).stream().map(ManaWays.Way::words).toList();
    }

    @Test
    void onlyTheColorsTheCostAsksFor() {
        assertEquals(List.of("Red", "Green"), offered("Birds of Paradise", ANY, RED_GREEN, false));
        assertEquals(List.of("Red"), offered("Birds of Paradise", ANY, RED, false));
    }

    @Test
    void genericManaIsNoChoiceUnlessTheCardCountsColors() {
        assertEquals(1, offered("Birds of Paradise", ANY, 0, false).size());
        assertEquals(5, offered("Birds of Paradise", ANY, 0, true).size());
        // Never the 1 damage for a color that is worth no more.
        assertEquals(List.of("Colorless"), offered("Shivan Reef", ANY, 0, false));
    }

    @Test
    void manaThatHelpsTheSpellIsNeverChosenForYou() {
        assertFalse(ManaWays.colorIsAll(List.copyOf(TakeBackManaTest.land("Cavern of Souls").getManaAbilities())));
        assertTrue(ManaWays.colorIsAll(List.copyOf(TakeBackManaTest.land("Shivan Reef").getManaAbilities())));
    }

    @Test
    void aColorThatCostsMoreIsAskedBesideTheFreeOne() {
        assertEquals(List.of("Red: Pay 1 energy", "Colorless"), offered("Aether Hub", ANY, RED, false));
    }
}
