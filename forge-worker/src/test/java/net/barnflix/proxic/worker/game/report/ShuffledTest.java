package net.barnflix.proxic.worker.game.report;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import forge.game.card.Card;
import forge.game.player.Player;
import forge.game.zone.ZoneType;
import org.junit.jupiter.api.Test;

import net.barnflix.proxic.worker.game.run.RealCardsTest;

import java.util.List;

/** Cards a shuffle mixed into a library have no place anyone may be told. */
class ShuffledTest extends RealCardsTest {

    @Test
    void whatAShuffleMixedInHasNoPlaceAndWhatIsPutOnTopAfterItHasOne() {
        newGameWithControllers();
        Shuffled mixed = new Shuffled(game);
        game.subscribeToEvents(new Object() {
            @com.google.common.eventbus.Subscribe
            public void on(forge.game.event.GameEvent event) {
                mixed.on(event);
            }
        });
        Card bolt = put(alice, "Lightning Bolt", ZoneType.Library);
        assertFalse(mixed.holds(bolt.getId()), "put there, and nothing shuffled yet");
        alice.shuffle(null);
        assertTrue(mixed.holds(bolt.getId()));
        // Worldly Tutor: shuffle, then the card on top.
        Card elf = put(alice, "Llanowar Elves", ZoneType.Library);
        assertFalse(mixed.holds(elf.getId()), "put on top after the shuffle");
        Card bobs = put(bob, "Island", ZoneType.Library);
        alice.shuffle(null);
        assertFalse(mixed.holds(bobs.getId()), "another player's library was not shuffled");
        mixed.clear();
        assertFalse(mixed.holds(bolt.getId()));
    }

    @Test
    void theReportSaysShuffledIn() {
        assertEquals("Bob shuffled Lightning Bolt into their library.", ReportWords.returnedWords("Bob",
                List.of(new ReportWords.Went("Lightning Bolt", ReportWords.SHUFFLED + "into their library", false))));
    }

    /** Field of Ruin with its target gone: nobody searched, so nobody is told of a search. */
    @Test
    void anAbilityThatDidNothingHasNoReport() {
        newGameWithControllers();
        java.util.concurrent.atomic.AtomicLong keys = new java.util.concurrent.atomic.AtomicLong();
        ActionReports reports = new ActionReports(game, keys);
        game.subscribeToEvents(reports.new Listener());
        Card field = put(alice, "Field of Ruin", ZoneType.Battlefield);
        Card target = put(bob, "Mutavault", ZoneType.Battlefield);
        forge.game.spellability.SpellAbility ruin = field.getSpellAbilities().stream()
                .filter(sa -> !sa.isManaAbility() && sa.usesTargeting()).findFirst().orElseThrow();
        ruin.setActivatingPlayer(alice);
        ruin.getTargets().add(target);
        game.getStack().add(ruin);
        game.getAction().moveToGraveyard(target, null, null);
        game.getStack().resolveStack();
        for (Player reader : List.of(alice, bob)) {
            assertEquals(null, reports.reportReader.reportFor(reader,
                    c -> new com.google.gson.JsonObject(), p -> p == alice ? 1 : 2));
        }
    }
}
