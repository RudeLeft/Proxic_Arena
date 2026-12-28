package net.barnflix.proxic.worker.game.view;

import forge.game.Game;
import forge.game.StaticEffect;
import forge.game.ability.AbilityKey;
import forge.game.card.Card;
import forge.game.phase.PhaseHandler;
import forge.game.phase.PhaseType;
import forge.game.player.Player;
import forge.game.replacement.ReplacementEffect;
import forge.game.replacement.ReplacementType;
import forge.game.staticability.StaticAbility;
import forge.game.staticability.StaticAbilityMode;
import forge.game.zone.Zone;
import forge.game.zone.ZoneType;
import net.barnflix.proxic.worker.game.view.PlayerStates.State;

import net.barnflix.proxic.worker.game.report.Skips;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Spec 0252 (Decision 117) -- the rules on a player the plate did not say,
 * more of {@link PlayerStates}' kinds, read from Forge's own static and
 * replacement effects and only while they apply to this player:
 *
 * <ul>
 * <li>{@code cantGainLife}; {@code cantPlayLands} (every land, not some);</li>
 * <li>{@code cantCast}: {@code what} is the kind of spell ("creature",
 * "noncreature", "instant,sorcery"), none for every spell, or "some" when only
 * the card's own condition tells which, with that card's words in
 * {@code says}. A card that only limits itself is not a rule on a player;</li>
 * <li>{@code castLimit} and {@code drawLimit}: {@code n} a turn;</li>
 * <li>{@code handLimit}: a maximum hand size {@code n} under seven;</li>
 * <li>{@code skipTurn} ({@code n} turns) and {@code skipStep} ({@code what}
 * the step);</li>
 * <li>{@code extraTurn}: {@code n} of them waiting ({@link Lasting#extraTurns});</li>
 * <li>{@code preventAll}: all damage to this player, or {@code what} "combat"
 * or "noncombat" damage.</li>
 * </ul>
 */
final class PlayerRules {

    private PlayerRules() {
    }

    static final List<String> KINDS = List.of("cantGainLife", "cantCast", "castLimit", "drawLimit", "cantPlayLands",
            "skipTurn", "skipStep", "handLimit", "extraTurn", "preventAll");

    private static final int NORMAL_HAND = 7;

    /** The steps and phases an effect skips, in the turn's order, as the plate says them. */
    private static final Map<PhaseType, String> STEPS = new java.util.EnumMap<>(Map.of(
            PhaseType.UNTAP, "untap",
            PhaseType.UPKEEP, "upkeep",
            PhaseType.DRAW, "draw",
            PhaseType.MAIN1, "main phase",
            PhaseType.COMBAT_BEGIN, "combat",
            PhaseType.MAIN2, "main phase",
            PhaseType.END_OF_TURN, "end step"));

    private static final Set<String> SPELL_KINDS = Set.of("artifact", "battle", "creature", "enchantment", "instant",
            "planeswalker", "sorcery", "permanent");

    static List<State> of(Game game, Player player, Map<Player, Integer> seatOf) {
        List<State> out = new ArrayList<>();
        for (Card card : game.getCardsIn(ZoneType.STATIC_ABILITIES_SOURCE_ZONES)) {
            for (StaticAbility st : card.getStaticAbilities()) {
                statics(out, st, card, player, seatOf);
            }
        }
        if (!player.isUnlimitedHandSize() && player.getMaxHandSize() < NORMAL_HAND) {
            int limit = Math.max(0, player.getMaxHandSize());
            List<Card> by = handLimiters(game, player);
            if (by.isEmpty()) {
                out.add(new State("handLimit", null, null, null, null, limit));
            }
            by.forEach(card -> out.add(PlayerStates.state("handLimit", null, card, seatOf).with(limit)));
        }
        for (Card card : game.getCardsIn(List.of(ZoneType.Battlefield, ZoneType.Command))) {
            for (ReplacementEffect re : card.getReplacementEffects()) {
                if (re.zonesCheck(card.getZone()) && !re.hasParam("Optional") && re.requirementsCheck(game)) {
                    replacements(out, re, card, player, seatOf);
                }
            }
        }
        int extra = extraTurns(game, player);
        if (extra > 0) {
            List<Card> by = Lasting.extraTurns(game, player, extra);
            if (by.isEmpty()) {
                out.add(new State("extraTurn", null, null, null, null, extra));
            }
            by.forEach(card -> out.add(PlayerStates.state("extraTurn", null, card, null, seatOf).with(extra)));
        }
        return out;
    }

    private static void statics(List<State> out, StaticAbility st, Card card, Player player,
            Map<Player, Integer> seatOf) {
        if (st.checkConditions(StaticAbilityMode.CantGainLife) && st.matchesValidParam("ValidPlayer", player)) {
            out.add(PlayerStates.state("cantGainLife", null, card, seatOf));
        }
        if (st.checkConditions(StaticAbilityMode.CantBeCast) && st.matchesValidParam("Caster", player)
                && !st.getIgnoreEffectPlayers().contains(player)) {
            String what = spells(st);
            if (what != null) {
                boolean limit = st.hasParam("NumLimitEachTurn") && !what.equals("some");
                State s = PlayerStates.state(limit ? "castLimit" : "cantCast", what.isEmpty() ? null : what, card,
                        seatOf);
                if (limit) {
                    s = s.with(Integer.parseInt(st.getParam("NumLimitEachTurn")));
                }
                // The words are the card's: only with a card that can be named.
                out.add(what.equals("some") && s.from() != null ? s.saying(st.toString()) : s);
            }
        }
        if (st.checkConditions(StaticAbilityMode.CantDraw) && st.matchesValidParam("ValidPlayer", player)) {
            out.add(PlayerStates.state("drawLimit", null, card, seatOf)
                    .with(Integer.parseInt(st.getParamOrDefault("DrawLimit", "0"))));
        }
        if (st.checkConditions(StaticAbilityMode.CantPlayLand) && st.matchesValidParam("Player", player)
                && !st.getIgnoreEffectPlayers().contains(player) && !st.hasParam("Origin")
                && List.of(st.getParamOrDefault("ValidCard", "Land").split(",")).contains("Land")) {
            out.add(PlayerStates.state("cantPlayLands", null, card, seatOf));
        }
    }

    /**
     * Which spells a "can't be cast" is about: "" every spell; its card types
     * ("instant,sorcery", "noncreature"); "some" when the card's own condition
     * decides; null when it is about its own card only.
     */
    static String spells(StaticAbility st) {
        String valid = st.getParamOrDefault("ValidCard", "Card");
        if (valid.startsWith("Card.Self")) {
            return null;
        }
        if (st.hasParam("Origin") || st.hasParam("OnlySorcerySpeed") || st.hasParam("cmcGT")) {
            return "some";
        }
        Set<String> kinds = new LinkedHashSet<>();
        String[] parts = valid.split(",");
        for (String part : parts) {
            String kind = part.replaceFirst("^Card\\.", "").toLowerCase(Locale.ROOT);
            if (kind.equals("card") || kind.equals("nonland")) {
                return "";
            }
            boolean other = kind.startsWith("non") && parts.length == 1 && SPELL_KINDS.contains(kind.substring(3));
            if (SPELL_KINDS.contains(kind) || other) {
                kinds.add(kind);
            } else if (!kind.equals("land")) {
                return "some";
            }
        }
        return kinds.isEmpty() ? null : String.join(",", kinds);
    }

    /** The cards that make [player]'s maximum hand size smaller now. */
    private static List<Card> handLimiters(Game game, Player player) {
        List<Card> out = new ArrayList<>();
        for (StaticEffect se : game.getStaticEffects().getEffects()) {
            List<Player> affected = se.getAffectedPlayers();
            if (affected != null && affected.contains(player) && se.getSource() != null
                    && (se.hasParam("SetMaxHandSize") && !"Unlimited".equals(se.getParam("SetMaxHandSize"))
                            || se.hasParam("RaiseMaxHandSize") && se.getParam("RaiseMaxHandSize").startsWith("-"))) {
                out.add(se.getSource());
            }
        }
        out.sort(java.util.Comparator.comparingInt(Card::getId)); // Forge keeps its effects in no order
        return out;
    }

    private static void replacements(List<State> out, ReplacementEffect re, Card card, Player player,
            Map<Player, Integer> seatOf) {
        if (re.getMode() == ReplacementType.BeginTurn && Skips.of(card) != null && card.isImmutable()
                && re.canReplace(turn(player, false))) {
            out.add(PlayerStates.state("skipTurn", null, card, null, seatOf)
                    .with(Skips.turns(card.getSVar("NumTurns"))));
        }
        if (re.getMode() == ReplacementType.BeginPhase) {
            Map<AbilityKey, Object> params = AbilityKey.mapFromAffected(player);
            Set<String> steps = new LinkedHashSet<>();
            STEPS.forEach((phase, step) -> {
                params.put(AbilityKey.Phase, phase);
                if (re.canReplace(params) && stillToCome(card, player, phase)) {
                    steps.add(step);
                }
            });
            steps.forEach(step -> out.add(PlayerStates.state("skipStep", step, card, seatOf)));
        }
        if (re.getMode() == ReplacementType.DamageDone && preventsAll(re)
                && re.matchesValidParam("ValidTarget", player) && !damageCantBePrevented(player.getGame())) {
            String combat = re.getParam("IsCombat");
            out.add(PlayerStates.state("preventAll",
                    combat == null ? null : combat.equals("True") ? "combat" : "noncombat", card, seatOf));
        }
    }

    /** A skip for one turn only ("skip your draw step this turn") is over once that step of the turn is past. */
    private static boolean stillToCome(Card effect, Player player, PhaseType step) {
        String duration = effect.isImmutable() && effect.getEffectSourceAbility() != null
                ? effect.getEffectSourceAbility().getParam("Duration") : null;
        if (duration == null) {
            return true;
        }
        PhaseHandler now = player.getGame().getPhaseHandler();
        return now.isPlayerTurn(player) && now.getPhase() != null && now.getPhase().isBefore(step);
    }

    /** "Prevent all damage": whatever deals it, however much (a shield with a condition is not this). */
    private static boolean preventsAll(ReplacementEffect re) {
        return re.hasParam("Prevent") && java.util.stream.Stream
                .of("ValidSource", "ValidCause", "RelativeToSource", "DamageAmount", "DamageTarget")
                .noneMatch(re::hasParam);
    }

    /** Leyline of Punishment: no damage can be prevented. */
    private static boolean damageCantBePrevented(Game game) {
        for (Card card : game.getCardsIn(ZoneType.STATIC_ABILITIES_SOURCE_ZONES)) {
            for (StaticAbility st : card.getStaticAbilities()) {
                if (st.checkConditions(StaticAbilityMode.CantPreventDamage) && !st.hasParam("ValidSource")
                        && !st.hasParam("IsCombat")) {
                    return true;
                }
            }
        }
        return false;
    }

    private static Map<AbilityKey, Object> turn(Player player, boolean extra) {
        Map<AbilityKey, Object> params = AbilityKey.mapFromAffected(player);
        params.put(AbilityKey.ExtraTurn, extra);
        return params;
    }

    /**
     * The extra turns waiting for [player]. Forge counts those that come last
     * in a row (PhaseHandler#getExtraTurnForPlayer) and names the next turn's
     * player: when both players have some waiting, a turn between the other's
     * is not counted. None while a card skips them (Stranglehold).
     */
    static int extraTurns(Game game, Player player) {
        PhaseHandler phases = game.getPhaseHandler();
        int mine = phases.getExtraTurnForPlayer(player);
        boolean any = game.getPlayers().stream().anyMatch(p -> phases.getExtraTurnForPlayer(p) > 0);
        if (mine == 0 && any && player.equals(phases.getNextTurn())) {
            mine = 1;
        }
        if (mine == 0) {
            return 0;
        }
        for (Card card : game.getCardsIn(ZoneType.Battlefield)) {
            for (ReplacementEffect re : card.getReplacementEffects()) {
                Zone zone = card.getZone();
                if (re.getMode() == ReplacementType.BeginTurn && re.hasParam("Skip") && re.zonesCheck(zone)
                        && re.requirementsCheck(game) && re.canReplace(turn(player, true))) {
                    return 0;
                }
            }
        }
        return mine;
    }
}
