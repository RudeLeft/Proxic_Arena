package net.barnflix.proxic.worker.game.ask;

import forge.game.player.Player;
import forge.game.spellability.SpellAbility;

import net.barnflix.proxic.worker.game.report.PlainWords;
import net.barnflix.proxic.worker.game.view.ViewerSnapshot;

import java.util.List;

/**
 * Top or bottom, which order, which pile: scry, surveil, cards put back, two piles.
 */
final class Ordering {

    private final MatchController seat;
    private final Player player;

    Ordering(MatchController seat) {
        this.seat = seat;
        this.player = seat.getPlayer();
    }

    /**
     * Which of two piles -- Fact or Fiction, Steam Augury, the "separate
     * into two piles" cards. Two answers, each naming its pile's cards as
     * this player may see them; a pile Forge keeps face down ("FaceDown"
     * One: the first, True: both) is only counted. True is the first pile.
     * Was a loud stub.
     */
    public boolean chooseCardsPile(SpellAbility sa, forge.game.card.CardCollectionView pile1,
            forge.game.card.CardCollectionView pile2, String faceUp) {
        boolean firstShown = "False".equals(faceUp);
        boolean secondShown = !"True".equals(faceUp);
        String card = sa.getHostCard() == null ? null : sa.getHostCard().getName();
        // Phase 9 W-10 -- the two piles as pictures: each pile's cards
        // this player may see, by id, and its size (a face-down pile is
        // only counted).
        java.util.List<forge.game.card.Card> seen = new java.util.ArrayList<>();
        com.google.gson.JsonArray piles = new com.google.gson.JsonArray();
        for (int i = 0; i < 2; i++) {
            forge.game.card.CardCollectionView one = i == 0 ? pile1 : pile2;
            boolean open = i == 0 ? firstShown : secondShown;
            com.google.gson.JsonObject entry = new com.google.gson.JsonObject();
            com.google.gson.JsonArray ids = new com.google.gson.JsonArray();
            if (open) {
                one.forEach(c -> {
                    ids.add("card:" + c.getId());
                    seen.add(c);
                });
            }
            entry.add("cards", ids);
            entry.addProperty("count", one.size());
            piles.add(entry);
        }
        com.google.gson.JsonObject how = new com.google.gson.JsonObject();
        how.add("piles", piles);
        pilesSay(sa, how);
        java.util.List<String> texts =
                java.util.List.of(pile("Pile 1", pile1, firstShown), pile("Pile 2", pile2, secondShown));
        return seat.looking.shownNow(seen, how, () -> seat.askIndex("chooseCardsPile", texts, true, ActionWords.asked(card, "choose a pile."))) == 0;
    }

    /** "Pile 1: Island, Lightning Bolt", or "Pile 1: 2 face-down cards". */
    private String pile(String title, forge.game.card.CardCollectionView cards, boolean shown) {
        if (cards.isEmpty()) {
            return title + ": no cards";
        }
        if (!shown) {
            return title + ": " + PlainWords.count(cards.size(), "face-down card");
        }
        java.util.List<String> names = new java.util.ArrayList<>();
        cards.forEach(c -> names.add(ViewerSnapshot.nameFor(c, player.getView())));
        return title + ": " + PlainWords.and(names);
    }

    /**
     * Scry -- a port of Forge's human controller. One card: top or
     * bottom. Several: which go to the BOTTOM (any number, none
     * included), then the order of the rest on top, first chosen =
     * top card (Forge's GameAction.scry reverses the list it gets
     * back for exactly that reading). Was a loud stub, reached by the
     * Undercity's Lost Well (White Plume Adventurer, 2026-10-20) -- and
     * by every scry card there is.
     *
     * Spec 0001 D3 (owner 2026-10-22): the cards are shown as pictures,
     * to the scrying player alone, and clicked -- the same look as
     * surveil.
     */
    public org.apache.commons.lang3.tuple.ImmutablePair<forge.game.card.CardCollection, forge.game.card.CardCollection>
            arrangeForScry(forge.game.card.CardCollection topN) {
        if (topN.size() == 1) {
            return topOrBottom(topN.get(0), false)
                    ? org.apache.commons.lang3.tuple.ImmutablePair.of(topN, null)
                    : org.apache.commons.lang3.tuple.ImmutablePair.of(null, topN);
        }
        // Phase 9 W-08 -- the tray's second row is the bottom.
        return seat.looking.arranged(MatchController.layout("to", "bottom"), () -> arrange("arrangeForScry", topN,
                "Scry " + topN.size() + ": choose any cards to put on the bottom of your library."));
    }

    /**
     * Top or bottom of the library, for one card -- Forge's own question.
     * At the pin the engine asks it only from ClashEffect, after revealing
     * both players' top cards to both (spec 0204): the tray says so. A
     * scry of one card asks it too, from {@link #arrangeForScry}, through
     * {@link #topOrBottom} with no clash.
     */
    public boolean willPutCardOnTop(forge.game.card.Card card) {
        return topOrBottom(card, true);
    }

    private boolean topOrBottom(forge.game.card.Card card, boolean clash) {
        java.util.List<forge.game.card.Card> one = java.util.List.of(card);
        // Phase 9 W-08 -- the tray's two rows: top, and the bottom.
        com.google.gson.JsonObject how = MatchController.layout("to", "bottom");
        if (clash) {
            // Spec 0204 (Decision 73, Canvas 29 A): "Clash: top or bottom?",
            // "both players saw these cards".
            how.addProperty("clash", true);
        }
        boolean top = looking(one, () -> seat.looking.arranged(how, () -> seat.askIndex("willPutCardOnTop", java.util.List.of("Top", "Bottom"), true,
                "Put " + ViewerSnapshot.nameFor(card, player.getView())
                        + " on the top or the bottom of your library?"))) != 1;
        if (top) {
            knownOnTop(one);
        }
        return top;
    }

    /**
     * Spec 0103, item 4 -- this player chose these cards, top first, for the
     * top of its OWN library (KnownTops): remembered for its own snapshot. Not
     * when another seat answers for it (Mindslaver), not for another player's
     * cards: what the other player's effect puts on top is not this player's
     * knowledge.
     */
    private void knownOnTop(java.util.List<forge.game.card.Card> topFirst) {
        if (topFirst == null || topFirst.isEmpty() || seat.actedForSeat != seat.authorisedSeat) {
            return;
        }
        java.util.List<Integer> ids = new java.util.ArrayList<>();
        for (forge.game.card.Card card : topFirst) {
            if (!player.equals(card.getOwner())) {
                return;
            }
            ids.add(card.getId());
        }
        seat.host.seenCards.choseLibraryTop(seat.actedForSeat, ids);
    }

    /**
     * Surveil -- spec 0001, a port of Forge's human controller. One card:
     * keep it on top, or put it into the graveyard. Several: which go to
     * the GRAVEYARD (any number, none included), then the order of the
     * rest on top, first chosen = top card (Player.surveil reverses the
     * list, as scry's caller does). Shown as pictures to the surveilling
     * player alone (0001 D3); the graveyard makes the ones put there
     * public. Was a loud stub: every "surveil N" stopped the match.
     */
    public org.apache.commons.lang3.tuple.ImmutablePair<forge.game.card.CardCollection, forge.game.card.CardCollection>
            arrangeForSurveil(forge.game.card.CardCollection topN) {
        // Phase 9 W-08 -- the tray's second row is the graveyard.
        com.google.gson.JsonObject how = MatchController.layout("to", "graveyard");
        if (topN.size() == 1) {
            forge.game.card.Card card = topN.get(0);
            int picked = looking(topN, () -> seat.looking.arranged(how, () -> seat.askIndex("arrangeForSurveil",
                    java.util.List.of("Keep it on top", "Put it into your graveyard"), true,
                    "Surveil 1: keep " + ViewerSnapshot.nameFor(card, player.getView())
                            + " on top of your library, or put it into your graveyard?")));
            if (picked != 1) {
                knownOnTop(topN);
            }
            return picked == 1
                    ? org.apache.commons.lang3.tuple.ImmutablePair.of(null, topN)
                    : org.apache.commons.lang3.tuple.ImmutablePair.of(topN, null);
        }
        return seat.looking.arranged(how, () -> arrange("arrangeForSurveil", topN,
                "Surveil " + topN.size() + ": choose any cards to put into your graveyard."));
    }

    /**
     * Scry's and surveil's shared shape: first the cards to send AWAY
     * (bottom, or graveyard) -- any number, none included, a pass when
     * done -- then the order of the rest on top, one click per card, the
     * first clicked going on top. Returns (top, away) as Forge wants it.
     */
    private org.apache.commons.lang3.tuple.ImmutablePair<forge.game.card.CardCollection, forge.game.card.CardCollection>
            arrange(String kind, forge.game.card.CardCollection topN, String awayTitle) {
        forge.game.card.CardCollection away = new forge.game.card.CardCollection(
                looking(topN, () -> seat.picks.pickSeveral(kind, topN, 0, topN.size(), awayTitle, "", "then Done")));
        java.util.List<forge.game.card.Card> remaining = new java.util.ArrayList<>(topN);
        remaining.removeAll(away);
        forge.game.card.CardCollection toTop = new forge.game.card.CardCollection();
        while (remaining.size() > 1) {
            String under = toTop.isEmpty() ? ""
                    : ", under " + ViewerSnapshot.nameFor(toTop.get(toTop.size() - 1), player.getView());
            java.util.List<forge.game.card.Card> left = remaining;
            java.util.List<forge.game.card.Card> next = looking(left, () -> seat.picks.pickSeveral(kind, left, 1, 1,
                    "Which goes on top of your library" + under + "?", ""));
            if (next.isEmpty()) {
                break; // spec 0236 (E5) -- the game ended while this was asked: the rest stay as they are
            }
            toTop.add(next.get(0));
            remaining.remove(toTop.get(toTop.size() - 1));
        }
        toTop.addAll(remaining);
        // Spec 0103, item 4 -- first chosen = top card (a copy: Forge's scry
        // reverses the list it is handed, in place).
        knownOnTop(new java.util.ArrayList<>(toTop));
        return org.apache.commons.lang3.tuple.ImmutablePair.of(toTop.isEmpty() ? null : toTop,
                away.isEmpty() ? null : away);
    }

    /**
     * Ask while this player is LOOKING at [cards] (spec 0001 D3): Forge
     * lets them see the cards for the question (as its own desktop does,
     * tempShowCard), the question carries them as pictures, and both end
     * with it -- in a finally, so a question that fails leaves nothing
     * shown.
     */
    private <R> R looking(java.util.List<forge.game.card.Card> cards, java.util.function.Supplier<R> ask) {
        cards.forEach(card -> card.addMayLookTemp(player));
        try {
            seat.host.questionFacts.lookingAt(cards, player.getView());
            return ask.get();
        } finally {
            seat.host.questionFacts.stopLooking();
            cards.forEach(card -> card.removeMayLookTemp(player));
        }
    }

    /**
     * Spec 0239 (G12) -- what becomes of the two piles, in the card's own
     * words (Liliana of the Veil's are sacrificed, Steam Augury's chosen by an
     * opponent): the whole ability's sentence, as the card prints it; for a
     * reader who isn't the caster, what PileWords is sure of, or nothing.
     */
    void pilesSay(SpellAbility sa, com.google.gson.JsonObject how) {
        if (sa == null || sa.getHostCard() == null) {
            return;
        }
        String says = PlainWords.named(String.valueOf(sa.getRootAbility().getDescription()),
                sa.getHostCard().getName()).trim();
        // Spec 0245 (Decision 107 S10) -- "your hand" is the caster's: whoever else reads it is told whose.
        Player caster = sa.getActivatingPlayer() != null ? sa.getActivatingPlayer() : sa.getHostCard().getController();
        if (caster != null && seat.seatOfPlayer(caster) != seat.authorisedSeat) {
            java.util.List<String> texts = new java.util.ArrayList<>();
            texts.add(says);
            if (sa.getRootAbility().getTrigger() != null) {
                texts.add(sa.getRootAbility().getTrigger().getParam("TriggerDescription"));
            }
            texts.add(sa.getHostCard().getOracleText());
            says = String.valueOf(PileWords.toOthers(texts, caster.getName(), seat.authorisedSeat != seat.actedForSeat));
        }
        if (!says.isEmpty() && !"null".equals(says)) {
            how.addProperty("says", says);
        }
    }

    /**
     * What order do these go in — PHASE_06 §6.50, FORGE-RULE.
     *
     * Brainstorm puts two cards back on top of your library, and
     * which of them you draw next turn is the whole card. Ponder,
     * every "put the rest on the bottom", every multiple-card
     * move: Forge hands over a list and asks what order it should
     * be in.
     *
     * Asked ONE AT A TIME — "which of these goes first" until the
     * list is empty — because it needs no new protocol shape and
     * every answer is final on its own. Forge's desktop client
     * uses a drag-to-reorder dialog; the result is the same list.
     *
     * THE REVERSE AT THE END IS NOT OPTIONAL. Forge's own comment,
     * in the AI controller: "Cards going to the top of a deck are
     * returned in reverse order." Ordering the cards correctly and
     * then handing them back the wrong way round is a silent wrong
     * move — the player draws the card they meant to put second.
     * {@link #orderedMoveToTopOfLibrary} is Forge's, and decides
     * which end "first" means.
     */
    public forge.game.card.CardCollectionView orderMoveToZoneList(
            forge.game.card.CardCollectionView cards,
            forge.game.zone.ZoneType destinationZone,
            SpellAbility source) {
        if (cards == null || cards.size() <= 1) {
            // One card is already in order.
            return cards;
        }

        // A GRAVEYARD IS NOT ORDERED unless something cares.
        //
        // Forge makes this a user preference and asks only when
        // the game says the order can matter — a card with
        // NeedsOrderedGraveyard, or an opponent's Bone Dancer. That
        // middle setting is the one ported: asking on every
        // creature that dies would be hundreds of questions a game
        // for an answer that changes nothing. A deliberate
        // reordering effect still asks.
        boolean deliberate = source != null
                && source.getApi() == forge.game.ability.ApiType.ReorderZone;
        if (!deliberate && destinationZone == forge.game.zone.ZoneType.Graveyard
                && !player.getGame().isGraveyardOrdered(player)) {
            return cards;
        }

        // Spec 0236 (COOLNESS) -- effects, not cards, leaving the command zone
        // (Rainbow Dash's badges when the score starts again): no order to choose.
        if (destinationZone == forge.game.zone.ZoneType.Exile
                && cards.stream().allMatch(forge.game.card.Card::isImmutable)) {
            return cards;
        }

        boolean topOfDeck = seat.toTopOfOwnLibrary(destinationZone, source);
        // Phase 9 W-07 -- Impulse's "the rest on the bottom": Forge's
        // orderedMoveToTopOfLibrary reads LibraryPosition (or
        // RevealedLibraryPosition), never LibraryPosition2, so Dig's
        // rest (LibraryPosition2, the bottom by default) counts as the
        // top: the list is reversed, then each card is put on the bottom
        // -- the first pick ends up at the very bottom. Forge's own
        // dialog calls that pick "closest to the top"; it is asked here
        // as what it is.
        boolean underneath = destinationZone == forge.game.zone.ZoneType.Library && digsToBottom(source);
        // 2026-12-07 (owner, "Test and fix") -- every other move to the
        // bottom of a library in any order (Erratic Explosion's revealed
        // cards, Teferi's Puzzle Box, Terminus): the first pick goes at the
        // very bottom too, as Forge's own human controller has it ("The
        // card listed first goes nearest the chosen end of the deck"), and
        // as the question always said ("closest to the bottom"). It went
        // highest of them: only the top was reversed below, and the tray
        // said "1 ends up nearest the top" to match. Proved by
        // scripts/check-bottom-order.py.
        boolean toBottom = destinationZone == forge.game.zone.ZoneType.Library && (underneath || !topOfDeck);
        String end = toBottom ? "at the very bottom" : endDescription(destinationZone, topOfDeck);
        // "Draw first" only when it is the player's own library.
        boolean ownLibrary = true;
        for (forge.game.card.Card card : cards) {
            if (!player.equals(card.getOwner())) ownLibrary = false;
        }
        if (end == null) {
            // Forge's default branch: a destination it does not
            // order. Returned untouched rather than guessed at.
            return cards;
        }

        java.util.List<forge.game.card.Card> remaining = new java.util.ArrayList<>();
        cards.forEach(remaining::add);
        forge.game.card.CardCollection ordered = new forge.game.card.CardCollection();

        // Phase 9 W-07 -- the tray: the cards as pictures, where they go,
        // which end the first pick lands at, and Ponder's shuffle after.
        com.google.gson.JsonObject how = new com.google.gson.JsonObject();
        boolean library = destinationZone == forge.game.zone.ZoneType.Library;
        how.addProperty("to", library
                ? (underneath || !topOfDeck ? "bottom" : "top")
                : destinationZone.name().toLowerCase(java.util.Locale.ROOT));
        how.addProperty("first", toBottom || destinationZone == forge.game.zone.ZoneType.Graveyard
                ? "bottom" : library ? "top" : "first");
        if (source != null && source.getApi() == forge.game.ability.ApiType.RearrangeTopOfLibrary
                && source.hasParam("MayShuffle")) {
            how.addProperty("shuffle", true);
        }

        while (remaining.size() > 1) {
            java.util.LinkedHashMap<String, forge.game.card.Card> byId =
                    new java.util.LinkedHashMap<>();
            java.util.LinkedHashMap<String, String> labels = new java.util.LinkedHashMap<>();
            for (forge.game.card.Card card : remaining) {
                // §6.46 — typed, like every other object id.
                String id = "order:card:" + card.getId();
                byId.put(id, card);
                labels.put(id, ViewerSnapshot.nameFor(card, player.getView()));
            }

            forge.game.card.Card picked;
            try {
                String prompt = orderPrompt(destinationZone, topOfDeck && ownLibrary && !underneath, end,
                        ordered.isEmpty(), remaining.size(), ownLibrary);
                String choice =
                        seat.looking.shown(remaining, how, () -> seat.host.gate().ask(
                                seat.actedForSeat,
                                seat.authorisedSeat,
                                "orderMoveToZoneList",
                                new java.util.ArrayList<>(byId.keySet()),
                                // Mandatory: they are all going
                                // somewhere, and in SOME order. The
                                // only question is which.
                                true,
                                prompt,
                                pending -> seat.host.publishDecision(pending, labels)));
                picked = byId.get(choice);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                picked = null;
            }

            if (picked == null) {
                // Mandatory, so this means the list moved. Keep
                // the order Forge handed over for what is left,
                // which is the only arrangement certainly valid.
                break;
            }
            remaining.remove(picked);
            ordered.add(picked);
        }
        boolean answered = remaining.size() <= 1;
        ordered.addAll(remaining);
        // Spec 0103, item 4 -- the player's own order for the top of its own
        // library (Brainstorm's put back, a look-and-reorder), top first.
        if (answered && library && topOfDeck && !underneath && ownLibrary) {
            knownOnTop(new java.util.ArrayList<>(ordered));
        }

        if (destinationZone.isDeck()) {
            // Forge's own rule (PlayerControllerHuman): the card listed
            // first goes nearest the chosen end of the deck, so it is
            // moved last -- for the top AND the bottom. Each card is put
            // at that end in turn, so the last one moved ends there.
            java.util.Collections.reverse(ordered);
        }
        return ordered;
    }

    /**
     * The ordering question, in words. Owner 2026-10-21: "Which goes
     * closest to the top?" left a player guessing, so back on top of
     * your own library it is asked as what it means -- which card you
     * draw first.
     */
    private static String orderPrompt(
            forge.game.zone.ZoneType destination, boolean topOfDeck, String end,
            boolean firstPick, int left, boolean ownLibrary) {
        if (destination == forge.game.zone.ZoneType.Library && topOfDeck) {
            return "Which card do you want to draw " + (firstPick ? "first" : "next")
                    + "? (" + PlainWords.capitalNumber(left) + " left.)";
        }
        // Phase 9 W-07: Impulse's rest, the first pick at the very bottom.
        if ("at the very bottom".equals(end)) {
            return (firstPick ? "Which goes at the very bottom of " + (ownLibrary ? "your" : "the") + " library?"
                    : "Which goes next, above it?")
                    + " (" + PlainWords.capitalNumber(left) + " left.)";
        }
        return "Which goes " + end + "? (" + PlainWords.capitalNumber(left) + " left.)";
    }

    /**
     * Phase 9 W-07 -- a Dig (Impulse, Anticipate) putting the rest on the
     * BOTTOM: its LibraryPosition2, the bottom (-1) when it has none.
     */
    private static boolean digsToBottom(SpellAbility source) {
        if (source == null || source.getApi() != forge.game.ability.ApiType.Dig) {
            return false;
        }
        String position = source.getParam("LibraryPosition2");
        if (position == null) {
            return true;
        }
        try {
            return Integer.parseInt(position.trim()) < 0;
        } catch (NumberFormatException e) {
            return false;
        }
    }

    /**
     * Which end the player is choosing for, in words.
     *
     * Null for a destination Forge does not order — its switch
     * falls through to "Not Ordered" and hands the list back
     * untouched, and so does this.
     */
    private static String endDescription(
            forge.game.zone.ZoneType destination, boolean topOfDeck) {
        return switch (destination) {
            case Library, PlanarDeck, SchemeDeck, AttractionDeck, ContraptionDeck ->
                    topOfDeck ? "closest to the top" : "closest to the bottom";
            case Graveyard -> "closest to the bottom";
            case Battlefield, Exile, Stack, None -> "first";
            default -> null;
        };
    }
}
