package net.barnflix.proxic.worker.game.pay;

import com.google.gson.JsonObject;
import forge.game.Game;
import forge.game.GameEntity;
import forge.game.ability.ApiType;
import forge.game.card.Card;
import forge.game.combat.Combat;
import forge.game.cost.Cost;
import forge.game.player.PlayerView;
import forge.game.spellability.SpellAbility;
import forge.game.staticability.StaticAbility;
import forge.game.zone.ZoneType;

import net.barnflix.proxic.worker.game.run.GameHost;
import net.barnflix.proxic.worker.game.ask.MatchController;
import net.barnflix.proxic.worker.game.report.PlainWords;
import net.barnflix.proxic.worker.game.view.ViewerSnapshot;

import java.util.ArrayList;
import java.util.List;

/**
 * Spec 0203 (Phase 12 Decisions 72 and 73) -- what a payment that no spell
 * or ability of the payer's own asks for is FOR, in the game's own facts.
 *
 * <ul>
 *   <li>An attack or block tax (Propaganda, Ghostly Prison, War Cadence):
 *   Forge pays it with an empty ability hosted by the creature
 *   ({@code CombatUtil.checkPropagandaEffects}, {@code payRequiredBlockCosts}),
 *   so nothing in the payment names the tax's source. The sources are found
 *   by Forge's own loop ({@code CombatUtil.getAttackCost} /
 *   {@code getBlockCost}: every static ability in the static-ability zones
 *   that sets a cost for this creature), never guessed (UI-005).</li>
 *   <li>Paying for an "unless" (Make Disappear's "counter target spell
 *   unless its controller pays {2}"): the asking ability's own stack words,
 *   and what not paying does, from the ability itself (its effect and its
 *   targets).</li>
 * </ul>
 *
 * No Forge patch: everything here only reads Forge's objects.
 */
public final class PayingFor {

    private PayingFor() {
    }

    /** An attack or block tax: the window's subject and the line under its title. */
    public record Tax(JsonObject about, String line) {
    }

    /** An "unless": the line under the title, and the facts added to the subject. */
    public record Unless(String line, JsonObject facts) {
    }

    /**
     * The permanents whose static abilities put a cost on [creature]
     * attacking ([blocks] false) or blocking: Forge's own getAttackCost /
     * getBlockCost loop, one card per source, in Forge's order. An effect's
     * static (War Cadence's "this turn") is named by the card that made it.
     * Exert and enlist (OptionalAttackCost, the creature's own choice) are
     * not taxes: Forge counts them only for the attackers that chose them,
     * and none is passed here.
     */
    public static List<Card> taxSources(Card creature, boolean blocks) {
        List<Card> out = new ArrayList<>();
        Game game = creature == null ? null : creature.getGame();
        if (game == null) {
            return out;
        }
        Combat combat = game.getCombat();
        GameEntity defender = combat == null ? null : combat.getDefenderByAttacker(creature);
        List<Card> blocked = combat == null || !blocks ? List.of() : combat.getAttackersBlockedBy(creature);
        for (Card card : game.getCardsIn(ZoneType.STATIC_ABILITIES_SOURCE_ZONES)) {
            for (StaticAbility st : card.getStaticAbilities()) {
                if (taxes(st, creature, blocks, defender, blocked)) {
                    Card shown = card.getEffectSource() != null ? card.getEffectSource() : card;
                    if (!out.contains(shown)) {
                        out.add(shown);
                    }
                    break;
                }
            }
        }
        return out;
    }

    private static boolean taxes(StaticAbility st, Card creature, boolean blocks, GameEntity defender,
            List<Card> blocked) {
        if (!blocks) {
            return st.getAttackCost(creature, defender, List.of()) != null;
        }
        for (Card attacker : blocked) {
            if (st.getBlockCost(creature, attacker) != null) {
                return true;
            }
        }
        return false;
    }

    /**
     * The tax's window, for the payer [viewer]: from-line the source(s)
     * ("Propaganda and Ghostly Prison"), title "Pay {2} for Grizzly Bears to
     * attack", the line "Propaganda: pay it, or pass and Grizzly Bears
     * doesn't attack.", pointing at the creature, the first source's picture
     * in its corner, every source on the battlefield lit.
     */
    public static Tax tax(Card creature, List<Card> sources, boolean blocks, PlayerView viewer) {
        String verb = blocks ? "block" : "attack";
        String name = ViewerSnapshot.nameFor(creature, viewer);
        List<String> names = new ArrayList<>();
        List<String> lit = new ArrayList<>();
        for (Card source : sources) {
            names.add(ViewerSnapshot.nameFor(source, viewer));
            if (source.isInPlay() && !source.isFaceDown()) {
                lit.add("card:" + source.getId());
            }
        }
        String from = PlainWords.and(names);
        JsonObject about = new JsonObject();
        about.addProperty("name", from);
        about.addProperty("kind", "tax");
        about.addProperty("tax", verb);
        about.addProperty("creature", name);
        about.addProperty("card", "card:" + creature.getId());
        String seen = GameHost.seenSubject(creature.getGame(), creature, ZoneType.Battlefield);
        if (seen != null && creature.isInPlay()) {
            about.addProperty("seen", seen);
        }
        if (!lit.isEmpty()) {
            about.addProperty("source", lit.get(0));
            about.addProperty("sources", String.join("\n", lit));
        }
        about.addProperty("pay", "for " + name + " to " + verb);
        String line = from + ": pay it, or pass and " + name + " doesn't " + verb + ".";
        return new Tax(about, line);
    }

    /**
     * Paying for [sa]'s "unless" ([cost], all mana), for the payer [viewer]:
     * the asking ability's sentence ("Make Disappear: counter Giant Growth
     * unless its controller pays {2}."), what the payment protects (the
     * title's "for Giant Growth"), and what passing does ("Giant Growth is
     * countered."). `cancel` "decline": the Esc button is "Don't pay".
     */
    public static Unless unless(SpellAbility sa, Cost cost, PlayerView viewer) {
        Card host = sa.getHostCard();
        String hostName = host == null ? "It" : ViewerSnapshot.nameFor(host, viewer);
        String param = sa.getParamOrDefault("UnlessCost", "").trim();
        String mana = cost.getCostMana() == null ? null : cost.getCostMana().getMana().getSimpleString();
        // What resolves (the stack's words, its targets named: "Counter Giant
        // Growth unless its controller pays {2}."; "Bob draws a card.").
        String desc = words(sa.getStackDescription(), host, param, mana);
        // The sentence asking: the stack's words when they say "unless", else
        // the card's own (a trigger's "you may draw a card unless that player
        // pays {1}" resolves as "Bob draws a card.").
        String asks = desc;
        if (!asks.contains(" unless ")) {
            forge.game.trigger.Trigger trigger = sa.getRootAbility() == null ? null : sa.getRootAbility().getTrigger();
            for (String other : new String[] {sa.getParam("SpellDescription"),
                    trigger == null ? null : trigger.getParam("TriggerDescription")}) {
                String said = words(other, host, param, mana);
                if (said.contains(" unless ")) {
                    asks = said;
                    break;
                }
            }
        }
        String does = PlainWords.effectWords(asks, hostName);
        if (!does.isEmpty() && !does.endsWith(".")) {
            does += ".";
        }
        String line = does.isEmpty() ? null : hostName + ": " + PlainWords.lower(does);

        JsonObject facts = new JsonObject();
        facts.addProperty("cancel", "decline");
        String protects = null;
        String decline;
        if (sa.hasParam("UnlessSwitched")) {
            // Paying is what makes it happen: passing changes nothing.
            decline = "Nothing happens.";
        } else if (sa.getApi() == ApiType.Counter && sa.getTargets() != null
                && sa.getTargets().getTargetSpells().iterator().hasNext()) {
            List<String> countered = new ArrayList<>();
            for (SpellAbility target : sa.getTargets().getTargetSpells()) {
                Card card = target.getHostCard();
                String n = card == null ? "it" : ViewerSnapshot.nameFor(card, viewer);
                countered.add(target.isAbility() ? n + "'s ability" : n);
            }
            protects = PlainWords.and(countered);
            decline = protects + (countered.size() == 1 ? " is" : " are") + " countered.";
        } else if (sa.getApi() == ApiType.Sacrifice && host != null
                && "Self".equals(sa.getParamOrDefault("Defined", "Self"))
                && !sa.hasParam("SacValid")) {
            protects = hostName;
            decline = hostName + " is sacrificed.";
        } else {
            // What resolves when nobody pays: the stack's words before "unless".
            int cut = desc.indexOf(" unless ");
            String effect = (cut > 0 ? desc.substring(0, cut) : desc).trim();
            if (effect.endsWith(".")) {
                effect = effect.substring(0, effect.length() - 1).trim();
            }
            decline = effect.isEmpty() ? null
                    : hostName + ": " + PlainWords.lower(PlainWords.effectWords(effect, hostName)) + ".";
        }
        if (protects != null) {
            facts.addProperty("unless", protects);
        }
        if (decline != null) {
            facts.addProperty("decline", decline);
        }
        return new Unless(line, facts);
    }

    /**
     * A sentence of [host]'s ready to show: no card numbers, no "(Targeting:
     * ...)" note, no "Make Disappear - " lead (Forge's stack words name the
     * card first), the amount asked for the script's word for it ("{X}").
     */
    private static String words(String text, Card host, String param, String mana) {
        if (text == null) {
            return "";
        }
        String s = PlainWords.stackText(MatchController.withoutCardNumbers(text)).trim();
        if (host != null && s.startsWith(host.getName() + " - ")) {
            s = s.substring(host.getName().length() + 3).trim();
        }
        if (mana != null && !param.isEmpty()) {
            s = s.replace("{" + param + "}", mana);
        }
        return s;
    }
}
