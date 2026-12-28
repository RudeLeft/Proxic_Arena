package net.barnflix.proxic.worker.game.ask;

import forge.game.card.Card;
import forge.game.card.CardCollection;
import forge.game.keyword.Keyword;
import forge.game.ability.ApiType;
import forge.game.player.Player;
import forge.game.spellability.SpellAbility;
import forge.game.spellability.TargetRestrictions;
import forge.game.staticability.StaticAbility;
import forge.game.staticability.StaticAbilityCantAttackBlock;
import forge.game.staticability.StaticAbilityMode;
import forge.game.zone.ZoneType;

import net.barnflix.proxic.worker.game.report.PlainWords;
import net.barnflix.proxic.worker.game.view.ViewerSnapshot;

import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Why a card the player clicked cannot do anything right now -- PHASE_07
 * §7.61 B7, owner decision 2026-10-21 ("Give the reason").
 *
 * Forge decides what is offered; it does not say why something is NOT.
 * So these sentences are read off Forge's own facts about the card --
 * tapped, summoning sick, defender, land drops left, sorcery timing --
 * and never decide anything: a card offered stays offered whatever this
 * says, and one not offered stays unclickable. When no fact explains
 * it, the sentence says so plainly rather than guessing.
 */
public final class WhyNot {

    private WhyNot() {
    }

    /** A creature of the attacking player that is not offered as an attacker. */
    public static String attack(Card creature) {
        if (creature.isTapped()) {
            return "It's tapped, so it can't attack.";
        }
        if (creature.hasSickness()) {
            return "It came in this turn, so it can't attack yet.";
        }
        if (creature.hasKeyword(Keyword.DEFENDER)) {
            return "It has defender, so it can't attack.";
        }
        return "It can't attack right now.";
    }

    /** Why [creature] can't block any of [attackers]: the rule that stops it, in its card's own words. */
    public static String block(Card creature, List<Card> attackers) {
        if (creature.isTapped()) {
            return "It's tapped, so it can't block.";
        }
        Set<String> reasons = new LinkedHashSet<>();
        for (Card attacker : attackers) {
            String reason = cantBlock(attacker, creature);
            if (reason != null) {
                reasons.add(reason);
            }
        }
        // More than two would fill the note.
        if (!reasons.isEmpty() && reasons.size() <= 2) {
            return String.join(" ", reasons);
        }
        return attackers.size() == 1 ? "It can't block " + PlainWords.said(attackers.get(0)) + "."
                : "It can't block any of the attackers.";
    }

    /** The ability that keeps [blocker] from blocking [attacker], found where Forge's cantBlockBy looks; null when none does. */
    private static String cantBlock(Card attacker, Card blocker) {
        CardCollection hosts = new CardCollection(attacker);
        hosts.add(blocker);
        hosts.addAll(attacker.getGame().getCardsIn(ZoneType.STATIC_ABILITIES_SOURCE_ZONES));
        for (Card host : hosts) {
            for (StaticAbility ability : host.getStaticAbilities()) {
                if (ability.checkConditions(StaticAbilityMode.CantBlockBy)
                        && StaticAbilityCantAttackBlock.applyCantBlockByAbility(ability, attacker, blocker)) {
                    return cantBlockWords(ability.toString(), host, attacker);
                }
            }
        }
        return null;
    }

    private static String cantBlockWords(String description, Card host, Card attacker) {
        String name = PlainWords.said(attacker);
        // A keyword's rule is its reminder text: "Flying (This creature can't be blocked except by ...)".
        Matcher reminder = REMINDER.matcher(description);
        String rule = reminder.matches() ? reminder.group(1) : description;
        Card source = host.getEffectSource() != null ? host.getEffectSource() : host;
        rule = rule.replace("EFFECTSOURCE", PlainWords.said(source))
                .replace("Your Ring-bearer", "a Ring-bearer");
        if (host == attacker) {
            rule = rule.replace("This creature", name);
        }
        if (rule.isBlank() || rule.contains("{c:")) {
            return "It can't block " + name + ".";
        }
        return rule.contains(name) ? rule : "It can't block " + name + ": " + rule;
    }

    private static final Pattern REMINDER = Pattern.compile("[^(]*\\((.+)\\)");

    /**
     * Phase 9 W-16 -- an activated ability of a permanent the player
     * controls that Forge does not offer now: why, from Forge's facts
     * (loyalty, once a turn, timing, tapped).
     */
    static String ability(forge.game.spellability.SpellAbility sa, Card card, Player player) {
        if (sa.isPwAbility()) {
            // Spec 0236 (E16) -- twice, where a card says so (The Chain Veil's kin); Forge's own answer.
            boolean twice = forge.game.staticability.StaticAbilityNumLoyaltyAct.limitIncrease(card);
            if (card.getPlaneswalkerAbilityActivated() >= (twice ? 2 : 1)) {
                return twice ? "Only twice each turn, and you've used both." : "Only once each turn, and you've used it.";
            }
            if (!player.canCastSorcery()) {
                return "Only in your main phase, with nothing on the stack.";
            }
            if (sa.getPayCosts() != null) {
                for (forge.game.cost.CostPart part : sa.getPayCosts().getCostParts()) {
                    if (part instanceof forge.game.cost.CostRemoveCounter remove
                            && remove.counter != null
                            && remove.counter.is(forge.game.card.CounterEnumType.LOYALTY)) {
                        Integer needed = remove.convertAmount();
                        int has = card.getCurrentLoyalty();
                        if (needed != null && needed > has) {
                            return "Needs " + needed + " loyalty (it has " + has + ").";
                        }
                    }
                }
            }
        }
        if (sa.getPayCosts() != null && sa.getPayCosts().hasTapCost()) {
            if (card.isTapped()) {
                return "It's tapped.";
            }
            if (card.isCreature() && card.hasSickness()) {
                return "It came in this turn, so it can't tap yet.";
            }
        }
        if (sa.getRestrictions() != null && sa.getRestrictions().isSorcerySpeed()
                && !player.canCastSorcery()) {
            return "Only in your main phase, with nothing on the stack.";
        }
        return "It can't be used right now.";
    }

    /**
     * Spec 0108, item 11 -- a card in hand with nothing offered for it, when
     * some of its abilities were left out for want of a target ([noTarget]):
     * the target's reason first, for this card's own ability.
     */
    static String play(Card card, Player player, java.util.Collection<SpellAbility> noTarget) {
        for (SpellAbility sa : noTarget) {
            if (sa.getHostCard() != null && sa.getHostCard().getId() == card.getId()) {
                return noTarget(targetless(sa));
            }
        }
        return play(card, player);
    }

    /**
     * Spec 0108, item 11 -- the step of [sa]'s chain that must target and
     * has nothing it could target, Forge's own answer
     * ({@link TargetRestrictions#hasCandidates}); null when every required
     * target can be chosen. A charm chooses its mode first (its modes are
     * not its chain yet), and "up to" targets need none: both stay offered.
     * An Aura spell's enchant target is its own target step.
     *
     * Spec 0264 item 1 -- hasCandidates answers "yes" for any step that can
     * target the stack ("Stack Zone targets are considered later"), so Saw It
     * Coming was offered with nothing on the stack and its casting rolled
     * back without a word. For those steps Forge's own count is asked
     * ({@link TargetRestrictions#getNumCandidates}), the one CharmEffect uses
     * to leave out Cryptic Command's "Counter target spell" (CR 700.2a).
     */
    static SpellAbility targetless(SpellAbility sa) {
        if (sa == null || sa.getApi() == ApiType.Charm) {
            return null;
        }
        for (SpellAbility step = sa; step != null; step = step.getSubAbility()) {
            if (!step.usesTargeting() || step.getMinTargets() < 1) {
                continue;
            }
            TargetRestrictions restrictions = step.getTargetRestrictions();
            if (restrictions != null && !waitsForX(step, restrictions) && (!restrictions.hasCandidates(step)
                    || restrictions.getZone().contains(ZoneType.Stack)
                            && restrictions.getNumCandidates(step) == 0)) {
                return step;
            }
        }
        return null;
    }

    /**
     * Spec 0243 -- "target creature card with mana value X" where the player
     * chooses X as the cost is paid (Forge's own count, {@code Count$xPaid}):
     * before that X is 0, so Forge finds nothing and the ability was never
     * offered (Chthonian Nightmare, HELIOS One, Blighted Nightmare).
     */
    static boolean waitsForX(SpellAbility step, TargetRestrictions restrictions) {
        if (!"Count$xPaid".equals(step.getSVar("X"))) {
            return false;
        }
        for (String valid : restrictions.getValidTgts()) {
            if (valid.matches(".*(?:EQ|LE|GE|LT|GT)X\\b.*")) {
                return true;
            }
        }
        return false;
    }

    /**
     * Spec 0108, item 11 -- why: from Forge's own target prompt for the
     * step ("Select target attacking creature" says "There's no attacking
     * creature to target."); when Forge's words can't be read that way,
     * "There's nothing it can target right now." Never from Oracle text.
     */
    static String noTarget(SpellAbility step) {
        String prompt = step == null || step.getTargetRestrictions() == null
                ? null : step.getTargetRestrictions().getVTSelection();
        return noTargetWords(prompt);
    }

    static final String NOTHING_TO_TARGET = "There's nothing it can target right now.";

    /** The no-target sentence for Forge's target prompt [prompt] (words only). */
    static String noTargetWords(String prompt) {
        String lead = "Select target ";
        if (prompt == null || !prompt.startsWith(lead)) {
            return NOTHING_TO_TARGET;
        }
        String what = PlainWords.humanise(prompt.substring(lead.length()).trim());
        while (what.endsWith(".")) {
            what = what.substring(0, what.length() - 1).trim();
        }
        if (what.isEmpty() || !WORDS.matcher(what).matches()
                || what.matches("(?i)^(a|an|the|any|up|one|two|three)\\b.*")) {
            return NOTHING_TO_TARGET;
        }
        return "There's no " + what + " to target.";
    }

    /** Plain words: letters, spaces, commas, apostrophes, a hyphen inside a word. */
    private static final java.util.regex.Pattern WORDS =
            java.util.regex.Pattern.compile("[A-Za-z']+(?:-[A-Za-z']+)*(?:,?\\s+[A-Za-z']+(?:-[A-Za-z']+)*)*");

    /** A card in hand with nothing offered for it. */
    static String play(Card card, Player player) {
        if (card.isLand()) {
            int played = player.getLandsPlayedThisTurn();
            if (!player.getMaxLandPlaysInfinite() && played >= player.getMaxLandPlays()) {
                return played == 1 ? "You've already played a land this turn."
                        : played == 0 ? "You can't play lands this turn."
                        : "You've already played " + PlainWords.number(played) + " lands this turn.";
            }
            if (!player.canCastSorcery()) {
                return "Lands are played in your main phase, with nothing on the stack.";
            }
            return "It can't be played right now.";
        }
        boolean instantSpeed = card.isInstant() || card.hasKeyword(Keyword.FLASH);
        if (!instantSpeed && !player.canCastSorcery()) {
            return "Only in your main phase, with nothing on the stack.";
        }
        return "It can't be cast right now.";
    }

    /**
     * Spec 0176 (Phase 12 Standard 4 item 6, Decision 40) -- why a card on the
     * battlefield or a player is not offered as a target of [sa], for the note
     * a wrong click shows at it. Read off Forge's own facts: the static
     * ability that stops the targeting (Forge's StaticAbilityCantTarget --
     * shroud, hexproof, protection are keywords made into such abilities; a
     * card like Leyline of Sanctity is one too), else the ability's own
     * restriction. Words only: what is offered is still Forge's. Never names
     * a face-down card: it is "it", and the names said are [sa]'s own card's
     * and the static's card's as [viewer] may know them.
     */
    static String target(SpellAbility sa, forge.game.GameEntity entity, Player viewer) {
        String source = sa.getHostCard() == null ? "This"
                : ViewerSnapshot.nameFor(sa.getHostCard(), viewer.getView());
        String it = entity instanceof Player p ? (p == viewer ? "you" : p.getName()) : "it";
        forge.game.staticability.StaticAbility stops =
                forge.game.staticability.StaticAbilityCantTarget.cantTarget(entity, sa);
        if (stops != null) {
            forge.game.keyword.KeywordInterface keyword = stops.getKeyword();
            Keyword kind = keyword == null ? null : keyword.getKeyword();
            if (kind == Keyword.SHROUD) {
                return "Shroud: nothing can target " + it + ".";
            }
            if (kind == Keyword.HEXPROOF) {
                return "Hexproof: your spells and abilities can't target " + it + ".";
            }
            if (kind == Keyword.PROTECTION) {
                // Forge's keyword title reads "Protection from from black": the keyword only.
                return "Protection: " + source + " can't target " + it + ".";
            }
            Card from = stops.getHostCard();
            if (from != null && from != entity && !from.isFaceDown()) {
                return ViewerSnapshot.nameFor(from, viewer.getView()) + ": " + source + " can't target " + it + ".";
            }
            return source + " can't target " + it + " right now.";
        }
        return source + " can't target " + it + ".";
    }
}
