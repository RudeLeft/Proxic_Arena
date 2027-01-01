package net.barnflix.proxic.worker.game.ask;

import forge.game.player.Player;
import forge.game.spellability.SpellAbility;

import net.barnflix.proxic.worker.game.report.EngineWords;
import net.barnflix.proxic.worker.game.report.PlainWords;
import net.barnflix.proxic.worker.game.view.CardNames;

import java.util.List;

/**
 * Yes or no, one of two, and votes.
 */
final class YesOrNo {

    private final MatchController seat;
    private final Player player;

    YesOrNo(MatchController seat) {
        this.seat = seat;
        this.player = seat.getPlayer();
    }

    /**
     * A vote -- 37 cards (Council's Judgment, Expropriate, the
     * Will of the council and Council's dilemma cards). A port of Forge's
     * human controller: a vote between named choices is "choose what it
     * does", one between things on the board is "choose one" -- both already
     * answered. Forge counts the votes and tells everyone.
     */
    public Object vote(SpellAbility sa, String prompt, List<Object> options,
            com.google.common.collect.ListMultimap<Object, Player> votes, Player forPlayer, boolean optional) {
        // The owner's choice: whose vote it is: theirs, or with
        // Illusion of Choice another player's that this one chooses.
        seat.host.questionFacts.voteOf(sa, seat.seatOfPlayer(forPlayer), player.getView());
        try {
            return castVote(sa, options, optional, votesSoFar(sa, votes));
        } finally {
            seat.host.questionFacts.voteOf(null, 0, null);
        }
    }

    /** "Bob voted for Craw Wurm." for each vote cast before this one, in the order they were cast; "" for none. */
    private String votesSoFar(SpellAbility sa, com.google.common.collect.ListMultimap<Object, Player> votes) {
        if (votes == null || votes.isEmpty() || sa.hasParam("Secretly")) {
            return "";
        }
        StringBuilder said = new StringBuilder();
        votes.asMap().forEach((what, voters) -> said.append(" ")
                .append(PlainWords.and(voters.stream().distinct().map(Player::getName).toList()))
                .append(" voted for ")
                .append(what instanceof forge.game.card.Card card ? CardNames.nameFor(card, player.getView())
                        : PlainWords.tidy(EngineWords.forgeWords(String.valueOf(what))))
                .append("."));
        return said.toString().replace("..", ".");
    }

    private Object castVote(SpellAbility sa, List<Object> options, boolean optional, String before) {
        // Forge's prompt is "Council's Judgment (47) Vote:" -- its own card
        // number has no place on the page. A vote comes from a resolving
        // spell or ability, so the card's name is public.
        String asked = before.isEmpty() ? sa.getHostCard().getName() + ": vote for one." : before.trim();
        if (sa.hasParam("Choices")) {
            List<SpellAbility> modes = new java.util.ArrayList<>();
            for (Object o : options) {
                if (o instanceof SpellAbility mode) {
                    modes.add(mode);
                }
            }
            List<SpellAbility> chosen = seat.chooseSpellAbilitiesForEffect(modes, sa, asked, 1, null);
            return chosen.isEmpty() ? null : chosen.get(0);
        }
        forge.util.collect.FCollection<forge.game.GameEntity> entities = new forge.util.collect.FCollection<>();
        for (Object o : options) {
            if (o instanceof forge.game.GameEntity entity) {
                entities.add(entity);
            }
        }
        return seat.oneChoice.chooseOne(entities, null, sa, asked, optional, false);
    }

    /**
     * Heads or tails, and its relatives.
     *
     * FORGE FLIPS THE COIN. This is only the call, and the
     * difference matters: the outcome is the engine's, so a
     * reconnect cannot reroll it and a duplicate answer cannot
     * either — the gate has already closed the question by then.
     *
     * Forge supplies a default for the cases where nobody can be
     * asked, and it is used when the wait is interrupted.
     */
    public boolean chooseBinary(
            SpellAbility sa,
            String question,
            forge.game.player.PlayerController.BinaryChoiceType kind,
            Boolean defaultVal) {
        java.util.LinkedHashMap<String, String> labels = new java.util.LinkedHashMap<>();
        labels.put("binary:yes", firstOf(kind));
        labels.put("binary:no", secondOf(kind));
        // Which kind, so only a coin call reads as one.
        String answer = seat.looking.arranged(MatchController.layout("binary", kind.name()), () ->
                seat.askOne(
                        "chooseBinary",
                        question == null || question.isBlank() ? labelOf(kind) : question,
                        labels,
                        true));
        if (answer == null) {
            return defaultVal != null && defaultVal;
        }
        return "binary:yes".equals(answer);
    }

    /** The question asked when Forge gives none, one per kind of binary choice (firstOf and secondOf name the two sides). */
    private static String labelOf(
            forge.game.player.PlayerController.BinaryChoiceType kind) {
        return switch (kind) {
            case HeadsOrTails -> "Call the coin.";
            case TapOrUntap -> "Tap or untap?";
            case PlayOrDraw -> "Play or draw?";
            case OddsOrEvens -> "Odds or evens?";
            case UntapOrLeaveTapped -> "Untap, or leave it tapped?";
            case LeftOrRight -> "Left or right?";
            case AddOrRemove -> "Add or remove?";
            case IncreaseOrDecrease -> "Increase or decrease?";
        };
    }

    private static String firstOf(
            forge.game.player.PlayerController.BinaryChoiceType kind) {
        return switch (kind) {
            case HeadsOrTails -> "Heads";
            case TapOrUntap -> "Tap";
            case PlayOrDraw -> "Play";
            case OddsOrEvens -> "Odds";
            case UntapOrLeaveTapped -> "Untap";
            case LeftOrRight -> "Left";
            case AddOrRemove -> "Add";
            case IncreaseOrDecrease -> "Increase";
        };
    }

    private static String secondOf(
            forge.game.player.PlayerController.BinaryChoiceType kind) {
        return switch (kind) {
            case HeadsOrTails -> "Tails";
            case TapOrUntap -> "Untap";
            case PlayOrDraw -> "Draw";
            case OddsOrEvens -> "Evens";
            case UntapOrLeaveTapped -> "Leave it tapped";
            case LeftOrRight -> "Right";
            case AddOrRemove -> "Remove";
            case IncreaseOrDecrease -> "Decrease";
        };
    }

    /**
     * A yes-or-no question, asked properly.
     *
     * Forge has a great many of these — use this trigger? pay
     * this cost? take this action? — and they are all the same
     * shape: two explicit answers, neither of them a pass.
     *
     * Deliberately NOT modelled as "one option, and passing
     * means no". A pass is "I decline to act"; "no" is an
     * answer. Collapsing them would mean a disconnected player
     * silently answering no to everything: a disconnect must
     * never answer for a player.
     *
     * @param fallback what to assume if the worker is shutting
     *                 down mid-question. Chosen by the caller,
     *                 because the safe answer differs: declining
     *                 an optional trigger is safe, and declining
     *                 a mandatory payment is not.
     */
    boolean askYesNo(String kind, String question, boolean fallback) {
        // Forge's question in our words, tidied.
        String said = seat.host.cardNames.tidy(EngineWords.forgeWords(question));
        if ("chooseNumberForKeywordCost".equals(kind)) {
            // An "up to once" extra cost (Offspring, Casualty): the window
            // reads its yes as the cost's own line, as before.
            return askYesNo(kind, new YesNoWords.Words(null, PlayLines.yesLabel(said), "No"), fallback);
        }
        return askYesNo(kind, YesNoWords.plain(said), fallback);
    }

    /**
     * The owner's choice: a yes-or-no question in our
     * words: [words]' title as the question's prompt (the window's title, so
     * the page never builds one from a label), its buttons' own words; the
     * yes and the no told by their roles (QuestionFacts#roleOf), not their words.
     */
    boolean askYesNo(String kind, YesNoWords.Words words, boolean fallback) {
        java.util.LinkedHashMap<String, String> labels = new java.util.LinkedHashMap<>();
        labels.put("confirm:yes", words.yes());
        labels.put("confirm:no", words.no());
        try {
            String choice =
                    seat.host.gate().ask(
                            seat.actedForSeat,
                            seat.authorisedSeat,
                            kind,
                            new java.util.ArrayList<>(labels.keySet()),
                            true,
                            words.title(),
                            pending -> seat.host.publishDecision(pending, labels));
            return "confirm:yes".equals(choice);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return fallback;
        }
    }

    /**
     * Use this optional trigger?
     *
     * Forge's own short-circuit is ported first and it is not an
     * optimisation: a trigger that COSTS something can always be
     * declined by not paying, so asking here as well would ask
     * the same question twice and let a player say yes and then
     * find they had already said no.
     */
    public boolean confirmTrigger(forge.game.trigger.WrappedAbility wrapper) {
        SpellAbility sa = wrapper.getWrappedAbility();
        if (sa.hasParam("Cost") && !"0".equals(sa.getParam("Cost"))) {
            return true;
        }
        // Rebound: casting the card is the whole trigger, and that is asked
        // as it resolves. Asking here too would be the same question twice.
        if (YesNoWords.castsAgain(sa)) {
            return true;
        }
        String card = CardNames.nameFor(wrapper.getTrigger().getHostCard(), player.getView());
        // The bubble shows the card asking, by name.
        seat.host.questionFacts.offerSubject(wrapper, player.getView());
        // The owner's choice (proposal 3c row 1): what the trigger does, in
        // the card's words ("Boggart Shenanigans may deal 1 damage to target
        // player or planeswalker."): the window's line, and its title as the
        // action ("Deal 1 damage?"), the card in the WHO line.
        seat.host.questionFacts.offerEffect(Targets.triggerEffect(wrapper.getTrigger().toString(), card));
        return askYesNo(
                "confirmTrigger",
                // The owner's choice (proposal 3c row 1): our sentence for
                // the kind, no possessive: the card is in the window's WHO line,
                // and the page's title is the trigger's own action when it has
                // one ("Deal 1 damage?").
                wrapper.getTrigger().toString().startsWith("Paradigm (") ? YesNoWords.PARADIGM : YesNoWords.TRIGGER,
                // Declining an OPTIONAL trigger is the safe
                // answer when nobody is there to say.
                false);
    }

    /**
     * "Do you want to do this?" — the general form.
     *
     * Forge supplies the wording every time, which is what makes
     * these answerable: the kind says it is a confirmation and
     * the message says what of.
     *
     * When `options` is non-empty this is not a yes/no at all —
     * Forge is offering its own named answers, and they are
     * shown instead of inventing Yes and No.
     */
    public boolean confirmAction(
            SpellAbility sa,
            forge.game.player.PlayerActionConfirmMode mode,
            String message,
            List<String> options,
            forge.game.card.Card cardToShow,
            java.util.Map<String, Object> params) {
        if (sa != null && sa.getApi() == forge.game.ability.ApiType.Discover && cardToShow != null) {
            seat.host.questionFacts.offerSubject(sa, player.getView());
            return askYesNo("confirmAction",
                    YesNoWords.discovered(CardNames.nameFor(cardToShow, player.getView())), false);
        }
        // The owner's choice: the question shows the card, no report of your own card does.
        YesNoWords.Words top = cardToShow == null ? null
                : YesNoWords.aboutTop(sa, CardNames.nameFor(cardToShow, player.getView()));
        if (top != null) {
            seat.host.askedWith(seat.actedForSeat, cardToShow.getId());
            seat.host.questionFacts.offerSubject(sa, player.getView());
            return seat.looking.shownNow(java.util.List.of(cardToShow), null,
                    () -> askYesNo("confirmAction", top, false));
        }
        if (options != null && !options.isEmpty()) {
            java.util.LinkedHashMap<String, String> labels = new java.util.LinkedHashMap<>();
            for (String option : options) {
                labels.put("choice:" + labels.size(), option);
            }
            // The engine's words put plainly, as every yes/no question's are.
            String asked = EngineWords.forgeWords(message);
            try {
                String choice =
                        seat.host.gate().ask(
                                seat.actedForSeat,
                                seat.authorisedSeat,
                                "confirmAction",
                                new java.util.ArrayList<>(labels.keySet()),
                                true,
                                asked,
                                pending -> seat.host.publishDecision(pending, labels));
                // Forge's own convention: the FIRST option is the
                // affirmative one.
                return "choice:0".equals(choice);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                return false;
            }
        }
        // A commander that died or was exiled (CR 903.9a, the engine's own check).
        if (mode == forge.game.player.PlayerActionConfirmMode.ChangeZoneToAltDestination
                && sa != null && sa.getHostCard() != null && sa.getHostCard().isRealCommander()
                && sa.getHostCard().getZone() != null) {
            return askCommander("confirmAction", sa.getHostCard(), sa.getHostCard().getZone().getZoneType());
        }
        // The owner's choice: our sentence for the ability's kind when there is one.
        YesNoWords.Words ours = YesNoWords.castsAgain(sa) && cardToShow != null
                ? YesNoWords.castAgain(CardNames.nameFor(cardToShow, player.getView()))
                : YesNoWords.asksToPlay(message) && cardToShow != null && mode == null
                ? YesNoWords.play(CardNames.nameFor(cardToShow, player.getView()), cardToShow.isLand(),
                        sa != null && sa.hasParam("WithoutManaCost"))
                : YesNoWords.forAction(sa, mode);
        seat.host.questionFacts.offerSubject(sa, player.getView());
        if (ours != null) {
            return askYesNo("confirmAction", ours, false);
        }
        return askYesNo("confirmAction", engineWords("confirmAction", sa == null ? null : sa.getHostCard(), message), false);
    }

    /** Apply this replacement effect? Forge asks; the player answers. */
    public boolean confirmReplacementEffect(
            forge.game.replacement.ReplacementEffect replacement,
            SpellAbility effect,
            forge.game.GameEntity affected,
            String question) {
        // A commander on its way to a hand or a library (CR 903.9b).
        if (replacement != null && replacement.hasParam("CommanderMoveReplacement")
                && affected instanceof forge.game.card.Card commander && effect != null) {
            Object move = effect.getReplacingObject(forge.game.ability.AbilityKey.OriginalParams);
            Object to = move instanceof java.util.Map<?, ?> m ? m.get(forge.game.ability.AbilityKey.Destination) : null;
            return askCommander("confirmReplacementEffect", commander,
                    to instanceof forge.game.zone.ZoneType zone ? zone : null);
        }
        if (replacement != null) {
            seat.host.questionFacts.offerSubject(replacement.getHostCard());
            // Dredge, by the engine's own keyword; its number is the cards its ability mills.
            if (replacement.isKeyword(forge.game.keyword.Keyword.DREDGE)) {
                YesNoWords.Words ours = YesNoWords.dredge(CardNames.nameFor(replacement.getHostCard(), player.getView()));
                seat.host.questionFacts.offerEffect(YesNoWords.dredgeLine(
                        replacement.getOverridingAbility().getParam("NumCards")));
                return askYesNo("confirmReplacementEffect", ours, false);
            }
            YesNoWords.Words copy = YesNoWords.copy(replacement.getOverridingAbility());
            if (copy != null) {
                return askYesNo("confirmReplacementEffect", copy, false);
            }
        }
        return askYesNo("confirmReplacementEffect",
                engineWords("confirmReplacementEffect", replacement == null ? null : replacement.getHostCard(), question),
                false);
    }

    /** Where the owner's commander goes: the command zone, or on to [zone]. */
    private boolean askCommander(String kind, forge.game.card.Card commander, forge.game.zone.ZoneType zone) {
        return askYesNo(kind, YesNoWords.commander(CardNames.nameFor(commander, player.getView()), zone), false);
    }

    public boolean confirmStaticApplication(
            forge.game.card.Card host,
            forge.game.player.PlayerActionConfirmMode mode,
            String message,
            String logic) {
        return askYesNo("confirmStaticApplication", engineWords("confirmStaticApplication", host, message), false);
    }

    /**
     * (proposal 3d rule 4) a yes/no question
     * in the engine's own words: when none of our patterns rewrites it
     * (EngineWords#forgeWords leaves it as it is), it is recorded in the
     * worker's log with its kind and card. Returns [question] unchanged.
     */
    static String engineWords(String kind, forge.game.card.Card card, String question) {
        if (question != null && question.replaceAll("[ \t]+", " ").trim()
                .equals(EngineWords.forgeWords(question))) {
            EngineWords.recordFallback(kind, card == null ? null : card.getName(), question);
        }
        return question;
    }

    /**
     * Pay this optional cost?
     *
     * Declining is the safe fallback: not paying means the thing
     * does not happen, which is recoverable. Paying something
     * nobody agreed to is not.
     */
    public boolean confirmPayment(
            forge.game.cost.CostPart costPart, String question, SpellAbility sa) {
        if (seat.paying != null && seat.paying.asked(costPart)) {
            return true; // Agreed to with the rest of the cost
        }
        // A payment: "Pay" / "Don't pay", the engine's question cleaned as its title.
        return askYesNo("confirmPayment", YesNoWords.payment(seat.host.cardNames.tidy(EngineWords.forgeWords(
                engineWords("confirmPayment", sa == null ? null : sa.getHostCard(), question)))), false);
    }
}
