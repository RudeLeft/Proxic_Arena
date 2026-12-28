// Spec 0258 item 24 (Decision 123) -- tapping lands never moves the untapped
// ones: the tapped group stays at the row's far left and closes up onto
// itself. F-0258-P. (The live game: Soul Summons, then foretelling Saw It
// Coming, tapped lands beside a Bonesplitter; the tapped group jumped right.)

import { describe, expect, it } from "vitest";
import { layout } from "./layout";
import { type LayoutCard, type LayoutInput } from "./layoutTypes";

let nextId = 1;
const permanent = (name: string, over: Partial<LayoutCard> = {}): LayoutCard => ({
  id: `card:${nextId}`,
  name,
  kind: "land",
  types: `Basic Land — ${name}`,
  tapped: false,
  attacking: false,
  blocking: false,
  sick: false,
  faceDown: false,
  known: true,
  power: null,
  toughness: null,
  keywords: [],
  counters: [],
  attachedTo: null,
  seat: 1,
  enteredAt: nextId++,
  ...over,
});
const vp = { width: 1920, height: 1080 };

/** Lays out each board from the one before, as the game screen does; each step taps (or picks to pay) some lands. */
function play(
  row: LayoutCard[],
  steps: { tap: number[]; pay?: boolean }[],
  others: LayoutCard[] = [],
) {
  let lands: LayoutInput["previousLands"];
  let order: LayoutInput["previousOrder"];
  let board = row;
  return steps.map(({ tap, pay }) => {
    board = board.map((c, i) => {
      if (!tap.includes(i)) return c;
      if (pay) return { ...c, paying: "lean" as const };
      const rest = { ...c, tapped: true };
      delete rest.paying;
      return rest;
    });
    const out = layout(
      {
        viewerSeat: 1,
        hand: [],
        battlefield: [...board, ...others],
        previousLands: lands,
        previousOrder: order,
        landTurns: { viewer: 3 },
      },
      vp,
    );
    lands = out.lands;
    order = out.order;
    return { board, out };
  });
}

/** Each untapped land's box stays as it was; every tapped one is left of every untapped one. */
function holds(steps: ReturnType<typeof play>) {
  for (let k = 1; k < steps.length; k++) {
    const { board, out } = steps[k]!;
    const was = steps[k - 1]!.out;
    const still = board.filter((c) => !c.tapped && !c.paying);
    for (const c of still)
      expect(out.boxes.get(c.id), `${c.name} at step ${k}`).toEqual(was.boxes.get(c.id));
    const leftmost = Math.min(...still.map((c) => out.boxes.get(c.id)!.x));
    for (const c of board.filter((x) => x.tapped || x.paying))
      expect(out.boxes.get(c.id)!.x, `tapped ${c.name} at step ${k}`).toBeLessThan(leftmost);
    expect(out.scales.viewer, `size at step ${k}`).toBe(was.scales.viewer);
  }
}

describe("F-0258-P · item 24: the land row on a tap", () => {
  it("tap two of four lands: the untapped ones keep their places, the tapped ones at the row's left", () => {
    const row = ["Island", "Mountain", "Forest", "Plains"].map((n) => permanent(n));
    holds(play(row, [{ tap: [] }, { tap: [2, 3], pay: true }, { tap: [2, 3] }]));
  });

  it("the live game: ten lands beside Bonesplitter, tapped two, two and two (paid, then tapped): nothing untapped moves", () => {
    const names = [
      "Mountain",
      "Mountain",
      "Island",
      "Island",
      "Forest",
      "Forest",
      "Forest",
      "Plains",
      "Plains",
      "Plains",
    ];
    const row = names.map((n) => permanent(n));
    const bonesplitter = permanent("Bonesplitter", {
      kind: "artifact",
      types: "Artifact — Equipment",
    });
    holds(
      play(
        row,
        [
          { tap: [] },
          { tap: [6, 9] },
          { tap: [5, 8], pay: true },
          { tap: [5, 8] },
          { tap: [1, 3], pay: true },
          { tap: [1, 3] },
        ],
        [bonesplitter],
      ),
    );
  });
});
