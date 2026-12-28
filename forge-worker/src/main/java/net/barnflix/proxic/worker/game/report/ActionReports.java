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
import net.barnflix.proxic.worker.game.ask.ActionWords;
import net.barnflix.proxic.worker.game.view.ViewerSnapshot;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Phase 9 Amendment 12 (owner 2026-11-03) -- who did it, and what they did.
 *
 * When a spell or ability searches a library, looks at or reveals its top
 * cards, reorders it, scries, surveils, puts cards from a hand on top,
 * looks at a hand, makes a player discard, or mills, BOTH players get one
 * sentence naming the player who acted, in the reader's words ("Pat
 * searched their library, putting a card into their hand." / "You searched
 * your library, putting Goblin Matron into your hand." -- spec 0113's
 * wording), and the cards it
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

    /** One card the effect moved; face down as it left (spec 0075: a bounced morph stays a back). */
    record Move(int cardId, Player owner, ZoneType from, ZoneType to, boolean faceDown) {
        Move(int cardId, Player owner, ZoneType from, ZoneType to) {
            this(cardId, owner, from, to, false);
        }
    }

    /**
     * Spec 0075 -- one value Forge told a reader (its notifyOfValue): who
     * chose or flipped, the kind of effect, and the words. {@code sentence}
     * is the reader's sentence; {@code mark} the picture ("color", "coin").
     */
    public record Value(Player who, String sentence, String mark, String detail) {}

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
         * Amendment 13 (item 7) -- who made the choices: they are not told
         * what they just did. The target, for a discard the target chooses
         * (Mind Rot); otherwise the player who acted.
         */
        Player chooser;
        /** The moved cards, by id, for their names. */
        final java.util.Map<Integer, Card> cards = new java.util.HashMap<>();
        /**
         * Spec 0075 -- what Forge told each reader of choices and coin flips
         * while it resolved (or, outside a resolution, as it happened); a
         * reader is shown the ones another player made.
         */
        final java.util.Map<Player, List<Value>> values = new java.util.concurrent.ConcurrentHashMap<>();
        /** Spec 0075 -- the ability the values came from, outside a resolution. */
        SpellAbility from;
        /** Spec 0075 -- the zone looked at, for an empty look (made for one reader: render's {@code personal}). */
        String zone;
        /**
         * Spec 0075 -- a look at a hand that had no cards (Duress on an empty
         * hand): there was nothing to choose, so the one who looked is told too.
         */
        boolean emptyHand;
        /**
         * Spec 0079 -- a fizzle: the spell was a copy (it is "your copy of
         * Lightning Bolt"), and its targets were all gone from where they
         * were (else they were still there, no longer legal targets).
         */
        boolean copy;
        boolean gone;
        /**
         * Spec 0080 (owner, on approval) -- a phasing report: the same effect
         * also left a "life can't change" static ability on the subject
         * (Teferi's Protection), as Forge has it.
         */
        boolean lifeHeld;
        /**
         * Spec 0097, item 3 -- a fizzle that is a trigger its controller
         * could not pay for: the mana it cost ("{1}"); null for a fizzled spell.
         */
        String unpaid;
        /** Spec 0208 -- the whole sentence of a CANT_PAY_YET report (spec 0214: and of a FOUND_NOTHING one). */
        String cantPay;
        /**
         * Spec 0100, item 8 -- the spell whose target changed, and its new
         * target (a Card, a Player or a SpellAbility). Spec 0101, item 2
         * reuses {@code retargeted} for the countered ability's card.
         */
        String retargeted;
        Object newTarget;
        /** Spec 0102, item 3 -- a skip: the step or phase skipped ("combat"), or null for whole turns ({@code count}). */
        String skipped;
        /** Spec 0102, item 3 -- the card whose effect it was (Time Stop's own exile is not "the spells"). */
        int hostId = -1;
        /** Spec 0107 -- a kept trample split: each blocker's card id and damage, in Forge's order. */
        List<int[]> split;
        /** Spec 0107 -- the damage that trampled over, and the attacker's whole damage. */
        int over;
        int damage;
        /**
         * Spec 0124 (A5, owner Q3 "Report window") -- the ante cards Forge
         * took out of this reader's deck before the game (one of each name):
         * never in the game, so drawn from the printing alone.
         */
        List<forge.item.PaperCard> ante;
        /**
         * Spec 0236 (E11, HID-001) -- what each reader was told of the cards,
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
     * Spec 0236 (E11, HID-001) -- a report's cards and sentence as one reader
     * was told them. A report says what happened, and it happened once: read
     * again from the game at every board it would follow its cards into places
     * the reader can't see (a fizzled Bolt's Serra Angel, shuffled away and
     * tutored a turn later: "in Bob's hand"). So they are read once and kept.
     * Two things are still the game's now: {@code ids}, for the link to the card on
     * the reader's own board (an entry's card, or -1), and the place of a
     * fizzled spell that had not left the stack yet.
     */
    private static final class AsTold {
        final JsonArray cards = new JsonArray();
        final List<Integer> ids = new ArrayList<>();
        /** The sentence, or null when only the values are this reader's news. */
        String said;
        /** A fizzled spell's card, while it is still on its way off the stack; else -1. */
        int leaving = -1;
    }

    public enum Kind { SEARCH, DIG, REVEAL_TOP, REORDER, SCRY, SURVEIL, PUT_BACK, LOOK_HAND, CHOOSE_DISCARD, DISCARD, MILL,
        /** Spec 0074, Amendment 1 -- a spell countered. */
        COUNTER,
        /** Spec 0074, Amendment 1 -- cards out of a graveyard or exile (Raise Dead, Unearth, Bojuka Bog). */
        RETURN,
        /** Spec 0075 -- cards from the table or the stack back to a hand or into a library (Unsummon, Griptide). */
        BOUNCE,
        /** Spec 0075 -- a card cycled (Forgotten Cave). */
        CYCLE,
        /** Spec 0075 -- choices and coin flips alone (Voice of All, Stitch in Time): told by their values. */
        CHOICE,
        /** Spec 0075 -- a look at a hand or a library with no cards in it. */
        EMPTY_LOOK,
        /** Spec 0079 -- a spell that did nothing: every target it had was gone (it fizzled). */
        FIZZLE,
        /** Spec 0080 -- permanents phased out (Teferi's Protection, Slip Out the Back). */
        PHASE,
        /**
         * Spec 0086 (10 B) -- an extra turn began (Time Warp): told at its
         * start to all but whoever played the card (0086 Amendment 4).
         */
        EXTRA_TURN,
        /** Spec 0086 (8) -- a player completed a dungeon: told to the other player. */
        DUNGEON,
        /**
         * Spec 0089 (Q3 A) -- an extra combat began (Aurelia, Relentless
         * Assault): told at its start to all but whoever played the card
         * (0089 Amendment 1).
         */
        EXTRA_COMBAT,
        /**
         * Spec 0097, item 4 -- a player restarted the game (Karn Liberated):
         * told to the other player only, with the card that did it.
         */
        RESTART,
        /**
         * Spec 0100, item 8 -- a change-targets effect (Spellskite, Deflecting
         * Swat, Redirect) moved a spell's target: told to that spell's
         * controller only, never to the one who did it.
         */
        RETARGET,
        /**
         * Spec 0101, item 2 -- an ability countered (Stifle on Prodigal
         * Pyromancer's ping): it has no card move, so it is told here, to the
         * ability's controller only, never to the one who countered it.
         */
        COUNTER_ABILITY,
        /**
         * Spec 0102, item 2 -- a player's turn began and another player
         * controls them (Mindslaver): "Bob is playing your turn.", told to the
         * controlled player only, with the card that did it.
         */
        CONTROL,
        /**
         * Spec 0242 (Phase 12 Decision 105 S9 B) -- another player controls
         * this one while they search their library (Opposition Agent): "Bob
         * controls you while you search your library.", with the card that did
         * it, told to the searching player only, and gone when the search is
         * over, closed or not.
         */
        SEARCH_CONTROL,
        /**
         * Spec 0242 (S9 B) -- and then what came of it: "Bob searched your
         * library for you and exiled Grizzly Bears." ("... and found
         * nothing."), told to the player whose library it was, until closed.
         */
        SEARCHED_FOR,
        /**
         * Spec 0102, item 3 -- an end-the-turn effect resolved (Time Stop,
         * Sundial of the Infinite): "Bob ended the turn: the spells on the
         * stack were exiled.", told at once to every player but its
         * controller, the exiled stack as its cards.
         */
        END_TURN,
        /**
         * Spec 0102, item 3 (owner, Decided 2) -- a skip effect resolved (a
         * turn skipped: Meditate; a step or phase: Fatespinner, Moment of
         * Silence): "Bob's Fatespinner: you skip your next combat.", "Bob's
         * Meditate: Bob skips their next turn." (the card by its name, spec
         * 0113 W1-156), told when the
         * effect resolves (Forge says nothing when the turn or step is later
         * skipped), to every player but its controller.
         */
        SKIP,
        /**
         * Spec 0104 -- a card taken out of a player's hand by an effect another
         * player chooses for (Appetite for Brains, Castigate, Brain Maggot,
         * Kitesail Freebooter): "Alice exiled your Hill Giant.", told to the
         * hand's owner only, never to the one who chose.
         */
        HAND_EXILE,
        /**
         * Spec 0107 (owner Q5c A) -- a blocked trampler could trample over and
         * its player kept the extra on the blockers (a changed split): "Bob
         * put all five on your Grizzly Bears; none trampled over.", told to
         * the defending player only, never to the one who chose.
         */
        TRAMPLE_KEPT,
        /**
         * Spec 0124 (A5, owner 2026-11-27, Q3 "Report window") -- the ante
         * cards Forge took out of a deck before the game (Contract from
         * Below): "Ante isn't played, so every copy of ... was taken out of
         * your deck.", the game's own report (no player did it), told to
         * that deck's owner only, once the opening hands are kept. Was the
         * last grey "GAME" notice.
         */
        ANTE,
        /**
         * Spec 0208 (Phase 12 Decision 81, safety net A) -- a player's own
         * spell or ability was taken back because its cost can't be paid in
         * Proxic yet: "Proxic can't do this yet: exile the top ten cards of
         * your library. Nothing happened, and your {R} is back.", with the
         * card, told to that player alone (the other player is told nothing).
         */
        CANT_PAY_YET,
        /**
         * Spec 0214 (Phase 12 Decision 88) -- a player's own card reached
         * outside the game and found nothing (Burning Wish, Research,
         * Mountain Mover, Wizened Arbiter): "Burning Wish found nothing: this
         * deck has no sideboard.", with the card, told to that player alone.
         */
        FOUND_NOTHING,
        /**
         * Spec 0214 (Phase 12 Decision 88) -- a companion card in a deck with
         * no sideboard: "Lurrus of the Dream-Den can't be your companion: this
         * deck has no sideboard.", the game's own report as ANTE is, told to
         * that deck's owner alone once the opening hands are kept.
         */
        NO_COMPANION,
        /**
         * Spec 0215 (Phase 12 Decision 90, S2) -- a player chose a companion
         * before the opening hands: "Pat's companion is Lurrus of the
         * Dream-Den.", with the card (public in the command zone), told to
         * every other player once the opening hands are kept; the owner chose
         * it and is told nothing (no window for the one who did it).
         */
        COMPANION,
        /**
         * Spec 0218 (Phase 12 Decision 92, Q6 A) -- a player put a sticker on
         * a permanent they own (name, size, ability or art): "Pat put a size
         * sticker on Aerialephant. It's now 5/4.", with the card (public on
         * the battlefield), told to every other player; the one who put it
         * gets none.
         */
        STICKER }

    /**
     * Spec 0074, Amendment 1 -- the kinds that hide nothing Forge shows (a
     * mill, a counter, a return, a fizzle, a phasing). Who is told is
     * {@link #tells}: since spec 0097, item 7, never the one who did it,
     * except a fizzle (both).
     */
    static boolean toBoth(Kind kind) {
        return kind == Kind.MILL || kind == Kind.COUNTER || kind == Kind.RETURN || kind == Kind.FIZZLE
                || kind == Kind.PHASE;
    }

    private final Game game;
    /** Shared with the reveals (Causes), so the page can tell which came last. */
    private final java.util.concurrent.atomic.AtomicLong keys;

    // While one effect resolves (the game thread only).
    private SpellAbility resolving;
    private final List<Move> moves = new ArrayList<>();
    private final java.util.Set<Player> shuffled = new java.util.HashSet<>();
    private int scryTop = -1;
    private int scryBottom;
    private int surveilKept = -1;
    private int surveilAway;
    /** Spec 0236 -- who scried or surveilled: not always the one who acted, nor the spell's target (Thought Erasure). */
    private Player looked;
    /** Spec 0075 -- the values Forge told each reader while this effect resolved. */
    private final java.util.Map<Player, List<Value>> values = new java.util.LinkedHashMap<>();
    /** Spec 0080 -- the permanents this effect phased out, as Forge did it. */
    private final List<Card> phasedOut = new ArrayList<>();

    /**
     * Spec 0107 -- kept trample splits made during a combat damage step, told
     * once the step is over (the blockers have died or not, so each picture
     * says where it went). The game thread only.
     */
    private final List<Report> trampleKept = new ArrayList<>();

    /** The latest report, for every reader (a choice's values merge into it). */
    private volatile Report latest;

    /**
     * Spec 0088 (Q2 A, Q3 C) -- every report each reader has not closed:
     * they stay through the turn line, and a newer one gathers the older ones
     * into the same window.
     */
    private final ReportBook<Player, Report> book = new ReportBook<>();

    /** A finished report, for every reader it tells. */
    private void tell(Report report) {
        latest = report;
        book.add(report.key, null, report);
    }

    /**
     * Spec 0102, item 1 (owner, Decided 1) -- the game restarted (Karn
     * Liberated): game 1's reports are forgotten for every reader, before the
     * RESTART report is made, so they never gather into its window.
     */
    public void forgetAll() {
        book.clear();
        anteWaiting.clear();
        latest = null;
        reset();
        controlsFrom.clear();
    }

    /**
     * Spec 0088 (Q3 C) -- [reader] closed the report window, which showed
     * reports up to [upTo] (its newest stamp): they are gone for that reader,
     * and the ones every reader has closed are forgotten.
     */
    public void closed(Player reader, long upTo) {
        book.close(reader, upTo);
        book.prune(game.getRegisteredPlayers());
    }

    public ActionReports(Game game, java.util.concurrent.atomic.AtomicLong keys) {
        this.game = game;
        this.keys = keys;
    }

    /**
     * Spec 0097, item 4 -- the ability on top of the stack as last seen: a
     * restart (Karn Liberated) empties the stack before Forge says so, so
     * the card that did it is read from here.
     */
    private SpellAbility lastTop;

    /**
     * Spec 0236 (E11) -- the cards in a hand that came there out of a library
     * or from outside the game: nobody but their owner knows they are there.
     */
    private final java.util.Set<Integer> drawnUnseen = java.util.concurrent.ConcurrentHashMap.newKeySet();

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
            if (event instanceof forge.game.event.GameEventCardChangeZone moved) {
                noteUnseen(moved);
                noteResolving();
                if (resolving != null && moved.from() != null && moved.to() != null) {
                    Card card = game.findById(moved.card().getId());
                    if (card != null) {
                        moves.add(new Move(card.getId(), card.getOwner(), moved.from().zoneType(), moved.to().zoneType(),
                                moved.card().isFaceDown()));
                    }
                }
                // Spec 0102, item 3 -- a skip effect resolving puts its effect
                // card (a turn or step replacement) into the command zone.
                if (resolving != null && moved.card() != null && moved.to() != null
                        && moved.to().zoneType() == ZoneType.Command) {
                    Card effect = game.findById(moved.card().getId());
                    if (effect != null && Skips.of(effect) != null && !skipEffects.contains(effect)) {
                        skipEffects.add(effect);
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
                // Spec 0100, item 8 -- a change-targets effect: whose target moved.
                retargeted(Copies.resolved(game, resolved));
                // Spec 0079 -- a spell that fizzled did nothing: that is its report.
                if (!(resolved.hasFizzled() && fizzled(resolved))) {
                    finish();
                }
                noteTargets();
                // Spec 0101 -- what resolved now (after its report): its own
                // move off the stack follows, and starts nothing.
                justResolved = game.getStack().isEmpty() ? null : game.getStack().peekAbility();
                return;
            }
            // Spec 0107 -- a damage step is over: its kept trample splits are told.
            if (event instanceof forge.game.event.GameEventTurnPhase step && !trampleKept.isEmpty()
                    && step.phase() != forge.game.phase.PhaseType.COMBAT_DAMAGE
                    && step.phase() != forge.game.phase.PhaseType.COMBAT_FIRST_STRIKE_DAMAGE) {
                tellTrampleKept();
            } else if (event instanceof forge.game.event.GameEventTurnBegan && !trampleKept.isEmpty()) {
                tellTrampleKept();
            }
            if (event instanceof forge.game.event.GameEventTurnPhase phase
                    && phase.phase() == forge.game.phase.PhaseType.COMBAT_BEGIN) {
                // Spec 0089 (Q3 A) -- a combat beginning after one already
                // this turn is an extra one: told now.
                extraCombat();
            } else if (event instanceof forge.game.event.GameEventTurnBegan) {
                // Spec 0088 (Q2 A) -- a report is no longer cleared at the
                // turn line: Bob's Opt in Alice's end step stays until she
                // closes it (ReportBook). Only what was being gathered for an
                // effect still resolving is dropped.
                reset();
                // Spec 0086 (10 B) -- unless it is an extra turn: that is told now.
                extraTurn();
                // Spec 0102, item 2 -- a turn another player plays (Mindslaver).
                controlled();
            } else if (event instanceof forge.game.event.GameEventPlayerControl) {
                // Spec 0102, item 2 -- control that came once the turn began.
                controlled();
                // Spec 0242 (S9 B) -- or for one search.
                searchControlled(playerOf(((forge.game.event.GameEventPlayerControl) event).player()));
            }
            noteDungeons();
            if (event instanceof forge.game.event.GameEventSpellAbilityCast
                    || event instanceof forge.game.event.GameEventCardChangeZone) {
                noteAims();
            }
            if (event instanceof forge.game.event.GameEventSpellAbilityCast) {
                noteTargets();
            }
        }
    }

    /**
     * Spec 0100, item 8 -- every stack entry's targets as last seen: when
     * something is put on the stack and after each resolution, so never in
     * the middle of the change-targets effect that moves them.
     */
    private final java.util.Map<SpellAbility, List<Object>> aimedAt = new java.util.IdentityHashMap<>();

    private void noteTargets() {
        aimedAt.clear();
        for (forge.game.spellability.SpellAbilityStackInstance each : game.getStack()) {
            SpellAbility sa = each.getSpellAbility();
            if (sa != null) {
                aimedAt.put(sa, targetsNow(sa));
            }
        }
    }

    /** What [sa] aims at, through its sub-abilities: cards, players, spells, once each, in order. */
    static List<Object> targetsNow(SpellAbility sa) {
        List<Object> out = new ArrayList<>();
        for (SpellAbility part = sa; part != null; part = part.getSubAbility()) {
            if (part.getTargets() == null) {
                continue;
            }
            for (Object each : part.getTargets()) {
                if (!out.contains(each)) {
                    out.add(each);
                }
            }
        }
        return out;
    }

    /**
     * Spec 0100, item 8 -- [by] resolved; when it is a change-targets effect
     * (Forge's ApiType.ChangeTargets), each stack entry whose targets now
     * differ from before is told to its controller: "Bob changed your
     * Lightning Bolt's target to Spellskite.", with the spell and its new
     * target as pictures. The one who changed it is not told (tells).
     */
    private void retargeted(SpellAbility by) {
        if (by == null || by.getActivatingPlayer() == null || by.getHostCard() == null) {
            return;
        }
        boolean changes = false;
        for (SpellAbility part = by; part != null; part = part.getSubAbility()) {
            changes |= part.getApi() == ApiType.ChangeTargets;
        }
        if (!changes) {
            return;
        }
        for (forge.game.spellability.SpellAbilityStackInstance each : game.getStack()) {
            SpellAbility sa = each.getSpellAbility();
            List<Object> before = sa == null || sa == by ? null : aimedAt.get(sa);
            if (before == null || sa.getHostCard() == null || sa.getActivatingPlayer() == null) {
                continue;
            }
            List<Object> now = targetsNow(sa);
            if (now.equals(before)) {
                continue;
            }
            Object fresh = now.stream().filter(o -> !before.contains(o)).findFirst().orElse(null);
            if (fresh == null) {
                continue;
            }
            Card spell = sa.getHostCard();
            List<Move> shown = new ArrayList<>();
            shown.add(new Move(spell.getId(), spell.getOwner(), ZoneType.Stack, ZoneType.Stack, spell.isFaceDown()));
            if (fresh instanceof Card card && card.getZone() != null) {
                ZoneType zone = card.getZone().getZoneType();
                shown.add(new Move(card.getId(), card.getOwner(), zone, zone, card.isFaceDown()));
            }
            Report report = new Report(keys.incrementAndGet(), by.getActivatingPlayer(), by.getHostCard().getName(),
                    Kind.RETARGET, sa.getActivatingPlayer(), shown.size(), shown, new java.util.HashMap<>(), false,
                    -1, 0);
            report.chooser = by.getActivatingPlayer();
            report.retargeted = spell.isFaceDown() ? "face-down spell" : spell.getName();
            report.newTarget = fresh;
            for (Move move : shown) {
                Card card = game.findById(move.cardId());
                if (card != null) {
                    report.cards.put(card.getId(), card);
                }
            }
            tell(report);
        }
    }

    /**
     * Spec 0101, item 2 -- [ability] (on the stack) was countered while
     * [by] resolved: a COUNTER_ABILITY report, the ability's source card as
     * its picture (where it is now), told to the ability's controller.
     */
    public void abilityCountered(SpellAbility ability, SpellAbility by) {
        if (ability == null || by == null || ability.getHostCard() == null || ability.getActivatingPlayer() == null
                || by.getActivatingPlayer() == null || by.getHostCard() == null) {
            return;
        }
        Card source = game.findById(ability.getHostCard().getId());
        Card card = source != null ? source : ability.getHostCard();
        ZoneType zone = card.getZone() == null ? ZoneType.Battlefield : card.getZone().getZoneType();
        List<Move> shown = new ArrayList<>();
        shown.add(new Move(card.getId(), card.getOwner(), zone, zone, card.isFaceDown()));
        Card spell = by.getHostCard();
        Report report = new Report(keys.incrementAndGet(), by.getActivatingPlayer(),
                spell.isFaceDown() ? "a face-down card" : spell.getName(), Kind.COUNTER_ABILITY,
                ability.getActivatingPlayer(), shown.size(), shown, new java.util.HashMap<>(), false, -1, 0);
        report.chooser = by.getActivatingPlayer();
        report.retargeted = card.isFaceDown() ? "a face-down card" : card.getName();
        report.cards.put(card.getId(), card);
        tell(report);
    }

    /**
     * Spec 0107 (Q5c A) -- [attacker] (trample) was blocked, could trample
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

    /** Spec 0107 -- the damage step is over: each kept split told, its blockers' pictures where they went. */
    private void tellTrampleKept() {
        for (Report report : trampleKept) {
            for (int[] one : report.split) {
                String place = whereIs(one[0]);
                if (place != null && !"battlefield".equals(place)) {
                    report.where.put(one[0], place);
                }
            }
            tell(report);
        }
        trampleKept.clear();
    }

    /**
     * Spec 0079 -- what each spell on the stack aims at, kept from before it
     * resolves: Forge drops a target that is gone from the spell's own list
     * as it checks whether it fizzled (MagicStack#hasFizzled), before it says
     * so. Read as each spell is put on the stack and as cards move (the game
     * thread only).
     */
    private record Aim(Card card, boolean faceDown) {}

    private final java.util.Map<SpellAbility, List<Aim>> aims = new java.util.IdentityHashMap<>();

    private void noteAims() {
        java.util.Set<SpellAbility> now = java.util.Collections.newSetFromMap(new java.util.IdentityHashMap<>());
        for (forge.game.spellability.SpellAbilityStackInstance each : game.getStack()) {
            SpellAbility sa = each.getSpellAbility();
            if (sa == null || !each.isSpell()) {
                continue;
            }
            now.add(sa);
            List<Aim> list = new ArrayList<>();
            for (SpellAbility part = sa; part != null; part = part.getSubAbility()) {
                if (part.getTargets() == null) {
                    continue;
                }
                for (Card card : part.getTargets().getTargetCards()) {
                    if (list.stream().noneMatch(a -> a.card().getId() == card.getId())) {
                        list.add(new Aim(card, card.isFaceDown()));
                    }
                }
            }
            if (!list.isEmpty() || !aims.containsKey(sa)) {
                aims.put(sa, list);
            }
        }
        aims.keySet().retainAll(now);
    }

    /**
     * Spec 0079 -- the spell resolving did nothing: every target it had was
     * gone or no longer allowed (Forge's hasFizzled). A report for both
     * players: the spell, and each card it aimed at that the reader may
     * still see. Not a bestowed or mutating spell, which Forge resolves as a
     * creature spell instead. True when the report was made.
     */
    private boolean fizzled(forge.game.event.GameEventSpellResolved resolved) {
        try {
            // The spell Forge names as resolved, still on the stack when it
            // says so (MagicStack#resolveStack) -- not `resolving`, which the
            // last spell's own move off the stack can leave pointing at that
            // spell, and not the top of the stack.
            SpellAbility sa = Copies.resolved(game, resolved);
            if (sa == null || !sa.isSpell() || sa.isBestow() || sa.isMutate() || sa.getHostCard() == null
                    || sa.getActivatingPlayer() == null) {
                return false;
            }
            Card host = sa.getHostCard();
            List<Aim> aimed = aims.getOrDefault(sa, List.of());
            List<Move> shown = new ArrayList<>();
            shown.add(new Move(host.getId(), host.getOwner(), ZoneType.Stack, ZoneType.Graveyard, host.isFaceDown()));
            boolean gone = !aimed.isEmpty();
            for (Aim aim : aimed) {
                Card now = game.findById(aim.card().getId());
                boolean left = now == null || now.getZone() == null
                        || !now.equalsWithGameTimestamp(aim.card());
                gone &= left;
                if (left && now != null && now.getZone() != null) {
                    shown.add(new Move(now.getId(), now.getOwner(), ZoneType.Battlefield, now.getZone().getZoneType(),
                            aim.faceDown()));
                }
            }
            String source = host.isFaceDown() ? "a face-down card" : host.getName();
            Report report = new Report(keys.incrementAndGet(), sa.getActivatingPlayer(), source, Kind.FIZZLE,
                    sa.getActivatingPlayer(), shown.size(), shown, new java.util.HashMap<>(), false, -1, 0);
            report.chooser = sa.getActivatingPlayer();
            report.copy = host.isCopiedSpell();
            report.gone = gone || aimed.isEmpty();
            report.cards.put(host.getId(), host);
            for (Aim aim : aimed) {
                report.cards.put(aim.card().getId(), aim.card());
            }
            tell(report);
            return true;
        } finally {
            reset();
        }
    }

    private void noteResolving() {
        if (resolving == null && game.getStack().isResolving() && !game.getStack().isEmpty()) {
            SpellAbility top = game.getStack().peekAbility();
            if (startsResolving(top, justResolved)) {
                resolving = top;
            }
        }
    }

    /**
     * Spec 0101 (found in its real-click game) -- the entry that last said it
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
     * Spec 0109, item 7 (test 3) -- Forge showed a card to a player while an
     * effect resolved (Causes#revealed): that effect's report is never quiet.
     */
    private volatile boolean revealedHere;

    /** Causes#revealed -- a reveal or a look, now. Counted only while the stack resolves. */
    void revealedNow() {
        if (game.getStack().isResolving()) {
            revealedHere = true;
        }
    }

    private void reset() {
        resolving = null;
        revealedHere = false;
        moves.clear();
        shuffled.clear();
        scryTop = -1;
        scryBottom = 0;
        surveilKept = -1;
        surveilAway = 0;
        looked = null;
        values.clear();
        phasedOut.clear();
        skipEffects.clear();
        for (SearchedFor each : searches) {
            endSearch(each);
        }
        searches.clear();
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
            noteExtraCombats(sa);
            noteControls(sa);
            Report report = build(sa);
            // Spec 0242 (S9 B) -- each search another player controlled: its own words, once.
            for (Report each : searchedFor(sa)) {
                tell(each);
            }
            // Spec 0109, item 7 (owner, canvas "7" A) -- no window for what the
            // animation already showed: the arrow pointed at the card, it
            // landed in sight, nothing was hidden. The play log keeps its line
            // (PlayLog#moved, which never reads these reports).
            if (report != null && values.isEmpty() && quiet(report, sa)) {
                report = null;
            }
            // Spec 0102, item 3 -- a skip effect: told now, as it resolves
            // (with the choices that made it, when it is nothing else).
            Report skip = skipped(sa);
            if (skip != null) {
                if (report == null) {
                    report = skip;
                } else {
                    tell(skip);
                }
            }
            // Spec 0075 -- the choices and flips Forge told while it resolved
            // ride with its report, or are the report (Voice of All).
            if (!values.isEmpty()) {
                Report told = report != null ? report : choiceReport(sa);
                values.forEach((reader, list) -> told.values.put(reader, List.copyOf(list)));
                report = told;
            }
            if (report != null) {
                tell(report);
            }
        } finally {
            reset();
        }
    }

    /**
     * Spec 0109, item 7 (owner 2026-11-20, canvas "7" option A) -- the kinds
     * whose window goes when the animation told the whole story. CONTROL is
     * here as the spec names it, but Kind.CONTROL is Mindslaver's "Bob is
     * playing your turn." (spec 0102): told as the turn begins, outside any
     * resolution and with no card moved, so test 1 never holds for it and
     * its window always stays. Act of Treason (Forge's GainControl) has no
     * report at all (kindOf).
     */
    static boolean mayBeQuiet(Kind kind) {
        return kind == Kind.BOUNCE || kind == Kind.RETURN || kind == Kind.COUNTER || kind == Kind.CONTROL;
    }

    /** Spec 0109, item 7, test 2 -- a place every player sees a card land in, face up. */
    /** All that a report's face-down card may carry (check-hidden-tops.py HIDDEN_KEYS). */
    private static final java.util.Set<String> BACK = java.util.Set.of(
            "faceDown", "known", "seat", "owner", "id", "enteredAt", "tapped", "name");

    /**
     * Spec 0200 -- a card returned out of a graveyard, or out of exile while
     * face up there, was public as it left. Asked of the move as it happened
     * ([faceDownThere], the moving card's own view), never of the card now:
     * back in a hand it is a new, face-up object (Bottled Cloister,
     * Necropotence and every card that exiles face down and gives the cards
     * back named them to the other player, HID-001).
     */
    static boolean returnedInSight(ZoneType from, boolean faceDownThere) {
        return from == ZoneType.Graveyard || (from == ZoneType.Exile && !faceDownThere);
    }

    static boolean landsInSight(ZoneType to, boolean faceDown) {
        return !faceDown && (to == ZoneType.Hand || to == ZoneType.Graveyard || to == ZoneType.Battlefield
                || to == ZoneType.Exile);
    }

    /**
     * Spec 0109, item 7 -- whether [report], made as [root] resolved, says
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
        List<Object> targets = new ArrayList<>(aimedAt.getOrDefault(root, List.of()));
        targets.addAll(targetsNow(root));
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
        // Spec 0236 (E16) -- a scry or a surveil is told of the one who did it.
        Player activator = looked != null ? looked : root.getActivatingPlayer();
        Card host = root.getHostCard();
        List<SpellAbility> chain = new ArrayList<>();
        for (SpellAbility each = root; each != null; each = each.getSubAbility()) {
            chain.add(each);
        }
        Kind kind = null;
        SpellAbility which = null;
        for (SpellAbility each : chain) {
            Kind found = kindOf(each);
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
        // Spec 0242 -- a search is told of the one who made it, not of whose spell it was (Path to Exile).
        Player actor = kind == Kind.SEARCH && which != null ? searcherOf(which, activator) : activator;
        if (kind == null && !phasedOut.isEmpty()) {
            return phased(root, actor, host);
        }
        if (kind == null && root.isCycling()) {
            // Spec 0075 -- the cycled card went to the graveyard as the cost,
            // before this resolved: it is the card the report shows. What was
            // drawn is never named ("drew a card").
            return cycled(root, actor, host);
        }
        if (kind == null) {
            return null;
        }
        Player subject = looked != null ? looked : subjectOf(which == null ? root : which, actor);
        List<Move> mine = relevant(kind, subject, host);
        // Spec 0074, Amendment 1 -- a counter or a return is about whose
        // cards they were (Counterspell on your spell; Reanimate on theirs).
        if (kind == Kind.COUNTER || kind == Kind.RETURN) {
            if (mine.isEmpty()) {
                return null;
            }
            subject = mine.get(0).owner();
        }
        // Spec 0075 -- a bounce is about the player it happened to: the owner
        // of a card the actor sent back that was not the actor's own.
        if (kind == Kind.BOUNCE) {
            if (mine.isEmpty()) {
                return null;
            }
            subject = mine.stream().map(Move::owner).filter(owner -> owner != actor).findFirst().orElse(actor);
        }
        // Spec 0104 -- about the player whose hand it was: another's card the
        // actor chose; nothing taken from another's hand, no report.
        if (kind == Kind.HAND_EXILE) {
            mine = mine.stream().filter(move -> move.owner() != actor).toList();
            if (mine.isEmpty()) {
                return null;
            }
            subject = mine.get(0).owner();
        }
        // Spec 0102, item 3 -- nothing was exiled with it (Sundial of the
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
            // Spec 0242: a search they "may" make and did not is no search.
            if (kind == Kind.SEARCH && which != null && which.hasParam("Optional") && !shuffled.contains(subject)) {
                return null;
            }
        }
        int count = switch (kind) {
            case DIG, REVEAL_TOP -> amount(which, "DigNum", mine.size());
            case REORDER -> amount(which, "NumCards", 0);
            case SCRY -> scryTop + scryBottom;
            case SURVEIL -> surveilKept + surveilAway;
            default -> mine.size();
        };
        java.util.Map<Integer, String> where = new java.util.HashMap<>();
        // Spec 0205 (Gate 9 B5-D2) -- put back where the ability puts them.
        String putBack = kind == Kind.PUT_BACK ? putBackPlace(which, chain) : null;
        for (Move move : mine) {
            // Put back together: each is "on top" (or "on the bottom", or
            // shuffled in), wherever in the pile, as the ability says.
            String place = kind == Kind.PUT_BACK ? putBack : whereIs(move.cardId(), mine);
            // Spec 0075 -- bounced into a library that was then shuffled (Chaos Warp).
            if (kind == Kind.BOUNCE && place != null && move.to() == ZoneType.Library && shuffled.contains(move.owner())) {
                place = "shuffled";
            }
            where.put(move.cardId(), place);
        }
        int drew = 0;
        if (kind == Kind.PUT_BACK) {
            for (SpellAbility each : chain) {
                if (each.getApi() == ApiType.Draw) {
                    drew += amount(each, "NumCards", 1);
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

    /** Spec 0075 -- "Bob cycled Forgotten Cave and drew a card.": the cycled card, now in its graveyard. */
    private Report cycled(SpellAbility root, Player actor, Card host) {
        List<Move> one = List.of(new Move(host.getId(), host.getOwner(), ZoneType.Hand, ZoneType.Graveyard));
        java.util.Map<Integer, String> where = new java.util.HashMap<>();
        where.put(host.getId(), whereIs(host.getId()));
        int drew = 0;
        for (SpellAbility each = root; each != null; each = each.getSubAbility()) {
            if (each.getApi() == ApiType.Draw) {
                drew += amount(each, "NumCards", 1);
            }
        }
        Report report = new Report(keys.incrementAndGet(), actor, host.getName(), Kind.CYCLE, actor, 1, one, where,
                false, -1, 0);
        report.drew = drew;
        report.chooser = actor;
        report.cards.put(host.getId(), host);
        return report;
    }

    /**
     * Spec 0080 (Q2 A, with the window) -- "Bob's permanents phased out until
     * Bob's next turn.": whose they were (the first that is not the actor's,
     * else the actor's), and each one, public on the battlefield. They phase
     * in at their controller's next untap step (CR 702.26b).
     */
    private Report phased(SpellAbility root, Player actor, Card host) {
        Player subject = phasedOut.stream().map(Card::getController).filter(c -> c != null && c != actor)
                .findFirst().orElse(actor);
        List<Move> shown = new ArrayList<>();
        java.util.Map<Integer, String> where = new java.util.HashMap<>();
        for (Card card : phasedOut) {
            if (card.getController() == subject) {
                shown.add(new Move(card.getId(), card.getOwner(), ZoneType.Battlefield, ZoneType.Battlefield,
                        card.isFaceDown()));
            }
        }
        // All of them: every permanent that player controls is phased out now.
        boolean all = subject.getCardsIn(ZoneType.Battlefield, false).stream().allMatch(Card::isPhasedOut);
        Report report = new Report(keys.incrementAndGet(), actor, host == null ? "" : host.getName(), Kind.PHASE,
                subject, all ? -1 : shown.size(), shown, where, false, -1, 0);
        report.chooser = actor;
        report.lifeHeld = lifeHeldBy(game, host, subject);
        for (Move move : shown) {
            Card card = game.findById(move.cardId());
            if (card != null) {
                report.cards.put(move.cardId(), card);
            }
        }
        return report;
    }

    /**
     * Spec 0080 -- whether an effect [host] made (Forge's effect card, whose
     * effect source is [host]) holds a static ability of mode CantChangeLife
     * that applies to [player] now: Forge's own test (its conditions, and
     * StaticAbilityCantGainLosePayLife#applyCommonAbility's ValidPlayer).
     * Read from Forge's state, never from the card's name or text.
     */
    static boolean lifeHeldBy(Game game, Card host, Player player) {
        if (host == null || player == null) {
            return false;
        }
        for (Card effect : game.getCardsIn(ZoneType.STATIC_ABILITIES_SOURCE_ZONES)) {
            Card source = effect.getEffectSource();
            if (source == null || source.getId() != host.getId()) {
                continue;
            }
            for (forge.game.staticability.StaticAbility st : effect.getStaticAbilities()) {
                if (st.checkMode(forge.game.staticability.StaticAbilityMode.CantChangeLife) && st.checkConditions()
                        && forge.game.staticability.StaticAbilityCantGainLosePayLife.applyCommonAbility(st, player)) {
                    return true;
                }
            }
        }
        return false;
    }

    /**
     * Spec 0086 (10 B) -- the cards that gave each player an extra turn, the
     * newest last (Forge's extra turns are a stack too:
     * PhaseHandler#addExtraTurn). Kept as each AddTurn effect resolves, for
     * the players it names (Forge's own Defined, "You" when unsaid).
     */
    private final java.util.Map<Player, java.util.Deque<Gift>> extraTurnsFrom = new java.util.HashMap<>();

    /**
     * Spec 0089, Amendment 1 / spec 0086, Amendment 4 (owner 2026-11-15) -- a
     * card that gave an extra turn or combat, and who played it: Forge's own
     * record of who activated the spell or ability that resolved
     * (SpellAbility#getActivatingPlayer), never a name. That player is not
     * told; everyone else is -- also when it is an opponent's turn or combat
     * they gave.
     */
    record Gift(Card card, Player by) {}

    private void noteExtraTurns(SpellAbility root) {
        for (SpellAbility each = root; each != null; each = each.getSubAbility()) {
            if (each.getApi() != ApiType.AddTurn) {
                continue;
            }
            int turns = amount(each, "NumTurns", 1);
            List<Player> who;
            try {
                who = new ArrayList<>(AbilityUtils.getDefinedPlayers(root.getHostCard(),
                        each.getParamOrDefault("Defined", "You"), each));
            } catch (RuntimeException e) {
                who = List.of(root.getActivatingPlayer());
            }
            for (Player player : who) {
                for (int i = 0; i < Math.max(1, turns); i++) {
                    extraTurnsFrom.computeIfAbsent(player, p -> new java.util.ArrayDeque<>())
                            .addLast(new Gift(root.getHostCard(), root.getActivatingPlayer()));
                }
            }
        }
    }

    /**
     * Spec 0086 (10 B) -- the turn that just began is an extra one (Forge's
     * Player#isExtraTurn, set as it began): "Extra turn: this is Alice's turn
     * again.", to every player but whoever played the card (Amendment 4), with the card that gave it where it is now.
     */
    private void extraTurn() {
        Player active = game.getPhaseHandler().getPlayerTurn();
        if (active == null || !active.isExtraTurn()) {
            return;
        }
        java.util.Deque<Gift> from = extraTurnsFrom.get(active);
        Gift gift = from == null || from.isEmpty() ? null : from.pollLast();
        Card host = gift == null ? null : gift.card();
        List<Move> shown = new ArrayList<>();
        java.util.Map<Integer, String> where = new java.util.HashMap<>();
        if (host != null) {
            Card now = game.findById(host.getId());
            Card card = now != null ? now : host;
            ZoneType zone = card.getZone() == null ? ZoneType.Graveyard : card.getZone().getZoneType();
            shown.add(new Move(card.getId(), card.getOwner(), ZoneType.Stack, zone, card.isFaceDown()));
            where.put(card.getId(), whereIs(card.getId()));
            host = card;
        }
        Report report = new Report(keys.incrementAndGet(), active, host == null ? "" : host.getName(),
                Kind.EXTRA_TURN, active, shown.size(), shown, where, false, -1, 0);
        // Amendment 4 (0086): whoever played the card is not told.
        report.chooser = gift != null && gift.by() != null ? gift.by() : active;
        if (host != null) {
            report.cards.put(host.getId(), host);
        }
        tell(report);
    }

    /**
     * Spec 0089 (Q3 A) -- the cards that gave each player an extra combat,
     * the newest last: kept as each AddPhase effect that adds a combat phase
     * resolves (Forge's own "ExtraPhase$ Combat" on the ability: Aurelia's
     * trigger, Relentless Assault), for the player who made it.
     */
    private final java.util.Map<Player, java.util.Deque<Gift>> extraCombatsFrom = new java.util.HashMap<>();

    private void noteExtraCombats(SpellAbility root) {
        for (SpellAbility each = root; each != null; each = each.getSubAbility()) {
            if (each.getApi() != ApiType.AddPhase || !"Combat".equals(each.getParam("ExtraPhase"))) {
                continue;
            }
            // The combat is added to the turn now being played (AddPhaseEffect),
            // whoever played the card; that player is kept to leave out.
            Player turn = game.getPhaseHandler().getPlayerTurn();
            Player by = root.getActivatingPlayer();
            if (turn != null && root.getHostCard() != null) {
                extraCombatsFrom.computeIfAbsent(turn, p -> new java.util.ArrayDeque<>())
                        .addLast(new Gift(root.getHostCard(), by));
            }
        }
    }

    /**
     * Spec 0089 (Q3 A) -- a combat phase begins and the turn has had one
     * already (Forge's PhaseHandler#getNumCombat: Forge counts a combat as it
     * begins, after this event): an extra combat. "Extra combat: Alice
     * attacks again.", to every player but whoever played the card (0089 Amendment 1), with the card that gave it where it is now.
     */
    private void extraCombat() {
        forge.game.phase.PhaseHandler phases = game.getPhaseHandler();
        Player active = phases.getPlayerTurn();
        if (active == null || phases.getNumCombat() < 1) {
            return;
        }
        java.util.Deque<Gift> from = extraCombatsFrom.get(active);
        Gift gift = from == null || from.isEmpty() ? null : from.pollLast();
        Card host = gift == null ? null : gift.card();
        List<Move> shown = new ArrayList<>();
        java.util.Map<Integer, String> where = new java.util.HashMap<>();
        if (host != null) {
            Card now = game.findById(host.getId());
            Card card = now != null ? now : host;
            ZoneType zone = card.getZone() == null ? ZoneType.Graveyard : card.getZone().getZoneType();
            shown.add(new Move(card.getId(), card.getOwner(), ZoneType.Stack, zone, card.isFaceDown()));
            where.put(card.getId(), whereIs(card.getId()));
            host = card;
        }
        Report report = new Report(keys.incrementAndGet(), active, host == null ? "" : host.getName(),
                Kind.EXTRA_COMBAT, active, shown.size(), shown, where, false, -1, 0);
        // Amendment 1 (0089): whoever played the card is not told.
        report.chooser = gift != null && gift.by() != null ? gift.by() : active;
        if (host != null) {
            report.cards.put(host.getId(), host);
        }
        tell(report);
    }

    /**
     * Spec 0102, item 2 -- the cards that will make another player control
     * each player (Mindslaver), the newest last: kept as each ControlPlayer
     * effect resolves, for the players it targets, with who played it.
     */
    private final java.util.Map<Player, java.util.Deque<Gift>> controlsFrom = new java.util.HashMap<>();
    /** Spec 0102, item 2 -- the card that made each controlled player's controller, while it lasts. */
    private final java.util.Map<Player, Card> controlSources = new java.util.concurrent.ConcurrentHashMap<>();
    /**
     * The controlled player last told, while that control lasts (once per
     * controlled turn: Forge gives control as the turn changes hands, a moment
     * before the turn's number moves on and GameEventTurnBegan fires).
     */
    private volatile Player controlToldFor;

    /**
     * Spec 0236 (AGENT-WORDS) -- [player] is controlled only while searching
     * (Opposition Agent), not for a turn: the chain round the plate, "X is
     * playing this turn", isn't theirs.
     */
    public boolean controlledForASearch(Player player) {
        return player.getControlledWhileSearching() != null && controlToldFor != player;
    }

    /** Spec 0242 (S9 B) -- one player's searches another player controlled, while one effect resolves. */
    private static final class SearchedFor {
        final Player searcher;
        final Player controller;
        final String source;
        /** How many cards this effect had moved as the first search began: only later ones were found. */
        final int before;
        /** The "controls you" report while the search lasts, or 0. */
        long key;
        boolean over;

        SearchedFor(Player searcher, Player controller, String source, int before) {
            this.searcher = searcher;
            this.controller = controller;
            this.source = source;
            this.before = before;
        }
    }

    private final List<SearchedFor> searches = new ArrayList<>();

    /**
     * Spec 0242 (Phase 12 Decision 105 S9 B) -- [player]'s control changed
     * while an effect resolves. Forge gives whoever has Opposition Agent
     * control as the search begins and takes it back as it ends
     * (ChangeZoneEffect), a GameEventPlayerControl each time. A player already
     * told "Bob is playing your turn." is not told this too.
     */
    private void searchControlled(Player player) {
        if (player == null || !game.getStack().isResolving()) {
            return;
        }
        for (SearchedFor each : searches) {
            if (each.searcher == player && !each.over) {
                endSearch(each);
                return;
            }
        }
        java.util.Map.Entry<Long, Player> control = player.getControlledWhileSearching();
        Player controller = player.getControllingPlayer();
        if (control == null || controller == null || controller == player || controller != control.getValue()) {
            return;
        }
        noteResolving();
        for (SpellAbility each = resolving; each != null; each = each.getSubAbility()) {
            if (each.getApi() == ApiType.ControlPlayer) {
                return;
            }
        }
        Card host = searchController(controller, player);
        SearchedFor search = new SearchedFor(player, controller, host == null ? "" : host.getName(), moves.size());
        if (controlToldFor != player) {
            List<Move> shown = host == null ? List.of() : List.of(new Move(host.getId(), host.getOwner(),
                    ZoneType.Battlefield, ZoneType.Battlefield, host.isFaceDown()));
            Report report = new Report(keys.incrementAndGet(), controller, search.source, Kind.SEARCH_CONTROL,
                    player, 0, shown, new java.util.HashMap<>(), false, -1, 0);
            report.chooser = controller;
            if (host != null) {
                report.cards.put(host.getId(), host);
            }
            search.key = report.key;
            // Not tell(): an effect's choices never merge into it.
            book.add(report.key, null, report);
        }
        searches.add(search);
    }

    private void endSearch(SearchedFor search) {
        search.over = true;
        if (search.key > 0) {
            book.remove(search.key);
            search.key = 0;
        }
    }

    /** The permanent whose static ability gives [controller] [player]'s searches (Opposition Agent), or null. */
    private Card searchController(Player controller, Player player) {
        for (Card card : controller.getCardsIn(ZoneType.STATIC_ABILITIES_SOURCE_ZONES)) {
            for (forge.game.staticability.StaticAbility st : card.getStaticAbilities()) {
                if (st.hasParam("ControlOpponentsSearchingLibrary") && st.checkConditions()
                        && st.matchesValidParam("Affected", player)) {
                    return card;
                }
            }
        }
        return null;
    }

    /** The zones this effect searched, its library among them: a tutor may look through a graveyard too. */
    private static java.util.Set<ZoneType> searched(SpellAbility root) {
        java.util.Set<ZoneType> out = java.util.EnumSet.of(ZoneType.Library);
        for (SpellAbility each = root; each != null; each = each.getSubAbility()) {
            if (each.getApi() == ApiType.ChangeZone && each.hasParam("Origin")) {
                List<ZoneType> from = ZoneType.listValueOf(each.getParam("Origin"));
                if (from.contains(ZoneType.Library)) {
                    out.addAll(from);
                }
            }
        }
        return out;
    }

    /** Spec 0242 (S9 B) -- what each player whose search another controlled is told, now that it is over. */
    private List<Report> searchedFor(SpellAbility root) {
        List<Report> out = new ArrayList<>();
        java.util.Set<Player> done = new java.util.HashSet<>();
        for (SearchedFor search : searches) {
            endSearch(search);
            if (!done.add(search.searcher)) {
                continue;
            }
            java.util.Set<ZoneType> zones = searched(root);
            // A card drawn or milled by the same effect was not found: then only what was exiled was.
            boolean others = false;
            for (SpellAbility each = root; each != null; each = each.getSubAbility()) {
                others |= each.getApi() != null && switch (each.getApi()) {
                    case Draw, Dig, DigUntil, Mill, Surveil, Discover -> true;
                    default -> false;
                };
            }
            java.util.Map<Integer, Move> found = new java.util.LinkedHashMap<>();
            for (Move move : moves.subList(Math.min(search.before, moves.size()), moves.size())) {
                if (move.owner() == search.searcher && zones.contains(move.from())
                        && (!others || move.to() == ZoneType.Exile)) {
                    found.putIfAbsent(move.cardId(), move);
                }
            }
            java.util.Map<Integer, String> where = new java.util.HashMap<>();
            List<Move> all = List.copyOf(found.values());
            for (Move move : all) {
                where.put(move.cardId(), whereIs(move.cardId(), all));
            }
            Report report = new Report(keys.incrementAndGet(), search.controller, search.source, Kind.SEARCHED_FOR,
                    search.searcher, all.size(), all, where, false, -1, 0);
            report.chooser = search.controller;
            for (Move move : all) {
                Card card = game.findById(move.cardId());
                if (card != null) {
                    report.cards.put(move.cardId(), card);
                }
            }
            out.add(report);
        }
        return out;
    }

    private void noteControls(SpellAbility root) {
        for (SpellAbility each = root; each != null; each = each.getSubAbility()) {
            if (each.getApi() != ApiType.ControlPlayer || each.getTargets() == null) {
                continue;
            }
            for (Player target : each.getTargets().getTargetPlayers()) {
                controlsFrom.computeIfAbsent(target, p -> new java.util.ArrayDeque<>())
                        .addLast(new Gift(root.getHostCard(), root.getActivatingPlayer()));
            }
        }
    }

    /**
     * Spec 0102, item 2 -- the card that made [player] controlled by another
     * player now (Mindslaver, where it is now), or null: for the chain round
     * that player's plate.
     */
    public Card controlSource(Player player) {
        if (player == null || !player.isControlled()) {
            return null;
        }
        Card card = controlSources.get(player);
        if (card == null) {
            return null;
        }
        Card now = game.findById(card.getId());
        return now != null ? now : card;
    }

    /**
     * Spec 0102, item 2 (owner, missed Q7 A) -- the turn that began (or the
     * control that came during it) is played by another player (Forge's
     * Player#isControlled): "Bob is playing your turn.", to the controlled
     * player only, with the card that did it as it was. Once a turn.
     */
    private void controlled() {
        forge.game.phase.PhaseHandler phases = game.getPhaseHandler();
        Player active = phases.getPlayerTurn();
        if (active == null || !active.isControlled()) {
            controlToldFor = null;
            return;
        }
        if (controlToldFor == active) {
            return;
        }
        if (active.getControlledWhileSearching() != null && game.getStack().isResolving()) {
            // Spec 0236 (AGENT-WORDS) -- Opposition Agent controls this one search
            // (CR 724.2): nobody else plays the turn, so nobody is told so.
            return;
        }
        controlToldFor = active;
        Player controller = active.getControllingPlayer();
        java.util.Deque<Gift> from = controlsFrom.get(active);
        Gift gift = from == null || from.isEmpty() ? null : from.pollLast();
        Card host = gift == null ? null : gift.card();
        List<Move> shown = new ArrayList<>();
        if (host != null) {
            controlSources.put(active, host);
            shown.add(new Move(host.getId(), host.getOwner(), ZoneType.Battlefield, ZoneType.Battlefield, false));
        }
        Report report = new Report(keys.incrementAndGet(), controller, host == null ? "" : host.getName(),
                Kind.CONTROL, active, 0, shown, new java.util.HashMap<>(), false, -1, 0);
        report.chooser = controller;
        if (host != null) {
            report.cards.put(host.getId(), host);
        }
        tell(report);
    }

    /** Spec 0102, item 3 -- the effect cards of skips made while this effect resolved. */
    private final List<Card> skipEffects = new ArrayList<>();

    /**
     * Spec 0102, item 3 (owner, Decided 2) -- a skip effect resolved: Forge
     * put a turn or step replacement into the skipping player's command zone
     * (SkipTurnEffect, SkipPhaseEffect). "Bob's Fatespinner: you skip your
     * next combat.", "Bob's Meditate: Bob skips their next turn.", told now, to
     * every player but its controller; the card that did it as its picture.
     */
    private Report skipped(SpellAbility sa) {
        if (skipEffects.isEmpty()) {
            return null;
        }
        Card effect = skipEffects.get(0);
        Skips.Skip what = Skips.of(effect);
        if (what == null) {
            return null;
        }
        Player actor = sa.getActivatingPlayer();
        Card host = sa.getHostCard();
        ZoneType zone = host.getZone() == null ? ZoneType.Stack : host.getZone().getZoneType();
        List<Move> shown = List.of(new Move(host.getId(), host.getOwner(), zone, zone, host.isFaceDown()));
        Report report = new Report(keys.incrementAndGet(), actor, host.isFaceDown() ? "a face-down card" : host.getName(),
                Kind.SKIP, effect.getOwner(), what.turns(), shown, new java.util.HashMap<>(), false, -1, 0);
        report.chooser = actor;
        report.skipped = what.step();
        report.cards.put(host.getId(), host);
        return report;
    }

    /** Spec 0086 (8) -- how many dungeons each player had completed, as last seen. */
    private final java.util.Map<Player, Integer> dungeonsDone = new java.util.HashMap<>();

    /**
     * Spec 0086 (8) -- a player completed a dungeon (Forge's
     * Player#getCompletedDungeons grew, GameAction#completeDungeon): a report
     * to the other player, "Alice completed Tomb of Annihilation.", with the
     * dungeon's map as its picture. Forge sends no event for it, so it is
     * looked for as each event arrives (the game thread only).
     */
    private void noteDungeons() {
        for (Player player : game.getRegisteredPlayers()) {
            List<Card> done = player.getCompletedDungeons();
            int was = dungeonsDone.getOrDefault(player, 0);
            if (done.size() == was) {
                continue;
            }
            dungeonsDone.put(player, done.size());
            if (done.size() < was || done.isEmpty()) {
                continue;
            }
            Card dungeon = done.get(done.size() - 1);
            Report report = new Report(keys.incrementAndGet(), player, dungeon.getName(), Kind.DUNGEON, player, 0,
                    List.of(), new java.util.HashMap<>(), false, -1, 0);
            report.chooser = player;
            tell(report);
        }
    }

    /** Spec 0092 -- did this ability bring its card somewhere: a spell, or a replacement as it entered? */
    public static boolean arrives(SpellAbility sa) {
        return sa != null && (sa.isSpell() || sa.isReplacementAbility());
    }

    /** Spec 0075 -- a report made of choices and flips alone, shown with the card that made them. */
    private Report choiceReport(SpellAbility sa) {
        Card host = sa.getHostCard();
        Player actor = sa.getActivatingPlayer();
        List<Move> shown = new ArrayList<>();
        java.util.Map<Integer, String> where = new java.util.HashMap<>();
        if (host != null && host.getZone() != null && !host.isFaceDown()) {
            String place = whereIs(host.getId());
            // Only where everyone sees it (Voice of All on the battlefield).
            if (publicZone(place)) {
                shown.add(new Move(host.getId(), host.getOwner(), ZoneType.Stack, host.getZone().getZoneType()));
                // A spell still resolving is on its way off the stack: no "-> stack" under it.
                // Spec 0092 -- and only a card that really arrived gets "-> place": a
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
     * Spec 0075 -- Forge told [reader] a value (MatchController#notifyOfValue):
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
     * Spec 0097, item 3 (owner) -- [sa], a trigger with a mana cost, was not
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
     * Spec 0097, item 4 (owner) -- [who] restarted the game, which is now
     * game [number] of the match: "Bob restarted the game. This is game 2.",
     * to the other player only, with the card that did it (the ability last
     * seen on top of the stack: Karn Liberated).
     */
    public void restarted(forge.game.player.PlayerView who, int number) {
        SpellAbility by = lastTop;
        Player actor = null;
        for (Player each : game.getRegisteredPlayers()) {
            if (who != null && each.getView().equals(who)) {
                actor = each;
            }
        }
        if (actor == null && by != null) {
            actor = by.getActivatingPlayer();
        }
        if (actor == null) {
            return;
        }
        Card host = by == null ? null : by.getHostCard();
        List<Move> shown = new ArrayList<>();
        if (host != null) {
            shown.add(new Move(host.getId(), host.getOwner(), ZoneType.Battlefield, ZoneType.Battlefield,
                    false));
        }
        Report report = new Report(keys.incrementAndGet(), actor, host == null ? "" : host.getName(),
                Kind.RESTART, actor, number, shown, new java.util.HashMap<>(), false, -1, 0);
        report.chooser = actor;
        if (host != null) {
            report.cards.put(host.getId(), host);
        }
        tell(report);
    }

    /** Spec 0124 -- the ante cards taken out, by owner, until the opening hands are kept (releaseAnte). */
    private final Map<Player, List<forge.item.PaperCard>> anteWaiting = new java.util.concurrent.ConcurrentHashMap<>();

    /**
     * Spec 0124 (A5, owner Q3 "Report window") -- Forge took [cards] out of
     * [owner]'s deck before the game (MatchController#revealAnte, before the
     * opening hand): kept until the game's first turn (releaseAnte), so the
     * window never covers the opening hand's.
     */
    public void anteRemoved(Player owner, java.util.Collection<forge.item.PaperCard> cards) {
        if (owner == null || cards == null || cards.isEmpty()) {
            return;
        }
        // Forge takes out every copy; one picture of each name, in name order.
        Map<String, forge.item.PaperCard> one = new java.util.TreeMap<>();
        cards.forEach(card -> one.putIfAbsent(card.getName(), card));
        anteWaiting.merge(owner, new ArrayList<>(one.values()), (a, b) -> {
            List<forge.item.PaperCard> both = new ArrayList<>(a);
            b.stream().filter(card -> a.stream().noneMatch(x -> x.getName().equals(card.getName())))
                    .forEach(both::add);
            return both;
        });
    }

    /**
     * Spec 0124 -- the game has reached its first turn (every opening hand
     * kept, every "start in play" asked): each waiting ante report is made,
     * for its deck's owner alone (ReportBook's onlyFor). Cheap when none wait.
     */
    public void releaseAnte() {
        if (!companionsChecked) {
            companionsChecked = true;
            tellCompanions();
        }
        if (anteWaiting.isEmpty()) {
            return;
        }
        for (Player owner : game.getRegisteredPlayers()) {
            List<forge.item.PaperCard> cards = anteWaiting.remove(owner);
            if (cards == null) {
                continue;
            }
            Report report = new Report(keys.incrementAndGet(), owner, PlainWords.and(ReportWords.names(cards)), Kind.ANTE,
                    owner, cards.size(), List.of(), new java.util.HashMap<>(), false, -1, 0);
            report.chooser = owner;
            report.ante = List.copyOf(cards);
            book.add(report.key, owner, report);
        }
    }

    /** Spec 0214 -- the companion check is made once a game, at its first turn (a restart does not repeat it). */
    private volatile boolean companionsChecked;

    /**
     * Spec 0214 (Phase 12 Decision 88) -- a companion starts outside the game
     * (CR 702.139a, 103.2b), and the engine looks for companions in the sideboard
     * alone (Match#prepareAllZones, Player#assignCompanion). A deck with no
     * sideboard (spec 0215: optional, FMT-002 as amended) whose own cards hold one
     * with the companion keyword is told, once, with its picture: "Lurrus of the
     * Dream-Den can't be your companion: this deck has no sideboard." It plays as
     * the card it is. Never told to the other player (it is in the owner's library
     * or hand: HID-001). A companion chosen from a sideboard is told to the other
     * player instead (chosenCompanions).
     */
    void tellCompanions() {
        for (Player owner : game.getRegisteredPlayers()) {
            chosenCompanions(owner);
            // Spec 0215: a deck with a sideboard, or a companion chosen from it
            // (its sideboard may now be empty), is never told this.
            if (!owner.getCardsIn(ZoneType.Sideboard).isEmpty() || hasCompanion(owner)) {
                continue;
            }
            Map<String, forge.item.PaperCard> one = new java.util.TreeMap<>();
            for (Card card : game.getCardsInGame()) {
                if (card.getOwner() == owner && !card.isToken()
                        && card.getPaperCard() instanceof forge.item.PaperCard paper
                        && card.hasKeyword(forge.game.keyword.Keyword.COMPANION)) {
                    one.putIfAbsent(card.getName(), paper);
                }
            }
            if (one.isEmpty()) {
                continue;
            }
            List<forge.item.PaperCard> cards = new ArrayList<>(one.values());
            Report report = new Report(keys.incrementAndGet(), owner, PlainWords.and(ReportWords.names(cards)),
                    Kind.NO_COMPANION, owner, cards.size(), List.of(), new java.util.HashMap<>(), false, -1, 0);
            report.chooser = owner;
            report.ante = List.copyOf(cards);
            book.add(report.key, owner, report);
        }
    }

    /** Spec 0215 -- the owner has a chosen companion waiting in the command zone. */
    private static boolean hasCompanion(Player owner) {
        for (Card card : owner.getCardsIn(ZoneType.Command)) {
            if (ViewerSnapshot.isCompanion(card)) {
                return true;
            }
        }
        return false;
    }

    /**
     * Spec 0215 (Phase 12 Decision 90, S2 B) -- [owner] chose a companion
     * before the opening hands (the engine moved it to the command zone,
     * Player#assignCompanion): every other player is told, once, "Pat's
     * companion is Lurrus of the Dream-Den.", with the card itself (public:
     * CR 702.139a reveals it). The owner chose it and gets no window.
     */
    private void chosenCompanions(Player owner) {
        for (Card card : owner.getCardsIn(ZoneType.Command)) {
            if (!ViewerSnapshot.isCompanion(card)) {
                continue;
            }
            for (Player reader : game.getRegisteredPlayers()) {
                if (reader == owner) {
                    continue;
                }
                List<Move> shown = new ArrayList<>();
                shown.add(new Move(card.getId(), owner, ZoneType.Command, ZoneType.Command, false));
                Report report = new Report(keys.incrementAndGet(), owner, card.getName(), Kind.COMPANION, owner, 0,
                        shown, new java.util.HashMap<>(), false, -1, 0);
                report.chooser = owner;
                report.cantPay = ReportWords.companionWords(owner.getName(), card.getName());
                report.cards.put(card.getId(), card);
                book.add(report.key, reader, report);
            }
        }
    }

    /**
     * Spec 0218 (Phase 12 Decision 92, Q6 A) -- [owner] put a sticker on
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

    /** Spec 0218 -- every part of a report card that names another card by its id, dropped. */
    public static void withoutCardIds(JsonObject entry) {
        for (String key : new ArrayList<>(entry.keySet())) {
            if (CARD_ID.matcher(entry.get(key).toString()).find()) {
                entry.remove(key);
            }
        }
    }

    /**
     * Spec 0214 (Phase 12 Decision 88) -- [reader]'s own [source] reached
     * outside the game and found nothing there: a report for that reader
     * alone (ReportBook's onlyFor, as spec 0208's take-back), the card where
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
     * Spec 0124 -- one ante card as the report shows it: face up (it is the
     * reader's own deck's), by its printing, never an id from the game (it
     * was never in it). MatchArt gives it its picture from the owner's deck.
     */
    static JsonObject anteCard(forge.item.PaperCard paper, int ownerSeat, String id) {
        JsonObject entry = new JsonObject();
        entry.addProperty("id", id);
        entry.addProperty("seat", ownerSeat);
        entry.addProperty("owner", ownerSeat);
        entry.addProperty("faceDown", false);
        entry.addProperty("known", true);
        entry.addProperty("name", paper.getName());
        if (paper.getEdition() != null && !paper.getEdition().isEmpty()) {
            entry.addProperty("printing", paper.getEdition() + "/" + paper.getCollectorNumber());
        }
        forge.card.CardRules rules = paper.getRules();
        if (rules != null) {
            forge.card.CardType type = rules.getType();
            entry.addProperty("kind", type.isCreature() ? "creature" : type.isLand() ? "land" : "other");
            entry.addProperty("types", String.valueOf(type));
            forge.card.mana.ManaCost cost = rules.getManaCost();
            if (cost != null && !cost.isNoCost()) {
                entry.addProperty("manaCost", cost.toString());
            }
        }
        entry.addProperty("to", "out");
        return entry;
    }

    /**
     * Spec 0075 -- Forge showed [reader] a hand or a library with no cards in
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
        // Spec 0113 (W1-155) -- our own zone words, never Forge's translated name.
        report.zone = ReportWords.zoneWords(zone);
        // Made for this reader alone (ReportBook's onlyFor).
        book.add(report.key, reader, report);
    }

    /**
     * Spec 0208 (Phase 12 Decision 81, safety net A) -- [reader]'s own spell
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

    /**
     * Spec 0104 -- the stack entries (Forge's own objects, by identity, held
     * weakly: gone once resolved) whose hand-exile had a card to choose.
     */
    private static final java.util.Map<Object, Boolean> CHOSE_FROM_HAND =
            java.util.Collections.synchronizedMap(new java.util.WeakHashMap<>());

    /**
     * Amendment 13 (item 7) -- is [player] the one making the choices for an
     * effect this class reports, resolving now? Forge's own reveal to them
     * (Goblin Ringleader's four, Thoughtseize's hand) and its "Looking at
     * ..." line are then not shown: they chose, and the other player gets
     * the report.
     */
    public static boolean choosingNow(Game game, Player player) {
        if (player == null || !game.getStack().isResolving() || game.getStack().isEmpty()) {
            return false;
        }
        SpellAbility root = game.getStack().peekAbility();
        if (root == null || root.getActivatingPlayer() == null) {
            return false;
        }
        for (SpellAbility each = root; each != null; each = each.getSubAbility()) {
            Kind kind = kindOf(each);
            // Spec 0075: a bounce is reported to the one it happened to and hides
            // nothing Forge shows (Chaos Warp's revealed card) -- the report is the bounce's.
            // Spec 0102, item 3: ending the turn hides nothing either.
            if (kind == Kind.BOUNCE || kind == Kind.END_TURN) {
                return false;
            }
            // Spec 0104: the one choosing from another's hand is shown it in the
            // question (MatchController#alsoShown); nothing to choose, the reveal stays.
            if (kind == Kind.HAND_EXILE) {
                if (root.getActivatingPlayer() != player) {
                    return false;
                }
                // Once there was a choice, the rest of this resolution is the
                // choice's too: Forge's reveal of the card taken, after it went.
                Object entry = game.getStack().peek();
                if (entry != null && CHOSE_FROM_HAND.containsKey(entry)) {
                    return true;
                }
                boolean choosing = handHasChoice(each, player);
                if (choosing && entry != null) {
                    CHOSE_FROM_HAND.put(entry, Boolean.TRUE);
                }
                return choosing;
            }
            // Spec 0074, Amendment 1: a mill, a counter, a return hide nothing Forge shows.
            if (kind != null && !toBoth(kind)) {
                Player chooser = kind == Kind.DISCARD ? subjectOf(each, root.getActivatingPlayer())
                        : kind == Kind.SEARCH ? searcherOf(each, root.getActivatingPlayer()) : root.getActivatingPlayer();
                return chooser == player;
            }
        }
        return false;
    }

    /** What kind of action this one ability is, or null when it is none of ours. */
    private static Kind kindOf(SpellAbility sa) {
        ApiType api = sa.getApi();
        if (api == null) {
            return null;
        }
        String origin = sa.getParamOrDefault("Origin", "");
        String destination = sa.getParamOrDefault("Destination", "");
        return switch (api) {
            case ChangeZone, ChangeZoneAll -> origin.contains("Library")
                    ? Kind.SEARCH
                    : origin.contains("Hand") && destination.contains("Library") ? Kind.PUT_BACK
                    // Spec 0104: out of a hand another player chooses from.
                    : origin.contains("Hand") && !destination.isEmpty() && !destination.contains("Hand")
                    && choosesFromAnotherHand(sa) ? Kind.HAND_EXILE
                    // Spec 0074, Amendment 1: out of a graveyard or exile.
                    : (origin.contains("Graveyard") || origin.contains("Exile")) && !destination.isEmpty()
                    && !destination.contains("Graveyard") ? Kind.RETURN
                    // Spec 0075: from the table or the stack back to a hand or into a library.
                    : (origin.contains("Battlefield") || origin.contains("Stack"))
                    && (destination.contains("Hand") || destination.contains("Library")) ? Kind.BOUNCE : null;
            case Dig, DigUntil -> sa.hasParam("Reveal") && "True".equalsIgnoreCase(sa.getParam("Reveal"))
                    ? Kind.REVEAL_TOP : Kind.DIG;
            case RearrangeTopOfLibrary -> Kind.REORDER;
            case RevealHand -> sa.hasParam("Look") ? Kind.LOOK_HAND : null;
            case Discard -> "RevealYouChoose".equals(sa.getParam("Mode")) ? Kind.CHOOSE_DISCARD : Kind.DISCARD;
            case Mill -> Kind.MILL;
            case Counter -> Kind.COUNTER;
            // Spec 0102, item 3: Time Stop, Sundial of the Infinite.
            case EndTurn -> Kind.END_TURN;
            default -> null;
        };
    }

    /**
     * Spec 0104 -- a move out of a hand whose cards the effect's controller
     * chooses (`Chooser$ You` with `DefinedPlayer$`: Appetite for Brains,
     * Castigate), not the hand's owner (Arcane Artisan: they exile their own).
     */
    static boolean choosesFromAnotherHand(SpellAbility sa) {
        return sa.hasParam("DefinedPlayer") && "You".equals(sa.getParam("Chooser"));
    }

    /**
     * Spec 0104 -- will [chooser] be asked for [sa]? Only when a hand of
     * another player it names holds a card Forge's own filter allows (as
     * ChangeZoneEffect filters it): with none there is nothing to choose, and
     * the hand Forge revealed stays the chooser's to see (Appetite for Brains
     * on a hand of cheap cards).
     */
    private static boolean handHasChoice(SpellAbility sa, Player chooser) {
        try {
            for (Player each : AbilityUtils.getDefinedPlayers(sa.getHostCard(), sa.getParam("DefinedPlayer"), sa)) {
                if (each == chooser) {
                    continue;
                }
                forge.game.card.CardCollectionView hand = each.getCardsIn(ZoneType.Hand);
                String type = sa.getParam("ChangeType");
                if (!(type == null ? hand : AbilityUtils.filterListByType(hand, type, sa)).isEmpty()) {
                    return true;
                }
            }
        } catch (RuntimeException e) {
            // Not resolvable now: treated as a choice (the reveal is the report's).
            return true;
        }
        return false;
    }

    /** Whose library or hand it was about: a targeted or defined player, else the actor. */
    private static Player subjectOf(SpellAbility sa, Player actor) {
        if (sa.usesTargeting() && sa.getTargets() != null) {
            for (Player each : sa.getTargets().getTargetPlayers()) {
                return each;
            }
        }
        if (sa.hasParam("Defined")) {
            for (Player each : AbilityUtils.getDefinedPlayers(sa.getHostCard(), sa.getParam("Defined"), sa)) {
                return each;
            }
        }
        // Spec 0242: a search names its player so ("Its controller may search their library", Path to Exile).
        if (sa.hasParam("DefinedPlayer")) {
            List<Player> players = AbilityUtils.getDefinedPlayers(sa.getHostCard(), sa.getParam("DefinedPlayer"), sa);
            return players.isEmpty() || players.contains(actor) ? actor : players.get(0);
        }
        return actor;
    }

    /** Spec 0242 -- who makes a search: the card's chooser ("search target opponent's library"), else whose library it is. */
    private static Player searcherOf(SpellAbility sa, Player activator) {
        if (sa.hasParam("Chooser")) {
            List<Player> choosers = AbilityUtils.getDefinedPlayers(sa.getHostCard(), sa.getParam("Chooser"), sa);
            return choosers.isEmpty() || choosers.contains(activator) ? activator : choosers.get(0);
        }
        return sa.hasParam("DefinedPlayer") ? subjectOf(sa, activator) : activator;
    }

    private static int amount(SpellAbility sa, String param, int otherwise) {
        if (sa == null || !sa.hasParam(param)) {
            return otherwise;
        }
        try {
            return AbilityUtils.calculateAmount(sa.getHostCard(), sa.getParam(param), sa);
        } catch (RuntimeException e) {
            return otherwise;
        }
    }

    /** The moves this kind of action is about, without the draws it also made. */
    private List<Move> relevant(Kind kind, Player subject, Card host) {
        // Forge can move one card twice in one effect (Cultivate reveals its
        // lands, then places them): each card once, where it ended up.
        java.util.Set<Integer> seen = new java.util.HashSet<>();
        List<Move> out = new ArrayList<>();
        for (Move move : moves) {
            boolean anyOwner = kind == Kind.COUNTER || kind == Kind.RETURN || kind == Kind.BOUNCE
                    || kind == Kind.END_TURN || kind == Kind.HAND_EXILE;
            if (!anyOwner && move.owner() != subject) {
                continue;
            }
            boolean keep = switch (kind) {
                // Spec 0074, Amendment 1: the spell it countered (not itself).
                case COUNTER -> move.from() == ZoneType.Stack && (host == null || move.cardId() != host.getId());
                case RETURN -> move.from() == ZoneType.Graveyard || move.from() == ZoneType.Exile;
                // Spec 0075: off the table or the stack, into a hand or a library (not the spell itself).
                case BOUNCE -> (move.from() == ZoneType.Battlefield || move.from() == ZoneType.Stack)
                        && (move.to() == ZoneType.Hand || move.to() == ZoneType.Library)
                        && (host == null || move.cardId() != host.getId());
                case SEARCH, DIG, REVEAL_TOP -> move.from() == ZoneType.Library;
                case PUT_BACK -> move.from() == ZoneType.Hand && move.to() == ZoneType.Library;
                // Spec 0236 (E16) -- or exiled instead (Rest in Peace, madness): it was discarded all the same.
                case CHOOSE_DISCARD, DISCARD -> move.from() == ZoneType.Hand
                        && (move.to() == ZoneType.Graveyard || move.to() == ZoneType.Exile);
                case MILL, SURVEIL -> move.from() == ZoneType.Library && move.to() == ZoneType.Graveyard;
                // Spec 0102, item 3: every spell exiled off the stack (Time Stop itself too).
                case END_TURN -> move.from() == ZoneType.Stack && move.to() == ZoneType.Exile;
                // Spec 0104: out of a hand (or, Covetous Urge, its graveyard) to where the effect put it.
                case HAND_EXILE -> (move.from() == ZoneType.Hand || move.from() == ZoneType.Graveyard)
                        && move.to() != move.from() && (host == null || move.cardId() != host.getId());
                default -> false;
            };
            if (keep && seen.add(move.cardId())) {
                out.add(move);
            }
        }
        return out;
    }

    /**
     * Spec 0205 (Gate 9 B5-D2) -- where a hand-to-library ability puts the
     * cards, from its own script: "shuffled" when it shuffles them in (its
     * Shuffle$ True, or a shuffle right after it: Winds of Change, Perish the
     * Thought), "bottom" for LibraryPosition$ -1 (Seek New Knowledge), else
     * "top" (Brainstorm). Was "top" for every one of them (about 45 cards).
     */
    static String putBackPlace(SpellAbility which, List<SpellAbility> chain) {
        if (which == null) {
            return "top";
        }
        boolean shuffles = "True".equalsIgnoreCase(which.getParamOrDefault("Shuffle", ""));
        int at = chain.indexOf(which);
        if (!shuffles && at >= 0 && at + 1 < chain.size()) {
            SpellAbility next = chain.get(at + 1);
            shuffles = next.getApi() == ApiType.Shuffle;
        }
        if (shuffles) {
            return "shuffled";
        }
        return "-1".equals(which.getParamOrDefault("LibraryPosition", "").trim()) ? "bottom" : "top";
    }

    private void noteUnseen(forge.game.event.GameEventCardChangeZone moved) {
        if (moved.card() == null || moved.to() == null) {
            return;
        }
        if (moved.to().zoneType() == ZoneType.Hand && moved.from() != null
                && (moved.from().zoneType() == ZoneType.Library || moved.from().zoneType() == ZoneType.Sideboard)) {
            drawnUnseen.add(moved.card().getId());
        } else {
            drawnUnseen.remove(moved.card().getId());
        }
    }

    /** Where a card is now, as the tray says it: a zone, or a library's top or bottom. */
    private String whereIs(int id) {
        return whereIs(id, List.of());
    }

    /** The same; spec 0236 (E16) -- of cards moved together ([with]), each with only those above it is on top. */
    private String whereIs(int id, List<Move> with) {
        Card card = game.findById(id);
        if (card == null || card.getZone() == null) {
            return null;
        }
        ZoneType zone = card.getZone().getZoneType();
        if (zone == ZoneType.Library) {
            List<Card> library = new ArrayList<>(card.getZone().getCards());
            int at = library.indexOf(card);
            if (library.subList(0, at).stream()
                    .allMatch(above -> with.stream().anyMatch(move -> move.cardId() == above.getId()))) {
                return "top";
            }
            return at == library.size() - 1 || at > library.size() / 2 ? "bottom" : "library";
        }
        return switch (zone) {
            case Hand -> "hand";
            case Graveyard -> "graveyard";
            case Battlefield -> "battlefield";
            case Exile -> "exile";
            case Stack -> "stack";
            default -> null;
        };
    }

    // --- per reader ------------------------------------------------------------------------

    /**
     * The latest report as [reader] reads it, for its snapshot, or null.
     * {@code revealedTo} says whether Forge showed that card to the reader;
     * {@code shown} draws a card the reader may see.
     */
    public JsonObject reportFor(Player reader, java.util.function.Predicate<Integer> revealedTo,
            java.util.function.Function<Card, JsonObject> shown, java.util.function.ToIntFunction<Player> seatOf) {
        if (reader == null) {
            return null;
        }
        // Spec 0088 (Q3 C) -- every report this reader has not closed, each
        // in their words: the newest in full, the older ones gathered with
        // it (oldest first), each with its own key, stamp and cards.
        List<JsonObject> open = new ArrayList<>();
        for (ReportBook.Entry<Player, Report> entry : book.openFor(reader)) {
            JsonObject one = render(entry.report(), entry.onlyFor() != null, reader, revealedTo, shown, seatOf);
            if (one != null) {
                open.add(one);
            }
        }
        if (open.isEmpty()) {
            return null;
        }
        // Spec 0258 item 23 (Decision 125) -- the last 10; the older ones still
        // open are named as `earlierCards`, in this reader's words, for the
        // footer "Earlier: Ponder and Opt -- in the play log".
        JsonArray earlier = new JsonArray();
        for (JsonObject one : ReportBook.dropped(open)) {
            earlier.add(nameOf(one));
        }
        open = ReportBook.window(open);
        JsonObject newest = open.get(open.size() - 1);
        if (open.size() > 1) {
            JsonArray older = new JsonArray();
            open.subList(0, open.size() - 1).forEach(older::add);
            newest.add("gathered", older);
        }
        if (!earlier.isEmpty()) {
            newest.add("earlierCards", earlier);
        }
        return newest;
    }

    /** Spec 0258 item 23 -- a report as the footer names it: its card, else its heading without the colon. */
    public static String nameOf(JsonObject report) {
        if (report.has("source") && !report.get("source").isJsonNull()
                && !report.get("source").getAsString().isBlank()) {
            return report.get("source").getAsString();
        }
        String title = report.has("title") && !report.get("title").isJsonNull() ? report.get("title").getAsString() : "";
        return title.replaceAll(":\\s*$", "").trim();
    }

    /** One report as [reader] reads it, or null when it tells them nothing. */
    private JsonObject render(Report report, boolean personal, Player reader,
            java.util.function.Predicate<Integer> revealedTo,
            java.util.function.Function<Card, JsonObject> shown, java.util.function.ToIntFunction<Player> seatOf) {
        // Spec 0075 -- the other player's choices and flips this reader was told.
        List<Value> told = new ArrayList<>();
        for (Value value : report.values.getOrDefault(reader, List.of())) {
            if (ReportWords.showsValue(reader, value.who(), value.mark())) {
                told.add(value);
            }
        }
        boolean main = ReportWords.tells(report.kind, reader, report.actor, report.subject, report.chooser)
                || (report.emptyHand && reader == report.chooser);
        // Spec 0075 -- an empty look, made for this reader alone.
        if (personal) {
            main = true;
            told = List.of();
        }
        if (!main && told.isEmpty()) {
            return null;
        }
        // Spec 0124 -- the game's own report: no player did it ("by" 0, the
        // page's shield medallion), the deck it is about in the by-line.
        // Spec 0214 -- the companion check is the same kind of report: the deck's, by printing.
        if (report.kind == Kind.ANTE || report.kind == Kind.NO_COMPANION) {
            if (reader != report.subject) {
                return null; // its owner's alone (HID-001)
            }
            JsonObject out = new JsonObject();
            out.addProperty("key", "action:" + report.key);
            out.addProperty("stamp", report.key);
            out.addProperty("by", 0);
            out.addProperty("byWords", "Your deck");
            out.addProperty("source", report.source);
            JsonArray cards = new JsonArray();
            int n = 0;
            for (forge.item.PaperCard paper : report.ante) {
                JsonObject card = anteCard(paper, seatOf.applyAsInt(report.subject), "action:" + report.key + ":" + n++);
                if (report.kind == Kind.NO_COMPANION) {
                    card.remove("to"); // spec 0214: still in the deck, never "out of the game"
                }
                cards.add(card);
            }
            out.add("cards", cards);
            out.addProperty("said", report.kind == Kind.NO_COMPANION ? ReportWords.noCompanionWords(ReportWords.names(report.ante))
                    : ActionWords.anteWords(ReportWords.names(report.ante)));
            return out;
        }
        ReportWords.Words w = new ReportWords.Words(reader, report.actor);
        JsonObject out = new JsonObject();
        out.addProperty("key", "action:" + report.key);
        out.addProperty("stamp", report.key);
        out.addProperty("by", seatOf.applyAsInt(report.actor));
        out.addProperty("source", report.source);
        // Spec 0236 (E11) -- the cards and the sentence as this reader was first told them.
        final boolean says = main;
        AsTold once = report.asTold.computeIfAbsent(reader,
                who -> readOnce(report, says, who, w, revealedTo, shown, seatOf));
        out.add("cards", cardsNow(once, shown));
        // Spec 0075 -- the pictures that are not cards: a colour chosen, a coin flipped.
        JsonArray marks = new JsonArray();
        List<String> words = new ArrayList<>();
        if (once.said != null && !once.said.isEmpty()) {
            words.add(once.said);
        }
        for (Value value : told) {
            words.add(value.sentence());
            if (value.mark() != null) {
                JsonObject mark = new JsonObject();
                mark.addProperty("kind", value.mark());
                if ("coin".equals(value.mark())) {
                    mark.addProperty("won", "won".equals(value.detail()));
                } else if (value.detail() != null) {
                    mark.addProperty(value.mark(), value.detail());
                }
                marks.add(mark);
            }
        }
        if (words.isEmpty()) {
            return null;
        }
        // Spec 0086 (8) -- a completed dungeon's picture is its map.
        if (main && report.kind == Kind.DUNGEON) {
            JsonObject mark = new JsonObject();
            mark.addProperty("kind", "dungeon");
            mark.addProperty("dungeon", report.source);
            marks.add(mark);
        }
        if (!marks.isEmpty()) {
            out.add("marks", marks);
        }
        out.addProperty("said", String.join(" ", words));
        return out;
    }

    /**
     * Spec 0236 (E11) -- the cards as they were told, and what may still be
     * read from the game: the link to the card on the reader's own board
     * (spec 0103; only one the reader can identify now: a card this report
     * named that lies face down today stays a back), and where a fizzled
     * spell went once it has left the stack.
     */
    private JsonArray cardsNow(AsTold once, java.util.function.Function<Card, JsonObject> shown) {
        if (once.leaving >= 0) {
            String place = whereIs(once.leaving);
            if (!"stack".equals(place)) {
                if (place != null) {
                    once.cards.get(0).getAsJsonObject().addProperty("to", place);
                }
                once.leaving = -1;
            }
        }
        JsonArray cards = once.cards.deepCopy();
        for (int i = 0; i < once.ids.size(); i++) {
            Card now = once.ids.get(i) < 0 ? null : game.findById(once.ids.get(i));
            JsonObject live = now == null ? null : shown.apply(now);
            if (live != null && live.has("known") && live.get("known").getAsBoolean()) {
                cards.get(i).getAsJsonObject().addProperty("table", "card:" + now.getId());
            }
        }
        return cards;
    }

    /** Spec 0236 (E11) -- [report]'s cards and sentence for [reader], read from the game once. */
    private AsTold readOnce(Report report, boolean main, Player reader, ReportWords.Words w,
            java.util.function.Predicate<Integer> revealedTo,
            java.util.function.Function<Card, JsonObject> shown, java.util.function.ToIntFunction<Player> seatOf) {
        AsTold once = new AsTold();
        List<String> named = new ArrayList<>();
        java.util.Set<Integer> visibleIds = new java.util.HashSet<>();
        int hidden = 0;
        JsonArray cards = once.cards;
        int n = 0;
        for (Move move : report.moves) {
            Card card = game.findById(move.cardId());
            String to = report.where.get(move.cardId());
            // Spec 0079 -- a fizzle: the spell (a copy has ceased to exist: as
            // it was), then each card it aimed at, where it is now, only while
            // this reader may see it -- its owner, a public place, or a hand it
            // went to face up (the reader watched it go there).
            if (report.kind == Kind.FIZZLE) {
                boolean spell = n == 0 && (move.from() == ZoneType.Stack || report.unpaid != null);
                Card shownCard = card != null ? card : report.cards.get(move.cardId());
                String place = card == null ? null : whereIs(move.cardId());
                // Spec 0097, item 3 -- an unpaid trigger's card, face up where
                // the reader may see it (on the table, its owner's own).
                boolean visible = shownCard != null && (report.unpaid != null
                        ? !move.faceDown() && (move.owner() == reader || publicZone(place))
                        : spell ? !move.faceDown()
                        : move.owner() == reader || publicZone(place)
                        || ("hand".equals(place) && !move.faceDown() && !drawnUnseen.contains(move.cardId())));
                if (!spell && !visible) {
                    continue;
                }
                JsonObject entry;
                if (visible) {
                    entry = shown.apply(shownCard);
                    withoutCardIds(entry);
                    named.add(shownCard.getName());
                    visibleIds.add(move.cardId());
                } else {
                    entry = new JsonObject();
                    entry.addProperty("faceDown", true);
                    entry.addProperty("known", false);
                    entry.addProperty("seat", seatOf.applyAsInt(move.owner()));
                    hidden++;
                }
                entry.addProperty("id", "action:" + report.key + ":" + n++);
                once.ids.add(visible ? move.cardId() : -1);
                if (spell && "stack".equals(place)) {
                    once.leaving = move.cardId();
                }
                if (spell && place != null && !"stack".equals(place)) {
                    entry.addProperty("to", place);
                } else if (!spell && place != null) {
                    entry.addProperty("toSaid", "in " + ReportWords.inWords(place, w.whose(move.owner()).equals("their")
                            ? move.owner().getName() + "'s" : w.whose(move.owner())));
                }
                cards.add(entry);
                continue;
            }
            // Spec 0074, Amendment 1: out of a graveyard or face-up exile, a
            // card was public as it moved -- shown as it was there, never by
            // its id (into the other player's hand it is hidden from now on).
            boolean wasPublic = report.kind == Kind.RETURN && card != null && returnedInSight(move.from(), move.faceDown());
            // Spec 0075: off the table or the stack face up, a bounced card was
            // public as it left -- shown as it was, under the report's own id.
            if (report.kind == Kind.BOUNCE && card != null && !move.faceDown()) {
                wasPublic = true;
            }
            // Spec 0075: a choice's card is kept only when it was public then
            // (Voice of All on the table; Stitch in Time on the stack, now in
            // a graveyard) -- shown as it was.
            if (report.kind == Kind.CHOICE && card != null) {
                wasPublic = true;
            }
            // Spec 0080: phased out on the battlefield, public (a face-down one stays a back).
            if (report.kind == Kind.PHASE && card != null && !move.faceDown()) {
                wasPublic = true;
            }
            // Spec 0100, item 8: the spell on the stack and its new target were
            // in view as it changed (a face-down one stays a back).
            if (report.kind == Kind.RETARGET && card != null && !move.faceDown()) {
                wasPublic = true;
            }
            // Spec 0102, item 3: the card that ended the turn or made a skip
            // was in view as it did (a face-down one stays a back).
            if ((report.kind == Kind.END_TURN || report.kind == Kind.SKIP) && card != null && !move.faceDown()) {
                wasPublic = true;
            }
            // Spec 0107: the attacker and its blockers were on the table as
            // they fought (a face-down one stays a back).
            if (report.kind == Kind.TRAMPLE_KEPT) {
                if (card == null) {
                    card = report.cards.get(move.cardId());
                }
                wasPublic = card != null && !move.faceDown();
            }
            // Spec 0097, item 4 and spec 0102, item 2: the card that restarted
            // the game, or made a player controlled, was on the table as it
            // did -- shown as it was, never where it is now.
            // Spec 0215: a chosen companion is revealed (CR 702.139a) and waits
            // face up in the command zone -- shown as it was.
            // Spec 0218: the stickered permanent, on the table as it is now.
            if (report.kind == Kind.RESTART || report.kind == Kind.CONTROL || report.kind == Kind.COMPANION
                    || report.kind == Kind.SEARCH_CONTROL
                    || report.kind == Kind.STICKER) {
                card = report.cards.get(move.cardId());
                wasPublic = card != null;
                to = null;
            }
            boolean visible = card != null
                    && (move.owner() == reader || publicZone(to) || wasPublic || revealedTo.test(move.cardId()));
            // Spec 0242: what another player found for this reader, only where the reader
            // sees it now: a public place face up, or their own hand.
            if (report.kind == Kind.SEARCHED_FOR) {
                visible = card != null && (publicZone(to) ? !card.isFaceDown() : "hand".equals(to));
            }
            JsonObject entry;
            if (visible) {
                entry = shown.apply(card);
                // Spec 0218 -- a merged (mutated) permanent's cards, what it is
                // attached to, its pair are other cards' ids, which a report
                // never carries (spec 0045; spec 0236: every report's cards).
                withoutCardIds(entry);
                // Returned in sight but face down (Missy): a plain back, as
                // every hidden card of a report is.
                if (entry.has("known") && !entry.get("known").getAsBoolean()) {
                    entry.keySet().retainAll(BACK);
                }
                named.add(card.getName());
                visibleIds.add(move.cardId());
            } else {
                entry = new JsonObject();
                entry.addProperty("faceDown", true);
                entry.addProperty("known", false);
                entry.addProperty("seat", seatOf.applyAsInt(move.owner()));
                hidden++;
            }
            // Never the card's own id: a reader could follow it (spec 0045).
            entry.addProperty("id", "action:" + report.key + ":" + n++);
            if (to != null) {
                entry.addProperty("to", to);
            }
            once.ids.add(visible ? move.cardId() : -1);
            cards.add(entry);
        }
        // Looks that moved nothing still show what was looked at, as backs.
        int backs = switch (report.kind) {
            case REORDER, SCRY -> report.count;
            case SURVEIL -> Math.max(0, report.count - report.moves.size());
            case DIG, REVEAL_TOP -> Math.max(0, report.count - report.moves.size());
            default -> 0;
        };
        for (int i = 0; i < backs; i++) {
            JsonObject entry = new JsonObject();
            entry.addProperty("faceDown", true);
            entry.addProperty("known", false);
            entry.addProperty("seat", seatOf.applyAsInt(report.subject));
            entry.addProperty("id", "action:" + report.key + ":" + n++);
            String to = switch (report.kind) {
                case REORDER -> "top";
                case SCRY -> i < report.top ? "top" : "bottom";
                case SURVEIL -> "top";
                default -> "bottom";
            };
            entry.addProperty("to", to);
            cards.add(entry);
        }
        if (main) {
            once.said = ReportWords.sentence(report, w, named, hidden, visibleIds);
        }
        return once;
    }

    private static boolean publicZone(String to) {
        return "graveyard".equals(to) || "battlefield".equals(to) || "exile".equals(to) || "stack".equals(to);
    }

}
