package net.barnflix.proxic.worker.game.report;

import forge.game.Game;
import forge.game.ability.AbilityUtils;
import forge.game.ability.ApiType;
import forge.game.player.Player;
import forge.game.spellability.SpellAbility;
import forge.game.zone.ZoneType;

import net.barnflix.proxic.worker.game.ask.MatchController;

import java.util.List;
import java.util.Map;

/**
 * Who is choosing for an effect, and what an effect is about.
 */
public final class WhoChooses {

    private WhoChooses() {
    }

    /**
     * Spec 0074, Amendment 1 -- the kinds that hide nothing Forge shows (a
     * mill, a counter, a return, a fizzle, a phasing). Who is told is
     * {@link #tells}: since spec 0097, item 7, never the one who did it,
     * except a fizzle (both).
     */
    static boolean toBoth(ActionReports.Kind kind) {
        return kind == ActionReports.Kind.MILL || kind == ActionReports.Kind.COUNTER || kind == ActionReports.Kind.RETURN || kind == ActionReports.Kind.FIZZLE
                || kind == ActionReports.Kind.PHASE;
    }

    /**
     * Spec 0104 -- the stack entries (Forge's own objects, by identity, held
     * weakly: gone once resolved) whose hand-exile had a card to choose.
     */
    private static final java.util.Map<Object, Boolean> CHOSE_FROM_HAND =
            java.util.Collections.synchronizedMap(new java.util.WeakHashMap<>());

    /**
     * Amendment 13 (item 7) -- is [player] the one making the choices for an
     * effect this class reports, resolving now? Forge's own reveal to them
     * (Goblin Ringleader's four, Thoughtseize's hand) and its "Looking at
     * ..." line are then not shown: they chose, and the other player gets
     * the report.
     */
    public static boolean choosingNow(Game game, Player player) {
        if (player == null || !game.getStack().isResolving() || game.getStack().isEmpty()) {
            return false;
        }
        SpellAbility root = game.getStack().peekAbility();
        if (root == null || root.getActivatingPlayer() == null) {
            return false;
        }
        for (SpellAbility each = root; each != null; each = each.getSubAbility()) {
            ActionReports.Kind kind = kindOf(each);
            // Spec 0075: a bounce is reported to the one it happened to and hides
            // nothing Forge shows (Chaos Warp's revealed card) -- the report is the bounce's.
            // Spec 0102, item 3: ending the turn hides nothing either.
            if (kind == ActionReports.Kind.BOUNCE || kind == ActionReports.Kind.END_TURN) {
                return false;
            }
            // Spec 0104: the one choosing from another's hand is shown it in the
            // question (MatchController#alsoShown); nothing to choose, the reveal stays.
            if (kind == ActionReports.Kind.HAND_EXILE) {
                if (root.getActivatingPlayer() != player) {
                    return false;
                }
                // Once there was a choice, the rest of this resolution is the
                // choice's too: Forge's reveal of the card taken, after it went.
                Object entry = game.getStack().peek();
                if (entry != null && CHOSE_FROM_HAND.containsKey(entry)) {
                    return true;
                }
                boolean choosing = handHasChoice(each, player);
                if (choosing && entry != null) {
                    CHOSE_FROM_HAND.put(entry, Boolean.TRUE);
                }
                return choosing;
            }
            // Spec 0074, Amendment 1: a mill, a counter, a return hide nothing Forge shows.
            if (kind != null && !toBoth(kind)) {
                Player chooser = kind == ActionReports.Kind.DISCARD ? subjectOf(each, root.getActivatingPlayer())
                        : kind == ActionReports.Kind.SEARCH ? searcherOf(each, root.getActivatingPlayer()) : root.getActivatingPlayer();
                return chooser == player;
            }
        }
        return false;
    }

    /** What kind of action this one ability is, or null when it is none of ours. */
    static ActionReports.Kind kindOf(SpellAbility sa) {
        ApiType api = sa.getApi();
        if (api == null) {
            return null;
        }
        String origin = sa.getParamOrDefault("Origin", "");
        String destination = sa.getParamOrDefault("Destination", "");
        return switch (api) {
            case ChangeZone, ChangeZoneAll -> origin.contains("Library")
                    ? ActionReports.Kind.SEARCH
                    : origin.contains("Hand") && destination.contains("Library") ? ActionReports.Kind.PUT_BACK
                    // Spec 0104: out of a hand another player chooses from.
                    : origin.contains("Hand") && !destination.isEmpty() && !destination.contains("Hand")
                    && choosesFromAnotherHand(sa) ? ActionReports.Kind.HAND_EXILE
                    // Spec 0074, Amendment 1: out of a graveyard or exile.
                    : (origin.contains("Graveyard") || origin.contains("Exile")) && !destination.isEmpty()
                    && !destination.contains("Graveyard") ? ActionReports.Kind.RETURN
                    // Spec 0075: from the table or the stack back to a hand or into a library.
                    : (origin.contains("Battlefield") || origin.contains("Stack"))
                    && (destination.contains("Hand") || destination.contains("Library")) ? ActionReports.Kind.BOUNCE : null;
            case Dig, DigUntil -> sa.hasParam("Reveal") && "True".equalsIgnoreCase(sa.getParam("Reveal"))
                    ? ActionReports.Kind.REVEAL_TOP : ActionReports.Kind.DIG;
            case RearrangeTopOfLibrary -> ActionReports.Kind.REORDER;
            case RevealHand -> sa.hasParam("Look") ? ActionReports.Kind.LOOK_HAND : null;
            case Discard -> "RevealYouChoose".equals(sa.getParam("Mode")) ? ActionReports.Kind.CHOOSE_DISCARD : ActionReports.Kind.DISCARD;
            case Mill -> ActionReports.Kind.MILL;
            case Counter -> ActionReports.Kind.COUNTER;
            // Spec 0102, item 3: Time Stop, Sundial of the Infinite.
            case EndTurn -> ActionReports.Kind.END_TURN;
            default -> null;
        };
    }

    /**
     * Spec 0104 -- a move out of a hand whose cards the effect's controller
     * chooses (`Chooser$ You` with `DefinedPlayer$`: Appetite for Brains,
     * Castigate), not the hand's owner (Arcane Artisan: they exile their own).
     */
    static boolean choosesFromAnotherHand(SpellAbility sa) {
        return sa.hasParam("DefinedPlayer") && "You".equals(sa.getParam("Chooser"));
    }

    /**
     * Spec 0104 -- will [chooser] be asked for [sa]? Only when a hand of
     * another player it names holds a card Forge's own filter allows (as
     * ChangeZoneEffect filters it): with none there is nothing to choose, and
     * the hand Forge revealed stays the chooser's to see (Appetite for Brains
     * on a hand of cheap cards).
     */
    private static boolean handHasChoice(SpellAbility sa, Player chooser) {
        try {
            for (Player each : AbilityUtils.getDefinedPlayers(sa.getHostCard(), sa.getParam("DefinedPlayer"), sa)) {
                if (each == chooser) {
                    continue;
                }
                forge.game.card.CardCollectionView hand = each.getCardsIn(ZoneType.Hand);
                String type = sa.getParam("ChangeType");
                if (!(type == null ? hand : AbilityUtils.filterListByType(hand, type, sa)).isEmpty()) {
                    return true;
                }
            }
        } catch (RuntimeException e) {
            // Not resolvable now: treated as a choice (the reveal is the report's).
            return true;
        }
        return false;
    }

    /** Whose library or hand it was about: a targeted or defined player, else the actor. */
    static Player subjectOf(SpellAbility sa, Player actor) {
        if (sa.usesTargeting() && sa.getTargets() != null) {
            for (Player each : sa.getTargets().getTargetPlayers()) {
                return each;
            }
        }
        if (sa.hasParam("Defined")) {
            for (Player each : AbilityUtils.getDefinedPlayers(sa.getHostCard(), sa.getParam("Defined"), sa)) {
                return each;
            }
        }
        // Spec 0242: a search names its player so ("Its controller may search their library", Path to Exile).
        if (sa.hasParam("DefinedPlayer")) {
            List<Player> players = AbilityUtils.getDefinedPlayers(sa.getHostCard(), sa.getParam("DefinedPlayer"), sa);
            return players.isEmpty() || players.contains(actor) ? actor : players.get(0);
        }
        return actor;
    }

    /** Spec 0242 -- who makes a search: the card's chooser ("search target opponent's library"), else whose library it is. */
    static Player searcherOf(SpellAbility sa, Player activator) {
        if (sa.hasParam("Chooser")) {
            List<Player> choosers = AbilityUtils.getDefinedPlayers(sa.getHostCard(), sa.getParam("Chooser"), sa);
            return choosers.isEmpty() || choosers.contains(activator) ? activator : choosers.get(0);
        }
        return sa.hasParam("DefinedPlayer") ? subjectOf(sa, activator) : activator;
    }

    static int amount(SpellAbility sa, String param, int otherwise) {
        if (sa == null || !sa.hasParam(param)) {
            return otherwise;
        }
        try {
            return AbilityUtils.calculateAmount(sa.getHostCard(), sa.getParam(param), sa);
        } catch (RuntimeException e) {
            return otherwise;
        }
    }

    /**
     * Spec 0205 (Gate 9 B5-D2) -- where a hand-to-library ability puts the
     * cards, from its own script: "shuffled" when it shuffles them in (its
     * Shuffle$ True, or a shuffle right after it: Winds of Change, Perish the
     * Thought), "bottom" for LibraryPosition$ -1 (Seek New Knowledge), else
     * "top" (Brainstorm). Was "top" for every one of them (about 45 cards).
     */
    static String putBackPlace(SpellAbility which, List<SpellAbility> chain) {
        if (which == null) {
            return "top";
        }
        boolean shuffles = "True".equalsIgnoreCase(which.getParamOrDefault("Shuffle", ""));
        int at = chain.indexOf(which);
        if (!shuffles && at >= 0 && at + 1 < chain.size()) {
            SpellAbility next = chain.get(at + 1);
            shuffles = next.getApi() == ApiType.Shuffle;
        }
        if (shuffles) {
            return "shuffled";
        }
        return "-1".equals(which.getParamOrDefault("LibraryPosition", "").trim()) ? "bottom" : "top";
    }
}
