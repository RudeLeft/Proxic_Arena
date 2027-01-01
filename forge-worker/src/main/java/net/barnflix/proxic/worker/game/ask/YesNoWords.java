package net.barnflix.proxic.worker.game.ask;

import forge.game.ability.AbilityUtils;
import forge.game.ability.ApiType;
import forge.game.spellability.SpellAbility;

import net.barnflix.proxic.worker.game.report.PlainWords;

/**
 * The owner's choice (F-WIN-03 and F-WIN-04; Gate 5
 * proposal 3d rules 1-4): a yes-or-no question in our words, one sentence
 * for each kind of question, made from facts the game holds (the question's
 * kind, the ability's ApiType and its parameters), never by rewriting the
 * engine's English: the title is the question ("Draw 2 cards?"), and the
 * two buttons say what happens ("Draw 2 cards" / "Don't draw").
 *
 * The page tells the yes from the no by the role the worker gives each
 * option ("yes", "no"; QuestionFacts#roleOf), never by its words, so
 * the buttons may say anything.
 *
 * A question with no pattern here keeps the engine's own sentence, only
 * cleaned (EngineWords#forgeWords, no ids or engine name), as its title with
 * "Yes" and "No", and is recorded in the worker's log
 * (YesOrNo#engineWords) so it can join this list.
 */
final class YesNoWords {

    private YesNoWords() {
    }

    /** A yes-or-no question: its title, its yes button and its no button. */
    record Words(String title, String yes, String no) {
    }

    /** Use this optional trigger? (MatchController#confirmTrigger.) The card is in the window's WHO line. */
    static final Words PARADIGM = new Words("Use Paradigm?", "Use it", "Don't use it");
    static final Words TRIGGER = new Words("Use this triggered ability?", "Use it", "Don't use it");

    /** A payment's question ("Pay {2} for Rhystic Study?"): Pay, or Don't pay. */
    static Words payment(String title) {
        return new Words(title, "Pay", "Don't pay");
    }

    /** Where a commander goes; null: a place the engine did not name. */
    static Words commander(String name, forge.game.zone.ZoneType zone) {
        String stay = zone == null ? "Leave It" : switch (zone) {
            case Graveyard -> "Graveyard";
            case Exile -> "Exile";
            case Hand -> "Your Hand";
            case Library -> "Your Library";
            default -> "Leave It";
        };
        return new Words("Where does " + name + " go?", "Command Zone", stay);
    }

    /**
     * Whether [sa] only lets a player cast the one card a delayed trigger remembers, if they want to
     * (Rebound): the engine asks "do you want to play it" as it resolves.
     */
    static boolean castsAgain(SpellAbility sa) {
        return sa != null && sa.getApi() == ApiType.Play && sa.hasParam("Optional")
                && sa.hasParam("WithoutManaCost") && sa.getSubAbility() == null
                && "DelayTriggerRememberedLKI".equals(sa.getParam("Defined"));
    }

    static Words castAgain(String card) {
        return new Words("Cast " + card + " again for free?", "Cast it", "Don't cast it");
    }

    /** The engine's "Do you want to play Grizzly Bears?" (cascade, Panglacial Wurm, madness). */
    static boolean asksToPlay(String message) {
        return message != null && message.matches("Do you want to play .+(?<! transformed)\\?");
    }

    static Words play(String card, boolean land, boolean free) {
        return land ? new Words("Play " + card + "?", "Play it", "Don't play it")
                : new Words("Cast " + card + (free ? " for free?" : "?"), "Cast it", "Don't cast it");
    }

    /** Discover: the card it found is cast for free, or goes to the player's hand. */
    static Words discovered(String card) {
        return new Words("Cast " + card + " for free? Or put it into your hand.", "Cast it", "To my hand");
    }

    /** A card off the top the player decides about: shown to the others, or explored into the graveyard; else null. */
    static Words aboutTop(SpellAbility sa, String card) {
        if (sa == null || sa.getApi() == null) {
            return null;
        }
        return switch (sa.getApi()) {
            case PeekAndReveal -> new Words("Reveal " + card + "?", "Reveal it", "Don't reveal it");
            case Explore -> new Words("Put " + card + " into your graveyard?", "To my graveyard", "Leave it on top");
            default -> null;
        };
    }

    /**
     * A card that may enter as a copy (Clone): "Copy a creature? You may have Clone enter as a copy of any
     * creature on the battlefield."; null for any other effect.
     */
    static Words copy(SpellAbility sa) {
        if (sa == null || sa.getApi() != ApiType.Clone) {
            return null;
        }
        String said = PlainWords.named(sa.getParamOrDefault("SpellDescription", ""), sa.getHostCard().getName());
        java.util.regex.Matcher of = java.util.regex.Pattern
                .compile("as a copy of (?:any|an?) ((?:[a-z]+ or )?(?:creature|artifact|enchantment|land|permanent|planeswalker))\\b")
                .matcher(said);
        if (!of.find()) {
            return null;
        }
        String what = of.group(1);
        return new Words("Copy " + ("aeiou".indexOf(what.charAt(0)) >= 0 ? "an " : "a ") + what + "? " + said,
                "Copy one", "Don't copy");
    }

    static Words dredge(String card) {
        return new Words("Dredge " + card + "?", "Dredge", "Draw a card");
    }

    static String dredgeLine(String cards) {
        return "Mill " + PlainWords.count(Integer.parseInt(cards), "card")
                + " and return it to your hand instead of drawing.";
    }

    /** The engine's own question, cleaned: "Yes" and "No" (the fallback, recorded by the caller). */
    static Words plain(String title) {
        return new Words(title, "Yes", "No");
    }

    /**
     * Forge's confirmAction ([sa]'s "you may"), in our words by the
     * ability's kind, or null when there is no pattern for it. Only the
     * plain confirmation each of these effects asks ([mode] null: the effect's
     * one "do you want to"); any other mode keeps the engine's sentence.
     */
    static Words forAction(SpellAbility sa, forge.game.player.PlayerActionConfirmMode mode) {
        if (sa == null || mode != null || sa.getApi() == null) {
            return null;
        }
        int n = amount(sa);
        return n > 0 ? forApi(sa.getApi(), n) : null;
    }

    /** The pattern for one kind of ability, [n] its count (cards drawn, the scry's number); null for none. */
    static Words forApi(ApiType api, int n) {
        return switch (api) {
            case Draw -> {
                String cards = n == 1 ? "a card" : PlainWords.count(n, "card");
                yield new Words("Draw " + cards + "?", "Draw " + cards, "Don't draw");
            }
            case Scry -> new Words("Scry " + n + "?", "Scry " + n, "Don't scry");
            case Surveil -> new Words("Surveil " + n + "?", "Surveil " + n, "Don't surveil");
            case Investigate -> new Words("Investigate?", "Investigate", "Don't investigate");
            case RevealHand -> new Words("Reveal your hand?", "Reveal it", "Don't reveal it");
            case EndTurn -> new Words("End the turn?", "End the turn", "Don't end it");
            case EndCombatPhase -> new Words("End combat?", "End combat", "Don't end it");
            case Mana -> new Words("Add the mana?", "Add it", "Don't add it");
            case Repeat -> new Words("Do it again?", "Do it again", "Don't do it again");
            default -> null;
        };
    }

    /**
     * The count the ability says, as its own effect reads it: cards drawn
     * (NumCards), the scry's number (ScryNum), the surveil's (Amount); 1
     * when it names none. An "up to" draw has no one count: 0, no pattern.
     */
    static int amount(SpellAbility sa) {
        String param = switch (sa.getApi()) {
            case Draw -> sa.hasParam("Upto") ? null : "NumCards";
            case Scry -> "ScryNum";
            case Surveil -> "Amount";
            default -> "";
        };
        if (param == null) {
            return 0;
        }
        if (param.isEmpty() || !sa.hasParam(param)) {
            return 1;
        }
        return AbilityUtils.calculateAmount(sa.getHostCard(), sa.getParam(param), sa);
    }
}
