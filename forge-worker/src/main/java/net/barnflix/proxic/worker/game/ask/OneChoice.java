package net.barnflix.proxic.worker.game.ask;

import forge.game.player.Player;
import forge.game.spellability.SpellAbility;

import net.barnflix.proxic.worker.game.run.DecisionGate;
import net.barnflix.proxic.worker.game.run.GameHost;
import net.barnflix.proxic.worker.game.report.ActionReports;
import net.barnflix.proxic.worker.game.report.Causes;
import net.barnflix.proxic.worker.game.report.PlainWords;
import net.barnflix.proxic.worker.game.view.ViewerSnapshot;

import java.util.List;

/**
 * Choosing one card, player or effect.
 */
public final class OneChoice {

    private final MatchController seat;
    private final Player player;

    OneChoice(MatchController seat) {
        this.seat = seat;
        this.player = seat.getPlayer();
    }

    /**
     * Which replacement applies first — §6.105, AGENTS FORGE-RULE.
     *
     * When two effects both want to change the same event, the
     * affected player picks the order. It is MANDATORY: the game
     * cannot continue until one is chosen, so no pass is offered.
     *
     * Forge's own human path decides when it is a real choice and
     * this ports it, card numbers aside (Phase 9 Amendment 20, in
     * chooseReplacement): one option is not a choice, and
     * neither is a list whose entries all read the same — that is
     * the same effect reached more than once, and asking would be
     * asking which of two identical things you prefer. Anything
     * else goes to the player.
     */
    public forge.game.replacement.ReplacementEffect chooseSingleReplacementEffect(
            List<forge.game.replacement.ReplacementEffect> possible) {
        forge.game.replacement.ReplacementEffect chosen = chooseReplacement(possible);
        // Spec 0080 -- a prevention chosen: the damage it is about to stop is noted.
        try {
            seat.host.movesWatch.replacementChosen(chosen);
        } catch (RuntimeException e) {
            System.err.println("proxic: prevented damage not noted: " + e);
        }
        return chosen;
    }

    private forge.game.replacement.ReplacementEffect chooseReplacement(
            List<forge.game.replacement.ReplacementEffect> possible) {
        if (possible == null || possible.isEmpty()) {
            return null;
        }
        forge.game.replacement.ReplacementEffect first = possible.get(0);
        if (possible.size() == 1) {
            return first;
        }
        // Phase 9 Amendment 20: "the same" means the same words, without
        // Forge's card numbers -- two Leylines of the Void read "Leyline of
        // the Void (37) - ..." and "(10) - ...", and were asked.
        String firstText = withoutCardNumbers(String.valueOf(first));
        boolean allTheSame = possible.stream()
                .allMatch(effect -> effect == first || firstText.equals(withoutCardNumbers(String.valueOf(effect))));
        if (allTheSame) {
            sameNotAsked(possible);
            return first;
        }
        // Spec 0258 item 16 (Decision 125, RULES_COVERAGE "answered without
        // asking") -- a battle entering: its protector and its defense
        // counters both happen whichever goes first, so the order is not
        // asked. Only this pair; any other "which first" still asks.
        forge.game.replacement.ReplacementEffect protector = battleProtectorOfPair(possible);
        if (protector != null) {
            return protector;
        }

        java.util.LinkedHashMap<String, forge.game.replacement.ReplacementEffect> byId =
                new java.util.LinkedHashMap<>();
        java.util.LinkedHashMap<String, String> labels = new java.util.LinkedHashMap<>();
        for (forge.game.replacement.ReplacementEffect effect : possible) {
            String id = "replacement:" + byId.size();
            byId.put(id, effect);
            // Spec 0113 (W1-185, W1-255) -- "Leyline of the Void: If a card would ...".
            labels.put(id, withoutCardNumbers(String.valueOf(effect)).replaceFirst(" - ", ": "));
        }

        try {
            String choice =
                    seat.host.gate().ask(
                            seat.actedForSeat,
                            seat.authorisedSeat,
                            "chooseSingleReplacementEffect",
                            new java.util.ArrayList<>(byId.keySet()),
                            true,
                            pending -> seat.host.publishDecision(pending, labels));
            forge.game.replacement.ReplacementEffect chosen = byId.get(choice);
            // The gate refuses a pass on a mandatory decision, so
            // a miss here means the list moved underneath us. The
            // first is then the only answer that is certainly
            // still valid, and returning null would strand the
            // game.
            return chosen == null ? first : chosen;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return first;
        }
    }

    /**
     * Spec 0258 item 16 -- the protector of a battle entering (Invasion of
     * Zendikar), when the only two effects are that battle's own: choosing
     * its protector and entering with its defense counters; else null.
     */
    static forge.game.replacement.ReplacementEffect battleProtectorOfPair(
            List<forge.game.replacement.ReplacementEffect> possible) {
        if (possible.size() != 2) {
            return null;
        }
        forge.game.card.Card battle = possible.get(0).getHostCard();
        if (battle == null || !battle.isBattle() || possible.get(1).getHostCard() != battle) {
            return null;
        }
        forge.game.replacement.ReplacementEffect protector = null;
        boolean counters = false;
        for (forge.game.replacement.ReplacementEffect effect : possible) {
            SpellAbility does = effect.getOverridingAbility();
            if (effect.hasParam("BattleProtector")) {
                protector = effect;
            } else if (does != null && does.getApi() == forge.game.ability.ApiType.PutCounter
                    && "DEFENSE".equals(does.getParam("CounterType"))) {
                counters = true;
            }
        }
        return counters ? protector : null;
    }

    /** "Leyline of the Void (37) - If a card..." -> "Leyline of the Void - If a card...". */
    public static String withoutCardNumbers(String text) {
        return text == null ? "" : text.replaceAll(" \\(\\d+\\)", "");
    }

    /**
     * Phase 9 Amendment 20 -- identical choices are not asked. Spec 0083
     * (17, owner): nor told -- the grey "they do the same thing here, so the
     * order doesn't matter" notice is gone; the card's own move shows what
     * happened, and the effects' permanents pulse gold (Causes#pulseFor).
     */
    private void sameNotAsked(List<forge.game.replacement.ReplacementEffect> possible) {
        java.util.List<forge.game.card.Card> hosts = new java.util.ArrayList<>();
        for (forge.game.replacement.ReplacementEffect effect : possible) {
            hosts.add(effect.getHostCard());
        }
        seat.host.sameReplaced(hosts);
    }

    /**
     * Which KIND of counter — PHASE_06 §6.50, FORGE-RULE.
     *
     * Reached by cards that put, move or remove a counter without
     * naming which one, and it is a real decision with real
     * consequences: a +1/+1 counter and a -1/-1 counter on the
     * same creature annihilate, a charge counter spent is a charge
     * counter gone. Nothing here reasons about which counter is
     * better, and nothing picks on the player's behalf.
     *
     * FORGE chooses the candidates. Every call site builds the
     * list from what that effect and that permanent actually allow,
     * and several of them collapse a single candidate before asking
     * at all — which is why a one-option list is answered here
     * rather than published: the call sites that do ask with one
     * option are asking a question with one answer.
     *
     * The prompt is Forge's own localised text, passed through
     * because it is the only thing that says WHY the choice is
     * being made.
     *
     * The survey found this one. Three decks drove 1,814 decisions
     * and reached exactly one unimplemented kind, this — Legion
     * Warboss's mentor trigger on a creature already carrying
     * counters.
     */
    public forge.game.card.CounterType chooseCounterType(
            List<forge.game.card.CounterType> options,
            forge.game.spellability.SpellAbility sa,
            String prompt,
            java.util.Map<String, Object> params) {
        if (options == null || options.isEmpty()) {
            return null;
        }
        forge.game.card.CounterType first = options.get(0);
        if (options.size() == 1) {
            return first;
        }

        java.util.LinkedHashMap<String, forge.game.card.CounterType> byId =
                new java.util.LinkedHashMap<>();
        java.util.LinkedHashMap<String, String> labels = new java.util.LinkedHashMap<>();
        for (forge.game.card.CounterType type : options) {
            // §6.46 — typed, like every other object id. A counter
            // name is not a number, but the prefix is what tells a
            // client what it is answering about.
            String id = "counter:" + type.getName();
            byId.put(id, type);
            // Spec 0113 (W1-186, W1-256) -- "+1/+1 counter", "charge counter", never "Blood_token".
            labels.put(id, PlainWords.counterName(type.getName()) + " counter");
        }

        try {
            String choice =
                    seat.host.gate().ask(
                            seat.actedForSeat,
                            seat.authorisedSeat,
                            "chooseCounterType",
                            new java.util.ArrayList<>(byId.keySet()),
                            true,
                            // Phase 9 Amendment 20: without Forge's card numbers.
                            withoutCardNumbers(prompt),
                            pending -> seat.host.publishDecision(pending, labels));
            forge.game.card.CounterType chosen = byId.get(choice);
            // Mandatory, so the gate refused a pass. A miss means
            // the candidates moved; the first is then the only
            // answer still certainly valid, and returning null
            // would strand the effect mid-resolution.
            return chosen == null ? first : chosen;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return first;
        }
    }

    /**
     * Which of several static abilities applies -- a port of Forge's
     * own human controller: one, or a cost reduction (Thoughtcast's
     * affinity), needs no question and takes the first; otherwise the
     * player chooses. Was a loud stub: Thoughtcast stopped the match.
     */
    public forge.game.staticability.StaticAbility chooseSingleStaticAbility(
            java.util.List<forge.game.staticability.StaticAbility> possible) {
        forge.game.staticability.StaticAbility first = possible.get(0);
        boolean costReduction = first.getMode().contains(forge.game.staticability.StaticAbilityMode.ReduceCost);
        if (possible.size() == 1 || costReduction) {
            return first;
        }
        java.util.List<String> texts = new java.util.ArrayList<>();
        // Spec 0113 (W1-196, W1-261) -- the card by its name, never Card.toString's "(12)".
        possible.forEach(st -> texts.add(ViewerSnapshot.nameFor(st.getHostCard(), player.getView()) + " · "
                + withoutCardNumbers(String.valueOf(st))));
        int picked = seat.askIndex("chooseSingleStaticAbility", texts, true, "Which applies first?");
        return picked < 0 ? first : possible.get(picked);
    }

    /**
     * One ability out of several Forge offers for an effect -- which
     * room of a dungeon to enter next. Forge's human controller does
     * not ask fewer than two; here one is asked too (spec 0104), none is not.
     */
    public SpellAbility chooseSingleSpellForEffect(
            java.util.List<SpellAbility> spells, SpellAbility sa, String title, java.util.Map<String, Object> params) {
        // Spec 0104 (owner, Q1 A) -- one is asked too (a dungeon's only next
        // room, the one spell to copy); none is still no question.
        if (spells.isEmpty()) {
            return null;
        }
        int picked = seat.askIndex("chooseSingleSpellForEffect", PlayLines.describe(spells), true, title);
        return spells.get(Math.max(picked, 0));
    }

    /**
     * `num` abilities out of several, all different -- Mind Bend's
     * "a colour word or a basic land type", Forge's GenericChoice. A
     * port of Forge's human controller (exactly `num`), asked one at a
     * time. Was a loud stub: Mind Bend stopped the match (found
     * 2026-10-20).
     */
    public java.util.List<SpellAbility> chooseSpellAbilitiesForEffect(
            java.util.List<SpellAbility> spells, SpellAbility sa, String title, int num,
            java.util.Map<String, Object> params) {
        java.util.List<SpellAbility> remaining = new java.util.ArrayList<>(spells);
        java.util.List<SpellAbility> chosen = new java.util.ArrayList<>();
        while (chosen.size() < num && !remaining.isEmpty()) {
            // Spec 0104 (owner, Q1 A) -- asked when one remains, or when all
            // the remaining must be taken: each is seen and clicked.
            int picked = seat.askIndex("chooseSpellAbilitiesForEffect", PlayLines.describe(remaining), true, title);
            chosen.add(remaining.remove(Math.max(picked, 0)));
        }
        return chosen;
    }

    /**
     * Spec 0104 -- a choice from another player's hand shows the whole hand
     * the chooser was shown, not only the cards it allows: [showing] (the
     * candidates) gains the other cards of that hand Forge showed this
     * player -- revealed to them (SeenHands, from MatchController#reveal)
     * or in the question's own delayed reveal (Castigate) -- and [how] gets
     * the hand's owner and, per card not offered, Forge's reason
     * ({@link NotChosen}). They travel WITH the question, to this seat
     * alone: the reveal itself may not be shown to the one choosing
     * (ActionReports#choosingNow). A card Forge did not show stays out.
     */
    private void alsoShown(java.util.List<forge.game.card.Card> showing,
            forge.game.player.DelayedReveal delayedReveal, SpellAbility sa, com.google.gson.JsonObject how) {
        if (showing.isEmpty() || showing.get(0).getOwner() == null) {
            return;
        }
        Player owner = showing.get(0).getOwner();
        how.addProperty("owner", seat.seatOfPlayer(owner));
        java.util.Set<Integer> inReveal = new java.util.HashSet<>();
        if (delayedReveal != null && delayedReveal.getCards() != null) {
            delayedReveal.getCards().forEach(view -> inReveal.add(view.getId()));
            // Spec 0245 -- shown to this seat with the question: a look at that hand like any other.
            if (owner != player && delayedReveal.getZone().contains(forge.game.zone.ZoneType.Hand)) {
                seat.host.seenCards.seenInHand(seat.actedForSeat, new java.util.ArrayList<>(inReveal));
            }
        }
        java.util.Set<Integer> offered = new java.util.HashSet<>();
        showing.forEach(card -> offered.add(card.getId()));
        com.google.gson.JsonObject why = new com.google.gson.JsonObject();
        for (forge.game.card.Card card : owner.getCardsIn(forge.game.zone.ZoneType.Hand)) {
            if (offered.contains(card.getId())) {
                continue;
            }
            if (!inReveal.contains(card.getId()) && !seat.host.seenCards.seenInHandBy(card.getId(), seat.actedForSeat)) {
                continue;
            }
            showing.add(card);
            why.addProperty("card:" + card.getId(), NotChosen.why(card, sa));
        }
        if (why.size() > 0) {
            how.add("why", why);
        }
    }

    /** Spec 0104 -- whether this choice is asked in the effect's own words ({@link #choicePrompt}) rather than Forge's title. */
    static boolean choiceInCardWords(SpellAbility sa) {
        // Spec 0104 -- where Forge's own title is generic ("Select a card from
        // Bob's hand", "Choose a card"): a card moved between zones, a card or
        // a player chosen. Elsewhere Forge's title already names the choice
        // ("Choose your Ring-bearer"; the effect's words, "The Ring tempts
        // you.", would not), and it stays.
        if (sa == null || sa.getApi() == null) {
            return false;
        }
        return switch (sa.getApi()) {
            case ChangeZone, ChangeZoneAll, ChooseCard, ChoosePlayer -> true;
            default -> false;
        };
    }

    /**
     * Spec 0104 -- what a card or player is chosen FOR, in the effect's own
     * words: the ability's description (a sub-ability's own, else its
     * spell's), a trigger's text. Built like {@link #targetPrompt} but
     * whole: Divine Reckoning's "Each player chooses a creature they
     * control. Destroy the rest." Null when Forge gives no words (its own
     * title is asked then).
     */
    static String choicePrompt(SpellAbility sa) {
        if (sa == null || sa.getHostCard() == null) {
            return null;
        }
        String name = sa.getHostCard().getName();
        SpellAbility root = sa.getRootAbility();
        String own = sa.getDescription() == null ? "" : sa.getDescription().trim();
        if (own.isEmpty() && root != null && root.isTrigger() && root.getTrigger() != null) {
            String said = Targets.triggerEffect(root.getTrigger().toString(), name);
            return said.isEmpty() ? null : (said.startsWith(name) ? said : name + ": " + said);
        }
        if (own.isEmpty() && root != null && root != sa && root.getDescription() != null) {
            own = root.getDescription().trim();
        }
        return choiceWords(own, name, sa.isAbility() || (root != null && root.isAbility()));
    }

    /** [choicePrompt]'s words from [description]: "Name: effect", an ability's cost left out. */
    static String choiceWords(String description, String name, boolean ability) {
        if (description == null || description.isBlank() || name == null) {
            return null;
        }
        String effect = description.trim();
        int colon = effect.indexOf(": ");
        if (ability && colon > 0 && colon < effect.length() - 2) {
            effect = effect.substring(colon + 2).trim();
        }
        effect = Targets.plainSubject(PlainWords.named(effect, name), name);
        if (effect.isEmpty()) {
            return null;
        }
        if (!effect.matches("(?s).*[.!?)]$")) {
            effect = effect + ".";
        }
        return effect.startsWith(name) ? effect : name + ": " + effect;
    }

    /**
     * Phase 9 Amendment 20 -- a dungeon's rooms from its card text ("Cave
     * Entrance -- Scry 1. (Leads to: Goblin Lair, Mine Tunnels)" a line
     * each): name, words, where it leads. Null when the text isn't a
     * dungeon's.
     */
    static com.google.gson.JsonObject dungeonRooms(String name, String oracle) {
        if (oracle == null || oracle.isBlank()) {
            return null;
        }
        com.google.gson.JsonArray rooms = new com.google.gson.JsonArray();
        java.util.regex.Pattern room = java.util.regex.Pattern.compile(
                "^(.+?) \u2014 (.+?)(?: \\(Leads to: (.+)\\))?$");
        for (String line : oracle.split("\\r?\\n|\\\\n")) {
            java.util.regex.Matcher m = room.matcher(line.trim());
            if (!m.matches()) {
                continue;
            }
            com.google.gson.JsonObject one = new com.google.gson.JsonObject();
            one.addProperty("name", m.group(1).trim());
            one.addProperty("says", m.group(2).trim());
            com.google.gson.JsonArray next = new com.google.gson.JsonArray();
            if (m.group(3) != null) {
                for (String to : m.group(3).split(",")) {
                    next.add(to.trim());
                }
            }
            one.add("next", next);
            rooms.add(one);
        }
        if (rooms.size() == 0) {
            return null;
        }
        com.google.gson.JsonObject dungeon = new com.google.gson.JsonObject();
        dungeon.addProperty("name", name);
        dungeon.add("rooms", rooms);
        return dungeon;
    }

    /**
     * Searching a library, a graveyard or an exile pile — §6.42,
     * §6.44, §6.50.
     *
     * Rampant Growth finds a basic land; a tutor finds anything.
     * FORGE builds the list: it has already applied the effect's
     * restriction, so what arrives here is exactly what may be
     * taken, and nothing in this file re-reads the card.
     *
     * Delegated to {@link #chooseSingleEntityForEffect}, which is
     * what Forge's own human controller does with this method —
     * one line, passing everything straight through. Both of them
     * then share the delayed reveal.
     *
     * THIS IS THE MOST SENSITIVE LIST IN THE GAME. The options are
     * cards out of a hidden zone, named. They are safe because a
     * decision travels to ONE seat: the frame carries
     * authorisedSeat and the server sends every other participant
     * a bare "cleared" with no options on it (MatchDecisionsTest
     * asserts exactly that). §6.42's rule is kept the same way the
     * snapshots keep it — by what is put on the wire, not by what
     * a page chooses to draw.
     */
    public forge.game.card.Card chooseSingleCardForZoneChange(
            forge.game.zone.ZoneType destination,
            List<forge.game.zone.ZoneType> origin,
            SpellAbility sa,
            forge.game.card.CardCollection fetchList,
            forge.game.player.DelayedReveal delayedReveal,
            String selectPrompt,
            boolean isOptional,
            Player decider) {
        foundNothingOutside(sa, origin, fetchList);
        return chooseSingleEntityForEffect(
                fetchList, delayedReveal, sa, selectPrompt, isOptional, decider, null);
    }

    /**
     * Spec 0214 (Phase 12 Decision 88) -- a card of this player's reached
     * outside the game (CR 400.11a: the sideboard) and the engine offers
     * nothing to choose, because this deck has no sideboard or none it may take
     * (spec 0215: a sideboard is optional): Burning Wish and Cunning Wish, Research (a search from
     * [zones] Sideboard), Mountain Mover's trigger, Wizened Arbiter's
     * "reveal a white card you own from outside the game" (a choice from
     * ChoiceZone Sideboard). The player is told why, in the standard report
     * window, about their own card (Decision 59, "say why"; spec 0124's
     * ante report is the same kind of report). Nothing in the game changes:
     * the engine resolves the card exactly as before. Only when the offer is
     * empty -- a learn (Lesson or
     * discard, Player#learnLesson) that offers hand cards is not this.
     */
    void foundNothingOutside(
            SpellAbility sa, java.util.Collection<forge.game.zone.ZoneType> zones, java.util.Collection<?> offered) {
        // Spec 0215 (Phase 12 Decision 90) -- a deck may have a sideboard now:
        // an empty offer from one says no card in it fits (GameHost#foundNothing
        // picks the words); a deck with none keeps spec 0214's sentence.
        if (sa == null || offered == null || !offered.isEmpty() || zones == null
                || !zones.contains(forge.game.zone.ZoneType.Sideboard)) {
            return;
        }
        // Spec 0236 (FOUND-NOTHING, AGENT-SIDEBOARD) -- only of this player's own
        // look outside the game. Not the second step, where a player chooses
        // among the cards just found (Turtles Forever, Extrapolate the
        // Impossible: "An opponent chooses ..."), and not while another player
        // controls this one: nobody looked there (CR 724.4).
        if (sa.hasParam("Chooser") || sa.getParamOrDefault("ChangeType", "").contains("IsRemembered")
                || seat.actedForSeat != seat.authorisedSeat) {
            return;
        }
        seat.host.foundNothing(player, sa.getHostCard());
    }

    /**
     * Spec 0236 (AGENT-SIDEBOARD) -- a card outside the game while somebody
     * else answers for this player (Opposition Agent, Mindslaver): only the
     * player themself may see it (CR 724.4), so it is never offered, named or
     * shown to the one who controls them.
     */
    boolean outsideTheirGame(Object candidate) {
        return seat.actedForSeat != seat.authorisedSeat && candidate instanceof forge.game.card.Card card
                && card.isInZone(forge.game.zone.ZoneType.Sideboard);
    }

    /**
     * Choose one thing for an effect — §6.90, §6.93.
     *
     * The generic chooser, and the one most effects end up in:
     * "sacrifice a creature", "exile a card", "choose a player".
     * Forge supplies both the candidates and the WORDING, and
     * the wording is what makes it answerable — without it the
     * player sees a list of names and no question.
     *
     * An empty list is no choice, as in Forge's own human
     * controller. Forge's other short-circuit -- a single candidate
     * you are REQUIRED to pick, taken without asking -- is not ported
     * (spec 0104, Q1 A): it is asked like any other choice, except
     * Forge's "Chooser:" step offering this player alone (see
     * chooseOne) and a token's only defender (onlyDefenderForAToken).
     *
     * `delayedReveal` carries cards Forge would show the player
     * while they choose — the top of a library, say. It used to
     * be dropped here, which left a choice that depends on seeing
     * them being made blind; it is now part of the prompt. See
     * {@link #revealed}.
     */
    public <T extends forge.game.GameEntity> T chooseSingleEntityForEffect(
            forge.util.collect.FCollectionView<T> optionList,
            forge.game.player.DelayedReveal delayedReveal,
            SpellAbility sa,
            String title,
            boolean isOptional,
            Player targetedPlayer,
            java.util.Map<String, Object> params) {
        if (onlyDefenderForAToken(optionList, isOptional, params)) {
            return optionList.get(0);
        }
        // Spec 0104 -- Forge's own question: asked in the card's words.
        return chooseOne(optionList, delayedReveal, sa, title, isOptional, true);
    }

    /**
     * Spec 0256 item 6 (Phase 12 Decision 123) -- the one exception to spec
     * 0104: a token entering attacking (Hero of Bladehold's Soldiers) with one
     * possible defender attacks it, unasked. Forge names the token entering
     * combat as the question's "Attacker" (SpellAbilityEffect.addToCombat); a
     * creature already attacking is being moved to another defender, and asks.
     */
    private static boolean onlyDefenderForAToken(
            forge.util.collect.FCollectionView<?> defenders,
            boolean isOptional,
            java.util.Map<String, Object> params) {
        return !isOptional && defenders != null && defenders.size() == 1 && params != null
                && params.get("Attacker") instanceof forge.game.card.Card token
                && token.isToken()
                && !token.isAttacking();
    }

    /**
     * One card or player for an effect. [cardWords]: the prompt is the
     * effect's own description (spec 0104, {@link #choicePrompt}), Forge's
     * [title] only when it has none; false for a question this file words
     * itself (a vote, assist).
     */
    <T extends forge.game.GameEntity> T chooseOne(
            forge.util.collect.FCollectionView<T> optionList,
            forge.game.player.DelayedReveal delayedReveal,
            SpellAbility sa,
            String title,
            boolean isOptional,
            boolean cardWords) {
        if (optionList == null || optionList.isEmpty()) {
            return null;
        }
        java.util.List<T> candidates = new java.util.ArrayList<>();
        optionList.forEach(candidates::add);
        // Spec 0206 (Gate 9 G9-B2-D02) -- the engine's source chooser
        // (ChooseSourceEffect: Harm's Way, the Circles of Protection) puts its
        // list's section headings in as fake cards ("--PERMANENTS:--"), which
        // it never accepts as an answer (it asks again). They are never
        // offered: the engine's own test, a name starting "--"
        // (ChooseSourceEffect.hasSourceLeft).
        candidates.removeIf(OneChoice::isListHeading);
        candidates.removeIf(this::outsideTheirGame);
        if (candidates.isEmpty()) {
            return null;
        }

        // WHAT ELSE THE PLAYER IS LOOKING AT.
        //
        // A "delayed reveal" is Forge's word for cards shown to the
        // chooser that are not themselves choices: look at the top
        // seven, put a permanent onto the battlefield, and the four
        // lands you also saw are the delayed reveal. Forge's human
        // path puts them in the same dialog as the choices.
        //
        // This was being dropped on the floor, so the question
        // arrived without the context that made it a decision
        // rather than a guess. It goes in the prompt, which travels
        // to the one authorised seat exactly as the options do.
        String context = Looking.revealed(delayedReveal);
        String words = cardWords && choiceInCardWords(sa) ? choicePrompt(sa) : null;
        String asked = words == null ? title : words;
        String prompt = context.isEmpty() ? asked : asked + " " + context;

        // Spec 0104 (owner, Q1 A) -- a required choice with ONE candidate
        // is asked like any other: Appetite for Brains with one card of
        // mana value 4 or more in Bob's hand used to be picked for Alice,
        // unseen, while Thoughtseize and the edicts always asked. The rules
        // narrow; the player clicks (FORGE-RULE). No shortcut here -- but
        // one: Forge's own "Chooser:" step (ChangeZoneEffect, an effect's
        // `Chooser$ You`) offers this player alone, before the real choice.
        // That is the card saying who chooses, not a choice the card gives;
        // the approved flow is one click, on the card (spec 0104, item 1).
        if (!isOptional && candidates.size() == 1 && candidates.get(0) == player
                && sa != null && sa.hasParam("Chooser")) {
            return candidates.get(0);
        }
        // Spec 0258 item 18 (Decision 125) -- the same for the player who
        // splits or chooses the piles (Fact or Fiction's `Separator$
        // Opponent`, a TwoPiles `Chooser$`): with one player it could be, the
        // card has said who, and Forge's "Chooser:" is not asked. The
        // windows that follow say what is done: "Split these into 2 piles",
        // "Choose a pile".
        if (!isOptional && candidates.size() == 1 && candidates.get(0) instanceof Player
                && sa != null && sa.getApi() == forge.game.ability.ApiType.TwoPiles
                && (sa.hasParam("Separator") || sa.hasParam("Chooser"))) {
            return candidates.get(0);
        }
        // Spec 0169 (B5) -- the same thing asked twice: Forge's attach effect
        // asks "which one" over the target the player has already clicked
        // (Bonesplitter's equip: "Attach to a creature you control", then a
        // second bubble with nothing to offer). The first click is the answer.
        if (answeredByTheTargetClick(sa, candidates, isOptional)) {
            return candidates.get(0);
        }

        java.util.LinkedHashMap<String, T> byId = new java.util.LinkedHashMap<>();
        java.util.LinkedHashMap<String, String> labels = new java.util.LinkedHashMap<>();
        for (T candidate : candidates) {
            // §6.46 — typed, because a card id and a player id
            // share a number space.
            String id = (candidate instanceof forge.game.card.Card card)
                    ? "card:" + card.getId()
                    : "player:" + candidate.getId();
            byId.put(id, candidate);
            // The name as this player sees it. Forge's toString adds its
            // internal number ("Island (69)"), which a search showed on
            // every button (Phase 9 W-09, rule 2).
            labels.put(id, candidate instanceof forge.game.card.Card card
                    ? ViewerSnapshot.nameFor(card, player.getView())
                    : String.valueOf(candidate));
        }

        // Phase 9 W-09 -- a search, the top few, another player's hand:
        // the cards as pictures in the tray.
        String zone = seat.looking.zoneToShow(candidates);
        java.util.List<forge.game.card.Card> showing = Looking.cardsAmong(candidates);
        com.google.gson.JsonObject how = zone == null ? null : MatchController.layout("zone", zone);
        // Spec 0215 (Phase 12 Decision 90, S2) -- the engine's companion choice
        // before the opening hands (Player#assignCompanion: CompanionChoose):
        // the page asks "Lurrus can be your companion" (Use / Not this game).
        if (how != null && sa != null && sa.getApi() == forge.game.ability.ApiType.CompanionChoose) {
            how.addProperty("companion", true);
        }
        seat.looking.whoseLibrary(zone, showing, how);
        if ("hand".equals(zone)) {
            alsoShown(showing, delayedReveal, sa, how);
        }
        try {
            Looking.Asking<String> asking = () -> seat.host.gate().ask(
                    seat.actedForSeat,
                    seat.authorisedSeat,
                    "chooseSingleEntityForEffect",
                    new java.util.ArrayList<>(byId.keySet()),
                    !isOptional,
                    prompt,
                    pending -> seat.host.publishDecision(pending, labels));
            String choice = zone == null
                    ? asking.ask()
                    : seat.looking.shown(showing, how, asking);
            if (DecisionGate.PASS.equals(choice)) {
                // Only reachable when the choice was optional;
                // the gate refuses a pass otherwise.
                return null;
            }
            T chosen = byId.get(choice);
            // A required choice whose answer no longer exists
            // still has to produce something, or the effect
            // stalls. The first candidate is the only answer
            // certainly still valid.
            return chosen == null && !isOptional ? candidates.get(0) : chosen;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return isOptional ? null : candidates.get(0);
        }
    }

    /** Spec 0206 -- one of the engine's list headings, a fake card named "--...". */
    static boolean isListHeading(Object candidate) {
        return candidate instanceof forge.game.card.Card card && card.getName() != null
                && card.getName().startsWith("--");
    }

    /**
     * Spec 0169 (B5) -- a required choice whose one candidate is a target this
     * very ability already holds (the player clicked it for "Attach to a
     * creature you control"; Forge's AttachEffect then asks over its own
     * targets): answered by that click. Anything else is asked as before
     * (spec 0104, Q1 A): a choice from a hand, an edict, an optional one, a
     * candidate the ability did not target.
     */
    static boolean answeredByTheTargetClick(SpellAbility sa, java.util.List<?> candidates, boolean isOptional) {
        return !isOptional && candidates.size() == 1 && sa != null && sa.usesTargeting()
                && sa.getTargets().contains(candidates.get(0));
    }
}
