package net.barnflix.proxic.worker.game.report;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;

import forge.game.card.Card;
import forge.game.player.Player;
import forge.game.player.PlayerView;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * The play log's lines about spells, abilities and lands.
 */
final class CastLines {

    private final PlayLog log;

    CastLines(PlayLog log) {
        this.log = log;
    }

    void looked(PlayerView who, String words) {
        int seat = log.seat(who);
        PlayLog.Fact fact = log.fact("other");
        fact.phrase = (s, items) -> {
            JsonArray out = new JsonArray();
            out.add(PlayLog.player(seat));
            PlayLog.text(out, words);
            return out;
        };
        log.add(fact);
    }

    void landPlayed(forge.game.event.GameEventLandPlayed played) {
        Card land = log.find(played.land());
        int id = played.land().getId();
        // Forge moves the land, then says it was played: the move's line goes.
        for (int i = log.pending.size() - 1; i >= 0 && i >= log.pending.size() - 4; i--) {
            if (("move:hand-battlefield:" + id).equals(log.pending.get(i).key)) {
                log.pending.remove(i);
                break;
            }
        }
        log.landsPlayed.add(id);
        int who = log.seat(played.player());
        PlayLog.Fact fact = log.fact("land");
        log.addCard(fact, land, played.land());
        log.remember(land, played.land());
        fact.phrase = (s, items) -> {
            JsonArray out = new JsonArray();
            out.add(PlayLog.player(who));
            PlayLog.text(out, " played ");
            PlayLog.part(out, items.isEmpty() ? null : items.get(0), "a land");
            return out;
        };
        log.add(fact);
    }

    void cast(forge.game.event.GameEventSpellAbilityCast cast) {
        forge.game.spellability.SpellAbilityStackInstance instance = null;
        int wanted = cast.si() == null ? -1 : cast.si().getId();
        for (forge.game.spellability.SpellAbilityStackInstance each : log.game.getStack()) {
            if (each.getId() == wanted) {
                instance = each;
            }
        }
        if (instance == null) {
            return;
        }
        Card source = instance.getSourceCard();
        int by = log.seat(instance.getActivatingPlayer());
        String kind = instance.isSpell() ? "spell" : instance.isTrigger() ? "trigger" : "ability";
        boolean down = source != null && source.isFaceDown();
        // Spec 0079 -- a copy of a spell is put on the stack, never cast
        // (Forge fires its cast event for every stack add, MagicStack#add).
        boolean copied = instance.isSpell() && source != null && source.isCopiedSpell();
        PlayLog.Fact fact = log.fact(kind);
        // Item 0: the source; then each target (a card, a player, a spell).
        if (source != null) {
            log.addCard(fact, source, null);
            log.remember(source, null);
        } else {
            log.addHidden(fact);
        }
        List<Integer> owners = new ArrayList<>();
        owners.add(by);
        Set<Integer> named = new HashSet<>();
        for (forge.game.spellability.SpellAbility part = instance.getSpellAbility(); part != null;
                part = part.getSubAbility()) {
            forge.game.spellability.TargetChoices chosen = part.getTargets();
            if (chosen == null) {
                continue;
            }
            for (Card card : chosen.getTargetCards()) {
                if (!named.add(card.getId())) {
                    continue;
                }
                log.addCard(fact, card, null);
                owners.add(log.seat(card.getController()));
            }
            for (Player target : chosen.getTargetPlayers()) {
                log.addPlayer(fact, log.seat(target));
                owners.add(-1);
            }
            for (forge.game.spellability.SpellAbility spell : chosen.getTargetSpells()) {
                Card host = spell.getHostCard();
                if (host != null && named.add(host.getId())) {
                    log.addCard(fact, host, null);
                    owners.add(log.seat(host.getController()));
                }
            }
        }
        String hiddenSource = down ? (instance.isSpell() ? "a face-down spell" : "a face-down creature")
                : instance.isSpell() ? "a spell" : "a card";
        fact.phrase = (s, items) -> {
            JsonArray out = new JsonArray();
            JsonElement src = items.isEmpty() ? null : items.get(0);
            if ("trigger".equals(kind)) {
                PlayLog.part(out, src, hiddenSource);
                PlayLog.text(out, "'s ability triggered");
            } else {
                out.add(PlayLog.player(by));
                PlayLog.text(out, copied ? " copied " : "spell".equals(kind) ? " cast " : " activated ");
                PlayLog.part(out, src, hiddenSource);
                if (!"spell".equals(kind)) {
                    PlayLog.text(out, "'s ability");
                }
            }
            if (items.size() > 1) {
                PlayLog.text(out, " targeting ");
                for (int i = 1; i < items.size(); i++) {
                    if (i > 1) {
                        PlayLog.text(out, i == items.size() - 1 ? " and " : ", ");
                    }
                    JsonElement target = items.get(i);
                    int whose = i < owners.size() ? owners.get(i) : -1;
                    boolean player = target != null && target.isJsonObject() && target.getAsJsonObject().has("player");
                    if (!player && whose > 0 && whose != by) {
                        out.add(PlayLog.player(whose));
                        PlayLog.text(out, "'s ");
                    }
                    PlayLog.part(out, target, "a card");
                }
            }
            return out;
        };
        log.add(fact);
    }

    /**
     * Spec 0079 -- the spell resolving did nothing: its targets were gone
     * (Forge's hasFizzled). "Alice's Lightning Bolt did nothing: its target
     * was gone", the same sentence as the report window. Not a bestowed or
     * mutating spell (Forge resolves those as creature spells).
     */
    void fizzled(forge.game.event.GameEventSpellResolved resolved) {
        forge.game.spellability.SpellAbility sa = Copies.resolved(log.game, resolved);
        Card source = sa == null ? null : sa.getHostCard();
        if (source == null || !sa.isSpell() || sa.isBestow() || sa.isMutate()) {
            return;
        }
        int by = log.seat(sa.getActivatingPlayer());
        boolean copy = source.isCopiedSpell();
        boolean down = source.isFaceDown();
        PlayLog.Fact fact = log.fact("death");
        log.addCard(fact, source, null);
        // Spec 0113 (W1-172) -- the report window's reason: one target or
        // many, gone or no longer allowed (ActionReports#fizzleWhy).
        int aimed = 0;
        boolean gone = true;
        for (forge.game.spellability.SpellAbility part = sa; part != null; part = part.getSubAbility()) {
            if (part.getTargets() == null) {
                continue;
            }
            aimed += part.getTargets().size();
            for (Card target : part.getTargets().getTargetCards()) {
                Card now = log.game.findById(target.getId());
                gone &= now == null || now.getZone() == null || !now.equalsWithGameTimestamp(target);
            }
            if (part.getTargets().getTargetPlayers().iterator().hasNext()) {
                gone = false;
            }
        }
        String why = ReportWords.fizzleWhy(gone || aimed == 0, aimed > 1);
        fact.phrase = (s, items) -> {
            JsonArray out = new JsonArray();
            out.add(PlayLog.player(by));
            PlayLog.text(out, copy ? "'s copy of " : "'s ");
            PlayLog.part(out, items.isEmpty() ? null : items.get(0), down ? "face-down spell" : "spell");
            PlayLog.text(out, " did nothing: " + why);
            return out;
        };
        log.add(fact);
    }

    /**
     * Spec 0113 (0109 note) -- a spell or ability that gained control of a
     * permanent (Act of Treason): its own line, "Bob gains control of your
     * Grizzly Bears until the end of the turn.", once it has resolved and the
     * permanent is the new controller's.
     */
    void controlGained(forge.game.event.GameEventSpellResolved resolved) {
        forge.game.spellability.SpellAbility sa = Copies.resolved(log.game, resolved);
        for (forge.game.spellability.SpellAbility part = sa; part != null; part = part.getSubAbility()) {
            if (part.getApi() != forge.game.ability.ApiType.GainControl || part.getTargets() == null) {
                continue;
            }
            for (Card target : part.getTargets().getTargetCards()) {
                Card now = log.game.findById(target.getId());
                if (now == null || !now.isInZone(forge.game.zone.ZoneType.Battlefield) || now.getOwner() == null
                        || now.getController() == null || now.getController() == now.getOwner()) {
                    continue;
                }
                int gainer = log.seat(now.getController());
                int owner = log.seat(now.getOwner());
                String until = controlUntil(part.getParam("LoseControl"));
                PlayLog.Fact fact = log.fact("move");
                log.addCard(fact, now, null);
                fact.phrase = (s, items) -> {
                    JsonArray out = new JsonArray();
                    out.add(PlayLog.player(gainer));
                    PlayLog.text(out, " gains control of ");
                    out.add(PlayLog.player(owner));
                    PlayLog.text(out, "'s ");
                    PlayLog.part(out, items.isEmpty() ? null : items.get(0), "a card");
                    PlayLog.text(out, until);
                    return out;
                };
                log.add(fact);
            }
        }
    }

    /** Spec 0113 -- how long a control change lasts, as Forge's LoseControl param says: " until the end of the turn". */
    static String controlUntil(String loseControl) {
        if (loseControl != null && java.util.Arrays.asList(loseControl.split(",")).contains("EOT")) {
            return " until the end of the turn";
        }
        return "";
    }
}
