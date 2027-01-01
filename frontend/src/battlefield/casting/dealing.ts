// The owner's choice ("a: orange damage gem"): damage dealt by clicking. Combat damage among blockers (and, with
// trample, the player) and damage divided as you choose (Arc Lightning):
// the window points at the attacker or the spell and says "Assign 3 damage"
// / "Divide 3 damage" with what is left; each click on a blocker, a target
// or the player's life adds 1, shown as an orange damage gem with the
// number; the − on a gem takes one back; Start over clears; Done lights only
// when everything is assigned. The game still checks the split (and keeps
// asking if it refuses). Pure, so the rules can be tested without a board;
// the answers are the trays' own (cardPlans.ts damageSteps / divideSteps).

import { attackedSeat } from "./attackedSeat";
import type { Snapshot } from "../../match/board";
import type { Decision } from "../../match/decision";
import { DAMAGE_TO_PLAYER, damageSteps, divideSteps, type PlanStep } from "./cardPlans";

/** One thing that can take a point: a blocker, a target, or the player. */
interface DealTarget {
  /** The board's id: "card:N", or "player:N" (a life total). */
  id: string;
  /** Points it needs to be destroyed (combat: lethal; divide: null for a player). */
  needs: number | null;
}

export interface Dealing {
  kind: "damage" | "divide";
  /** The question's kind, for its answers. */
  decisionKind: string;
  /** Points to give out. */
  total: number;
  /** "damage", "counters" or "" (divide's `what`). */
  what: string;
  /** The card the window points at in combat (the attacker), or null (the spell). */
  attacker: string | null;
  targets: DealTarget[];
  /** Combat: what is attacked ("player:N", or "card:N") when it may take any (trample / divides). */
  player: string | null;
  /** [player] is the planeswalker or battle attacked, by this name. */
  past?: string;
  trample: boolean;
  divides: boolean;
}

/** "5 damage so far" -- a share the game already has (a plan stopped part way). */
function soFar(label: string | null | undefined): number {
  const m = /(\d+) (?:damage )?so far/.exec(label ?? "");
  return m ? Number(m[1]) : 0;
}

/**
 * The question as clicks to deal, or null: combat damage among blockers, or
 * a divided split from its first share (as the trays were, cardPlans `trayOf`).
 */
export function dealingOf(decision: Decision | null | undefined, board: Snapshot): Dealing | null {
  if (!decision) return null;
  const arrange = decision.arrange;
  if (decision.kind === "assignCombatDamage" && arrange?.damage) {
    const fight = arrange.damage;
    // Asked again part way: only what is left to give.
    const given = fight.blockers.map((b) =>
      soFar(decision.options.find((o) => o.objectId === b.card)?.label),
    );
    const givenPlayer = soFar(decision.options.find((o) => o.actionId === DAMAGE_TO_PLAYER)?.label);
    const total = fight.damage - given.reduce((a, b) => a + b, 0) - givenPlayer;
    // The attacker's opponent, whoever divides (Defensive Formation: the defender does).
    const attackerSeat = board.battlefield.find((c) => c.id === fight.attacker)?.seat ?? board.seat;
    const defender =
      attackedSeat(board, fight.attacker) ??
      board.players.find((p) => p.seat !== attackerSeat)?.seat;
    // What is past the blockers goes to what it attacks: a
    // planeswalker or battle, not its player (CR 702.19b). One that tramples over
    // planeswalkers has it among its targets, and the player after it.
    const attacked = board.combat?.attackers.find((a) => a.id === fight.attacker)?.target;
    const walker =
      attacked && "object" in attacked && !fight.blockers.some((b) => b.card === attacked.object)
        ? board.battlefield.find((c) => c.id === attacked.object)
        : undefined;
    return {
      kind: "damage",
      decisionKind: decision.kind,
      total,
      what: "damage",
      attacker: fight.attacker,
      targets: fight.blockers.map((b, i) => ({
        id: b.card,
        needs: Math.max(0, b.lethal - given[i]!),
      })),
      player: !(fight.trample || fight.divides)
        ? null
        : (walker?.id ?? (defender === undefined ? null : `player:${defender}`)),
      ...(walker ? { past: walker.name } : {}),
      trample: fight.trample,
      divides: fight.divides,
    };
  }
  if (decision.kind === "divideAsYouChoose" && arrange?.divide?.at === 0) {
    const split = arrange.divide;
    return {
      kind: "divide",
      decisionKind: decision.kind,
      total: split.total,
      what: split.what === "damage" || split.what === "counters" ? split.what : "",
      attacker: null,
      targets: split.targets
        .filter((t): t is { object: string; lethal: number | null } => t.object !== null)
        .map((t) => ({ id: t.object, needs: t.lethal })),
      player: null,
      trample: false,
      divides: false,
    };
  }
  return null;
}

/** Every id a click may give a point to. */
export function dealIds(d: Dealing): Set<string> {
  return new Set([...d.targets.map((t) => t.id), ...(d.player ? [d.player] : [])]);
}

/** Points per id, from the clicks in order. */
export function dealtCounts(clicks: readonly string[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const id of clicks) out.set(id, (out.get(id) ?? 0) + 1);
  return out;
}

/** The clicks a deal starts with: a divided split gives each target its 1 (CR 601.2d). */
export function dealStart(d: Dealing): string[] {
  return d.kind === "divide" && d.targets.length <= d.total ? d.targets.map((t) => t.id) : [];
}

/** Points still to give. */
export function dealLeft(d: Dealing, clicks: readonly string[]): number {
  return d.total - clicks.length;
}

/**
 * A click on [id]: one more point there, while any is left (once all are
 * assigned, further clicks do nothing).
 */
export function dealClick(d: Dealing, clicks: readonly string[], id: string): string[] {
  if (!dealIds(d).has(id) || dealLeft(d, clicks) <= 0) return [...clicks];
  return [...clicks, id];
}

/** The − on a gem: one point taken back from [id] (its last), never the 1 it starts with. */
export function dealTakeBack(d: Dealing, clicks: readonly string[], id: string): string[] {
  const at = clicks.lastIndexOf(id);
  return at < dealStart(d).length ? [...clicks] : [...clicks.slice(0, at), ...clicks.slice(at + 1)];
}

/**
 * Why Done is not lit yet with nothing left (null: it is, or points are
 * left): the player takes trample damage only once every blocker has
 * enough to be destroyed (CR 702.19c); a divided split gives each target
 * at least 1 (CR 601.2d). The game checks the rest.
 */
export function dealWhy(d: Dealing, clicks: readonly string[]): string | null {
  if (dealLeft(d, clicks) !== 0) return null;
  const counts = dealtCounts(clicks);
  if (d.kind === "divide") {
    return d.targets.every((t) => (counts.get(t.id) ?? 0) >= 1)
      ? null
      : "Each target gets at least 1.";
  }
  const toPlayer = d.player ? (counts.get(d.player) ?? 0) : 0;
  if (toPlayer === 0 || d.divides) return null;
  return d.targets.every((t) => (counts.get(t.id) ?? 0) >= (t.needs ?? 0))
    ? null
    : `Trample: each blocker needs enough to be destroyed before ${d.past ?? "the player"} gets any.`;
}

/** Done lights: everything assigned, and nothing the rules forbid outright. */
export function dealReady(d: Dealing, clicks: readonly string[]): boolean {
  return dealLeft(d, clicks) === 0 && dealWhy(d, clicks) === null;
}

/** The game's questions, answered from the clicks (the trays' answers). */
export function dealSteps(d: Dealing, clicks: readonly string[]): PlanStep[] {
  const counts = dealtCounts(clicks);
  if (d.kind === "divide") {
    return divideSteps(
      d.decisionKind,
      d.total,
      d.targets.map((t) => counts.get(t.id) ?? 0),
    );
  }
  return damageSteps(
    d.decisionKind,
    d.targets.map((t) => t.id),
    {
      blockers: d.targets.map((t) => counts.get(t.id) ?? 0),
      player: d.player ? (counts.get(d.player) ?? 0) : 0,
    },
  );
}

/** The window's title: "Assign 3 damage", "Divide 3 damage", "Divide 4 counters". */
export function dealTitle(d: Dealing): string {
  if (d.kind === "damage") return `Assign ${d.total} damage`;
  return `Divide ${d.total}${d.what ? ` ${d.what}` : ""}`;
}

/** The window's line: what to click, then how much is left. */
export function dealLine(d: Dealing, clicks: readonly string[]): string {
  const left = dealLeft(d, clicks);
  if (left === 0) return `All ${d.total} assigned.`;
  const unit = d.what === "counters" ? "1 counter" : d.what === "damage" ? "1 damage" : "1";
  if (d.kind === "divide" && clicks.length > 0 && clicks.length === dealStart(d).length)
    return `Each target has 1. Choose a target to give it ${left === 1 ? "the last 1" : `1 more. ${left} left`}.`;
  const lead =
    clicks.length > 0
      ? ""
      : d.kind === "damage"
        ? d.player
          ? `Choose a blocker or ${d.past ?? "the player"} to give it ${unit}. `
          : `Choose a blocker to give it ${unit}. `
        : `Choose a target to give it ${unit}; each target gets at least 1. `;
  // Digits ("3 left."), as every count in a window.
  return `${lead}${left} left.`;
}
