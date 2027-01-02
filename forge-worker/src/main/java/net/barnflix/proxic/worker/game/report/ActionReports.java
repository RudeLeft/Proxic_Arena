package net.barnflix.proxic.worker.game.report;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import forge.game.Game;
import forge.game.ability.AbilityUtils;
import forge.game.ability.ApiType;
import forge.game.card.Card;
import forge.game.player.Player;
import forge.game.spellability.SpellAbility;
import forge.game.zone.ZoneType;

import net.barnflix.proxic.worker.game.ask.MatchController;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * The owner's choice: who did it, and what they did.
 *
 * When a spell or ability searches a library, looks at or reveals its top
 * cards, reorders it, scries, surveils, puts cards from a hand on top,
 * looks at a hand, makes a player discard, or mills, BOTH players get one
 * sentence naming the player who acted, in the reader's words ("Pat
 * searched their library, putting a card into their hand." / "You searched
 * your library, putting Goblin Matron into your hand."), and the cards it
 * moved: face up only where the reader may know them -- their own card,
 * a card now in a public zone, or one Forge revealed to them -- otherwise
 * a back with no name and no id.
 *
 * Read from Forge's own events while the effect resolves (each card that
 * moved, a shuffle, a scry's and a surveil's counts), and written once it
 * has resolved. What KIND of action it was is the resolving ability's own
 * (its ApiType and parameters), never guessed from the board.
 */
public final class ActionReports {

    /** One card the effect moved; face down as it left (a bounced morph stays a back). */
    record Move(int cardId, Player owner, ZoneType from, ZoneType to, boolean faceDown) {
        Move(int cardId, Player owner, ZoneType from, ZoneType to) {
            this(cardId, owner, from, to, false);
        }
    }

    /**
     * One value Forge told a reader (its notifyOfValue): who
     * chose or flipped, the kind of effect, and the words. {@code sentence}
     * is the reader's sentence; {@code mark} the picture ("color", "coin").
     */
    public record Value(Player who, String sentence, String mark, String detail) {}

    /** The detail of a vote: each is a line of its own, above what the vote did. */
    public static final String VOTE = "vote";

    /** One finished report: rendered per reader. */
    static final class Report {
        final long key;
        final Player actor;
        final String source;
        final Kind kind;
        final Player subject;
        final int count;
        final List<Move> moves;
        final java.util.Map<Integer, String> where;
        final boolean shuffled;
        final int top;
        final int bottom;
        /** Cards drawn before a put-back (Brainstorm's three). */
        int drew;
        /**
         * Who made the choices: they are not told
         * what they just did. The target, for a discard the target chooses
         * (Mind Rot); otherwise the player who acted.
         */
        Player chooser;
        /** The cards each seat was shown while its effect resolved. */
        java.util.Map<Integer, java.util.Set<Integer>> shownTo = java.util.Map.of();
        /** The moved cards, by id, for their names. */
        final java.util.Map<Integer, Card> cards = new java.util.HashMap<>();
        /**
         * What Forge told each reader of choices and coin flips
         * while it resolved (or, outside a resolution, as it happened); a
         * reader is shown the ones another player made.
         */
        final java.util.Map<Player, List<Value>> values = new java.util.concurrent.ConcurrentHashMap<>();
        /** The ability the values came from, outside a resolution. */
        SpellAbility from;
        /** The zone looked at, for an empty look (made for one reader: render's {@code personal}). */
        String zone;
        /**
         * A look at a hand that had no cards (Duress on an empty
         * hand): there was nothing to choose, so the one who looked is told too.
         */
        boolean emptyHand;
        /**
         * A fizzle: the spell was a copy (it is "your copy of
         * Lightning Bolt"), and its targets were all gone from where they
         * were (else they were still there, no longer legal targets).
         */
        boolean copy;
        boolean gone;
        /**
         * A phasing report: the same effect
         * also left a "life can't change" static ability on the subject
         * (Teferi's Protection), as Forge has it.
         */
        boolean lifeHeld;
        /**
         * A fizzle that is a trigger its controller
         * could not pay for: the mana it cost ("{1}"); null for a fizzled spell.
         */
        String unpaid;
        /** The whole sentence of a CANT_PAY_YET report (and of a FOUND_NOTHING one). */
        String cantPay;
        /**
         * The spell whose target changed, and its new
         * target (a Card, a Player or a SpellAbility). A countered ability's report
         * reuses {@code retargeted} for that ability's card.
         */
        String retargeted;
        Object newTarget;
        /** A skip: the step or phase skipped ("combat"), or null for whole turns ({@code count}). */
        String skipped;
        /** The card whose effect it was (Time Stop's own exile is not "the spells"). */
        int hostId = -1;
        /** A kept trample split: each blocker's card id and damage, in Forge's order. */
        List<int[]> split;
        /** The damage that trampled over, and the attacker's whole damage. */
        int over;
        int damage;
        /**
         * The ante cards Forge
         * took out of this reader's deck before the game (one of each name):
         * never in the game, so drawn from the printing alone.
         */
        List<forge.item.PaperCard> ante;
        /**
         * (E11, HID-001) what each reader was told of the cards,
         * fixed the first time it is told (see {@link AsTold}).
         */
        final java.util.Map<Player, AsTold> asTold = new java.util.concurrent.ConcurrentHashMap<>();

        Report(long key, Player actor, String source, Kind kind, Player subject, int count, List<Move> moves,
                java.util.Map<Integer, String> where, boolean shuffled, int top, int bottom) {
            this.key = key;
            this.actor = actor;
            this.source = source;
            this.kind = kind;
            this.subject = subject;
            this.count = count;
            this.moves = moves;
            this.where = where;
            this.shuffled = shuffled;
            this.top = top;
            this.bottom = bottom;
        }
    }

    /**
     * (E11, HID-001) a report's cards and sentence as one reader
     * was told them. A report says what happened, and it happened once: read
     * again from the game at every board it would follow its cards into places
     * the reader can't see (a fizzled Bolt's Serra Angel, shuffled away and
     * tutored a turn later: "in Bob's hand"). So they are read once and kept.
     * Two things are still the game's now: {@code ids}, for the link to the card on
     * the reader's own board (an entry's card, or -1), and the place of a
     * fizzled spell that had not left the stack yet.
     */
    static final class AsTold {
        final JsonArray cards = new JsonArray();
        final List<Integer> ids = new ArrayList<>();
        /** The sentence, or null when only the values are this reader's news. */
        String said;
        /** A fizzled spell's card, while it is still on its way off the stack; else -1. */
        int leaving = -1;
    }

    public enum Kind { SEARCH, DIG, REVEAL_TOP, REORDER, SCRY, SURVEIL, PUT_BACK, LOOK_HAND, CHOOSE_DISCARD, DISCARD, MILL,
        /** A spell countered. */
        COUNTER,
        /** Cards out of a graveyard or exile (Raise Dead, Unearth, Bojuka Bog). */
        RETURN,
        /** Cards from the table or the stack back to a hand or into a library (Unsummon, Griptide). */
        BOUNCE,
        /** A card cycled (Forgotten Cave). */
        CYCLE,
        /** Choices and coin flips alone (Voice of All, Stitch in Time): told by their values. */
        CHOICE,
        /** A look at a hand or a library with no cards in it. */
        EMPTY_LOOK,
        /** A spell that did nothing: every target it had was gone (it fizzled). */
        FIZZLE,
        /** Permanents phased out (Teferi's Protection, Slip Out the Back). */
        PHASE,
        /**
         * An extra turn began (Time Warp): told at its
         * start to all but whoever played the card.
         */
        EXTRA_TURN,
        /** A player completed a dungeon: told to the other player. */
        DUNGEON,
        /**
         * An extra combat began (Aurelia, Relentless
         * Assault): told at its start to all but whoever played the card
         * (they know).
         */
        EXTRA_COMBAT,
        /**
         * A player restarted the game (Karn Liberated):
         * told to the other player only, with the card that did it.
         */
        RESTART,
        /**
         * A change-targets effect (Spellskite, Deflecting
         * Swat, Redirect) moved a spell's target: told to that spell's
         * controller only, never to the one who did it.
         */
        RETARGET,
        /**
         * An ability countered (Stifle on Prodigal
         * Pyromancer's ping): it has no card move, so it is told here, to the
         * ability's controller only, never to the one who countered it.
         */
        COUNTER_ABILITY,
        /**
         * A player's turn began and another player
         * controls them (Mindslaver): "Bob is playing your turn.", told to the
         * controlled player only, with the card that did it.
         */
        CONTROL,
        /**
         * The owner's choice: another player controls
         * this one while they search their library (Opposition Agent): "Bob
         * controls you while you search your library.", with the card that did
         * it, told to the searching player only, and gone when the search is
         * over, closed or not.
         */
        SEARCH_CONTROL,
        /**
         * And then what came of it: "Bob searched your
         * library for you and exiled Grizzly Bears." ("... and found
         * nothing."), told to the player whose library it was, until closed.
         */
        SEARCHED_FOR,
        /**
         * An end-the-turn effect resolved (Time Stop,
         * Sundial of the Infinite): "Bob ended the turn: the spells on the
         * stack were exiled.", told at once to every player but its
         * controller, the exiled stack as its cards.
         */
        END_TURN,
        /**
         * A skip effect resolved (a
         * turn skipped: Meditate; a step or phase: Fatespinner, Moment of
         * Silence): "Bob's Fatespinner: you skip your next combat.", "Bob's
         * Meditate: Bob skips their next turn." (the card by its name), told when the
         * effect resolves (Forge says nothing when the turn or step is later
         * skipped), to every player but its controller.
         */
        SKIP,
        /**
         * A card taken out of a player's hand by an effect another
         * player chooses for (Appetite for Brains, Castigate, Brain Maggot,
         * Kitesail Freebooter): "Alice exiled your Hill Giant.", told to the
         * hand's owner only, never to the one who chose.
         */
        HAND_EXILE,
        /**
         * (owner Q5c A) a blocked trampler could trample over and
         * its player kept the extra on the blockers (a changed split): "Bob
         * put all five on your Grizzly Bears; none trampled over.", told to
         * the defending player only, never to the one who chose.
         */
        TRAMPLE_KEPT,
        /**
         * The ante
         * cards Forge took out of a deck before the game (Contract from
         * Below): "Ante isn't played, so every copy of ... was taken out of
         * your deck.", the game's own report (no player did it), told to
         * that deck's owner only, once the opening hands are kept. Was the
         * last grey "GAME" notice.
         */
        ANTE,
        /**
         * The owner's choice (safety net A): a player's own
         * spell or ability was taken back because its cost can't be paid in
         * Proxic yet: "Proxic can't do this yet: exile the top ten cards of
         * your library. Nothing happened, and your {R} is back.", with the
         * card, told to that player alone (the other player is told nothing).
         */
        CANT_PAY_YET,
        /**
         * The owner's choice: a player's own card reached
         * outside the game and found nothing (Burning Wish, Research,
         * Mountain Mover, Wizened Arbiter): "Burning Wish found nothing: this
         * deck has no sideboard.", with the card, told to that player alone.
         */
        FOUND_NOTHING,
        /**
         * The owner's choice: a companion card in a deck with
         * no sideboard: "Lurrus of the Dream-Den can't be your companion: this
         * deck has no sideboard.", the game's own report as ANTE is, told to
         * that deck's owner alone once the opening hands are kept.
         */
        NO_COMPANION,
        /**
         * The owner's choice: a player chose a companion
         * before the opening hands: "Pat's companion is Lurrus of the
         * Dream-Den.", with the card (public in the command zone), told to
         * every other player once the opening hands are kept; the owner chose
         * it and is told nothing (no window for the one who did it).
         */
        COMPANION,
        /**
         * The owner's choice: a player put a sticker on
         * a permanent they own (name, size, ability or art): "Pat put a size
         * sticker on Aerialephant. It's now 5/4.", with the card (public on
         * the battlefield), told to every other player; the one who put it
         * gets none.
         */
        STICKER }

    final Game game;
    /** Shared with the reveals (Causes), so the page can tell which came last. */
    final java.util.concurrent.atomic.AtomicLong keys;

    // While one effect resolves (the game thread only).
    SpellAbility resolving;
    final List<Move> moves = new ArrayList<>();
    private final java.util.Set<Player> shuffled = new java.util.HashSet<>();
    final Shuffled mixed;
    private int scryTop = -1;
    private int scryBottom;
    private int surveilKept = -1;
    private int surveilAway;
    /** Who scried or surveilled: not always the one who acted, nor the spell's target (Thought Erasure). */
    private Player looked;
    /** The values Forge told each reader while this effect resolved. */
    private final java.util.Map<Player, List<Value>> values = new java.util.LinkedHashMap<>();
    /** The permanents this effect phased out, as Forge did it. */
    final List<Card> phasedOut = new ArrayList<>();

    /**
     * Kept trample splits made during a combat damage step, told
     * once the step is over (the blockers have died or not, so each picture
     * says where it went). The game thread only.
     */
    private final List<Report> trampleKept = new ArrayList<>();

    /** The latest report, for every reader (a choice's values merge into it). */
    private volatile Report latest;

    /**
     * Every report each reader has not closed:
     * they stay through the turn line, and a newer one gathers the older ones
     * into the same window.
     */
    final ReportBook<Player, Report> book = new ReportBook<>();

    /** A finished report, for every reader it tells. */
    void tell(Report report) {
        latest = report;
        book.add(report.key, null, report);
    }

    /**
     * The game restarted (Karn
     * Liberated): game 1's reports are forgotten for every reader, before the
     * RESTART report is made, so they never gather into its window.
     */
    public void forgetAll() {
        book.clear();
        turnReports.anteWaiting.clear();
        latest = null;
        reset();
        turnReports.forgetGifts();
    }

    /**
     * [reader] closed the report window, which showed
     * reports up to [upTo] (its newest stamp): they are gone for that reader,
     * and the ones every reader has closed are forgotten.
     */
    public void closed(Player reader, long upTo) {
        book.close(reader, upTo);
        book.prune(game.getRegisteredPlayers());
    }

    public final TargetWatch targetWatch = new TargetWatch(this);

    public final TurnReports turnReports = new TurnReports(this);

    public final ReportReader reportReader = new ReportReader(this);

    public ActionReports(Game game, java.util.concurrent.atomic.AtomicLong keys) {
        this.mixed = new Shuffled(game);
        this.game = game;
        this.keys = keys;
    }

    /**
     * The ability on top of the stack as last seen: a
     * restart (Karn Liberated) empties the stack before Forge says so, so
     * the card that did it is read from here.
     */
    SpellAbility lastTop;

    /** Forge's events, as it fires them (on the game thread). */
    public final class Listener {
        @com.google.common.eventbus.Subscribe
        public void on(forge.game.event.GameEvent event) {
            if (!game.getStack().isEmpty()) {
                SpellAbility top = game.getStack().peekAbility();
                if (top != null) {
                    lastTop = top;
                }
            }
            mixed.on(event);
            if (event instanceof forge.game.event.GameEventCardChangeZone moved) {
                reportReader.noteUnseen(moved);
                noteResolving();
                if (resolving != null && moved.from() != null && moved.to() != null) {
                    Card card = game.findById(moved.card().getId());
                    if (card != null) {
                        moves.add(new Move(card.getId(), card.getOwner(), moved.from().zoneType(), moved.to().zoneType(),
                                moved.card().isFaceDown()));
                    }
                }
                // A skip effect resolving puts its effect
                // card (a turn or step replacement) into the command zone.
                if (resolving != null && moved.card() != null && moved.to() != null
                        && moved.to().zoneType() == ZoneType.Command) {
                    Card effect = game.findById(moved.card().getId());
                    if (effect != null && Skips.of(effect) != null && !turnReports.skipEffects.contains(effect)) {
                        turnReports.skipEffects.add(effect);
                    }
                }
            } else if (event instanceof forge.game.event.GameEventShuffle shuffle) {
                noteResolving();
                Player who = playerOf(shuffle.player());
                if (who != null) {
                    shuffled.add(who);
                }
            } else if (event instanceof forge.game.event.GameEventCardPhased phased) {
                noteResolving();
                if (resolving != null && phased.phaseState() && phased.card() != null) {
                    Card card = game.findById(phased.card().getId());
                    if (card != null && !phasedOut.contains(card)) {
                        phasedOut.add(card);
                    }
                }
            } else if (event instanceof forge.game.event.GameEventScry scry) {
                noteResolving();
                scryTop = scry.toTop();
                scryBottom = scry.toBottom();
                looked = playerOf(scry.player());
            } else if (event instanceof forge.game.event.GameEventSurveil surveil) {
                noteResolving();
                surveilKept = surveil.toLibrary();
                surveilAway = surveil.toGraveyard();
                looked = playerOf(surveil.player());
            } else if (event instanceof forge.game.event.GameEventSpellResolved resolved) {
                // A change-targets effect: whose target moved.
                targetWatch.retargeted(Copies.resolved(game, resolved));
                // A spell that fizzled did nothing: that is its report. An
                // ability that did nothing has none: nobody searched or looked.
                if (!resolved.hasFizzled()) {
                    finish();
                } else if (!targetWatch.fizzled(resolved)) {
                    SpellAbility did = Copies.resolved(game, resolved);
                    if (did != null && !did.isSpell()) {
                        reset();
                    } else {
                        finish();
                    }
                }
                targetWatch.noteTargets();
                // What resolved now (after its report): its own
                // move off the stack follows, and starts nothing.
                justResolved = game.getStack().isEmpty() ? null : game.getStack().peekAbility();
                return;
            }
            // A damage step is over: its kept trample splits are told.
            if (event instanceof forge.game.event.GameEventTurnPhase step && !trampleKept.isEmpty()
                    && step.phase() != forge.game.phase.PhaseType.COMBAT_DAMAGE
                    && step.phase() != forge.game.phase.PhaseType.COMBAT_FIRST_STRIKE_DAMAGE) {
                tellTrampleKept();
            } else if (event instanceof forge.game.event.GameEventTurnBegan && !trampleKept.isEmpty()) {
                tellTrampleKept();
            }
            if (event instanceof forge.game.event.GameEventTurnPhase phase
                    && phase.phase() == forge.game.phase.PhaseType.COMBAT_BEGIN) {
                // A combat beginning after one already
                // this turn is an extra one: told now.
                turnReports.extraCombat();
            } else if (event instanceof forge.game.event.GameEventTurnBegan) {
                // A report is no longer cleared at the
                // turn line: Bob's Opt in Alice's end step stays until she
                // closes it (ReportBook). Only what was being gathered for an
                // effect still resolving is dropped.
                reset();
                // Unless it is an extra turn: that is told now.
                turnReports.extraTurn();
                // A turn another player plays (Mindslaver).
                turnReports.controlled();
            } else if (event instanceof forge.game.event.GameEventPlayerControl) {
                // Control that came once the turn began.
                turnReports.controlled();
                // Or for one search.
                turnReports.searchControlled(playerOf(((forge.game.event.GameEventPlayerControl) event).player()));
            }
            turnReports.noteDungeons();
            if (event instanceof forge.game.event.GameEventSpellAbilityCast
                    || event instanceof forge.game.event.GameEventCardChangeZone) {
                targetWatch.noteAims();
            }
            if (event instanceof forge.game.event.GameEventSpellAbilityCast) {
                targetWatch.noteTargets();
            }
        }
    }

    /**
     * [attacker] (trample) was blocked, could trample
     * over, and its player kept the extra on the blockers: [split] is what
     * was assigned (a null key the defender's share). Held until the damage
     * step is over, then told to [defending] only (tells).
     */
    public void trampleKept(Card attacker, Iterable<Card> blockers, Map<Card, Integer> split, Player defending,
            int damage) {
        Player actor = attacker.getController();
        if (actor == null || defending == null) {
            return;
        }
        List<Move> shown = new ArrayList<>();
        List<int[]> each = new ArrayList<>();
        shown.add(new Move(attacker.getId(), attacker.getOwner(), ZoneType.Battlefield, ZoneType.Battlefield,
                attacker.isFaceDown()));
        for (Card blocker : blockers) {
            shown.add(new Move(blocker.getId(), blocker.getOwner(), ZoneType.Battlefield, ZoneType.Battlefield,
                    blocker.isFaceDown()));
            each.add(new int[] {blocker.getId(), split.getOrDefault(blocker, 0)});
        }
        Report report = new Report(keys.incrementAndGet(), actor,
                attacker.isFaceDown() ? "a face-down card" : attacker.getName(), Kind.TRAMPLE_KEPT, defending,
                shown.size(), shown, new java.util.HashMap<>(), false, -1, 0);
        report.chooser = actor;
        report.split = each;
        report.over = split.getOrDefault(null, 0);
        report.damage = damage;
        report.cards.put(attacker.getId(), attacker);
        for (Card blocker : blockers) {
            report.cards.put(blocker.getId(), blocker);
        }
        trampleKept.add(report);
    }

    /** The damage step is over: each kept split told, its blockers' pictures where they went. */
    private void tellTrampleKept() {
        for (Report report : trampleKept) {
            for (int[] one : report.split) {
                String place = reportReader.whereIs(one[0]);
                if (place != null && !"battlefield".equals(place)) {
                    // Read after the effects since: what a shuffle mixed in is no longer known here.
                    report.where.put(one[0], ReportReader.inLibrary(place) ? "library" : place);
                }
            }
            tell(report);
        }
        trampleKept.clear();
    }

    void noteResolving() {
        if (resolving == null && game.getStack().isResolving() && !game.getStack().isEmpty()) {
            SpellAbility top = game.getStack().peekAbility();
            if (startsResolving(top, justResolved)) {
                resolving = top;
            }
        }
    }

    /**
     * (found in its real-click game) the entry that last said it
     * resolved (GameEventSpellResolved). Forge moves a spell's card off the
     * stack AFTER that event, with the stack still resolving and the spell
     * still its top entry (MagicStack#finishResolving: removeCardFromStack,
     * then remove(si)); that move must not start a new effect. It did: after
     * Stifle resolved, its own move to the graveyard set `resolving` back to
     * Stifle, the next permanent spell's move onto the battlefield was
     * gathered under it, and that spell was reported countered ("Pat
     * countered your Wingshield Agent.").
     */
    private SpellAbility justResolved;

    /** Whether [top] (the stack's top while it resolves) starts a new effect: not the one that just resolved. */
    static <S> boolean startsResolving(S top, S justResolved) {
        return top != null && top != justResolved;
    }

    /**
     * (test 3) Forge showed a card to a player while an
     * effect resolved (Causes#revealed): that effect's report is never quiet.
     */
    private volatile boolean revealedHere;

    /** Causes#revealed -- a reveal or a look, now. Counted only while the stack resolves. */
    void revealedNow(int seat, List<Integer> cardIds) {
        if (game.getStack().isResolving()) {
            noteResolving();
            revealedHere = true;
            shownHere.computeIfAbsent(seat, k -> new java.util.HashSet<>()).addAll(cardIds);
        }
    }

    /** The cards each seat was shown while this effect resolved: its report may name them to it. */
    private final java.util.Map<Integer, java.util.Set<Integer>> shownHere = new java.util.HashMap<>();

    void reset() {
        resolving = null;
        revealedHere = false;
        shownHere.clear();
        moves.clear();
        shuffled.clear();
        mixed.clear();
        scryTop = -1;
        scryBottom = 0;
        surveilKept = -1;
        surveilAway = 0;
        looked = null;
        values.clear();
        phasedOut.clear();
        turnReports.skipEffects.clear();
        for (TurnReports.SearchedFor each : turnReports.searches) {
            turnReports.endSearch(each);
        }
        turnReports.searches.clear();
    }

    private Player playerOf(forge.game.player.PlayerView view) {
        for (Player each : game.getRegisteredPlayers()) {
            if (each.getView().equals(view)) {
                return each;
            }
        }
        return null;
    }

    /** The effect resolved: what kind of action was it, and is it one to tell? */
    private void finish() {
        noteResolving();
        try {
            SpellAbility sa = resolving;
            if (sa == null || sa.getHostCard() == null || sa.getActivatingPlayer() == null) {
                return;
            }
            noteExtraTurns(sa);
            turnReports.noteExtraCombats(sa);
            turnReports.noteControls(sa);
            Report report = build(sa);
            // Each search another player controlled: its own words, once.
            for (Report each : turnReports.searchedFor(sa)) {
                each.shownTo = new java.util.HashMap<>(shownHere);
                tell(each);
            }
            // The owner's choice: no window for what the
            // animation already showed: the arrow pointed at the card, it
            // landed in sight, nothing was hidden. The play log keeps its line
            // (MoveLines#moved, which never reads these reports).
            if (report != null && values.isEmpty() && quiet(report, sa)) {
                report = null;
            }
            // A skip effect: told now, as it resolves
            // (with the choices that made it, when it is nothing else).
            Report skip = turnReports.skipped(sa);
            if (skip != null) {
                if (report == null) {
                    report = skip;
                } else {
                    tell(skip);
                }
            }
            // The choices and flips Forge told while it resolved
            // ride with its report, or are the report (Voice of All).
            if (!values.isEmpty()) {
                Report told = report != null ? report : choiceReport(sa);
                values.forEach((reader, list) -> told.values.put(reader, List.copyOf(list)));
                report = told;
            }
            if (report != null) {
                report.shownTo = new java.util.HashMap<>(shownHere);
                tell(report);
            }
        } finally {
            reset();
        }
    }

    /**
     * The owner's choice: the kinds
     * whose window goes when the animation told the whole story. CONTROL is
     * here too, but Kind.CONTROL is Mindslaver's "Bob is
     * playing your turn.": told as the turn begins, outside any
     * resolution and with no card moved, so test 1 never holds for it and
     * its window always stays. Act of Treason (Forge's GainControl) has no
     * report at all (kindOf).
     */
    static boolean mayBeQuiet(Kind kind) {
        return kind == Kind.BOUNCE || kind == Kind.RETURN || kind == Kind.COUNTER || kind == Kind.CONTROL;
    }

    static boolean landsInSight(ZoneType to, boolean faceDown) {
        return !faceDown && (to == ZoneType.Hand || to == ZoneType.Graveyard || to == ZoneType.Battlefield
                || to == ZoneType.Exile);
    }

    /**
     * Whether [report], made as [root] resolved, says
     * nothing the table did not already show, so it gets no window. All five
     * of the spec's tests, read from Forge's state for the resolving effect
     * (never from words):
     *  1. the cause was visible: [root] was on the stack and every card the
     *     report shows was among its targets (its arrow) -- a spell the
     *     counter aimed at counts by its card;
     *  2. each landed in sight: a hand, a graveyard, exile face up or the
     *     battlefield; not a library, not face down;
     *  3. nothing hidden: no card shown or looked at while it resolved
     *     (Causes#revealed), no shuffle, no scry or surveil, no choice told
     *     (the caller's `values`), and no other card moved out of a hidden
     *     zone but a draw;
     *  4. one visible result: every card shown went to the same place, and
     *     nothing else moved but a draw and the source itself;
     *  5. not a non-event: a fizzle is its own path (fizzled) and never here.
     */
    private boolean quiet(Report report, SpellAbility root) {
        if (!mayBeQuiet(report.kind) || report.moves.isEmpty()) {
            return false;
        }
        // 3. Nothing hidden.
        if (revealedHere || !shuffled.isEmpty() || scryTop >= 0 || surveilKept >= 0) {
            return false;
        }
        // 1. The arrow: every card shown was a target of the effect on the stack.
        java.util.Set<Integer> aimed = new java.util.HashSet<>();
        List<Object> targets = new ArrayList<>(targetWatch.aimedAt.getOrDefault(root, List.of()));
        targets.addAll(TargetWatch.targetsNow(root));
        for (Object target : targets) {
            if (target instanceof Card card) {
                aimed.add(card.getId());
            } else if (target instanceof SpellAbility spell && spell.getHostCard() != null) {
                aimed.add(spell.getHostCard().getId());
            }
        }
        java.util.Set<Integer> shown = new java.util.HashSet<>();
        ZoneType landed = null;
        for (Move move : report.moves) {
            if (!aimed.contains(move.cardId())) {
                return false;
            }
            // 2. Landed in sight, face up then and now.
            Card now = game.findById(move.cardId());
            if (!landsInSight(move.to(), move.faceDown() || (now != null && now.isFaceDown()))) {
                return false;
            }
            // 4. One place for all of them.
            if (landed != null && landed != move.to()) {
                return false;
            }
            landed = move.to();
            shown.add(move.cardId());
        }
        // 3 and 4. Nothing else moved, but a draw (Repulse) and the source itself.
        boolean draws = false;
        for (SpellAbility part = root; part != null; part = part.getSubAbility()) {
            draws |= part.getApi() == ApiType.Draw;
        }
        int host = root.getHostCard() == null ? -1 : root.getHostCard().getId();
        for (Move move : moves) {
            boolean drew = draws && move.from() == ZoneType.Library && move.to() == ZoneType.Hand;
            if (!shown.contains(move.cardId()) && move.cardId() != host && !drew) {
                return false;
            }
        }
        return true;
    }

    private Report build(SpellAbility root) {
        // A scry or a surveil is told of the one who did it.
        Player activator = looked != null ? looked : root.getActivatingPlayer();
        Card host = root.getHostCard();
        List<SpellAbility> chain = new ArrayList<>();
        for (SpellAbility each = root; each != null; each = each.getSubAbility()) {
            chain.add(each);
        }
        Kind kind = null;
        SpellAbility which = null;
        for (SpellAbility each : chain) {
            Kind found = WhoChooses.kindOf(each);
            if (found != null) {
                kind = found;
                which = each;
                break;
            }
        }
        if (scryTop >= 0) {
            kind = Kind.SCRY;
        } else if (surveilKept >= 0) {
            kind = Kind.SURVEIL;
        }
        // A search is told of the one who made it, not of whose spell it was (Path to Exile).
        Player actor = kind == Kind.SEARCH && which != null ? WhoChooses.searcherOf(which, activator) : activator;
        if (kind == null && !phasedOut.isEmpty()) {
            return turnReports.phased(root, actor, host);
        }
        if (kind == null && root.isCycling()) {
            // The cycled card went to the graveyard as the cost,
            // before this resolved: it is the card the report shows. What was
            // drawn is never named ("drew a card").
            return cycled(root, actor, host);
        }
        if (kind == null) {
            return null;
        }
        Player subject = looked != null ? looked : WhoChooses.subjectOf(which == null ? root : which, actor);
        List<Move> mine = reportReader.relevant(kind, subject, host);
        // A counter or a return is about whose
        // cards they were (Counterspell on your spell; Reanimate on theirs).
        if (kind == Kind.COUNTER || kind == Kind.RETURN) {
            if (mine.isEmpty()) {
                return null;
            }
            subject = mine.get(0).owner();
        }
        // A bounce is about the player it happened to: the owner
        // of a card the actor sent back that was not the actor's own.
        if (kind == Kind.BOUNCE) {
            if (mine.isEmpty()) {
                return null;
            }
            subject = mine.stream().map(Move::owner).filter(owner -> owner != actor).findFirst().orElse(actor);
        }
        // About the player whose hand it was: another's card the
        // actor chose; nothing taken from another's hand, no report.
        if (kind == Kind.HAND_EXILE) {
            mine = mine.stream().filter(move -> move.owner() != actor).toList();
            if (mine.isEmpty()) {
                return null;
            }
            subject = mine.get(0).owner();
        }
        // Nothing was exiled with it (Sundial of the
        // Infinite's ability on an empty stack): the card that did it, as it is.
        if (kind == Kind.END_TURN && mine.isEmpty()) {
            Card now = game.findById(host.getId());
            Card card = now != null ? now : host;
            ZoneType zone = card.getZone() == null ? ZoneType.Battlefield : card.getZone().getZoneType();
            Report report = new Report(keys.incrementAndGet(), actor, host.getName(), kind, actor, 0,
                    List.of(new Move(card.getId(), card.getOwner(), zone, zone, card.isFaceDown())),
                    new java.util.HashMap<>(), false, -1, 0);
            report.chooser = actor;
            report.cards.put(card.getId(), card);
            return report;
        }
        if (mine.isEmpty() && (kind == Kind.SEARCH || kind == Kind.DISCARD || kind == Kind.CHOOSE_DISCARD
                || kind == Kind.MILL || kind == Kind.PUT_BACK || kind == Kind.DIG || kind == Kind.REVEAL_TOP)) {
            // Searched and found nothing, or nothing moved: say the look.
            if (kind != Kind.SEARCH && kind != Kind.CHOOSE_DISCARD) {
                return null;
            }
            // A search they "may" make and did not is no search.
            if (kind == Kind.SEARCH && which != null && which.hasParam("Optional") && !shuffled.contains(subject)) {
                return null;
            }
        }
        int count = switch (kind) {
            case DIG, REVEAL_TOP -> WhoChooses.amount(which, "DigNum", mine.size());
            case REORDER -> WhoChooses.amount(which, "NumCards", 0);
            case SCRY -> scryTop + scryBottom;
            case SURVEIL -> surveilKept + surveilAway;
            default -> mine.size();
        };
        java.util.Map<Integer, String> where = new java.util.HashMap<>();
        // Put back where the ability puts them.
        String putBack = kind == Kind.PUT_BACK ? WhoChooses.putBackPlace(which, chain) : null;
        for (Move move : mine) {
            // Put back together: each is "on top" (or "on the bottom", or
            // shuffled in), wherever in the pile, as the ability says.
            String place = kind == Kind.PUT_BACK ? putBack
                    : drawnAgain(move) ? shuffled.contains(move.owner()) ? "shuffled" : "library"
                    : reportReader.whereIs(move.cardId(), mine);
            where.put(move.cardId(), ReportReader.lastSeen(kind, move.to(), place));
        }
        int drew = 0;
        if (kind == Kind.PUT_BACK) {
            for (SpellAbility each : chain) {
                if (each.getApi() == ApiType.Draw) {
                    drew += WhoChooses.amount(each, "NumCards", 1);
                }
            }
        }
        Report report = new Report(keys.incrementAndGet(), actor, host.getName(), kind, subject, count,
                List.copyOf(mine), where, shuffled.contains(subject), scryTop, scryBottom);
        report.drew = drew;
        report.hostId = host.getId();
        report.chooser = kind == Kind.DISCARD ? subject : actor;
        report.emptyHand = (kind == Kind.CHOOSE_DISCARD || kind == Kind.LOOK_HAND) && mine.isEmpty()
                && subject != null && subject.getCardsIn(ZoneType.Hand).isEmpty();
        for (Move move : mine) {
            Card card = game.findById(move.cardId());
            if (card != null) {
                report.cards.put(move.cardId(), card);
            }
        }
        return report;
    }

    /** Put into a library, and out of it again before the effect ended (Gaea's Blessing's own draw): nobody was shown that. */
    private boolean drawnAgain(Move into) {
        return into.to() == ZoneType.Library && moves.stream().skip(moves.indexOf(into) + 1L)
                .anyMatch(later -> later.cardId() == into.cardId() && later.from() == ZoneType.Library
                        && later.to() == ZoneType.Hand);
    }

    /** "Bob cycled Forgotten Cave and drew a card.": the cycled card, now in its graveyard. */
    private Report cycled(SpellAbility root, Player actor, Card host) {
        List<Move> one = List.of(new Move(host.getId(), host.getOwner(), ZoneType.Hand, ZoneType.Graveyard));
        java.util.Map<Integer, String> where = new java.util.HashMap<>();
        where.put(host.getId(), reportReader.whereIs(host.getId()));
        int drew = 0;
        for (SpellAbility each = root; each != null; each = each.getSubAbility()) {
            if (each.getApi() == ApiType.Draw) {
                drew += WhoChooses.amount(each, "NumCards", 1);
            }
        }
        Report report = new Report(keys.incrementAndGet(), actor, host.getName(), Kind.CYCLE, actor, 1, one, where,
                false, -1, 0);
        report.drew = drew;
        report.chooser = actor;
        report.cards.put(host.getId(), host);
        return report;
    }

    private void noteExtraTurns(SpellAbility root) {
        for (SpellAbility each = root; each != null; each = each.getSubAbility()) {
            if (each.getApi() != ApiType.AddTurn) {
                continue;
            }
            int turns = WhoChooses.amount(each, "NumTurns", 1);
            List<Player> who;
            try {
                who = new ArrayList<>(AbilityUtils.getDefinedPlayers(root.getHostCard(),
                        each.getParamOrDefault("Defined", "You"), each));
            } catch (RuntimeException e) {
                who = List.of(root.getActivatingPlayer());
            }
            for (Player player : who) {
                for (int i = 0; i < Math.max(1, turns); i++) {
                    turnReports.extraTurnsFrom.computeIfAbsent(player, p -> new java.util.ArrayDeque<>())
                            .addLast(new TurnReports.Gift(root.getHostCard(), root.getActivatingPlayer()));
                }
            }
        }
    }

    /** Did this ability bring its card somewhere: a spell, or a replacement as it entered? */
    public static boolean arrives(SpellAbility sa) {
        return sa != null && (sa.isSpell() || sa.isReplacementAbility());
    }

    /** A report made of choices and flips alone, shown with the card that made them. */
    private Report choiceReport(SpellAbility sa) {
        Card host = sa.getHostCard();
        Player actor = sa.getActivatingPlayer();
        List<Move> shown = new ArrayList<>();
        java.util.Map<Integer, String> where = new java.util.HashMap<>();
        if (host != null && host.getZone() != null && !host.isFaceDown()) {
            String place = reportReader.whereIs(host.getId());
            // Only where everyone sees it (Voice of All on the battlefield).
            if (ReportReader.publicZone(place)) {
                shown.add(new Move(host.getId(), host.getOwner(), ZoneType.Stack, host.getZone().getZoneType()));
                // A spell still resolving is on its way off the stack: no "-> stack" under it.
                // And only a card that really arrived gets "-> place": a
                // spell, or a replacement as it entered (Voice of All). An ability of a
                // card already on the table (a land, a creature) is not an arrival.
                if (arrives(sa) && !"stack".equals(place)) {
                    where.put(host.getId(), place);
                }
            }
        }
        Report report = new Report(keys.incrementAndGet(), actor, host == null ? "" : host.getName(), Kind.CHOICE,
                actor, shown.size(), shown, where, false, -1, 0);
        report.chooser = actor;
        report.from = sa;
        if (host != null && !shown.isEmpty()) {
            report.cards.put(host.getId(), host);
        }
        return report;
    }

    /**
     * Forge told [reader] a value (MatchController#notifyOfValue):
     * a colour chosen, a coin flipped, a card named. While an effect resolves
     * it rides with that effect's report; outside one (a land's "as it
     * enters, choose a color") it is the report at once. A die is not told
     * here: it tumbles in its own window.
     */
    public void valueTold(Player reader, SpellAbility sa, Value value) {
        if (reader == null || sa == null || value == null) {
            return;
        }
        noteResolving();
        if (resolving != null) {
            values.computeIfAbsent(reader, k -> new ArrayList<>()).add(value);
            return;
        }
        Report now = latest;
        if (now == null || now.kind != Kind.CHOICE || now.from != sa) {
            now = choiceReport(sa);
            tell(now);
        }
        now.values.merge(reader, List.of(value), (a, b) -> {
            List<Value> both = new ArrayList<>(a);
            both.addAll(b);
            return List.copyOf(both);
        });
    }

    /**
     * The owner's choice: [sa], a trigger with a mana cost, was not
     * played: its controller could not pay [cost]. The fizzle window, told
     * to both players (0079's precedent): "Bob's Lightning Rift did nothing:
     * they couldn't pay {1}." / "Your Lightning Rift did nothing: you
     * couldn't pay {1}.", with the card where it is.
     */
    public void unpaid(SpellAbility sa, String cost) {
        if (sa == null || sa.getHostCard() == null || sa.getActivatingPlayer() == null) {
            return;
        }
        Card host = sa.getHostCard();
        Card now = game.findById(host.getId());
        Card card = now != null ? now : host;
        ZoneType zone = card.getZone() == null ? ZoneType.Battlefield : card.getZone().getZoneType();
        List<Move> shown = new ArrayList<>();
        shown.add(new Move(card.getId(), card.getOwner(), zone, zone, card.isFaceDown()));
        String source = card.isFaceDown() ? "a face-down card" : card.getName();
        Report report = new Report(keys.incrementAndGet(), sa.getActivatingPlayer(), source, Kind.FIZZLE,
                sa.getActivatingPlayer(), shown.size(), shown, new java.util.HashMap<>(), false, -1, 0);
        report.chooser = sa.getActivatingPlayer();
        report.unpaid = cost;
        report.cards.put(card.getId(), card);
        tell(report);
    }

    /**
     * The owner's choice: [owner] put a sticker on
     * [target]: a report for each other player alone (ReportBook's onlyFor,
     * as the companion's), the card as it is on the table, the sentence
     * [said]. Art stickers too: they change nothing but count as stickers.
     */
    public void stickerPut(Player owner, Card target, String said) {
        for (Player reader : game.getRegisteredPlayers()) {
            if (reader == owner) {
                continue;
            }
            List<Move> shown = new ArrayList<>();
            ZoneType zone = target.getZone() == null ? ZoneType.Battlefield : target.getZone().getZoneType();
            shown.add(new Move(target.getId(), target.getOwner(), zone, zone, target.isFaceDown()));
            // A face-down permanent is never named (HID-001): its back is shown.
            Report report = new Report(keys.incrementAndGet(), owner,
                    target.isFaceDown() ? "A face-down permanent" : target.getName(), Kind.STICKER, owner, 0,
                    shown, new java.util.HashMap<>(), false, -1, 0);
            report.chooser = owner;
            report.cantPay = said;
            report.cards.put(target.getId(), target);
            book.add(report.key, reader, report);
        }
    }

    private static final java.util.regex.Pattern CARD_ID = java.util.regex.Pattern.compile("card:\\d+");

    /** Every part of a report card that names another card by its id, dropped. */
    public static void withoutCardIds(JsonObject entry) {
        for (String key : new ArrayList<>(entry.keySet())) {
            if (CARD_ID.matcher(entry.get(key).toString()).find()) {
                entry.remove(key);
            }
        }
    }

    /**
     * The owner's choice: [reader]'s own [source] reached
     * outside the game and found nothing there: a report for that reader
     * alone (ReportBook's onlyFor, as a cost taken back is told), the card where
     * it is now, its sentence [said]. The other player is told nothing.
     */
    public void foundNothing(Player reader, Card source, String said) {
        if (reader == null || said == null) {
            return;
        }
        List<Move> shown = new ArrayList<>();
        String name = "";
        if (source != null) {
            ZoneType zone = source.getZone() == null ? ZoneType.Stack : source.getZone().getZoneType();
            shown.add(new Move(source.getId(), source.getOwner(), zone, zone, source.isFaceDown()));
            name = source.isFaceDown() ? "a face-down card" : source.getName();
        }
        Report report = new Report(keys.incrementAndGet(), reader, name, Kind.FOUND_NOTHING, reader, 0, shown,
                new java.util.HashMap<>(), false, -1, 0);
        report.chooser = reader;
        report.cantPay = said;
        if (source != null) {
            report.cards.put(source.getId(), source);
        }
        book.add(report.key, reader, report);
    }

    /**
     * Forge showed [reader] a hand or a library with no cards in
     * it ("There are no cards in Bob's hand."): a report for that reader
     * alone, "You looked at Bob's hand. It has no cards." -- whoever made
     * the look, as its source is the effect resolving (Duress).
     */
    public void emptyLook(Player reader, Player owner, ZoneType zone) {
        if (reader == null || owner == null || zone == null) {
            return;
        }
        SpellAbility sa = game.getStack().isResolving() && !game.getStack().isEmpty()
                ? game.getStack().peekAbility() : null;
        Player actor = sa != null && sa.getActivatingPlayer() != null ? sa.getActivatingPlayer() : reader;
        String source = sa != null && sa.getHostCard() != null
                ? (sa.getHostCard().isFaceDown() ? "a face-down card" : sa.getHostCard().getName()) : "";
        Report report = new Report(keys.incrementAndGet(), actor, source, Kind.EMPTY_LOOK, owner, 0, List.of(),
                new java.util.HashMap<>(), false, -1, 0);
        report.chooser = actor;
        // Our own zone words, never Forge's translated name.
        report.zone = ReportWords.zoneWords(zone);
        // Made for this reader alone (ReportBook's onlyFor).
        book.add(report.key, reader, report);
    }

    /**
     * The owner's choice (safety net A): [reader]'s own spell
     * or ability from [source] was taken back: a report for that reader
     * alone (ReportBook's onlyFor, as an empty look), the card where it is
     * now, its sentence [said]. The other player is told nothing.
     */
    public void cantPayYet(Player reader, Card source, String said) {
        if (reader == null || said == null) {
            return;
        }
        List<Move> shown = new ArrayList<>();
        String name = "";
        if (source != null) {
            ZoneType zone = source.getZone() == null ? ZoneType.Hand : source.getZone().getZoneType();
            shown.add(new Move(source.getId(), source.getOwner(), zone, zone, source.isFaceDown()));
            name = source.isFaceDown() ? "a face-down card" : source.getName();
        }
        Report report = new Report(keys.incrementAndGet(), reader, name, Kind.CANT_PAY_YET, reader, 0, shown,
                new java.util.HashMap<>(), false, -1, 0);
        report.chooser = reader;
        report.cantPay = said;
        if (source != null) {
            report.cards.put(source.getId(), source);
        }
        book.add(report.key, reader, report);
    }

}
