package net.barnflix.proxic.worker.game.ask;

import forge.game.player.Player;
import forge.game.spellability.SpellAbility;

import net.barnflix.proxic.worker.game.pay.CostPicks;
import net.barnflix.proxic.worker.game.report.CostSentences;
import net.barnflix.proxic.worker.game.report.PlainWords;
import net.barnflix.proxic.worker.game.run.DecisionGate;
import net.barnflix.proxic.worker.game.view.CardNames;

import java.util.List;

/**
 * Choosing targets: which are offered and why not the rest, taking one back, new targets for a copy.
 */
public final class Targets {

    private final MatchController seat;
    private final Player player;

    Targets(MatchController seat) {
        this.seat = seat;
        this.player = seat.getPlayer();
    }

    /**
     * WHO OR WHAT this is aimed at
     *
     * "Legal targets come from Forge." Every candidate here is
     * `TargetRestrictions.getAllCandidates`, unreordered, plus the
     * spells on the stack Forge's canTargetSpellAbility accepts; the
     * only ones left out are targets already chosen, those the
     * caller's `filter` refuses, and a card on the stack, offered as
     * its spell instead. This method decides nothing
     * about legality and could not, because deciding it would make
     * Proxic a second rules engine.
     *
     * Forge's own human path is TargetSelection, which lives in
     * forge-gui and takes a PlayerControllerHuman, so it cannot be
     * delegated to. This is the same shape driven by the gate
     * instead: ask, one target at a time, from the candidates
     * Forge supplied, until the ability has as many as it needs.
     *
     * Returns false to CANCEL — "I do not want to play this after
     * all" — which is a legal answer and not an error.
     */
    public boolean chooseTargetsFor(SpellAbility ability) {
        return selectTargets(ability, null, targetPrompt(ability));
    }

    /**
     * What a target is FOR, in the card's
     * own words, and that a cost choice follows: "Wirewood Symbiote: Untap
     * target creature. Next, you'll pay its cost: return an Elf you control
     * to its owner's hand." Without it the banner said only "Choose a
     * target", and the player clicked the Elf they meant to return.
     */
    static String targetPrompt(SpellAbility ability) {
        if (ability == null || ability.getHostCard() == null) {
            return null;
        }
        String description = ability.getDescription() == null ? "" : ability.getDescription().trim();
        // The owner's choice: an Aura's spell has no words of
        // its own: what it enchants, as the card says it ("Enchant creature").
        String enchant = enchantWords(ability);
        if (enchant != null) {
            return ability.getHostCard().getName() + ": " + enchant;
        }
        // The owner's choice: a spell's later part has no words of its
        // own (Arc Trail's "1 damage to any other target"): the spell's own
        // sentence, so its window says what it is for (the part's amount and
        // "other" come from the ability's facts, `targetsSoFar`); a mode's
        // part has its mode's (HULK SMASH!), never the whole card's.
        for (SpellAbility before = ability.getParent(); description.isEmpty() && before != null;
                before = before.getParent()) {
            description = before.getDescription() == null ? "" : before.getDescription().trim();
        }
        // The owner's choice: a trigger's own words are its
        // trigger description, not its ability's (empty for most: Boggart
        // Shenanigans' target window said only "Choose a target").
        if (ability.isTrigger() && ability.getTrigger() != null) {
            String said = triggerEffect(ability.getTrigger().toString(), ability.getHostCard().getName());
            if (!said.isEmpty()) {
                // "deal 3 damage ... (3 Goblins on the
                // battlefield)", the X counted now (and again on resolving).
                Integer x = countedX(ability);
                return x == null ? said : CostSentences.countedX(said, x, false);
            }
        }
        String cost = "";
        String effect = description;
        int colon = description.indexOf(": ");
        if (ability.isAbility() && colon > 0) {
            cost = description.substring(0, colon).trim();
            effect = description.substring(colon + 2).trim();
        }
        int stop = effect.indexOf(". ");
        if (stop > 0) {
            effect = effect.substring(0, stop + 1);
        }
        if (effect.isEmpty()) {
            return null;
        }
        // Forge's "CARDNAME" is the card's own name. A
        // sentence that now starts with it needs no "Name: " before it.
        String name = ability.getHostCard().getName();
        effect = plainSubject(PlainWords.named(effect, name), name);
        String prompt = effect.startsWith(name) ? effect : name + ": " + effect;
        Integer x = countedX(ability);
        if (x != null) {
            prompt = CostSentences.countedX(prompt, x, false);
        }
        if (!cost.isEmpty() && choosesForCost(ability)) {
            cost = PlainWords.named(cost, name); // "Sacrifice CARDNAME" (Sinister Concoction)
            prompt += " Next, you'll pay its cost: " + CostSentences.costInSentence(cost) + ".";
        }
        return prompt;
    }

    /** An Aura spell's "Enchant creature", from its Enchant keyword; null for anything else. */
    static String enchantWords(SpellAbility ability) {
        forge.game.card.Card host = ability.getHostCard();
        if (!ability.isSpell() || !host.isAura()) {
            return null;
        }
        for (forge.game.keyword.KeywordInterface k : host.getKeywords(forge.game.keyword.Keyword.ENCHANT)) {
            if (k instanceof forge.game.keyword.KeywordWithType typed && typed.getTypeDescription() != null) {
                return "Enchant " + typed.getTypeDescription();
            }
        }
        return null;
    }

    /**
     * A trigger's effect, from its trigger description, as a
     * sentence about the card: "Whenever another Goblin you control is put
     * into a graveyard from the battlefield, you may have CARDNAME deal 1
     * damage to target player or planeswalker." becomes "Boggart Shenanigans
     * may deal 1 damage to target player or planeswalker." Empty when there
     * is nothing to say.
     */
    public static String triggerEffect(String description, String name) {
        if (description == null) {
            return "";
        }
        String text = description.trim();
        // The engine's trigger says only the keyword and its reminder.
        if (text.startsWith("Paradigm (")) {
            return "You may cast a copy of " + name.replaceFirst("' Paradigm$", "")
                    + " from exile without paying its mana cost.";
        }
        // The condition goes: "When ..., ", "Whenever ..., ", "At ..., ".
        if (text.matches("(?s)^(When|Whenever|At)\\b.*")) {
            // Not a comma inside the card's own name ("Ambergris, Citadel Agent").
            int comma = text.replace(name, "~".repeat(name.length())).indexOf(", ");
            if (comma < 0) {
                return "";
            }
            text = text.substring(comma + 2).trim();
        }
        int stop = text.indexOf(". ");
        if (stop > 0) {
            text = text.substring(0, stop + 1);
        }
        text = PlainWords.named(text, name);
        text = text.replaceFirst("^you may have " + java.util.regex.Pattern.quote(name) + " ", name + " may ");
        // Gempalm Incinerator's "you may have it deal ...".
        text = text.replaceFirst("^you may have it ", java.util.regex.Matcher.quoteReplacement(name) + " may ");
        text = plainSubject(text, name);
        if (text.isEmpty()) {
            return "";
        }
        text = Character.toUpperCase(text.charAt(0)) + text.substring(1);
        return text.endsWith(".") ? text : text + ".";
    }

    /**
     * The X of an ability that is a count the game can
     * make right now ("SVar:X:Count$Valid Goblin", the Gempalms and the
     * like), worked out by Forge (AbilityUtils.calculateAmount); null when
     * the ability has no X, or its X is paid, chosen, or read off what
     * caused it or what it targets -- those are not known in advance.
     * Shown only: the rules count it again when it resolves.
     */
    static Integer countedX(SpellAbility ability) {
        for (SpellAbility part = ability; part != null; part = part.getSubAbility()) {
            if (!part.hasSVar("X")) {
                continue;
            }
            String how = part.getSVar("X");
            if (how == null || !how.startsWith("Count$") || how.contains("xPaid") || how.contains("Triggered")
                    || how.contains("Remembered") || how.contains("Targeted") || how.contains("Chosen")
                    || how.contains("Imprinted") || how.contains("Paid")) {
                return null;
            }
            try {
                return forge.game.ability.AbilityUtils.calculateAmount(part.getHostCard(), "X", part);
            } catch (RuntimeException e) {
                return null;
            }
        }
        return null;
    }

    /** "It deals 1 damage" -- Forge's "It" for the card itself -- becomes its name. */
    static String plainSubject(String text, String name) {
        return text.replaceFirst("^(It|it) ", java.util.regex.Matcher.quoteReplacement(name) + " ");
    }

    /**
     * A card Forge offers as a target is left out of the list
     * when it is in the stack zone and the target zone includes the stack:
     * that card is a spell, offered once as itself ("Lightning Bolt on the
     * stack", {@code target:stack:<id>}) when Forge's canTargetSpellAbility
     * accepts it -- as Forge's own TargetSelection.chooseCardFromList turns
     * such a pick into the spell. A card in any other zone (Unsubstantiate's
     * creatures, Venser's permanents) stays.
     */
    static boolean offeredAsItsSpell(java.util.List<forge.game.zone.ZoneType> targetZones,
                                     forge.game.zone.ZoneType cardZone) {
        return targetZones != null && targetZones.contains(forge.game.zone.ZoneType.Stack)
                && cardZone == forge.game.zone.ZoneType.Stack;
    }

    /**
     * A target's name for the list, never Forge's internal
     * number ("Glistener Elf (46)"); the same name twice is told apart by
     * order: "Storm-Charged Slasher (first)", "(second)".
     */
    public static java.util.List<String> targetLabels(java.util.List<String> names) {
        java.util.Map<String, Integer> total = new java.util.HashMap<>();
        for (String n : names) {
            total.merge(n, 1, Integer::sum);
        }
        String[] order = {"first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"};
        java.util.Map<String, Integer> seen = new java.util.HashMap<>();
        java.util.List<String> out = new java.util.ArrayList<>();
        for (String n : names) {
            if (total.get(n) == 1) {
                out.add(n);
                continue;
            }
            int k = seen.merge(n, 1, Integer::sum);
            out.add(n + " (" + (k <= order.length ? order[k - 1] : String.valueOf(k)) + ")");
        }
        return out;
    }

    /** A cost the player will choose cards for (return, sacrifice, discard, exile, tap others). */
    private static boolean choosesForCost(SpellAbility ability) {
        forge.game.cost.Cost cost = ability.getPayCosts();
        if (cost == null) {
            return false;
        }
        for (forge.game.cost.CostPart part : cost.getCostParts()) {
            if (part instanceof forge.game.cost.CostPartWithList && !part.payCostFromSource()) {
                return true;
            }
            if (part instanceof forge.game.cost.CostTapType) {
                return true;
            }
        }
        return false;
    }

    /**
     * New targets for a copy -- Krark, the Thumbless's "you may choose
     * new targets for the copy" (rule 707.10c). A port of Forge's human
     * controller: the targets are cleared and chosen again through the
     * same question as casting, from Forge's candidates and its
     * `filter`; passing before enough are chosen keeps the OLD targets
     * (Forge returns null for "unchanged").
     *
     * Known limit (STUB-005): a DIVIDED copy keeps its targets and its
     * division -- Forge carries the old division over, and re-dividing
     * it here would be a second, different question. No required card
     * reaches it.
     */
    public forge.game.spellability.TargetChoices chooseNewTargetsFor(
            SpellAbility ability, java.util.function.Predicate<forge.game.GameObject> filter, boolean optional) {
        SpellAbility sa = ability.isWrapper()
                ? ((forge.game.trigger.WrappedAbility) ability).getWrappedAbility() : ability;
        if (!sa.usesTargeting() || sa.isDividedAsYouChoose()) {
            return null;
        }
        forge.game.spellability.TargetChoices old = sa.getTargets();
        sa.clearTargets();
        // The targets by their names, never Forge's TargetChoices text.
        java.util.List<String> now = new java.util.ArrayList<>();
        for (forge.game.GameObject target : old) {
            now.add(target instanceof forge.game.card.Card card ? CardNames.nameFor(card, player.getView())
                    : target instanceof Player p ? (p == player ? "you" : p.getName())
                    : target instanceof SpellAbility spell && spell.getHostCard() != null
                    ? CardNames.nameFor(spell.getHostCard(), player.getView()) : String.valueOf(target));
        }
        String prompt = ActionWords.newTargetWords(sa.getHostCard().getName(), sa.isCopied(), now, optional);
        boolean was = choosingNewTargets;
        choosingNewTargets = true;
        try {
            if (selectTargets(sa, filter, prompt)) {
                return sa.getTargets();
            }
        } finally {
            choosingNewTargets = was;
        }
        sa.setTargets(old);
        return null;
    }

    /**
     * (Standard 4 item 3, "Cancel ... saying what comes back") while new targets are chosen for a spell already on the stack (a copy,
     * a change of targets), backing out stops only the choosing: the spell
     * keeps the targets it had. The window says so ("Stop choosing").
     */
    private boolean choosingNewTargets = false;

    private void subjectStops() {
        if (choosingNewTargets) {
            seat.host.questionFacts.subjectSays("cancel", "stop");
        }
    }

    private boolean selectTargets(SpellAbility ability,
                                  java.util.function.Predicate<forge.game.GameObject> filter,
                                  String prompt) {
        if (!ability.usesTargeting()) {
            return true;
        }
        lastTargeted = ability.getRootAbility();
        forge.game.spellability.TargetRestrictions restrictions =
                ability.getTargetRestrictions();
        int min = ability.getMinTargets();
        int max = ability.getMaxTargets();
        if (max == 0 && min == 0) {
            return true;
        }

        // Divided as you choose (Fire // Ice): every target first,
        // then how much each one gets (rule 601.2d's order; the owner's choice:
        // one split window). Every target
        // gets at least 1, so there are never more targets than there is
        // to divide.
        boolean divided = ability.isDividedAsYouChoose();
        int toDivide = divided ? ability.getStillToDivide() : 0;
        int most = toDivide > 0 ? Math.min(max, toDivide) : max;
        // The owner's choice: Cancel only where backing out
        // is legal: never on a trigger that must happen (rule 603.3d: its
        // targets are chosen as it goes on the stack, and only a "may" can be
        // declined). Forge's own fact, never read from the words.
        boolean cancellable = targetsCancellable(ability);
        boolean full = false;

        while (true) {
            int count = ability.getTargets().size();
            if (count >= most || full) {
                if (count >= min && CostPicks.waitsForDone(most, count, true)) {
                    // The owner's choice: several targets are never sent at
                    // the count by themselves: Done goes on, Cancel (where legal)
                    // backs out. The owner's choice: and a chosen target
                    // clicked again is taken back: the loop goes round again.
                    String done = askTargetsDone(ability, min, most, cancellable, prompt);
                    if (TAKEN_BACK.equals(done)) {
                        full = false;
                        continue;
                    }
                    if (!CostPicks.DONE.equals(done)) {
                        return false;
                    }
                }
                return count >= min && seat.divisions.divideAll(ability);
            }
            if (manaUsedUp(ability, min, most)) {
                full = true;
                continue;
            }
            java.util.List<forge.game.GameEntity> candidates =
                    restrictions.getAllCandidates(ability);
            // Already chosen ones are not offered again: a target
            // list is a set, and Forge rejects a repeat anyway.
            candidates.removeIf(entity -> ability.getTargets().contains(entity)
                    || (filter != null && !filter.test(entity)));

            // SPELLS ON THE STACK (Counterspell, Force of Will). Forge's
            // getAllCandidates covers players and the cards in the target
            // zone -- the stack's CARDS too, when the zone includes the
            // stack (Counterspell, Remand, Spellskite) -- but never the
            // spells themselves. Its own human client asks of the spells
            // separately (TargetSelection.chooseCardFromStack, asking
            // canTargetSpellAbility of each stack instance), and when a
            // card on the stack is picked from a mixed list it adds that
            // card's SPELL instead (TargetSelection.chooseCardFromList).
            // The spells are ported here; until then no counterspell
            // could be cast at all -- the target list was empty and the
            // cast rolled back silently (found by check-costs.py). And a card on the stack is not
            // offered as well, so a spell is offered once, as
            // "Lightning Bolt on the stack" -- its card entry did nothing
            // (counter, change-target, copy and control effects act on
            // getTargetSpells, and a card is not a spell).
            java.util.List<forge.game.zone.ZoneType> zones = restrictions.getZone();
            candidates.removeIf(entity -> entity instanceof forge.game.card.Card card
                    && offeredAsItsSpell(zones, player.getGame().getZoneOf(card) == null ? null
                    : player.getGame().getZoneOf(card).getZoneType()));
            java.util.LinkedHashMap<String, SpellAbility> onStack = new java.util.LinkedHashMap<>();
            if (zones != null && zones.contains(forge.game.zone.ZoneType.Stack)) {
                for (forge.game.spellability.SpellAbilityStackInstance instance : player.getGame().getStack()) {
                    SpellAbility there = instance.getSpellAbility();
                    if (ability.canTargetSpellAbility(there) && !ability.getTargets().contains(there)
                            && (filter == null || filter.test(there))) {
                        // The snapshot's own id for it, so a page can match them.
                        onStack.put("target:stack:" + instance.getId(), there);
                    }
                }
            }
            // "must target a Flagbearer if able"
            // (Standard Bearer, Coalition Flag, Coalition Honor Guard): the
            // engine's own filter, under the engine's own client's condition
            // (PlayerControllerHuman.chooseTargetsForStep), so only the cards it
            // allows are offered. When it filtered, its client offers no player
            // and no spell either (InputSelectTargets with mustTargetFiltered).
            java.util.List<forge.game.GameEntity> leftOut = mustTargetFilter(ability, candidates);
            if (leftOut != null) {
                onStack.clear();
                if (candidates.isEmpty() && ability.getTargets().size() < min) {
                    // The engine's client cancels here (TargetSelection: "the spell
                    // can't be cast"); the player is told why, never left guessing.
                    seat.host.questionFacts.offerRefused(seat.actedForSeat, mustTargetRefused(ability));
                    return false;
                }
            }
            if (candidates.isEmpty() && onStack.isEmpty()) {
                full = true;
                continue;
            }

            boolean enough = ability.getTargets().size() >= min;
            java.util.LinkedHashMap<String, forge.game.GameEntity> byId =
                    new java.util.LinkedHashMap<>();
            java.util.LinkedHashMap<String, String> labels =
                    new java.util.LinkedHashMap<>();
            java.util.List<String> names = new java.util.ArrayList<>();
            for (forge.game.GameEntity candidate : candidates) {
                // TYPED ids. A card id and a player id
                // share a number space, and a bare integer cannot
                // say which it means.
                String id = (candidate instanceof forge.game.card.Card card)
                        ? "target:card:" + card.getId()
                        : "target:player:" + candidate.getId();
                byId.put(id, candidate);
                // The card's name, not Forge's "Name (46)".
                names.add(candidate instanceof forge.game.card.Card card
                        ? CardNames.nameFor(card, player.getView()) : candidate.toString());
            }
            java.util.List<String> shown = targetLabels(names);
            int at = 0;
            for (String id : byId.keySet()) {
                labels.put(id, shown.get(at++));
            }
            // The spell or ability by its card's name.
            java.util.List<String> stackWords = new java.util.ArrayList<>();
            onStack.forEach((id, spell) -> stackWords.add(ActionWords.onStackWords(spell.getHostCard() == null ? null
                    : CardNames.nameFor(spell.getHostCard(), player.getView()), spell.isSpell())));
            java.util.List<String> stackShown = targetLabels(stackWords);
            int on = 0;
            for (String id : onStack.keySet()) {
                labels.put(id, stackShown.get(on++));
            }
            // Backing out is its own answer, last
            // (a pass with enough chosen means "no more", so it cannot
            // also mean "cancel"), and the page is told what is chosen
            // and whether that is enough, never reading it from words.
            if (cancellable) {
                labels.put(CANCEL_TARGETS, "Cancel");
            }
            com.google.gson.JsonObject how = new com.google.gson.JsonObject();
            how.add("targets", targetsSoFar(ability, enough, min, most, cancellable));

            seat.host.questionFacts.offerSubject(ability);
            subjectStops();
            // One of several copies going on the stack
            // together -- "2 of 7", so one answer can serve them all.
            if (seat.triggers.copiesTotal > 1 && ability.isTrigger()) {
                seat.host.questionFacts.offerCopies(seat.triggers.copyNumber, seat.triggers.copiesTotal);
            }
            // The owner's choice: why each card on the battlefield and
            // each player not offered can't be chosen, for a wrong click's note.
            java.util.Map<String, String> why = targetWhy(ability, byId.values());
            // A card or player left out only by the must-target rule
            // says so at a wrong click, not "can't target it".
            if (leftOut != null && !leftOut.isEmpty()) {
                why = new java.util.HashMap<>(why);
                String must = mustChooseNote(candidates);
                for (forge.game.GameEntity entity : leftOut) {
                    String id = entity instanceof forge.game.card.Card card ? "card:" + card.getId()
                            : seat.host.questionFacts.objectIdOf("target:player:" + entity.getId());
                    if (id != null && why.containsKey(id)) {
                        why.put(id, must);
                    }
                }
            }
            seat.host.questionFacts.offerUnavailable(why);
            com.google.gson.JsonObject before = seat.host.questionFacts.arrange();
            seat.host.questionFacts.arranging(how);
            try {
                String choice =
                        seat.host.gate().ask(
                                seat.actedForSeat,
                                seat.authorisedSeat,
                                "chooseTargetsFor",
                                // The owner's choice: and a take-back of each target
                                // chosen so far ("unpick:" + its id, never listed).
                                CostPicks.answers(labels.keySet(), chosenIds(ability)),
                                // A trigger that must happen: no pass
                                // until enough are chosen (a pass was its cancel).
                                !cancellable && !enough,
                                prompt,
                                pending -> seat.host.publishDecision(pending, labels));

                if (takeBack(ability, choice)) {
                    continue;
                }
                if (CANCEL_TARGETS.equals(choice)) {
                    // Back out, however many are chosen: Forge reads
                    // false as the player changing their mind.
                    // And it is the player's own "no",
                    // so the loop guard keeps the card on offer (before,
                    // only a null answer counted, and a Cancel here hid
                    // the card until the game changed).
                    seat.host.gate().notePlayerBackedOut();
                    return false;
                }
                if (DecisionGate.PASS.equals(choice)) {
                    // Stop. With enough targets that is "no more";
                    // without them it is "cancel", and Forge reads
                    // false as the player changing their mind.
                    return enough && seat.divisions.divideAll(ability);
                }
                SpellAbility spell = onStack.get(choice);
                if (spell != null) {
                    ability.getTargets().add(spell);
                    continue;
                }
                forge.game.GameEntity chosen = byId.get(choice);
                if (chosen == null) {
                    return enough && seat.divisions.divideAll(ability);
                }
                ability.getTargets().add(chosen);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                return false;
            } finally {
                seat.host.questionFacts.arranging(before);
            }
        }

    }

    /** What askTargetsDone returns when a target was taken back. */
    private static final String TAKEN_BACK = "taken back";

    /**
     * The owner's choice: the last question of several targets: Done
     * (or a pass, the same) returns CostPicks.DONE, the target question's own
     * Cancel or an unanswerable question null. The owner's choice: a
     * click on a chosen target takes it back and returns TAKEN_BACK.
     */
    private String askTargetsDone(SpellAbility ability, int min, int most, boolean cancellable, String prompt) {
        java.util.LinkedHashMap<String, String> labels = new java.util.LinkedHashMap<>();
        labels.put(CostPicks.DONE, "Done");
        if (cancellable) {
            labels.put(CANCEL_TARGETS, "Cancel");
        }
        com.google.gson.JsonObject how = new com.google.gson.JsonObject();
        how.add("targets", targetsSoFar(ability, true, min, most, cancellable));
        seat.host.questionFacts.offerSubject(ability);
        subjectStops();
        if (seat.triggers.copiesTotal > 1 && ability.isTrigger()) {
            seat.host.questionFacts.offerCopies(seat.triggers.copyNumber, seat.triggers.copiesTotal);
        }
        com.google.gson.JsonObject before = seat.host.questionFacts.arrange();
        seat.host.questionFacts.arranging(how);
        try {
            String choice = seat.host.gate().ask(seat.actedForSeat, seat.authorisedSeat, "chooseTargetsFor",
                    CostPicks.answers(labels.keySet(), chosenIds(ability)), false, prompt,
                    pending -> seat.host.publishDecision(pending, labels));
            if (takeBack(ability, choice)) {
                return TAKEN_BACK;
            }
            if (CANCEL_TARGETS.equals(choice)) {
                seat.host.gate().notePlayerBackedOut();
                return null;
            }
            return CostPicks.DONE;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return null;
        } finally {
            seat.host.questionFacts.arranging(before);
        }
    }

    /**
     * The owner's choice: the snapshot id of each target chosen so far,
     * in the order chosen: "card:N", "player:SEAT" or "stack:N" (the ids the
     * page draws the gems on), each with the target itself.
     */
    private java.util.LinkedHashMap<String, forge.game.GameObject> chosenById(SpellAbility ability) {
        java.util.LinkedHashMap<String, forge.game.GameObject> out = new java.util.LinkedHashMap<>();
        for (forge.game.GameObject target : ability.getTargets()) {
            String id = null;
            if (target instanceof forge.game.card.Card card) {
                id = "card:" + card.getId();
            } else if (target instanceof Player who) {
                id = seat.host.questionFacts.objectIdOf("target:player:" + who.getId());
            } else if (target instanceof SpellAbility spell) {
                for (forge.game.spellability.SpellAbilityStackInstance instance : player.getGame().getStack()) {
                    if (instance.getSpellAbility() == spell) {
                        id = "stack:" + instance.getId();
                    }
                }
            }
            if (id != null) {
                out.put(id, target);
            }
        }
        return out;
    }

    private java.util.List<String> chosenIds(SpellAbility ability) {
        return new java.util.ArrayList<>(chosenById(ability).keySet());
    }

    /**
     * The owner's choice: [choice] takes back one of
     * [ability]'s chosen targets ("unpick:card:12"): it is removed, as Forge's
     * own target selection removes a target clicked again while choosing
     * (rule 601.2c: the targets are not final until the choosing is done).
     */
    private boolean takeBack(SpellAbility ability, String choice) {
        String objectId = CostPicks.unpicked(choice);
        if (objectId == null) {
            return false;
        }
        forge.game.GameObject target = chosenById(ability).get(objectId);
        return target != null && ability.getTargets().remove(target);
    }

    /**
     * The owner's choice: the reason for each card on the battlefield,
     * and each player, that is not offered as a target of [ability] now
     * ([offered]) and not chosen already: the page shows it at the card when
     * it is clicked. Words read off Forge's facts (WhyNot.target).
     */
    private java.util.Map<String, String> targetWhy(SpellAbility ability,
            java.util.Collection<forge.game.GameEntity> offered) {
        java.util.Map<String, String> why = new java.util.HashMap<>();
        java.util.Set<forge.game.GameObject> chosen = new java.util.HashSet<>();
        ability.getTargets().forEach(chosen::add);
        for (forge.game.card.Card card : player.getGame().getCardsIn(forge.game.zone.ZoneType.Battlefield)) {
            if (!offered.contains(card) && !chosen.contains(card)) {
                why.put("card:" + card.getId(), WhyNot.target(ability, card, player));
            }
        }
        for (Player each : player.getGame().getPlayers()) {
            String id = seat.host.questionFacts.objectIdOf("target:player:" + each.getId());
            if (id != null && !offered.contains(each) && !chosen.contains(each)) {
                why.put(id, WhyNot.target(ability, each, player));
            }
        }
        return why;
    }

    /**
     * The last spell or ability whose targets this
     * controller chose (its root): the engine's "Not all target requirements
     * are met." names no ability ({@link #notifyOfValue}), and this is the one
     * it checked (SpellAbility.setupTargets runs right after the choosing).
     */
    SpellAbility lastTargeted;

    /**
     * Whether the engine's own client applies the must-target
     * filter to [ability]'s choosing: not when a parent or a sub-ability also
     * targets (PlayerControllerHuman.chooseTargetsForStep's condition, copied
     * as a condition and nothing more: the filter itself is the engine's).
     */
    static boolean canFilterMustTarget(SpellAbility ability) {
        for (SpellAbility up = ability.getParent(); up != null; up = up.getParent()) {
            if (up.usesTargeting()) {
                return false;
            }
        }
        for (SpellAbility down = ability.getSubAbility(); down != null; down = down.getSubAbility()) {
            if (down.usesTargeting()) {
                return false;
            }
        }
        return true;
    }

    /**
     * Applies the engine's
     * StaticAbilityMustTarget.filterMustTargetCards to [candidates] (cards
     * the engine does not allow, and every player and spell, are removed, as
     * its own client offers them); returns what was left out, or null when
     * the engine did not filter.
     */
    java.util.List<forge.game.GameEntity> mustTargetFilter(SpellAbility ability,
            java.util.List<forge.game.GameEntity> candidates) {
        if (ability.getHostCard() == null || !canFilterMustTarget(ability)) {
            return null;
        }
        java.util.List<forge.game.card.Card> cards = new java.util.ArrayList<>();
        for (forge.game.GameEntity entity : candidates) {
            if (entity instanceof forge.game.card.Card card) {
                cards.add(card);
            }
        }
        if (!forge.game.staticability.StaticAbilityMustTarget.filterMustTargetCards(player, cards, ability)) {
            return null;
        }
        java.util.List<forge.game.GameEntity> leftOut = new java.util.ArrayList<>();
        candidates.removeIf(entity -> {
            boolean out = !(entity instanceof forge.game.card.Card card && cards.contains(card));
            if (out) {
                leftOut.add(entity);
            }
            return out;
        });
        return leftOut;
    }

    /** A wrong click's note: "You must choose Standard Bearer if you can." */
    private String mustChooseNote(java.util.List<forge.game.GameEntity> offered) {
        java.util.List<String> names = new java.util.ArrayList<>();
        for (forge.game.GameEntity entity : offered) {
            if (entity instanceof forge.game.card.Card card) {
                String name = CardNames.nameFor(card, player.getView());
                if (!names.contains(name)) {
                    names.add(name);
                }
            }
        }
        return names.isEmpty() ? "Not all of the targets are allowed." : mustChooseWords(names);
    }

    static String mustChooseWords(java.util.List<String> names) {
        return "You must choose " + PlainWords.or(names) + " if you can.";
    }

    /**
     * Why [ability] was not cast or used: a
     * must-target rule it broke. The kinds the rule names are read off the
     * engine's own MustTarget statics that apply to it ("Flagbearer"):
     * "Shock wasn't cast: you must choose a Flagbearer if you can."
     */
    String mustTargetRefused(SpellAbility ability) {
        java.util.List<String> kinds = new java.util.ArrayList<>();
        if (ability != null) {
            for (forge.game.card.Card card : player.getGame().getCardsIn(
                    forge.game.zone.ZoneType.STATIC_ABILITIES_SOURCE_ZONES)) {
                for (forge.game.staticability.StaticAbility st : card.getStaticAbilities()) {
                    if (st.checkConditions(forge.game.staticability.StaticAbilityMode.MustTarget)
                            && st.matchesValidParam("ValidSA", ability) && st.hasParam("ValidTarget")) {
                        String kind = PlainWords.withArticle(st.getParam("ValidTarget"));
                        if (!kinds.contains(kind)) {
                            kinds.add(kind);
                        }
                    }
                }
            }
        }
        return mustTargetRefused(ability == null || ability.getHostCard() == null ? null
                : CardNames.nameFor(ability.getHostCard(), player.getView()),
                ability != null && ability.isSpell(), kinds);
    }

    static String mustTargetRefused(String card, boolean spell, java.util.List<String> kinds) {
        String what = card == null ? "That spell" : spell ? card + " wasn't cast" : card + "'s ability wasn't used";
        return kinds.isEmpty() ? what + ": not all of its targets were allowed."
                : what + ": you must choose " + PlainWords.or(kinds) + " if you can.";
    }

    /**
     * The owner's choice: whether the player may back out
     * of choosing [ability]'s targets: yes for a spell or ability they
     * started and a copy's new targets; no for a trigger, a "may" trigger
     * included.
     */
    public static boolean targetsCancellable(SpellAbility ability) {
        // The owner's choice (rule 603.3d): a trigger's targets are chosen
        // as it goes on the stack, a "may" trigger's too: no "no" here. Its one
        // "no" is asked when it resolves (confirmTrigger, rule 603.5).
        return ability == null || !ability.isTrigger() || ability.isCopied();
    }

    /** A "may" trigger: Forge's own flag, on the ability or the trigger it is part of. */
    public static boolean optionalTrigger(SpellAbility ability) {
        if (ability == null || !ability.isTrigger()) {
            return false;
        }
        SpellAbility root = ability.getRootAbility();
        return ability.isOptionalTrigger() || (root != null && root.isOptionalTrigger());
    }

    /** The target question's own "cancel" answer. */
    static final String CANCEL_TARGETS = "target:cancel";

    /**
     * What a target question has chosen so far:
     * chosen (the snapshot's ids, in the order chosen), enough (stopping
     * now goes on with them), more (how many more may be chosen) and
     * cancel (the answer that backs out). The page shows Done only when
     * enough is true, and never works this out from the prompt.
     * The owner's choice: least and most, the game's own counts, so
     * the window says "Choose up to 8 targets" and "2 chosen".
     */
    private com.google.gson.JsonObject targetsSoFar(SpellAbility ability, boolean enough, int min, int most,
                                                    boolean cancellable) {
        com.google.gson.JsonArray chosen = new com.google.gson.JsonArray();
        chosenById(ability).keySet().forEach(chosen::add);
        com.google.gson.JsonObject targets = new com.google.gson.JsonObject();
        targets.add("chosen", chosen);
        // The owner's choice: each chosen one's take-back answer, in the
        // same order: a second click on it sends this (never listed).
        com.google.gson.JsonArray back = new com.google.gson.JsonArray();
        chosen.forEach(id -> back.add(CostPicks.unpickId(id.getAsString())));
        targets.add("back", back);
        targets.addProperty("enough", enough);
        targets.addProperty("more", Math.max(0, most - ability.getTargets().size()));
        targets.addProperty("least", min);
        targets.addProperty("most", most);
        // The owner's choice: what each target after the
        // first adds to the cost, when the spell's own card says so.
        String perTarget = perTargetCost(ability);
        if (perTarget != null) {
            targets.addProperty("perTarget", perTarget);
            // The owner's choice: how many of them the player's mana pays for.
            targets.addProperty("afford", CanPay.targetsPaidFor(
                    ability, player, perTarget, ability.getTargets().size(), most));
            if (manaUsedUp(ability, min, most)) {
                targets.addProperty("usedUp", CanPay.manaFor(ability, player));
                targets.addProperty("smallerX", ability.getRootAbility().getPayCosts().hasXInAnyCostPart()
                        || ability.getRootAbility().costHasManaX());
                if (ability.hasParam("DivideEvenly") && ability.hasParam("NumDmg")) {
                    targets.addProperty("evenly", forge.game.ability.AbilityUtils.calculateAmount(
                            ability.getHostCard(), ability.getParam("NumDmg"), ability) / ability.getTargets().size());
                }
            }
        }
        // The owner's choice: the cancel answer only where backing out is
        // legal, and "may" for a trigger the player may decline (its one "no").
        if (cancellable) {
            targets.addProperty("cancel", CANCEL_TARGETS);
        }
        if (optionalTrigger(ability)) {
            targets.addProperty("may", true);
        }
        // A target for one mode of a modal spell (a
        // charm, escalate: Forge's Charm root, CharmEffect#chainAbilities):
        // the big card shows every mode, so the page's short window keeps
        // the line naming this one. A fact from Forge, not from the words.
        SpellAbility root = ability.getRootAbility();
        if (root != null && root != ability && root.getApi() == forge.game.ability.ApiType.Charm) {
            targets.addProperty("mode", true);
        }
        // The owner's choice: each of two differently-sized targets names
        // its own amount (Arc Trail: 2 damage, then 1 to "any other target"):
        // the damage this part deals when it is a fixed number (Forge's NumDmg),
        // and whether it must be another target (Forge's TargetUnique). Facts
        // from the ability, never read from the words.
        Integer damage = fixedDamage(ability);
        if (damage != null) {
            targets.addProperty("damage", damage);
        }
        if (ability.hasParam("TargetUnique")) {
            targets.addProperty("other", true);
        }
        int earlier = earlierTargets(ability);
        if (earlier > 0) {
            targets.addProperty("earlier", earlier);
        }
        return targets;
    }

    /**
     * Whether the targets chosen so far take all the mana there is (Fireball:
     * {1} more for each after the first), so no other can be paid for. Never
     * said where something besides mana may pay, nor when the engine's test
     * can't pay for even these: then the player goes on and pays by hand.
     */
    private boolean manaUsedUp(SpellAbility ability, int min, int most) {
        int chosen = ability.getTargets().size();
        String perTarget = chosen == 0 || chosen < min || chosen >= most ? null : perTargetCost(ability);
        if (perTarget == null) {
            return false;
        }
        forge.game.card.Card host = ability.getRootAbility().getHostCard();
        for (forge.game.keyword.Keyword other : java.util.List.of(forge.game.keyword.Keyword.CONVOKE,
                forge.game.keyword.Keyword.DELVE, forge.game.keyword.Keyword.IMPROVISE)) {
            if (host.hasKeyword(other)) {
                return false;
            }
        }
        return CanPay.targetsPaidFor(ability, player, perTarget, chosen, chosen + 1) == chosen;
    }

    /** How many targets were asked for before [ability]'s out of the sentence it shares with them. */
    static int earlierTargets(SpellAbility ability) {
        int earlier = 0;
        SpellAbility part = ability;
        while (part.getParent() != null && (part.getDescription() == null || part.getDescription().isBlank())) {
            part = part.getParent();
            if (part.usesTargeting()) {
                earlier++;
            }
        }
        return earlier;
    }

    /** A DealDamage ability's fixed amount ("NumDmg$ 2"), or null (X, a count, divided, not damage). */
    static Integer fixedDamage(SpellAbility ability) {
        if (ability == null || ability.getApi() != forge.game.ability.ApiType.DealDamage
                || ability.isDividedAsYouChoose()) {
            return null;
        }
        String amount = ability.getParam("NumDmg");
        if (amount == null || !amount.matches("\\d+")) {
            return null;
        }
        return Integer.valueOf(amount);
    }

    /**
     * The owner's choice: what each target after the first
     * adds to [ability]'s cost, as a mana cost ("{1}", "{W}{U}"), or null: a
     * spell whose own card raises its cost per target beyond the first --
     * Forge's RaiseCost rule on the card itself whose amount is strive's or
     * counts the spell's targets less one (Fireball, Officious Interrogation),
     * its Cost$ ({1} when it names none). A fact from the card's rules (as
     * raiseFor reads them), never its words; no card is named here.
     */
    static String perTargetCost(SpellAbility ability) {
        SpellAbility root = ability == null ? null : ability.getRootAbility();
        if (root == null || !root.isSpell() || root.getHostCard() == null) {
            return null;
        }
        for (forge.game.staticability.StaticAbility st : root.getHostCard().getStaticAbilities()) {
            if (!st.checkMode(forge.game.staticability.StaticAbilityMode.RaiseCost)
                    || !"Card.Self".equals(st.getParam("ValidCard"))) {
                continue;
            }
            String amount = st.getParamOrDefault("Amount", "");
            String counted = st.hasSVar(amount) ? st.getSVar(amount)
                    : root.getHostCard().hasSVar(amount) ? root.getHostCard().getSVar(amount) : "";
            if ("Strive".equals(amount) || counted.startsWith("TargetedObjects$Amount/Minus.1")) {
                StringBuilder cost = new StringBuilder();
                for (String shard : st.getParamOrDefault("Cost", "1").trim().split("\\s+")) {
                    cost.append('{').append(shard).append('}');
                }
                return cost.toString();
            }
        }
        return null;
    }

    /**
     * Which of a spell's targets to change -- 43 cards (Spellskite,
     * Deflecting Swat: "change the target of target spell to this"). Forge's
     * human controller asks only when the spell has two or more; here one
     * is asked too, each option the targeted object itself,
     * labelled "Savannah Lions (targeted by Arc Lightning)".
     */
    public org.apache.commons.lang3.tuple.Pair<forge.game.spellability.SpellAbilityStackInstance, forge.game.GameObject>
            chooseTarget(SpellAbility sa,
                    List<org.apache.commons.lang3.tuple.Pair<forge.game.spellability.SpellAbilityStackInstance,
                            forge.game.GameObject>> allTargets) {
        if (allTargets == null || allTargets.isEmpty()) {
            return null;
        }
        // The owner's choice: one possible target to change is asked
        // too (Spellskite on a one-target spell): lit alone, clicked.
        // Each option IS the object targeted -- "card:N" or "player:N" -- so the
        // board lights it and a click answers. Two Lions targeted read the
        // same in words ("Savannah Lions (targeted by Arc Lightning)"); on the board
        // they are two different cards.
        java.util.LinkedHashMap<String, Integer> byId = new java.util.LinkedHashMap<>();
        java.util.LinkedHashMap<String, String> labels = new java.util.LinkedHashMap<>();
        for (int n = 0; n < allTargets.size(); n++) {
            forge.game.GameObject it = allTargets.get(n).getRight();
            String id = it instanceof forge.game.card.Card card ? "card:" + card.getId()
                    : it instanceof Player p ? "player:" + p.getId() : "target:" + n;
            if (byId.containsKey(id)) {
                id = id + ":" + n; // the same object in two places of one spell
            }
            String name = it instanceof forge.game.card.Card card
                    ? CardNames.nameFor(card, player.getView())
                    : it instanceof SpellAbility aimedAt && aimedAt.getHostCard() != null
                    ? CardNames.nameFor(aimedAt.getHostCard(), player.getView()) : String.valueOf(it);
            String spell = allTargets.get(n).getLeft().getSourceCard() == null ? "the spell"
                    : allTargets.get(n).getLeft().getSourceCard().getName();
            byId.put(id, n);
            labels.put(id, name + " (targeted by " + spell + ")");
        }
        seat.host.questionFacts.offerSubject(sa, player.getView());
        try {
            String choice = seat.host.gate().ask(seat.actedForSeat, seat.authorisedSeat, "chooseTarget",
                    new java.util.ArrayList<>(byId.keySet()), true,
                    sa.getHostCard() == null ? "Which target will you change?"
                            : sa.getHostCard().getName() + ": which target will you change?",
                    pending -> seat.host.publishDecision(pending, labels));
            Integer picked = byId.get(choice);
            return allTargets.get(picked == null ? 0 : picked);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return allTargets.get(0);
        }
    }
}
