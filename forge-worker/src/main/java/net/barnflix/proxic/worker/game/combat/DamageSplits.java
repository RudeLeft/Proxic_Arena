package net.barnflix.proxic.worker.game.combat;

import forge.game.GameEntity;
import forge.game.card.Card;
import forge.game.combat.Combat;
import forge.game.player.Player;

import net.barnflix.proxic.worker.game.report.ActionReports;
import net.barnflix.proxic.worker.game.report.PlainWords;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;

/**
 * Dividing combat damage among blockers.
 */
public final class DamageSplits {

    private final CombatChoices choices;

    DamageSplits(CombatChoices choices) {
        this.choices = choices;
    }

    /**
     * How much damage goes where — §6.94.
     *
     * Only a choice in the cases Forge says it is: trample with
     * somewhere for the excess to go, more than one blocker, or
     * a creature that divides its damage as you choose. One
     * blocker and no trample is not a choice, and Forge's own
     * human path (PlayerControllerHuman.assignCombatDamage) assigns
     * it without asking — ported, including that a null key means
     * the defending player. Forge's extra "Trample:Planeswalker"
     * test is left out: Combat hands that attacker the player as
     * defender, never the planeswalker, so it does not fire there.
     * (Trample over planeswalkers, CR 702.19c: Forge's
     * Combat.assignAttackersDamage puts the planeswalker attacked LAST
     * in [blockers] -- the only one when unblocked -- and makes
     * [defender] its controller; see {@link #trampledWalker}.)
     *
     * When it IS a choice, it is asked ONE POINT AT A TIME.
     * That is more questions than a "distribute 5 among these"
     * widget would be, and it needs no new protocol shape, and
     * every answer is final on its own.
     *
     * Spec 0107 (owner Q5b, 2026-11-19) is the one exception: a
     * trampler's split is made for its player (lethal to each
     * blocker, the rest to the defender) unless they changed it
     * with "Change split" at declare blockers; the button is there
     * whenever trample can carry damage over, so the choice stays
     * theirs. Every other split is asked as before.
     */
    public java.util.Map<Card, Integer> assignCombatDamage(
            Card attacker,
            forge.game.card.CardCollectionView blockers,
            int damage,
            GameEntity defender,
            boolean overrideOrder) throws InterruptedException {
        java.util.Map<Card, Integer> assigned = new java.util.HashMap<>();

        boolean trampleOver =
                attacker.hasKeyword(forge.game.keyword.Keyword.TRAMPLE) && defender != null;
        boolean divides = attacker.hasKeyword(
                "You may assign CARDNAME's combat damage divided as you choose among "
                        + "defending player and/or any number of creatures they control.")
                && overrideOrder && blockers.size() > 0;
        boolean aChoice = trampleOver || blockers.size() > 1 || divides;

        if (!aChoice) {
            // Forge's own else-branch: all of it to the single
            // blocker, or to the defender when unblocked.
            assigned.put(blockers.isEmpty() ? null : blockers.get(0), damage);
            return assigned;
        }

        // Spec 0107 (owner Q5b: the one exception to "you always choose") --
        // a trampler its own player assigns: the split is made for them,
        // unless they changed it with "Change split" and that still fits.
        Combat combat = attacker.getGame().getCombat();
        if (trampleOver && !divides && !blockers.isEmpty() && combat != null && ownAttacker(attacker)) {
            DamagePlans.Plan plan = choices.host.plans().take(choices.actedForSeat, attacker.getId(), combat);
            java.util.Map<Card, Integer> made = null;
            if (plan != null && plan.fits(combat, attacker, blockers, damage)) {
                made = new java.util.HashMap<>();
                for (Card blocker : blockers) {
                    made.put(blocker, plan.toBlockers().getOrDefault(blocker.getId(), 0));
                }
                if (plan.toDefender() > 0) {
                    made.put(null, plan.toDefender());
                }
            } else if (plan == null && automatic(attacker, blockers, damage, trampledWalker(attacker, combat))) {
                made = usualSplit(attacker, blockers, damage);
            }
            // A plan that no longer fits (an Elf died: Heedless One hits for
            // less) is asked again below, filled in with the usual split
            // (spec 0107, item 7; owner decision default).
            if (made != null) {
                keptOnBlockers(attacker, blockers, damage, made, defender);
                return made;
            }
            java.util.Map<Card, Integer> asked = ask(attacker, blockers, damage, defender, assigned, true, false);
            keptOnBlockers(attacker, blockers, damage, asked, defender);
            return asked;
        }
        return ask(attacker, blockers, damage, defender, assigned, trampleOver, divides);
    }

    /** Today's damage question (item 5's one window), one point at a time. */
    private java.util.Map<Card, Integer> ask(Card attacker, forge.game.card.CardCollectionView blockers, int damage,
            GameEntity defender, java.util.Map<Card, Integer> assigned, boolean trampleOver, boolean divides)
            throws InterruptedException {
        com.google.gson.JsonObject how = new com.google.gson.JsonObject();
        how.add("damage", fightJson(attacker, blockers, damage, defender, trampleOver, divides));
        com.google.gson.JsonObject before = choices.host.questionFacts.arrange();
        choices.host.questionFacts.arranging(how);
        try {
            return assignByPoint(attacker, blockers, damage, defender, assigned, trampleOver, divides);
        } finally {
            choices.host.questionFacts.arranging(before);
        }
    }

    /**
     * Owner 2026-11-01 (item 5) -- the whole fight, for the page's one
     * window: how much there is, each blocker in Forge's order with
     * what it still needs to die (Forge's own reading, allLethal), and
     * whether the player can take some (trample, or a creature that
     * divides as it chooses). The questions stay one point at a time;
     * the page answers them from the split the player made.
     */
    static com.google.gson.JsonObject fightJson(Card attacker, Iterable<Card> blockers, int damage,
            GameEntity defender, boolean trampleOver, boolean divides) {
        com.google.gson.JsonObject fight = new com.google.gson.JsonObject();
        fight.addProperty("damage", damage);
        fight.addProperty("attacker", "card:" + attacker.getId());
        com.google.gson.JsonArray order = new com.google.gson.JsonArray();
        for (Card blocker : blockers) {
            com.google.gson.JsonObject one = new com.google.gson.JsonObject();
            one.addProperty("card", "card:" + blocker.getId());
            one.addProperty("lethal", lethal(attacker, blocker));
            order.add(one);
        }
        fight.add("blockers", order);
        if (trampleOver) {
            fight.addProperty("trample", true);
        } else if (divides && defender != null) {
            fight.addProperty("divides", true);
        }
        return fight;
    }

    /** Spec 0107 -- "Change split": a priority option per trampler that can trample over. */
    public static final String SPLIT = "split:card:";

    /** Spec 0107 -- the attacker is its own player's to assign (not Defensive Formation's defender). */
    private boolean ownAttacker(Card attacker) {
        Player controller = attacker.getController();
        return controller != null && controller.getView().equals(choices.viewer);
    }

    /**
     * Spec 0107 -- the split is made without asking: when the trampler can
     * trample over (its damage beats its blockers' total lethal: the same
     * test as the stop that offers "Change split"), or when one blocker
     * takes it all (no excess, one blocker: there is nothing to choose).
     * Two or more blockers and no excess: which of them dies is a real
     * choice with no "Change split" offered, so it is asked as today.
     *
     * Spec 0162 -- [walker], when not null, is the planeswalker a trampler
     * over planeswalkers attacks, which Forge puts last in [blockers]. It is
     * not a blocker: the test is the real blockers' (so an unblocked one is
     * always made for the player, and one blocker plus the walker is the
     * one-blocker case), and the usual split then gives the walker its
     * loyalty before any goes to its controller.
     */
    static boolean automatic(Card attacker, Iterable<Card> blockers, int damage, Card walker) {
        List<Card> real = new ArrayList<>();
        for (Card blocker : blockers) {
            if (!blocker.equals(walker)) {
                real.add(blocker);
            }
        }
        return damage > totalLethal(attacker, real) || real.size() <= 1;
    }

    /**
     * Spec 0162 (CR 702.19c) -- the planeswalker [attacker] tramples over
     * to its controller, or null: Forge's own test in
     * Combat.assignAttackersDamage (the "Trample:Planeswalker" keyword and a
     * planeswalker, not a battle, as what it attacks). When there is one,
     * Forge hands assignCombatDamage the blockers with that planeswalker
     * last (alone when unblocked) and its controller as the defender.
     */
    static Card trampledWalker(Card attacker, Combat combat) {
        if (combat == null || !attacker.hasKeyword("Trample:Planeswalker")) {
            return null;
        }
        return combat.getDefenderByAttacker(attacker) instanceof Card walker && !walker.isBattle() ? walker : null;
    }

    /**
     * Spec 0162 -- what [attacker]'s damage is split among, as Forge will
     * hand it over at damage: its blockers, then the planeswalker it
     * tramples over (spec 0107's split covered the blockers only, so a plan
     * made at declare blockers never fit and the player was asked again).
     */
    static forge.game.card.CardCollection damageOrder(Card attacker, Combat combat) {
        forge.game.card.CardCollection order = new forge.game.card.CardCollection(combat.getBlockers(attacker));
        Card walker = trampledWalker(attacker, combat);
        if (walker != null) {
            order.add(walker);
        }
        return order;
    }

    /** Who the damage past the split goes to: the walker's controller when it tramples over (spec 0162). */
    private static GameEntity splitDefender(Card attacker, Combat combat) {
        return trampledWalker(attacker, combat) != null ? combat.getDefenderPlayerByAttacker(attacker)
                : combat.getDefenderByAttacker(attacker);
    }

    /** What all of [blockers] still need to die from [attacker], together. */
    static int totalLethal(Card attacker, Iterable<Card> blockers) {
        int total = 0;
        for (Card blocker : blockers) {
            total += lethal(attacker, blocker);
        }
        return total;
    }

    /**
     * Spec 0107 (Q5b) -- the usual split: each blocker in Forge's order its
     * lethal (deathtouch 1, damage already marked counted: {@link #lethal},
     * Forge's own reading), the rest to the defender. Lethal-first holds by
     * construction (CR 702.19b), and Forge checks the map it is given.
     */
    static java.util.Map<Card, Integer> usualSplit(Card attacker, Iterable<Card> blockers, int damage) {
        java.util.Map<Card, Integer> out = new java.util.HashMap<>();
        int left = damage;
        for (Card blocker : blockers) {
            int give = Math.min(lethal(attacker, blocker), left);
            out.put(blocker, give);
            left -= give;
        }
        // Something left means every blocker got its whole lethal: the rest
        // tramples over (a null key is Forge's "the defender").
        if (left > 0) {
            out.put(null, left);
        }
        return out;
    }

    /** Spec 0107 -- the usual split as the page reads it: {"blockers": [n...], "player": n}. */
    static com.google.gson.JsonObject usualJson(Card attacker, Iterable<Card> blockers, int damage) {
        java.util.Map<Card, Integer> split = usualSplit(attacker, blockers, damage);
        com.google.gson.JsonObject out = new com.google.gson.JsonObject();
        com.google.gson.JsonArray each = new com.google.gson.JsonArray();
        for (Card blocker : blockers) {
            each.add(split.getOrDefault(blocker, 0));
        }
        out.add("blockers", each);
        out.addProperty("player", split.getOrDefault(null, 0));
        return out;
    }

    /**
     * Spec 0107 -- the attackers [player] may change the split of now: on its
     * own turn, at declare blockers, each of its attackers with trample that
     * is blocked and whose damage beats its blockers' total lethal (it can
     * trample over). Only the public board: trample, the blocks, power and
     * damage marked -- never a hand (Risks 2).
     *
     * Spec 0162 (owner 2026-12-07, "Add the choice") -- a trampler over
     * planeswalkers attacking a planeswalker too, blocked or NOT: blocked,
     * when its damage beats its blockers' total lethal (some can go past
     * them, to the walker or beyond); unblocked, when it beats the walker's
     * loyalty (some can reach the walker's controller, CR 702.19c).
     */
    public static List<Card> trampleSplits(Player player, forge.game.Game game) {
        List<Card> out = new ArrayList<>();
        if (game.getPhaseHandler().getPhase() != forge.game.phase.PhaseType.COMBAT_DECLARE_BLOCKERS
                || !player.equals(game.getPhaseHandler().getPlayerTurn())) {
            return out;
        }
        Combat combat = game.getCombat();
        if (combat == null) {
            return out;
        }
        try {
            for (Card attacker : combat.getAttackers()) {
                if (!player.equals(attacker.getController())
                        || !attacker.hasKeyword(forge.game.keyword.Keyword.TRAMPLE)
                        || combat.getDefenderByAttacker(attacker) == null) {
                    continue;
                }
                forge.game.card.CardCollectionView blockers = combat.getBlockers(attacker);
                Card walker = trampledWalker(attacker, combat);
                if (walker != null) {
                    int damage = attacker.getNetCombatDamage();
                    if (blockers.isEmpty() ? damage > lethal(attacker, walker)
                            : damage > totalLethal(attacker, blockers)) {
                        out.add(attacker);
                    }
                    continue;
                }
                if (!combat.isBlocked(attacker)) {
                    continue;
                }
                if (blockers.isEmpty()
                        || attacker.getNetCombatDamage() <= totalLethal(attacker, blockers)) {
                    continue;
                }
                out.add(attacker);
            }
        } catch (RuntimeException e) {
            System.err.println("proxic: trample splits not read: " + e);
        }
        return out;
    }

    /** Spec 0107 -- the "Change split" option's fight: today's, plus the split made for the player. */
    public static com.google.gson.JsonObject splitFight(Card attacker, Combat combat) {
        // Spec 0162: the planeswalker trampled over is in it, last.
        forge.game.card.CardCollectionView blockers = damageOrder(attacker, combat);
        int damage = attacker.getNetCombatDamage();
        com.google.gson.JsonObject fight =
                fightJson(attacker, blockers, damage, splitDefender(attacker, combat), true, false);
        fight.add("usual", usualJson(attacker, blockers, damage));
        return fight;
    }

    /**
     * Spec 0107 -- "Change split" chosen: today's damage question for
     * [attacker], asked now; the answer is kept (DamagePlans) for damage.
     * Nothing goes to Forge: it is not a game action.
     */
    public void changeSplit(Card attacker, Combat combat) throws InterruptedException {
        // Spec 0162: the planeswalker trampled over is split to as Forge will
        // hand it over at damage (last), so the plan fits there; the player
        // past it is the walker's controller.
        forge.game.card.CardCollectionView blockers = damageOrder(attacker, combat);
        int damage = attacker.getNetCombatDamage();
        GameEntity defender = splitDefender(attacker, combat);
        java.util.Map<Card, Integer> answer =
                ask(attacker, blockers, damage, defender, new java.util.HashMap<>(), true, false);
        java.util.Map<Integer, Integer> toBlockers = new java.util.HashMap<>();
        List<Integer> ids = new ArrayList<>();
        for (Card blocker : blockers) {
            ids.add(blocker.getId());
            toBlockers.put(blocker.getId(), answer.getOrDefault(blocker, 0));
        }
        choices.host.plans().put(choices.actedForSeat, attacker.getId(),
                new DamagePlans.Plan(combat, ids, damage, toBlockers, answer.getOrDefault(null, 0)));
    }

    /**
     * Spec 0107 (Q5c A) -- trample was possible and the extra was kept on
     * the blockers (only by a split the player made, never the usual
     * one): the defending player's report (ActionReports, TRAMPLE_KEPT).
     */
    private void keptOnBlockers(Card attacker, forge.game.card.CardCollectionView blockers, int damage,
            java.util.Map<Card, Integer> split, GameEntity defender) {
        int excess = damage - totalLethal(attacker, blockers);
        int over = split.getOrDefault(null, 0);
        if (excess <= 0 || over >= excess) {
            return;
        }
        ActionReports reports = choices.host.actions();
        Player defending = defender instanceof Player p ? p
                : defender instanceof Card c ? c.getController() : null;
        if (reports != null && defending != null) {
            reports.trampleKept(attacker, blockers, split, defending, damage);
        }
    }

    /** What [blocker] still needs to die from [attacker] -- as allLethal reads it. */
    static int lethal(Card attacker, Card blocker) {
        int need = Math.max(0, blocker.getLethalDamage());
        if (blocker.isPlaneswalker()) {
            return blocker.getCurrentLoyalty();
        }
        if (attacker.hasKeyword(forge.game.keyword.Keyword.DEATHTOUCH)) {
            return Math.min(need, 1);
        }
        return need;
    }

    /** The questions themselves, one point at a time. */
    private java.util.Map<Card, Integer> assignByPoint(
            Card attacker,
            forge.game.card.CardCollectionView blockers,
            int damage,
            GameEntity defender,
            java.util.Map<Card, Integer> assigned,
            boolean trampleOver,
            boolean divides) throws InterruptedException {
        for (int point = 0; point < damage; point++) {
            LinkedHashMap<String, Card> byId = new LinkedHashMap<>();
            LinkedHashMap<String, String> labels = new LinkedHashMap<>();
            for (Card blocker : blockers) {
                String id = "damage:card:" + blocker.getId();
                byId.put(id, blocker);
                labels.put(id, choices.describe(blocker)
                        + ": " + assigned.getOrDefault(blocker, 0) + " damage so far");
            }
            // A null key is Forge's way of saying "the defending player".
            // Trample reaches them only once every blocker has lethal
            // damage (CR 702.19b) -- Forge takes whatever map it is given,
            // and its own screen enforces this (VAssignCombatDamage
            // .canAssignTo), so this must. A creature that divides its
            // damage as it chooses may give the player any of it.
            if ((trampleOver && allLethal(attacker, blockers, assigned)) || (divides && defender != null)) {
                labels.put("damage:defender", String.valueOf(defender)
                        // Spec 0113 (W1-221) -- "(trample)" only when it is trample.
                        + ": " + assigned.getOrDefault(null, 0) + " damage so far"
                        + (trampleOver && allLethal(attacker, blockers, assigned) ? " (trample)" : ""));
            }

            String choice =
                    choices.host.gate().ask(
                            choices.actedForSeat,
                            choices.authorisedSeat,
                            "assignCombatDamage",
                            new ArrayList<>(labels.keySet()),
                            true,
                            "Assign damage " + (point + 1) + " of " + damage
                                    + " from " + PlainWords.said(attacker) + ".",
                            pending -> choices.host.publishDecision(pending, labels));

            if ("damage:defender".equals(choice)) {
                assigned.merge(null, 1, Integer::sum);
                continue;
            }
            Card target = byId.get(choice);
            if (target == null) {
                // Mandatory, so this means the board moved. Put
                // the rest where it certainly can go.
                target = blockers.isEmpty() ? null : blockers.get(0);
            }
            assigned.merge(target, 1, Integer::sum);
        }
        return assigned;
    }

    /**
     * Every blocker has been assigned lethal damage -- Forge's own reading
     * (VAssignCombatDamage.getDamageToKill): what it still needs to die,
     * after damage already marked; 1 from a deathtouch attacker (CR
     * 702.2c); a planeswalker's loyalty.
     */
    static boolean allLethal(Card attacker, forge.game.card.CardCollectionView blockers,
            java.util.Map<Card, Integer> assigned) {
        boolean deathtouch = attacker.hasKeyword(forge.game.keyword.Keyword.DEATHTOUCH);
        for (Card blocker : blockers) {
            int lethal = Math.max(0, blocker.getLethalDamage());
            if (blocker.isPlaneswalker()) {
                lethal = blocker.getCurrentLoyalty();
            } else if (deathtouch) {
                lethal = Math.min(lethal, 1);
            }
            if (assigned.getOrDefault(blocker, 0) < lethal) {
                return false;
            }
        }
        return true;
    }
}
