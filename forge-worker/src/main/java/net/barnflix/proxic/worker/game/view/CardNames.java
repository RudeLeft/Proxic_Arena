package net.barnflix.proxic.worker.game.view;

import com.google.gson.JsonObject;

import forge.game.card.Card;
import forge.game.card.CardView;
import forge.game.player.PlayerView;

import net.barnflix.proxic.worker.game.run.GameHost;

/**
 * A card's name as a viewer may read it.
 */
public final class CardNames {

    private CardNames() {
    }

    /**
     * One of Forge's own EFFECT pieces in the command zone (what Channel leaves
     * for the turn): no player put it there and no board shows it. Not an
     * emblem, a dungeon or The Ring, which are shown.
     */
    public static boolean effectPiece(Card card) {
        return card.isImmutable() && !card.isEmblem() && !card.getType().isDungeon()
                && (card.getOwner() == null || card != card.getOwner().getTheRing());
    }

    /**
     * How an answer's id ends: "card:N", the card to click (QuestionFacts#objectIdOf),
     * or "effect:N" for a piece no board shows, so the choice is its words alone.
     */
    public static String choiceId(Card card) {
        return (effectPiece(card) ? "effect:" : "card:") + card.getId();
    }

    /**
     * A card's name as [viewer] may know it, for question labels.
     * Face up, its name. Face down, its real name and how it
     * lies for a viewer Forge lets identify it (its controller), and
     * "Face-down" for anybody else: a label is as much on the wire as
     * a snapshot.
     */
    public static String nameFor(Card card, PlayerView viewer) {
        // An effect piece is named by the card that made it: "Channel".
        if (effectPiece(card) && card.getEffectSource() != null) {
            return nameFor(card.getEffectSource(), viewer);
        }
        if (!card.isFaceDown()) {
            return cardName(card);
        }
        CardView view = card.getView();
        if (viewer == null || !(view.canBeShownTo(viewer) && view.canFaceDownBeShownTo(viewer))) {
            return "Face-down";
        }
        String real = card.getState(forge.card.CardStateName.Original).getName();
        return real == null || real.isEmpty() ? "Face-down" : real + " (face down)";
    }

    /**
     * The owner's choice: the states that are a part of
     * one printed card: a split card's half (CR 709.1), an adventure's or
     * an omen's spell (CR 716.1, 721.1; Forge's Secondary), a prepared spell (its
     * PreparedSpell copy, CR 723.1) and a flipped Kamigawa card (CR 710.2). Each is
     * printed on its card, so each wears that card's picture. Not a
     * transformed or modal back face (Backside), a meld result or a
     * specialized face: those are cards or faces of their own, and never
     * wear their front's picture.
     */
    private static final java.util.Set<forge.card.CardStateName> HALVES = java.util.EnumSet.of(
            forge.card.CardStateName.LeftSplit, forge.card.CardStateName.RightSplit,
            forge.card.CardStateName.Secondary, forge.card.CardStateName.PreparedSpell,
            forge.card.CardStateName.Flipped);

    /**
     * The name of the whole printed card [card]'s face is a
     * part of (its Original state's: "Bonecrusher Giant" for Stomp, "Fire //
     * Ice" for Ice, Akki Lavarunner for Tok-Tok), or null when its face is
     * the whole card or not a part of one ({@link #HALVES}). Only ever asked
     * of a face-up card the viewer may identify: the whole card names
     * nothing its half does not.
     */
    static String wholeName(Card card) {
        if (card == null || card.isFaceDown() || !HALVES.contains(card.getCurrentStateName())
                || !card.hasState(forge.card.CardStateName.Original)) {
            return null;
        }
        String whole = card.getState(forge.card.CardStateName.Original).getName();
        return whole == null || whole.isEmpty() || whole.equals(card.getName()) ? null : whole;
    }

    /**
     * Whether [card] is printed lying down: a Room, another split card (never one with
     * aftermath, whose first half stands) or a battle.
     */
    private static boolean lies(Card card) {
        return card.isBattle() || card.isRoom()
                || card.isSplitCard() && !card.hasKeyword(forge.game.keyword.Keyword.AFTERMATH)
                        && !card.getState(forge.card.CardStateName.RightSplit)
                                .hasKeyword(forge.game.keyword.Keyword.AFTERMATH);
    }

    /** `whole`, `flipped` and `lying` on [entry] for [card], when they apply. */
    static void halfOf(JsonObject entry, Card card) {
        String whole = wholeName(card);
        if (whole != null) {
            entry.addProperty("whole", whole);
        }
        if (!card.isFaceDown() && card.getCurrentStateName() == forge.card.CardStateName.Flipped) {
            entry.addProperty("flipped", true);
        }
        if (!card.isFaceDown() && lies(card)) {
            entry.addProperty("lying", true);
        }
    }

    /**
     * A face-up card's name. A Room with both
     * doors locked wears Forge's EmptyRoom state, whose name is EMPTY
     * (CardUtil#getEmptyRoomCharacteristic) though the card is face up
     * (`faceDown` false); it is the Room's own name, "Bottomless Pool //
     * Locker Room", never "Face-down" -- an empty name never means face
     * down. Face-down cards are named by
     * {@link #nameFor}, never by this.
     */
    public static String cardName(Card card) {
        if (card.getCurrentStateName() == forge.card.CardStateName.EmptyRoom) {
            String room = card.getState(forge.card.CardStateName.Original).getName();
            if (room != null && !room.isEmpty()) {
                return room;
            }
        }
        return card.getName();
    }

    /**
     * The same for a face-up card's view (a reveal, a move):
     * a locked Room's two door names, as Forge's own card panel draws it.
     */
    public static String cardName(CardView view) {
        if (view.getCurrentState() != null
                && view.getCurrentState().getState() == forge.card.CardStateName.EmptyRoom) {
            CardView.CardStateView left = view.getLeftSplitState();
            CardView.CardStateView right = view.getRightSplitState();
            if (left != null && right != null && !left.getName().isEmpty() && !right.getName().isEmpty()) {
                return left.getName() + " // " + right.getName();
            }
        }
        return view.getName();
    }

    /**
     * One card of a mutated pile by ITS OWN name. The
     * pile's permanent wears the top card's state (Forge's clone state), so
     * its current name is the top card's: the bottom Grizzly Bears read
     * "Gemrazer" (found by check-shapes.py). Its original state is its own.
     */
    public static String ownName(Card part, PlayerView viewer) {
        if (part.isFaceDown()) {
            return nameFor(part, viewer);
        }
        forge.game.card.CardState own = part.getOriginalState(part.getCurrentStateName());
        if (own == null) {
            own = part.getState(forge.card.CardStateName.Original);
        }
        String name = own == null ? null : own.getName();
        return name == null || name.isEmpty() ? nameFor(part, viewer) : name;
    }
}
