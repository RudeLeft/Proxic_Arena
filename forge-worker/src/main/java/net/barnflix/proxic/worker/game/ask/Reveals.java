package net.barnflix.proxic.worker.game.ask;

import forge.game.player.Player;
import forge.game.spellability.SpellAbility;

import net.barnflix.proxic.worker.game.report.ActionReports;
import net.barnflix.proxic.worker.game.report.Causes;
import net.barnflix.proxic.worker.game.report.EngineWords;
import net.barnflix.proxic.worker.game.report.PlainWords;
import net.barnflix.proxic.worker.game.report.ReportWords;
import net.barnflix.proxic.worker.game.report.WhoChooses;
import net.barnflix.proxic.worker.game.run.QuestionFacts;

import java.util.List;

/**
 * Cards shown to this player only: the tray, the report window or a log line.
 */
final class Reveals {

    private final MatchController seat;
    private final Player player;

    Reveals(MatchController seat) {
        this.seat = seat;
        this.player = seat.getPlayer();
    }

    // ---- notifications, not decisions ------------------------------------

    /**
     * FORGE says these cards are unsupported.
     *
     * Not a decision: Forge is telling us, at game start, that it
     * cannot play some of what is in the deck. Swallowing it would
     * mean a match that starts and then behaves as though those
     * cards were not there — a game that looks fine and is subtly
     * not the game the player built.
     *
     * Written to the worker's log. Nothing is refused here: the deck
     * preflight (MatchPreflight) is what keeps such cards out.
     */
    public void revealUnsupported(
            java.util.Map<Player, java.util.List<forge.item.PaperCard>> unsupported) {
        for (java.util.List<forge.item.PaperCard> cards : unsupported.values()) {
            for (forge.item.PaperCard card : cards) {
                System.err.println("proxic: Forge cannot play this card: " + card.getName());
            }
        }
    }

    /**
     * Forge SHOWS this player some cards.
     *
     * "Look at the top card of your library" (Delver of Secrets),
     * "reveal your hand", a card revealed to every player: Forge calls
     * this on the controller of EACH player entitled to see them, and
     * only those. So telling this player alone is the hidden-
     * information rule, followed rather than re-derived.
     *
     * This was a no-op, on the reasoning that viewer snapshots would
     * carry reveals. They do not carry libraries, so a player who
     * "looked at" a card never saw it: Delver's controller was asked
     * "Reveal cards to other players?" about a card nobody had shown
     * them, and an opponent never saw what was revealed to them.
     * Found while building the multi-face check.
     *
     * Shown to this seat alone, through tellRevealed: the cards face
     * up in a tray or the report window, never a
     * grey notice; with no tray (before the game) it is only logged.
     */
    public void reveal(
            forge.game.card.CardCollectionView cards,
            forge.game.zone.ZoneType zone,
            Player to,
            String message,
            boolean addSuffix) {
        java.util.List<String> names = new java.util.ArrayList<>();
        java.util.List<Integer> ids = new java.util.ArrayList<>();
        java.util.List<Integer> inHand = new java.util.ArrayList<>();
        for (forge.game.card.Card card : cards) {
            names.add(card.getName());
            ids.add(card.getId());
            if (card.getZone() != null && card.getZone().is(forge.game.zone.ZoneType.Hand)) {
                inHand.add(card.getId());
            }
        }
        // Another player's hand card shown to
        // this seat: remembered until it leaves that hand (SeenHands).
        if (to != player && zone == forge.game.zone.ZoneType.Hand) {
            seat.host.seenCards.seenInHand(seat.actedForSeat, inHand);
        }
        tellRevealed(names, ids, zone, to, to == null ? null : to.getName(), to == player, message, addSuffix);
    }

    public void reveal(
            java.util.List<forge.game.card.CardView> cards,
            forge.game.zone.ZoneType zone,
            forge.game.player.PlayerView to,
            String message,
            boolean addSuffix) {
        java.util.List<String> names = new java.util.ArrayList<>();
        java.util.List<Integer> ids = new java.util.ArrayList<>();
        for (forge.game.card.CardView card : cards) {
            names.add(card.getName());
            ids.add(card.getId());
        }
        boolean own = to != null && to.equals(player.getView());
        // As above, for Forge's view-based reveal.
        if (!own && zone == forge.game.zone.ZoneType.Hand) {
            java.util.List<Integer> inHand = new java.util.ArrayList<>();
            for (forge.game.card.CardView card : cards) {
                if (card.getZone() == forge.game.zone.ZoneType.Hand) {
                    inHand.add(card.getId());
                }
            }
            seat.host.seenCards.seenInHand(seat.actedForSeat, inHand);
        }
        tellRevealed(names, ids, zone, playerOfView(to), to == null ? null : to.getName(), own, message, addSuffix);
    }

    /**
     * Ante cards taken out before the game. Forge removes any
     * card that says "remove this from your deck if you're not playing
     * for ante" (Contract from Below, Darkpact, Jeweled Bird...) and
     * announces it here. Was a loud stub, so a deck holding one could not
     * even start a game. Each player is told about their OWN cards only:
     * less than Forge shows, never more. (Q3
     * "Report window") in the standard report window, with each card's
     * picture, once the opening hands are kept (TurnReports#releaseAnte);
     * it was the last grey "GAME" notice.
     */
    public void revealAnte(String message, com.google.common.collect.Multimap<Player, forge.item.PaperCard> removed) {
        java.util.Collection<forge.item.PaperCard> mine = removed == null ? java.util.List.of() : removed.get(player);
        ActionReports reports = seat.host.actions();
        if (mine.isEmpty() || reports == null) {
            return;
        }
        reports.turnReports.anteRemoved(player, mine);
    }

    /**
     * A reveal to this player only, in our words: the tray
     * or the report window, or a log line when there is neither --
     * never a grey notice.
     */
    private void tellRevealed(
            java.util.List<String> names,
            java.util.List<Integer> ids,
            forge.game.zone.ZoneType zone,
            Player owner,
            String ownerName,
            boolean own,
            String message,
            boolean addSuffix) {
        // A look at a hand or a library with no cards in it is
        // the report window's ("You looked at Bob's hand. It has no cards."),
        // for the one who was shown it -- the one who looked, too: there was
        // nothing to choose. No grey line.
        if (names.isEmpty()) {
            ActionReports reports = seat.host.actions();
            if (reports != null) {
                reports.emptyLook(player, owner == null ? player : owner, zone);
            } else {
                // Before a game has begun there is no
                // report window: logged, never a grey notice.
                System.err.println("proxic: empty look before the game, not shown: " + zone);
            }
            return;
        }
        // The player making the choices for
        // an effect that is reported (ActionReports) is not shown what they
        // are choosing again, nor told afterwards: the other player is.
        if (WhoChooses.choosingNow(player.getGame(), player)) {
            return;
        }
        String whose = own ? "your" : (ownerName == null ? "a player's" : ownerName + "'s");
        String text;
        {
            // Our own
            // zone words, and Forge's reveal messages in ours.
            String said = EngineWords.revealTitle(message, addSuffix, whose, ReportWords.zoneWords(zone));
            text = said + ": " + String.join(", ", names);
            // A reveal paid as a cost (Wren's Run
            // Vanquisher's Elf): who, what and why, as a report.
            QuestionFacts.CostReveal paid = own ? null : seat.host.questionFacts.costRevealOf(ids);
            Causes.Told told = paid == null ? null : toldOf(paid, names, zone);
            // The owner's choice: a card that specialized, flipped or
            // was turned face up: the engine shows it to the other player as
            // "Transformed cards in ...". The standard report instead, "Skanos,
            // Dragon Vassal specialized into Skanos, White Dragon Vassal.", with the
            // chosen colour's plate and no "where it went" (nothing moved). The
            // engine never shows it to the player who did it (GameAction#reveal's
            // dontRevealToOwner), so that player gets no window.
            if (told == null && !own && EngineWords.changedReveal(message, addSuffix)) {
                told = changedInPlace(ids, owner);
            }
            // The owner's choice: a card revealed from an opening hand
            // before the game began (Chancellor of the Annex): the report
            // window, with who and which card, as every other reveal --
            // never a grey "Looking at ..." line (it was not even that: the
            // reveal was cleared as turn 1 began, before any board was sent).
            if (told == null && !own && owner != null && zone == forge.game.zone.ZoneType.Hand
                    && player.getGame().getPhaseHandler().getTurn() == 0) {
                told = new Causes.Told(seat.seatOfPlayer(owner), names.get(0),
                        EngineWords.revealSaid(owner.getName(), names, "their opening hand"), null);
            }
            // The owner's choice: a suspended card, as every other report: who, the card, one sentence.
            String suspended = own || owner == null ? null : EngineWords.suspendedSaid(message);
            if (told == null && suspended != null) {
                told = new Causes.Told(seat.seatOfPlayer(owner), names.get(0), suspended, null);
            }
            if (told == null) {
                told = resolvingTold(names, ids, zone, owner, own, said, message);
            }
            // The cards themselves, face up in a tray,
            // for this seat alone (Forge told this controller).
            // The tray (or a report after it) says it -- no "Looking at ..."
            // line repeats it; only a reveal with no tray is told in words.
            // The seat's own cards, shown to another
            // too, are that player's tray only (Causes#revealFor).
            if (seat.host.revealed(seat.actedForSeat, ids, said, told, own)) {
                return;
            }
        }
        // A reveal with no tray (before a game has
        // begun): logged, never a grey notice.
        System.err.println("proxic: reveal with no tray, not shown: " + text.length() + " chars");
    }

    /**
     * The owner's choice: what the resolving card shows is the standard report:
     * who, the card, one sentence. A look by this seat alone is its own ("You
     * looked at the top card of your library."); cards an effect made someone
     * reveal are theirs ("Ash revealed Brainstorm from the top of their
     * library."); any other message keeps [said]. Null outside a resolution.
     */
    private Causes.Told resolvingTold(java.util.List<String> names, java.util.List<Integer> ids,
            forge.game.zone.ZoneType zone, Player owner, boolean own, String said, String message) {
        forge.game.zone.MagicStack stack = player.getGame().getStack();
        SpellAbility sa = stack.isResolving() && !stack.isEmpty() ? stack.peekAbility() : null;
        if (sa == null || sa.getHostCard() == null || owner == null || zone == null) {
            return null;
        }
        String source = PlainWords.said(sa.getHostCard());
        boolean top = zone == forge.game.zone.ZoneType.Library && owner.getCardsIn(zone).stream().limit(ids.size())
                .allMatch(card -> ids.contains(card.getId()));
        String whose = own ? "your" : owner.getName() + "'s";
        if (message != null && message.contains("Looking at") || sa.hasParam("Look") && player == sa.getActivatingPlayer()) {
            return new Causes.Told(seat.seatOfPlayer(player), source,
                    EngineWords.lookedSaid(ids.size(), whose, ReportWords.zoneWords(zone), top), null);
        }
        boolean plain = message == null || message.isBlank() || message.contains("Revealing card")
                || message.contains("Explore");
        return new Causes.Told(seat.seatOfPlayer(owner), source, !plain ? said + "."
                : EngineWords.revealSaid(owner.getName(), names.size() > 3
                        ? java.util.List.of(PlainWords.count(names.size(), "card")) : names,
                        top ? "the top of their library" : "their " + ReportWords.zoneWords(zone)), null);
    }

    /**
     * The sentence for a reveal paid as a cost: "Pat
     * revealed Llanowar Elves from their hand" and "to cast Wren's Run
     * Vanquisher for {1}{G} instead of {4}{G}" -- the other way to pay, for
     * a card whose additional cost is "reveal ... or pay {3}" -- else "to pay
     * for" the card. Only the cards Forge revealed are named.
     */
    private Causes.Told toldOf(QuestionFacts.CostReveal paid, java.util.List<String> names,
            forge.game.zone.ZoneType zone) {
        SpellAbility sa = paid.ability();
        forge.game.card.Card spell = sa == null ? null : sa.getHostCard();
        if (spell == null) {
            return null;
        }
        String where = zone == null ? "hand" : ReportWords.zoneWords(zone);
        String said = EngineWords.revealSaid(paid.payer().getName(), names, "their " + where);
        String paidPrice = null;
        String instead = null;
        if (sa.isSpell() && sa.getPayCosts() != null && sa.getPayCosts().hasManaCost()) {
            paidPrice = sa.getPayCosts().getTotalMana().toString();
            forge.card.mana.ManaCost printed = sa.getCardState() != null
                    ? sa.getCardState().getManaCost() : spell.getManaCost();
            for (forge.game.keyword.KeywordInterface inst : spell.getKeywords()) {
                String keyword = inst.getOriginal();
                if (!keyword.startsWith("AlternateAdditionalCost")) {
                    continue;
                }
                for (String other : keyword.split(":", 2)[1].split(":")) {
                    if (other.contains("Reveal")) {
                        continue;
                    }
                    try {
                        forge.game.cost.Cost alt = new forge.game.cost.Cost(other, false);
                        if (alt.isOnlyManaCost()) {
                            instead = forge.card.mana.ManaCost.combine(printed, alt.getTotalMana()).toString();
                        }
                    } catch (RuntimeException e) {
                        instead = null;
                    }
                }
            }
        }
        String why = EngineWords.revealWhy(spell.getName(), sa.isSpell(), paidPrice, instead);
        return new Causes.Told(seat.seatOfPlayer(paid.payer()), spell.getName(), said, why);
    }

    /**
     * The owner's choice: the report for cards the engine changed in
     * place, or null (the old reveal) for anything it can't say plainly: a card
     * now face down, a card back to its first face. Each card's sentence from
     * its state as the engine has it -- a Specialize face (the chosen colour,
     * its plate when there is one card), the flipped face, or a face-down card
     * turned face up this turn -- never guessed from names.
     */
    private Causes.Told changedInPlace(java.util.List<Integer> ids, Player owner) {
        java.util.List<String> said = new java.util.ArrayList<>();
        String source = null;
        String colour = null;
        Player by = owner;
        for (int id : ids) {
            forge.game.card.Card card = player.getGame().findById(id);
            if (card == null || card.isFaceDown()) {
                return null;
            }
            forge.card.CardStateName state = card.getCurrentStateName();
            String before = card.getState(forge.card.CardStateName.Original).getName();
            String now = card.getName();
            String sentence;
            String from;
            if (card.isSpecialized() && specializedColour(state) != null) {
                sentence = EngineWords.specializedInto(before, now);
                from = before;
                colour = ids.size() == 1 ? specializedColour(state) : null;
            } else if (state == forge.card.CardStateName.Flipped) {
                sentence = EngineWords.flippedInto(before, now);
                from = before;
            } else if (state == forge.card.CardStateName.Original && card.wasTurnedFaceUpThisTurn()) {
                sentence = EngineWords.turnedFaceUp(now);
                from = now;
            } else {
                return null;
            }
            said.add(sentence);
            if (source == null) {
                source = from;
            }
            if (by == null) {
                by = card.getController();
            }
        }
        if (said.isEmpty()) {
            return null;
        }
        return new Causes.Told(by == null ? 0 : seat.seatOfPlayer(by), source, String.join(" ", said), null, colour, true);
    }

    /** A Specialize face's colour, as the colour question words it ("white"); null for any other state. */
    static String specializedColour(forge.card.CardStateName state) {
        if (state == null) {
            return null;
        }
        return switch (state) {
            case SpecializeW -> "white";
            case SpecializeU -> "blue";
            case SpecializeB -> "black";
            case SpecializeR -> "red";
            case SpecializeG -> "green";
            default -> null;
        };
    }

    /** The game's player for a Forge player view, or null. */
    private Player playerOfView(forge.game.player.PlayerView view) {
        if (view == null) {
            return null;
        }
        for (Player each : player.getGame().getRegisteredPlayers()) {
            if (each.getView().equals(view)) {
                return each;
            }
        }
        return null;
    }
}
