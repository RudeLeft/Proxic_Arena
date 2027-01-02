package net.barnflix.proxic.worker.game.combat;

import forge.game.GameEntity;
import forge.game.card.Card;
import forge.game.combat.Combat;
import forge.game.combat.CombatUtil;
import forge.game.player.Player;
import forge.game.zone.ZoneType;

import net.barnflix.proxic.worker.game.ask.WhyNot;
import net.barnflix.proxic.worker.game.report.EngineWords;
import net.barnflix.proxic.worker.game.report.PlainWords;
import net.barnflix.proxic.worker.game.run.DecisionGate;
import net.barnflix.proxic.worker.game.run.GameHost;
import net.barnflix.proxic.worker.game.view.CardNames;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;

/**
 * Declaring attackers.
 */
public final class Attacks {

    private final CombatChoices choices;

    Attacks(CombatChoices choices) {
        this.choices = choices;
    }

    /**
     * The owner's choice: while the attackers are being chosen,
     * only the seat choosing sees them (GameHost.declaring); everyone sees
     * them once the declaration is done.
     */
    public void declareAttackers(Player attacker, Combat combat) throws InterruptedException {
        refresh(combat);
        choices.host.declaring(choices.authorisedSeat, false);
        try {
            declareAttackersAsked(attacker, combat);
        } finally {
            choices.host.declared();
        }
    }

    /**
     * What each card is now, and who must attack because of it. A computer's
     * thinking is cut off at its time limit, which can leave a card that is no
     * longer a creature counted as one that must attack. No attack is allowed
     * then, and the engine asks for one for ever.
     */
    public static void refresh(Combat combat) {
        combat.getAttackingPlayer().getGame().getAction().checkStaticAbilities();
        combat.initConstraints();
    }

    /**
     * Who attacks, and what they attack.
     *
     * Two questions per attacker, and the second is skipped when
     * there is only one thing to attack — which in a two-player
     * game is almost always true, so it is almost always one
     * click per creature.
     */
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
            // What the creatures offered can attack, for the page's clicks.
            java.util.Set<GameEntity> attackable = new java.util.LinkedHashSet<>();
            for (Card creature : attacker.getCardsIn(ZoneType.Battlefield)) {
                if (combat.isAttacking(creature)) {
                    String back = UNATTACK + creature.getId();
                    takeBack.put(back, creature);
                    labels.put(back, "Stop attacking with " + choices.describe(creature));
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
                labels.put(id, choices.describe(creature));
            }
            if (byId.isEmpty() && takeBack.isEmpty()) {
                // Nothing to attack with and nothing declared: no question.
                return;
            }
            // The owner's choice: nothing more to add is not
            // "done". The last creature declared can still be taken back,
            // so the question stays open until the player says so -- with
            // one possible attacker the first click used to be final.
            // "All attack", as MTG Arena has: every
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
            choices.host.questionFacts.offerUnavailable(why);

            com.google.gson.JsonObject before = choices.host.questionFacts.arrange();
            choices.host.questionFacts.arranging(attackLayout(attackable, mustAttack(combat)));
            String choice;
            try {
                choice = choices.host.gate().ask(
                        choices.actedForSeat,
                        choices.authorisedSeat,
                        "declareAttackers",
                        offered,
                        false,
                        // (proposal 3c row 13) one line everywhere.
                        attackable.size() == 1 ? ATTACK_ONE_PROMPT : ATTACK_PROMPT,
                        pending -> choices.host.publishDecision(pending, labels));
            } finally {
                choices.host.questionFacts.arranging(before);
            }

            if (DecisionGate.PASS.equals(choice)) {
                // Done attacking. Not an error and not a
                // failure: most turns end here -- once Forge agrees.
                // Or the game is over: nobody can make it legal.
                if (choices.host.gate().closed() || attacksAccepted(combat)) {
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
     * What can be attacked, by the board's ids ("player:SEAT",
     * "card:N"): the page points the attackers by these and never works them
     * out (a Siege is attacked through its protector, not its controller).
     * [must]: the creature that must attack, while nobody attacks: "No Attacks" is not offered.
     */
    private com.google.gson.JsonObject attackLayout(java.util.Set<GameEntity> attackable, String must) {
        com.google.gson.JsonArray ids = new com.google.gson.JsonArray();
        for (GameEntity each : attackable) {
            String id = choices.host.questionFacts.objectIdOf((each instanceof Card ? "defender:card:" : "defender:player:") + each.getId());
            if (id != null) {
                ids.add(id);
            }
        }
        com.google.gson.JsonObject layout = new com.google.gson.JsonObject();
        layout.add("attack", ids);
        if (must != null) {
            layout.addProperty("must", must);
        }
        return layout;
    }

    /** Nobody attacks yet and the rules refuse that: the creature that must. Null otherwise. */
    public static String mustAttack(Combat combat) {
        String[] left = combat.getAttackers().isEmpty() ? mustAttackLeftOut(combat) : null;
        return left == null || CombatUtil.validateAttackers(combat) ? null : left[0];
    }

    /** (proposal 3c row 13) the attack question's one line. */
    static final String ATTACK_PROMPT = "Choose attackers, then what they attack.";

    /** The same with one thing to attack: the page sends a clicked creature there at once. */
    static final String ATTACK_ONE_PROMPT = "Choose a creature and it attacks.";

    /** Every creature still offered attacks, in one answer. */
    static final String ALL_ATTACK = "attackers:all";

    /** Take a creature back out of the attack, or out of a block. */
    static final String UNATTACK = "unattack:card:";

    /**
     * Forge's verdict on the whole attack. Forge gives no reason for
     * a refused attack (its own loop says only "Attack declaration
     * invalid"), so the player is told what kinds of rule it is.
     */
    private boolean attacksAccepted(Combat combat) {
        if (CombatUtil.validateAttackers(combat)) {
            return true;
        }
        // On the combat button, where the player acted
        // (the attackers stay selected): the words of the question asked again.
        choices.host.questionFacts.offerRefused(choices.actedForSeat, refusalWords(combat));
        return false;
    }

    /**
     * The owner's choice (F-WIN-16): why Forge refused [combat]: a
     * broken restriction first (Mogg Flunkies attacking alone), then a
     * creature left home that must attack, then the general words.
     */
    public static String refusalWords(Combat combat) {
        String broken = restrictionBroken(combat);
        return broken != null ? broken : attackRefused(mustAttackLeftOut(combat));
    }

    /**
     * The owner's choice (F-WIN-16, proposal 3c row 14): the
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

    /** One broken restriction's words, by Forge's restriction type; null for one with none. */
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
     * More attackers than a rule allows: Silent Arbiter's for the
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
     * A refused attack names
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

    /** The refusal's words, naming the creature that must attack when there is one. */
    public static String attackRefused(String[] leftOut) {
        if (leftOut == null) {
            return ATTACK_REFUSED;
        }
        return leftOut[0] + ("goaded".equals(leftOut[1]) ? " is goaded: it must attack this combat."
                : " must attack this combat.") + " Change your attackers.";
    }

    /** The canvas's words for a refused attack. */
    public static final String ATTACK_REFUSED =
            "That attack breaks a rule: a creature must attack, or one can't attack alone. Change your attackers.";

    /** Which player, planeswalker or battle this creature attacks. */
    private GameEntity chooseDefender(Card attacker, List<GameEntity> defenders)
            throws InterruptedException {
        List<GameEntity> legal = attackableBy(attacker, defenders);
        if (legal.isEmpty()) {
            return null;
        }
        // One legal defender is not a choice. In a two-player
        // game with no planeswalkers or battles that is every attack.
        // With more players it is asked: the creature may not be able to attack
        // the player it was sent at, and must not go for another by itself.
        if (legal.size() == 1 && attacker.getGame().getPlayers().size() == 2) {
            return legal.get(0);
        }

        LinkedHashMap<String, GameEntity> byId = new LinkedHashMap<>();
        LinkedHashMap<String, String> labels = new LinkedHashMap<>();
        for (GameEntity defender : legal) {
            String id = (defender instanceof Card card)
                    ? "defender:card:" + card.getId()
                    : "defender:player:" + defender.getId();
            byId.put(id, defender);
            labels.put(id, defender instanceof Card card ? CardNames.nameFor(card, choices.viewer) : String.valueOf(defender));
        }
        String choice =
                choices.host.gate().ask(
                        choices.actedForSeat,
                        choices.authorisedSeat,
                        "chooseDefender",
                        new ArrayList<>(byId.keySet()),
                        true,
                        "What does " + PlainWords.said(attacker) + " attack?",
                        pending -> choices.host.publishDecision(pending, labels));
        return byId.get(choice);
    }
}
