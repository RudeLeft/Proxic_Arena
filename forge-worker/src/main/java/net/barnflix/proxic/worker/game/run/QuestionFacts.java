package net.barnflix.proxic.worker.game.run;

import forge.game.Game;
import forge.game.player.Player;

import net.barnflix.proxic.worker.game.ask.MatchController;
import net.barnflix.proxic.worker.game.combat.BlockRefusals;
import net.barnflix.proxic.worker.game.pay.OneMove;
import net.barnflix.proxic.worker.game.view.CardFacts;
import net.barnflix.proxic.worker.game.view.CardNames;

import java.util.ArrayList;
import java.util.List;

/**
 * What goes with the question a player is asked: what it is about, what can't be picked and why, what a payment is for.
 */
public final class QuestionFacts {

    private final GameHost gameHost;

    QuestionFacts(GameHost gameHost) {
        this.gameHost = gameHost;
    }

    /** B8: the options of the question about to be asked that Forge says
     *  cannot be paid now. Set on the game thread just before the ask,
     *  read by the publisher on the same thread, cleared after. */
    volatile java.util.Set<String> unpayable = java.util.Set.of();

    public void offerUnpayable(java.util.Set<String> ids) {
        unpayable = ids;
    }

    public boolean payable(String actionId) {
        return !unpayable.contains(actionId);
    }

    /** How much mana is missing for those, where it is known: "3 more mana". Same lifetime. */
    volatile java.util.Map<String, Integer> missing = java.util.Map.of();

    public void offerMissing(java.util.Map<String, Integer> byId) {
        missing = byId;
    }

    /** How many cards the player has of each creature type offered. Same lifetime. */
    volatile java.util.Map<String, Integer> yours = java.util.Map.of();

    public void offerYours(java.util.Map<String, Integer> byId) {
        yours = byId;
    }

    public Integer yours(String actionId) {
        return yours.get(actionId);
    }

    public Integer missing(String actionId) {
        return missing.get(actionId);
    }

    /** The owner's choice: what each offered spell costs right now, as Forge works it out. */
    volatile java.util.Map<String, String> costs = java.util.Map.of();

    public void offerCosts(java.util.Map<String, String> byId) {
        costs = byId;
    }

    public String costOf(String actionId) {
        return costs.get(actionId);
    }

    /** What each option of a play-or-discard card does with it. Same lifetime. */
    volatile java.util.Map<String, com.google.gson.JsonObject> uses = java.util.Map.of();

    public void offerUses(java.util.Map<String, com.google.gson.JsonObject> byId) {
        uses = byId;
    }

    public com.google.gson.JsonObject useOf(String actionId) {
        return uses.get(actionId);
    }

    /**
     * A reveal about to be made as a COST: the cards the
     * payer chose, who pays, and for what. Forge shows them to the other
     * players right after (CostReveal), and their controllers word that
     * reveal from this. Cleared with the next question.
     */
    public record CostReveal(java.util.Set<Integer> cards, Player payer, forge.game.spellability.SpellAbility ability) {}

    public void payingByReveal(Iterable<forge.game.card.Card> cards, Player payer,
            forge.game.spellability.SpellAbility ability) {
        java.util.Set<Integer> ids = new java.util.HashSet<>();
        cards.forEach(card -> ids.add(card.getId()));
        gameHost.costReveal = ids.isEmpty() ? null : new CostReveal(ids, payer, ability);
    }

    /** The cost reveal these cards are, or null. */
    public CostReveal costRevealOf(java.util.Collection<Integer> cardIds) {
        CostReveal now = gameHost.costReveal;
        return now != null && !cardIds.isEmpty() && now.cards().containsAll(cardIds) ? now : null;
    }

    /** Why each of the player's cards that is NOT
     *  offered cannot act now, by object id ("card:N"). Same lifetime as
     *  the two above: set before the ask, cleared after it is published. */
    volatile java.util.Map<String, String> unavailable = java.util.Map.of();

    /**
     * The permanents tapped for convoke, improvise or waterbend
     * ([how]) for [paidFor], so its mana payment can say why they can't be
     * taken back there (Forge taps them before the mana is asked).
     */
    private volatile Object convokedFor = null;
    private volatile java.util.Map<Integer, String> convoked = java.util.Map.of();

    public void noteConvoked(Object paidFor, String how, java.util.Collection<forge.game.card.Card> cards) {
        java.util.Map<Integer, String> ids = new java.util.HashMap<>();
        cards.forEach(card -> ids.put(card.getId(), how));
        convoked = ids;
        convokedFor = paidFor;
    }

    /** Card id to "convoke" / "improvise" / "waterbend", for [paidFor] only. */
    public java.util.Map<Integer, String> convoked(Object paidFor) {
        return paidFor != null && paidFor == convokedFor ? convoked : java.util.Map.of();
    }

    public void offerUnavailable(java.util.Map<String, String> byObject) {
        unavailable = byObject;
    }

    public java.util.Map<String, String> unavailable() {
        return unavailable;
    }

    /** Each permanent's abilities NOT offered now, by
     *  object id: [label, why] pairs. Same lifetime as unavailable. */
    volatile java.util.Map<String, java.util.List<String[]>> notNow = java.util.Map.of();

    public void offerNotNow(java.util.Map<String, java.util.List<String[]>> byObject) {
        notNow = byObject;
    }

    public java.util.Map<String, java.util.List<String[]>> notNow() {
        return notNow;
    }

    /**
     * Why the game refused the answer just
     * given (an attack or a block a rule forbids, a name the card won't
     * accept): said once, on the question asked again, where the player
     * acted (the combat button's note, the naming window). Never a notice.
     */
    private final java.util.Map<Integer, String> refused = new java.util.concurrent.ConcurrentHashMap<>();

    public void offerRefused(int seat, String words) {
        refused.put(seat, words);
    }

    /** Lone blocks refused for menace, for every board of the next round. */
    final java.util.List<BlockRefusals.Refused> blockRefusedNow = new java.util.ArrayList<>();

    public void offerBlockRefused(BlockRefusals.Refused refusal) {
        synchronized (blockRefusedNow) {
            blockRefusedNow.add(refusal);
        }
    }

    /** The refusal for [seat]'s question being sent now, once; null when none. */
    public String takeRefused(int seat) {
        return refused.remove(seat);
    }

    /** The mana still due, "{1}{R}", for
     *  the payment question it was set for; null otherwise. */
    volatile String owing;

    public void offerOwing(String symbols) {
        owing = symbols;
    }

    public String owing() {
        return owing;
    }

    /**
     * The owner's choice: what a question that can be backed out of is
     * ABOUT: the spell or ability being cast, paid for or targeted, so the
     * page's Cancel says what backing out undoes ("Cancel Lightning Bolt --
     * back to your hand"). The asking player's own spell, sent to that
     * player only. Same lifetime as the three above.
     */
    volatile com.google.gson.JsonObject subject = null;

    /** The name of the card the last question sent was about, for a failure's record; null when it named none. */
    volatile String lastAskedAbout = null;

    /**
     * The owner's choice: the subject's ability (its root), to tell
     * whether the question belongs to the stack entry that is resolving.
     * Same lifetime as [subject].
     */
    volatile forge.game.spellability.SpellAbility subjectAbility = null;

    public void offerSubject(forge.game.spellability.SpellAbility sa) {
        offerSubject(sa, null);
    }

    /**
     * (proposal 3d rule 2) the role of a
     * yes/no question's option, from the worker's own option ids
     * (YesOrNo#askYesNo, MatchCostDecision's "Pay the cost"): "yes",
     * "no", or null for any other option.
     */
    public static String roleOf(String optionId) {
        if ("confirm:yes".equals(optionId)) {
            return "yes";
        }
        if ("confirm:no".equals(optionId)) {
            return "no";
        }
        return null;
    }

    /**
     * The same, for a question about ANOTHER player's card (an Edict asks
     * its target): named as [viewer] may know it, so a face-down source
     * stays "Face-down". Null: the asker's own card, its real name.
     */
    public void offerSubject(forge.game.spellability.SpellAbility sa, forge.game.player.PlayerView viewer) {
        if (sa == null || sa.getHostCard() == null) {
            subject = null;
            subjectAbility = null;
            return;
        }
        forge.game.card.Card card = sa.getHostCard();
        com.google.gson.JsonObject about = new com.google.gson.JsonObject();
        about.addProperty("name", viewer == null && !CardNames.effectPiece(card)
                ? card.getName() : CardNames.nameFor(card, viewer));
        // The owner's choice: by the root ability: a modal spell's chosen
        // mode (Abrade) and a spell's second part (Arc Trail's "another
        // target") are the spell's, so their windows sit short beside its big
        // card and Cancel says "Cancel Abrade", not "The ability is not used".
        forge.game.spellability.SpellAbility root = sa.getRootAbility() == null ? sa : sa.getRootAbility();
        about.addProperty("kind", root.isSpell() ? "spell" : root.isTrigger() ? "trigger" : "ability");
        // The owner's choice: an equip (or fortify) ability by its
        // keyword, so its window's title is "Equip Bonesplitter", never its
        // sentence twice (Forge's own fact: SpellAbility#isEquip).
        if (sa.isEquip()) {
            about.addProperty("keyword", "Equip");
        } else if (sa.isKeyword(forge.game.keyword.Keyword.FORTIFY)) {
            about.addProperty("keyword", "Fortify");
        } else if (sa.isCrew()) {
            about.addProperty("keyword", "Crew");
        } else if (sa.isKeyword(forge.game.keyword.Keyword.SADDLE)) {
            about.addProperty("keyword", "Saddle");
        } else if (sa.isForetelling()) {
            // The owner's choice: foretelling is a special
            // action, not an ability: "Foretell" on its card and its Cancel.
            about.addProperty("keyword", "Foretell");
        }
        // WHICH card, so the window can sit by it: a
        // card on the battlefield (public), or the asker's own in hand.
        forge.game.zone.ZoneType zone = card.getZone() == null ? null : card.getZone().getZoneType();
        if (zone == forge.game.zone.ZoneType.Battlefield
                || (viewer == null && zone == forge.game.zone.ZoneType.Hand)) {
            about.addProperty("card", "card:" + card.getId());
        } else if (viewer == null && castFromHand(gameHost.game, card, zone)) {
            // The owner's choice: a spell from the asker's hand, moved
            // to the stack zone but not yet an entry (Abrade's "Choose one"):
            // the asker's page still draws it in the hand, lifted, until the
            // casting card arrives. The asker's own card only.
            about.addProperty("card", "card:" + card.getId());
        }
        // The owner's choice: what EVERYONE can see the question is
        // about, for the other players' waiting line and ring: a face-up card
        // on the battlefield, or the spell being cast (in the stack zone, not
        // yet on the stack). Never a card in a hand, never a face-down card.
        String seen = seenSubject(gameHost.game, card, zone);
        if (seen != null) {
            about.addProperty("seen", seen);
        }
        if (sa.isSpell()) {
            forge.game.zone.Zone from = card.getCastFrom();
            // Not cast yet (Flame Jab's retrace is asked first): where it lies now.
            if (from == null && zone != null && zone != forge.game.zone.ZoneType.Stack) {
                from = card.getZone();
            }
            about.addProperty("from", from == null
                    ? "hand" : from.getZoneType().name().toLowerCase(java.util.Locale.ROOT));
        }
        refundFacts(about, root, viewer);
        String[] cost = costWords;
        if (cost != null) {
            about.addProperty("title", cost[0]);
            about.addProperty("line", cost[1]);
        } else if (viewer == null && root.isTurnFaceUp()) {
            about.addProperty("title", "Turn " + card.getName() + " face up");
        }
        subject = about;
        subjectAbility = root;
    }

    /** The owner's choice: while a vote is asked: the voting ability, and the seat whose vote it is. */
    forge.game.spellability.SpellAbility voteFor = null;
    int voteSeat = 0;
    forge.game.player.PlayerView voteViewer = null;

    public void voteOf(forge.game.spellability.SpellAbility sa, int seat, forge.game.player.PlayerView viewer) {
        voteViewer = viewer;
        voteFor = sa == null || sa.getHostCard() == null ? null : sa;
        voteSeat = seat;
    }

    /**
     * The owner's choice: the cost about to be paid: its asker,
     * handed from getCostDecisionMaker to orderCosts, the one call Forge makes
     * between the two (CostPayment#payCost). [next] null takes it.
     */
    private OneMove costMove = null;

    public OneMove costMove(OneMove next) {
        OneMove before = costMove;
        costMove = next;
        return next == null ? before : next;
    }

    /**
     * While one choice of a cost with several parts is asked: the
     * question naming the whole cost ("Pay 1 life and sacrifice which
     * creature?") and its line. To the asking seat only, with the question.
     */
    volatile String[] costWords = null;
    volatile forge.game.spellability.SpellAbility costWordsFor = null;

    public void costWords(String[] titleAndLine, forge.game.spellability.SpellAbility paidFor) {
        costWords = titleAndLine;
        costWordsFor = paidFor;
    }

    /**
     * The permanents the cost being paid will tap: its own {T},
     * and those picked to be tapped. They can't make mana for it (CR 601.2h: a
     * tapped permanent can't be tapped to pay). Set as the mana of a cost is
     * asked for, and read once by that payment.
     */
    private java.util.Set<forge.game.card.Card> tappedByCost = java.util.Set.of();

    public void tappedByCost(java.util.Set<forge.game.card.Card> cards) {
        tappedByCost = java.util.Set.copyOf(cards);
    }

    public java.util.Set<forge.game.card.Card> takeTappedByCost() {
        java.util.Set<forge.game.card.Card> cards = tappedByCost;
        tappedByCost = java.util.Set.of();
        return cards;
    }

    /**
     * (Standard 4 item 3: Cancel "saying what comes back", Gate 6
     * I-6) what backing out gives back, from the mana already paid for
     * [root] (Forge's ManaRefundService: an ability it can undo untaps its
     * card and takes its mana back; one it can't, a Treasure sacrificed or a
     * pain land's damage, keeps its card as it is and its mana floats in the
     * pool). "untap": some lands (or other cards) untap; "kept": the cards
     * whose mana can't be undone, one name per line. Only for the asker's
     * own question ([viewer] null): what they paid with is theirs.
     */
    public static void refundFacts(com.google.gson.JsonObject about,
            forge.game.spellability.SpellAbility root, forge.game.player.PlayerView viewer) {
        if (viewer != null || root == null) {
            return;
        }
        boolean untap = false;
        java.util.List<String> kept = new java.util.ArrayList<>();
        for (forge.game.spellability.SpellAbility paid : root.getPayingManaAbilities()) {
            forge.game.card.Card from = paid.getHostCard();
            if (paid.isUndoable()) {
                untap = true;
            } else if (from != null) {
                String name = CardNames.effectPiece(from) ? CardNames.nameFor(from, null) : from.getName();
                if (!kept.contains(name)) {
                    kept.add(name);
                }
            }
        }
        if (untap) {
            about.addProperty("untap", "true");
        }
        if (!kept.isEmpty()) {
            about.addProperty("kept", String.join("\n", kept));
        }
    }

    /**
     * The owner's choice: this question's "no" cancels the cast (a
     * spell's first "Choose one"): `cancel` "cast". Asked before anything is
     * paid, so it says nothing was: a payment backed out of earlier leaves
     * its mana abilities on the ability until the next payment starts
     * (PlaySpellAbility.playAbility clears them after the modes). And it
     * goes back where it was.
     */
    public void subjectBacksOutOfCast(forge.game.card.Card card) {
        backsOutOfCast(subject, card);
    }

    /** [subjectBacksOutOfCast]'s facts on [about] (null: nothing asked about). */
    public static void backsOutOfCast(com.google.gson.JsonObject about, forge.game.card.Card card) {
        if (about != null) {
            about.remove("untap");
            about.remove("kept");
            about.addProperty("cancel", "cast");
            // Where it goes back to: the zone it is cast from, where it still
            // is (Forge sets "cast from" only when the card moves, after).
            forge.game.zone.Zone zone = card == null ? null : card.getZone();
            if (zone != null && zone.getZoneType() != forge.game.zone.ZoneType.Stack) {
                about.addProperty("from", zone.getZoneType().name().toLowerCase(java.util.Locale.ROOT));
            }
        }
    }

    /** One more fact on the subject of the question being asked (Targets#subjectStops). */
    public void subjectSays(String key, String value) {
        com.google.gson.JsonObject now = subject;
        if (now != null) {
            now.addProperty(key, value);
        }
    }

    /**
     * The owner's choice: "card:N" for a face-up card on the
     * battlefield, "casting" for the face-up spell being cast; null for
     * anything a player other than its controller may not see.
     */
    public static String seenSubject(Game g, forge.game.card.Card card, forge.game.zone.ZoneType zone) {
        if (card == null || card.isFaceDown()) {
            return null;
        }
        if (zone == forge.game.zone.ZoneType.Battlefield) {
            return "card:" + card.getId();
        }
        if (zone == forge.game.zone.ZoneType.Stack && g != null) {
            return notOnStack(g, card) ? "casting" : null;
        }
        return null;
    }

    /**
     * The owner's choice: a spell being cast from its controller's
     * hand: in the stack zone, cast from the hand, not yet on the stack.
     */
    static boolean castFromHand(Game g, forge.game.card.Card card, forge.game.zone.ZoneType zone) {
        if (card == null || zone != forge.game.zone.ZoneType.Stack) {
            return false;
        }
        forge.game.zone.Zone from = card.getCastFrom();
        // No zone recorded: the hand, as the `from` word reads it.
        if (from != null && from.getZoneType() != forge.game.zone.ZoneType.Hand) {
            return false;
        }
        return notOnStack(g, card);
    }

    static boolean notOnStack(Game g, forge.game.card.Card card) {
        if (g == null) {
            return true;
        }
        for (forge.game.spellability.SpellAbilityStackInstance each : g.getStack()) {
            if (card.equals(each.getSourceCard())) {
                return false;
            }
        }
        return true;
    }

    /**
     * The owner's choice: the stack entry ("stack:N") the question
     * belongs to while it resolves: the top of a resolving stack, when the
     * question names no subject or its subject is that entry (the same
     * ability, or the same card's). Null otherwise. Public: the entry is on
     * the stack for everyone.
     */
    public String resolving() {
        return resolvingOf(gameHost.game, subject != null, subjectAbility);
    }

    /** {@link #resolving()} for a game: `named` -- the question has a subject, `mine` its root ability. */
    static String resolvingOf(Game g, boolean named, forge.game.spellability.SpellAbility mine) {
        if (g == null || !g.getStack().isResolving()) {
            return null;
        }
        forge.game.spellability.SpellAbilityStackInstance top = g.getStack().peek();
        if (top == null) {
            return null;
        }
        if (named) {
            forge.game.spellability.SpellAbility theirs = top.getSpellAbility();
            if (mine == null || theirs == null) {
                return null;
            }
            forge.game.spellability.SpellAbility root =
                    theirs.getRootAbility() == null ? theirs : theirs.getRootAbility();
            boolean same = root == mine
                    || (mine.getHostCard() != null && mine.getHostCard().equals(top.getSourceCard()));
            if (!same) {
                return null;
            }
        }
        return "stack:" + top.getId();
    }

    public void offerSubject(forge.game.card.Card card) {
        subjectAbility = null;
        if (card == null) {
            subject = null;
            return;
        }
        com.google.gson.JsonObject about = new com.google.gson.JsonObject();
        about.addProperty("name", card.getName());
        about.addProperty("kind", "card");
        // The card the player is playing (getAbilityToPlay):
        // their own, on the battlefield or in their hand.
        forge.game.zone.ZoneType zone = card.getZone() == null ? null : card.getZone().getZoneType();
        if (zone == forge.game.zone.ZoneType.Battlefield || zone == forge.game.zone.ZoneType.Hand) {
            about.addProperty("card", "card:" + card.getId());
        }
        // The owner's choice: a face-up battlefield card is seen by all.
        String seen = zone == forge.game.zone.ZoneType.Battlefield ? seenSubject(gameHost.game, card, zone) : null;
        if (seen != null) {
            about.addProperty("seen", seen);
        }
        subject = about;
    }

    /**
     * The owner's choice: a payment Forge asks for on an
     * ability that does not say what it is for: an attack or block tax (an
     * empty ability hosted by the creature) or an "unless" paid for another
     * player's spell. While [sa] is paid, its question's subject is dressed
     * with [facts]: replaced whole for a tax ([replaces]: the tax's sources,
     * pointing at the creature), added to for an "unless". Set for the
     * length of the payment by MatchController; null ends it.
     */
    private volatile forge.game.spellability.SpellAbility dressedFor = null;
    private volatile com.google.gson.JsonObject dress = null;
    private volatile boolean dressReplaces = false;

    private volatile forge.game.player.Player dressPayer = null;

    public void payingAbout(forge.game.spellability.SpellAbility sa, com.google.gson.JsonObject facts, boolean replaces) {
        payingAbout(sa, facts, replaces, null);
    }

    /**
     * As above, [payer] the player paying an "unless": what backing out
     * gives back is only what they tapped -- the asking spell's own mana
     * (its caster's lands, on the same ability) is not theirs to untap.
     */
    public void payingAbout(forge.game.spellability.SpellAbility sa, com.google.gson.JsonObject facts, boolean replaces,
            forge.game.player.Player payer) {
        dressedFor = facts == null ? null : sa;
        dress = sa == null ? null : facts;
        dressReplaces = replaces;
        dressPayer = facts == null ? null : payer;
    }

    /** [paidFor]'s payment is a tax (its payments say `kind` "tax"). */
    boolean payingTax(forge.game.spellability.SpellAbility paidFor) {
        return paidFor != null && paidFor == dressedFor && dress != null && dressReplaces;
    }

    /** Dress the subject of [paidFor]'s payment question. Set after offerSubject and offerPurpose. */
    public void dressPayment(forge.game.spellability.SpellAbility paidFor) {
        com.google.gson.JsonObject facts = dress;
        if (facts == null || paidFor == null || paidFor != dressedFor) {
            return;
        }
        com.google.gson.JsonObject now = subject;
        if (dressReplaces || now == null) {
            com.google.gson.JsonObject about = facts.deepCopy();
            // What backing out gives back stays the payment's own.
            if (now != null) {
                for (String key : new String[] {"untap", "kept"}) {
                    if (now.has(key)) {
                        about.add(key, now.get(key).deepCopy());
                    }
                }
            }
            subject = about;
            subjectAbility = null;
            return;
        }
        for (java.util.Map.Entry<String, com.google.gson.JsonElement> e : facts.entrySet()) {
            now.add(e.getKey(), e.getValue().deepCopy());
        }
        forge.game.player.Player payer = dressPayer;
        if (payer != null) {
            now.remove("untap");
            now.remove("kept");
            boolean untap = false;
            java.util.List<String> kept = new java.util.ArrayList<>();
            for (forge.game.spellability.SpellAbility paid : paidFor.getRootAbility().getPayingManaAbilities()) {
                if (paid.getActivatingPlayer() != payer) {
                    continue;
                }
                forge.game.card.Card from = paid.getHostCard();
                if (paid.isUndoable()) {
                    untap = true;
                } else if (from != null && !kept.contains(from.getName())) {
                    kept.add(from.getName());
                }
            }
            if (untap) {
                now.addProperty("untap", "true");
            }
            if (!kept.isEmpty()) {
                now.addProperty("kept", String.join("\n", kept));
            }
        }
    }

    /**
     * What the mana for an ability is for: the window
     * says "Pay {R} " + `pay` ("to cycle Forgotten Cave"), and `then`
     * under it. Set after offerSubject.
     */
    public void offerPurpose(String pay, String then) {
        com.google.gson.JsonObject about = subject;
        if (about == null || pay == null) {
            return;
        }
        about.addProperty("pay", pay);
        if (then != null && !then.isBlank()) {
            about.addProperty("then", then);
        }
    }

    /**
     * A cost the player chooses to pay: the button's
     * word ("Sacrifice") and what the ability does, for the window's line.
     * Set after offerSubject.
     */
    public void offerCostChoice(String act, String effect) {
        com.google.gson.JsonObject about = subject;
        if (about == null) {
            return;
        }
        about.addProperty("act", act);
        if (effect != null && !effect.isBlank()) {
            about.addProperty("effect", effect);
        }
    }

    /**
     * The owner's choice: what an optional trigger does, in the card's
     * own words, for its yes/no window. Set after offerSubject; empty is nothing.
     */
    public void offerEffect(String effect) {
        com.google.gson.JsonObject about = subject;
        if (about == null || effect == null || effect.isBlank()) {
            return;
        }
        about.addProperty("effect", effect);
    }

    /**
     * The question's subject is copy [number] of [total]
     * copies of one trigger going on the stack together, so the page can
     * offer one answer for them all. Set after offerSubject.
     */
    public void offerCopies(int number, int total) {
        com.google.gson.JsonObject about = subject;
        if (about == null) {
            return;
        }
        about.addProperty("copy", String.valueOf(number));
        about.addProperty("copies", String.valueOf(total));
    }

    /**
     * A cost paid card by card: what it does to the cards
     * picked so far, and which they are (CostPicks.picking). With the
     * question, to the asking seat only. Set after offerSubject; cleared
     * per question, as the facts above.
     */
    volatile com.google.gson.JsonObject picking = null;

    public void offerPicking(com.google.gson.JsonObject picks) {
        picking = picks;
    }

    public com.google.gson.JsonObject picking() {
        return picking;
    }

    public com.google.gson.JsonObject subject() {
        return subject;
    }

    /** This priority question is a response window. Cleared per question. */
    volatile boolean responseWindow = false;

    public void offerResponseWindow(boolean window) {
        responseWindow = window;
    }

    public boolean responseWindow() {
        return responseWindow;
    }

    /**
     * The cards a question is about that no zone shows
     * this player: a scry's or a surveil's top cards, as pictures. Each is
     * described exactly as a snapshot would describe it to [viewer], so a
     * card Forge has not let them look at goes out nameless (HID). Only
     * on the decision, which goes to the asking seat alone.
     *
     * Unlike the facts above, NOT cleared per question: a surveil asks
     * several in a row about the same cards, so whoever sets it clears it
     * ([#stopLooking]), in a finally.
     */
    private volatile com.google.gson.JsonArray looking = null;

    public void lookingAt(Iterable<forge.game.card.Card> cards, forge.game.player.PlayerView viewer) {
        Game current = gameHost.game;
        if (current == null) {
            return;
        }
        java.util.Map<Player, Integer> seats = gameHost.boardSender.seatsByPlayer(current);
        com.google.gson.JsonArray out = new com.google.gson.JsonArray();
        cards.forEach(card -> out.add(CardFacts.describeFor(card, viewer, seats)));
        looking = out;
    }

    /**
     * An "each player" sacrifice's facts (SacrificeTurns#facts):
     * `nextSeats` for the server only, `earlier` with the question to the
     * asked seat. Set for all of one player's picks and cleared after them
     * (in a finally), as `looking` is, not per question.
     */
    private volatile com.google.gson.JsonObject sacrificeTurns = null;

    public void offerSacrificeTurns(com.google.gson.JsonObject facts) {
        sacrificeTurns = facts;
    }

    public com.google.gson.JsonObject sacrificeTurns() {
        return sacrificeTurns;
    }

    public void stopLooking() {
        looking = null;
    }

    public com.google.gson.JsonArray looking() {
        return looking;
    }

    /**
     * How a tray question is laid out: where its
     * cards go ("to": top, bottom, graveyard), where the first pick ends
     * up ("first"), whether a shuffle may follow ("shuffle"), the hidden
     * zone the cards are in ("zone"), a split into two piles ("split") or
     * the two piles to choose from ("piles"). Facts Forge holds that the
     * question's words do not carry. With the question, to the asking
     * seat only. Like [#looking], set and cleared by whoever asks.
     */
    private volatile com.google.gson.JsonObject arrange = null;

    public void arranging(com.google.gson.JsonObject how) {
        arrange = how;
    }

    public com.google.gson.JsonObject arrange() {
        return arrange;
    }

    private static final java.util.regex.Pattern OBJECT =
            java.util.regex.Pattern.compile("(card|stack|player):(\\d+)$");

    /**
     * The object an option is about, so a board can answer by
     * clicking it: "card:N", "stack:N" or "player:SEAT". The worker owns
     * its option ids, so reading them here is not the client parsing
     * them. A player is named by SEAT: Forge's own player number
     * (in "target:player:0") is not one.
     */
    public String objectIdOf(String actionId) {
        java.util.regex.Matcher m = OBJECT.matcher(actionId);
        if (!m.find()) {
            return null;
        }
        if (!"player".equals(m.group(1))) {
            return m.group(1) + ":" + m.group(2);
        }
        Game current = gameHost.game;
        if (current == null) {
            return null;
        }
        int forgeId = Integer.parseInt(m.group(2));
        for (Player player : current.getRegisteredPlayers()) {
            if (player.getId() == forgeId) {
                Integer seat = gameHost.seatOf.get(player.getOriginalLobbyPlayer());
                return seat == null ? null : "player:" + seat;
            }
        }
        return null;
    }
}
