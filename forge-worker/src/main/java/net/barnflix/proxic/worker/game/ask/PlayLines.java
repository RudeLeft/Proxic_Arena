package net.barnflix.proxic.worker.game.ask;

import forge.game.player.Player;
import forge.game.spellability.SpellAbility;

import net.barnflix.proxic.worker.game.report.ReportWords;
import net.barnflix.proxic.worker.game.report.PlainWords;
import net.barnflix.proxic.worker.game.report.CostSentences;
import net.barnflix.proxic.worker.game.view.ViewerSnapshot;
import net.barnflix.proxic.worker.game.view.CardFacts;
import net.barnflix.proxic.worker.game.view.CardNames;

import java.util.List;

/**
 * The line each card's plays are offered with: casting it, its other costs, throwing it away, face down.
 */
public final class PlayLines {

    private final MatchController seat;
    private final Player player;

    PlayLines(MatchController seat) {
        this.seat = seat;
        this.player = seat.getPlayer();
    }

    /**
     * Spec 0058, item 3 -- what cycling a card also does, when it has a
     * "when you cycle this" trigger whose X the game can count now: the
     * trigger's effect after "then", X filled in ("deal 3 damage to a
     * creature (3 Goblins)"). Null otherwise.
     */
    static String whenCycled(forge.game.card.Card card) {
        for (forge.game.trigger.Trigger trigger : card.getTriggers()) {
            if (trigger.getMode() != forge.game.trigger.TriggerType.Cycled
                    || !"Card.Self".equals(trigger.getParamOrDefault("ValidCard", ""))) {
                continue;
            }
            SpellAbility effect;
            try {
                effect = trigger.ensureAbility();
            } catch (RuntimeException e) {
                continue;
            }
            Integer x = Targets.countedX(effect);
            if (x == null) {
                continue;
            }
            String said = Targets.triggerEffect(trigger.toString(), card.getName());
            String counted = CostSentences.countedX(said, x, true);
            if (said.isEmpty() || counted.equals(said)) {
                continue;
            }
            return CostSentences.thenWords(counted, card.getName());
        }
        return null;
    }

    /** What a player reads for each ability: its own description. */
    public static java.util.List<String> describe(java.util.List<SpellAbility> spells) {
        java.util.List<String> texts = new java.util.ArrayList<>();
        for (SpellAbility spell : spells) {
            String text = spell.getDescription();
            text = text == null || text.isBlank() ? spell.toString() : text;
            // Spec 0205 -- Forge's "CARDNAME" / "NICKNAME" as the card's name
            // (Petals of Insight's "return CARDNAME to its owner's hand").
            text = PlainWords.named(text, spell.getHostCard() == null ? null
                    : CardNames.cardName(spell.getHostCard()));
            // Phase 9 Amendment 20: a dungeon room, named ("Forge: Put two...").
            if (spell.hasParam("RoomName") && !text.startsWith(spell.getParam("RoomName"))) {
                // Spec 0113 (W1-197) -- "Trapped Entry: Each player loses 1 life.", no dash.
                text = spell.getParam("RoomName") + ": " + text;
            }
            texts.add(text);
        }
        return texts;
    }

    /**
     * Labels for a client that has no game state yet.
     *
     * §6.49 — presentation hints, not authority. When viewer
     * snapshots exist the client will identify an action from the
     * state it already holds (§6.48), and these become redundant
     * rather than load-bearing.
     */
    java.util.LinkedHashMap<String, String> labelsFor(
            java.util.LinkedHashMap<String, SpellAbility> byId) {
        java.util.LinkedHashMap<String, String> labels = new java.util.LinkedHashMap<>();
        byId.forEach((id, sa) -> labels.put(id, describe(sa)));
        return labels;
    }

    /**
     * One action, with WHAT IT COSTS.
     *
     * Reported by the owner: on turn one with no lands, three
     * instants were offered and none could be cast. They were
     * right that it looks wrong, and the cost is the missing
     * half of the picture -- "Fiery Temper" says nothing about
     * affordability, "Fiery Temper · {2}{R}" says everything when
     * the battlefield is empty.
     *
     * This is a LEGIBILITY fix and not a filter, deliberately.
     * Screening the list by affordability would mean deciding
     * what a board can pay, which Forge does not offer outside
     * its AI (CostPartMana.canPay returns true unconditionally)
     * and which hides legal plays the moment anything reduces a
     * cost, grants convoke, or plays for free. §6.50's second
     * rules engine is wrong in exactly the cases people build
     * decks around, so the player is told the cost and left to
     * judge.
     */
    String describe(SpellAbility sa) {
        // P6-I — as THIS player may know it: a face-down card's own
        // name is empty, which left its controller choosing between
        // options that began " — {1}{U} — Morph".
        String name = spellName(sa);
        // Spec 0057, item 1 -- an alternative cost (Allosaurus Rider) said
        // once, as the card's reminder says it: "Exile two green cards from
        // your hand instead of paying {5}{G}{G}". Forge's own line called it
        // an ADDITIONAL cost, in its script shorthand ("Card.Green"), then
        // repeated it in brackets.
        String instead = alternativeCostLine(sa);
        if (instead != null) {
            return name + " · " + instead;
        }
        String cost = costOf(sa);
        // Spec 0207 (Decision 74) -- a trigger's words without the engine's note after them.
        String what = PlainWords.withoutNote(String.valueOf(sa)).trim();

        // Forge's own description often repeats the card name
        // ("Hellspark Elemental - Creature 3 / 1") and, for a
        // mana ability, the cost as well ("{T}: Add {R}"). Seen
        // on screen, the line read "Hellspark Elemental — {1}{R}
        // — Hellspark Elemental - Creature 3 / 1", which buries
        // the only part that differs between two options.
        if (what.startsWith(name)) {
            what = what.substring(name.length()).replaceFirst("^\s*[-–—:]\s*", "").trim();
        }
        if (!cost.isEmpty() && what.startsWith(cost)) {
            cost = "";
        }
        // Spec 0113 (W1-219, W1-262, W1-331, W1-332, W1-350) -- never Forge's
        // "Creature 3 / 1", "by Courser of Kruphix (50)" or " - ".
        forge.game.card.Card host = sa.getHostCard();
        String zone = host == null || host.getZone() == null ? null : ReportWords.zoneWords(host.getZone().getZoneType());
        String other = host != null && host.isAdventureCard()
                ? host.getState(forge.card.CardStateName.Secondary).getName() : null;
        String cast = castLine(sa, what);
        what = cast != null ? cast : ActionWords.actionWords(what, zone, other);
        // Spec 0197 -- Forge writes the power-up keyword "Power-Up" before its
        // dash; the card prints "Power-up" (as exhaust's "Exhaust" is printed),
        // so the label says it the card's way and its dash is the card's own.
        what = what.replace("Power-Up \u2014", "Power-up \u2014");

        StringBuilder label = new StringBuilder(name);
        if (!cost.isEmpty()) {
            label.append(" · ").append(cost);
        }
        if (!what.isEmpty()) {
            label.append(" · ").append(what);
        }
        return label.toString();
    }

    /**
     * Spec 0266 item 1 (Decision 134 Q1 A) -- a permanent spell's plain cast
     * says what the card does: "Cast Bonesplitter. Equipped creature gets
     * +2/+0. Equip {1}", the card's own words as the game holds them (the
     * close-up's), reminder text left out; a card with none, "Cast Grizzly
     * Bears." Forge's own line ([what], the name taken off) is only the
     * card's type ("Creature 2 / 2", or nothing), which said nothing. Null for
     * anything else: an instant or sorcery, another way to cast, a face-down card.
     */
    static String castLine(SpellAbility sa, String what) {
        forge.game.card.Card host = sa == null ? null : sa.getHostCard();
        if (host == null || !sa.isSpell() || host.isFaceDown() || host.isInstant() || host.isSorcery()
                || !(what.isEmpty() || ActionWords.POWER_TOUGHNESS.matcher(what).matches())) {
            return null;
        }
        String name = host.getName();
        String rules = CardFacts.rulesText(host.getView(), host.getView().getCurrentState(), name);
        StringBuilder line = new StringBuilder("Cast ").append(name).append('.');
        for (String part : rules == null ? new String[0] : rules.split("\n")) {
            String said = part.replaceAll("\\s*\\([^()]*\\)", "").trim();
            if (said.isEmpty()) {
                continue;
            }
            char last = line.charAt(line.length() - 1);
            line.append(last == '.' || last == '!' || last == ')' ? " " : ". ").append(said);
        }
        return line.toString();
    }

    /**
     * Spec 0057, item 1 -- a spell cast for an alternative cost a static
     * ability grants ("You may exile two green cards from your hand rather
     * than pay this spell's mana cost"): its cost's own parts, then what
     * they replace. Null for any other option.
     */
    static String alternativeCostLine(SpellAbility sa) {
        if (sa == null || !sa.isSpell() || sa.getPayCosts() == null) {
            return null;
        }
        String described = String.valueOf(sa.getDescription());
        boolean alternative = sa.isOptionalCostPaid(forge.game.spellability.OptionalCost.AltCost)
                || described.contains(" instead of its mana cost)");
        if (!alternative) {
            return null;
        }
        java.util.List<String> parts = new java.util.ArrayList<>();
        String host = sa.getHostCard() == null ? "" : sa.getHostCard().getName();
        for (forge.game.cost.CostPart part : sa.getPayCosts().getCostParts()) {
            if (part instanceof forge.game.cost.CostPartMana mana) {
                forge.card.mana.ManaCost m = mana.getMana();
                if (m == null || m.isNoCost() || m.isZero()) {
                    continue;
                }
                parts.add(m.toString());
            } else {
                parts.add(PlainWords.named(part.toString(), host));
            }
        }
        forge.card.mana.ManaCost printed = sa.getCardState() != null
                ? sa.getCardState().getManaCost()
                : sa.getHostCard() == null ? null : sa.getHostCard().getManaCost();
        return PlainWords.insteadOf(parts, printed == null || printed.isNoCost() ? "" : printed.toString());
    }

    /**
     * Spec 0057, item 5 -- for each card in hand with an option that DISCARDS
     * it (cycling, landcycling, a channel-style ability from the hand), what
     * each of its options is: "land" (its land play), "spell" (its ordinary
     * cast), or the discarding kind, with the words the menu shows. Read off
     * Forge's own ability (its keyword, its zone, its cost), never the card's
     * text. Cards without such a choice get nothing: their menu is as before.
     */
    java.util.Map<String, com.google.gson.JsonObject> usesFor(
            java.util.Map<String, SpellAbility> byId) {
        java.util.Map<Integer, java.util.List<String>> byCard = new java.util.HashMap<>();
        java.util.Map<String, String> ways = new java.util.HashMap<>();
        for (java.util.Map.Entry<String, SpellAbility> option : byId.entrySet()) {
            SpellAbility sa = option.getValue();
            forge.game.card.Card card = sa.getHostCard();
            if (card == null || !card.isInZone(forge.game.zone.ZoneType.Hand)) {
                continue;
            }
            byCard.computeIfAbsent(card.getId(), k -> new java.util.ArrayList<>()).add(option.getKey());
            ways.put(option.getKey(), wayOf(sa));
        }
        java.util.Map<String, com.google.gson.JsonObject> uses = new java.util.HashMap<>();
        for (java.util.List<String> ids : byCard.values()) {
            boolean discards = ids.stream().map(ways::get)
                    .anyMatch(w -> "cycling".equals(w) || "landcycling".equals(w) || "channel".equals(w));
            if (!discards) {
                continue;
            }
            for (String id : ids) {
                String way = ways.get(id);
                if (way == null) {
                    continue;
                }
                SpellAbility sa = byId.get(id);
                forge.game.card.Card card = sa.getHostCard();
                com.google.gson.JsonObject use = new com.google.gson.JsonObject();
                use.addProperty("kind", way);
                switch (way) {
                    case "land" -> {
                        use.addProperty("title", "Play it as your land");
                        if (entersTapped(card)) {
                            use.addProperty("line", "It comes in tapped.");
                        }
                    }
                    case "spell" -> {
                        use.addProperty("title", "Cast it");
                        // Spec 0113 (W1-349) -- the printed type-line dash ("Creature — Goblin").
                        String types = card.getType() == null ? "" : card.getType().toString().replace(" - ", " — ");
                        if (!types.isBlank()) {
                            use.addProperty("line", types);
                        }
                        String cost = costOf(sa);
                        if (!cost.isBlank()) {
                            use.addProperty("cost", cost);
                        }
                    }
                    default -> {
                        String keyword = "landcycling".equals(way)
                                ? sa.getParamOrDefault("PrecostDesc", "")
                                : "channel".equals(way) ? sa.getParamOrDefault("PrecostDesc", "") : "Cycling";
                        use.addProperty("title", CostSentences.discardTitle(way, keyword));
                        forge.game.cost.Cost costs = sa.getPayCosts();
                        if (costs != null && costs.hasManaCost()) {
                            String mana = costs.getTotalMana().toString().trim();
                            if (!mana.isEmpty() && !"{0}".equals(mana)) {
                                use.addProperty("cost", mana);
                            }
                        }
                        String effect = PlainWords.effectWords(
                                sa.getParamOrDefault("SpellDescription", String.valueOf(sa.getDescription())),
                                card.getName());
                        // Spec 0058, item 3: "..., then deal 3 damage to a
                        // creature (3 Goblins)" -- the Gempalms' cycle trigger.
                        String then = "cycling".equals(way) || "landcycling".equals(way) ? whenCycled(card) : null;
                        if (then != null && !effect.isBlank()) {
                            String e = effect.trim();
                            effect = (e.endsWith(".") ? e.substring(0, e.length() - 1) : e) + ", then " + then + ".";
                        }
                        use.addProperty("line", CostSentences.discardLine(card.getName(), effect, card.isLand()));
                    }
                }
                uses.put(id, use);
            }
        }
        return uses;
    }

    /**
     * Spec 0258 item 20 -- a spell cast face down (morph, disguise, a card
     * cast face down by another's permission): "Cast face down · 3 mana",
     * "A hidden 2/2. Turn it face up later for its morph cost." Null for any
     * other option.
     */
    static com.google.gson.JsonObject faceDownUse(SpellAbility sa) {
        if (sa == null || !sa.isSpell() || !sa.isCastFaceDown()) {
            return null;
        }
        forge.game.cost.Cost costs = sa.getPayCosts();
        int mana = costs == null || !costs.hasManaCost() ? 0 : costs.getTotalMana().getCMC();
        forge.game.card.Card card = sa.getHostCard();
        String keyword = null;
        for (forge.game.keyword.Keyword k : java.util.List.of(forge.game.keyword.Keyword.MORPH,
                forge.game.keyword.Keyword.MEGAMORPH, forge.game.keyword.Keyword.DISGUISE)) {
            if (card != null && card.hasKeyword(k)) {
                keyword = k.toString().toLowerCase(java.util.Locale.ROOT);
            }
        }
        com.google.gson.JsonObject use = new com.google.gson.JsonObject();
        use.addProperty("kind", "facedown");
        use.addProperty("title", faceDownTitle(mana));
        use.addProperty("line", faceDownLine(keyword));
        return use;
    }

    /** "Cast face down · 3 mana". */
    static String faceDownTitle(int mana) {
        return "Cast face down · " + mana + " mana";
    }

    /** "A hidden 2/2. Turn it face up later for its morph cost." */
    static String faceDownLine(String keyword) {
        return keyword == null ? "A hidden 2/2."
                : "A hidden 2/2. Turn it face up later for its " + keyword + " cost.";
    }

    /**
     * Spec 0061, item 1 -- each card in hand whose every option offered now
     * throws it away (cycling, landcycling, channel: `uses` says which): the
     * play it does NOT have, as a greyed row for its menu -- {"Play it as
     * your land" or "Cast it", why (WhyNot's words, without the full stop,
     * as the approved canvas has them), "land" or "spell"}. Nothing here
     * offers or withholds anything: Forge's options are unchanged.
     */
    java.util.Map<String, String[]> missingPlays(
            java.util.Map<String, SpellAbility> byId, java.util.Map<String, com.google.gson.JsonObject> uses) {
        java.util.Map<Integer, Boolean> onlyThrows = new java.util.LinkedHashMap<>();
        java.util.Map<Integer, forge.game.card.Card> cards = new java.util.HashMap<>();
        for (java.util.Map.Entry<String, SpellAbility> option : byId.entrySet()) {
            forge.game.card.Card card = option.getValue().getHostCard();
            if (card == null || !card.isInZone(forge.game.zone.ZoneType.Hand)) {
                continue;
            }
            com.google.gson.JsonObject use = uses.get(option.getKey());
            String kind = use == null || !use.has("kind") ? null : use.get("kind").getAsString();
            boolean throwsAway = "cycling".equals(kind) || "landcycling".equals(kind) || "channel".equals(kind);
            cards.put(card.getId(), card);
            onlyThrows.merge(card.getId(), throwsAway, Boolean::logicalAnd);
        }
        java.util.Map<String, String[]> rows = new java.util.LinkedHashMap<>();
        onlyThrows.forEach((id, only) -> {
            if (!only) {
                return;
            }
            forge.game.card.Card card = cards.get(id);
            String why = WhyNot.play(card, player);
            if (why.endsWith(".")) {
                why = why.substring(0, why.length() - 1);
            }
            rows.put("card:" + id, card.isLand()
                    ? new String[] {"Play it as your land", why, "land"}
                    : new String[] {"Cast it", why, "spell"});
        });
        return rows;
    }

    /** Spec 0057, item 5 -- what an option of a card in hand does with it; null for anything else. */
    private static String wayOf(SpellAbility sa) {
        if (sa.isLandAbility()) {
            return "land";
        }
        if (sa.isKeyword(forge.game.keyword.Keyword.TYPECYCLING)) {
            return "landcycling";
        }
        if (sa.isKeyword(forge.game.keyword.Keyword.CYCLING)) {
            return "cycling";
        }
        if (sa.isActivatedAbility() && sa.getPayCosts() != null) {
            for (forge.game.cost.CostPart part : sa.getPayCosts().getCostParts()) {
                if (part instanceof forge.game.cost.CostDiscard && part.payCostFromSource()) {
                    return "channel";
                }
            }
        }
        if (sa.isSpell() && sa.isBasicSpell() && alternativeCostLine(sa) == null) {
            return "spell";
        }
        return null;
    }

    /** Forge's own test for a tapped land (its AI's): "CARDNAME enters tapped." */
    private static boolean entersTapped(forge.game.card.Card card) {
        for (forge.game.replacement.ReplacementEffect repl : card.getReplacementEffects()) {
            if ("CARDNAME enters tapped.".equals(repl.getParamOrDefault("Description", ""))) {
                return true;
            }
        }
        return false;
    }

    /** Questions that start with a verb read on after "Yes, ": "Yes, pay {2} for Rhystic Study". */
    private static final java.util.Set<String> VERBS = java.util.Set.of(
            "Use", "Pay", "Do", "Put", "Return", "Sacrifice", "Discard", "Exile", "Draw", "Reveal", "Shuffle",
            "Cast", "Play", "Tap", "Untap", "Search", "Choose", "Keep", "Take", "Have", "Add", "Remove", "Let");

    /**
     * Phase 9 Amendment 13 (item 11) -- the yes answer, without a dash:
     * "Yes, pay {2} for Rhystic Study" for a question that starts with a
     * verb; "Yes: Mages' Contest: top the bid?" keeps a name's capital.
     */
    public static String yesLabel(String question) {
        String q = question == null ? "" : question.trim();
        int space = q.indexOf(' ');
        String first = space > 0 ? q.substring(0, space) : q;
        if (VERBS.contains(first)) {
            String said = q.endsWith("?") ? q.substring(0, q.length() - 1) : q;
            return "Yes, " + Character.toLowerCase(said.charAt(0)) + said.substring(1);
        }
        return "Yes: " + q;
    }

    /**
     * What this costs, from wherever Forge keeps it.
     *
     * An ACTIVATED ability carries its own pay costs; a SPELL
     * usually does not, and the mana cost lives on the card. The
     * first version read only the ability's and showed nothing
     * at all for every spell -- which is precisely the case the
     * owner reported.
     */
    static String costOf(SpellAbility sa) {
        forge.game.cost.Cost costs = sa.getPayCosts();
        // Spec 0169 (B3) -- a SPELL's cost is its mana cost. Forge's text for a
        // spell's costs leaves the mana out and says only the extra part ("As
        // an additional cost to cast this spell, sacrifice an artifact or
        // creature."), which for Deadly Dispute, Village Rites and about 215
        // others became the whole cost, and describe() then dropped the
        // words as a repeat: no mana cost anywhere on the button. The extra
        // cost stays in the words after it. A flashback or escape cast keeps
        // its own cost here too: Forge puts it on that cast's pay costs
        // (Think Twice's {2}{U}, Cling to Dust's {3}{B} with the exile part in
        // the words); an alternative cost a static grants is
        // alternativeCostLine's (spec 0057).
        if (sa.isSpell()) {
            if (costs != null && costs.hasManaCost()) {
                String mana = costs.getTotalMana().toString().trim();
                if (!mana.isEmpty()) {
                    return mana;
                }
            }
            return faceManaCost(sa);
        }
        if (costs != null) {
            String text = costs.toString();
            if (text != null && !text.isBlank() && !"".equals(text.trim())) {
                // Cost text is Forge's TEMPLATE: a cost that names its
                // own card says "CARDNAME", which Forge substitutes
                // when it shows it. Seen on a graveyard ability as
                // "{3}{U}, Exile CARDNAME from your graveyard".
                return PlainWords.named(text.trim(), sa.getHostCard().getName());
            }
            // Some abilities carry a mana cost whose TEXT is blank -- a
            // Room's "Unlock Locker Room" costs {4}{U}, and fell through to
            // the card's open door, {U} (found 2026-10-20, P6-AJ).
            if (costs.hasManaCost()) {
                String mana = costs.getTotalMana().toString().trim();
                if (!mana.isEmpty()) {
                    return mana;
                }
            }
        }
        return faceManaCost(sa);
    }

    /**
     * The FACE this spell is cast from, when it has one: Fire's {1}{R},
     * Stomp's {1}{R}, a Room door's own cost. The card's mana cost is
     * the combined one ({2}{R}{U} for Fire // Ice), which put the
     * wrong price on every half (found by the P6-AJ scenarios,
     * 2026-10-20). A fused cast's state is the whole card, so it keeps
     * the combined cost, which is what fusing costs.
     */
    private static String faceManaCost(SpellAbility sa) {
        forge.card.mana.ManaCost mana = sa.isSpell() && sa.getCardState() != null
                ? sa.getCardState().getManaCost()
                : sa.getHostCard().getManaCost();
        return mana == null ? "" : mana.toString().trim();
    }

    /**
     * The name a spell is cast UNDER: its face's ("Fire", "Stomp", "Locker
     * Room") rather than the whole card's. Face-down cards keep
     * {@link ViewerSnapshot#nameFor}'s rules.
     */
    private String spellName(SpellAbility sa) {
        forge.game.card.Card host = sa.getHostCard();
        if (sa.isSpell() && !host.isFaceDown() && sa.getCardState() != null) {
            String face = sa.getCardState().getName();
            if (face != null && !face.isBlank()) {
                return face;
            }
        }
        return CardNames.nameFor(host, player.getView());
    }
}
