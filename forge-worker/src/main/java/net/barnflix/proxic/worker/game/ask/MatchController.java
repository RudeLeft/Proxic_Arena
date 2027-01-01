package net.barnflix.proxic.worker.game.ask;

import forge.LobbyPlayer;
import forge.game.Game;
import forge.game.player.Player;
import forge.game.spellability.SpellAbility;

import net.barnflix.proxic.worker.game.combat.CombatChoices;
import net.barnflix.proxic.worker.game.pay.OneMove;
import net.barnflix.proxic.worker.game.run.DecisionGate;
import net.barnflix.proxic.worker.game.run.GameHost;

import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * One seat's decisions
 *
 * Every decision Forge asks of this seat goes to the player through
 * the gate (host.gate().ask) and the page; nothing here chooses for
 * them. The first priority window marks the match RUNNING
 * (host.markRunning, in chooseSpellAbilityToPlay): Forge is
 * alive and authoritative, viewer state exists and gameplay input may
 * occur. Forge ends the game and says who lost.
 *
 * EVERYTHING ELSE INHERITS THE LOUD FAILURE from the generated
 * base, and that is the design rather than an omission. An
 * unsupported required decision must be visible; a
 * controller that guessed would produce a game that looks fine and
 * is subtly not Magic, which is the class of defect the old
 * project shipped.
 */
public final class MatchController extends GeneratedControllerBase {

    final GameHost host;
    final AtomicInteger priorityWindows = new AtomicInteger();

    /** The Forge player this controller decides for. */
    final int actedForSeat;

    /** The seat whose human is allowed to answer. */
    final int authorisedSeat;

    final PlayLines lines = new PlayLines(this);

    final ToldValues toldValues = new ToldValues(this);

    final Reveals cardReveals = new Reveals(this);

    final Divisions divisions = new Divisions(this);

    final Targets targeting = new Targets(this);

    final OpeningChoices opening = new OpeningChoices(this);

    final Paying costsPaid = new Paying(this);

    final Modes modeChoices = new Modes(this);

    final Numbers numberChoices = new Numbers(this);

    final DiceAndUnsets diceChoices = new DiceAndUnsets(this);

    final CardPicks picks = new CardPicks(this);

    final Ordering ordering = new Ordering(this);

    final OneChoice oneChoice = new OneChoice(this);

    final NamesAndColors namesAndColors = new NamesAndColors(this);

    final TriggerOrder triggers = new TriggerOrder(this);

    final YesOrNo yesOrNo = new YesOrNo(this);

    final Looking looking = new Looking(this);

    final Playing playing = new Playing(this);

    public MatchController(Game game, Player player, LobbyPlayer lobbyPlayer, GameHost host,
                           int actedForSeat, int authorisedSeat) {
        super(game, player, lobbyPlayer);
        this.host = host;
        this.actedForSeat = actedForSeat;
        this.authorisedSeat = authorisedSeat;
    }

    @Override
    public boolean mulliganKeepHand(Player firstPlayer, int alreadyPutBack) {
        return opening.mulliganKeepHand(firstPlayer, alreadyPutBack);
    }

    @Override
    public forge.game.card.CardCollectionView tuckCardsViaMulligan(
            forge.game.card.CardCollectionView hand, int cardsToReturn) {
        return opening.tuckCardsViaMulligan(hand, cardsToReturn);
    }

    @Override
    public java.util.List<SpellAbility> chooseSaToActivateFromOpeningHand(
            java.util.List<SpellAbility> usable) {
        return opening.chooseSaToActivateFromOpeningHand(usable);
    }

    @Override
    public Player chooseStartingPlayer(boolean isFirstGame) {
        return opening.chooseStartingPlayer(isFirstGame);
    }

    @Override
    public List<forge.item.PaperCard> sideboard(
            forge.deck.Deck deck, forge.game.GameType gameType, String message) {
        // Sideboarding between games: a match is one game, and a
        // sideboard is never swapped (the owner's choice).
        return null;
    }

    @Override
    public List<SpellAbility> chooseSpellAbilityToPlay() {
        return playing.chooseSpellAbilityToPlay();
    }

    @Override
    public boolean playChosenSpellAbility(SpellAbility sa) {
        return playing.playChosenSpellAbility(sa);
    }

    /**
     * The owner's choice: the card id of the spell or ability being
     * cast from priority (playChosenSpellAbility), or -1. Only its own first
     * "Choose one" may be cancelled.
     */
    int castingAtPriority = -1;

    /**
     * The player cancelled at a spell's first "Choose one".
     * Thrown from chooseModeForAbility and caught in playChosenSpellAbility;
     * between them run only CharmEffect.makeChoices,
     * PlaySpellAbility.playAbility and PlaySpellAbility.playSpellAbility,
     * none of which catches (Forge 2.0.16; the Lab's check-modes "cancel"
     * scenarios guard it on every Forge update).
     */
    static final class ModeCancelled extends RuntimeException {
        ModeCancelled() {
            super("cancelled at the mode step", null, false, false);
        }
    }

    @Override
    public SpellAbility getAbilityToPlay(
            forge.game.card.Card hostCard,
            List<SpellAbility> abilities,
            forge.util.ITriggerEvent triggerEvent) {
        return playing.getAbilityToPlay(hostCard, abilities, triggerEvent);
    }

    @Override
    public void playSpellAbilityNoStack(SpellAbility effectSA, boolean canSetupTargets) {
        playing.playSpellAbilityNoStack(effectSA, canSetupTargets);
    }

    @Override
    public boolean chooseTargetsFor(SpellAbility ability) {
        return targeting.chooseTargetsFor(ability);
    }

    @Override
    public forge.game.spellability.TargetChoices chooseNewTargetsFor(
            SpellAbility ability, java.util.function.Predicate<forge.game.GameObject> filter, boolean optional) {
        return targeting.chooseNewTargetsFor(ability, filter, optional);
    }

    @Override
    public boolean payManaCost(
            forge.card.mana.ManaCost toPay,
            forge.game.cost.CostPartMana costPartMana,
            SpellAbility sa,
            String prompt,
            forge.game.mana.ManaConversionMatrix matrix,
            boolean effect) {
        return costsPaid.payManaCost(toPay, costPartMana, sa, prompt, matrix, effect);
    }

    @Override
    public boolean applyManaToCost(
            forge.game.mana.ManaCostBeingPaid toPay,
            SpellAbility ability,
            String prompt,
            forge.game.mana.ManaConversionMatrix matrix,
            boolean effect) {
        return costsPaid.applyManaToCost(toPay, ability, prompt, matrix, effect);
    }

    @Override
    public forge.game.cost.CostDecisionMakerBase getCostDecisionMaker(
            Player payer, SpellAbility ability, boolean effect, String prompt) {
        return costsPaid.getCostDecisionMaker(payer, ability, effect, prompt);
    }

    /** The payment being made while something resolves, its questions answered; null otherwise. */
    OneMove paying;

    @Override
    public forge.game.card.CardCollectionView chooseCardsToDiscardToMaximumHandSize(int nDiscard) {
        return picks.chooseCardsToDiscardToMaximumHandSize(nDiscard);
    }

    @Override
    public forge.game.replacement.ReplacementEffect chooseSingleReplacementEffect(
            List<forge.game.replacement.ReplacementEffect> possible) {
        return oneChoice.chooseSingleReplacementEffect(possible);
    }

    @Override
    public forge.game.card.CounterType chooseCounterType(
            List<forge.game.card.CounterType> options,
            forge.game.spellability.SpellAbility sa,
            String prompt,
            java.util.Map<String, Object> params) {
        return oneChoice.chooseCounterType(options, sa, prompt, params);
    }

    @Override
    public List<forge.game.spellability.AbilitySub> chooseModeForAbility(
            forge.game.spellability.SpellAbility sa,
            List<forge.game.spellability.AbilitySub> possible,
            int min,
            int num,
            boolean allowRepeat) {
        return modeChoices.chooseModeForAbility(sa, possible, min, num, allowRepeat);
    }

    @Override
    public Integer announceRequirements(
            forge.game.spellability.SpellAbility ability, int min, int max, String announce) {
        return numberChoices.announceRequirements(ability, min, max, announce);
    }

    /** One question, asked with [how] laid out for the page. */
    String askArranged(com.google.gson.JsonObject how, String kind, java.util.List<String> ids,
            boolean mandatory, String prompt, java.util.Map<String, String> labels) throws InterruptedException {
        com.google.gson.JsonObject before = host.questionFacts.arrange();
        host.questionFacts.arranging(how);
        try {
            return host.gate().ask(actedForSeat, authorisedSeat, kind, ids, mandatory, prompt,
                    pending -> host.publishDecision(pending, labels));
        } finally {
            host.questionFacts.arranging(before);
        }
    }

    @Override
    public <T extends forge.game.GameEntity> java.util.List<T> chooseEntitiesForEffect(
            forge.util.collect.FCollectionView<T> optionList,
            int min,
            int max,
            forge.game.player.DelayedReveal delayedReveal,
            SpellAbility sa,
            String title,
            Player targetedPlayer,
            java.util.Map<String, Object> params) {
        return picks.chooseEntitiesForEffect(optionList, min, max, delayedReveal, sa, title, targetedPlayer, params);
    }

    @Override
    public forge.game.card.CardCollectionView choosePermanentsToSacrifice(
            SpellAbility sa, int min, int max, forge.game.card.CardCollectionView valid, String message) {
        return picks.choosePermanentsToSacrifice(sa, min, max, valid, message);
    }

    @Override
    public forge.game.card.CardCollectionView choosePermanentsToDestroy(
            SpellAbility sa, int min, int max, forge.game.card.CardCollectionView valid, String message) {
        return picks.choosePermanentsToDestroy(sa, min, max, valid, message);
    }

    @Override
    public forge.game.card.CardCollectionView chooseCardsForCost(
            forge.game.card.CardCollectionView options, SpellAbility sa,
            forge.game.cost.CostPartWithList cost, int amount, boolean isOptional, String prompt) {
        return picks.chooseCardsForCost(options, sa, cost, amount, isOptional, prompt);
    }

    @Override
    public int chooseNumberForKeywordCost(SpellAbility sa, forge.game.cost.Cost cost,
            forge.game.keyword.KeywordInterface keyword, String prompt, int max) {
        return numberChoices.chooseNumberForKeywordCost(sa, cost, keyword, prompt, max);
    }

    @Override
    public java.util.Map<Byte, Integer> specifyManaCombo(SpellAbility sa, forge.card.ColorSet colorSet,
            int manaAmount, boolean different) {
        return costsPaid.specifyManaCombo(sa, colorSet, manaAmount, different);
    }

    @Override
    public org.apache.commons.lang3.tuple.Pair<forge.game.spellability.SpellAbilityStackInstance, forge.game.GameObject>
            chooseTarget(SpellAbility sa,
                    List<org.apache.commons.lang3.tuple.Pair<forge.game.spellability.SpellAbilityStackInstance,
                            forge.game.GameObject>> allTargets) {
        return targeting.chooseTarget(sa, allTargets);
    }

    @Override
    public Object vote(SpellAbility sa, String prompt, List<Object> options,
            com.google.common.collect.ListMultimap<Object, Player> votes, Player forPlayer, boolean optional) {
        return yesOrNo.vote(sa, prompt, options, votes, forPlayer, optional);
    }

    /**
     * One of several labelled choices, by index, or -1 for a pass --
     * the shape the ports below share.
     */
    int askIndex(String kind, java.util.List<String> texts, boolean mandatory, String prompt) {
        java.util.LinkedHashMap<String, String> labels = new java.util.LinkedHashMap<>();
        for (int i = 0; i < texts.size(); i++) {
            labels.put(kind + ":" + i, texts.get(i));
        }
        try {
            String choice = host.gate().ask(
                    actedForSeat, authorisedSeat, kind,
                    new java.util.ArrayList<>(labels.keySet()), mandatory, prompt,
                    pending -> host.publishDecision(pending, labels));
            return DecisionGate.index(choice, kind);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return -1;
        }
    }

    @Override
    public forge.game.staticability.StaticAbility chooseSingleStaticAbility(
            java.util.List<forge.game.staticability.StaticAbility> possible) {
        return oneChoice.chooseSingleStaticAbility(possible);
    }

    /** The creature chosen for a Harmonize spell (Numbers). */
    public forge.game.card.Card harmonizeTap(SpellAbility sa, forge.game.card.CardCollectionView canTap) {
        return numberChoices.harmonizeTap(sa, canTap);
    }

    /** Whether the player already said to pay this much energy for [sa]: its payment is not asked again. */
    public boolean energyAgreed(SpellAbility sa, int amount) {
        return numberChoices.energyAgreed(sa, amount);
    }

    @Override
    public int chooseNumber(SpellAbility sa, String title, int min, int max) {
        return numberChoices.chooseNumber(sa, title, min, max);
    }

    @Override
    public int chooseNumber(SpellAbility sa, String title, int min, int max, java.util.Map<String, Object> params) {
        return numberChoices.chooseNumber(sa, title, min, max, params);
    }

    @Override
    public int chooseNumber(SpellAbility sa, String title, java.util.List<Integer> choices, Player relatedPlayer) {
        return numberChoices.chooseNumber(sa, title, choices, relatedPlayer);
    }

    @Override
    public forge.card.ICardFace chooseSingleCardFace(
            SpellAbility sa, java.util.List<forge.card.ICardFace> faces, String message) {
        return namesAndColors.chooseSingleCardFace(sa, faces, message);
    }

    @Override
    public SpellAbility chooseSingleSpellForEffect(
            java.util.List<SpellAbility> spells, SpellAbility sa, String title, java.util.Map<String, Object> params) {
        return oneChoice.chooseSingleSpellForEffect(spells, sa, title, params);
    }

    @Override
    public java.util.List<SpellAbility> chooseSpellAbilitiesForEffect(
            java.util.List<SpellAbility> spells, SpellAbility sa, String title, int num,
            java.util.Map<String, Object> params) {
        return oneChoice.chooseSpellAbilitiesForEffect(spells, sa, title, num, params);
    }

    @Override
    public boolean payCostToPreventEffect(
            forge.game.cost.Cost cost, SpellAbility sa, boolean alreadyPaid,
            forge.util.collect.FCollectionView<Player> allPayers) {
        return costsPaid.payCostToPreventEffect(cost, sa, alreadyPaid, allPayers);
    }

    @Override
    public boolean payCombatCost(forge.game.card.Card card, forge.game.cost.Cost cost, SpellAbility sa, String prompt) {
        return costsPaid.payCombatCost(card, cost, sa, prompt);
    }

    @Override
    public List<forge.game.card.Card> enlistAttackers(List<forge.game.card.Card> attackers) {
        return picks.enlistAttackers(attackers);
    }

    @Override
    public List<forge.game.card.Card> exertAttackers(List<forge.game.card.Card> attackers) {
        return picks.exertAttackers(attackers);
    }

    @Override
    public forge.game.card.CardCollectionView chooseCardsToRevealFromHand(
            int min, int max, forge.game.card.CardCollectionView valid) {
        return picks.chooseCardsToRevealFromHand(min, max, valid);
    }

    @Override
    public boolean chooseCardsPile(SpellAbility sa, forge.game.card.CardCollectionView pile1,
            forge.game.card.CardCollectionView pile2, String faceUp) {
        return ordering.chooseCardsPile(sa, pile1, pile2, faceUp);
    }

    @Override
    public String chooseKeywordForPump(List<String> options, SpellAbility sa, String prompt,
            forge.game.card.Card tgtCard) {
        return namesAndColors.chooseKeywordForPump(options, sa, prompt, tgtCard);
    }

    @Override
    public List<forge.game.card.Card> chooseCardsForSplice(SpellAbility sa, List<forge.game.card.Card> cards) {
        return picks.chooseCardsForSplice(sa, cards);
    }

    @Override
    public forge.game.card.CardState chooseSingleCardState(SpellAbility sa, List<forge.game.card.CardState> states,
            String message, java.util.Map<String, Object> params) {
        return namesAndColors.chooseSingleCardState(sa, states, message, params);
    }

    @Override
    public forge.game.card.CardCollectionView chooseCardsToDiscardUnlessType(
            int num, forge.game.card.CardCollectionView hand, String[] uTypes, SpellAbility sa) {
        return picks.chooseCardsToDiscardUnlessType(num, hand, uTypes, sa);
    }

    @Override
    public forge.game.card.CardCollection chooseCardsForEffectMultiple(
            java.util.Map<String, forge.game.card.CardCollection> validMap, SpellAbility sa, String title,
            boolean isOptional) {
        return picks.chooseCardsForEffectMultiple(validMap, sa, title, isOptional);
    }

    @Override
    public Player choosePlayerToAssistPayment(forge.util.collect.FCollectionView<Player> optionList, SpellAbility sa,
            String title, int max) {
        return costsPaid.choosePlayerToAssistPayment(optionList, sa, title, max);
    }

    @Override
    public boolean helpPayForAssistSpell(forge.game.mana.ManaCostBeingPaid cost, SpellAbility sa, int max,
            int requested) {
        return costsPaid.helpPayForAssistSpell(cost, sa, max, requested);
    }

    @Override
    public int chooseNumberForCostReduction(SpellAbility sa, int min, int max) {
        return numberChoices.chooseNumberForCostReduction(sa, min, max);
    }

    @Override
    public boolean confirmBidAction(SpellAbility sa, forge.game.player.PlayerActionConfirmMode bidlife, String string,
            int bid, Player winner) {
        return numberChoices.confirmBidAction(sa, bidlife, string, bid, winner);
    }

    @Override
    public boolean chooseFlipResult(SpellAbility sa, Player flipper, boolean call) {
        return diceChoices.chooseFlipResult(sa, flipper, call);
    }

    @Override
    public List<Integer> chooseDiceToReroll(List<Integer> rolls) {
        return diceChoices.chooseDiceToReroll(rolls);
    }

    @Override
    public Integer chooseRollToModify(List<Integer> rolls) {
        return diceChoices.chooseRollToModify(rolls);
    }

    @Override
    public Integer chooseRollToIgnore(List<Integer> rolls) {
        return diceChoices.chooseRollToIgnore(rolls);
    }

    @Override
    public forge.game.ability.effects.RollDiceEffect.DieRollResult chooseRollToSwap(
            List<forge.game.ability.effects.RollDiceEffect.DieRollResult> rolls) {
        return diceChoices.chooseRollToSwap(rolls);
    }

    @Override
    public String chooseRollSwapValue(List<String> swapChoices, Integer currentResult, int power, int toughness) {
        return diceChoices.chooseRollSwapValue(swapChoices, currentResult, power, toughness);
    }

    @Override
    public String chooseSector(forge.game.card.Card assignee, String ai, List<String> sectors) {
        return diceChoices.chooseSector(assignee, ai, sectors);
    }

    @Override
    public int chooseSprocket(forge.game.card.Card assignee, List<Integer> sprockets) {
        return diceChoices.chooseSprocket(assignee, sprockets);
    }

    @Override
    public List<forge.game.card.Card> chooseContraptionsToCrank(List<forge.game.card.Card> contraptions) {
        return diceChoices.chooseContraptionsToCrank(contraptions);
    }

    @Override
    public forge.game.card.sticker.Sticker chooseSticker(java.util.List<forge.game.card.sticker.Sticker> options,
            forge.game.card.Card target, SpellAbility sa, boolean isOptional) {
        return diceChoices.chooseSticker(options, target, sa, isOptional);
    }

    @Override
    public int chooseStickerNamePosition(forge.game.card.sticker.Sticker sticker, forge.game.card.Card target) {
        return diceChoices.chooseStickerNamePosition(sticker, target);
    }

    @Override
    public forge.game.card.Card chooseCardToKeepStickers(forge.game.card.CardCollectionView options) {
        return diceChoices.chooseCardToKeepStickers(options);
    }

    @Override
    public forge.game.mana.Mana chooseManaFromPool(List<forge.game.mana.Mana> manaChoices) {
        return costsPaid.chooseManaFromPool(manaChoices);
    }

    @Override
    public java.util.Map<forge.game.GameEntity, Integer> divideShield(forge.game.card.Card effectSource,
            java.util.Map<forge.game.GameEntity, Integer> affected, int shieldAmount) {
        return divisions.divideShield(effectSource, affected, shieldAmount);
    }

    @Override
    public boolean payCostDuringRoll(forge.game.cost.Cost cost, SpellAbility sa) {
        return diceChoices.payCostDuringRoll(cost, sa);
    }

    @Override
    public forge.game.card.CardCollectionView chooseCardsForEffect(
            forge.game.card.CardCollectionView sourceList, SpellAbility sa, String title,
            int min, int max, boolean isOptional, java.util.Map<String, Object> params) {
        return picks.chooseCardsForEffect(sourceList, sa, title, min, max, isOptional, params);
    }

    @Override
    public org.apache.commons.lang3.tuple.ImmutablePair<forge.game.card.CardCollection, forge.game.card.CardCollection>
            arrangeForScry(forge.game.card.CardCollection topN) {
        return ordering.arrangeForScry(topN);
    }

    @Override
    public boolean willPutCardOnTop(forge.game.card.Card card) {
        return ordering.willPutCardOnTop(card);
    }

    @Override
    public org.apache.commons.lang3.tuple.ImmutablePair<forge.game.card.CardCollection, forge.game.card.CardCollection>
            arrangeForSurveil(forge.game.card.CardCollection topN) {
        return ordering.arrangeForSurveil(topN);
    }

    /** A layout of one fact: {"to": "top"}. */
    static com.google.gson.JsonObject layout(String key, String value) {
        com.google.gson.JsonObject how = new com.google.gson.JsonObject();
        how.addProperty(key, value);
        return how;
    }

    @Override
    public forge.game.card.CardCollectionView chooseCardsToDiscardFrom(
            Player discarder,
            SpellAbility sa,
            forge.game.card.CardCollection valid,
            int min,
            int max,
            forge.game.card.CardCollectionView visibleToChooser) {
        return picks.chooseCardsToDiscardFrom(discarder, sa, valid, min, max, visibleToChooser);
    }

    @Override
    public java.util.List<forge.game.spellability.OptionalCostValue> chooseOptionalCosts(
            SpellAbility chosen, java.util.List<forge.game.spellability.OptionalCostValue> values) {
        return costsPaid.chooseOptionalCosts(chosen, values);
    }

    @Override
    public forge.game.card.CardCollectionView chooseCardsToDelve(
            int genericAmount, forge.game.card.CardCollection grave) {
        return costsPaid.chooseCardsToDelve(genericAmount, grave);
    }

    @Override
    public java.util.Map<forge.game.card.Card, forge.card.mana.ManaCostShard> chooseCardsForConvokeOrImprovise(
            SpellAbility sa,
            forge.card.mana.ManaCost manaCost,
            forge.game.card.CardCollectionView untappedCards,
            boolean artifacts,
            boolean creatures,
            Integer maxReduction) {
        return costsPaid.chooseCardsForConvokeOrImprovise(sa, manaCost, untappedCards, artifacts, creatures, maxReduction);
    }

    @Override
    public java.util.List<forge.game.card.Card> chooseCardsForZoneChange(
            forge.game.zone.ZoneType destination,
            List<forge.game.zone.ZoneType> origin,
            SpellAbility sa,
            forge.game.card.CardCollection fetchList,
            int min,
            int max,
            forge.game.player.DelayedReveal delayedReveal,
            String selectPrompt,
            Player decider) {
        return picks.chooseCardsForZoneChange(destination, origin, sa, fetchList, min, max, delayedReveal, selectPrompt, decider);
    }

    @Override
    public forge.game.card.CardCollectionView orderMoveToZoneList(
            forge.game.card.CardCollectionView cards,
            forge.game.zone.ZoneType destinationZone,
            SpellAbility source) {
        return ordering.orderMoveToZoneList(cards, destinationZone, source);
    }

    @Override
    public List<forge.game.cost.CostPart> orderCosts(List<forge.game.cost.CostPart> costs) {
        return costsPaid.orderCosts(costs);
    }

    @Override
    public String chooseSomeType(
            String kindOfType,
            SpellAbility sa,
            java.util.Collection<String> validTypes,
            boolean isOptional) {
        return namesAndColors.chooseSomeType(kindOfType, sa, validTypes, isOptional);
    }

    @Override
    public String chooseProtectionType(SpellAbility sa, List<String> choices) {
        return namesAndColors.chooseProtectionType(sa, choices);
    }

    @Override
    public byte chooseColor(String message, SpellAbility sa, forge.card.ColorSet colors) {
        return namesAndColors.chooseColor(message, sa, colors);
    }

    @Override
    public byte chooseColorAllowColorless(
            String message, forge.game.card.Card c, forge.card.ColorSet colors) {
        return namesAndColors.chooseColorAllowColorless(message, c, colors);
    }

    @Override
    public forge.card.ColorSet chooseColors(
            String message,
            SpellAbility sa,
            int min,
            int max,
            forge.card.ColorSet options) {
        return namesAndColors.chooseColors(message, sa, min, max, options);
    }

    @Override
    public String chooseCardName(
            SpellAbility sa, List<forge.card.ICardFace> faces, String message) {
        return namesAndColors.chooseCardName(sa, faces, message);
    }

    @Override
    public String chooseCardName(
            SpellAbility sa,
            java.util.function.Predicate<forge.card.ICardFace> faces,
            String valid,
            String message) {
        return namesAndColors.chooseCardName(sa, faces, valid, message);
    }

    @Override
    public boolean chooseBinary(
            SpellAbility sa,
            String question,
            forge.game.player.PlayerController.BinaryChoiceType kind,
            Boolean defaultVal) {
        return yesOrNo.chooseBinary(sa, question, kind, defaultVal);
    }

    /** Ask, and give back the chosen id, or null for a pass. */
    String askOne(
            String kind,
            String prompt,
            java.util.LinkedHashMap<String, String> labels,
            boolean mandatory) {
        try {
            String choice =
                    host.gate().ask(
                            actedForSeat,
                            authorisedSeat,
                            kind,
                            new java.util.ArrayList<>(labels.keySet()),
                            mandatory,
                            prompt,
                            pending -> host.publishDecision(pending, labels));
            return DecisionGate.PASS.equals(choice) ? null : choice;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return null;
        }
    }

    @Override
    public void orderAndPlaySimultaneousSa(List<SpellAbility> activePlayerSAs) {
        triggers.orderAndPlaySimultaneousSa(activePlayerSAs);
    }

    @Override
    public boolean confirmTrigger(forge.game.trigger.WrappedAbility wrapper) {
        return yesOrNo.confirmTrigger(wrapper);
    }

    @Override
    public forge.game.card.Card chooseSingleCardForZoneChange(
            forge.game.zone.ZoneType destination,
            List<forge.game.zone.ZoneType> origin,
            SpellAbility sa,
            forge.game.card.CardCollection fetchList,
            forge.game.player.DelayedReveal delayedReveal,
            String selectPrompt,
            boolean isOptional,
            Player decider) {
        return oneChoice.chooseSingleCardForZoneChange(destination, origin, sa, fetchList, delayedReveal, selectPrompt, isOptional, decider);
    }

    @Override
    public <T extends forge.game.GameEntity> T chooseSingleEntityForEffect(
            forge.util.collect.FCollectionView<T> optionList,
            forge.game.player.DelayedReveal delayedReveal,
            SpellAbility sa,
            String title,
            boolean isOptional,
            Player targetedPlayer,
            java.util.Map<String, Object> params) {
        return oneChoice.chooseSingleEntityForEffect(optionList, delayedReveal, sa, title, isOptional, targetedPlayer, params);
    }

    @Override
    public boolean confirmAction(
            SpellAbility sa,
            forge.game.player.PlayerActionConfirmMode mode,
            String message,
            List<String> options,
            forge.game.card.Card cardToShow,
            java.util.Map<String, Object> params) {
        return yesOrNo.confirmAction(sa, mode, message, options, cardToShow, params);
    }

    @Override
    public boolean confirmReplacementEffect(
            forge.game.replacement.ReplacementEffect replacement,
            SpellAbility effect,
            forge.game.GameEntity affected,
            String question) {
        return yesOrNo.confirmReplacementEffect(replacement, effect, affected, question);
    }

    @Override
    public boolean confirmStaticApplication(
            forge.game.card.Card host,
            forge.game.player.PlayerActionConfirmMode mode,
            String message,
            String logic) {
        return yesOrNo.confirmStaticApplication(host, mode, message, logic);
    }

    @Override
    public boolean confirmPayment(
            forge.game.cost.CostPart costPart, String question, SpellAbility sa) {
        return yesOrNo.confirmPayment(costPart, question, sa);
    }

    /**
     * Play something an effect told you to play.
     *
     * "You may cast target card without paying its mana cost"
     * and similar. A faithful port with no choice in it: any
     * decision inside comes back through this controller as
     * usual.
     */
    @Override
    public boolean playSaFromPlayEffect(SpellAbility targetSa) {
        return forge.game.player.PlaySpellAbility.playSpellAbility(this, player, targetSa);
    }

    /** A triggered ability resolving. Also a port, also no choice. */
    @Override
    public boolean playTrigger(
            forge.game.card.Card host,
            forge.game.trigger.WrappedAbility wrapper,
            boolean isMandatory) {
        return forge.game.player.PlaySpellAbility.playSpellAbilityNoStack(
                this, player, wrapper, false);
    }

    /**
     * Combat, which is the player's and Forge's together.
     *
     * Who attacks and who blocks is entirely the player's. What
     * is LEGAL is Forge's, asked through CombatUtil every time.
     * An interruption leaves combat as it stands rather than
     * inventing attackers: an empty attack is a legal turn, and
     * a made-up one is not recoverable.
     */
    @Override
    public void declareAttackers(Player attacker, forge.game.combat.Combat combat) {
        try {
            new CombatChoices(host, actedForSeat, authorisedSeat, player.getView()).attacks
                    .declareAttackers(attacker, combat);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    @Override
    public java.util.Map<forge.game.card.Card, Integer> assignCombatDamage(
            forge.game.card.Card attacker,
            forge.game.card.CardCollectionView blockers,
            forge.game.card.CardCollectionView remaining,
            int damageDealt,
            forge.game.GameEntity defender,
            boolean overrideOrder) {
        try {
            return new CombatChoices(host, actedForSeat, authorisedSeat, player.getView()).splits
                    .assignCombatDamage(attacker, blockers, damageDealt, defender, overrideOrder);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            // All of it to the first blocker: a legal assignment,
            // and better than none while the worker is stopping.
            java.util.Map<forge.game.card.Card, Integer> fallback = new java.util.HashMap<>();
            fallback.put(blockers.isEmpty() ? null : blockers.get(0), damageDealt);
            return fallback;
        }
    }

    @Override
    public void declareBlockers(Player defender, forge.game.combat.Combat combat) {
        try {
            new CombatChoices(host, actedForSeat, authorisedSeat, player.getView())
                    .declareBlockers(defender, combat);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    @Override
    public void revealUnsupported(
            java.util.Map<Player, java.util.List<forge.item.PaperCard>> unsupported) {
        cardReveals.revealUnsupported(unsupported);
    }

    @Override
    public void reveal(
            forge.game.card.CardCollectionView cards,
            forge.game.zone.ZoneType zone,
            Player to,
            String message,
            boolean addSuffix) {
        cardReveals.reveal(cards, zone, to, message, addSuffix);
    }

    @Override
    public void reveal(
            java.util.List<forge.game.card.CardView> cards,
            forge.game.zone.ZoneType zone,
            forge.game.player.PlayerView to,
            String message,
            boolean addSuffix) {
        cardReveals.reveal(cards, zone, to, message, addSuffix);
    }

    @Override
    public void revealAnte(String message, com.google.common.collect.Multimap<Player, forge.item.PaperCard> removed) {
        cardReveals.revealAnte(message, removed);
    }

    int seatOfPlayer(Player p) {
        return host.seatOf(p.getOriginalLobbyPlayer());
    }

    /**
     * Forge telling the UI to expect input, and to stop expecting
     * it. Nothing to do: this controller does not drive a UI, and
     * when it drives a browser the DECISION message is what the
     * client waits on, not a hint that one may be coming.
     */
    @Override
    public void awaitNextInput() {
        // see above
    }

    @Override
    public void cancelAwaitNextInput() {
        // see above
    }

    @Override
    public void autoPassCancel() {
        // Passing priority for a player is PriorityStops' (it must not
        // hide a real response opportunity). Nothing here has one to cancel.
    }

    @Override
    public void notifyOfValue(
            forge.game.spellability.SpellAbility sa, forge.game.GameObject realtimeTarget,
            String value) {
        toldValues.notifyOfValue(sa, realtimeTarget, value);
    }

    /** How many times this seat was offered priority. Diagnostics. */
    public int priorityWindows() {
        return priorityWindows.get();
    }

    /** The engine's own answer, for the files this class is split into: it is kept to its subclasses. */
    boolean toTopOfOwnLibrary(forge.game.zone.ZoneType zone, SpellAbility source) {
        return orderedMoveToTopOfLibrary(zone, source);
    }
}
