package net.barnflix.proxic.worker.game.run;

import forge.game.Game;
import forge.game.combat.Combat;
import forge.game.combat.CombatUtil;
import forge.game.cost.CostSacrifice;
import forge.game.phase.PhaseType;
import forge.game.player.Player;
import forge.game.spellability.SpellAbility;

import net.barnflix.proxic.worker.game.report.PlainWords;

import java.util.Collection;
import java.util.Map;
import java.util.Set;

/**
 * Priority stops — spec 0035 (was PHASE_07 §7.53, AMENDMENT 13).
 *
 * Whether a player is ASKED a priority question, or passed for. Forge
 * offers priority at almost every step of every turn, and an untapped
 * land always has something to offer (tap it for mana), so without
 * this both players answered about eighteen questions a turn, five in
 * six of them at a moment where nothing could matter (measured on a
 * real eight-turn game, 2026-10-21).
 *
 * Two rules keep this inside FORGE-RULE:
 *
 *  1. Only a PRIORITY PASS is ever automatic. This is consulted by the
 *     priority question alone; targets, payments, blocks, modes and
 *     every other question are always asked.
 *  2. ONE RULE for every player (owner 2026-10-29, replacing per-step
 *     settings): never pass a moment where the player holds something
 *     they could play and the moment can matter. A seat the rule is not
 *     on for is asked every time -- what every Mechanics Lab check that
 *     drives the worker directly still gets.
 *
 * Nothing here decides what is legal. The options are Forge's; this
 * only decides whether to show them now.
 */
public final class PriorityStops {

    /** The moments of your own turn the rule stops at, with something to do. */
    private static final Set<PhaseType> OWN = Set.of(
            PhaseType.MAIN1,
            PhaseType.COMBAT_DECLARE_ATTACKERS,
            PhaseType.COMBAT_DECLARE_BLOCKERS,
            PhaseType.MAIN2);

    /** The moments of the opponent's turn the rule stops at, with something to do. */
    private static final Set<PhaseType> OPPONENT = Set.of(
            PhaseType.COMBAT_BEGIN,
            PhaseType.COMBAT_DECLARE_ATTACKERS,
            PhaseType.COMBAT_DECLARE_BLOCKERS,
            PhaseType.END_OF_TURN);

    private final Set<Integer> ruled = java.util.concurrent.ConcurrentHashMap.newKeySet();

    /** The rule applies to `seat` (the server sends it for every player). */
    public void follow(int seat) {
        ruled.add(seat);
    }

    /** Any seat follows the rule: the board then hears of every step, asked or not. */
    public boolean active() {
        return !ruled.isEmpty();
    }

    /**
     * Spec 0005 -- this priority question is a response window: the seat
     * follows the rule (the page knows how to count down), answers for
     * itself, and the top of the stack is its OWN spell, ability or
     * trigger. Never for the opponent's: those are always asked plainly.
     */
    public boolean responseWindow(int seat, Player player, Game game, boolean controlled) {
        if (!ruled.contains(seat) || controlled || game.getStack().isEmpty()) {
            return false;
        }
        SpellAbility top = game.getStack().peekAbility();
        return top != null && player.equals(top.getActivatingPlayer());
    }

    /**
     * Whether to ask `seat` this priority question.
     *
     * @param controlled the question is answered by somebody else
     *                   (Mindslaver): always asked, never passed for
     * @param options    what Forge offers right now
     * @param unpayable  which of them Forge's payment check says cannot be
     *                   paid now (§7.54); a hint for "anything to do"
     * @param splitOpen  spec 0107 -- on the seat's own turn at declare
     *                   blockers, one of its blocked tramplers can trample
     *                   over (CombatChoices#trampleSplits, the public board
     *                   only): asked even with nothing else to do, so the
     *                   player can see "Change split" before damage
     */
    public boolean shouldAsk(int seat, Player player, Game game, boolean controlled,
                      Map<String, SpellAbility> options, Collection<String> unpayable, boolean splitOpen) {
        if (!ruled.contains(seat) || controlled || splitOpen) {
            return true;
        }
        boolean stackFull = !game.getStack().isEmpty();
        PhaseType phase = game.getPhaseHandler().getPhase();

        int todo = somethingToDo(options, unpayable, stackFull, phase);
        boolean somethingToDo = todo > 0;
        // A card that only works in this step (Forge's own "ActivationPhases"
        // restriction: "only during your upkeep", "only during combat"):
        // this step is its only chance (spec 0035, gap 3).
        boolean onlyNow = todo > 1;
        if (!somethingToDo) {
            return false;
        }

        // Something on the stack: anything you could do is a reason to ask,
        // whoever put it there -- the opponent's always plainly, your own as
        // a response window (spec 0005) the page counts down.
        if (stackFull || onlyNow || phase == null) {
            return true;
        }

        boolean ownTurn = player.equals(game.getPhaseHandler().getPlayerTurn());
        if (!(ownTurn ? OWN : OPPONENT).contains(phase)) {
            return false;
        }
        // A combat step only matters when there is a combat.
        if (phase == PhaseType.COMBAT_DECLARE_ATTACKERS || phase == PhaseType.COMBAT_DECLARE_BLOCKERS) {
            Combat combat = game.getCombat();
            return combat != null && !combat.getAttackers().isEmpty();
        }
        // Before they attack only matters when something could attack.
        if (phase == PhaseType.COMBAT_BEGIN) {
            return CombatUtil.canAttack(game.getPhaseHandler().getPlayerTurn());
        }
        return true;
    }

    /** Spec 0236 -- an ability of another player's permanent that this player may activate (Leonin Arbiter). */
    private static boolean theirs(SpellAbility sa) {
        forge.game.card.Card host = sa.getHostCard();
        return host != null && host.isInPlay() && host.getController() != sa.getActivatingPlayer();
    }

    /**
     * Spec 0236 (IGNORE) -- it is there at every priority, so on its own it is
     * a reason to stop only where it is used: the player's own main phases (to
     * ignore Damping Engine before playing a card), and a combat its permanent
     * is in (Oona's Prowler attacking). Anywhere else it is offered whenever
     * the player is asked for another reason, and the pace is as before.
     */
    private static boolean theirsMattersNow(SpellAbility sa, boolean stackFull, PhaseType phase) {
        if (stackFull || phase == null) {
            return false;
        }
        Player player = sa.getActivatingPlayer();
        Game game = player.getGame();
        if (phase.isMain()) {
            return game.getPhaseHandler().isPlayerTurn(player);
        }
        Combat combat = game.getCombat();
        return combat != null && (combat.isAttacking(sa.getHostCard()) || combat.isBlocking(sa.getHostCard()));
    }

    /**
     * 0 when nothing offered is worth stopping for, 1 when something is, 2
     * when one of those works only in this step.
     */
    private static int somethingToDo(Map<String, SpellAbility> options, Collection<String> unpayable,
                                     boolean stackFull, PhaseType phase) {
        int todo = 0;
        for (Map.Entry<String, SpellAbility> option : options.entrySet()) {
            SpellAbility sa = option.getValue();
            if (theirs(sa) && !theirsMattersNow(sa, stackFull, phase)) {
                continue;
            }
            if (sa.isManaAbility()) {
                // Tapping a land with nothing to spend the mana on is never
                // a reason to stop: mana empties between steps. Sacrificing
                // for mana is (Ashnod's Altar), while something on the stack
                // could be answered by it (spec 0035, gap 4).
                if (stackFull && sa.getPayCosts() != null
                        && sa.getPayCosts().hasSpecificCostType(CostSacrifice.class)) {
                    todo = Math.max(todo, 1);
                }
                continue;
            }
            if (!sa.isLandAbility() && unpayable.contains(option.getKey())) {
                continue;
            }
            todo = Math.max(todo, 1);
            Set<PhaseType> phases = sa.getRestrictions() == null ? null : sa.getRestrictions().getPhases();
            if (phases != null && !phases.isEmpty() && phase != null && phases.contains(phase)) {
                todo = 2;
            }
        }
        return todo;
    }

    /**
     * Spec 0061, item 2 -- how long the page sees each step of a turn passed
     * for its player because nothing could be played: the steps move where
     * the player can see them instead of jumping to the end in a tenth of a
     * second. Within the brief's "0.4 s at most" (the canvas played them at
     * about half a second); only on that player's own turn, only while the
     * stack is empty, so the opponent's turn and every question are as fast
     * as before.
     */
    public static final long STEP_PAUSE_MS = 400;

    /** Spec 0061, item 2 -- seat to the turn number it is being passed for. */
    private final Map<Integer, Integer> passingTurn = new java.util.concurrent.ConcurrentHashMap<>();

    /** Spec 0097, item 2 -- seat to why its turn is being passed ("Two lands; no land in hand"). */
    private final Map<Integer, String> passingWhy = new java.util.concurrent.ConcurrentHashMap<>();

    /**
     * Spec 0061, item 2; spec 0097, item 2 (owner: A, on the act button);
     * spec 0124 (owner 2026-11-27, Q1 "Every step") -- this priority
     * question was NOT asked (shouldAsk said no). Re-checked at every such
     * point of the seat's own turn from Main 1 on, with an empty stack:
     * nothing it could play, and its turn is being passed for it, with the
     * reason as it is NOW (the boards say so: {@link #passingFor}; the
     * steps pause: pausing); something it could play, and it is not (gone,
     * full speed). It may come back later the same turn, at any step, with
     * a fresh reason. True when what the boards say changed, so they are
     * sent now. Words only: nothing here decides anything, and nothing here
     * changes which questions are asked ({@link #shouldAsk} alone does).
     */
    public boolean passedTurn(int seat, Player player, Game game, boolean controlled,
                       Map<String, SpellAbility> options, Collection<String> unpayable) {
        if (!ruled.contains(seat) || controlled) {
            return false;
        }
        PhaseType phase = game.getPhaseHandler().getPhase();
        return recheck(seat, game.getPhaseHandler().getTurn(),
                player.equals(game.getPhaseHandler().getPlayerTurn()), phase, game.getStack().isEmpty(),
                somethingToDo(options, unpayable, false, phase) == 0, () -> reasonOf(player));
    }

    /**
     * Spec 0124 -- the rule of {@link #passedTurn} as plain state (its unit
     * tests drive this): [nothing] is "nothing the seat could play here",
     * [why] the reason, read only when it is.
     *
     * Only on the seat's own turn, from Main 1 on (before it, the turn's
     * draw is still to come; UPKEEP and DRAW end the last turn's, pausing),
     * and only with an empty stack: on the stack only instants are offered,
     * so "nothing" there says nothing about the turn, and the reason waits
     * for the stack to empty (the active player is given priority again
     * then, and this runs again).
     */
    boolean recheck(int seat, int turn, boolean ownTurn, PhaseType phase, boolean stackEmpty, boolean nothing,
                    java.util.function.Supplier<String> why) {
        if (!ownTurn || !stackEmpty || phase == null || !phase.isAfter(PhaseType.DRAW)) {
            return false;
        }
        if (!nothing) {
            return clear(seat); // something to play now: "Passing" goes
        }
        if (Integer.valueOf(turn).equals(declinedTurn.get(seat))) {
            // Owner 2026-11-28 ("Ordinary button"): she passed up something
            // she could play this turn; "Passing" stays away until it ends.
            return clear(seat);
        }
        String reason = why.get();
        Integer wasTurn = passingTurn.put(seat, turn);
        String wasWhy = passingWhy.put(seat, reason);
        return !(Integer.valueOf(turn).equals(wasTurn) && reason.equals(wasWhy));
    }

    /**
     * Spec 0124 (Q1 "Every step") -- [seat] is being ASKED a priority
     * question: it has something to play (or is answered for), so its turn
     * is no longer being passed for it. The boards sent with the question
     * (GameHost#publishDecision) no longer say "Passing". True when it was.
     */
    public boolean asked(int seat) {
        return clear(seat);
    }

    /**
     * Spec 0124, owner answer 2026-11-28 ("Ordinary button", Option B) --
     * seat to the turn in which it answered a priority question of its own
     * turn by passing, while that question offered something it could play
     * (Air Elemental at Main 2, End turn pressed). For the rest of that turn
     * "Passing" does not come back ({@link #recheck}): the End step shows the
     * ordinary button at full speed, as in 1.76.0. Gone with the turn.
     */
    private final Map<Integer, Integer> declinedTurn = new java.util.concurrent.ConcurrentHashMap<>();

    /**
     * Spec 0124, owner 2026-11-28 -- [seat] was ASKED this priority question
     * and passed. Words and pauses only: nothing here changes which
     * questions are asked ({@link #shouldAsk} alone does).
     */
    public void passedWhenAsked(int seat, Player player, Game game, boolean controlled,
                         Map<String, SpellAbility> options, Collection<String> unpayable) {
        if (!ruled.contains(seat) || controlled) {
            return;
        }
        PhaseType phase = game.getPhaseHandler().getPhase();
        declined(seat, game.getPhaseHandler().getTurn(), player.equals(game.getPhaseHandler().getPlayerTurn()),
                somethingToDo(options, unpayable, !game.getStack().isEmpty(), phase) > 0);
    }

    /** The same, as plain state (its unit tests): [couldPlay] the question offered something playable. */
    void declined(int seat, int turn, boolean ownTurn, boolean couldPlay) {
        if (ownTurn && couldPlay) {
            declinedTurn.put(seat, turn);
        }
    }

    private boolean clear(int seat) {
        passingWhy.remove(seat);
        return passingTurn.remove(seat) != null;
    }

    /** Spec 0061, item 2 -- the reason, from the seat's own lands and hand only (never the other seat's). */
    private static String reasonOf(Player player) {
        int lands = player.getLandsInPlay().size();
        int inHand = 0;
        for (forge.game.card.Card card : player.getCardsIn(forge.game.zone.ZoneType.Hand)) {
            if (card.isLand()) {
                inHand++;
            }
        }
        return nothingToPlay(lands, inHand, player.getLandsPlayedThisTurn() > 0);
    }

    /**
     * Spec 0097, item 2 -- for the seat's own board: its turn is being passed
     * for it now ({turn, why}), or null. Only during that very turn, the seat
     * the active player: gone at the turn line. Spec 0124: and only while the
     * last check said so (passedTurn, asked).
     */
    com.google.gson.JsonObject passingFor(int seat, Player player, Game game) {
        return passingFor(seat, game.getPhaseHandler().getTurn(),
                player.equals(game.getPhaseHandler().getPlayerTurn()));
    }

    /** The same, as plain state (spec 0124's unit tests). */
    com.google.gson.JsonObject passingFor(int seat, int turnNow, boolean ownTurn) {
        Integer turn = passingTurn.get(seat);
        String why = passingWhy.get(seat);
        if (turn == null || why == null || turn != turnNow || !ownTurn) {
            return null;
        }
        com.google.gson.JsonObject out = new com.google.gson.JsonObject();
        out.addProperty("turn", turn);
        out.addProperty("why", why);
        return out;
    }

    /** Spec 0061, item 2 -- the seat's own turn is being passed for it now: pause at this step. */
    public boolean pausing(int seat, Player player, Game game) {
        PhaseType phase = game.getPhaseHandler().getPhase();
        if (phase == PhaseType.UPKEEP || phase == PhaseType.DRAW) {
            // A new turn (or a restarted game's: Karn counts turns from 1
            // again): whatever was being passed is over.
            passingTurn.remove(seat);
            // And a turn passed up in is over too (a declined mark of this
            // very turn, from its upkeep, stays; a restarted game's goes).
            int now = game.getPhaseHandler().getTurn();
            declinedTurn.computeIfPresent(seat, (k, turn) -> turn == now ? turn : null);
            return false;
        }
        Integer passing = passingTurn.get(seat);
        return passing != null && passing == game.getPhaseHandler().getTurn()
                && player.equals(game.getPhaseHandler().getPlayerTurn())
                && game.getStack().isEmpty();
    }

    /**
     * Spec 0061, item 2; spec 0097, item 2 -- why the turn is passing, for
     * the act button's "Passing · Nothing to play: Two lands; no land in
     * hand" (this returns only "Two lands; no land in hand"): how many
     * lands, and why no land comes from the hand (none there, or the land
     * for the turn already played). A creature that could attack is not
     * said: that question is still asked, on the same button.
     */
    public static String nothingToPlay(int lands, int landsInHand, boolean landPlayed) {
        // Spec 0113 (W1-246) -- "Two lands; no land in hand", one voice throughout.
        String have = lands == 0 ? "No lands" : PlainWords.capital(PlainWords.count(lands, "land"));
        String hand = landsInHand == 0
                ? "no land in hand"
                : landPlayed ? "a land already played this turn" : "no land you can play";
        return have + "; " + hand;
    }
}
