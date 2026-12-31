package net.barnflix.proxic.worker.game.view;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import forge.card.CardStateName;
import forge.game.card.Card;
import forge.game.player.Player;
import forge.game.spellability.SpellAbility;
import forge.game.zone.ZoneType;
import org.junit.jupiter.api.Test;

import net.barnflix.proxic.worker.game.run.RealCardsTest;

import java.util.List;

/**
 * The owner's choice: a card half (an adventure's spell, a
 * split card's half, a prepared spell) and a flipped Kamigawa card carry the
 * whole printed card's name as {@code whole}, which their picture is filed
 * under, and a flipped card {@code flipped}; a spell on the stack carries its
 * words ({@code rulesText}) as any card does. A transformed back face, a
 * whole card and a face-down card carry neither (HID-003: both seats).
 */
class CardHalvesTest extends RealCardsTest {

    /** Both seats' view of [card]: Alice's, then Bob's. */
    private List<JsonObject> bothSeats(Card card) {
        return List.of(CardFacts.describeFor(card, alice.getView(), seats),
                CardFacts.describeFor(card, bob.getView(), seats));
    }

    /** [name] cast from Alice's hand as the spell whose state is [state], left on the stack. */
    private JsonObject castOntoStack(String name, CardStateName state, Player viewer) {
        Card card = put(alice, name, ZoneType.Hand);
        SpellAbility spell = null;
        for (SpellAbility sa : card.getAllSpellAbilities()) {
            if (sa.isSpell() && sa.getCardStateName() == state) {
                spell = sa;
            }
        }
        assertNotNull(spell, name + ": no spell of " + state);
        spell.setActivatingPlayer(alice);
        Card bears = put(bob, "Grizzly Bears", ZoneType.Battlefield);
        for (SpellAbility part = spell; part != null; part = part.getSubAbility()) {
            if (part.usesTargeting()) {
                part.getTargets().add(bears);
            }
        }
        card.setSplitStateToPlayAbility(spell);
        game.getStack().addAndUnfreeze(spell);
        JsonObject board = ViewerSnapshot.of(game, viewer, seats, 1, List.of(), 1, null);
        JsonArray stack = board.getAsJsonArray("stack");
        assertEquals(1, stack.size(), board + "");
        return stack.get(0).getAsJsonObject();
    }

    /** An adventure's spell and a split card's right half name their whole card, to both seats. */
    @Test
    void aCardHalfNamesItsWholeCard() {
        newGameWithControllers();
        Card giant = put(alice, "Bonecrusher Giant", ZoneType.Exile);
        giant.setState(CardStateName.Secondary, true);
        for (JsonObject seen : bothSeats(giant)) {
            assertEquals("Stomp", seen.get("name").getAsString(), seen + "");
            assertEquals("Bonecrusher Giant", seen.get("whole").getAsString(), seen + "");
            assertFalse(seen.has("flipped"), seen + "");
        }
        Card fireIce = put(alice, "Fire // Ice", ZoneType.Exile);
        fireIce.setState(CardStateName.RightSplit, true);
        for (JsonObject seen : bothSeats(fireIce)) {
            assertEquals("Ice", seen.get("name").getAsString(), seen + "");
            assertEquals("Fire // Ice", seen.get("whole").getAsString(), seen + "");
        }
        // The whole card itself: nothing to add.
        Card whole = put(alice, "Bonecrusher Giant", ZoneType.Battlefield);
        for (JsonObject seen : bothSeats(whole)) {
            assertFalse(seen.has("whole"), seen + "");
        }
    }

    /** On the stack: Stomp and Ice name their whole card and carry their words. */
    @Test
    void aHalfOnTheStackNamesItsWholeCard() {
        newGameWithControllers();
        JsonObject stomp = castOntoStack("Bonecrusher Giant", CardStateName.Secondary, bob);
        assertEquals("Stomp", stomp.get("name").getAsString(), stomp + "");
        assertEquals("Bonecrusher Giant", stomp.get("whole").getAsString(), stomp + "");
        assertTrue(stomp.get("rulesText").getAsString().contains("Damage can't be prevented this turn."),
                stomp + "");
        newGameWithControllers();
        JsonObject ice = castOntoStack("Fire // Ice", CardStateName.RightSplit, alice);
        assertEquals("Ice", ice.get("name").getAsString(), ice + "");
        assertEquals("Fire // Ice", ice.get("whole").getAsString(), ice + "");
        assertTrue(ice.get("rulesText").getAsString().contains("Draw a card."), ice + "");
    }

    /** A flipped card: its own card's name and `flipped`, public to both seats (CR 710.2). */
    @Test
    void aFlippedCardIsItsOwnCardUpsideDown() {
        newGameWithControllers();
        Card akki = put(alice, "Akki Lavarunner", ZoneType.Battlefield);
        for (JsonObject seen : bothSeats(akki)) {
            assertFalse(seen.has("whole"), "not flipped yet: " + seen);
            assertFalse(seen.has("flipped"), "not flipped yet: " + seen);
        }
        akki.setState(CardStateName.Flipped, true);
        akki.setFlipped(true);
        for (JsonObject seen : bothSeats(akki)) {
            assertEquals("Tok-Tok, Volcano Born", seen.get("name").getAsString(), seen + "");
            assertEquals("Akki Lavarunner", seen.get("whole").getAsString(), seen + "");
            assertTrue(seen.get("flipped").getAsBoolean(), seen + "");
        }
    }

    /** A transformed back face is a face of its own: never its front's picture. */
    @Test
    void aTransformedBackFaceIsNotAHalf() {
        newGameWithControllers();
        Card delver = put(alice, "Delver of Secrets", ZoneType.Battlefield);
        delver.setState(CardStateName.Backside, true);
        delver.setBackSide(true);
        for (JsonObject seen : bothSeats(delver)) {
            assertEquals("Insectile Aberration", seen.get("name").getAsString(), seen + "");
            assertFalse(seen.has("whole"), seen + "");
            assertFalse(seen.has("flipped"), seen + "");
        }
    }

    /** HID-003: a face-down card names no whole card to either seat. */
    @Test
    void aFaceDownCardNamesNoWholeCard() {
        newGameWithControllers();
        Card giant = put(alice, "Bonecrusher Giant", ZoneType.Battlefield);
        assertTrue(giant.turnFaceDown(true));
        for (JsonObject seen : bothSeats(giant)) {
            assertFalse(seen.has("whole"), seen + "");
            assertFalse(seen.has("flipped"), seen + "");
        }
        assertFalse(CardFacts.describeFor(giant, bob.getView(), seats).toString().contains("Bonecrusher"));
    }

    /** Printed lying down: a split card, a Room and a battle; not one whose second half alone lies. */
    @Test
    void aCardPrintedLyingDownSaysSo() {
        newGameWithControllers();
        for (String lying : java.util.List.of("Fire // Ice", "Bottomless Pool // Locker Room", "Invasion of Zendikar")) {
            for (JsonObject seen : bothSeats(put(alice, lying, ZoneType.Graveyard))) {
                assertTrue(seen.get("lying").getAsBoolean(), lying);
            }
        }
        assertTrue(castOntoStack("Fire // Ice", CardStateName.RightSplit, bob).get("lying").getAsBoolean());
        for (String standing : java.util.List.of("Grizzly Bears", "Commit // Memory", "Bonecrusher Giant")) {
            for (JsonObject seen : bothSeats(put(alice, standing, ZoneType.Graveyard))) {
                assertFalse(seen.has("lying"), standing);
            }
        }
    }

    /** A Vehicle shows the size it has once crewed; a creature has its own, and other artifacts none. */
    @Test
    void anUncrewedVehicleHasItsSize() {
        newGame();
        for (JsonObject seen : bothSeats(put(alice, "Smuggler's Copter", ZoneType.Battlefield))) {
            assertEquals("3/3", seen.get("idle").getAsString(), seen + "");
            assertFalse(seen.has("power"), "no creature yet: " + seen);
        }
        for (String other : java.util.List.of("Grizzly Bears", "Bonesplitter")) {
            for (JsonObject seen : bothSeats(put(alice, other, ZoneType.Battlefield))) {
                assertFalse(seen.has("idle"), seen + "");
            }
        }
    }
}
