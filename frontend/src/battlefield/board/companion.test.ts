// The owner's choice: a companion waiting beside its
// plate takes "one card's width beside each plate that has one",
// and the table keeps its box clear (companion.ts, Geometry.companions):
//
// at 1920x1080, 2560x1440 and 3840x2160 (laid out as drawn and at
//           the screen's own size), with your bottom-right corner held (Leyline
//           of Sanctity, creatures, artifacts, a full land row, tapped lands),
//           with hands of 0-30 cards and pile fans
//           of 0-7: neither side's companion meets a permanent, a land, a hand
//           card (resting or risen to be read), a pile-fan card or its "Open Pile",
//           the stack's cards and number badges, or the casting card's
//           place with its pay row; and it stands on the table beside its
//           plate, never under the rail.
// game.css draws the block companion.ts measures (one source).
// the sides passed to the board: a companion's owner's side.

import { withLookTokens } from "../look/lookTokens";
import { describe, expect, it } from "vitest";
import {
  BESIDE,
  COMMAND_CARD_H,
  COMMAND_CARD_TOP,
  COMMAND_CARD_W,
  COMPANION_CARD_H,
  COMPANION_CARD_W,
  COMPANION_GAP,
  EDGE_GAP,
  COMPANION_H,
  COMPANION_LINE_H,
  COMPANION_TOP,
  COMPANION_W,
  companionRect,
  handKeep,
  stackLane,
  withCompanions,
  type CompanionSides,
} from "./companion";
import { cornerButtons } from "../plate/cornerButtons";
import {
  STACK_READ_SCALE,
  STACK_SCALE,
  stackBadgeRects,
  stackSpotBoxes,
} from "../motion/stackPlaces";
import { geometry } from "./geometry";
import { HAND_ORIGIN, OPPONENT_HAND_ORIGIN, TAPPED_ORIGIN, type Side } from "./sizes";
import { layout } from "./layout";
import { type Box, type LayoutCard, type LayoutInput, type Viewport } from "./layoutTypes";
import { handReadBox } from "../motion/motion";
import { fanBoxes, fanMore, fanReach, type FanCard } from "./pileFan";
import { castingStackBox, UNDER } from "../casting/stepAside";
import { uiScaleFor } from "./uiScale";
import { companionSides } from "../plate/plateIcons";
import { gameText } from "../../testing/gameFiles";

interface R {
  x: number;
  y: number;
  w: number;
  h: number;
}
const meets = (a: R, b: R) =>
  a.x < b.x + b.w - 1e-6 &&
  b.x < a.x + a.w - 1e-6 &&
  a.y < b.y + b.h - 1e-6 &&
  b.y < a.y + a.h - 1e-6;
const rect = (r: { x0: number; y0: number; x1: number; y1: number }): R => ({
  x: r.x0,
  y: r.y0,
  w: r.x1 - r.x0,
  h: r.y1 - r.y0,
});

/** A box as drawn: turned about its origin, then the rectangle around it. */
function drawn(b: Box, origin: { x: number; y: number }): R {
  if (Math.abs(b.rotation) < 1e-9) return { x: b.x, y: b.y, w: b.w, h: b.h };
  const t = (b.rotation * Math.PI) / 180;
  const ox = b.x + origin.x * b.w;
  const oy = b.y + origin.y * b.h;
  const pts = [
    [b.x, b.y],
    [b.x + b.w, b.y],
    [b.x, b.y + b.h],
    [b.x + b.w, b.y + b.h],
  ].map(([x, y]) => [
    ox + (x! - ox) * Math.cos(t) - (y! - oy) * Math.sin(t),
    oy + (x! - ox) * Math.sin(t) + (y! - oy) * Math.cos(t),
  ]);
  const xs = pts.map((p) => p[0]!);
  const ys = pts.map((p) => p[1]!);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

const SCREENS: Viewport[] = [
  { width: 1920, height: 1080 },
  { width: 2560, height: 1440 },
  { width: 3840, height: 2160 },
];

let next = 1;
function card(over: Partial<LayoutCard> & { seat: number }): LayoutCard {
  return {
    id: `card:${next++}`,
    name: "Grizzly Bears",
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
  };
}

/** Each side: lands (some tapped), creatures, artifacts and Leyline of Sanctity in the corner. */
function table(lands: number, creatures: number, others: number): LayoutCard[] {
  const out: LayoutCard[] = [];
  for (const seat of [1, 2]) {
    for (let i = 0; i < lands; i++)
      out.push(
        card({
          seat,
          kind: "land",
          types: "Basic Land — Plains",
          name: `Land ${i}`,
          tapped: i % 3 === 0,
        }),
      );
    for (let i = 0; i < creatures; i++) out.push(card({ seat, name: `Creature ${i}` }));
    for (let i = 0; i < others; i++)
      out.push(card({ seat, kind: "other", types: "Artifact", name: `Relic ${i}` }));
    out.push(card({ seat, kind: "other", types: "Enchantment", name: "Leyline of Sanctity" }));
  }
  return out;
}

function fan(n: number, side: Side): FanCard[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `fan:${side}:${i}`,
    side,
    zone: "graveyard" as const,
    how: "cast" as const,
    mine: side === "viewer",
    name: `Flashback ${i}`,
    kind: "other",
    types: "Sorcery",
    power: null,
    toughness: null,
    manaCost: null,
    art: null,
    crop: null,
    faceDown: false,
    known: true,
    time: null,
    square: null,
    at: i,
  }));
}

const TABLES = [
  { lands: 3, creatures: 3, others: 0 },
  { lands: 8, creatures: 4, others: 2 },
  // A full land row and a crowded corner.
  { lands: 16, creatures: 9, others: 6 },
];

/** Everything a companion must stay clear of, for one board. */
function clearOf(
  v: Viewport,
  sides: CompanionSides | undefined,
  t: (typeof TABLES)[number],
  handN: number,
  fanN: number,
): { what: string; r: R }[] {
  const g = withCompanions(geometry(v), sides);
  const hand = Array.from({ length: handN }, (_, i) => ({ id: `hand:${i}` }));
  const theirs = Array.from({ length: handN }, (_, i) => ({ id: `theirs:${i}` }));
  const fans = [...fan(fanN, "viewer"), ...fan(fanN, "opponent")];
  const keepRight = fanReach({ viewer: fanN, opponent: fanN }, g);
  const input: LayoutInput = {
    battlefield: table(t.lands, t.creatures, t.others),
    hand,
    opponentHand: theirs,
    viewerSeat: 1,
    keepRight,
    companions: sides,
  };
  const l = layout(input, v);
  expect(l.geometry.companions).toEqual(g.companions);
  const out: { what: string; r: R }[] = [];
  for (const slot of l.slots)
    for (const id of slot.ids) {
      const b = l.boxes.get(id)!;
      out.push({ what: `${slot.row} ${id}`, r: drawn(b, TAPPED_ORIGIN) });
    }
  for (const slot of l.slots) out.push({ what: `${slot.row} slot`, r: slot.box });
  for (const h of hand) {
    const b = l.boxes.get(h.id)!;
    out.push({ what: `hand ${h.id}`, r: drawn(b, HAND_ORIGIN) });
    const read = handReadBox(b, g, "viewer", handKeep(g, "viewer", keepRight.viewer));
    out.push({ what: `hand ${h.id} read`, r: drawn(read, HAND_ORIGIN) });
  }
  for (const h of theirs) {
    const b = l.boxes.get(h.id)!;
    out.push({ what: `their hand ${h.id}`, r: drawn(b, OPPONENT_HAND_ORIGIN) });
    const read = handReadBox(b, g, "opponent", handKeep(g, "opponent", keepRight.opponent));
    out.push({ what: `their hand ${h.id} read`, r: drawn(read, OPPONENT_HAND_ORIGIN) });
  }
  for (const [id, b] of fanBoxes(fans, g)) out.push({ what: `fan ${id}`, r: b });
  for (const m of fanMore(fans, g)) out.push({ what: `fan Open Pile ${m.side}`, r: m.box });
  for (const scale of [STACK_SCALE, STACK_READ_SCALE])
    for (let count = 1; count <= 8; count++) {
      const spots = stackSpotBoxes(g, count, scale);
      const where = `x${scale} ${count} on the stack`;
      spots.forEach((b, i) => out.push({ what: `${where}: card ${i}`, r: b }));
      for (const b of stackBadgeRects(spots, g.cardH))
        out.push({ what: `${where}: badge`, r: rect(b) });
      const cast = castingStackBox(g, count, scale);
      out.push({
        what: `${where}: the casting card and its pay row`,
        r: { x: cast.x, y: cast.y, w: cast.w, h: cast.h + UNDER },
      });
    }
  return out;
}

describe("the companion's column is kept clear", () => {
  const CASES = SCREENS.flatMap((screen) =>
    (["companion", "commander", "partners", "partners companion"] as const).map((what) => ({
      screen,
      what,
    })),
  );
  for (const { screen, what } of CASES)
    it(`${screen.width}x${screen.height}, ${what}: neither block meets a card, a hand, a fan, the stack or the pay row`, () => {
      const s = uiScaleFor(screen.height);
      for (const v of [{ width: screen.width / s, height: screen.height / s }, screen]) {
        const g = geometry(v);
        const both: CompanionSides = { viewer: what, opponent: what };
        for (const t of TABLES)
          for (const handN of [0, 7, 12, 30])
            for (const fanN of [0, 3, 7]) {
              const things = clearOf(v, both, t, handN, fanN);
              for (const side of ["viewer", "opponent"] as const) {
                const c = companionRect(g, side, what);
                const where = `${v.width}x${v.height} ${side}, ${t.lands} lands, hand ${handN}, fan ${fanN}`;
                // On the table beside its plate: never under the rail's plate.
                expect(c.x, where).toBeGreaterThan(g.play.x);
                expect(c.x + c.w, where).toBeLessThanOrEqual(g.rail.x + g.height / 900);
                for (const thing of things)
                  expect(meets(c, thing.r), `${where}: over ${thing.what}`).toBe(false);
              }
            }
      }
    });

  it("no companion: the table is as it was", () => {
    for (const screen of SCREENS) {
      const g = geometry(screen);
      expect(withCompanions(g, undefined)).toBe(g);
      expect(withCompanions(g, {})).toBe(g);
      expect(stackLane(g)).toEqual({ top: -Infinity, bottom: Infinity });
      expect(handKeep(g, "opponent", 12)).toBe(12);
      // Yours is clear of the corner buttons too.
      const corner = cornerButtons(g);
      expect(handKeep(g, "viewer", 12)).toBeGreaterThan(corner.x + corner.w);
    }
  });

  it("bite: without the kept column the corner's cards run under the companion", () => {
    const v = { width: 1920, height: 1080 };
    const g = geometry(v);
    const c = companionRect(g, "viewer");
    const things = clearOf(v, undefined, TABLES[1]!, 7, 0);
    expect(things.some((thing) => meets(c, thing.r))).toBe(true);
  });
});

describe("game.css draws the block companion.ts measures", () => {
  const css = withLookTokens(gameText("game.css"));
  const rule = (selector: string) => {
    const at = css.indexOf(`\n${selector} {`);
    expect(at, selector).toBeGreaterThan(-1);
    return css.slice(at, css.indexOf("}", at));
  };
  it("the block, the card, the two lines, and where it stands from the plate", () => {
    const block = rule(".gs-companion");
    expect(block).toContain(`width: ${COMPANION_W}px;`);
    expect(block).toContain(`height: ${COMPANION_H}px;`);
    expect(block).toContain(`right: calc(100% + ${EDGE_GAP}px);`);
    expect(block).toContain(`top: ${COMPANION_TOP}px;`);
    expect(block).toContain("gap: 4px;");
    // Yours stands from your plate's bottom, which never moves.
    expect(rule(".gs-seat-viewer .gs-companion")).toContain(`bottom: ${COMPANION_TOP}px;`);
    const cardRule = rule(".gs-companion-card");
    expect(cardRule).toContain(`width: ${COMPANION_CARD_W}px;`);
    expect(cardRule).toContain(`--card-h: ${COMPANION_CARD_H}px;`);
    const key = rule(".gs-companion-key");
    expect(key).toContain(`line-height: ${COMPANION_LINE_H}px;`);
    expect(key).toContain("white-space: nowrap;");
    // (The plate it is measured from: plateRows.test.tsx.)
  });
});

describe("the commander's box, as commander.css draws it", () => {
  const css = withLookTokens(gameText("game.css"));
  const rule = (selector: string) => {
    const at = css.indexOf(`\n${selector} {`);
    expect(at, selector).toBeGreaterThan(-1);
    return css.slice(at, css.indexOf("}", at));
  };
  it("its size, its place and its card's", () => {
    const { w, h, gap, end } = BESIDE.commander;
    const box = rule(".gs-command");
    for (const line of [
      `width: ${w}px;`,
      `height: ${h}px;`,
      `right: calc(100% + ${gap}px);`,
      `top: ${end}px;`,
      // Under the 3px edge and the heading's row stands the card.
      `grid-template-rows: ${COMMAND_CARD_TOP - 3}px 1fr;`,
    ])
      expect(box).toContain(line);
    expect(rule(".gs-command-two")).toContain(`width: ${BESIDE.partners.w}px;`);
    expect(rule(".gs-command-card")).toContain(`width: ${COMMAND_CARD_W}px;`);
    // A companion waits left of the box.
    for (const [box, of] of [
      ["commander", ".gs-command"],
      ["partners", ".gs-command-two"],
    ] as const)
      expect(rule(`.gs-companion:has(~ ${of})`)).toContain(
        `right: calc(100% + ${gap + BESIDE[box].w + COMPANION_GAP}px);`,
      );
    expect(rule(".gs-command-card")).toContain(`--card-h: ${COMMAND_CARD_H}px;`);
  });
});

describe("the sides the board keeps clear", () => {
  const cardOf = (over: Record<string, unknown>) => over as never;
  it("a commander's owner's side, wider for two partners", () => {
    const commanders = [cardOf({ seat: 2 }), cardOf({ seat: 1 }), cardOf({ seat: 2 })];
    expect(companionSides({ seat: 1, commanders })).toEqual({
      viewer: "commander",
      opponent: "partners",
    });
    const companions = [cardOf({ id: "c1", seat: 1 }), cardOf({ id: "c2", seat: 2 })];
    expect(companionSides({ seat: 1, commanders, companions })).toEqual({
      viewer: "commander companion",
      opponent: "partners companion",
    });
  });
  it("a companion's owner's side", () => {
    expect(companionSides({ seat: 1, companions: [] })).toEqual({});
    expect(
      companionSides({ seat: 1, companions: [cardOf({ id: "c1", seat: 2, owner: 2 })] }),
    ).toEqual({ opponent: "companion" });
    expect(
      companionSides({
        seat: 1,
        companions: [cardOf({ id: "c1", seat: 1 }), cardOf({ id: "c2", seat: 2 })],
      }),
    ).toEqual({ viewer: "companion", opponent: "companion" });
  });
});
