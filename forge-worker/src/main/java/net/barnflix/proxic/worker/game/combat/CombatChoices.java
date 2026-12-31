package net.barnflix.proxic.worker.game.combat;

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
 * Attacking and blocking (AGENTS FORGE-RULE).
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
 * creature declared can be taken back until "Done".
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
 * Without it one creature could block a creature with menace.
 * A declaration Forge refuses is not taken:
 * Forge's reason goes to the player, who is asked again and may take
 * any creature back out of combat ("unattack:" / "unblock:" options,
 * also a click on that creature on the board).
 */
public final class CombatChoices {

    final GameHost host;
    final int actedForSeat;
    final int authorisedSeat;
    /** Whose question it is: names follow what THEY may know. */
    final forge.game.player.PlayerView viewer;

    public final Attacks attacks = new Attacks(this);

    public final DamageSplits splits = new DamageSplits(this);

    public CombatChoices(GameHost host, int actedForSeat, int authorisedSeat, forge.game.player.PlayerView viewer) {
        this.host = host;
        this.actedForSeat = actedForSeat;
        this.authorisedSeat = authorisedSeat;
        this.viewer = viewer;
    }

    /** The block question's line, in the attack's shape. */
    static final String BLOCK_PROMPT = "Choose blockers, then what they block.";

    static final String UNBLOCK = "unblock:card:";

    private static final java.util.regex.Pattern TOO_FEW =
            java.util.regex.Pattern.compile("^(.+?) cannot be blocked with (\\d+) creatures you've assigned\\.?$");

    /**
     * Forge's reason, without its card numbers;
     * a menace attacker blocked by one creature ([menace] the attackers with
     * menace, by name): "Boggart Brute has menace: block it with two or more
     * creatures." Too few blockers otherwise: "... can't be blocked by just
     * one creature." (or "by only two creatures"); any other reason:
     * "That block isn't allowed: " and Forge's reason, recorded.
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
        // (proposal 3c row 15, 3d rule 4) no pattern for Forge's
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
        // On the combat button, as the attack's.
        host.questionFacts.offerRefused(actedForSeat, blockRefused(problem, menace));
        // Refused for menace: every board, once (the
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

    /**
     * The owner's choice: while the blockers are being chosen,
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

    /**
     * Who blocks what.
     *
     * The attacker is chosen first and then the blocker, because
     * that is the question a defending player actually asks:
     * "what do I do about THAT one". Forge decides whether the
     * block is legal.
     */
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
            // Open until the player says so, as for attacks.

            java.util.List<String> offered = new ArrayList<>(blockerById.keySet());
            // Last, so the first option is still a blocker.
            offered.addAll(takeBack.keySet());
            host.questionFacts.offerUnavailable(why);
            com.google.gson.JsonObject before = host.questionFacts.arrange();
            host.questionFacts.arranging(blockLayout(blockerById.values(), combat));
            String choice;
            try {
                choice = host.gate().ask(
                        actedForSeat,
                        authorisedSeat,
                        "declareBlockers",
                        offered,
                        false,
                        // (proposal 3c row 13) the blockers' line in the same shape.
                        BLOCK_PROMPT,
                        pending -> host.publishDecision(pending, labels));
            } finally {
                host.questionFacts.arranging(before);
            }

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
     * can block at least one of the attackers (Forge's CombatUtil#canBlock).
     */
    static boolean offered(Card creature, Combat combat) {
        return CombatUtil.canBlock(creature, combat)
                && combat.getAttackers().stream().anyMatch(a -> CombatUtil.canBlock(a, creature, combat));
    }

    /** Which attackers each creature offered can block, by the board's ids: only those glow for it. */
    public static com.google.gson.JsonObject blockLayout(java.util.Collection<Card> blockers, Combat combat) {
        com.google.gson.JsonObject block = new com.google.gson.JsonObject();
        for (Card blocker : blockers) {
            com.google.gson.JsonArray can = new com.google.gson.JsonArray();
            for (Card attacker : combat.getAttackers()) {
                if (CombatUtil.canBlock(attacker, blocker, combat)) {
                    can.add("card:" + attacker.getId());
                }
            }
            block.add("card:" + blocker.getId(), can);
        }
        com.google.gson.JsonObject layout = new com.google.gson.JsonObject();
        layout.add("block", block);
        return layout;
    }

    /**
     * While blockers are to be declared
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

        // Asked even with one it can block: the player may have pointed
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

    /** A creature, as a player needs to see it in combat. */
    String describe(Card creature) {
        return CardNames.nameFor(creature, viewer) + " (" + creature.getNetPower() + "/"
                + creature.getNetToughness()
                + (creature.isTapped() ? ", tapped)" : ")");
    }
}
