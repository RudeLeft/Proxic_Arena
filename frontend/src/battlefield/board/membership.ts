// Which row a card belongs to, which cards are one pile, and the order they stand in.

import type { Kind } from "./sizes";
import type { LayoutCard, PilePlace } from "./layoutTypes";

// --- membership -------------------------------------------------------------

export function kindOf(card: LayoutCard): Kind {
  if (card.kind === "creature") return "creature";
  if (card.kind === "land") return "land";
  return "other";
}

/**
 * Spec 0150 (owner 2026-12-04, "Tokens by the lands") -- the order in which a
 * side's other (noncreature) permanents reach the land row's right end, from
 * the lands outward: 0 tokens (Treasure, Food, Clue...), 1 the other
 * noncreature artifacts and enchantments (an uncrewed Vehicle, a face-down
 * card, a Curse...), 2 planeswalkers and battles -- last, so on a crowded side
 * they are the ones at the middle line's right end, nearest the creatures.
 * Oldest first within a rank. Read from the snapshot's own type line (its main
 * types, before the dash) and token flag; no rule is applied here. Which kind
 * a card is (creature, land, other) stays the worker's (kindOf).
 */
export function regionRank(card: LayoutCard): 0 | 1 | 2 {
  const main = card.types.split(/\s[—–-]\s/)[0] ?? "";
  if (/\b(Planeswalker|Battle)\b/.test(main)) return 2;
  return card.token === true ? 0 : 1;
}

/**
 * Combat, as layout needs it (spec 0003, spec 0037, Phase 10 A-12):
 * unblocked attackers say what they attack, so identical ones pile (one
 * card, one fire line); a blocker says the attacker it stands facing (the
 * first, if it blocks several). The board and its tests both lay out
 * through this, so they agree.
 */
export function inCombat<C extends LayoutCard>(
  battlefield: readonly C[],
  combat: {
    attackers: readonly { id: string; target: { player: number } | { object: string } }[];
    blocks: readonly { blocker: string; attacker: string }[];
  },
): C[] {
  const aims = new Map(
    combat.attackers.map((a) => [
      a.id,
      "player" in a.target ? `player:${a.target.player}` : a.target.object,
    ]),
  );
  const blocked = new Set(combat.blocks.map((b) => b.attacker));
  const blocking = new Map<string, string[]>();
  for (const b of combat.blocks) {
    blocking.set(b.blocker, [...(blocking.get(b.blocker) ?? []), b.attacker]);
  }
  return battlefield.map((card) => {
    const blocks = blocking.get(card.id);
    if (blocks?.length) return { ...card, blocks: blocks[0]! };
    return card.attacking && aims.has(card.id) && !blocked.has(card.id)
      ? { ...card, attackPile: aims.get(card.id)! }
      : card;
  });
}

/** Spec 0036 — at most this many cards to a stack; the next starts another. */
export const PILE_MAX = 15;

/**
 * Spec 0036 — everything a stack compares: two cards stack only when all
 * of it matches, so a stack never hides a difference that could change a
 * choice. Artwork is not compared (two printings of one card stack).
 */
function identity(card: LayoutCard): string {
  return JSON.stringify([
    card.seat,
    card.name,
    card.token === true,
    // Spec 0256 (item 13) -- a copy piles only with copies of the same card, a
    // prepared creature only with prepared ones: each keeps its mark.
    card.copy === true,
    card.copyOf ?? null,
    card.prepared !== undefined,
    card.types,
    card.power,
    card.toughness,
    [...card.keywords].sort(),
    card.tapped,
    card.sick,
    card.counters.map((c) => `${c.name}:${c.count}`).sort(),
    card.damage ?? 0,
    card.dies?.left ?? null,
    card.ringBearer ?? false,
    card.sector ?? null,
    card.sprocket ?? null,
    card.phasedOut === true,
    card.shields ?? 0,
    card.preventNext ?? 0,
    [...(card.gained ?? [])].sort(),
    card.unblockable === true,
    card.hasty === true,
    JSON.stringify(card.givenBy ?? []),
    card.lostAbilities === true,
    JSON.stringify(card.states ?? null),
    card.statePeople ? `${card.statePeople.owner}:${card.statePeople.controller}` : "",
  ]);
}

/**
 * Which stack a card belongs to, or null for a card that stands alone.
 *
 * Spec 0036 (owner 2026-10-29, replacing §7.58 / §7.52a L5 / L8's "basic
 * lands and tokens only"): any identical cards stack -- `identity` says
 * what identical means. Alone: a face-down card, anything with an
 * attachment or attached, and a blocker that faces no attacker.
 *
 * Attacking (spec 0003): unblocked attackers of the same thing stack, as
 * `attackPile` says. A blocked attacker stacks with the attackers its
 * twins are, blocked by twins of its blockers (spec 0037: identical pairs
 * stack); `riders` are its blockers (Phase 10 A-12: they stand facing it).
 */
export function pileKey(
  card: LayoutCard,
  attachedHosts: ReadonlySet<string>,
  riders: readonly LayoutCard[] | undefined,
): string | null {
  if (card.faceDown || !card.known) return null;
  if (card.paying || card.held) return null;
  if ((card.holding?.length ?? 0) > 0) return null;
  if (card.pairedWith) return null;
  if (card.attachedTo !== null || attachedHosts.has(card.id)) return null;
  if (card.blocking) return null;
  if (riders) {
    // A blocker with its own tabs, or attached, stands alone: so its attacker does.
    if (riders.some((r) => r.attachedTo !== null || attachedHosts.has(r.id))) return null;
    return JSON.stringify(["pair", identity(card), riders.map(identity).sort()]);
  }
  if (card.attacking && card.attackPile === undefined) return null;
  return JSON.stringify([card.attacking ? card.attackPile : null, identity(card)]);
}

/** [riders] in the order of the twins they have in [lead] (the same cards, one for one). */
export function matchRiders(
  lead: readonly LayoutCard[],
  riders: readonly LayoutCard[],
): LayoutCard[] {
  const left = [...riders];
  return lead.map((card) => {
    const key = identity(card);
    return left.splice(
      left.findIndex((r) => identity(r) === key),
      1,
    )[0]!;
  });
}

/**
 * Spec 0256 (item 7) -- [now], in the order [before] had them. Each pile of
 * before leaves its place to one pile of now: the one that is still the same
 * (its key), else the one with the most of its cards. The cards that left it
 * stand right after it; a newcomer stands last. Ties go to arrival order.
 */
export function keepOrder<P extends PilePlace>(
  now: readonly P[],
  before: readonly PilePlace[],
): P[] {
  const wasIn = new Map(before.flatMap((p, i) => p.ids.map((id) => [id, i] as const)));
  // Spec 0079: a held spot stands where the card it is held for stood.
  const from = new Map(
    now.map((p) => [
      p,
      p.ids.flatMap((id) => wasIn.get(id) ?? wasIn.get(id.replace(/^held:/, "")) ?? []),
    ]),
  );
  const shared = (p: P, i: number) => from.get(p)!.filter((at) => at === i).length;
  const heirOf = new Map<P, number>();
  const left = new Set(before.keys());
  for (const same of [true, false]) {
    for (const i of left) {
      const heir = now
        .filter((p) => !heirOf.has(p) && shared(p, i) > 0 && (!same || p.key === before[i]!.key))
        .reduce<P | null>((best, p) => (best && shared(best, i) >= shared(p, i) ? best : p), null);
      if (!heir) continue;
      heirOf.set(heir, i);
      left.delete(i);
    }
  }
  const place = (p: P) =>
    heirOf.get(p) ?? (from.get(p)!.length > 0 ? Math.min(...from.get(p)!) + 0.5 : before.length);
  return now
    .map((p, i) => ({ p, i, at: place(p) }))
    .sort((a, b) => a.at - b.at || a.i - b.i)
    .map(({ p }) => p);
}

/**
 * Phase 10 A-12 (owner 2026-11-06, Amendment 15): place each attacker's
 * blockers side by side, centred under (or over) it, in the defender's
 * front line: `groups` are the attackers' centres and, per blocker slot,
 * its width; `step` is the gap between two cards. Left to right, a group
 * that would overlap the one before moves along; past the line's right
 * edge they all move back. Null when they cannot fit side by side at all
 * (the line then squeezes them as any line, §3).
 */
export function faceBlockers(
  groups: readonly { centre: number; widths: readonly number[] }[],
  step: number,
  x0: number,
  x1: number,
): number[][] | null {
  const width = (g: { widths: readonly number[] }) =>
    g.widths.reduce((n, w) => n + w, 0) + step * Math.max(0, g.widths.length - 1);
  const lefts = groups.map((g) => g.centre - width(g) / 2);
  for (let i = 0; i < groups.length; i++) {
    const before = i > 0 ? lefts[i - 1]! + width(groups[i - 1]!) + step : x0;
    lefts[i] = Math.max(lefts[i]!, before);
  }
  for (let i = groups.length - 1; i >= 0; i--) {
    const after = i < groups.length - 1 ? lefts[i + 1]! - step : x1;
    lefts[i] = Math.min(lefts[i]!, after - width(groups[i]!));
  }
  if (groups.length > 0 && lefts[0]! < x0 - 0.5) return null;
  return groups.map((g, i) => {
    let x = lefts[i]!;
    return g.widths.map((w) => {
      const at = x;
      x += w + step;
      return at;
    });
  });
}
