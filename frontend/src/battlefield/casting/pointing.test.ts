// The owner's choice (AGENTS UI-012): the
// gate: every pointing window, at every place its card can be, points at the
// card from beside, above/below, over cards not asked about, or the far spot;
// never covers what it must leave clear; and its notch tip is the same gap
// from the card on every side.

import { describe, expect, it } from "vitest";
import type { Snapshot, SnapshotCard } from "../../match/board";
import type { Decision } from "../../match/decision";
import { castingStackBox } from "./CastingCard";
import { CAST_PLACE } from "./castOnItsWay";
import { stackSpotBoxes } from "../motion/stackPlaces";
import type { Question } from "../board/interaction";
import { geometry as layoutGeometry } from "../board/geometry";
import { type Box, type Rect } from "../board/layoutTypes";
import {
  ACT_TOP_OF_900,
  NOTCH_DEPTH,
  NOTCH_GAP,
  WINDOW_GAP,
  placeWindow,
  stackKeep,
  subjectOf,
  tableFor,
  tipGap,
  windowAsk,
  type Placed,
  type PointAsk,
  type WindowSide,
} from "./pointing";
import { gameFiles, gameText } from "../../testing/gameFiles";

const g = layoutGeometry({ width: 1920, height: 1080 });
const table = tableFor(g);
const W = g.cardW;
const H = g.cardH;
const box = (x: number, y: number, w = W, h = H): Box => ({
  x,
  y,
  w,
  h,
  scale: 1,
  rotation: 0,
  z: 0,
});
const overlaps = (a: Rect, b: Rect) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const insideTable = (p: Rect) =>
  p.x >= table.x - 0.5 &&
  p.y >= table.y - 0.5 &&
  p.x + p.w <= table.x + table.w + 0.5 &&
  p.y + p.h <= table.y + table.h + 0.5;

function card(id: string, over: Partial<SnapshotCard> = {}): SnapshotCard {
  return { id, name: id, kind: "creature", seat: 1, ...over } as unknown as SnapshotCard;
}

// A table in play: your lands and creatures, theirs, one on the stack, a hand.
const stack = stackSpotBoxes(g, 1);
const casting = castingStackBox(g, 0);
const drawn = new Map<string, Box>([
  // Your lands (bottom row) and creatures.
  ["card:l1", box(60, 840)],
  ["card:l2", box(170, 840)],
  ["card:l3", box(280, 840)],
  ["card:c1", box(60, 640)],
  ["card:c2", box(700, 640)],
  // The right-end column: Bonesplitter, Chandra.
  ["card:bones", box(1370, 760)],
  ["card:chandra", box(1500, 800)],
  // Theirs: lands (top row) and a creature.
  ["card:t1", box(300, 40)],
  ["card:t2", box(410, 40)],
  ["card:tc", box(700, 230)],
  // Your hand (one lifted).
  ["card:h1", box(760, 900)],
  ["card:h2", box(870, 960)],
  ["stack:1", stack[0]!],
]);
const at = (id: string) => drawn.get(id) ?? null;
const board = {
  seat: 1,
  battlefield: [
    card("card:l1", { kind: "land" }),
    card("card:l2", { kind: "land" }),
    card("card:l3", { kind: "land" }),
    card("card:c1"),
    card("card:c2"),
    card("card:bones", { kind: "artifact" }),
    card("card:chandra", { kind: "planeswalker" }),
    card("card:t1", { kind: "land", seat: 2 }),
    card("card:t2", { kind: "land", seat: 2 }),
    card("card:tc", { seat: 2 }),
  ],
  hand: [card("card:h1"), card("card:h2")],
  stack: [{ id: "stack:1", name: "Shock", controller: 2 }],
  casting: [],
  players: [],
} as unknown as Snapshot;

const question = (ids: string[]) =>
  ({ onBoard: new Map(ids.map((id) => [id, []])), listed: [] }) as unknown as Question;

// The 13 families: each window's own size (real ones differ; the rule uses
// the measured height), and what it lets you click.
const families: { name: string; h: number; w?: number; clicks: string[]; popup?: boolean }[] = [
  { name: "question (target)", h: 240, clicks: ["card:tc", "card:c2"] },
  { name: "choice", h: 320, clicks: [] },
  { name: "number", h: 220, clicks: [] },
  { name: "name a card", h: 420, clicks: [] },
  { name: "choose one", h: 360, clicks: [] },
  { name: "dice", h: 260, clicks: [] },
  { name: "sector", h: 300, clicks: [] },
  { name: "sprocket", h: 280, clicks: [] },
  { name: "crank", h: 200, clicks: [] },
  { name: "dungeon", h: 460, clicks: [] },
  { name: "trigger yes/no", h: 200, clicks: [] },
  { name: "copy's target", h: 260, clicks: ["card:tc"] },
  { name: "action pop-up", h: 320, clicks: [], popup: true },
];

// The 8 places a window's card can be.
type Place = { name: string; decision: Partial<Decision>; casting: Box | null };
const about = (id: string, kind = "ability") =>
  ({ about: { card: id, kind, name: id } }) as unknown as Partial<Decision>;
const places: Place[] = [
  {
    name: "a hand card, lifted, before casting",
    decision: about("card:h1", "card"),
    casting: null,
  },
  { name: "the casting card", decision: {}, casting },
  { name: "the stack card, resolving", decision: { resolving: "stack:1" }, casting: null },
  { name: "your battlefield, left edge", decision: about("card:c1"), casting: null },
  { name: "your battlefield, middle", decision: about("card:c2", "trigger"), casting: null },
  { name: "the right-end column (Bonesplitter)", decision: about("card:bones"), casting: null },
  { name: "their battlefield", decision: about("card:tc", "trigger"), casting: null },
  { name: "no card", decision: {}, casting: null },
];

function cell(family: (typeof families)[number], place: Place) {
  const decision = { kind: "x", ...place.decision } as Decision;
  const subject = subjectOf(decision, board, at, place.casting);
  const ask = windowAsk({
    subject,
    question: question(family.clicks),
    board,
    geometry: g,
    at,
    casting: place.casting,
    choosable: !family.popup,
  });
  const placed = placeWindow(ask, { w: family.w ?? 380, h: family.h }, table);
  return { subject, ask, placed };
}

/** Why a placed window is wrong; null when right. */
function wrong(ask: PointAsk, placed: Placed): string | null {
  if (!insideTable(placed)) return "leaves the table";
  if (ask.card && overlaps(placed, ask.card)) return "covers its card";
  const kept = ask.keep.find((k) => overlaps(placed, k));
  if (kept) return `covers something to keep at ${Math.round(kept.x)},${Math.round(kept.y)}`;
  if (!ask.card)
    return placed.side === "middle" && placed.tip === null ? null : "no card, but a notch";
  if (placed.step === 4) {
    if (!placed.line) return "far spot without its line";
    return null;
  }
  if (!placed.tip) return "no notch";
  const gap = tipGap(placed.tip, placed.side as WindowSide, ask.card);
  if (Number.isNaN(gap)) return "the notch does not face the card";
  if (Math.abs(gap - NOTCH_GAP) > 0.01) return `notch gap ${gap}`;
  return null;
}

describe("every pointing window at every place (13 families x 8 places)", () => {
  it("has no wrong cell", () => {
    const bad: string[] = [];
    for (const family of families) {
      for (const place of places) {
        const { ask, placed } = cell(family, place);
        const why = wrong(ask, placed);
        if (why) bad.push(`${family.name} / ${place.name}: ${why}`);
        // On this ordinary table every card has room beside or above/below it
        // -- but the stack card: its left is its badges, its
        // right the table's edge, so a window taller than the room above it
        // rightly goes to the far spot (step 4).
        const tallAtStack =
          place.decision.resolving !== undefined &&
          ask.card !== null &&
          family.h > ask.card.y - table.y - WINDOW_GAP;
        if (ask.card && placed.step > 2 && !tallAtStack)
          bad.push(`${family.name} / ${place.name}: step ${placed.step}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("points at the right card for each place", () => {
    const ids = places.map((p) => cell(families[0]!, p).subject?.id ?? null);
    expect(ids).toEqual([
      "card:h1",
      "casting",
      "stack:1",
      "card:c1",
      "card:c2",
      "card:bones",
      "card:tc",
      null,
    ]);
  });

  it("a hand card: the window sits above it", () => {
    expect(cell(families[4]!, places[0]!).placed.side).toBe("above");
  });

  it("Bonesplitter in the right-end column: beside it, pointing at it, not at the stack", () => {
    const { placed } = cell(families[0]!, places[5]!);
    expect(placed.step).toBe(1);
    expect(placed.tip!.y).toBeGreaterThan(drawn.get("card:bones")!.y);
    expect(placed.tip!.y).toBeLessThan(drawn.get("card:bones")!.y + H);
  });

  it("resolving under another stack card: beside it, past its badges, now that no words stand there", () => {
    const two = stackSpotBoxes(g, 2);
    const ask = windowAsk({
      subject: { id: "stack:1", box: two[0]!, inHand: false },
      question: question([]),
      board: {
        ...board,
        stack: [...board.stack, { id: "stack:2", name: "Opt", controller: 1 }],
      } as unknown as Snapshot,
      geometry: g,
      at: (id) => (id === "stack:1" ? two[0]! : id === "stack:2" ? two[1]! : at(id)),
      casting: null,
    });
    const placed = placeWindow(ask, { w: 380, h: 240 }, table);
    expect(wrong(ask, placed)).toBeNull();
    expect([placed.step, placed.side]).toEqual([1, "left"]);
  });

  it("Chandra's action pop-up in the right-end column stays on the table", () => {
    const place = { name: "chandra", decision: about("card:chandra"), casting: null };
    const { ask, placed } = cell(families[12]!, place);
    expect(wrong(ask, placed)).toBeNull();
    expect(insideTable(placed)).toBe(true);
  });
});

describe("a crowded table", () => {
  // The card in the middle of a table full of cards, every 110 x 150.
  const subject = box(700, 500);
  const grid: Rect[] = [];
  for (let x = 40; x + W <= table.x + table.w; x += 110) {
    for (let y = 12; y + H <= table.y + table.h; y += 150) {
      const b = { x, y, w: W, h: H };
      if (!overlaps(b, { x: subject.x - 5, y: subject.y - 5, w: W + 10, h: H + 10 })) grid.push(b);
    }
  }
  const base: PointAsk = { card: subject, keep: [], yourLands: [], theirLands: [], rest: [] };

  it("step 3: over your lands first, before the other player's", () => {
    const left = grid.filter((b) => b.x + b.w / 2 < subject.x);
    const right = grid.filter((b) => b.x + b.w / 2 >= subject.x);
    const ask = { ...base, yourLands: left, theirLands: right };
    const placed = placeWindow(ask, { w: 380, h: 240 }, table);
    expect(placed.step).toBe(3);
    expect(placed.side).toBe("left");
    expect(right.some((b) => overlaps(placed, b))).toBe(false);
    expect(wrong(ask, placed)).toBeNull();
    // Swapped: the other way.
    const swapped = placeWindow(
      { ...base, yourLands: right, theirLands: left },
      { w: 380, h: 240 },
      table,
    );
    expect(swapped.side).toBe("right");
  });

  it("step 3: the other player's lands before the rest", () => {
    const left = grid.filter((b) => b.x + b.w / 2 < subject.x);
    const right = grid.filter((b) => b.x + b.w / 2 >= subject.x);
    const placed = placeWindow(
      { ...base, theirLands: right, rest: left },
      { w: 380, h: 240 },
      table,
    );
    expect(placed.step).toBe(3);
    expect(left.some((b) => overlaps(placed, b))).toBe(false);
  });

  it("step 4: everything near is to choose -- the far spot, a ring and a dashed line", () => {
    const corner = box(60, 700);
    const keep = grid.filter(
      (b) =>
        b.x + b.w < 1050 &&
        !overlaps(b, { ...corner, x: corner.x - 5, y: corner.y - 5, w: W + 10, h: H + 10 }),
    );
    const ask = { ...base, card: corner, keep };
    const placed = placeWindow(ask, { w: 380, h: 240 }, table);
    expect(placed.step).toBe(4);
    expect(placed.side).toBe("far");
    expect(placed.tip).toBeNull();
    expect(wrong(ask, placed)).toBeNull();
    // Above the action button, left of the stack.
    expect(placed.x + placed.w).toBeLessThanOrEqual(table.farRight + 0.5);
    expect(placed.y + placed.h).toBeLessThanOrEqual(table.farBottom + 0.5);
    // The line runs from the window's edge to the card's edge.
    const { from, to } = placed.line!;
    expect(from.x).toBeCloseTo(placed.x, 3);
    expect(to.x).toBeCloseTo(corner.x + W, 3);
  });

  it("the far spot is the fixed spot above the action button: its bottom just above the button's top, its right edge at the stack's column, the same for any card", () => {
    // The action button's top in game.css (rail units of 900) is the number the far spot uses.
    const css = gameText("game.css");
    const act = /\.gs-act,\s*\.gs-waiting\s*\{[^}]*?top:\s*([\d.]+)px/.exec(css);
    expect(Number(act?.[1])).toBe(ACT_TOP_OF_900);
    for (const size of [
      { width: 1920, height: 1080 },
      { width: 2560, height: 1440 },
    ]) {
      const geo = layoutGeometry(size);
      const t = tableFor(geo);
      const actTop = (geo.height * ACT_TOP_OF_900) / 900;
      const spots = [box(60, 700), box(700, 120), box(400, 860)].map((card) => {
        const k = geo.height / 1080;
        const c = { x: card.x * k, y: card.y * k, w: card.w * k, h: card.h * k };
        // Cards to choose everywhere but the card itself and the far spot.
        const spot = { x: t.farRight - 380, y: t.farBottom - 240, w: 380, h: 240 };
        const all: Rect[] = [];
        for (let x = t.x; x < t.x + t.w; x += c.w + 4)
          for (let y = t.y; y < t.y + t.h; y += c.h + 4) {
            const b = { x, y, w: c.w, h: c.h };
            if (
              !overlaps(b, { x: c.x - 5, y: c.y - 5, w: c.w + 10, h: c.h + 10 }) &&
              !overlaps(b, spot)
            )
              all.push(b);
          }
        return placeWindow({ ...base, card: c, keep: all }, { w: 380, h: 240 }, t);
      });
      for (const p of spots) {
        expect(p.step).toBe(4);
        expect(p.y + p.h).toBeLessThan(actTop);
        expect(actTop - (p.y + p.h)).toBeLessThanOrEqual(24 * (geo.height / 1080));
        expect(p.x + p.w).toBeCloseTo(t.farRight, 0);
      }
      // Fixed: the same box whatever the card.
      expect(new Set(spots.map((p) => `${Math.round(p.x)},${Math.round(p.y)}`)).size).toBe(1);
    }
  });
});

describe("the notch's gap is the same on every side", () => {
  const subject = box(700, 500);
  // Only one side left open: the opposite half of the table is kept clear,
  // and so are the strips beside the card on the two other sides (a window
  // there would have to cross the card's own band to point at it).
  const only = (side: WindowSide): Rect[] => {
    const big = 4000;
    const { x, y } = subject;
    const column = [
      { x, y: -big, w: W, h: big + y - 1 },
      { x, y: y + H + 1, w: W, h: big },
    ];
    const row = [
      { x: -big, y, w: big + x - 1, h: H },
      { x: x + W + 1, y, w: big, h: H },
    ];
    switch (side) {
      case "left":
        return [{ x: x + W + 1, y: -big, w: big, h: 2 * big }, ...column];
      case "right":
        return [{ x: -big, y: -big, w: big + x - 1, h: 2 * big }, ...column];
      case "above":
        return [{ x: -big, y: y + H + 1, w: 2 * big, h: big }, ...row];
      case "below":
        return [{ x: -big, y: -big, w: 2 * big, h: big + y - 1 }, ...row];
    }
  };

  it.each(["left", "right", "above", "below"] as WindowSide[])("%s of the card", (side) => {
    const ask: PointAsk = {
      card: subject,
      keep: only(side),
      yourLands: [],
      theirLands: [],
      rest: [],
    };
    const placed = placeWindow(ask, { w: 380, h: 200 }, table);
    expect(placed.side).toBe(side);
    expect(tipGap(placed.tip!, side, subject)).toBeCloseTo(NOTCH_GAP, 6);
  });

  it("the drawn notch stands NOTCH_DEPTH out of the edge on every side (game.css)", () => {
    const css = gameText("game.css");
    const pointer = /\.gs-bubble-pointer \{([^}]*)\}/.exec(css)![1]!;
    expect(pointer).toContain("width: 16px");
    expect(pointer).toContain("height: 16px");
    expect(pointer).toContain("box-sizing: border-box");
    // Its centre on the outer edge: -9px from the padding box (the window's
    // 1px border), so the tip is the half-diagonal out: 8 x root 2.
    for (const side of ["left", "right", "above", "below"]) {
      const rule = new RegExp(
        `\\[data-side="${side}"\\] > \\.gs-bubble-pointer \\{([^}]*)\\}`,
      ).exec(css);
      expect(rule, side).not.toBeNull();
      expect(rule![1]).toMatch(/-9px/);
    }
    expect(NOTCH_DEPTH).toBeCloseTo((16 / 2) * Math.SQRT2, 9);
  });
});

describe("one placement for every pointing window", () => {
  const read = (f: string) => gameText(f);
  it("the window and the action pop-up both place by placeWindow; the old anchors are gone", () => {
    const windowSrc = read("GameWindow.tsx");
    const screenSrc = read("ActionPopup.tsx");
    // The one shell places them: the bubble and the pop-up hand it
    // their card and width, and it places by placeWindow at the measured height.
    expect(windowSrc).toMatch(/const ask = place \? askOf\(place\.anchor\)/);
    expect(windowSrc).toMatch(/placeWindow\(ask, \{ w: place\.width, h: height \}/);
    expect(windowSrc).toMatch(/place=\{\{ anchor, geometry, width, sized: true \}\}/);
    expect(screenSrc).toMatch(/place=\{\{ anchor, geometry, width: POPUP_W \}\}/);
    const files = gameFiles();
    for (const old of [
      "anchorByCard",
      "bubbleBox",
      "castingWindowAnchor",
      "askingCardAnchor",
      "bubbleSpot",
    ]) {
      for (const { name, text } of files) expect(text, `${name}: ${old}`).not.toContain(old);
    }
  });

  it("a spell that answers another, 4 creatures at its left: the window still stands by its card", () => {
    // Measured in a game: Cryptic Command answering Fiery Temper. The strips above and below the
    // spell are a few px narrower than the window.
    const geo = layoutGeometry({ width: 1920, height: 1080 });
    const t = tableFor(geo);
    const cast = castingStackBox(geo, 1, CAST_PLACE);
    const front = stackSpotBoxes(geo, 1, CAST_PLACE);
    const four = [680, 822].flatMap((x) => [340, 546].map((y) => ({ x, y, w: 136, h: 192 })));
    for (const h of [156, 182, 240]) {
      const keep = [...four, ...stackKeep(front, geo)];
      const ask = { inHand: false, yourLands: [], theirLands: [], rest: [], card: cast, keep };
      const placed = placeWindow(ask, { w: 380, h }, t);
      expect(["above", "below"]).toContain(placed.side);
      expect(tipGap(placed.tip!, placed.side as WindowSide, cast)).toBeCloseTo(NOTCH_GAP, 1);
      expect(overlaps(placed, cast)).toBe(false);
      // Only the very edge of another card.
      const deep = keep.filter((k) =>
        overlaps(placed, { x: k.x + 14, y: k.y + 14, w: k.w - 28, h: k.h - 28 }),
      );
      expect(deep).toEqual([]);
    }
  });

  it("a packed table: the last place covers least, and never its own card", () => {
    const geo = layoutGeometry({ width: 1920, height: 1080 });
    const t = tableFor(geo);
    const size = { w: 380, h: 240 };
    // The card stands on the far spot itself.
    const card = { x: t.farRight - 200, y: t.farBottom - 200, w: 136, h: 192 };
    const packed: Rect[] = [];
    for (let x = t.x; x < t.x + t.w; x += 60)
      for (let y = t.y; y < t.y + t.h; y += 60) packed.push({ x, y, w: 58, h: 58 });
    const placed = placeWindow(
      { inHand: false, yourLands: [], theirLands: [], rest: [], card, keep: packed },
      size,
      t,
    );
    expect(placed.step).toBe(4);
    expect(overlaps(placed, card)).toBe(false);
  });
});
