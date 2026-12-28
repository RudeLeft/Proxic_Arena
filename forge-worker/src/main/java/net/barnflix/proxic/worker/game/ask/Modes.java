package net.barnflix.proxic.worker.game.ask;

import forge.game.player.Player;
import forge.game.spellability.SpellAbility;

import net.barnflix.proxic.worker.game.report.PlainWords;
import net.barnflix.proxic.worker.game.run.DecisionGate;

import java.util.List;

/**
 * Choosing a spell's or ability's modes.
 */
final class Modes {

    private final MatchController seat;
    private final Player player;

    Modes(MatchController seat) {
        this.seat = seat;
        this.player = seat.getPlayer();
    }

    /**
     * Spec 0180b -- [chooser] controls [card]: a mode question about it is
     * its own (the card named, its id, what was paid).
     */
    static boolean choosesOwn(forge.game.card.Card card, Player chooser) {
        return card != null && chooser != null && chooser.equals(card.getController());
    }

    /**
     * Spec 0180b -- a mode option's id: "mode:N:card:ID" when the chooser may
     * know the card's id, else "mode:N". A card in a hand or library is never
     * named to anyone but its controller (HiddenIds); one face up in a public
     * zone is everyone's.
     */
    static String modeId(int index, forge.game.card.Card card, Player chooser) {
        boolean known = card != null && (choosesOwn(card, chooser)
                || (!card.isFaceDown() && card.getZone() != null
                        && namesInZone(card.getZone().getZoneType())));
        return "mode:" + index + (known ? ":card:" + card.getId() : "");
    }

    /**
     * Spec 0180b -- the zones whose face-up cards anyone may be told the id
     * of. Not the stack zone: a spell being cast is still drawn in its
     * caster's hand until it reaches the stack (spec 0173).
     */
    static boolean namesInZone(forge.game.zone.ZoneType zone) {
        return zone == forge.game.zone.ZoneType.Battlefield
                || zone == forge.game.zone.ZoneType.Graveyard
                || zone == forge.game.zone.ZoneType.Exile
                || zone == forge.game.zone.ZoneType.Command;
    }

    /**
     * Spec 0180 (Decision 55) -- may this mode question be backed out of?
     * Only the caster's first, required pick of a spell or ability they are
     * casting from priority ([castCardId], -1 when none). Never a triggered
     * ability (a modal trigger, even one put on the stack while the spell is
     * cast), a copy, modes another player chooses, or a "choose up to"
     * spell's pick (there a pass means no mode).
     */
    static boolean cancelsAtModes(forge.game.spellability.SpellAbility sa, Player asker,
                                  int castCardId, int round, int min) {
        return castCardId >= 0
                && round == 0
                && min >= 1
                && sa != null
                && !sa.isTrigger()
                && !sa.isCopied()
                && sa.getActivatingPlayer() == asker
                && sa.getHostCard() != null
                && sa.getHostCard().getId() == castCardId;
    }

    /**
     * "Choose one —" — PHASE_06 §6.50, FORGE-RULE.
     *
     * Modal cards: Abrade either destroys an artifact or burns a
     * creature, and which one is the entire decision the card
     * exists to offer. Nothing here reads the modes or reasons
     * about which is better. FORGE supplies the list, already
     * narrowed to the modes that are legal right now, and the
     * player picks from it.
     *
     * A PORT of Forge's own human loop, and its two edges are not
     * obvious:
     *
     * `min` MODES ARE COMPULSORY AND THE REST ARE NOT. Escalate and
     * entwine cards let you take more than the minimum, so the
     * first `min` questions refuse a pass and the ones after it
     * accept one — passing means "that is all the modes I want",
     * which is a real and ordinary answer, not a cancel.
     *
     * `allowRepeat` decides whether a mode can be taken twice. When
     * it cannot, a chosen mode leaves the list, so the second
     * question is a shorter one.
     */
    public List<forge.game.spellability.AbilitySub> chooseModeForAbility(
            forge.game.spellability.SpellAbility sa,
            List<forge.game.spellability.AbilitySub> possible,
            int min,
            int num,
            boolean allowRepeat) {
        if (possible == null || possible.isEmpty()) {
            return null;
        }
        // Spec 0104 (owner, Q1 A) -- no shortcut: Izzet Charm with nothing
        // to counter and no small creature offers one mode, and that mode
        // is asked, lit alone. When the card's own text takes every mode
        // the modes are still asked one by one (decision default, spec
        // 0104), so the player sees and clicks each.

        List<forge.game.spellability.AbilitySub> remaining =
                new java.util.ArrayList<>(possible);
        List<forge.game.spellability.AbilitySub> chosen = new java.util.ArrayList<>();
        int spentPawprint = 0;

        for (int round = 0; round < num; round++) {
            if (sa.hasParam("Pawprint")) {
                // A budget rather than a count: each mode costs
                // some of it, so the modes that no longer fit stop
                // being offered. Forge's rule, ported whole.
                final int spent = spentPawprint;
                remaining.removeIf(mode -> pawprintOf(mode) > num - spent);
            }
            if (remaining.isEmpty()) {
                break;
            }

            java.util.LinkedHashMap<String, forge.game.spellability.AbilitySub> byId =
                    new java.util.LinkedHashMap<>();
            java.util.LinkedHashMap<String, String> labels = new java.util.LinkedHashMap<>();
            for (forge.game.spellability.AbilitySub mode : remaining) {
                // §6.46 — typed, and indexed because two modes of
                // one card can read the same and still be distinct.
                // Spec 0180b -- the card's id only when the chooser may know
                // it: Library of Lat-Nam's opponent picks while it is still
                // in its caster's hand.
                String id = modeId(byId.size(), sa.getHostCard(), player);
                byId.put(id, mode);
                labels.put(id, mode.toUnsuppressedString());
            }

            // The first `min` cannot be declined; the rest can.
            boolean mandatory = round < min;
            // Spec 0180 (Decision 55) -- except that the caster may cancel
            // the cast at its first pick: then "no" backs out of the spell.
            boolean cancels = cancelsAtModes(sa, player, seat.castingAtPriority, round, min);
            String prompt = mandatory
                    ? "Choose a mode for " + sa.getHostCard().getName() + "."
                    : "Choose another mode for " + sa.getHostCard().getName()
                            + ", or pass to take no more.";

            forge.game.spellability.AbilitySub picked;
            // Phase 9 Amendment 21: how many, so the window can count and
            // the player can tick them all at once.
            com.google.gson.JsonObject before = seat.host.questionFacts.arrange();
            seat.host.questionFacts.arranging(modesLayout(sa, remaining, chosen, min, num, allowRepeat, spentPawprint, possible));
            // Spec 0173 (Decision 35) -- which card the modes are for, so the
            // window points at it (Abrade in the hand, lifted, before it is cast).
            // Spec 0180b -- another player's card is named as this chooser may
            // know it (never its id while it is in a hand, nor its payment).
            seat.host.questionFacts.offerSubject(sa, choosesOwn(sa.getHostCard(), player) ? null : player.getView());
            if (cancels) {
                seat.host.questionFacts.subjectBacksOutOfCast(sa.getHostCard());
            }
            try {
                String choice =
                        seat.host.gate().ask(
                                seat.actedForSeat,
                                seat.authorisedSeat,
                                "chooseModeForAbility",
                                new java.util.ArrayList<>(byId.keySet()),
                                mandatory && !cancels,
                                prompt,
                                pending -> seat.host.publishDecision(pending, labels));
                if (cancels && DecisionGate.PASS.equals(choice)) {
                    // Spec 0180 -- Cancel: the card stays in hand, nothing paid.
                    throw new MatchController.ModeCancelled();
                }
                if (DecisionGate.PASS.equals(choice)) {
                    // Only reachable when this one was optional:
                    // the gate refuses a pass on a mandatory
                    // decision. "No more modes" ends the choosing.
                    break;
                }
                picked = byId.get(choice);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                picked = null;
            } finally {
                seat.host.questionFacts.arranging(before);
            }

            if (picked == null) {
                // Mandatory and unanswerable, or interrupted. The
                // first remaining mode is the only answer still
                // certainly legal, and a modal spell with no mode
                // would strand mid-resolution.
                if (!mandatory) {
                    break;
                }
                picked = remaining.get(0);
            }

            if (!allowRepeat) {
                remaining.remove(picked);
            }
            if (picked.hasParam("Pawprint")) {
                spentPawprint += pawprintOf(picked);
            }
            chosen.add(picked);
        }
        return chosen;
    }

    /**
     * Phase 9 Amendment 21 -- a mode question's count: how many modes in
     * all (`num`; for paw prints, the budget), how many at least, how many
     * chosen so far and which, whether a mode may be taken again, each
     * offered mode's paw prints, and the escalate cost (each mode beyond
     * the first) in Forge's own words.
     */
    private com.google.gson.JsonObject modesLayout(SpellAbility sa,
            List<forge.game.spellability.AbilitySub> offered,
            List<forge.game.spellability.AbilitySub> chosen, int min, int num, boolean allowRepeat,
            int spentPawprint, List<forge.game.spellability.AbilitySub> possible) {
        com.google.gson.JsonObject modes = new com.google.gson.JsonObject();
        // Spec 0258 item 2 (Decision 125) -- a printed mode the rules leave
        // out (Cryptic Command's "Counter target spell" with nothing on the
        // stack) still stands in its place, greyed, with why: `at` is how many
        // offered modes come before it.
        com.google.gson.JsonArray cant = new com.google.gson.JsonArray();
        int before = 0;
        for (forge.game.spellability.AbilitySub mode : sa.getAdditionalAbilityList("Choices")) {
            if (offered.contains(mode)) {
                before++;
            } else if (!possible.contains(mode)) {
                com.google.gson.JsonObject row = new com.google.gson.JsonObject();
                row.addProperty("at", before);
                row.addProperty("text", PlainWords.tidy(mode.toUnsuppressedString()));
                row.addProperty("why", cantChooseWhy(mode.toUnsuppressedString(), mode.usesTargeting()));
                cant.add(row);
            }
        }
        if (!cant.isEmpty()) {
            modes.add("cant", cant);
        }
        boolean paws = sa.hasParam("Pawprint");
        modes.addProperty("num", num);
        modes.addProperty("min", min);
        modes.addProperty("repeat", allowRepeat);
        if (paws) {
            modes.addProperty("budget", num);
            modes.addProperty("spent", spentPawprint);
        }
        com.google.gson.JsonArray picked = new com.google.gson.JsonArray();
        // Spec 0113 -- trimmed, as the option labels are (Forge leaves a trailing space).
        chosen.forEach(mode -> picked.add(PlainWords.tidy(mode.toUnsuppressedString())));
        modes.add("chosen", picked);
        com.google.gson.JsonArray costs = new com.google.gson.JsonArray();
        offered.forEach(mode -> costs.add(paws ? pawprintOf(mode) : 0));
        modes.add("paws", costs);
        for (forge.game.keyword.KeywordInterface keyword : sa.getHostCard().getKeywords()) {
            String original = keyword.getOriginal();
            if (original != null && original.startsWith("Escalate:")) {
                try {
                    modes.addProperty("escalate", new forge.game.cost.Cost(
                            original.substring("Escalate:".length()), true).toSimpleString());
                } catch (RuntimeException e) {
                    // A cost Forge can't word: the window just doesn't say it.
                }
            }
        }
        com.google.gson.JsonObject layout = new com.google.gson.JsonObject();
        layout.add("modes", modes);
        return layout;
    }

    /**
     * Spec 0258 item 2 -- why a printed mode can't be chosen, in the card's
     * own words: "Counter target spell." -> "No spell to counter", "Return
     * target permanent to its owner's hand." -> "No permanent to return". A
     * mode Forge left out for another reason (chosen before, the card's own
     * limit) says so.
     */
    static String cantChooseWhy(String text, boolean targets) {
        if (!targets) {
            return "Can't be chosen now";
        }
        java.util.regex.Matcher m = java.util.regex.Pattern
                .compile("^\\s*(\\w+) (?:up to \\w+ )?(?:another )?target ([^.,;]+?)(?: to | with | and | from | on |[.,;]|$)")
                .matcher(text == null ? "" : text);
        if (!m.find()) {
            return "Nothing it can target";
        }
        return "No " + m.group(2).trim() + " to " + m.group(1).toLowerCase(java.util.Locale.ROOT);
    }

    /** What one mode costs out of a Pawprint budget. */
    private static int pawprintOf(forge.game.spellability.AbilitySub mode) {
        String paw = mode.getParam("Pawprint");
        if (paw == null) {
            return 0;
        }
        return forge.game.ability.AbilityUtils.calculateAmount(mode.getHostCard(), paw, mode);
    }
}
