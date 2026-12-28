package net.barnflix.proxic.worker.game.ask;

import forge.game.player.Player;
import forge.game.spellability.SpellAbility;

import net.barnflix.proxic.worker.game.report.Copies;
import net.barnflix.proxic.worker.game.report.CostSentences;
import net.barnflix.proxic.worker.game.report.PlainWords;
import net.barnflix.proxic.worker.game.view.CardNames;

import java.util.List;

/**
 * The order triggers that happened together go on the stack, copies shown as one.
 */
final class TriggerOrder {

    private final MatchController seat;
    private final Player player;

    TriggerOrder(MatchController seat) {
        this.seat = seat;
        this.player = seat.getPlayer();
    }

    /**
     * Several triggers at once — which resolves first?
     *
     * When more than one of your abilities triggers on the same
     * event, you choose the order they go on the stack. Forge
     * decides when that is a REAL choice and this ports its
     * rule: it asks when the first is not a trigger, when a later
     * non-trigger targets, when a trigger asks for duplicates to be
     * ordered, or when their descriptions differ. Two identical
     * triggers are not a choice.
     *
     * Phase 9 (owner 2026-10-30, W-05): copies of one ability that
     * differ only in what caused them -- seven Boggart Shenanigans
     * triggers, one per Goblin that died -- are copies too. Forge's
     * description ends with the cause ("[Zone Changer: Goblin Token
     * (122)]"), so it is compared without it, but only when the
     * ability never reads its cause (TriggeredCard and the like):
     * then any order gives the same result.
     *
     * Mandatory, because the game cannot continue until they are
     * on the stack.
     */
    private List<SpellAbility> orderSimultaneous(List<SpellAbility> abilities) {
        if (abilities.size() < 2) {
            return abilities;
        }
        boolean needPrompt = !abilities.get(0).isTrigger();
        boolean causeMatters = abilities.stream().anyMatch(TriggerOrder::readsCause);
        String firstText = causeMatters
                ? String.valueOf(abilities.get(0))
                : copyText(abilities.get(0));
        for (int i = 1; i < abilities.size(); i++) {
            SpellAbility current = abilities.get(i);
            if (current.isTrigger()) {
                needPrompt |= current.getTrigger().hasParam("OrderDuplicates");
            } else if (current.usesTargeting()) {
                needPrompt = true;
            }
            String text = causeMatters ? String.valueOf(current) : copyText(current);
            if (!needPrompt && !text.equals(firstText)) {
                needPrompt = true;
            }
        }
        if (!needPrompt) {
            return abilities;
        }

        // Asked one at a time: "which of these resolves first?",
        // then again with the rest. The first answer is the one
        // that resolves first, which is why the caller puts the
        // list on the stack backwards.
        List<SpellAbility> remaining = new java.util.ArrayList<>(abilities);
        List<SpellAbility> ordered = new java.util.ArrayList<>();
        while (remaining.size() > 1) {
            java.util.LinkedHashMap<String, SpellAbility> byId =
                    new java.util.LinkedHashMap<>();
            java.util.LinkedHashMap<String, String> labels = new java.util.LinkedHashMap<>();
            // Spec 0058, item 8 -- each trigger's OWN card, for a mutated
            // creature: which of its cards printed the ability, and whether
            // that card is on top or underneath, with the ability's words.
            com.google.gson.JsonObject sources = new com.google.gson.JsonObject();
            for (SpellAbility ability : remaining) {
                String id = "trigger:" + byId.size() + ":card:" + ability.getHostCard().getId();
                byId.put(id, ability);
                labels.put(id, seat.lines.describe(ability));
                com.google.gson.JsonObject source = mergedSource(ability);
                if (source != null) {
                    sources.add(id, source);
                }
            }
            com.google.gson.JsonObject before = seat.host.questionFacts.arrange();
            if (sources.size() > 0) {
                com.google.gson.JsonObject how = new com.google.gson.JsonObject();
                how.add("sources", sources);
                seat.host.questionFacts.arranging(how);
            }
            try {
                String choice =
                        seat.host.gate().ask(
                                seat.actedForSeat,
                                seat.authorisedSeat,
                                "orderSimultaneousAbilities",
                                new java.util.ArrayList<>(byId.keySet()),
                                true,
                                pending -> seat.host.publishDecision(pending, labels));
                SpellAbility chosen = byId.get(choice);
                if (chosen == null) {
                    break;
                }
                ordered.add(chosen);
                remaining.remove(chosen);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                break;
            } finally {
                seat.host.questionFacts.arranging(before);
            }
        }
        ordered.addAll(remaining);
        return ordered;
    }

    /**
     * Spec 0058, item 8 -- for an ability of a mutated creature, the card
     * among its merged cards that printed it: {card, name, place ("top" or
     * "underneath"), says (the ability's effect, "Destroy an artifact or
     * enchantment an opponent controls.")}. Null for anything else.
     *
     * Forge copies each merged card's abilities onto the creature
     * (CardFactory.getMutatedCloneStates -> CardState.addAbilitiesFrom),
     * and a copied trait keeps the CardState it came from
     * (CardTraitBase.copyHelper), so getOriginalHost() is the merged card
     * that printed it. Failing that, the merged card with a trigger of the
     * same mode and the same words.
     */
    static com.google.gson.JsonObject mergedSource(SpellAbility ability) {
        forge.game.card.Card host = ability.getHostCard();
        if (host == null || !host.hasMergedCard() || host.getMergedCards().size() < 2) {
            return null;
        }
        forge.game.trigger.Trigger trigger = ability.isTrigger() ? ability.getTrigger() : null;
        java.util.List<forge.game.card.Card> parts = new java.util.ArrayList<>();
        host.getMergedCards().forEach(parts::add);
        forge.game.card.Card origin = trigger != null ? trigger.getOriginalHost() : ability.getOriginalHost();
        if (origin == null || !parts.contains(origin)) {
            origin = null;
            String words = trigger == null ? null : trigger.getParamOrDefault("TriggerDescription", "");
            for (forge.game.card.Card part : parts) {
                if (trigger == null || origin != null) {
                    break;
                }
                for (forge.game.trigger.Trigger own : part.getState(part.getCurrentStateName()).getTriggers()) {
                    if (own.getMode() == trigger.getMode()
                            && words.equals(own.getParamOrDefault("TriggerDescription", ""))) {
                        origin = part;
                        break;
                    }
                }
            }
        }
        if (origin == null) {
            return null;
        }
        com.google.gson.JsonObject out = new com.google.gson.JsonObject();
        out.addProperty("card", "card:" + origin.getId());
        String name = CardNames.ownName(origin, null);
        out.addProperty("name", name);
        out.addProperty("place", origin == parts.get(0) ? "top" : "underneath");
        String effect = trigger == null ? "" : Targets.triggerEffect(trigger.toString(), name);
        String says = PlainWords.capital(CostSentences.thenWords(effect, name));
        if (!says.isEmpty()) {
            out.addProperty("says", says + ".");
        }
        return out;
    }

    /**
     * An ability's description without the cause the engine ends it with: "[Zone Changer: ...]".
     * Spec 0207: the one cut (PlainWords#withoutNote), so a note holding a list
     * ("[Number Attackers: [A, B]]") goes too; the old pattern stopped at its first "]".
     */
    private static String withoutCause(SpellAbility ability) {
        return PlainWords.withoutNote(String.valueOf(ability)).trim();
    }

    /**
     * Phase 9 (owner 2026-10-30): what makes two triggers copies -- the
     * card's NAME and the ability's words, without the cause and without
     * Forge's card numbers ("Goblin Arsonist (65)"), so three Goblin
     * Arsonists dying together are copies as one card's seven triggers are.
     */
    private static String copyText(SpellAbility ability) {
        String name = ability.getHostCard() == null ? "" : ability.getHostCard().getName();
        return name + "|" + withoutCause(ability).replaceAll("\\s*\\(\\d+\\)", "");
    }

    /**
     * Phase 9 -- whether an ability's effect reads what triggered it
     * ("TriggeredCard", "TriggeredObject"...), directly or through an
     * SVar, in itself or any of its sub-abilities. Copies of such an
     * ability can differ by cause, so their order stays a question.
     */
    private static boolean readsCause(SpellAbility ability) {
        for (SpellAbility part = ability; part != null; part = part.getSubAbility()) {
            forge.game.card.Card host = part.getHostCard();
            for (String value : part.getMapParams().values()) {
                if (value.contains("Triggered")) {
                    return true;
                }
                if (host != null && host.hasSVar(value) && host.getSVar(value).contains("Triggered")) {
                    return true;
                }
            }
        }
        return false;
    }

    /**
     * Put the simultaneous abilities on the stack, in order.
     *
     * A port of Forge's human path (placeOrdered). Its loop runs
     * BACKWARDS on purpose: the stack resolves last-in-first-out,
     * so the ability the player wants to resolve first has to go
     * on last. Copied spells take a different route onto the
     * stack, which is Forge's business and keeps Forge's steps;
     * spec 0082 only wraps them in the board's copy batch
     * (Copies). Forge's teammate skip (playedByTeammate) is not
     * ported: no seat has a teammate.
     */
    public void orderAndPlaySimultaneousSa(List<SpellAbility> activePlayerSAs) {
        List<SpellAbility> ordered = orderSimultaneous(activePlayerSAs);
        try {
            playOrdered(ordered);
        } finally {
            copiesTotal = 0;
            copyNumber = 0;
        }
    }

    /**
     * Phase 9 W-06 -- while triggers go on the stack: which copy of its
     * trigger this one is, and of how many copies going on together (seven
     * Boggart Shenanigans triggers, with or without other triggers beside
     * them). Copies are as orderSimultaneous counts them: one card's
     * trigger, or the same trigger of other copies of that card, words
     * compared without their cause, the cause never read.
     */
    int copiesTotal = 0;
    int copyNumber = 0;

    private static String copyKey(SpellAbility ability) {
        if (!ability.isTrigger() || ability.getHostCard() == null || readsCause(ability)) {
            return null;
        }
        return copyText(ability);
    }

    private void playOrdered(List<SpellAbility> ordered) {
        java.util.Map<String, Integer> totals = new java.util.HashMap<>();
        for (SpellAbility ability : ordered) {
            String key = copyKey(ability);
            if (key != null) {
                totals.merge(key, 1, Integer::sum);
            }
        }
        java.util.Map<String, Integer> placed = new java.util.HashMap<>();
        // Spec 0082 -- copies going onto the stack together (storm's four,
        // Fork's one, a Resonator's): one batch the board can show, each
        // while it is asked "new target?" and while Forge holds it.
        Copies copies = Copies.of(player.getGame());
        copies.batch(ordered);
        try {
            placeOrdered(ordered, totals, placed, copies);
        } finally {
            copies.batchDone();
        }
    }

    private void placeOrdered(List<SpellAbility> ordered, java.util.Map<String, Integer> totals,
                              java.util.Map<String, Integer> placed, Copies copies) {
        for (int i = ordered.size() - 1; i >= 0; i--) {
            SpellAbility next = ordered.get(i);
            String key = copyKey(next);
            copiesTotal = key == null ? 0 : totals.get(key);
            copyNumber = key == null ? 0 : placed.merge(key, 1, Integer::sum);
            if (next.isTrigger() && !next.isCopied()) {
                forge.game.player.PlaySpellAbility.playSpellAbility(seat, player, next);
                continue;
            }
            if (next.isCopied()) {
                if (next.isSpell()) {
                    if (!next.getHostCard().isInZone(forge.game.zone.ZoneType.Stack)) {
                        next.setHostCard(
                                player.getGame().getAction().moveToStack(next.getHostCard(), next));
                    } else {
                        player.getGame().getStackZone().add(next.getHostCard());
                    }
                }
                if (next.isMayChooseNewTargets()) {
                    copies.aiming(next);
                    next.setupNewTargets(player);
                }
            }
            player.getGame().getStack().add(next);
            copies.put(next);
        }
    }
}
