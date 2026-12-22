// @vitest-environment jsdom

// Spec 0100 (owner 2026-11-17, deep dive 3) -- spells: what they chose and
// what they aim at. The real Board, handed the boards the page makes from the
// worker's snapshots (match.ts's parser, then fromSnapshot):
//
//  F-0100-C  X medallion on the stack card; the modes as the card's text (the
//            chosen lit, the rest struck through); divided damage's number
//            beside each target's pointer. Since spec 0190 (Decision 62) no
//            beam at all: kicked, evoked and overloaded draw none (the
//            pointer goes on all an overload hits).
//  F-0100-E  the pointer's colour: the other player's red, yours gold; a
//            new target simply moves it (no swing since 0190); pointing at a
//            stack card lifts its source and targets and dims nothing.
//  item 5    a target in a graveyard: the card peeking out of its tile,
//            wearing the pointer (the game screen's half is
//            fixes0100screen.test.tsx).
import { fireEvent, render } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_MATCH, reduceMatch, type Snapshot } from "../match";
import { Board, type PiledCard, type StackView } from "./Board";
import { boardFromSnapshot } from "./fromSnapshot";
import { BAND_EDGE, geometry } from "./layout";
import { peekBox } from "./pileFan";

const size = { width: 1920, height: 1080 };
type Clock = { element: Element; options: KeyframeAnimationOptions; animation: Animation };
let clocks: Clock[] = [];
let still = false;
beforeEach(() => {
  clocks = [];
  still = false;
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(size.width);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(size.height);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("reduce") ? still : false,
  }));
  vi.stubGlobal("PointerEvent", class extends MouseEvent {});
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.stubGlobal("cancelAnimationFrame", () => {});
  (Element.prototype as unknown as { animate: unknown }).animate = function (
    this: Element,
    _frames: Keyframe[],
    options: KeyframeAnimationOptions,
  ) {
    const animation = {
      onfinish: null as null | (() => void),
      oncancel: null,
      cancel() {},
      finish() {},
      playState: "running",
      currentTime: 0,
      playbackRate: 1,
      finished: new Promise<void>(() => {}),
      effect: {
        getComputedTiming: () => ({ endTime: Number(options?.duration ?? 0), iterations: 1 }),
      },
      updatePlaybackRate() {},
    } as unknown as Animation;
    clocks.push({ element: this, options, animation });
    return animation;
  };
});
afterEach(() => {
  delete (Element.prototype as unknown as { animate?: unknown }).animate;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** A snapshot as the worker sends it, through the page's own parser. */
function snap(seat: number, body: Record<string, unknown>, revision = 1): Snapshot {
  const state = reduceMatch(EMPTY_MATCH, {
    type: "MATCH_SNAPSHOT",
    state: {
      stateRevision: revision,
      gameEpoch: 1,
      seat,
      turn: 7,
      phase: "MAIN1",
      players: [
        { seat: 1, name: "Alice", life: 20, handCount: 2, libraryCount: 40 },
        { seat: 2, name: "Bob", life: 20, handCount: 5, libraryCount: 42 },
      ],
      battlefield: [],
      hand: [],
      otherHands: [],
      graveyard: [],
      exile: [],
      stack: [],
      ...body,
    },
  });
  return state.board!;
}
const row = (id: string, seat: number, name: string, extra: Record<string, unknown> = {}) => ({
  id,
  seat,
  owner: seat,
  name,
  kind: "creature",
  types: `Creature — ${name}`,
  power: 3,
  toughness: 3,
  tapped: false,
  faceDown: false,
  known: true,
  ...extra,
});
const spell = (
  id: string,
  name: string,
  controller: number,
  extra: Record<string, unknown> = {},
) => ({
  id,
  kind: "spell",
  source: `card:9${id.slice(6)}`,
  controller,
  name,
  description: name,
  targets: [],
  ...extra,
});

const OGRE = row("card:11", 1, "Ogre Warrior");
const ANGEL = row("card:12", 1, "Serra Angel");
const BEARS = row("card:13", 1, "Grizzly Bears");
const GOBLIN = row("card:21", 2, "Goblin Guide");
const SKITE = row("card:22", 2, "Spellskite", { types: "Artifact Creature — Horror" });
const KAVU = row("card:23", 2, "Flametongue Kavu");
const TABLE = [OGRE, ANGEL, BEARS, GOBLIN, SKITE, KAVU];

/** Alice's (seat 1's) board from this snapshot body. */
function boardOf(body: Record<string, unknown>, seat = 1) {
  const s = snap(seat, { battlefield: TABLE, ...body });
  return { snapshot: s, data: boardFromSnapshot(s, s) };
}
function draw(
  data: ReturnType<typeof boardFromSnapshot>,
  seat = 1,
  piled?: ReadonlyMap<string, PiledCard>,
) {
  return (
    <Board
      battlefield={data.battlefield}
      hand={[]}
      opponentHand={[]}
      opponentName={seat === 1 ? "Bob" : "Alice"}
      viewerSeat={seat}
      artUrl={(art) => `/art/${art}`}
      stack={data.stack}
      combat={null}
      {...(piled ? { piled, pileCards: new Set(piled.keys()) } : {})}
    />
  );
}
const slotOf = (c: HTMLElement, id: string) =>
  c.querySelector<HTMLElement>(`[data-object-id="${id}"]`)!.closest<HTMLElement>(".bf-slot")!;
// Spec 0190 (Decision 62): no beam from a stack card; its targets wear the pointer.
const beams = (c: HTMLElement) => [...c.querySelectorAll<SVGGElement>('[data-line="target"]')];
/** The pointer on a card's slot (or null), and its colour. */
const pointerOn = (c: HTMLElement, id: string) =>
  slotOf(c, id).querySelector<HTMLElement>("[data-pointer]");

// --- F-0100-C ------------------------------------------------------------------------------------

describe("F-0100-C · what the caster chose, on the spell", () => {
  it("Fireball X=6: the X medallion on the stack card's corner", () => {
    const { data } = boardOf({
      stack: [
        spell("stack:4", "Fireball", 2, { x: 6, manaCost: "{X}{R}", targets: [{ player: 1 }] }),
      ],
    });
    expect(data.stack[0]!.x).toBe(6);
    const c = render(draw(data)).container;
    const slot = c.querySelector<HTMLElement>(".bf-stack-slot")!;
    const med = slot.querySelector<HTMLElement>(".bf-xmed")!;
    expect(med).toBeTruthy();
    expect(med.dataset.x).toBe("6");
    expect(med.textContent).toBe("X=6");
    expect(med.getAttribute("aria-label")).toBe("X is 6");
  });

  it("Hydroid Krasis X=4 (no target) gets the same medallion; a spell with no X none", () => {
    const krasis = boardOf({ stack: [spell("stack:4", "Hydroid Krasis", 2, { x: 4 })] });
    expect(render(draw(krasis.data)).container.querySelector('.bf-xmed[data-x="4"]')).toBeTruthy();
    const bolt = boardOf({ stack: [spell("stack:4", "Lightning Bolt", 2)] });
    expect(render(draw(bolt.data)).container.querySelector(".bf-xmed")).toBeNull();
  });

  it("Cryptic Command: all four modes as printed, two lit, two struck through", () => {
    const modes = [
      { text: "Counter target spell.", chosen: false },
      { text: "Return target permanent to its owner's hand.", chosen: true },
      { text: "Tap all creatures your opponents control.", chosen: false },
      { text: "Draw a card.", chosen: true },
    ];
    const { data } = boardOf({
      stack: [spell("stack:4", "Cryptic Command", 2, { modes, targets: [{ object: ANGEL.id }] })],
    });
    const c = render(draw(data)).container;
    const lines = [...c.querySelectorAll<HTMLElement>(".bf-stack-slot .bf-mode")];
    expect(lines.map((l) => l.textContent)).toEqual(modes.map((m) => m.text));
    expect(lines.map((l) => l.dataset.mode)).toEqual([
      "not-chosen",
      "chosen",
      "not-chosen",
      "chosen",
    ]);
    expect(lines.filter((l) => l.classList.contains("bf-mode-off"))).toHaveLength(2);
  });

  it("Collective Brutality escalated: all three lit", () => {
    const modes = ["Discard", "-2/-2", "Drain"].map((text) => ({ text, chosen: true }));
    const { data } = boardOf({
      stack: [spell("stack:4", "Collective Brutality", 2, { modes, extra: ["escalated"] })],
    });
    expect(data.stack[0]!.extra).toEqual(["escalated"]);
    const c = render(draw(data)).container;
    expect(c.querySelectorAll(".bf-mode-on")).toHaveLength(3);
    expect(c.querySelectorAll(".bf-mode-off")).toHaveLength(0);
  });

  it("Arc Lightning 2 / 1: a 2 beside the Ogre's pointer (Alice's shield's 1 is the game screen's)", () => {
    const { data } = boardOf({
      stack: [
        spell("stack:4", "Arc Lightning", 2, {
          targets: [
            { object: OGRE.id, amount: 2 },
            { player: 1, amount: 1 },
          ],
        }),
      ],
    });
    expect(data.stack[0]!.shares).toEqual({ [OGRE.id]: 2, "player:1": 1 });
    const c = render(draw(data)).container;
    expect(beams(c)).toHaveLength(0);
    expect(pointerOn(c, OGRE.id)!.querySelector("[data-share]")!.getAttribute("data-share")).toBe(
      "2",
    );
  });

  it("Fireball split between two creatures (Decided 2): its medallion, both wear the pointer, no number", () => {
    const { data } = boardOf({
      stack: [
        spell("stack:4", "Fireball", 2, {
          x: 8,
          targets: [{ object: OGRE.id }, { object: ANGEL.id }],
        }),
      ],
    });
    const c = render(draw(data)).container;
    expect(beams(c)).toHaveLength(0);
    expect(pointerOn(c, OGRE.id)).toBeTruthy();
    expect(pointerOn(c, ANGEL.id)).toBeTruthy();
    expect(c.querySelector("[data-share]")).toBeNull();
    expect(c.querySelector('.bf-xmed[data-x="8"]')).toBeTruthy();
  });

  it("kicked Burst Lightning: no doubled beam (spec 0190); the Angel wears the pointer", () => {
    const { data } = boardOf({
      stack: [
        spell("stack:4", "Burst Lightning", 2, {
          extra: ["kicked"],
          targets: [{ object: ANGEL.id }],
        }),
      ],
    });
    const c = render(draw(data)).container;
    expect(beams(c)).toHaveLength(0);
    expect(c.querySelector("[data-doubled]")).toBeNull();
    expect(pointerOn(c, ANGEL.id)).toBeTruthy();
  });

  it("overloaded Cyclonic Rift (no targets): no fan of beams; the pointer on all it hits", () => {
    const hits = [OGRE.id, ANGEL.id, BEARS.id];
    const { data } = boardOf({
      stack: [spell("stack:4", "Cyclonic Rift", 2, { extra: ["overloaded"], hits })],
    });
    const c = render(draw(data)).container;
    expect(beams(c)).toHaveLength(0);
    for (const id of hits) expect(pointerOn(c, id)!.dataset.pointer).toBe("theirs");
    expect(pointerOn(c, GOBLIN.id)).toBeNull();
  });

  it("an overload of twenty: no beams, the pointer on every one", () => {
    const many = Array.from({ length: 20 }, (_, i) => row(`card:${100 + i}`, 1, `Bear ${i}`));
    const s = snap(1, {
      battlefield: many,
      stack: [
        spell("stack:4", "Cyclonic Rift", 2, {
          extra: ["overloaded"],
          hits: many.map((m) => m.id),
        }),
      ],
    });
    const data = boardFromSnapshot(s, s);
    const c = render(draw(data)).container;
    expect(beams(c)).toHaveLength(0);
    // One per drawn card (a pile of like bears is one card on the table).
    expect(c.querySelectorAll(".bf-slot [data-pointer]").length).toBe(
      c.querySelectorAll('.bf-slot button[data-zone]:not([data-zone="stack"])').length,
    );
  });

  it("evoked Mulldrifter: no grey beam to Bob's graveyard (spec 0190; the close-up says Evoked)", () => {
    const { data } = boardOf({
      stack: [spell("stack:4", "Mulldrifter", 2, { extra: ["evoked"] })],
    });
    const c = render(draw(data)).container;
    expect(c.querySelectorAll("[data-line]")).toHaveLength(0);
    expect(c.querySelector('[data-tone="grey"]')).toBeNull();
  });
});

// --- item 5 (the Board's half) ---------------------------------------------------------------------

describe("item 5 · a target in a graveyard: the card peeking out, wearing the pointer (no beam, 0190)", () => {
  const wurm: PiledCard = {
    id: "card:28",
    seat: 1,
    zone: "graveyard",
    name: "Craw Wurm",
    art: "wurm",
    faceDown: false,
    look: "creature",
  };
  const reanimate = (seat: number) =>
    boardOf(
      {
        graveyard: [row("card:28", 1, "Craw Wurm")],
        stack: [spell("stack:4", "Reanimate", 2, { targets: [{ object: "card:28" }] })],
      },
      seat,
    );

  for (const seat of [1, 2])
    it(`seat ${seat}: the card peeks out at its tile, wearing the pointer; no beam`, () => {
      const { data } = reanimate(seat);
      const c = render(draw(data, seat, new Map([[wurm.id, wurm]]))).container;
      expect(beams(c)).toHaveLength(0);
      const peek = c.querySelector<HTMLElement>('[data-peek-of="card:28"]')!;
      expect(peek).toBeTruthy();
      // Bob's (seat 2's) Reanimate: red on Alice's screen, gold on his.
      expect(peek.querySelector("[data-pointer]")!.getAttribute("data-pointer")).toBe(
        seat === 1 ? "theirs" : "mine",
      );
      const g = geometry(size);
      const box = peekBox(seat === 1 ? "viewer" : "opponent", 0, 0, g);
      expect(parseFloat(peek.style.left)).toBeCloseTo(box.x, 0);
      expect(parseFloat(peek.style.top)).toBeCloseTo(box.y, 0);
      // On the table, not under the rail: wholly left of it, in the strip between
      // the lands and the screen's edge (spec 0256: over no permanent).
      expect(box.x + box.w).toBeLessThanOrEqual(g.rail.x);
      const strip = (1 - BAND_EDGE) * g.height;
      if (seat === 1) expect(box.y).toBeGreaterThanOrEqual(strip);
      else expect(box.y + box.h).toBeLessThanOrEqual(g.height - strip);
      // It rises out of the tile (never pops in): its first frame is at the tile.
      const rise = clocks.find((k) => k.element === peek);
      expect(rise).toBeTruthy();
    });

  it("a face-down exiled card: no beam, no peek card", () => {
    const { data } = boardOf({
      exile: [row("card:28", 1, "Face-down", { faceDown: true, known: false })],
      stack: [spell("stack:4", "Some Spell", 2, { targets: [{ object: "card:28" }] })],
    });
    const hidden = { ...wurm, zone: "exile" as const, faceDown: true };
    const c = render(draw(data, 1, new Map([[hidden.id, hidden]]))).container;
    expect(beams(c)).toHaveLength(0);
    expect(c.querySelector("[data-peek-of]")).toBeNull();
  });
});

// --- F-0100-E ------------------------------------------------------------------------------------

// Spec 0190 (Decision 62): no beams, so no swing; whose it is shows in the pointer's colour.
describe("F-0100-E · whose pointer, a new target, pointing lifts", () => {
  it("Bob's Murder: a red pointer on the Bears; Alice's Bolt: a gold one on the Goblin", () => {
    const { data } = boardOf({
      stack: [
        spell("stack:5", "Lightning Bolt", 1, { targets: [{ object: GOBLIN.id }] }),
        spell("stack:4", "Murder", 2, { targets: [{ object: BEARS.id }] }),
      ],
    });
    const c = render(draw(data)).container;
    expect(beams(c)).toHaveLength(0);
    // The front (Alice's Bolt): gold on the Goblin, nothing on the Bears.
    expect(pointerOn(c, GOBLIN.id)!.dataset.pointer).toBe("mine");
    expect(pointerOn(c, BEARS.id)).toBeNull();
    // Point at Bob's Murder: red on the Bears, the Goblin's goes.
    fireEvent.pointerEnter(c.querySelector<HTMLElement>('[data-object-id="stack:4"]')!);
    expect(pointerOn(c, BEARS.id)!.dataset.pointer).toBe("theirs");
    expect(pointerOn(c, GOBLIN.id)).toBeNull();
  });

  it("Spellskite takes the Bolt: the pointer moves to Spellskite; nothing swings, nothing holds", () => {
    const bolt = (target: string) =>
      boardOf({
        stack: [spell("stack:5", "Lightning Bolt", 1, { targets: [{ object: target }] })],
      });
    const view = render(draw(bolt(GOBLIN.id).data));
    expect(pointerOn(view.container, GOBLIN.id)).toBeTruthy();
    clocks.length = 0;
    view.rerender(draw(bolt(SKITE.id).data));
    expect(pointerOn(view.container, SKITE.id)).toBeTruthy();
    // Nothing holds: one pointer on the table, Spellskite's.
    expect(view.container.querySelectorAll("[data-pointer]")).toHaveLength(1);
    // Nothing swings: no motion started on the pointer as it moves.
    expect(clocks.filter((k) => k.element.closest("[data-pointer]"))).toHaveLength(0);
    expect(beams(view.container)).toHaveLength(0);
  });

  it("pointing at the Kavu's trigger lifts the Kavu (source) and the Angel (target); nothing dims", () => {
    const { data } = boardOf({
      stack: [
        spell("stack:5", "Lightning Bolt", 1, { targets: [{ object: KAVU.id }] }),
        {
          id: "stack:4",
          kind: "trigger",
          source: KAVU.id,
          controller: 2,
          name: "Flametongue Kavu",
          description: "Flametongue Kavu deals 4 damage to target creature.",
          targets: [{ object: ANGEL.id }],
        },
      ],
    });
    const c = render(draw(data)).container;
    const look = () =>
      [...c.querySelectorAll<HTMLElement>(".bf-slot, .bf-card")].map((el) => [
        el.style.opacity,
        el.style.filter,
        el.className.includes("faded"),
        el.className.includes("bf-dim") && !el.className.includes("bf-dim-"),
      ]);
    const was = look();
    expect(c.querySelector("[data-lifted]")).toBeNull();
    fireEvent.pointerEnter(c.querySelector<HTMLElement>('[data-object-id="stack:4"]')!);
    const lifted = [...c.querySelectorAll<HTMLElement>('[data-lifted="true"]')].map(
      (el) => el.dataset.objectId,
    );
    expect(lifted.sort()).toEqual([ANGEL.id, KAVU.id].sort());
    expect(c.querySelector(`[data-object-id="${ANGEL.id}"]`)!.className).toContain("bf-lifted");
    // Nothing dims: no card's opacity or filter changed, no stack card faded.
    expect(look()).toEqual(was);
    // Point at the Bolt: the lift moves to its target, the Kavu.
    fireEvent.pointerEnter(c.querySelector<HTMLElement>('[data-object-id="stack:5"]')!);
    expect(
      [...c.querySelectorAll<HTMLElement>('[data-lifted="true"]')].map((el) => el.dataset.objectId),
    ).toEqual([KAVU.id]);
  });

  it("spec 0189 (Decision 61): their trigger lights its source red; yours gold; a spectator as 0181", () => {
    const kavu = (controller: number) =>
      boardOf({
        stack: [
          {
            id: "stack:4",
            kind: "trigger",
            source: KAVU.id,
            controller,
            name: "Flametongue Kavu",
            description: "Flametongue Kavu deals 4 damage to target creature.",
            targets: [{ object: ANGEL.id }],
          },
        ],
      }).data;
    const point = (c: HTMLElement) =>
      fireEvent.pointerEnter(c.querySelector<HTMLElement>('[data-object-id="stack:4"]')!);
    const at = (c: HTMLElement, id: string) =>
      c.querySelector<HTMLElement>(`[data-object-id="${id}"]`)!;
    // Bob's (seat 2's) trigger on Alice's screen: the Kavu red, the Angel (its target) gold.
    let c = render(draw(kavu(2))).container;
    expect(at(c, KAVU.id).className).not.toContain("bf-lifted-theirs");
    point(c);
    expect(at(c, KAVU.id).className).toContain("bf-lifted-theirs");
    expect(at(c, KAVU.id).dataset.liftedTone).toBe("theirs");
    expect(at(c, ANGEL.id).className).toContain("bf-lifted");
    expect(at(c, ANGEL.id).className).not.toContain("bf-lifted-theirs");
    // Alice's own trigger: gold (no red class).
    c = render(draw(kavu(1))).container;
    point(c);
    expect(at(c, KAVU.id).className).toContain("bf-lifted");
    expect(at(c, KAVU.id).className).not.toContain("bf-lifted-theirs");
    // Seen from seat 2 (a spectator watching from seat 2 too, spec 0181's rule): Bob's own, gold.
    c = render(draw(kavu(2), 2)).container;
    point(c);
    expect(at(c, KAVU.id).className).not.toContain("bf-lifted-theirs");
    // The sheet: red for theirs, gold for the plain lift.
    const css = readFileSync(join(process.cwd(), "src", "battlefield", "battlefield.css"), "utf8");
    expect(css).toMatch(
      /\.bf-card\.bf-lifted\.bf-lifted-theirs \{\s*box-shadow:\s*0 0 0 2px var\(--c-theirs\),/,
    );
    expect(css).toMatch(/\.bf-card\.bf-lifted \{[^}]*0 0 0 2px var\(--c-gold-81b\),/);
  });

  it("a spell cast from a hand has no source on the table: only its targets lift", () => {
    const { data } = boardOf({
      stack: [spell("stack:5", "Lightning Bolt", 2, { targets: [{ object: OGRE.id }] })],
    });
    const c = render(draw(data)).container;
    fireEvent.pointerEnter(c.querySelector<HTMLElement>('[data-object-id="stack:5"]')!);
    expect(
      [...c.querySelectorAll<HTMLElement>('[data-lifted="true"]')].map((el) => el.dataset.objectId),
    ).toEqual([OGRE.id]);
  });
});

// The parser: an older worker sends none of the new fields, and the page draws today's look.
describe("an older worker: no new fields, today's look", () => {
  it("no medallion, no modes, single gold beams", () => {
    const { data } = boardOf({
      stack: [spell("stack:4", "Lightning Bolt", 2, { targets: [{ object: OGRE.id }] })],
    });
    const s: StackView = data.stack[0]!;
    expect(s.x).toBeUndefined();
    expect(s.modes).toBeUndefined();
    expect(s.extra).toBeUndefined();
    expect(s.shares).toBeUndefined();
    const c = render(draw(data)).container;
    expect(c.querySelector(".bf-xmed, .bf-modes, [data-share], [data-doubled]")).toBeNull();
  });
});
