package net.barnflix.proxic.worker.game.ask;

import forge.game.Game;
import forge.game.player.Player;
import forge.game.spellability.SpellAbility;

import net.barnflix.proxic.worker.game.combat.CombatChoices;
import net.barnflix.proxic.worker.game.combat.DamageSplits;
import net.barnflix.proxic.worker.game.lab.Timing;
import net.barnflix.proxic.worker.game.run.DecisionGate;
import net.barnflix.proxic.worker.game.run.PriorityStops;
import net.barnflix.proxic.worker.game.run.StackRests;
import net.barnflix.proxic.worker.game.view.CardNames;
import net.barnflix.proxic.worker.game.view.PileUses;

import java.util.List;

/**
 * The player's turn to act: what they can play now, and playing it.
 */
final class Playing {

    private final MatchController seat;
    private final Player player;

    Playing(MatchController seat) {
        this.seat = seat;
        this.player = seat.getPlayer();
    }

    /**
     * Far more than a real game needs, far less than forever.
     *
     * §6.191 measured ~240 priority windows in a twelve-turn game.
     * A deck-out game is ~60 turns, so a few thousand is generous;
     * 50,000 means something is wrong rather than long.
     */
    private static final int MAX_PRIORITY_WINDOWS = 50_000;

    /** §6.189 — what was tried at the current state and achieved nothing. */
    private final java.util.Set<String> declined = new java.util.HashSet<>();

    private String lastSignature = "";
    private String lastOffered;
    /** Spec 0243 -- the ability the player last began. */
    private SpellAbility lastBegun;
    /** The gate's count of player "no"s when lastOffered was chosen. */
    private long passesWhenOffered;

    public List<SpellAbility> chooseSpellAbilityToPlay() {
        // THE RUNNING MILESTONE. Reaching this means the game is
        // constructed, started, past mulligans and asking a player
        // what they want to do — which is as alive as a game gets.
        //
        // Signalled on the FIRST window only. §6.191 measured ~240
        // of these in a twelve-turn game, so anything done here
        // unconditionally is done 240 times.
        if (seat.priorityWindows.incrementAndGet() == 1) {
            seat.host.markRunning();
        }
        // §6.189 — THE WORKER'S OWN LOOP GUARD.
        //
        // Phase 0A added that section because Forge's safety valve
        // is AI-only: PhaseHandler's priority loop ends with
        //
        //     } while (loopCount < 999 || !pPlayerPriority.getController().isAI());
        //
        // so for a non-AI controller the condition is permanently
        // true. A controller that never makes progress spins at
        // full CPU with no error and no log line. This match had
        // exactly that, for four minutes, stuck on turn 1.
        if (seat.priorityWindows.get() > MAX_PRIORITY_WINDOWS) {
            seat.host.gameEnd.failRunaway(
                    player.getName() + " was offered priority "
                            + seat.priorityWindows.get() + " times; the game is not progressing");
            throw new IllegalStateException("priority loop guard tripped");
        }

        // §6.189 — AND NOT THE ONES THAT JUST FAILED.
        //
        // "The adapter must never offer an action it cannot
        // perform, and never fail to perform one it offered."
        // That cannot be done by screening for affordability:
        // Forge has no such test outside its AI --
        // CostPartMana.canPay returns true unconditionally, with
        // the comment "this should probably be checked at some
        // point" -- and writing one here would mean deciding what
        // a board can pay, which is §6.50's second rules engine
        // and would hide legal plays the moment anything reduces
        // a cost.
        //
        // So this learns from Forge instead. If the player chose
        // something and the game did not move, that action did
        // not work HERE AND NOW, and is not offered again until
        // something changes. Nothing about the rules is assumed;
        // the only claim is "we tried it and nothing happened".
        //
        // Measured: without this, a Staggershock offered on turn
        // one with no lands was chosen, targeted and cancelled
        // 50,000 times -- Forge's own loop guard is AI-only, so
        // it re-offered for ever. The counters named it exactly
        // as §6.189 predicted: chooseSpellAbilityToPlay=50000
        // against chooseTargetsFor=50000, with mana payment never
        // reached at all.
        String signature = stateSignature();
        if (!signature.equals(lastSignature)) {
            lastSignature = signature;
            declined.clear();
        } else if (lastOffered != null && seat.host.gate().playerPasses() == passesWhenOffered) {
            // Spec 0042: only an action that went nowhere WITHOUT the
            // player backing out. Cancel on its target or its payment
            // also leaves the game unchanged, and that card stays on
            // offer: they may cast it again at once.
            declined.add(lastOffered);
            seat.host.noteDeclinedAction();
        }
        lastOffered = null;
        // Spec 0243 -- what was begun and backed out of still holds the targets
        // it was given, and Forge counts a target already chosen as no
        // candidate (TargetRestrictions#hasCandidates): with a single creature
        // to target, the ability was "nothing it can target" after one Cancel.
        if (lastBegun != null && !onStack(lastBegun)) {
            lastBegun.clearTargets();
        }
        lastBegun = null;

        // §6.50 — THE OPTIONS COME FROM FORGE. Not from card type,
        // not from zone, not from mana cost, not from card text.
        // Whatever Forge says is playable right now is what the
        // player may do; nothing here reorders it, and the only
        // filter is Forge's own (below).
        java.util.LinkedHashMap<String, SpellAbility> byId = new java.util.LinkedHashMap<>();
        // Spec 0108, item 11 -- left out for want of a target, by ability id.
        java.util.Map<Integer, SpellAbility> noTarget = new java.util.HashMap<>();
        // Spec 0087, Amendment 1 (FMT-003) -- and the other players' cards
        // this player may use where they lie (Gonti's, Hostage Taker's card
        // in the other player's exile): Forge's own list of cards activatable
        // outside the player's zones. getAllCards() is the player's own
        // zones only, so such a card was never offered.
        java.util.List<forge.game.card.Card> cards = new java.util.ArrayList<>(player.getAllCards());
        for (forge.game.card.Card alien : player.getCardsActivatableInExternalZones(false)) {
            if (alien.getOwner() != player && PileUses.inPile(alien) && !cards.contains(alien)) {
                cards.add(alien);
            }
        }
        // Spec 0236 (IGNORE) -- and the other players' permanents, and their
        // spells on the stack (Lightning Storm), with an ability this player may activate (CR 602.2: "any player may
        // activate", "that player may sacrifice a permanent to ignore this
        // effect"). Forge's script says who may; its canPlay decides.
        for (forge.game.card.Card theirs : player.getGame().getCardsIn(java.util.List.of(
                forge.game.zone.ZoneType.Battlefield, forge.game.zone.ZoneType.Stack))) {
            if (theirs.getController() != player && CanPay.forOthers(theirs) && !cards.contains(theirs)) {
                cards.add(theirs);
            }
        }
        for (forge.game.card.Card card : cards) {
            for (SpellAbility sa : card.getAllPossibleAbilities(player, true)) {
                // Owner decision 2026-10-20: do not offer what the RULES
                // forbid right now. These are the two checks Forge itself
                // makes the moment an action is chosen
                // (PlaySpellAbility.playAbility), and refuses it on: "can't be
                // cast / activated" effects -- Pithing Needle, Silence --
                // and casting timing. getAllPossibleAbilities consults
                // neither, so a Needled ability was offered, clicked,
                // and rolled back. Still Forge's answer, asked earlier.
                // COST is deliberately not screened (see describe()).
                if (!CanPay.allowedNow(sa, player)) {
                    continue;
                }
                // Spec 0108, item 11 -- nor what has nothing it could target:
                // Forge's own answer (TargetRestrictions.hasCandidates), asked
                // before the click, where its casting would roll it back
                // without a word (Rebuke with nothing attacking). Charms and
                // "up to" targets stay offered (WhyNot#targetless).
                if (WhyNot.targetless(sa) != null) {
                    noTarget.put(sa.getId(), sa);
                    continue;
                }
                // §6.46 — TYPED ids, because card ids and
                // stack-instance ids share a number space and a bare
                // integer cannot say which it means. The index keeps
                // two abilities of ONE card distinct, which is
                // §6.51's invariant: an object can expose zero, one
                // or several actions.
                // The ability's own id, Forge's: one action keeps one id
                // across questions, and two never share one. A position in
                // this list did both by chance -- a card's ability from the
                // graveyard could land where its cast from hand had been
                // (a Mechanics Lab check, CI 2026-10-21).
                // (The card stays last: the board reads the object from it.)
                String key = "action:" + sa.getId() + ":" + CardNames.choiceId(card);
                if (byId.containsKey(key)) {
                    key = "action:" + sa.getId() + "-" + byId.size() + ":" + CardNames.choiceId(card);
                }
                byId.put(key, sa);
            }
        }

        // Whatever did not work at this exact state is dropped.
        byId.keySet().removeAll(declined);
        // Spec 0107 -- "Change split", one per blocked trampler that can
        // trample over, on the attacker's own turn at declare blockers: the
        // split is otherwise made for them at damage. Not a game action
        // (nothing goes to Forge), so it is offered beside Forge's.
        java.util.LinkedHashMap<String, forge.game.card.Card> splits = new java.util.LinkedHashMap<>();
        for (forge.game.card.Card trampler : DamageSplits.trampleSplits(player, player.getGame())) {
            splits.put(DamageSplits.SPLIT + trampler.getId(), trampler);
        }
        if (byId.isEmpty() && splits.isEmpty()) {
            // Everything Forge offered has already failed here.
            // Passing is the honest answer and ends the window.
            // Spec 0105: the pass that lets an unanswered top resolve rests first.
            if (!seat.host.restBeforePass(seat.actedForSeat)) {
                seat.costsPaid.showTheirStack();
            }
            // Spec 0120 (G2) -- the game is paused (a player's connection
            // dropped): the pass Arena makes for this seat waits for GO.
            seat.host.holdThePass();
            return null;
        }

        // §7.61 B8 -- which of these Forge says cannot be paid right now,
        // so the board can dim them (§7.54: dimmed, still clickable). Not a
        // filter: COST stays unscreened (see describe()), and choosing an
        // unpayable option still goes to Forge, which refuses it.
        java.util.Set<String> unpayable = new java.util.HashSet<>();
        for (java.util.Map.Entry<String, SpellAbility> option : byId.entrySet()) {
            if (!CanPay.payable(option.getValue(), player)) {
                unpayable.add(option.getKey());
            }
        }
        seat.host.questionFacts.offerUnpayable(unpayable);

        // Owner 2026-10-21 — what each spell costs RIGHT NOW: Forge's own
        // reckoning (the AI's, in test mode -- what payable() above
        // already relies on), so a cost reduction (Goblin Electromancer)
        // or an increase (Thalia) shows on the card before it is cast.
        // Spells only; nothing here decides anything.
        java.util.Map<String, String> costs = new java.util.HashMap<>();
        for (java.util.Map.Entry<String, SpellAbility> option : byId.entrySet()) {
            SpellAbility sa = option.getValue();
            if (!sa.isSpell() || sa.getPayCosts() == null) {
                continue;
            }
            boolean wasChecking = CanPay.CHECKING.get();
            CanPay.CHECKING.set(true);
            try {
                forge.game.mana.ManaCostBeingPaid now = forge.ai.ComputerUtilMana.calculateManaCost(
                        sa.getPayCosts(), sa, player, true, 0, false);
                costs.put(option.getKey(), now.toManaCost().toString());
            } catch (RuntimeException e) {
                System.err.println("proxic: cost check failed for " + sa + ": " + e);
            } finally {
                CanPay.CHECKING.set(wasChecking);
            }
        }
        seat.host.questionFacts.offerCosts(costs);
        // Spec 0057, item 5 -- a card in hand that can be played OR thrown
        // away for something (cycling, landcycling, channel): which option is
        // which, so the menu can make the play the main choice and mark the
        // one that discards the card.
        java.util.Map<String, com.google.gson.JsonObject> uses = seat.lines.usesFor(byId);
        // Spec 0258 item 20 (Decision 125) -- casting it face down (morph,
        // disguise): said as a choice, never the reminder in brackets.
        byId.forEach((id, sa) -> {
            com.google.gson.JsonObject down = PlayLines.faceDownUse(sa);
            if (down != null) {
                uses.put(id, down);
            }
        });
        seat.host.questionFacts.offerUses(uses);

        // B7 (owner 2026-10-21) -- a card in hand with nothing offered:
        // why, read off Forge's facts, for when the player clicks it.
        java.util.Set<Integer> offeredCards = new java.util.HashSet<>();
        for (SpellAbility sa : byId.values()) {
            if (sa.getHostCard() != null) {
                offeredCards.add(sa.getHostCard().getId());
            }
        }
        java.util.Map<String, String> why = new java.util.HashMap<>();
        for (forge.game.card.Card card : player.getCardsIn(forge.game.zone.ZoneType.Hand)) {
            if (!offeredCards.contains(card.getId())) {
                why.put("card:" + card.getId(), WhyNot.play(card, player, noTarget.values()));
            }
        }
        seat.host.questionFacts.offerUnavailable(why);

        // Phase 9 W-16 -- the abilities of the player's permanents that are
        // NOT offered now, each with why ("Needs 7 loyalty"), so the menu
        // can show them greyed. Words only: nothing here offers anything.
        java.util.Set<Integer> offeredAbilities = new java.util.HashSet<>();
        java.util.Set<String> offeredLabels = new java.util.HashSet<>();
        for (SpellAbility sa : byId.values()) {
            offeredAbilities.add(sa.getId());
            offeredLabels.add(seat.lines.describe(sa));
        }
        java.util.Map<String, java.util.List<String[]>> notNow = new java.util.LinkedHashMap<>();
        for (forge.game.card.Card card : player.getCardsIn(forge.game.zone.ZoneType.Battlefield)) {
            for (SpellAbility sa : card.getSpellAbilities()) {
                if (!sa.isActivatedAbility() || sa.isManaAbility()
                        || offeredAbilities.contains(sa.getId())) {
                    continue;
                }
                String label = seat.lines.describe(sa);
                if (offeredLabels.contains(label)) {
                    continue;
                }
                // Spec 0108, item 11: one left out for want of a target says so.
                String reason = noTarget.containsKey(sa.getId())
                        ? WhyNot.noTarget(WhyNot.targetless(sa)) : WhyNot.ability(sa, card, player);
                notNow.computeIfAbsent("card:" + card.getId(), k -> new java.util.ArrayList<>())
                        .add(new String[] {label, reason});
            }
        }
        // Spec 0264 item 1 -- a spell left out for want of a target (Saw It
        // Coming with nothing on the stack, in hand or foretold in exile) keeps
        // its place, greyed, with why in the card's own words ("No spell to
        // counter"), as Cryptic Command's mode does. A hand card with nothing
        // offered says why on its own (`why` above).
        for (SpellAbility sa : noTarget.values()) {
            forge.game.card.Card card = sa.getHostCard();
            if (card == null || card.getOwner() != player || !sa.isSpell()
                    || !card.isInZone(forge.game.zone.ZoneType.Exile) && !offeredCards.contains(card.getId())) {
                continue;
            }
            SpellAbility step = WhyNot.targetless(sa);
            notNow.computeIfAbsent("card:" + card.getId(), k -> new java.util.ArrayList<>())
                    .add(new String[] {seat.lines.describe(sa), Modes.cantChooseWhy(step.getDescription(), true)});
        }
        // Spec 0061, item 1 -- a card in hand whose ONLY options throw it away
        // (Forgotten Cave after the land drop: cycling alone): its play, greyed,
        // with why ("You've already played a land this turn"), so its menu says
        // what it can't do now. Words only, read off Forge's facts (WhyNot).
        seat.lines.missingPlays(byId, uses).forEach((objectId, row) ->
                notNow.computeIfAbsent(objectId, k -> new java.util.ArrayList<>()).add(0, row));
        seat.host.questionFacts.offerNotNow(notNow);

        // PHASE_07 §7.53, AMENDMENT 13 -- a step this player does not stop
        // at, with nothing on the stack they could answer: passed for, as
        // MTG Arena does. Only ever a priority pass, and only with the
        // player's own settings; a seat without any is asked as before.
        if (!seat.host.stops().shouldAsk(seat.actedForSeat, player, player.getGame(),
                seat.actedForSeat != seat.authorisedSeat, byId, unpayable, !splits.isEmpty())) {
            // Not asked: nothing set for this question may ride on the next.
            seat.host.questionFacts.offerUnavailable(java.util.Map.of());
            seat.host.questionFacts.offerNotNow(java.util.Map.of());
            // Spec 0061, item 2 -- your own turn passed because nothing could
            // be played: its steps then move where the player can see them
            // (a short pause at each). Spec 0097, item 2: said on the act
            // button (the boards carry it, PriorityStops#passingFor), never
            // as a grey notice. Spec 0124 (Q1 "Every step"): re-checked at
            // each such point; the boards are sent whenever it changed (on,
            // a fresh reason, or gone: something to play that is not a stop).
            if (seat.host.stops().passedTurn(seat.actedForSeat, player, player.getGame(),
                    seat.actedForSeat != seat.authorisedSeat, byId, unpayable)) {
                seat.host.boardSender.publishSnapshots();
            }
            if (seat.host.stops().pausing(seat.actedForSeat, player, player.getGame())) {
                long paused = Timing.now();
                // Spec 0120 (G2, D10) -- held while the game is paused, then whole again.
                seat.host.stepPause(PriorityStops.STEP_PAUSE_MS);
                // P11-D0 (test only): a deliberate wait (spec 0061), not Forge deciding.
                Timing.markAt("paced", paused, "why", "step", "dur", Timing.now() - paused);
            }
            // Spec 0105 -- the stack always shows: when this pass lets the
            // top resolve and nobody was asked about it, it rests there first
            // (StackRests), every board marking it; otherwise the other
            // player's top is shown before the pass, as before.
            if (!seat.host.restBeforePass(seat.actedForSeat)) {
                seat.costsPaid.showTheirStack();
            }
            // Spec 0120 (G2) -- the game is paused (a player's connection
            // dropped): the pass Arena makes for this seat waits for GO.
            seat.host.holdThePass();
            return null;
        }
        // Spec 0124 (Q1 "Every step") -- asked: something to play, so this
        // seat's turn is no longer passed for it. The boards the question
        // brings (publishDecision) say so; nothing else about it changes.
        seat.host.stops().asked(seat.actedForSeat);
        // Spec 0005 -- your own spell or trigger on top: the page counts down.
        seat.host.questionFacts.offerResponseWindow(seat.host.stops().responseWindow(seat.actedForSeat, player, player.getGame(),
                seat.actedForSeat != seat.authorisedSeat));

        // Spec 0107 -- each "Change split" carries its fight (the page's button and window).
        java.util.LinkedHashMap<String, String> labels = seat.lines.labelsFor(byId);
        java.util.Map<String, com.google.gson.JsonObject> splitFights = new java.util.HashMap<>();
        java.util.List<String> offered = new java.util.ArrayList<>(byId.keySet());
        splits.forEach((id, trampler) -> {
            labels.put(id, "Change split");
            splitFights.put(id, DamageSplits.splitFight(trampler, player.getGame().getCombat()));
            offered.add(id);
        });
        seat.host.offerFights(splitFights);

        try {
            String choice =
                    seat.host.gate().ask(
                            seat.actedForSeat,
                            seat.authorisedSeat,
                            "chooseSpellAbilityToPlay",
                            offered,
                            pending -> seat.host.publishDecision(pending, labels));

            if (splits.containsKey(choice)) {
                // Spec 0107 -- today's damage window, now; its answer kept for
                // damage (DamagePlans). Then the same priority question again.
                new CombatChoices(seat.host, seat.actedForSeat, seat.authorisedSeat, player.getView()).splits
                        .changeSplit(splits.get(choice), player.getGame().getCombat());
                return chooseSpellAbilityToPlay();
            }
            if (DecisionGate.PASS.equals(choice)) {
                // PASS IS `null`, NOT AN EMPTY LIST.
                //
                // An empty list is "here are zero abilities I am
                // playing", which Forge answers by offering the same
                // window again -- forever, per the guard above.
                // `null` is the pass. One character between a game
                // and a hang, and the hang is silent.
                // Spec 0105: a pass counts (as Forge counts it); asked, it never rests.
                seat.host.passedWhenAsked(seat.actedForSeat);
                // Spec 0124, owner 2026-11-28 ("Ordinary button"): passing up
                // something playable on your own turn keeps "Passing" away
                // for the rest of it. Words and pauses only.
                seat.host.stops().passedWhenAsked(seat.actedForSeat, player, player.getGame(),
                        seat.actedForSeat != seat.authorisedSeat, byId, unpayable);
                return null;
            }
            lastOffered = choice;
            passesWhenOffered = seat.host.gate().playerPasses();
            // Spec 0105 -- a seat played something: Forge counts passes afresh (CR 117.3c).
            seat.host.rests().acted(StackRests.topOf(player.getGame()));
            SpellAbility chosen = byId.get(choice);
            lastBegun = chosen;
            // The gate already refused a choice that was not on the
            // list, so null here means the list changed underneath
            // us. Passing is the safe answer; inventing one is not.
            return chosen == null ? null : java.util.List.of(chosen);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return null;
        }
    }

    /**
     * Actually play what the player chose — §6.50, §6.91.
     *
     * `chooseSpellAbilityToPlay` only NAMES an ability; Forge then
     * calls this to play it, and until now the adapter refused
     * loudly here. That is why a real game stopped the moment
     * somebody did anything: picking was implemented and doing
     * was not.
     *
     * FORGE'S OWN HUMAN PATH, deliberately, and not the AI one.
     * `PlayerControllerAi.playChosenSpellAbility` resolves lands
     * directly and hands everything else to
     * `ComputerUtil.handlePlayingSpellAbility`, which CHOOSES
     * TARGETS for the player. That is the engine inventing
     * answers, which is what §6.105 forbids and what Phase 0A
     * called a second rules engine.
     *
     * This path instead calls back into this controller for
     * every sub-decision -- targets, modes, costs, mana -- so
     * each one arrives as a decision the player answers, or as a
     * loud failure naming the next thing to implement. Both are
     * correct outcomes; neither is a guess.
     *
     * It takes a plain PlayerController and lives in forge-game
     * rather than the GUI module, so nothing about it is tied to
     * Forge's desktop interface.
     */
    public boolean playChosenSpellAbility(SpellAbility sa) {
        // Spec 0061, item 4 -- a cycling ability: its card's discard (the
        // cost) is told as "Cycled", not "Discarded".
        boolean cycling = sa != null && sa.isCycling() && sa.getHostCard() != null;
        if (cycling) {
            seat.host.movesWatch.cycling(sa.getHostCard().getId());
        }
        // Spec 0180 (Decision 55) -- the card cast from priority, so its first
        // "Choose one" may be backed out of. Not a face-down card: Forge turns
        // it face up before the modes and only its own exit turns it back.
        int was = seat.castingAtPriority;
        seat.castingAtPriority = sa != null && sa.getHostCard() != null && !sa.getHostCard().isFaceDown()
                ? sa.getHostCard().getId() : -1;
        try {
            return forge.game.player.PlaySpellAbility.playSpellAbility(seat, player, sa);
        } catch (MatchController.ModeCancelled backedOut) {
            // Spec 0180 -- Cancel at the first "Choose one": Forge asked the
            // mode (CharmEffect.makeChoices, from PlaySpellAbility.playAbility)
            // before the card moved, anything was paid or the stack was
            // frozen. What Forge's own exit there does is done here: the top
            // of each library is no longer held for the cast (CR 401.5).
            player.getGame().clearTopLibsCast(sa);
            return false;
        } finally {
            seat.castingAtPriority = was;
            if (cycling) {
                seat.host.movesWatch.cycling(-1);
            }
        }
    }

    /**
     * WHICH ability of this card — §6.50, §6.51.
     *
     * Forge asks this while playing something, when the object
     * the player pointed at can do more than one thing. §6.51's
     * invariant is exactly that: an object may expose zero, one
     * or several actions.
     *
     * Zero is nothing to play, and one is not a choice -- it is
     * the only thing Forge offers, and returning it is not
     * "choose the first option" in §6.105's sense, which forbids
     * picking one of SEVERAL to avoid asking. Several is a real
     * decision and goes to the player through the gate like any
     * other.
     */
    public SpellAbility getAbilityToPlay(
            forge.game.card.Card hostCard,
            List<SpellAbility> abilities,
            forge.util.ITriggerEvent triggerEvent) {
        if (abilities == null || abilities.isEmpty()) {
            return null;
        }
        // Spec 0104 (owner 2026-11-19, "Ask her too") -- one exception: a free
        // cast (Forge's Play effect: cascade, "you may cast it without paying")
        // of an adventure card asks for the half even when only one can be
        // cast. Everywhere else one ability is the card the player clicked.
        if (abilities.size() == 1 && !freeCastOfAdventure(hostCard)) {
            return abilities.get(0);
        }

        java.util.LinkedHashMap<String, SpellAbility> byId = new java.util.LinkedHashMap<>();
        for (SpellAbility sa : abilities) {
            byId.put("action:" + byId.size() + ":card:" + hostCard.getId(), sa);
        }
        seat.host.questionFacts.offerSubject(hostCard);
        try {
            String choice =
                    seat.host.gate().ask(
                            seat.actedForSeat,
                            seat.authorisedSeat,
                            "getAbilityToPlay",
                            new java.util.ArrayList<>(byId.keySet()),
                            pending -> seat.host.publishDecision(pending, seat.lines.labelsFor(byId)));
            // A pass here means "do not play it after all", which
            // Forge expresses as null. Not an error.
            return DecisionGate.PASS.equals(choice) ? null : byId.get(choice);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return null;
        }
    }

    /**
     * Spec 0104 -- [hostCard] is an adventure card offered by a Play effect
     * resolving now (PlayEffect asks getAbilityToPlay for the half to cast).
     */
    private boolean freeCastOfAdventure(forge.game.card.Card hostCard) {
        if (hostCard == null || !hostCard.isAdventureCard()) {
            return false;
        }
        forge.game.Game game = player.getGame();
        if (!game.getStack().isResolving() || game.getStack().isEmpty()) {
            return false;
        }
        java.util.List<forge.game.ability.ApiType> chain = new java.util.ArrayList<>();
        for (SpellAbility each = game.getStack().peekAbility(); each != null; each = each.getSubAbility()) {
            chain.add(each.getApi());
        }
        return asksForTheHalf(true, chain);
    }

    /** Spec 0104 -- the pure rule: an adventure card, and a Play effect in what resolves. */
    static boolean asksForTheHalf(boolean adventure, java.util.List<forge.game.ability.ApiType> resolving) {
        return adventure && resolving.contains(forge.game.ability.ApiType.Play);
    }

    /**
     * Play something that does not use the stack.
     *
     * A faithful port of Forge's own human path and nothing
     * more: no choice is made here, so there is nothing for a
     * player to answer. Any decision inside it comes back
     * through this controller as usual.
     */
    public void playSpellAbilityNoStack(SpellAbility effectSA, boolean canSetupTargets) {
        if (!seat.costsPaid.payForTrigger(effectSA)) {
            return;
        }
        forge.game.player.PlaySpellAbility.playSpellAbilityNoStack(
                seat, player, effectSA, !canSetupTargets);
    }

    private boolean onStack(SpellAbility begun) {
        for (forge.game.spellability.SpellAbilityStackInstance entry : player.getGame().getStack()) {
            if (entry.getSpellAbility() == begun) {
                return true;
            }
        }
        return false;
    }

    /**
     * Has the game moved?
     *
     * Deliberately coarse and deliberately FORGE's: turn, phase,
     * what is on the stack, what is in hand, what is on the
     * battlefield, how much mana is floating, and life. Any real action
     * changes at least one. Nothing here interprets the game --
     * it only asks whether it is the same game state as a moment
     * ago.
     */
    private String stateSignature() {
        forge.game.Game current = player.getGame();
        return current.getPhaseHandler().getTurn()
                + "/" + current.getPhaseHandler().getPhase()
                + "/" + current.getStack().size()
                + "/" + player.getCardsIn(forge.game.zone.ZoneType.Hand).size()
                + "/" + player.getCardsIn(forge.game.zone.ZoneType.Battlefield).size()
                + "/" + player.getManaPool().totalMana()
                + "/" + player.getLife();
    }
}
