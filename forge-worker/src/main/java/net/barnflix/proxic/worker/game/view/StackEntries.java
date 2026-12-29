package net.barnflix.proxic.worker.game.view;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;

import forge.game.Game;
import forge.game.card.Card;
import forge.game.player.Player;
import forge.game.player.PlayerView;
import forge.game.zone.ZoneType;

import net.barnflix.proxic.worker.game.report.Copies;
import net.barnflix.proxic.worker.game.report.PlainWords;

import java.util.Map;

/**
 * The stack as it is sent: each entry, its targets, a copy on its way.
 */
final class StackEntries {

    private StackEntries() {
    }

    /**
     * One copy on its way onto the stack, as a stack entry would
     * say it: id "copying:N" (its spell ability's id; its stack entry's id is
     * Forge's to give when it arrives), its card (`source`: a spell copy's
     * own card, an ability copy's host), `copy` and `copyOf` (the stack
     * entry it copies), the batch (`group`), its targets as they stand
     * (none while they are being chosen), and `aiming` while it is asked.
     */
    static JsonObject copyingEntry(Game game, forge.game.spellability.SpellAbility sa, Copies copies,
                                   PlayerView viewing, Map<Player, Integer> seatOf) {
        JsonObject entry = new JsonObject();
        entry.addProperty("id", "copying:" + sa.getId());
        Card source = sa.getHostCard();
        boolean hidden = source != null && source.isFaceDown()
                && !(source.getView().canBeShownTo(viewing) && source.getView().canFaceDownBeShownTo(viewing));
        if (source != null) {
            entry.addProperty("source", "card:" + source.getId());
            entry.addProperty("name", CardNames.nameFor(source, viewing));
            // A card half's whole card, for its picture.
            if (!source.isFaceDown()) {
                CardNames.halfOf(entry, source);
            }
            entry.addProperty("owner", seatOf.getOrDefault(source.getOwner(), 0));
            if (sa.isSpell()) {
                forge.card.mana.ManaCost printed = source.getManaCost();
                if (printed != null && !printed.isNoCost()) {
                    entry.addProperty("manaCost", printed.toString());
                }
                Player artOwner = copies.artOwner(game, source);
                if (artOwner != null && !hidden) {
                    entry.addProperty("artOwner", seatOf.getOrDefault(artOwner, 0));
                }
                // A copy carries the choices it copied.
                SpellChoices.mark(entry, game, sa, hidden);
            }
        }
        Player by = sa.getActivatingPlayer();
        entry.addProperty("controller", by == null ? 0 : seatOf.getOrDefault(by, 0));
        entry.addProperty("kind", sa.isSpell() ? "spell" : sa.isTrigger() ? "trigger" : "ability");
        String said = sa.getStackDescription();
        entry.addProperty("description", hidden ? "Face-down spell" : PlainWords.humanise(PlainWords.stackDescription(PlainWords.stackText(
                said == null || said.isBlank() ? String.valueOf(sa) : said),
                sa.getHostCard() == null ? null : sa.getHostCard().getName())));
        entry.addProperty("copy", true);
        forge.game.spellability.SpellAbilityStackInstance of = Copies.originalEntry(game, sa);
        if (of != null) {
            entry.addProperty("copyOf", "stack:" + of.getId());
        }
        String group = copies.groupOf(sa);
        if (group != null) {
            entry.addProperty("group", group);
        }
        entry.add("targets", targetsOf(game, sa, seatOf));
        if (copies.isAiming(sa)) {
            entry.addProperty("aiming", true);
        }
        return entry;
    }

    /** Everything a spell or ability targets, through its sub-abilities:
     *  {object: "card:N"}, {object: "stack:N"} or {player: seat}. */
    static JsonArray targetsOf(Game game, forge.game.spellability.SpellAbility sa,
                               Map<Player, Integer> seatOf) {
        JsonArray out = new JsonArray();
        java.util.Set<String> seen = new java.util.HashSet<>();
        for (forge.game.spellability.SpellAbility part = sa; part != null; part = part.getSubAbility()) {
            forge.game.spellability.TargetChoices chosen = part.getTargets();
            if (chosen == null) {
                continue;
            }
            // The share of divided damage the caster
            // chose for each target (Arc Lightning's 2 and 1): Forge's own
            // TargetChoices#getDividedValue, only where the caster divides
            // it (DividedAsYouChoose; Fireball's even split has none).
            boolean divided = part.isDividedAsYouChoose();
            for (Card card : chosen.getTargetCards()) {
                // "Counter target spell" targets the CARD on the stack
                // (Forge's own model): name the stack entry it is, or the
                // line would point at a card id no board can find. Found
                // by check-board-data.py (Counterspell on a Bolt).
                forge.game.spellability.SpellAbilityStackInstance onStack = card.isInZone(ZoneType.Stack)
                        ? stackEntryOf(game, card) : null;
                JsonObject t = add(out, seen, "object", onStack != null ? "stack:" + onStack.getId() : "card:" + card.getId());
                amount(t, divided ? chosen.getDividedValue(card) : null);
            }
            for (Player player : chosen.getTargetPlayers()) {
                JsonObject t = new JsonObject();
                int seat = seatOf.getOrDefault(player, 0);
                if (seen.add("player:" + seat)) {
                    t.addProperty("player", seat);
                    amount(t, divided ? chosen.getDividedValue(player) : null);
                    out.add(t);
                }
            }
            for (forge.game.spellability.SpellAbility spell : chosen.getTargetSpells()) {
                forge.game.spellability.SpellAbilityStackInstance target =
                        game.getStack().getInstanceMatchingSpellAbilityID(spell);
                if (target != null) {
                    add(out, seen, "object", "stack:" + target.getId());
                }
            }
        }
        return out;
    }

    /** The stack entry a card on the stack is the source of (a spell). */
    private static forge.game.spellability.SpellAbilityStackInstance stackEntryOf(Game game, Card card) {
        for (forge.game.spellability.SpellAbilityStackInstance instance : game.getStack()) {
            if (instance.isSpell() && instance.getSourceCard() == card) {
                return instance;
            }
        }
        return null;
    }

    /** Adds one target, once; the new entry, or null when it was already there (it keeps its first amount). */
    private static JsonObject add(JsonArray out, java.util.Set<String> seen, String key, String id) {
        if (seen.add(id)) {
            JsonObject t = new JsonObject();
            t.addProperty(key, id);
            out.add(t);
            return t;
        }
        return null;
    }

    /** A target's share of divided damage, when there is one. */
    private static void amount(JsonObject target, Integer amount) {
        if (target != null && amount != null) {
            target.addProperty("amount", amount);
        }
    }
}
