// The strips at the sides of the table in a game of 3 or 4: every card in its own
// player's strip, none off it, and lands on one pile.

import { describe, expect, it } from "vitest";
import { aroundOf } from "./around";
import { geometry } from "./geometry";
import { layout } from "./layout";
import type { LayoutCard, LayoutInput, Rect, Viewport } from "./layoutTypes";
import type { SnapshotPlayer } from "../../match/board";

const VIEWPORTS: Viewport[] = [
  { width: 1920, height: 1080 },
  { width: 1920, height: 947 },
  { width: 3840, height: 2160 },
];
let next = 1;
const card = (seat: number, over: Partial<LayoutCard> = {}): LayoutCard => ({
  seat,
  id: `card:${next++}`,
  name: `Bear ${next}`,
  kind: "creature",
  types: "Creature — Bear",
  tapped: false,
  attacking: false,
  blocking: false,
  sick: false,
  faceDown: false,
  known: true,
  power: 2,
  toughness: 2,
  keywords: [],
  counters: [],
  attachedTo: null,
  ...over,
});
const land = (seat: number, tapped: boolean) =>
  card(seat, { name: "Forest", kind: "land", types: "Basic Land — Forest", tapped });
const players = [1, 2, 3, 4].map((seat) => ({ seat }) as unknown as SnapshotPlayer);
const around = aroundOf({ seat: 1, players }, 3)!;
const table = (battlefield: LayoutCard[], more: Partial<LayoutInput> = {}, at = VIEWPORTS[0]!) =>
  layout({ battlefield, hand: [], opponentHand: [], viewerSeat: 1, around, ...more }, at);
const inside = (b: Rect, s: Rect) =>
  b.x >= s.x - 1 && b.x + b.w <= s.x + s.w + 1 && b.y >= s.y - 1 && b.y + b.h <= s.y + s.h + 1;

describe("the strips at the sides", () => {
  it.each(VIEWPORTS)("keep their players' cards, few or many, at $width x $height", (at) => {
    for (const many of [1, 9, 24, 45]) {
      const cards = [1, 2, 3, 4].flatMap((seat) => [
        ...Array.from({ length: many }, () => card(seat)),
        ...[true, false, false].map((tapped) => land(seat, tapped)),
      ]);
      const out = table(cards, {}, at);
      const { wings, halves } = out.geometry;
      for (const c of cards) {
        const box = out.boxes.get(c.id)!;
        if (c.seat === 4) expect(inside(box, wings!.right!), `${many}`).toBe(true);
        if (c.seat === 2) expect(inside(box, wings!.left!), `${many}`).toBe(true);
        if (c.seat === 3) expect(box.x).toBeGreaterThanOrEqual(halves.opponent.x);
      }
    }
  });

  it("put the lands on one pile, counted with those ready", () => {
    const cards = [true, true, false].map((tapped) => land(2, tapped));
    expect(table(cards).wings?.left?.lands).toMatchObject({ count: 3, ready: 1 });
    expect(table([]).wings?.left?.lands).toBeNull();
  });

  it("stand the commander first and bigger than the rest", () => {
    const lead = card(4);
    const other = card(4);
    const out = table([other, lead], { leads: { [lead.id]: 4 } });
    const [a, b] = [out.boxes.get(lead.id)!, out.boxes.get(other.id)!];
    expect(a.w).toBeGreaterThan(b.w);
    expect(a.y + a.h).toBeLessThanOrEqual(b.y);
  });

  it("the words beside a commander start right of what it wears", () => {
    const lead = card(4);
    const worn = [card(4, { attachedTo: lead.id }), card(4, { attachedTo: lead.id })];
    const words = (cards: LayoutCard[]) => {
      const out = table(cards, { leads: { [lead.id]: 4 } });
      const right = (id: string) => out.boxes.get(id)!.x + out.boxes.get(id)!.w;
      const start = out.wings!.right!.words[0]!;
      for (const c of cards) expect(start).toBeGreaterThan(right(c.id));
      return start;
    };
    expect(words([lead, ...worn])).toBeGreaterThan(words([lead]));
  });

  it("a game for 2 has none, and the whole table", () => {
    const out = table([], { around: undefined });
    expect(out.geometry.wings).toBeUndefined();
    expect(out.geometry.halves).toEqual(geometry(VIEWPORTS[0]!).halves);
  });
});
