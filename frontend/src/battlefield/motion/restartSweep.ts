// A restarted game sweeps the table clean.

import type { Side } from "../board/sizes";
import type { Box, Geometry } from "../board/layoutTypes";
import {
  type AnchorId,
  AT_ZONE_SCALE,
  boxAt,
  type Point,
  RETURN_MS,
  RIFFLE_BEAT_MS,
  RIFFLE_CARDS,
  RIFFLE_MS,
  riffleFrames,
} from "./motion";
import type { TileChange } from "./graves";
import type { RestartSweep } from "../board/boardData";
import { sweepBeat, sweepDone, sweepLanded } from "../windows/restart";
import type { StackView } from "../board/boardTypes";
import type { Drawn } from "./drawn";
import type { Ghost, ReturnMark } from "./ghosts";

/**
 * Spec 0102, item 1 (canvas deep3-missed-1117 "Q6" A) -- the restart's sweep,
 * from what the last board drew: every card on the table and in both hands
 * glides home into its OWNER's library tile, one after another (SWEEP_BEAT_MS,
 * the whole within SWEEP_SPAN_MS), turning face down (A-14's Lift and glide;
 * the other player's hidden cards are backs all the way, HID-005); a token
 * fades where it stood; each graveyard and exile pile empties into its
 * library; each library's number rises as they land (the game's counts); then
 * both libraries riffle. `done`: when the deal may begin.
 */
export function restartSweep({
  restart,
  before,
  where,
  g,
}: {
  restart: RestartSweep;
  before: {
    at: Map<string, { box: Box; origin: { x: number; y: number } }>;
    drawn: Map<string, Drawn>;
    mounted: Set<string>;
    itemOf: Map<string, string>;
    stack: { s: StackView; box: Box }[];
  };
  where: Record<AnchorId, Point>;
  g: Geometry;
}): { ghosts: Ghost[]; marks: ReturnMark[]; ticks: Map<string, TileChange[]>; done: number } {
  const idsOf = new Map<string, string[]>();
  for (const [card, item] of before.itemOf) idsOf.set(item, [...(idsOf.get(item) ?? []), card]);
  const back: Drawn = {
    name: "",
    look: "artifact",
    type: "",
    pt: "",
    art: null,
    faceDown: true,
    side: "opponent",
  };
  type Leg = {
    id: string;
    look: Drawn;
    from: { box: Box; origin: { x: number; y: number } };
    side: Side;
    n: number;
    token: boolean;
    hidden: boolean;
    pile?: string;
  };
  const table: Leg[] = [];
  const hands: Leg[] = [];
  for (const item of before.mounted) {
    if (item.startsWith("held:")) continue;
    const look = before.drawn.get(item);
    const ids = idsOf.get(item) ?? [item];
    const at = before.at.get(item) ?? before.at.get(ids[0]!);
    if (!look || !at) continue;
    const hidden = item.startsWith("hidden-hand:");
    // Each card its own glide home (a pile of lands, one after another), by
    // its own id, to its own owner's library.
    for (const id of hidden ? [item] : ids) {
      (look.table ? table : hands).push({
        id,
        look: hidden ? back : look,
        from: at,
        side: hidden ? "opponent" : (restart.owners.get(id) ?? look.side),
        n: 1,
        token: restart.tokens.has(id),
        hidden,
      });
    }
  }
  // The table from the top of the screen down (the other player's side
  // first, as the canvas), then the hands.
  table.sort((a, b) => a.from.box.y - b.from.box.y || a.from.box.x - b.from.box.x);
  const legs = [...table, ...hands];
  for (const pile of restart.piles) {
    const at = {
      box: boxAt(where[`${pile.side}:${pile.zone}` as AnchorId], g),
      origin: { x: 0.5, y: 0.5 },
    };
    // Each card of the pile by its id (public there), as a back; any the
    // board did not list (the count says more) go with the last.
    const ids = pile.ids.length > 0 ? pile.ids : [`${pile.side}:${pile.zone}`];
    ids.forEach((id, i) =>
      legs.push({
        id,
        look: back,
        from: at,
        side: pile.side,
        n: i === ids.length - 1 ? Math.max(1, pile.n - (ids.length - 1)) : 1,
        token: false,
        hidden: true,
        pile: `${pile.side}:${pile.zone}`,
      }),
    );
  }
  // What was on the stack (the ability that restarted it, for whoever did)
  // fades where it stood: it resolved, and goes nowhere.
  const stackGhosts: Ghost[] = before.stack.map(({ s: e, box }) => ({
    ...back,
    name: e.name,
    faceDown: false,
    look: "artifact" as const,
    side: "viewer" as const,
    id: e.id,
    box,
    origin: { x: 0, y: 0 },
    to: box,
    toOrigin: { x: 0, y: 0 },
    fade: true,
    delay: 0,
  }));
  const beat = sweepBeat(legs.length);
  const ghosts: Ghost[] = [...stackGhosts];
  const ticks = new Map<string, TileChange[]>();
  const tick = (tile: string, at: number, by: number) =>
    ticks.set(tile, [...(ticks.get(tile) ?? []), { at, by }]);
  const landed = new Map<Side, number>();
  legs.forEach((leg, i) => {
    const delay = i * beat;
    if (leg.token) {
      ghosts.push({
        ...leg.look,
        id: leg.id,
        box: leg.from.box,
        origin: leg.from.origin,
        to: leg.from.box,
        toOrigin: leg.from.origin,
        fade: true,
        delay,
      });
      return;
    }
    ghosts.push({
      ...leg.look,
      id: leg.id,
      box: leg.from.box,
      origin: leg.from.origin,
      to: boxAt(where[`${leg.side}:library`], g),
      toOrigin: { x: 0.5, y: 0.5 },
      fade: true,
      delay,
      returning: { zone: "library", seen: "sink", back: !leg.hidden && !leg.look.faceDown },
      ...(leg.hidden && !leg.pile ? { turn: "back" as const } : {}),
      ...(leg.pile ? { faint: true } : {}),
    });
    if (leg.pile) tick(leg.pile, delay, -leg.n);
    tick(`${leg.side}:library`, delay + RETURN_MS, leg.n);
    landed.set(leg.side, (landed.get(leg.side) ?? 0) + leg.n);
  });
  // The game's counts: what lands is what the library gained.
  const end = sweepLanded(legs.length);
  for (const [side, n] of restart.landing) {
    const off = n - (landed.get(side) ?? 0);
    if (off !== 0) tick(`${side}:library`, end, off);
  }
  const marks: ReturnMark[] = [];
  const w = g.cardW * AT_ZONE_SCALE;
  const h = g.cardH * AT_ZONE_SCALE;
  for (const side of ["opponent", "viewer"] as const) {
    if ((restart.landing.get(side) ?? 0) === 0 && !legs.some((leg) => leg.side === side)) continue;
    const pile = where[`${side}:library`];
    for (let i = 0; i < RIFFLE_CARDS; i++)
      marks.push({
        key: `riffle:${restart.key}:${side}:${i}`,
        kind: "riffle",
        style: { left: pile.x, top: pile.y, width: w, height: h },
        frames: riffleFrames(i, h / 56, side === "opponent"),
        duration: RIFFLE_MS,
        delay: end + i * RIFFLE_BEAT_MS,
        of: `library:${side}`,
      });
  }
  return { ghosts, marks, ticks, done: sweepDone(legs.length) };
}
