// The battlefield bridge — BATTLEFIELD_RENDERING.md §6 tier 2, §7 steps 3
// and 4; PHASE_07 §7.42, §7.44, PHASE 7 AMENDMENTS 4, 5 and 6.
//
// layout() is proven by its Vitest suite (tier 1). This proves the
// RENDERER obeys it, through the real path: the real server, a real
// browser, the real CSS. For seeded synthetic boards at several window
// sizes, every drawn card's bounding box must equal the box layout()
// computes for that same board and window -- so the maths and the pixels
// cannot drift apart without this failing.
//
// It then checks, on the boxes the browser actually drew, what Amendment 4
// promised the owner: no card covers a card in another line, and nothing
// crosses the divider -- and, spec 0040, that a tapped card's corners stay
// inside its line with nothing clipped. And, step 4,
// that after any change the board MOVES and then settles exactly there;
// step 5, that the lines and combat effects follow the game.

import { expect, test, type Page } from "@playwright/test";
import { signIn } from "./helpers";
import {
  COMBAT_SCRIPT_LENGTH,
  applyChanges,
  combatScript,
  syntheticBoard,
  syntheticFans,
  type SyntheticBoard,
} from "../src/battlefield/dev/fixture";
import { fanBoxes, fanMore, fanReach } from "../src/battlefield/board/pileFan";
import { HAND_ORIGIN, TAPPED_ORIGIN, type RowId } from "../src/battlefield/board/sizes";
import { geometry } from "../src/battlefield/board/geometry";
import { inCombat } from "../src/battlefield/board/membership";
import { landAnchor } from "../src/battlefield/board/landRow";
import { layout } from "../src/battlefield/board/layout";
import { type Box, type LayoutInput } from "../src/battlefield/board/layoutTypes";
import {
  LIFE_R,
  MOVE_MS,
  SWEEP_MS,
  fateMs,
  anchors,
  handReadBox,
  handRiseBox,
} from "../src/battlefield/motion/motion";
import { STACK_READ_SCALE, stackSpotBoxes, studY } from "../src/battlefield/motion/stackPlaces";
import { TIP_GAP } from "../src/battlefield/motion/arcs";

type Point = [number, number];

/** A box's four drawn corners: rotated about its origin, as CSS does. */
function corners(box: Box, origin: { x: number; y: number }): Point[] {
  const px = box.x + origin.x * box.w;
  const py = box.y + origin.y * box.h;
  const t = (box.rotation * Math.PI) / 180;
  const cos = Math.cos(t);
  const sin = Math.sin(t);
  return (
    [
      [box.x, box.y],
      [box.x + box.w, box.y],
      [box.x + box.w, box.y + box.h],
      [box.x, box.y + box.h],
    ] as Point[]
  ).map(([x, y]) => {
    const dx = x - px;
    const dy = y - py;
    return [px + dx * cos - dy * sin, py + dx * sin + dy * cos];
  });
}

function bounds(points: Point[]) {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  return {
    left: Math.min(...xs),
    top: Math.min(...ys),
    right: Math.max(...xs),
    bottom: Math.max(...ys),
  };
}

/** How deep two convex polygons overlap (0 if they do not). */
function overlap(p: Point[], q: Point[]): number {
  if (p.length < 3 || q.length < 3) return 0;
  let least = Infinity;
  for (const poly of [p, q]) {
    for (let i = 0; i < poly.length; i++) {
      const [x1, y1] = poly[i]!;
      const [x2, y2] = poly[(i + 1) % poly.length]!;
      const length = Math.hypot(x2 - x1, y2 - y1);
      if (length === 0) continue;
      const nx = (y1 - y2) / length;
      const ny = (x2 - x1) / length;
      const span = (points: Point[]) => {
        const v = points.map(([x, y]) => x * nx + y * ny);
        return [Math.min(...v), Math.max(...v)] as const;
      };
      const [a1, b1] = span(p);
      const [a2, b2] = span(q);
      const depth = Math.min(b1, b2) - Math.max(a1, a2);
      if (depth <= 0) return 0;
      least = Math.min(least, depth);
    }
  }
  return least;
}

interface Drawn {
  id: string;
  zone: string;
  tag: boolean;
  attachedTo: string | null;
  rect: { left: number; top: number; right: number; bottom: number };
}

interface Seen {
  width: number;
  height: number;
  nameFont: number | null;
  cardH: number | null;
  ghosts: number;
  moving: number;
  drawn: Drawn[];
}

/** What the browser drew: every button's box, and what is still moving. */
function readBoard(page: Page): Promise<Seen> {
  return page.evaluate(() => {
    const board = document.querySelector<HTMLElement>('[data-testid="battlefield"]')!;
    const name = document.querySelector<HTMLElement>(".bf-name");
    const slot = document.querySelector<HTMLElement>(".bf-slot");
    // Not the stack's cards (owner 2026-10-21): those are drawn beside the
    // layout, at the play area's right edge, and checked with the lines.
    const drawn = [
      ...board.querySelectorAll<HTMLElement>(
        'button[data-object-id]:not([data-zone="stack"]):not(.bf-fan-face)',
      ),
    ].map((el) => {
      // A flyer's hover-sway (owner item 3) is decoration on top of its
      // place: measure the place, with the sway held still for the read.
      // Spec 0108: the sway is its wrapper's (.bf-flight), tabs and all.
      const still = el.closest<HTMLElement>(".bf-flight");
      if (still) still.style.setProperty("animation", "none");
      if (still) still.style.setProperty("translate", "none");
      const r = el.getBoundingClientRect();
      if (still) still.style.removeProperty("animation");
      if (still) still.style.removeProperty("translate");
      return {
        id: el.dataset.objectId!,
        zone: el.dataset.zone!,
        tag: el.classList.contains("bf-tag"),
        attachedTo: el.dataset.attachedTo ?? null,
        rect: { left: r.left, top: r.top, right: r.right, bottom: r.bottom },
      };
    });
    return {
      width: board.clientWidth,
      height: board.clientHeight,
      nameFont: name ? parseFloat(getComputedStyle(name).fontSize) : null,
      cardH: slot ? parseFloat(getComputedStyle(slot).height) : null,
      ghosts: board.querySelectorAll("[data-ghost-of]").length,
      // Not what plays forever on a settled card (a flyer's sway, the z's;
      // owner item 3): only motion that ends counts as moving.
      moving: document
        .getAnimations()
        .filter((a) => a.playState === "running" && a.effect?.getTiming().iterations !== Infinity)
        .length,
      drawn,
    };
  });
}

const VIEWPORTS = [
  { width: 1920, height: 947 }, // 1920x1080 in a browser window (AGENTS UI-006)
  { width: 1920, height: 1080 },
  { width: 3440, height: 1440 },
  { width: 2560, height: 1440 },
];
// [permanents, faces, seed]: empty, light, mid-game, past overflow, and
// so far past it that cards shrink.
const BOARDS: [number, number, number][] = [
  [0, 0, 1],
  [12, 10, 7],
  [40, 30, 1],
  [90, 30, 3],
  [200, 30, 3],
];
const TOLERANCE = 0.1; // px: sub-pixel rounding, nothing more
/** F-0076-D: how many badges the sweep measured (it must reach some). */
let badgesSeen = 0;
/** F-0093-C: how many land cards the sweep measured against the anchor. */
let landsSeen = 0;
/** F-0085-D, 4 A: how many gained-ability squares and held tabs the sweep measured. */
let kwMarksSeen = 0;
let heldTabsSeen = 0;

/**
 * Everything wrong with what is on screen, against layout() for `board`.
 * Collected, then asserted once per board: a 200-card board makes tens of
 * thousands of comparisons, and one failure list reads better.
 */
async function differences(
  page: Page,
  board: SyntheticBoard,
  viewport: { width: number; height: number },
  checkCorners: boolean,
  /** Spec 0087 -- the fans' reach, when the board has them (the hand keeps clear). */
  keepRight?: { viewer: number; opponent: number },
  /** Spec 0093 -- each side's land row as the board before left it (the board remembers it). */
  previousLands?: LayoutInput["previousLands"],
): Promise<{ wrong: string[]; shrunk: number; seen: Seen }> {
  const seen = await readBoard(page);
  const wrong: string[] = [];
  if (seen.width !== viewport.width || seen.height !== viewport.height)
    wrong.push(`the board is ${seen.width}x${seen.height}, not the window`);
  const expected = layout({ ...board, keepRight, previousLands }, viewport);
  const byId = new Map(seen.drawn.map((d) => [d.id, d]));
  if (byId.size !== seen.drawn.length) wrong.push("an id is drawn twice");
  if (seen.ghosts > 0) wrong.push(`${seen.ghosts} ghost(s) still on the board`);
  let shrunk = 0;

  // Every slot's lead card and every hand card: drawn where layout() says,
  // to a tenth of a pixel. Pile members are not drawn.
  const placed: {
    id: string;
    row: RowId;
    band: { top: number; bottom: number };
    poly: Point[];
  }[] = [];
  const lines = new Map(expected.lines.map((l) => [l.id, l.rect]));
  const check = (id: string, box: Box, origin: { x: number; y: number }) => {
    const d = byId.get(id);
    if (!d) {
      wrong.push(`${id} is not drawn`);
      return null;
    }
    const want = bounds(corners(box, origin));
    for (const side of ["left", "top", "right", "bottom"] as const) {
      if (Math.abs(d.rect[side] - want[side]) >= TOLERANCE)
        wrong.push(`${d.id}: ${side} is ${d.rect[side]}, layout() says ${want[side]}`);
    }
    return d;
  };
  for (const slot of expected.slots) {
    if (slot.box.scale < 1) shrunk++;
    const d = check(slot.ids[0]!, slot.box, TAPPED_ORIGIN);
    if (!d) continue;
    if (d.zone !== slot.row) wrong.push(`${d.id} is in ${d.zone}, not ${slot.row}`);
    for (const member of slot.ids.slice(1))
      if (byId.has(member)) wrong.push(`pile member ${member} is drawn`);
    // Auras and Equipment: a tag on its host (AMENDMENT 4).
    for (const id of slot.attached) {
      const tag = byId.get(id);
      if (!tag?.tag || tag.attachedTo !== slot.ids[0])
        wrong.push(`${id} is not a name tag on ${slot.ids[0]}`);
    }
    const rect = lines.get(slot.row)!;
    placed.push({
      id: d.id,
      row: slot.row,
      band: { top: rect.y, bottom: rect.y + rect.h },
      poly: corners(slot.box, TAPPED_ORIGIN),
    });
  }
  for (const card of board.hand) check(card.id, expected.boxes.get(card.id)!, HAND_ORIGIN);
  const drawnCards = seen.drawn.filter((d) => !d.tag).length;
  if (drawnCards !== expected.slots.length + board.hand.length)
    wrong.push(
      `${drawnCards} cards drawn, layout() has ${expected.slots.length + board.hand.length}`,
    );

  // AMENDMENT 4, measured: no card covers a card of another line, and no
  // card reaches past the divider.
  const half = viewport.height / 2;
  for (let i = 0; i < placed.length; i++) {
    const a = placed[i]!;
    const ys = a.poly.map((p) => p[1]);
    const opponent = a.row.startsWith("opponent");
    if (opponent ? Math.max(...ys) > half + TOLERANCE : Math.min(...ys) < half - TOLERANCE)
      wrong.push(`${a.id} crosses the divider`);
    for (let j = i + 1; j < placed.length; j++) {
      const b = placed[j]!;
      if (a.row === b.row) continue; // a squeezed line overlaps by design (§7.51)
      const depth = overlap(a.poly, b.poly);
      if (depth >= 0.5) wrong.push(`${a.id} (${a.row}) covers ${b.id} (${b.row}) by ${depth}px`);
    }
  }

  // Spec 0040: a tapped card's corners stay inside its line (a 5-degree
  // tilt is at most half a pixel taller than it at 1080), and nothing is
  // clipped to make that so.
  if (checkCorners) {
    for (const a of placed) {
      const ys = a.poly.map((p) => p[1]);
      const slack = 0.005 * (a.band.bottom - a.band.top) + TOLERANCE;
      if (Math.min(...ys) < a.band.top - slack || Math.max(...ys) > a.band.bottom + slack)
        wrong.push(`${a.id} leaves its line ${a.row}`);
    }
    const clipped = await page.evaluate(
      () =>
        [...document.querySelectorAll<HTMLElement>(".bf-slot")].filter(
          (el) => getComputedStyle(el).clipPath !== "none",
        ).length,
    );
    if (clipped > 0) wrong.push(`${clipped} card(s) clipped`);

    // F-0076-D: the counter badges stay on their card, above the bottom
    // bar, and cover neither the name, the x N pile number, the P/T nor a
    // land's mana symbols, the state word or the zZz -- at every size the sweep reaches. Measured in
    // the card's own (unrotated) frame, so tapped cards count too.
    const badges = await page.evaluate(() => {
      const out: string[] = [];
      let seen = 0;
      const frame = (el: HTMLElement, card: HTMLElement) => {
        let x = 0;
        let y = 0;
        for (let e: HTMLElement | null = el; e && e !== card; e = e.offsetParent as HTMLElement) {
          x += e.offsetLeft;
          y += e.offsetTop;
          // Each box's own translate on the way up: the mana pill is centred
          // by one, and spec 0178's middle strip by translateY(-50%) on its
          // box, not on its sigils. Read from the sigil alone, the strip
          // was half a sigil lower than drawn (CI run 48819142537: "a badge
          // covers bf-mark-strip" where the two stood clear).
          const m = new DOMMatrix(getComputedStyle(e).transform);
          x += m.e;
          y += m.f;
        }
        return { l: x, t: y, r: x + el.offsetWidth, b: y + el.offsetHeight };
      };
      const meets = (a: ReturnType<typeof frame>, b: ReturnType<typeof frame>) =>
        Math.min(a.r, b.r) - Math.max(a.l, b.l) > 0.5 &&
        Math.min(a.b, b.b) - Math.max(a.t, b.t) > 0.5;
      for (const card of document.querySelectorAll<HTMLElement>("button.bf-card")) {
        const items = [
          ...card.querySelectorAll<HTMLElement>(".bf-badges .bf-badge, .bf-badges .bf-mark"),
        ];
        if (items.length === 0) continue;
        const id = card.dataset.objectId;
        // Spec 0076 item 5: not under the middle strip (spec 0178: the
        // attacking, blocking and tapped sigils), the zZz or haste either.
        const others = [
          ".bf-bar-top",
          ".bf-bar-bottom",
          ".bf-pile",
          ".bf-makes",
          ".bf-pt",
          ".bf-strip .bf-mark",
          ".bf-zz",
          ".bf-haste",
        ]
          .flatMap((s) => [...card.querySelectorAll<HTMLElement>(s)])
          .map((el) => [el.className, frame(el, card)] as const);
        for (const item of items) {
          seen++;
          const r = frame(item, card);
          if (
            r.l < -0.5 ||
            r.t < -0.5 ||
            r.r > card.offsetWidth + 0.5 ||
            r.b > card.offsetHeight + 0.5
          )
            out.push(`${id}: a badge leaves its card`);
          for (const [what, o] of others)
            if (meets(r, o)) out.push(`${id}: a badge covers ${what}`);
          if (item.offsetHeight < 12) out.push(`${id}: a badge is ${item.offsetHeight}px tall`);
          for (const other of items)
            if (other !== item && meets(r, frame(other, card)))
              out.push(`${id}: two badges overlap`);
        }
        // The middle strip, the zZz and the rest paint over the badges.
        const column = card.querySelector(".bf-badges");
        if (!column) continue;
        for (const mark of card.querySelectorAll(
          ".bf-strip, .bf-zz, .bf-haste, .bf-pile, .bf-makes",
        ))
          if (!(column.compareDocumentPosition(mark) & Node.DOCUMENT_POSITION_FOLLOWING))
            out.push(`${id}: the badges are drawn over ${mark.className}`);
      }
      return { out, seen };
    });
    wrong.push(...badges.out);
    badgesSeen += badges.seen;

    // F-0085-D: the protection and gained-ability squares are measured with
    // the badges above (never on the name, the P/T, the state word or each
    // other); count them, and the held cards' picture tabs (4 A), which
    // stand on their holder's edge and never on another card.
    const held = await page.evaluate(() => {
      const out: string[] = [];
      const cards = [...document.querySelectorAll<HTMLElement>("button.bf-card")];
      const tabs = [...document.querySelectorAll<HTMLElement>(".bf-tag-held")];
      for (const tab of tabs) {
        const t = tab.getBoundingClientRect();
        const by = tab.dataset.heldBy;
        for (const card of cards) {
          if (card.dataset.objectId === by) continue;
          const r = card.getBoundingClientRect();
          const w = Math.min(t.right, r.right) - Math.max(t.left, r.left);
          const h = Math.min(t.bottom, r.bottom) - Math.max(t.top, r.top);
          if (w > 0.5 && h > 0.5)
            out.push(`${by}'s held tab covers ${card.dataset.objectId} by ${w.toFixed(1)}px`);
        }
      }
      return { out, tabs: tabs.length, marks: document.querySelectorAll(".bf-mark-kw").length };
    });
    wrong.push(...held.out);
    heldTabsSeen += held.tabs;
    kwMarksSeen += held.marks;
  }
  return { wrong, shrunk, seen };
}

function watchErrors(page: Page): string[] {
  const problems: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") problems.push(`console.error: ${m.text()}`);
  });
  page.on("pageerror", (e) => problems.push(`uncaught: ${e.message}`));
  return problems;
}

test("the drawn battlefield is exactly layout()'s, and keeps Amendment 4 and spec 0040", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const problems = watchErrors(page);
  await signIn(page);
  let shrunk = 0;

  for (const viewport of VIEWPORTS) {
    await page.setViewportSize(viewport);
    for (const [permanents, faces, seed] of BOARDS) {
      const where = `${permanents} permanents, seed ${seed}, ${viewport.width}x${viewport.height}`;
      await page.goto(`/dev/board?permanents=${permanents}&faces=${faces}&seed=${seed}`);
      await expect(page.locator(".bf-dev-note")).toContainText("Not a game");
      await page.locator(".bf-slot").first().waitFor();

      const result = await differences(
        page,
        syntheticBoard(permanents, faces, seed),
        viewport,
        true,
      );
      shrunk += result.shrunk;
      expect(result.wrong, where).toEqual([]);

      // F-0093-C: no land drawn across the spot (a 7-card hand's left edge),
      // tilt included -- left of it, or (Amendment 1) wholly right of it,
      // whether or not the others share the land line (spec 0150: the lands
      // are laid as with no others) -- both sides, at every size. Order and
      // mirror: layout.test.ts.
      const anchor = landAnchor(geometry(viewport));
      const drawnLands = await page.evaluate(() =>
        [
          ...document.querySelectorAll<HTMLElement>(
            '.bf-cards button[data-object-id][data-zone*=":land-"]',
          ),
        ].map((b) => {
          const r = b.getBoundingClientRect();
          return { zone: b.dataset["zone"]!, left: r.left, right: r.right };
        }),
      );
      landsSeen += drawnLands.length;
      for (const l of drawnLands) {
        expect(
          l.right <= anchor + 0.5 || l.left >= anchor - 0.5,
          `${where}: a land (${l.zone}, ${l.left.toFixed(1)}-${l.right.toFixed(1)}) across the spot ${anchor.toFixed(1)}`,
        ).toBe(true);
      }

      // AMENDMENT 5: card text at 0.075 of the card's height.
      if (result.seen.nameFont !== null) {
        expect(result.seen.nameFont).toBeCloseTo(0.075 * result.seen.cardH!, 1);
      }
    }
  }
  expect(shrunk, "some board exercised the scale floor (§7.51)").toBeGreaterThan(0);
  expect(badgesSeen, "the sweep measured counter badges (F-0076-D)").toBeGreaterThan(0);
  expect(landsSeen, "the sweep measured lands against the anchor (F-0093-C)").toBeGreaterThan(0);
  expect(
    kwMarksSeen,
    "the sweep measured protection and gained squares (F-0085-D)",
  ).toBeGreaterThan(0);
  expect(heldTabsSeen, "the sweep measured held cards' tabs (F-0085-E)").toBeGreaterThan(0);
  expect(problems, "browser reported errors").toEqual([]);
});

test("spec 0087: the fans stand where pileFan says, inside the table, covering no hand card", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const problems = watchErrors(page);
  await signIn(page);
  let fansSeen = 0;
  // Amendment 2: the nearest a fan (its sign included) comes to a table card, vertically.
  let nearest = Infinity;
  let moreSeen = 0;
  // Spec 0106 (F-0106-G): each size's fan card height, to prove the geometry changed.
  const heights = new Set<number>();
  // [permanents, faces, seed, viewer fan, opponent fan]: a light board, a
  // busy one with a full hand, fans past seven places ("+N", spec 0106),
  // and full boards whose land lines reach the column (Amendment 2); fans
  // of 1, 3, 6 and 9 cards (TEST-008).
  const FANNED: [number, number, number, number, number][] = [
    [12, 10, 7, 1, 3],
    [40, 30, 1, 3, 6],
    [90, 30, 3, 9, 12],
    [200, 30, 3, 6, 9],
  ];
  for (const viewport of VIEWPORTS) {
    await page.setViewportSize(viewport);
    for (const [permanents, faces, seed, mine, theirs] of FANNED) {
      const where = `${permanents} permanents, fans ${mine}+${theirs}, ${viewport.width}x${viewport.height}`;
      await page.goto(
        `/dev/board?permanents=${permanents}&faces=${faces}&seed=${seed}&fans=${mine},${theirs}`,
      );
      await expect(page.locator(".bf-dev-note")).toContainText("Not a game");
      await page.locator("[data-fan-card]").first().waitFor();
      const g = geometry(viewport);
      const fans = syntheticFans(mine, theirs);
      const keep = fanReach({ viewer: mine, opponent: theirs }, g);
      const board = syntheticBoard(permanents, faces, seed);
      // The table and the hand: still exactly layout()'s, the hand closed up for the fan.
      const result = await differences(page, board, viewport, false, keep);
      expect(result.wrong, where).toEqual([]);
      const drawn = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>("[data-fan-card], [data-fan-more]")].map(
          (el) => {
            const r = el.querySelector("button")!.getBoundingClientRect();
            const sign = el.querySelector("[data-sign]")?.getBoundingClientRect();
            const name = el.querySelector(".bf-name")?.getBoundingClientRect();
            return {
              id: el.dataset.fanCard ?? `more:${el.dataset.fanMore}`,
              more: el.dataset.fanMore !== undefined,
              count: Number(el.dataset.fanCount ?? 0),
              side: el.dataset.fanSide ?? el.dataset.fanMore!,
              rect: { left: r.left, top: r.top, right: r.right, bottom: r.bottom },
              sign: !!sign,
              signRect: sign
                ? { left: sign.left, top: sign.top, right: sign.right, bottom: sign.bottom }
                : null,
              name:
                name && name.width > 0
                  ? {
                      left: name.left,
                      top: name.top,
                      right: name.right,
                      bottom: name.bottom,
                      text: el.querySelector(".bf-name")!.textContent ?? "",
                      cut: (() => {
                        const n = el.querySelector<HTMLElement>(".bf-name")!;
                        return n.scrollWidth > n.clientWidth + 0.5;
                      })(),
                    }
                  : null,
              // The whole fan card as drawn: the card and its corner sign.
              all: {
                left: Math.min(r.left, sign?.left ?? r.left),
                top: Math.min(r.top, sign?.top ?? r.top),
                right: Math.max(r.right, sign?.right ?? r.right),
                bottom: Math.max(r.bottom, sign?.bottom ?? r.bottom),
              },
            };
          },
        ),
      );
      const want = fanBoxes(fans, g);
      const more = fanMore(fans, g);
      expect(drawn.length, where).toBe(want.size + more.length);
      fansSeen += drawn.length;
      moreSeen += more.length;
      const wrong: string[] = [];
      const hands = board.hand.map((c) =>
        corners(layout({ ...board, keepRight: keep }, viewport).boxes.get(c.id)!, HAND_ORIGIN),
      );
      const slots = layout({ ...board, keepRight: keep }, viewport).slots;
      const table = slots.map((slot) => corners(slot.box, TAPPED_ORIGIN));
      const tableIds = slots.map((slot) => slot.ids[0]!);
      for (const d of drawn) {
        const m = d.more ? more.find((x) => `more:${x.side}` === d.id) : undefined;
        if (d.more) {
          if (!m) {
            wrong.push(`${d.id}: a "+N" pileFan does not draw`);
            continue;
          }
          if (d.count !== m.count) wrong.push(`${d.id}: +${d.count}, pileFan says +${m.count}`);
        }
        const box = m ? m.box : want.get(d.id)!;
        heights.add(Math.round(box.h));
        for (const [side, v] of [
          ["left", box.x],
          ["top", box.y],
          ["right", box.x + box.w],
          ["bottom", box.y + box.h],
        ] as const)
          if (Math.abs(d.rect[side] - v) >= TOLERANCE)
            wrong.push(`${d.id}: ${side} is ${d.rect[side]}, pileFan says ${v}`);
        if (!d.more && !d.sign) wrong.push(`${d.id} has no corner sign`);
        // Spec 0106: the sign inside its card's box; the name ends before it.
        if (d.signRect) {
          const s = d.signRect;
          if (
            s.left < d.rect.left - 0.5 ||
            s.right > d.rect.right + 0.5 ||
            s.top < d.rect.top - 0.5 ||
            s.bottom > d.rect.bottom + 0.5
          )
            wrong.push(`${d.id}: its sign stands outside the card`);
          // Amendment 1: the sign under the name bar, never over the name.
          const n = d.name;
          if (
            n &&
            Math.min(n.right, s.right) - Math.max(n.left, s.left) > 0.5 &&
            Math.min(n.bottom, s.bottom) - Math.max(n.top, s.top) > 0.5
          )
            wrong.push(`${d.id}: its sign covers its name`);
          // Amendment 1 (owner 2026-11-19): the real flashback names read whole.
          if (n?.cut && /^(Think Twice|Deep Analysis|Dream Twist)$/.test(n.text))
            wrong.push(`${d.id}: "${n.text}" is cut`);
        }
        // Inside the table, sign included: never on the column (the plates, the act button).
        if (d.all.right > g.rail.x + TOLERANCE) wrong.push(`${d.id} reaches the column`);
        if (d.all.top < -TOLERANCE || d.all.bottom > viewport.height + TOLERANCE)
          wrong.push(`${d.id} is off the screen`);
        const poly: Point[] = [
          [d.rect.left, d.rect.top],
          [d.rect.right, d.rect.top],
          [d.rect.right, d.rect.bottom],
          [d.rect.left, d.rect.bottom],
        ];
        hands.forEach((h, i) => {
          const depth = overlap(poly, h);
          if (depth >= 0.5)
            wrong.push(`${d.id} covers hand card ${board.hand[i]!.id} by ${depth}px`);
        });
        // Amendment 2 (owner, 2026-11-14): never over the land line or any table
        // card, sign included -- 0 px allowed.
        const whole: Point[] = [
          [d.all.left, d.all.top],
          [d.all.right, d.all.top],
          [d.all.right, d.all.bottom],
          [d.all.left, d.all.bottom],
        ];
        table.forEach((t, i) => {
          const depth = overlap(whole, t);
          if (depth > 0)
            wrong.push(`${d.id} covers table card ${tableIds[i]} by ${depth.toFixed(2)}px`);
          // The vertical gap, to cards under or over the fan (sharing its x-range).
          const xs = t.map((pt) => pt[0]);
          if (Math.max(...xs) <= d.all.left || Math.min(...xs) >= d.all.right) return;
          const ys = t.map((pt) => pt[1]);
          const gap =
            d.side === "viewer" ? d.all.top - Math.max(...ys) : Math.min(...ys) - d.all.bottom;
          nearest = Math.min(nearest, gap);
        });
        // Spec 0106: no two fan places overlap (0 px).
        for (const e of drawn) {
          if (e === d || e.side !== d.side) continue;
          const w = Math.min(d.rect.right, e.rect.right) - Math.max(d.rect.left, e.rect.left);
          const h = Math.min(d.rect.bottom, e.rect.bottom) - Math.max(d.rect.top, e.rect.top);
          if (w > 0.5 && h > 0.5) wrong.push(`${d.id} overlaps ${e.id} by ${w.toFixed(1)}px`);
        }
      }
      expect(wrong, where).toEqual([]);
    }
  }
  expect(fansSeen, "the sweep measured fan cards").toBeGreaterThan(0);
  expect(moreSeen, 'the sweep measured "+N" places (spec 0106)').toBeGreaterThan(0);
  // TEST-007: the fan's size really changed with the screen.
  expect(heights.size, `fan heights seen: ${[...heights].join(", ")}`).toBeGreaterThan(1);
  console.log(
    `spec 0087, Amendment 2: the nearest a fan comes to a table card: ${nearest.toFixed(1)}px clear`,
  );
  expect(problems, "browser reported errors").toEqual([]);
});

test("after every change the board moves, then settles exactly where layout() says", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const problems = watchErrors(page);
  await signIn(page);
  const viewport = { width: 1920, height: 1080 };
  await page.setViewportSize(viewport);
  const start = syntheticBoard(40, 30, 1);
  await page.goto("/dev/board?permanents=40&faces=30&seed=1");
  await page.locator(".bf-slot").first().waitFor();
  // The longest a change takes: a card leaving the table first shows it
  // was defeated or exiled (Phase 10 A-04/A-05), after a wipe's flash
  // (A-07), then Glides.
  const settled = MOVE_MS + Math.max(fateMs("defeated"), fateMs("exiled")) + SWEEP_MS + 250;

  let moved = 0;
  const steps = 16;
  // Spec 0093: the board remembers each side's land row from one change to
  // the next (a land that taps leaves the others in place), so layout()
  // is followed through the same changes.
  let rows = layout(start, viewport).lands;
  for (let n = 1; n <= steps; n++) {
    const step = applyChanges(start, n, 1);
    const before = rows;
    rows = layout({ ...step.board, previousLands: before }, viewport).lands;
    await page.getByRole("button", { name: "Next change" }).click();
    await expect(page.locator(".bf-dev-note")).toContainText(`change ${n} `);
    // Right after the change, something is on its way (AMENDMENT 6)...
    if ((await readBoard(page)).moving > 0) moved++;
    // ...and once it has had time to get there, nothing is, and the board
    // is exactly the new layout, ghosts gone.
    await page.waitForTimeout(settled);
    const result = await differences(page, step.board, viewport, false, undefined, before);
    expect(result.seen.moving, `change ${n} (${step.what}): still moving`).toBe(0);
    expect(result.wrong, `change ${n} (${step.what})`).toEqual([]);
  }
  // Every kind of change moves something; allow for one that found
  // nothing to do (say, no tapped land to untap).
  expect(moved, "changes that moved something").toBeGreaterThanOrEqual(steps - 2);

  // A pointed-at hand card rises a little and its reading card shows over
  // the fan (spec 0094; it was AMENDMENT 6's zoom), then both go.
  const board = applyChanges(start, steps, 1).board;
  const expected = layout({ ...board, previousLands: rows }, viewport);
  const card = board.hand[Math.floor(board.hand.length / 2)]!;
  const rest = expected.boxes.get(card.id)!;
  const handCard = page.locator(`[data-object-id="${card.id}"]`);
  const visible = bounds(corners(rest, HAND_ORIGIN));
  await page.mouse.move((visible.left + visible.right) / 2, viewport.height - 20);
  await page.waitForTimeout(settled);
  await expect(handCard).toHaveAttribute("data-zoomed", "true");
  const risen = bounds(corners(handRiseBox(rest, expected.geometry), HAND_ORIGIN));
  const r = (await handCard.boundingBox())!;
  for (const [got, want] of [
    [r.x, risen.left],
    [r.y, risen.top],
    [r.x + r.width, risen.right],
    [r.y + r.height, risen.bottom],
  ] as const) {
    expect(Math.abs(got - want)).toBeLessThan(TOLERANCE);
  }
  const want = handReadBox(rest, expected.geometry);
  const read = (await page.locator(`[data-reading="${card.id}"]`).boundingBox())!;
  for (const [got, w] of [
    [read.x, want.x],
    [read.y, want.y],
    [read.width, want.w],
    [read.height, want.h],
  ] as const) {
    expect(Math.abs(got - w)).toBeLessThan(TOLERANCE);
  }
  await page.mouse.move(viewport.width / 2, viewport.height / 2);
  await page.waitForTimeout(settled);
  await expect(handCard).not.toHaveAttribute("data-zoomed", "true");
  await expect(page.locator("[data-reading]")).toHaveCount(0);
  expect((await differences(page, board, viewport, false, undefined, rows)).wrong).toEqual([]);

  expect(problems, "browser reported errors").toEqual([]);
});

test("spec 0094: along the hand, the reading card is handReadBox's and covers no hand card", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const problems = watchErrors(page);
  await signIn(page);
  let read = 0;
  for (const viewport of [
    { width: 1920, height: 1080 },
    { width: 2560, height: 1440 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto("/dev/board?permanents=40&faces=30&seed=1");
    await page.locator(".bf-slot").first().waitFor();
    const board = syntheticBoard(40, 30, 1);
    const expected = layout(board, viewport);
    const g = expected.geometry;
    expect(board.hand.length).toBeGreaterThanOrEqual(5);
    for (const card of board.hand) {
      const rest = expected.boxes.get(card.id)!;
      // A point on the strip of it that shows (left of the next card), as
      // a player slides along: the rest box's 30% across, 40% down, tilted.
      const [px, py] = (() => {
        const c = corners(rest, HAND_ORIGIN);
        const top = [
          c[0]![0] + (c[1]![0] - c[0]![0]) * 0.3,
          c[0]![1] + (c[1]![1] - c[0]![1]) * 0.3,
        ];
        const bottom = [
          c[3]![0] + (c[2]![0] - c[3]![0]) * 0.3,
          c[3]![1] + (c[2]![1] - c[3]![1]) * 0.3,
        ];
        return [top[0]! + (bottom[0]! - top[0]!) * 0.4, top[1]! + (bottom[1]! - top[1]!) * 0.4];
      })();
      await page.mouse.move(px, py, { steps: 4 });
      await page.waitForTimeout(MOVE_MS);
      const where = `${card.id} at ${viewport.width}x${viewport.height}`;
      await expect(page.locator(`[data-object-id="${card.id}"]`), where).toHaveAttribute(
        "data-zoomed",
        "true",
      );
      const seen = await page.evaluate(
        ({ id, x, y }) => {
          const reading = document.querySelector<HTMLElement>(`[data-reading="${id}"]`);
          const under = document.elementFromPoint(x, y)?.closest("[data-object-id]");
          const r = reading?.getBoundingClientRect();
          const hands = [
            ...document.querySelectorAll<HTMLElement>('button[data-zone="viewer:hand"]'),
          ].map((b) => b.getBoundingClientRect().top);
          return {
            box: r ? { x: r.x, y: r.y, w: r.width, h: r.height } : null,
            under: under?.getAttribute("data-object-id") ?? null,
            fanTop: Math.min(...hands),
            pointerEvents: reading ? getComputedStyle(reading).pointerEvents : null,
          };
        },
        { id: card.id, x: px, y: py },
      );
      expect(seen.under, `${where}: the pointer stays on the hovered card`).toBe(card.id);
      expect(seen.box, where).not.toBeNull();
      // Spec 0170 (Standard 1, item 6): the reading card takes the pointer only
      // to hand a click to its own hand card; the pointer itself stays on the
      // hovered card (checked above), as spec 0094 asked.
      expect(seen.pointerEvents).toBe("auto");
      const want = handReadBox(rest, g);
      for (const [got, w] of [
        [seen.box!.x, want.x],
        [seen.box!.y, want.y],
        [seen.box!.w, want.w],
        [seen.box!.h, want.h],
      ] as const) {
        expect(Math.abs(got - w), where).toBeLessThan(TOLERANCE);
      }
      expect(seen.box!.y + seen.box!.h, `${where}: clear of the fan`).toBeLessThan(seen.fanTop);
      read++;
    }
  }
  expect(read).toBeGreaterThan(9);
  expect(problems, "browser reported errors").toEqual([]);
});
/** Is the point inside the convex polygon (with a little slack)? */
function inside(point: { x: number; y: number }, poly: Point[], slack = 1): boolean {
  let sign = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i]!;
    const [x2, y2] = poly[(i + 1) % poly.length]!;
    const len = Math.hypot(x2 - x1, y2 - y1);
    const side = ((x2 - x1) * (point.y - y1) - (y2 - y1) * (point.x - x1)) / len;
    if (Math.abs(side) <= slack) continue;
    const s = Math.sign(side);
    if (sign !== 0 && s !== sign) return false;
    sign = s;
  }
  return true;
}

test("lines and combat effects follow the game (Amendments 4 and 7)", async ({ page }) => {
  test.setTimeout(120_000);
  const problems = watchErrors(page);
  await signIn(page);
  const viewport = { width: 1920, height: 1080 };
  await page.setViewportSize(viewport);
  await page.goto("/dev/board?script=combat");
  await page.locator(".bf-slot").first().waitFor();

  for (let n = 1; n < COMBAT_SCRIPT_LENGTH; n++) {
    const scene = combatScript(n);
    // Laid out as the board does: with combat's piles and riders (0037).
    const laid = (s: ReturnType<typeof combatScript>) =>
      s.combat ? { ...s.board, battlefield: inCombat(s.board.battlefield, s.combat) } : s.board;
    const expected = layout(laid(scene), viewport);
    const where = anchors(expected.geometry);
    const what = `step ${n} (${scene.what})`;
    await page.getByRole("button", { name: "Next change" }).click();
    await page.mouse.move(viewport.width / 2, 40);
    await expect(page.locator(".bf-dev-note")).toContainText(`change ${n} `);

    // Damage: what plays. Phase 10 A-13 -- a combat damage step's wave plays
    // one fight at a time: every fighter's card moves (or, killed, its
    // ghost), and the numbers say what each took; a spell's is a crack (spec
    // 0083: `data-impact` on it) and a number.
    if (scene.damage) {
      const playing = await page.evaluate(() => ({
        fighters: [
          ...new Set(
            document
              .getAnimations()
              .filter((a) => a.id === "fight")
              .map((a) => {
                const target = (a.effect as KeyframeEffect).target as HTMLElement;
                return (
                  target.dataset.objectId ??
                  target.closest<HTMLElement>("[data-ghost-of]")?.dataset.ghostOf ??
                  // Spec 0108: a flyer's button is in its wrapper (.bf-flight).
                  target.querySelector<HTMLElement>(":scope > button, :scope > .bf-flight > button")
                    ?.dataset.objectId ??
                  ""
                );
              }),
          ),
        ],
        numbers: [
          ...document.querySelectorAll<HTMLElement>("[data-damage-number], [data-fight=number]"),
        ].map((e) => `${e.dataset.damageNumber ?? e.dataset.of} ${e.textContent}`),
        impacts: document.querySelectorAll("[data-impact]").length,
        sparks: document.querySelectorAll("[data-fight=hit]").length,
      }));
      const totals = new Map<string, number>();
      for (const hit of scene.damage.hits) {
        const k = "player" in hit.target ? `player:${hit.target.player}` : hit.target.object;
        totals.set(k, (totals.get(k) ?? 0) + hit.amount);
      }
      expect(playing.numbers.sort(), `${what}: numbers`).toEqual(
        [...totals].map(([k, v]) => `${k} −${v}`).sort(),
      );
      if (scene.damage.combat) {
        // Everyone who dealt or took damage fights; no burst of the old swoop.
        const fought = new Set(
          scene.damage.hits.flatMap((h) => [
            h.source,
            ...("object" in h.target ? [h.target.object] : []),
          ]),
        );
        expect(playing.fighters.sort(), `${what}: fighters`).toEqual([...fought].sort());
        expect(playing.impacts, `${what}: bursts`).toBe(0);
        expect(playing.sparks, `${what}: sparks where they meet`).toBeGreaterThan(0);
      } else {
        expect(playing.impacts, `${what}: bursts`).toBe(totals.size);
      }
    }

    // Once it has all played out: the board is exactly the layout, nothing
    // still moving or showing, and the lines are the scene's.
    await expect
      .poll(
        () =>
          page.evaluate(
            () =>
              document
                .getAnimations()
                .filter((a) => a.playState === "running" && !(a instanceof CSSAnimation)).length,
          ),
        { timeout: 15_000, message: `${what}: still moving` },
      )
      .toBe(0);
    await page.waitForTimeout(300);
    const result = await differences(page, laid(scene), viewport, false);
    expect(result.wrong, what).toEqual([]);
    // Nothing moves any more but the lines' own sparks (CSS animations).
    const stillMoving = await page.evaluate(
      () =>
        document
          .getAnimations()
          .filter((a) => a.playState === "running" && !(a instanceof CSSAnimation)).length,
    );
    expect(stillMoving, `${what}: still moving`).toBe(0);
    expect(
      await page.locator("[data-damage-number], [data-impact], [data-fight]").count(),
      what,
    ).toBe(0);

    const readLines = () =>
      page.evaluate(() =>
        [...document.querySelectorAll<SVGGElement>("[data-line]")].map((g) => ({
          kind: g.dataset.line!,
          from: g.dataset.from!,
          to: g.dataset.to!,
          start: g.dataset.start!.split(",").map(Number) as [number, number],
          end: g.dataset.end!.split(",").map(Number) as [number, number],
          // Drawn, not just present: a hidden layer has no size on screen.
          shown: g.getBoundingClientRect().width + g.getBoundingClientRect().height > 4,
        })),
      );
    // Spec 0037: a blocked attacker draws no fire line. Phase 10 A-12: a
    // blocker stands facing the (first) attacker it blocks, so it needs no
    // shield line to it; one blocking several has lines to the others.
    const blocks = scene.combat?.blocks ?? [];
    const blockedIds = new Set(blocks.map((b) => b.attacker));
    const blocksOf = (id: string) => blocks.filter((b) => b.blocker === id).length;
    const faces = (b: (typeof blocks)[number]) => blocks.find((x) => x.blocker === b.blocker) === b;
    const aimKey = (t: { player: number } | { object: string }) =>
      "player" in t ? `player:${t.player}` : t.object;
    // Spec 0059 item 9: attack lines at a player only while an attacker is
    // pointed at. Spec 0069, item 1: an unblocked attack at a planeswalker
    // or battle is always drawn; spec 0254: one joined arrow per place
    // attacked, from each drawn attacker going there.
    const leadIn = (id: string) => expected.slots.find((s) => s.ids.includes(id))?.ids[0] ?? id;
    const always = new Map<string, string[]>();
    for (const a of scene.combat?.attackers ?? []) {
      if (blockedIds.has(a.id) || "player" in a.target) continue;
      const from = always.get(a.target.object) ?? [];
      if (!from.includes(leadIn(a.id))) from.push(leadIn(a.id));
      always.set(a.target.object, from);
    }
    const want: string[] = [
      ...[...always].map(([to, from]) => `attack ${from.join(" ")}>${to}`),
      ...blocks
        .filter((b) => blocksOf(b.blocker) > 1 && !faces(b))
        .map((b) => `block ${b.blocker}>${b.attacker}`),
      // Spec 0190 (Decision 62): no stack item draws a line to its targets
      // (they wear the pointer, checked below); spec 0189 (Decision 61): no
      // thread back to an ability's permanent.
    ];
    // A spell's target line is drawn once its stack card has landed, which
    // can be a moment after the last movement stops (CI run 46801173685, step
    // 7: Lightning Bolt's line not yet there on a one-shot read). Wait for
    // the lines to match, then read them once for the checks below.
    await expect
      .poll(async () => (await readLines()).map((l) => `${l.kind} ${l.from}>${l.to}`).sort(), {
        timeout: 10_000,
        message: `${what}: lines`,
      })
      .toEqual([...want].sort());
    const atRest = await readLines();
    expect(atRest.map((l) => `${l.kind} ${l.from}>${l.to}`).sort(), `${what}: lines`).toEqual(
      [...want].sort(),
    );
    // Every end is on (or, a tip, a hair off -- spec 0063) the drawn card it
    // belongs to, or on its rail point.
    const tipGap = TIP_GAP * expected.geometry.cardH;
    const outlineOf = (id: string) => {
      const box = expected.boxes.get(id)!;
      return corners(box, TAPPED_ORIGIN);
    };
    const checkEnds = (drawnLines: Awaited<ReturnType<typeof readLines>>) => {
      for (const line of drawnLines) checkEnd(line);
    };
    const checkEnd = (line: Awaited<ReturnType<typeof readLines>>[number]) => {
      expect(line.shown, `${what}: ${line.kind} ${line.from} is not visible`).toBe(true);
      const start = { x: line.start[0], y: line.start[1] };
      const end = { x: line.end[0], y: line.end[1] };
      if (line.from.startsWith("stack:")) {
        // Owner 2026-10-21: from the spell's own card on the stack, drawn
        // at the right edge of the play area. Spec 0066: from its stud, on
        // its left edge at the picture. Nothing is asked on the dev board,
        // so the stack is readable (Phase 9 W-20).
        const spot = stackSpotBoxes(expected.geometry, scene.stack.length, STACK_READ_SCALE);
        const index = scene.stack.findIndex((s) => s.id === line.from);
        const at = index >= 0 && index < spot.length ? index : spot.length - 1;
        const box = spot[at]!;
        expect(
          Math.abs(start.x - (box.x - box.h * 0.02)) < 1 &&
            Math.abs(start.y - studY(spot, at, expected.geometry.cardH)) < 1,
          `${what}: ${line.from} starts at its stud on the stack`,
        ).toBe(true);
      } else {
        expect(
          line.from.split(" ").some((id) => inside(start, outlineOf(id))),
          `${what}: ${line.kind} starts in ${line.from}`,
        ).toBe(true);
      }
      if (line.to.startsWith("stack:")) {
        // An ability's line ends on its own card in the cascade.
        const spot = stackSpotBoxes(expected.geometry, scene.stack.length, STACK_READ_SCALE);
        const box = spot[scene.stack.findIndex((s) => s.id === line.to)]!;
        expect(
          end.x >= box.x - tipGap - 1 &&
            end.x <= box.x + box.w + 1 &&
            end.y >= box.y - 1 &&
            end.y <= box.y + box.h + 1,
          `${what}: ${line.kind} ends on ${line.to}'s card`,
        ).toBe(true);
      } else if (line.to.startsWith("player:")) {
        // A hair off the life circle's edge, never over the total.
        const life = where["viewer:life"];
        const fromCentre = Math.hypot(end.x - life.x, end.y - life.y);
        expect(
          Math.abs(fromCentre - LIFE_R * expected.geometry.height - tipGap) < 1,
          `${what}: ${line.kind} ends by the life circle's edge`,
        ).toBe(true);
      } else {
        // Spec 0066: a hair above its top (a tilted card's highest corner).
        expect(
          inside(end, outlineOf(line.to), tipGap + expected.geometry.cardH * 0.05 + 1),
          `${what}: ${line.kind} ends at ${line.to}`,
        ).toBe(true);
      }
    };
    checkEnds(atRest);
    // Spec 0190 (Decision 62): no stud; the focused stack item's targets on
    // the table -- the pointed-at item's (step 9), else the front one's --
    // wear the pointer (one per drawn card), nothing else does.
    expect(await page.locator("[data-stud]").count(), `${what}: no stud`).toBe(0);
    const front = scene.stack.find((s) => s.id === scene.pointedStack) ?? scene.stack[0];
    const aimedAt = new Set(
      [
        ...(front?.targets ?? []).flatMap((t) => ("object" in t ? [t.object] : [])),
        ...(front?.hits ?? []),
      ]
        .filter((id) => expected.slots.some((s) => s.ids.includes(id)))
        .map((id) => leadIn(id)),
    );
    const wearing = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>(".bf-cards [data-pointer]")].map(
        (m) =>
          m.parentElement!.querySelector<HTMLElement>("button[data-object-id]")!.dataset.objectId!,
      ),
    );
    expect(
      new Set(wearing.filter((id) => !id.startsWith("stack:"))),
      `${what}: the front item's targets wear the pointer`,
    ).toEqual(aimedAt);

    // Spec 0063: no badge or name pill; every drawn attacker -- blocked ones
    // and piles too -- draws its own arrow while pointed at (one per pile;
    // a blocked one a short arrow to each of its blockers), and moving away
    // takes it off again.
    expect(
      await page.locator("[data-attack-badge], .bf-aim-at, .bf-aim-name").count(),
      `${what}: no badges`,
    ).toBe(0);
    const leadOf = (id: string) => expected.slots.find((s) => s.ids.includes(id))!.ids[0]!;
    // Spec 0186 (D8b), 0188: every fighting pair, as drawn (one per pile and
    // blocker), all combat long: tied by its attacker's blue tether when the
    // blocker stands in line with it, else its block line.
    const pairs = new Set(blocks.map((b) => `${leadOf(b.attacker)}x${leadOf(b.blocker)}`));
    const tied = await page.evaluate(() => [
      ...[...document.querySelectorAll<SVGGElement>("[data-block-tether]")].flatMap((m) =>
        m.dataset.blockers!.split(" ").map((b) => [m.dataset.attacker!, b] as const),
      ),
      ...[...document.querySelectorAll<SVGGElement>('[data-line="block"]')].map(
        (l) => [l.dataset.to!, l.dataset.from!] as const,
      ),
    ]);
    expect(
      new Set(tied.map(([a, b]) => `${leadOf(a)}x${leadOf(b)}`)),
      `${what}: a tether or a block line per fight`,
    ).toEqual(pairs);
    expect(tied.length, `${what}: each fight tied once`).toBe(pairs.size);
    const attackers = scene.combat?.attackers ?? [];
    const leads = [...new Set(attackers.map((a) => leadOf(a.id)))];
    // Spec 0066: a blocked attacker has no arrow (its fights are tied by its
    // tether, spec 0188). Spec 0254: one joined arrow per place attacked.
    const joined = new Map<string, string[]>();
    for (const a of attackers) {
      if (blockedIds.has(a.id)) continue;
      const from = joined.get(aimKey(a.target)) ?? [];
      if (!from.includes(leadOf(a.id))) from.push(leadOf(a.id));
      joined.set(aimKey(a.target), from);
    }
    for (const lead of leads) {
      const pointed = [
        ...new Set([
          ...want,
          ...[...joined]
            .filter(([, from]) => from.includes(lead))
            .map(([to, from]) => `attack ${from.join(" ")}>${to}`),
        ]),
      ];
      // The real pointer, near the card's left edge (the part a squeezed
      // line leaves showing). Not locator.hover(): a flyer bobs, so it is
      // never "stable".
      const box = expected.boxes.get(lead)!;
      await page.mouse.move(box.x + 16, box.y + box.h / 2);
      expect(
        await page.evaluate(
          ([x, y]) =>
            document.elementFromPoint(x!, y!)?.closest<HTMLElement>("[data-object-id]")?.dataset
              .objectId,
          [box.x + 16, box.y + box.h / 2],
        ),
        `${what}: the pointer is on ${lead}`,
      ).toBe(lead);
      await expect
        .poll(async () => (await readLines()).map((l) => `${l.kind} ${l.from}>${l.to}`).sort(), {
          timeout: 5_000,
          message: `${what}: pointing at ${lead}`,
        })
        .toEqual(pointed.sort());
      checkEnds(await readLines());
      await page.mouse.move(viewport.width / 2, 40);
      await expect
        .poll(async () => (await readLines()).length, { timeout: 5_000 })
        .toBe(want.length);
    }
  }
  expect(problems, "browser reported errors").toEqual([]);
});
