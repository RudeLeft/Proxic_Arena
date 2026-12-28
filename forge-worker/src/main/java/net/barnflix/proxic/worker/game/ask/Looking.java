package net.barnflix.proxic.worker.game.ask;

import forge.game.player.Player;

import net.barnflix.proxic.worker.game.report.PlainWords;
import net.barnflix.proxic.worker.game.view.LibraryTops;
import net.barnflix.proxic.worker.game.view.ViewerSnapshot;

import java.util.List;

/**
 * Asking while the player looks at cards: what is shown beside the question, and where it lies.
 */
public final class Looking {

    private final MatchController seat;
    private final Player player;

    Looking(MatchController seat) {
        this.seat = seat;
        this.player = seat.getPlayer();
    }

    /**
     * The delayed reveal, as a sentence for the prompt.
     *
     * Always in our own words, "You are looking at ..." -- see
     * revealedWords. Forge supplies a prefix only for a search (a
     * library search's "Evolving Wilds - Looking at cards in ";
     * Forge's single-zone DelayedReveal constructor drops it), and
     * it was used until 2026-12-07 (owner, "Check and fix"): the
     * prompt read "Evolving Wilds: Looking at cards in Island, ..."
     * and the search tray, which cuts the list off, showed "... then
     * shuffle. Evolving Wilds:." -- Forge's words, half cut. Proved by
     * scripts/check-search-words.py.
     *
     * Empty when there is nothing to show, which is the common
     * case: most choices have no reveal attached.
     */
    /**
     * Spec 0205 -- a revealed card's name: a face-down card stays "Face-down
     * card"; a face-up one is named, a locked Room by its own name (its
     * current name is empty, which once read as "face down").
     */
    public static String revealName(forge.game.card.CardView card) {
        if (card.isFaceDown()) {
            return "Face-down card";
        }
        String name = ViewerSnapshot.cardName(card);
        return name == null || name.isEmpty() ? "Face-down card" : name;
    }

    static String revealed(forge.game.player.DelayedReveal reveal) {
        if (reveal == null || reveal.getCards() == null || reveal.getCards().isEmpty()) {
            return "";
        }
        java.util.List<String> names = new java.util.ArrayList<>();
        // Shown to this player, so the name -- without Forge's internal number.
        // Spec 0205: an empty name is not "face down" (a locked Room's is
        // empty); a face-down card is named only as this player may know it.
        reveal.getCards().forEach(card -> names.add(revealName(card)));

        // This is built for "look at the top seven", where naming
        // them all is the point. A library search hands over the
        // whole library -- fifty-six names measured, which buries
        // the question underneath its own context and repeats most
        // of the options. Spec 0267 (Decision 138 Q3 A, B-03): past
        // REVEAL_LIMIT nothing is said at all (it ended "... and 44
        // more", and the search tray threw it away); the cards a
        // player may actually TAKE are the options, never capped, and
        // the tray shows every card.
        if (names.size() > REVEAL_LIMIT) {
            return "";
        }
        return revealedWords(null, names);
    }

    /**
     * Spec 0113 (W1-189, W1-253, W1-310) -- "You are looking at Island,
     * Impulse and Forest." ([prefix] Forge's own, its colon dropped; blank:
     * ours). Every card is named (spec 0267: no "and 44 more").
     */
    public static String revealedWords(String prefix, java.util.List<String> names) {
        String p = prefix == null || prefix.isBlank() ? "You are looking at" : prefix.trim().replaceAll(":$", "");
        return p + " " + PlainWords.and(names) + ".";
    }

    /** A question that may be interrupted, for {@link #shown}. */
    @FunctionalInterface
    interface Asking<R> {
        R ask() throws InterruptedException;
    }

    /**
     * Phase 9 W-07..W-10 -- ask while this player looks at [cards] (as
     * {@link #looking}: Forge's own human controller shows the cards it
     * asks about, tempShowCards) and [how] says how the tray lays the
     * question out. The layout before is put back after, so an outer one
     * (Brainstorm's "to the top") survives an inner question.
     */
    <R> R shown(java.util.List<forge.game.card.Card> cards,
            com.google.gson.JsonObject how, Asking<R> asking) throws InterruptedException {
        // Spec 0245 -- a search shows the library's top card in its window, not on the library.
        Runnable over = LibraryTops.searching(cards, player);
        cards.forEach(card -> card.addMayLookTemp(player));
        com.google.gson.JsonObject before = seat.host.questionFacts.arrange();
        try {
            seat.host.questionFacts.lookingAt(cards, player.getView());
            seat.host.questionFacts.arranging(how);
            return asking.ask();
        } finally {
            seat.host.questionFacts.arranging(before);
            seat.host.questionFacts.stopLooking();
            cards.forEach(card -> card.removeMayLookTemp(player));
            over.run();
        }
    }

    /** The same, for a question that cannot be interrupted (pickSeveral). */
    <R> R shownNow(java.util.List<forge.game.card.Card> cards,
            com.google.gson.JsonObject how, java.util.function.Supplier<R> ask) {
        try {
            return shown(cards, how, ask::get);
        } catch (InterruptedException e) {
            // Supplier cannot throw it; kept honest all the same.
            Thread.currentThread().interrupt();
            return ask.get();
        }
    }

    /** Only a layout, no cards to show: Brainstorm's "these go on top". */
    <R> R arranged(com.google.gson.JsonObject how, java.util.function.Supplier<R> ask) {
        com.google.gson.JsonObject before = seat.host.questionFacts.arrange();
        seat.host.questionFacts.arranging(how);
        try {
            return ask.get();
        } finally {
            seat.host.questionFacts.arranging(before);
        }
    }

    /**
     * Phase 9 W-09 -- the zone this player cannot otherwise see that every
     * one of [candidates] is in: "library" (a search, Impulse's top four)
     * or "hand" (another player's, Thoughtseize). Null when any of them
     * is a player, on the table, in this player's own hand, or when they
     * are in different zones: those questions keep their windows.
     */
    private String hiddenZone(java.util.List<?> candidates) {
        String zone = null;
        for (Object candidate : candidates) {
            if (!(candidate instanceof forge.game.card.Card card) || card.getZone() == null) {
                return null;
            }
            String here = switch (card.getZone().getZoneType()) {
                case Library -> "library";
                case Hand -> player.equals(card.getOwner()) ? null : "hand";
                // Spec 0215 (Phase 12 Decision 90, S1 A) -- a wish, Learn's
                // Lesson or the companion choice: the player's own sideboard,
                // shown as pictures to them alone (the same window as a search).
                case Sideboard -> player.equals(card.getOwner()) ? "sideboard" : null;
                default -> null;
            };
            if (here == null || (zone != null && !zone.equals(here))) {
                return null;
            }
            zone = here;
        }
        return zone;
    }

    /**
     * The zone the question's cards are shown from: {@link #hiddenZone}, or
     * "other" when they share none but this player's board does not show every
     * one of them -- cards in no zone yet (a spellbook's three: Cursebound
     * Witch), another player's library or sideboard, several zones at once
     * (Turtles Forever). The question must carry them, or the player chooses
     * between bare names. Null: the board shows them all.
     */
    String zoneToShow(java.util.List<?> candidates) {
        String zone = hiddenZone(candidates);
        if (zone != null || candidates.isEmpty()
                || !candidates.stream().allMatch(c -> c instanceof forge.game.card.Card)) {
            return zone;
        }
        return candidates.stream().anyMatch(c -> offThisBoard((forge.game.card.Card) c)) ? "other" : null;
    }

    /** Whether this player's board leaves [card] out. */
    private boolean offThisBoard(forge.game.card.Card card) {
        if (card.getZone() == null) {
            return true;
        }
        return switch (card.getZone().getZoneType()) {
            case Library -> true;
            case Hand, Sideboard -> !player.equals(card.getOwner());
            default -> false;
        };
    }

    /** Spec 0239 (G13) -- whose library is searched (Bribery: not your own), by seat. */
    void whoseLibrary(String zone, java.util.List<?> candidates, com.google.gson.JsonObject how) {
        if ("library".equals(zone) && candidates.get(0) instanceof forge.game.card.Card card
                && card.getOwner() != null) {
            how.addProperty("owner", seat.seatOfPlayer(card.getOwner()));
        }
    }

    /** The cards among [candidates], in their order. */
    static java.util.List<forge.game.card.Card> cardsAmong(java.util.List<?> candidates) {
        java.util.List<forge.game.card.Card> cards = new java.util.ArrayList<>();
        for (Object candidate : candidates) {
            if (candidate instanceof forge.game.card.Card card) {
                cards.add(card);
            }
        }
        return cards;
    }

    /** How many revealed cards a prompt names before counting. */
    private static final int REVEAL_LIMIT = 12;
}
