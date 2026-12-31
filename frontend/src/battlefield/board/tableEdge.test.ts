import { describe, expect, it } from "vitest";
import { type Beside, companionRect, withCompanions } from "./companion";
import { geometry } from "./geometry";
import { grownSize } from "./grow";
import { layout } from "./layout";
import type { Box, LayoutCard, LayoutInput, Rect } from "./layoutTypes";
import { fanBoxes, fanReach, type FanCard } from "./pileFan";
import { cornerButtons } from "../plate/cornerButtons";
import { EDGE_CORNER, EDGE_W, HAND_ORIGIN, OPPONENT_HAND_ORIGIN } from "./sizes";
import { stackSpotBoxes, STACK_READ_SCALE } from "../motion/stackPlaces";
import { castingStackBox, circlesCover } from "../casting/stepAside";
import { handOpening } from "./tableEdge";

const SCREENS = [
  { width: 1920, height: 1080 },
  { width: 2560, height: 1440 },
  { width: 2580, height: 1080 },
];
const cards = (n: number, seat: number, types: string): LayoutCard[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `${types}${seat}:${i}`,
    seat,
    name: `${types} ${i}`,
    types,
    creature: types === "Creature",
    land: types === "Land",
    tapped: i % 3 === 0,
    attacking: false,
    blocking: false,
    attachedTo: null,
    counters: {},
  })) as unknown as LayoutCard[];

/** The corners of a card's box as drawn, turned about its origin. */
function points(box: Box, origin: { x: number; y: number }): { x: number; y: number }[] {
  const ox = box.x + box.w * origin.x;
  const oy = box.y + box.h * origin.y;
  const a = (box.rotation * Math.PI) / 180;
  return [
    [box.x, box.y],
    [box.x + box.w, box.y],
    [box.x, box.y + box.h],
    [box.x + box.w, box.y + box.h],
  ].map(([x, y]) => ({
    x: ox + (x! - ox) * Math.cos(a) - (y! - oy) * Math.sin(a),
    y: oy + (x! - ox) * Math.sin(a) + (y! - oy) * Math.cos(a),
  }));
}

describe("nothing on the table meets its gold edge or a corner piece", () => {
  const besides: (Beside | undefined)[] = [undefined, "companion", "commander", "partners"];
  for (const vp of SCREENS)
    for (const beside of besides)
      it(`${vp.width}x${vp.height}, beside the plates: ${beside ?? "nothing"}`, () => {
        const sides = beside ? { viewer: beside, opponent: beside } : undefined;
        const g = withCompanions(geometry(vp), sides);
        const w = EDGE_W * g.height;
        const c = EDGE_CORNER * g.height;
        const clear = (r: Rect, what: string) => {
          expect(r.x, `${what}: left`).toBeGreaterThanOrEqual(w);
          expect(r.x + r.w, `${what}: right`).toBeLessThanOrEqual(g.play.w - w);
          expect(r.y, `${what}: top`).toBeGreaterThanOrEqual(w);
          expect(r.y + r.h, `${what}: bottom`).toBeLessThanOrEqual(g.height - w);
          const beyondX = r.x < c || r.x + r.w > g.play.w - c;
          const beyondY = r.y < c || r.y + r.h > g.height - c;
          expect(beyondX && beyondY, `${what}: in a corner`).toBe(false);
        };
        for (const side of ["viewer", "opponent"] as const) {
          if (beside) clear(companionRect(g, side, beside), `${side}'s ${beside}`);
        }
        const buttons = cornerButtons(g);
        clear(
          {
            x: (28 / 1080) * g.height,
            y: buttons.y,
            w: 100,
            h: buttons.h - (18 / 1080) * g.height,
          },
          "the corner buttons",
        );
        const fans = [1, 2].flatMap((seat) =>
          Array.from({ length: 9 }, (_, i) => ({
            id: `fan${seat}:${i}`,
            side: seat === 1 ? "viewer" : "opponent",
            zone: "graveyard",
            at: i,
          })),
        ) as unknown as FanCard[];
        for (const [id, box] of fanBoxes(fans, g)) clear(box, id);
        for (const n of [1, 4, 12]) {
          for (const box of stackSpotBoxes(g, n, STACK_READ_SCALE)) clear(box, `stack of ${n}`);
          clear(castingStackBox(g, n), `the card being cast over ${n}`);
        }
        const reaches = [undefined, fanReach({ viewer: 5, opponent: 5 }, g)];
        for (const [creatures, lands, others] of [
          [2, 3, 0],
          [8, 8, 3],
          [40, 14, 9],
        ] as const)
          for (const hand of [0, 1, 7, 12, 20])
            for (const keepRight of reaches) {
              const input: LayoutInput = {
                battlefield: [1, 2].flatMap((seat) => [
                  ...cards(creatures, seat, "Creature"),
                  ...cards(lands, seat, "Land"),
                  ...cards(others, seat, "Artifact"),
                ]),
                hand: Array.from({ length: hand }, (_, i) => ({ id: `mine${i}` })),
                opponentHand: Array.from({ length: hand }, (_, i) => ({ id: `theirs${i}` })),
                viewerSeat: 1,
                companions: sides,
                keepRight,
              };
              const out = layout({ ...input, grown: grownSize(input, vp) }, vp);
              for (const slot of out.slots) clear(slot.box, `${slot.ids[0]} of ${creatures}`);
              for (const [side, who, origin] of [
                ["viewer", "mine", HAND_ORIGIN],
                ["opponent", "theirs", OPPONENT_HAND_ORIGIN],
              ] as const) {
                const gap = handOpening(g, side, hand, keepRight?.[side]);
                // The opening's carved ends reach 1.5 of the edge's width into it.
                for (let i = 0; i < hand; i++)
                  for (const p of points(out.boxes.get(`${who}${i}`)!, origin)) {
                    expect(p.x, `${who}: card ${i} of ${hand}`).toBeGreaterThan(gap.from + 1.5 * w);
                    expect(p.x, `${who}: card ${i} of ${hand}`).toBeLessThan(gap.to - 1.5 * w);
                  }
              }
            }
      });
});

describe("the mana circles of a card on the stack", () => {
  it("lie under it, or left of its foot when a planeswalker of yours stands there", () => {
    const g = geometry({ width: 1920, height: 1080 });
    const cast = castingStackBox(g, 0);
    const card = (x: number) => ({ ...cast, x, y: cast.y + cast.h + 8, w: g.cardW, h: g.cardH });
    expect(circlesCover(cast, [])).toBe(false);
    expect(circlesCover(cast, [card(cast.x - 2 * g.cardW)])).toBe(false);
    expect(circlesCover(cast, [card(cast.x + 20)])).toBe(true);
  });
});
