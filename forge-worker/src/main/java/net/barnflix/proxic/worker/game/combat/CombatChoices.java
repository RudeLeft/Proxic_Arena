package net.barnflix.proxic.worker.game.combat;

import forge.game.GameEntity;
import forge.game.card.Card;
import forge.game.combat.Combat;
import forge.game.combat.CombatUtil;
import forge.game.player.Player;
import forge.game.zone.ZoneType;

import net.barnflix.proxic.worker.game.report.ActionReports;
import net.barnflix.proxic.worker.game.run.DecisionGate;
import net.barnflix.proxic.worker.game.run.GameHost;
import net.barnflix.proxic.worker.game.report.PlainWords;
import net.barnflix.proxic.worker.game.report.EngineWords;
import net.barnflix.proxic.worker.game.view.CardNames;
import net.barnflix.proxic.worker.game.ask.WhyNot;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;

/**
 * Attacking and blocking — PHASE_06 §6.94, §6.50, FORGE-RULE.
 *
 * Combat is the part of Magic with the most choices per turn and
 * the fewest that a client may make on a player's behalf. Who
 * attacks, who they attack, and who blocks what are all the
 * player's; whether any of it is LEGAL is Forge's, through
 * `CombatUtil.canAttack` and `CombatUtil.canBlock`. Nothing here
 * decides legality from flying, menace, defender, summoning sickness
 * or tap state — asking Forge is both correct and shorter (menace is
 * read only to word a refusal).
 *
 * Declared one creature at a time rather than as a set. That is
 * how a player does it and it needs no new protocol shape; any
 * creature declared can be taken back until "Done" (spec 0042).
 * "Done" (a pass) ends the step once Forge accepts the whole
 * declaration, which is why these decisions are NOT mandatory —
 * declining to attack is a real and common answer.
 *
 * Forge's own human input re-checks legality as each attacker is
 * added, because adding one can make another illegal. This does
 * the same by rebuilding the candidate list every round.
 *
 * And it checks the WHOLE declaration when the player says "done",
 * as Forge's human input does (CombatUtil.validateAttackers and
 * validateBlocks) -- Forge's game loop does not check blocks again.
 * Without it one creature could block a creature with menace (owner
 * report, 2026-10-21). A declaration Forge refuses is not taken:
 * Forge's reason goes to the player, who is asked again and may take
 * any creature back out of combat ("unattack:" / "unblock:" options,
 * also a click on that creature on the board).
 */
public final class CombatChoices {

    private final GameHost host;
    private final int actedForSeat;
    private final int authorisedSeat;
    /** Whose question it is: names follow what THEY may know (P6-I). */
    private final forge.game.player.PlayerView viewer;

    public CombatChoices(GameHost host, int actedForSeat, int authorisedSeat, forge.game.player.PlayerView viewer) {
        this.host = host;
        this.actedForSeat = actedForSeat;
        this.authorisedSeat = authorisedSeat;
        this.viewer = viewer;
    }

    /**
     * Who attacks, and what they attack.
     *
     * Two questions per attacker, and the second is skipped when
     * there is only one thing to attack — which in a two-player
     * game is almost always true, so it is almost always one
     * click per creature.
     */
    /**
     * Spec 0177 (Decision 39) -- while the attackers are being chosen,
     * only the seat choosing sees them (GameHost.declaring); everyone sees
     * them once the declaration is done.
     */
    public void declareAttackers(Player attacker, Combat combat) throws InterruptedException {
        host.declaring(authorisedSeat, false);
        try {
            declareAttackersAsked(attacker, combat);
        } finally {
            host.declared();
        }
    }

    private void declareAttackersAsked(Player attacker, Combat combat) throws InterruptedException {
        List<GameEntity> defenders = new ArrayList<>();
        combat.getDefenders().forEach(defenders::add);
        if (defenders.isEmpty()) {
            return;
        }

        while (true) {
            LinkedHashMap<String, Card> byId = new LinkedHashMap<>();
            LinkedHashMap<String, String> labels = new LinkedHashMap<>();
            LinkedHashMap<String, Card> takeBack = new LinkedHashMap<>();
            java.util.Map<String, String> why = new java.util.HashMap<>();
            // Spec 0239 (G3) -- what the creatures offered can attack, for the page's clicks.
            java.util.Set<GameEntity> attackable = new java.util.LinkedHashSet<>();
            for (Card creature : attacker.getCardsIn(ZoneType.Battlefield)) {
                if (combat.isAttacking(creature)) {
                    String back = UNATTACK + creature.getId();
                    takeBack.put(back, creature);
                    labels.put(back, "Stop attacking with " + describe(creature));
                    continue;
                }
                // FORGE decides whether it can attack anything at
                // all. Re-asked every round because declaring one
                // attacker can change the answer for another.
                List<GameEntity> legal = attackableBy(creature, defenders);
                attackable.addAll(legal);
                if (legal.isEmpty()) {
                    if (creature.isCreature()) {
                        why.put("card:" + creature.getId(), WhyNot.attack(creature));
                    }
                    continue;
                }
                String id = "attacker:card:" + creature.getId();
                byId.put(id, creature);
                labels.put(id, describe(creature));
            }
            if (byId.isEmpty() && takeBack.isEmpty()) {
                // Nothing to attack with and nothing declared: no question.
                return;
            }
            // Spec 0042 (owner 2026-10-30): nothing more to add is not
            // "done". The last creature declared can still be taken back,
            // so the question stays open until the player says so -- with
            // one possible attacker the first click used to be final.
            // PHASE_07 AMENDMENT 13 — "All attack", as MTG Arena has: every
            // creature still offered, in one answer. Last, and naming no
            // card, so an answer that takes the first option, or picks a
            // creature by its card, means what it always meant.
            java.util.List<String> offered = new ArrayList<>(byId.keySet());
            if (byId.size() >= 2) {
                offered.add(ALL_ATTACK);
                labels.put(ALL_ATTACK, "All attack");
            }
            // Last, so the first option is still an attacker.
            offered.addAll(takeBack.keySet());
            host.questionFacts.offerUnavailable(why);

            com.google.gson.JsonObject before = host.questionFacts.arrange();
            host.questionFacts.arranging(attackLayout(attackable));
            String choice;
            try {
                choice = host.gate().ask(
                        actedForSeat,
                        authorisedSeat,
                        "declareAttackers",
                        offered,
                        false,
                        // Spec 0172 (proposal 3c row 13) -- one line everywhere.
                        ATTACK_PROMPT,
                        pending -> host.publishDecision(pending, labels));
            } finally {
                host.questionFacts.arranging(before);
            }

            if (DecisionGate.PASS.equals(choice)) {
                // Done attacking. Not an error and not a
                // failure: most turns end here -- once Forge agrees.
                // Spec 0236 (E3) -- or the game is over: nobody can make it legal.
                if (host.gate().closed() || attacksAccepted(combat)) {
                    return;
                }
                continue;
            }
            if (takeBack.containsKey(choice)) {
                combat.removeFromCombat(takeBack.get(choice));
                continue;
            }
            if (ALL_ATTACK.equals(choice)) {
                // Each as if chosen one by one: Forge still decides whom
                // each may attack, and asks when there is a choice.
                for (Card each : byId.values()) {
                    GameEntity defender = chooseDefender(each, defenders);
                    if (defender != null && !combat.isAttacking(each)) {
                        combat.addAttacker(each, defender);
                    }
                }
                continue;
            }
            Card chosen = byId.get(choice);
            if (chosen == null) {
                return;
            }

            GameEntity defender = chooseDefender(chosen, defenders);
            if (defender == null) {
                continue;
            }
            combat.addAttacker(chosen, defender);
        }
    }

    /** What [creature] can attack: Forge's own answer for each of [defenders]. */
    private static List<GameEntity> attackableBy(Card creature, List<GameEntity> defenders) {
        List<GameEntity> legal = new ArrayList<>();
        for (GameEntity defender : defenders) {
            if (CombatUtil.canAttack(creature, defender)) {
                legal.add(defender);
            }
        }
        return legal;
    }

    /**
     * Spec 0239 (G3) -- what can be attacked, by the board's ids ("player:SEAT",
     * "card:N"): the page points the attackers by these and never works them
     * out (a Siege is attacked through its protector, not its controller).
     */
    private com.google.gson.JsonObject attackLayout(java.util.Set<GameEntity> attackable) {
        com.google.gson.JsonArray ids = new com.google.gson.JsonArray();
        for (GameEntity each : attackable) {
            String id = host.questionFacts.objectIdOf((each instanceof Card ? "defender:card:" : "defender:player:") + each.getId());
            if (id != null) {
                ids.add(id);
            }
        }
        com.google.gson.JsonObject layout = new com.google.gson.JsonObject();
        layout.add("attack", ids);
        return layout;
    }

    /** Spec 0172 (Phase 12 Standard 3, proposal 3c row 13) -- the attack question's one line. */
    static final String ATTACK_PROMPT = "Choose attackers, then what they attack.";

    /** Spec 0172 -- the block question's line, in the attack's shape. */
    static final String BLOCK_PROMPT = "Choose blockers, then what they block.";

    /** AMENDMENT 13 — every creature still offered attacks, in one answer. */
    static final String ALL_ATTACK = "attackers:all";

    /** Take a creature back out of the attack, or out of a block. */
    static final String UNATTACK = "unattack:card:";
    static final String UNBLOCK = "unblock:card:";

    /**
     * Forge's verdict on the whole attack. Forge gives no reason for
     * a refused attack (its own loop says only "Attack declaration
     * invalid"), so the player is told what kinds of rule it is.
     */
    private boolean attacksAccepted(Combat combat) {
        if (CombatUtil.validateAttackers(combat)) {
            return true;
        }
        // Spec 0097, item 5 -- on the combat button, where the player acted
        // (the attackers stay selected): the words of the question asked again.
        host.questionFacts.offerRefused(actedForSeat, refusalWords(combat));
        return false;
    }

    /**
     * Spec 0221 (Decision 95 S7, F-WIN-16) -- why Forge refused [combat]: a
     * broken restriction first (Mogg Flunkies attacking alone), then a
     * creature left home that must attack, then the general words.
     */
    public static String refusalWords(Combat combat) {
        String broken = restrictionBroken(combat);
        return broken != null ? broken : attackRefused(mustAttackLeftOut(combat));
    }

    /**
     * Spec 0221 (Phase 12 Decision 95 S7, F-WIN-16, proposal 3c row 14) -- the
     * attack restriction this attack breaks, in our words naming the card:
     * "Mogg Flunkies can't attack alone. Choose another attacker with it."
     * Read from Forge's own constraints (AttackConstraints: each attacker's
     * AttackRestriction#getViolation, the player's GlobalAttackRestrictions),
     * the same ones CombatUtil#validateAttackers refused the attack by; this
     * picks only the words. Null when no restriction is broken (a creature
     * that must attack was left home instead, or a reason we have no words
     * for, which is recorded).
     */
    public static String restrictionBroken(Combat combat) {
        forge.game.combat.AttackConstraints constraints = combat.getAttackConstraints();
        java.util.Map<Card, GameEntity> attackers = combat.getAttackersAndDefenders();
        for (java.util.Map.Entry<Card, GameEntity> each : attackers.entrySet()) {
            forge.game.combat.AttackRestriction restriction = constraints.getRestrictions().get(each.getKey());
            if (restriction == null) {
                continue;
            }
            for (forge.game.combat.AttackRestrictionType type : restriction.getViolation(attackers)) {
                String words = restrictionWords(PlainWords.said(each.getKey()), type);
                if (words != null) {
                    return words;
                }
            }
        }
        forge.game.combat.GlobalAttackRestrictions global = constraints.getGlobalRestrictions();
        if (!global.isLegal(attackers)) {
            Integer max = global.getMax();
            if (max != null && attackers.size() > max) {
                return tooMany(max, null);
            }
            for (java.util.Map.Entry<GameEntity, Integer> cap : global.getDefenderMax().entrySet()) {
                long at = attackers.values().stream().filter(d -> d == cap.getKey()).count();
                if (at > cap.getValue()) {
                    return tooMany(cap.getValue(), cap.getKey().getName());
                }
            }
        }
        return null;
    }

    /** Spec 0221 -- one broken restriction's words, by Forge's restriction type; null for one with none. */
    public static String restrictionWords(String card, forge.game.combat.AttackRestrictionType type) {
        return switch (type) {
            case NOT_ALONE -> card + " can't attack alone. Choose another attacker with it.";
            case ONLY_ALONE -> card + " can only attack alone. Attack with it alone, or without it.";
            case NEED_TWO_OTHERS -> card + " can't attack unless 2 other creatures attack."
                    + " Choose 2 more attackers with it.";
            case NEED_GREATER_POWER -> card + " can't attack unless a creature with greater power also attacks."
                    + " Choose one with it.";
            case NEED_BLACK_OR_GREEN -> card + " can't attack unless a black or green creature also attacks."
                    + " Choose one with it.";
            default -> {
                EngineWords.recordFallback("attackRefused", card, type.name());
                yield null;
            }
        };
    }

    /**
     * Spec 0221 -- more attackers than a rule allows: Silent Arbiter's for the
     * whole attack ([at] null), Crawlspace's for one player or planeswalker
     * ([at] its name); none at all ("Only no creatures") is said as can't.
     */
    public static String tooMany(int max, String at) {
        String where = at == null ? "" : " " + at;
        if (max == 0) {
            return "No creature can attack" + where + " this combat. Change your attackers.";
        }
        return "Only " + PlainWords.count(max, "creature") + " can attack" + where
                + " this combat. Change your attackers.";
    }

    /**
     * Spec 0186 (Standard 6 item 10, Gate 7 P-01) -- a refused attack names
     * the creature left home that must attack: goaded, or under a "must
     * attack" (Forge's own state, States), able to attack now
     * (CombatUtil#canAttack) and not in the attack. Forge refused the attack;
     * this only picks the words. Null when there is none.
     */
    public static String[] mustAttackLeftOut(Combat combat) {
        Player attacking = combat.getAttackingPlayer();
        if (attacking == null) {
            return null;
        }
        for (Card c : attacking.getCreaturesInPlay()) {
            if (combat.isAttacking(c) || !CombatUtil.canAttack(c)) {
                continue;
            }
            if (c.isGoaded()) {
                return new String[] {PlainWords.said(c), "goaded"};
            }
            if (!forge.game.staticability.StaticAbilityMustAttack.entitiesMustAttack(c).isEmpty()) {
                return new String[] {PlainWords.said(c), "must"};
            }
        }
        return null;
    }

    /** Spec 0186 -- the refusal's words, naming the creature that must attack when there is one. */
    public static String attackRefused(String[] leftOut) {
        if (leftOut == null) {
            return ATTACK_REFUSED;
        }
        return leftOut[0] + ("goaded".equals(leftOut[1]) ? " is goaded: it must attack this combat."
                : " must attack this combat.") + " Change your attackers.";
    }

    /** Spec 0097, item 5 -- the canvas's words for a refused attack. */
    public static final String ATTACK_REFUSED =
            "That attack breaks a rule: a creature must attack, or one can't attack alone. Change your attackers.";

    /**
     * A refused block in Forge's own reason; Forge names cards with their
     * game id ("Boggart Brute (38)"), the player sees names.
     */
    public static String blockRefused(String problem) {
        return blockRefused(problem, java.util.Set.of());
    }

    private static final java.util.regex.Pattern TOO_FEW =
            java.util.regex.Pattern.compile("^(.+?) cannot be blocked with (\\d+) creatures you've assigned\\.?$");

    /**
     * Spec 0113 (W1-264, W1-336) -- Forge's reason, without its card numbers;
     * a menace attacker blocked by one creature ([menace] the attackers with
     * menace, by name): "Boggart Brute has menace: block it with two or more
     * creatures." Too few blockers otherwise: "... can't be blocked by just
     * one creature." (or "by only two creatures"); any other reason (spec
     * 0172): "That block isn't allowed: " and Forge's reason, recorded.
     */
    public static String blockRefused(String problem, java.util.Set<String> menace) {
        String plain = problem.replaceAll("\\s\\(\\d+\\)", "").trim();
        java.util.regex.Matcher few = TOO_FEW.matcher(plain);
        if (few.matches()) {
            String attacker = few.group(1).trim();
            int n = Integer.parseInt(few.group(2));
            if (menace.contains(attacker)) {
                return attacker + " has menace: block it with 2 or more creatures.";
            }
            return attacker + " can't be blocked by " + (n == 1 ? "just one creature"
                    : "only " + PlainWords.count(n, "creature")) + ".";
        }
        // Spec 0172 (proposal 3c row 15, 3d rule 4) -- no pattern for Forge's
        // reason: its words, said as ours, and recorded for the discovery list.
        EngineWords.recordFallback("blockRefused", null, plain);
        return "That block isn't allowed: " + plain;
    }

    /** Forge's verdict on the whole block, with Forge's own reason when it refuses. */
    private boolean blocksAccepted(Combat combat, Player defender) {
        String problem = CombatUtil.validateBlocks(combat, defender);
        if (problem == null) {
            return true;
        }
        java.util.Set<String> menace = new java.util.HashSet<>();
        for (Card attacker : combat.getAttackers()) {
            if (attacker.hasKeyword(forge.game.keyword.Keyword.MENACE)) {
                menace.add(attacker.getName());
            }
        }
        // Spec 0097, item 5 -- on the combat button, as the attack's.
        host.questionFacts.offerRefused(actedForSeat, blockRefused(problem, menace));
        // Spec 0125, item 1 -- refused for menace: every board, once (the
        // attacker's menace square pops on both screens at the refusal).
        Integer attackerId = BlockRefusals.menaceAttacker(problem, id -> combat.getAttackers().stream()
                .anyMatch(a -> a.getId() == id && a.hasKeyword(forge.game.keyword.Keyword.MENACE)));
        if (attackerId != null) {
            List<Integer> blockers = new ArrayList<>();
            for (Card attacker : combat.getAttackers()) {
                if (attacker.getId() == attackerId) {
                    combat.getBlockers(attacker).forEach(b -> blockers.add(b.getId()));
                }
            }
            host.questionFacts.offerBlockRefused(new BlockRefusals.Refused(attackerId, blockers));
        }
        return false;
    }

    /** Which player, planeswalker or battle this creature attacks. */
    private GameEntity chooseDefender(Card attacker, List<GameEntity> defenders)
            throws InterruptedException {
        List<GameEntity> legal = attackableBy(attacker, defenders);
        if (legal.isEmpty()) {
            return null;
        }
        // One legal defender is not a choice. In a two-player
        // game with no planeswalkers or battles that is every attack.
        if (legal.size() == 1) {
            return legal.get(0);
        }

        LinkedHashMap<String, GameEntity> byId = new LinkedHashMap<>();
        LinkedHashMap<String, String> labels = new LinkedHashMap<>();
        for (GameEntity defender : legal) {
            String id = (defender instanceof Card card)
                    ? "defender:card:" + card.getId()
                    : "defender:player:" + defender.getId();
            byId.put(id, defender);
            labels.put(id, defender instanceof Card card ? CardNames.nameFor(card, viewer) : String.valueOf(defender));
        }
        String choice =
                host.gate().ask(
                        actedForSeat,
                        authorisedSeat,
                        "chooseDefender",
                        new ArrayList<>(byId.keySet()),
                        true,
                        "What does " + PlainWords.said(attacker) + " attack?",
                        pending -> host.publishDecision(pending, labels));
        return byId.get(choice);
    }

    /**
     * Who blocks what.
     *
     * The attacker is chosen first and then the blocker, because
     * that is the question a defending player actually asks:
     * "what do I do about THAT one". Forge decides whether the
     * block is legal.
     */
    /**
     * Spec 0177 (Decision 39) -- while the blockers are being chosen,
     * only the seat choosing sees them (GameHost.declaring); everyone sees
     * them once the declaration is done.
     */
    public void declareBlockers(Player defender, Combat combat) throws InterruptedException {
        host.declaring(authorisedSeat, true);
        try {
            declareBlockersAsked(defender, combat);
        } finally {
            host.declared();
        }
    }

    private void declareBlockersAsked(Player defender, Combat combat) throws InterruptedException {
        while (true) {
            List<Card> attackers = new ArrayList<>(combat.getAttackers());
            if (attackers.isEmpty()) {
                return;
            }

            LinkedHashMap<String, Card> blockerById = new LinkedHashMap<>();
            LinkedHashMap<String, String> labels = new LinkedHashMap<>();
            LinkedHashMap<String, Card> takeBack = new LinkedHashMap<>();
            java.util.Map<String, String> why = new java.util.HashMap<>();
            for (Card creature : defender.getCardsIn(ZoneType.Battlefield)) {
                boolean blocking = combat.isBlocking(creature);
                if (blocking) {
                    String back = UNBLOCK + creature.getId();
                    takeBack.put(back, creature);
                    labels.put(back, "Stop blocking with " + describe(creature));
                }
                if (!offered(creature, combat)) {
                    if (!blocking && creature.isCreature()) {
                        why.put("card:" + creature.getId(), WhyNot.block(creature, attackers));
                    }
                    continue;
                }
                String id = "blocker:card:" + creature.getId();
                blockerById.put(id, creature);
                labels.put(id, describe(creature));
            }
            if (blockerById.isEmpty() && takeBack.isEmpty()) {
                return;
            }
            // Spec 0042: open until the player says so, as for attacks.

            java.util.List<String> offered = new ArrayList<>(blockerById.keySet());
            // Last, so the first option is still a blocker.
            offered.addAll(takeBack.keySet());
            host.questionFacts.offerUnavailable(why);
            String choice =
                    host.gate().ask(
                            actedForSeat,
                            authorisedSeat,
                            "declareBlockers",
                            offered,
                            false,
                            // Spec 0172 (proposal 3c row 13) -- the blockers' line in the same shape.
                            BLOCK_PROMPT,
                            pending -> host.publishDecision(pending, labels));

            if (DecisionGate.PASS.equals(choice)) {
                if (host.gate().closed() || blocksAccepted(combat, defender)) {
                    return;
                }
                continue;
            }
            if (takeBack.containsKey(choice)) {
                combat.undoBlockingAssignment(takeBack.get(choice));
                continue;
            }
            Card blocker = blockerById.get(choice);
            if (blocker == null) {
                return;
            }

            Card blocked = chooseWhatToBlock(blocker, attackers, combat);
            if (blocked != null) {
                combat.addBlocker(blocked, blocker);
            }
        }
    }

    /**
     * Whether the declare-blockers decision offers [creature] as a blocker: it
     * can block at least one of the attackers (spec 0253; Forge's CombatUtil#canBlock).
     */
    static boolean offered(Card creature, Combat combat) {
        return CombatUtil.canBlock(creature, combat)
                && combat.getAttackers().stream().anyMatch(a -> CombatUtil.canBlock(a, creature, combat));
    }

    /**
     * Spec 0101, item 3 (Decided 1) -- while blockers are to be declared
     * ([open]: attackers declared, blocks not yet), the creatures the game
     * offers the defending player as blockers, as the declare-blockers
     * decision offers them ({@link #offered}), and those already blocking:
     * ["card:N", ...] for every viewer. Public: the board is seen by all.
     */
    public static com.google.gson.JsonArray candidatesJson(forge.game.Game game, boolean open) {
        com.google.gson.JsonArray out = new com.google.gson.JsonArray();
        Combat combat = open ? game.getCombat() : null;
        if (combat == null || combat.getAttackers().isEmpty()) {
            return out;
        }
        try {
            for (Player defender : combat.getDefendingPlayers()) {
                for (Card creature : defender.getCardsIn(ZoneType.Battlefield)) {
                    if (creature.isPhasedOut()) {
                        continue;
                    }
                    if (combat.isBlocking(creature) || offered(creature, combat)) {
                        out.add("card:" + creature.getId());
                    }
                }
            }
        } catch (RuntimeException e) {
            System.err.println("proxic: blocker candidates not read: " + e);
        }
        return out;
    }

    private Card chooseWhatToBlock(Card blocker, List<Card> attackers, Combat combat)
            throws InterruptedException {
        LinkedHashMap<String, Card> byId = new LinkedHashMap<>();
        LinkedHashMap<String, String> labels = new LinkedHashMap<>();
        java.util.Map<String, String> why = new java.util.HashMap<>();
        for (Card attacker : attackers) {
            if (!CombatUtil.canBlock(attacker, blocker, combat)) {
                why.put("card:" + attacker.getId(), WhyNot.block(blocker, List.of(attacker)));
                continue;
            }
            String id = "blocked:card:" + attacker.getId();
            byId.put(id, attacker);
            labels.put(id, describe(attacker));
        }
        if (byId.isEmpty()) {
            return null;
        }
        if (attackers.size() == 1) {
            return attackers.get(0);
        }

        // Spec 0253 -- asked even with one it can block: the player may have pointed
        // at another, and is told why not. A pass goes back to choosing blockers.
        host.questionFacts.offerUnavailable(why);
        String choice =
                host.gate().ask(
                        actedForSeat,
                        authorisedSeat,
                        "chooseBlockTarget",
                        new ArrayList<>(byId.keySet()),
                        false,
                        "What does " + PlainWords.said(blocker) + " block?",
                        pending -> host.publishDecision(pending, labels));
        return byId.get(choice);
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
            DamagePlans.Plan plan = host.plans().take(actedForSeat, attacker.getId(), combat);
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
        com.google.gson.JsonObject before = host.questionFacts.arrange();
        host.questionFacts.arranging(how);
        try {
            return assignByPoint(attacker, blockers, damage, defender, assigned, trampleOver, divides);
        } finally {
            host.questionFacts.arranging(before);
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
        return controller != null && controller.getView().equals(viewer);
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
        host.plans().put(actedForSeat, attacker.getId(),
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
        ActionReports reports = host.actions();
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
                labels.put(id, describe(blocker)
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
                    host.gate().ask(
                            actedForSeat,
                            authorisedSeat,
                            "assignCombatDamage",
                            new ArrayList<>(labels.keySet()),
                            true,
                            "Assign damage " + (point + 1) + " of " + damage
                                    + " from " + PlainWords.said(attacker) + ".",
                            pending -> host.publishDecision(pending, labels));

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

    /** A creature, as a player needs to see it in combat. */
    private String describe(Card creature) {
        return CardNames.nameFor(creature, viewer) + " (" + creature.getNetPower() + "/"
                + creature.getNetToughness()
                + (creature.isTapped() ? ", tapped)" : ")");
    }
}
