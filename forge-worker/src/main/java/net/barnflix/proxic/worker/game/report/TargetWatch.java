package net.barnflix.proxic.worker.game.report;

import forge.game.ability.ApiType;
import forge.game.card.Card;
import forge.game.spellability.SpellAbility;
import forge.game.zone.ZoneType;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * What was aimed at what: changed targets, countered abilities, spells that did nothing.
 */
public final class TargetWatch {

    private final ActionReports reports;

    TargetWatch(ActionReports reports) {
        this.reports = reports;
    }

    /**
     * Every stack entry's targets as last seen: when
     * something is put on the stack and after each resolution, so never in
     * the middle of the change-targets effect that moves them.
     */
    final java.util.Map<SpellAbility, List<Object>> aimedAt = new java.util.IdentityHashMap<>();

    void noteTargets() {
        aimedAt.clear();
        for (forge.game.spellability.SpellAbilityStackInstance each : reports.game.getStack()) {
            SpellAbility sa = each.getSpellAbility();
            if (sa != null) {
                aimedAt.put(sa, targetsNow(sa));
            }
        }
    }

    /** What [sa] aims at, through its sub-abilities: cards, players, spells, once each, in order. */
    static List<Object> targetsNow(SpellAbility sa) {
        List<Object> out = new ArrayList<>();
        for (SpellAbility part = sa; part != null; part = part.getSubAbility()) {
            if (part.getTargets() == null) {
                continue;
            }
            for (Object each : part.getTargets()) {
                if (!out.contains(each)) {
                    out.add(each);
                }
            }
        }
        return out;
    }

    /**
     * [by] resolved; when it is a change-targets effect
     * (Forge's ApiType.ChangeTargets), each stack entry whose targets now
     * differ from before is told to its controller: "Bob changed your
     * Lightning Bolt's target to Spellskite.", with the spell and its new
     * target as pictures. The one who changed it is not told (tells).
     */
    void retargeted(SpellAbility by) {
        if (by == null || by.getActivatingPlayer() == null || by.getHostCard() == null) {
            return;
        }
        boolean changes = false;
        for (SpellAbility part = by; part != null; part = part.getSubAbility()) {
            changes |= part.getApi() == ApiType.ChangeTargets;
        }
        if (!changes) {
            return;
        }
        for (forge.game.spellability.SpellAbilityStackInstance each : reports.game.getStack()) {
            SpellAbility sa = each.getSpellAbility();
            List<Object> before = sa == null || sa == by ? null : aimedAt.get(sa);
            if (before == null || sa.getHostCard() == null || sa.getActivatingPlayer() == null) {
                continue;
            }
            List<Object> now = targetsNow(sa);
            if (now.equals(before)) {
                continue;
            }
            Object fresh = now.stream().filter(o -> !before.contains(o)).findFirst().orElse(null);
            if (fresh == null) {
                continue;
            }
            Card spell = sa.getHostCard();
            List<ActionReports.Move> shown = new ArrayList<>();
            shown.add(new ActionReports.Move(spell.getId(), spell.getOwner(), ZoneType.Stack, ZoneType.Stack, spell.isFaceDown()));
            if (fresh instanceof Card card && card.getZone() != null) {
                ZoneType zone = card.getZone().getZoneType();
                shown.add(new ActionReports.Move(card.getId(), card.getOwner(), zone, zone, card.isFaceDown()));
            }
            ActionReports.Report report = new ActionReports.Report(reports.keys.incrementAndGet(), by.getActivatingPlayer(), by.getHostCard().getName(),
                    ActionReports.Kind.RETARGET, sa.getActivatingPlayer(), shown.size(), shown, new java.util.HashMap<>(), false,
                    -1, 0);
            report.chooser = by.getActivatingPlayer();
            report.retargeted = spell.isFaceDown() ? "face-down spell" : spell.getName();
            report.newTarget = fresh;
            for (ActionReports.Move move : shown) {
                Card card = reports.game.findById(move.cardId());
                if (card != null) {
                    report.cards.put(card.getId(), card);
                }
            }
            reports.tell(report);
        }
    }

    /**
     * [ability] (on the stack) was countered while
     * [by] resolved: a COUNTER_ABILITY report, the ability's source card as
     * its picture (where it is now), told to the ability's controller.
     */
    public void abilityCountered(SpellAbility ability, SpellAbility by) {
        if (ability == null || by == null || ability.getHostCard() == null || ability.getActivatingPlayer() == null
                || by.getActivatingPlayer() == null || by.getHostCard() == null) {
            return;
        }
        Card source = reports.game.findById(ability.getHostCard().getId());
        Card card = source != null ? source : ability.getHostCard();
        ZoneType zone = card.getZone() == null ? ZoneType.Battlefield : card.getZone().getZoneType();
        List<ActionReports.Move> shown = new ArrayList<>();
        shown.add(new ActionReports.Move(card.getId(), card.getOwner(), zone, zone, card.isFaceDown()));
        Card spell = by.getHostCard();
        ActionReports.Report report = new ActionReports.Report(reports.keys.incrementAndGet(), by.getActivatingPlayer(),
                spell.isFaceDown() ? "a face-down card" : spell.getName(), ActionReports.Kind.COUNTER_ABILITY,
                ability.getActivatingPlayer(), shown.size(), shown, new java.util.HashMap<>(), false, -1, 0);
        report.chooser = by.getActivatingPlayer();
        report.retargeted = card.isFaceDown() ? "a face-down card" : card.getName();
        report.cards.put(card.getId(), card);
        reports.tell(report);
    }

    /**
     * What each spell on the stack aims at, kept from before it
     * resolves: Forge drops a target that is gone from the spell's own list
     * as it checks whether it fizzled (MagicStack#hasFizzled), before it says
     * so. Read as each spell is put on the stack and as cards move (the game
     * thread only).
     */
    private record Aim(Card card, boolean faceDown) {}

    private final java.util.Map<SpellAbility, List<Aim>> aims = new java.util.IdentityHashMap<>();

    /** The reason half of "did nothing: its target was gone", for the play log too; null when its targets are not kept. */
    public String whyFizzled(SpellAbility sa) {
        List<Aim> aimed = aims.get(sa);
        if (aimed == null) {
            return null;
        }
        return ReportWords.fizzleWhy(aimed.isEmpty() || aimed.stream().allMatch(this::left), aimed.size() > 1);
    }

    private boolean left(Aim aim) {
        Card now = reports.game.findById(aim.card().getId());
        return now == null || now.getZone() == null || !now.equalsWithGameTimestamp(aim.card());
    }

    void noteAims() {
        java.util.Set<SpellAbility> now = java.util.Collections.newSetFromMap(new java.util.IdentityHashMap<>());
        for (forge.game.spellability.SpellAbilityStackInstance each : reports.game.getStack()) {
            SpellAbility sa = each.getSpellAbility();
            if (sa == null || !each.isSpell()) {
                continue;
            }
            now.add(sa);
            List<Aim> list = new ArrayList<>();
            for (SpellAbility part = sa; part != null; part = part.getSubAbility()) {
                if (part.getTargets() == null) {
                    continue;
                }
                for (Card card : part.getTargets().getTargetCards()) {
                    if (list.stream().noneMatch(a -> a.card().getId() == card.getId())) {
                        list.add(new Aim(card, card.isFaceDown()));
                    }
                }
            }
            if (!list.isEmpty() || !aims.containsKey(sa)) {
                aims.put(sa, list);
            }
        }
        aims.keySet().retainAll(now);
    }

    /**
     * The spell resolving did nothing: every target it had was
     * gone or no longer allowed (Forge's hasFizzled). A report for both
     * players: the spell, and each card it aimed at that the reader may
     * still see. Not a bestowed or mutating spell, which Forge resolves as a
     * creature spell instead. True when the report was made.
     */
    boolean fizzled(forge.game.event.GameEventSpellResolved resolved) {
        try {
            // The spell Forge names as resolved, still on the stack when it
            // says so (MagicStack#resolveStack) -- not `resolving`, which the
            // last spell's own move off the stack can leave pointing at that
            // spell, and not the top of the stack.
            SpellAbility sa = Copies.resolved(reports.game, resolved);
            if (sa == null || !sa.isSpell() || sa.isBestow() || sa.isMutate() || sa.getHostCard() == null
                    || sa.getActivatingPlayer() == null) {
                return false;
            }
            Card host = sa.getHostCard();
            List<Aim> aimed = aims.getOrDefault(sa, List.of());
            List<ActionReports.Move> shown = new ArrayList<>();
            shown.add(new ActionReports.Move(host.getId(), host.getOwner(), ZoneType.Stack, ZoneType.Graveyard, host.isFaceDown()));
            boolean gone = !aimed.isEmpty();
            for (Aim aim : aimed) {
                Card now = reports.game.findById(aim.card().getId());
                boolean left = left(aim);
                gone &= left;
                if (left && now != null && now.getZone() != null) {
                    shown.add(new ActionReports.Move(now.getId(), now.getOwner(), ZoneType.Battlefield, now.getZone().getZoneType(),
                            aim.faceDown()));
                }
            }
            String source = host.isFaceDown() ? "a face-down card" : host.getName();
            ActionReports.Report report = new ActionReports.Report(reports.keys.incrementAndGet(), sa.getActivatingPlayer(), source, ActionReports.Kind.FIZZLE,
                    sa.getActivatingPlayer(), shown.size(), shown, new java.util.HashMap<>(), false, -1, 0);
            report.chooser = sa.getActivatingPlayer();
            report.copy = host.isCopiedSpell();
            report.gone = gone || aimed.isEmpty();
            report.cards.put(host.getId(), host);
            for (Aim aim : aimed) {
                report.cards.put(aim.card().getId(), aim.card());
            }
            reports.tell(report);
            return true;
        } finally {
            reports.reset();
        }
    }
}
