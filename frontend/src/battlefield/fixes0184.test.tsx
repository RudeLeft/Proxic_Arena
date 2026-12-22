// @vitest-environment jsdom

// Spec 0184 (Phase 12 Standard 5 items 7 and 9; Decisions 46 E5 A, 47 E7 b):
// the same card leaves the stack (F-0184-A resolved, F-0184-B countered,
// F-0184-C a permanent spell) and an activated ability is paid like a spell
// at 1.5 times (F-0184-D its card, F-0184-E its stack card rising from it).
// The journeys in a real game: e2e/match-stack-leave.spec.ts.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Board, type BoardCard, type BoardHandCard, type StackView } from "./Board";
import { anchors, paced, type AnchorId } from "./motion";
import { geometry } from "./layout";
import type { TileMove } from "./fromSnapshot";
import { COUNTER_MS, counterPose } from "./graves";
import { AbilityPaying } from "./AbilityPaying";
import {
  ABILITY_PAY_SCALE,
  LIFT_GROW,
  LIFT_SHARE,
  liftFrames,
  PAY_LINGER_MS,
  payingAbility,
} from "./leaving";
import { STACK_READ_SCALE, STACK_SCALE } from "./effects";
import type { PayPip } from "./manaBalls";

const size = { width: 1920, height: 1080 };
const g = geometry(size);
const where = anchors(g);
const RESOLVE_MS = paced(380);
type Call = {
  element: Element;
  frames: Keyframe[];
  options: KeyframeAnimationOptions;
  rate: number[];
  animation: Animation;
};
const calls: Call[] = [];
let still = false;
beforeEach(() => {
  calls.length = 0;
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
  (Element.prototype as unknown as { animate: unknown }).animate = function (
    this: Element,
    frames: Keyframe[],
    options: KeyframeAnimationOptions,
  ) {
    const call = { element: this, frames, options, rate: [] as number[] } as Call;
    const animation = {
      onfinish: null,
      oncancel: null,
      cancel() {},
      playState: "running",
      currentTime: 0,
      playbackRate: 1,
      id: options.id ?? "",
      effect: {
        getComputedTiming: () => ({
          endTime: Number(options.duration ?? 0) + Number(options.delay ?? 0),
          iterations: options.iterations ?? 1,
        }),
      },
      updatePlaybackRate: (rate: number) => call.rate.push(rate),
    } as unknown as Animation;
    call.animation = animation;
    calls.push(call);
    return animation;
  };
  (Element.prototype as unknown as { getAnimations: unknown }).getAnimations = function (
    this: Element,
  ) {
    return this.classList.contains("bf-board")
      ? calls.filter((c) => this.contains(c.element)).map((c) => c.animation)
      : [];
  };
});
afterEach(() => {
  delete (Element.prototype as unknown as { animate?: unknown }).animate;
  delete (Element.prototype as unknown as { getAnimations?: unknown }).getAnimations;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

let entered = 0;
function card(id: string, seat: number, name: string, extra: Partial<BoardCard> = {}): BoardCard {
  const land = name === "Forest" || name === "Island" || name === "Swamp";
  return {
    id,
    seat,
    name,
    kind: land ? "land" : "creature",
    types: land ? `Basic Land — ${name}` : `Creature — ${name}`,
    tapped: false,
    attacking: false,
    blocking: false,
    sick: false,
    faceDown: false,
    known: true,
    power: land ? null : 2,
    toughness: land ? null : 2,
    keywords: [],
    counters: [],
    attachedTo: null,
    enteredAt: ++entered,
    art: null,
    ...extra,
  };
}
const backs = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ id: `hidden-hand:2:${i}`, shown: null }));
/** The plate's tiles, with their numbers, as the game screen draws them. */
function Tiles({ n }: { n: Record<string, number> }) {
  return (
    <>
      {Object.entries(n).map(([tile, count]) => (
        <div key={tile} className="gs-zone" data-zone-tile={tile}>
          <span className="gs-zone-n">{count}</span>
        </div>
      ))}
    </>
  );
}

function draw(
  battlefield: BoardCard[],
  extra: {
    hand?: BoardHandCard[];
    opponentHand?: ReturnType<typeof backs>;
    stack?: StackView[];
    arrivals?: Map<string, AnchorId>;
    tileMoves?: TileMove[];
    countered?: Set<string>;
    tiles?: Record<string, number>;
  } = {},
  more: Partial<Parameters<typeof Board>[0]> = {},
) {
  return (
    <Board
      battlefield={battlefield}
      hand={extra.hand ?? []}
      opponentHand={extra.opponentHand ?? backs(3)}
      opponentName="Bob"
      viewerSeat={1}
      artUrl={(art) => art}
      arrivals={extra.arrivals ?? new Map()}
      departures={new Map()}
      returns={new Map()}
      tileMoves={extra.tileMoves ?? []}
      countered={extra.countered ?? new Set()}
      stack={extra.stack ?? []}
      combat={null}
      damage={null}
      rail={extra.tiles ? <Tiles n={extra.tiles} /> : undefined}
      {...more}
    />
  );
}

const slotOf = (container: HTMLElement, id: string) =>
  container.querySelector(`[data-object-id="${id}"]`)!.closest(".bf-slot") as HTMLElement;
const ghostsOf = (container: HTMLElement, id: string) => [
  ...container.querySelectorAll<HTMLElement>(`[data-ghost-of="${id}"]`),
];
const runOf = (element: Element) => calls.filter((c) => c.element === element).at(-1);
const delayOf = (c: Call) => Number(c.options.delay ?? 0);

/** Where a transform (translate3d, rotate, scale(s) or scale(sx, sy)) puts a card's centre. */
function centre(transform: string, origin: string) {
  const m =
    /translate3d\(([-\d.e]+)px, ([-\d.e]+)px, 0(?:px)?\) rotate\(([-\d.e]+)deg\) scale\(([-\d.e]+)(?:, ([-\d.e]+))?\)/.exec(
      transform,
    )!;
  const [ox, oy] = origin.split(" ").map((v) => Number(v.replace("px", "")));
  const tx = Number(m[1]);
  const ty = Number(m[2]);
  const a = (Number(m[3]) * Math.PI) / 180;
  const sx = Number(m[4]);
  const sy = m[5] !== undefined ? Number(m[5]) : sx;
  const vx = (g.cardW / 2 - ox!) * sx;
  const vy = (g.cardH / 2 - oy!) * sy;
  return {
    x: ox! + tx + vx * Math.cos(a) - vy * Math.sin(a),
    y: oy! + ty + vx * Math.sin(a) + vy * Math.cos(a),
    s: sy,
  };
}
const near = (a: { x: number; y: number }, b: { x: number; y: number }, px = 2) =>
  Math.hypot(a.x - b.x, a.y - b.y) < px;

/** What a tile shows at `t` ms: each number with its animation saying it is seen. */

const shock: StackView = {
  id: "stack:5",
  name: "Shock",
  kind: "spell",
  source: null,
  targets: [],
  seat: 1,
  card: "card:22",
};

describe("F-0184-A · resolved: the same card lifts, then glides solid into the graveyard", () => {
  it("Shock resolves: never faded on its way, lifted while its spark runs, lands in the graveyard", () => {
    const view = render(draw([], { stack: [shock] }));
    calls.length = 0;
    view.rerender(draw([], { stack: [] }));
    const ghost = ghostsOf(view.container, shock.id)[0]!;
    expect(ghost).toBeTruthy();
    const run = runOf(ghost)!;
    // Solid the whole way (it used to fade to 0.15 as it went).
    for (const f of run.frames) expect(Number(f.opacity ?? 1)).toBe(1);
    expect(delayOf(run)).toBe(RESOLVE_MS);
    const last = centre(String(run.frames.at(-1)!.transform), ghost.style.transformOrigin);
    expect(near(last, where["viewer:graveyard"])).toBe(true);
    // Its card inside lifts from the start (the spark's RESOLVE_MS), then
    // is itself again as it lands.
    const inside = calls.find(
      (c) =>
        c.element !== ghost &&
        ghost.contains(c.element) &&
        String(c.frames[1]?.transform ?? "").includes("translateY"),
    )!;
    expect(inside).toBeTruthy();
    expect(delayOf(inside)).toBe(0);
    expect(Number(inside.options.duration)).toBe(RESOLVE_MS + Number(run.options.duration));
    expect(String(inside.frames.at(-1)!.transform)).toBe("translateY(0px) scale(1)");
  });

  it("the cards left on the stack move down only once it has lifted off", () => {
    const bolt: StackView = { ...shock, id: "stack:6", name: "Lightning Bolt", card: "card:23" };
    const view = render(draw([], { stack: [shock, bolt] }));
    view.rerender(draw([], { stack: [bolt] }));
    expect(slotOf(view.container, bolt.id).style.transitionDelay).toContain(`${RESOLVE_MS}ms`);
    // The next board, nothing leaving: no wait.
    view.rerender(draw([], { stack: [bolt] }));
    expect(slotOf(view.container, bolt.id).style.transitionDelay).toBe("");
  });
});

describe("F-0184-B · countered: the ash card is seen all the way into its owner's graveyard", () => {
  it("its last pose is still drawn (no fade-out just before the tile)", () => {
    const from = { x: 0, y: 0, s: 3, r: 0, o: 1 };
    const to = { x: 100, y: 400, s: 0.5, r: 0, o: 1 };
    const end = counterPose(COUNTER_MS, from, to, g.cardH);
    expect(end.o).toBeCloseTo(0.75);
    const late = counterPose(COUNTER_MS * 0.97, from, to, g.cardH);
    expect(late.o).toBeCloseTo(0.75);
  });
});

describe("F-0184-C · a permanent spell: its stack card lands in its slot, solid", () => {
  it("Grizzly Bears resolves: the card on the table glides from its stack spot at full opacity", () => {
    const spell: StackView = { ...shock, id: "stack:9", name: "Grizzly Bears", card: "card:2" };
    const view = render(draw([], { stack: [spell] }));
    calls.length = 0;
    view.rerender(draw([card("card:2", 1, "Grizzly Bears")], { stack: [] }));
    const slot = slotOf(view.container, "card:2");
    const run = calls
      .filter((c) => c.element === slot && c.frames[0]?.opacity !== undefined)
      .at(-1)!;
    expect(run).toBeTruthy();
    expect(Number(run.frames[0]!.opacity)).toBe(1);
  });
});

const pips: PayPip[] = [
  { symbol: "R", paid: false },
  { symbol: "1", generic: true, paid: true, colour: "R", ball: "3:0" },
];
const equipper = () => card("card:40", 1, "Bonesplitter", { art: "bonesplitter.jpg" });

describe("F-0184-D · an ability paid like a spell, at 1.5 times", () => {
  it("its own card stands at the stack's next spot, its pips under it; the stack keeps its size", () => {
    const view = render(
      draw(
        [equipper()],
        { stack: [shock] },
        {
          stackPay: pips,
          stackPayLive: true,
          stackPayCard: { id: "card:40", name: "Bonesplitter", does: "Equip {1}" },
        },
      ),
    );
    // Spec 0254 -- the stack has a card: the ability still has its own card,
    // and the stack card (another card) has no pips.
    expect(view.container.querySelectorAll(".bf-stack-paying [data-paying-ability]")).toHaveLength(
      1,
    );
    expect(slotOf(view.container, shock.id).querySelector(".bf-owe-pips")).toBeNull();
    view.rerender(
      draw(
        [equipper()],
        { stack: [] },
        {
          stackPay: pips,
          stackPayLive: true,
          stackPayCard: { id: "card:40", name: "Bonesplitter", does: "Equip {1}" },
        },
      ),
    );
    const slot = view.container.querySelector<HTMLElement>(".bf-stack-paying")!;
    expect(slot.style.transform).toContain(`scale(${ABILITY_PAY_SCALE})`);
    const own = slot.querySelector<HTMLElement>("[data-paying-ability]")!;
    expect(own.dataset["payingAbility"]).toBe("card:40");
    expect(own.querySelector(".gs-cast-sway")).toBeTruthy();
    expect(own.querySelector(".gs-cast-embers")).toBeTruthy();
    expect(own.textContent).toContain("Ability");
    expect(own.textContent).toContain("Equip");
    expect(own.querySelectorAll("[data-ball]")).toHaveLength(1);
    expect(own.querySelectorAll(".bf-owe-pip")).toHaveLength(2);
  });

  it("paid: its card stays while the last ball lands, then goes with the payment", () => {
    const asked = {
      stackPay: pips,
      stackPayLive: true,
      stackPayCard: { id: "card:40", name: "Bonesplitter", does: "Equip {1}" },
    };
    const view = render(draw([equipper()], { stack: [] }, asked));
    // The question is over; its last ball still lands (stackPay held).
    view.rerender(draw([equipper()], { stack: [] }, { stackPay: pips, stackPayLive: false }));
    expect(view.container.querySelectorAll("[data-paying-ability]")).toHaveLength(1);
    // The hold is over: it lingers PAY_LINGER_MS for its stack card, then goes.
    vi.useFakeTimers();
    view.rerender(draw([equipper()], { stack: [] }, { stackPay: null, stackPayLive: false }));
    expect(view.container.querySelectorAll("[data-paying-ability]")).toHaveLength(1);
    act(() => {
      vi.advanceTimersByTime(PAY_LINGER_MS + 40);
    });
    expect(view.container.querySelectorAll("[data-paying-ability]")).toHaveLength(0);
    vi.useRealTimers();
    // A later held pill with no ability card: alone, never drawn (spec 0066).
    view.rerender(draw([equipper()], { stack: [] }, { stackPay: pips, stackPayLive: false }));
    expect(view.container.querySelectorAll(".bf-stack-paying")).toHaveLength(0);
  });

  it("1.5 times the old small paying card, short of the readable stack", () => {
    expect(ABILITY_PAY_SCALE).toBeCloseTo(STACK_SCALE * 1.5);
    expect(ABILITY_PAY_SCALE).toBeLessThan(STACK_READ_SCALE);
  });

  it("a payment with no ability card: its pips alone", () => {
    const view = render(draw([], { stack: [] }, { stackPay: pips, stackPayLive: true }));
    const slot = view.container.querySelector<HTMLElement>(".bf-stack-paying")!;
    expect(slot.querySelector("[data-paying-ability]")).toBeNull();
    expect(slot.querySelector(".bf-owe-pips")).toBeTruthy();
    expect(slot.style.transform).toContain(`scale(${STACK_READ_SCALE})`);
  });

  it("no picture to show: the card's plain face", () => {
    const view = render(
      <AbilityPaying
        ability={{ id: "card:40", name: "Bonesplitter", art: null, manaCost: "{1}", does: null }}
        artUrl={(a) => a}
        face={<i data-face="plain" />}
        pips={null}
      />,
    );
    expect(view.container.querySelector("[data-face]")).toBeTruthy();
  });

  it("spec 0262 (A-03): no hover note on it, which the pointer passing through could never show", () => {
    const view = render(
      <AbilityPaying
        ability={{
          id: "card:40",
          name: "Bonesplitter",
          art: "b.jpg",
          manaCost: "{1}",
          does: "Equip {1}",
        }}
        artUrl={(a) => a}
        face={null}
        pips={null}
      />,
    );
    expect(view.container.querySelector("[data-paying-ability] img")).toBeTruthy();
    expect(view.container.querySelector("[data-hover-note]")).toBeNull();
  });
});

describe("F-0184-E · paid: its stack card rises from the paying card, solid, a slight grow", () => {
  it("Equip paid: the new stack card starts where the paying card was, drawn from the first frame", () => {
    const paying = {
      stackPay: pips,
      stackPayLive: true,
      stackPayCard: { id: "card:40", name: "Bonesplitter", does: "Equip {1}" },
    };
    const view = render(draw([equipper()], { stack: [] }, paying));
    const was = view.container.querySelector<HTMLElement>(".bf-stack-paying")!.style.transform;
    calls.length = 0;
    const equip: StackView = {
      id: "stack:12",
      name: "Bonesplitter",
      kind: "ability",
      source: "card:40",
      targets: [],
      seat: 1,
      art: "bonesplitter.jpg",
      does: "Equip {1}",
    };
    // Its last ball still lands as the stack card arrives (stackPay held).
    view.rerender(draw([equipper()], { stack: [equip] }, { stackPay: pips, stackPayLive: false }));
    const slot = slotOf(view.container, equip.id);
    const rise = runOf(slot)!;
    expect(rise).toBeTruthy();
    expect(Number(rise.frames[0]!.opacity)).toBe(1);
    const at = /translate3d\(([-\d.e]+)px, ([-\d.e]+)px/.exec(String(rise.frames[0]!.transform))!;
    const then = /translate3d\(([-\d.e]+)px, ([-\d.e]+)px/.exec(was)!;
    expect(Number(at[1])).toBeCloseTo(Number(then[1]), 0);
    expect(Number(at[2])).toBeCloseTo(Number(then[2]), 0);
    expect(String(rise.frames[0]!.transform)).toContain(`scale(${ABILITY_PAY_SCALE})`);
    // Its pips under it, no words.
    expect(view.container.querySelectorAll(".bf-owe-pips")).toHaveLength(1);
    expect(slot.querySelector(".bf-owe-pips")!.textContent).toBe("");
  });

  it("a later ability of the same card (no paying card just drawn) rises from its source as before", () => {
    vi.spyOn(performance, "now").mockReturnValue(0);
    const view = render(
      draw(
        [equipper()],
        { stack: [] },
        {
          stackPay: pips,
          stackPayLive: true,
          stackPayCard: { id: "card:40", name: "Bonesplitter", does: "Equip {1}" },
        },
      ),
    );
    view.rerender(draw([equipper()], { stack: [] }));
    vi.spyOn(performance, "now").mockReturnValue(60_000);
    calls.length = 0;
    const equip: StackView = {
      id: "stack:13",
      name: "Bonesplitter",
      kind: "ability",
      source: "card:40",
      targets: [],
      seat: 1,
    };
    view.rerender(draw([equipper()], { stack: [equip] }));
    const rise = runOf(slotOf(view.container, equip.id));
    expect(rise, "it must move in at all").toBeTruthy();
    expect(Number(rise!.frames[0]!.opacity)).toBe(0);
  });
});

describe("leaving.ts · the lift", () => {
  it("lifts and swells over the spark, holds into the glide, lands as itself", () => {
    const f = liftFrames(400, 600, 100);
    expect(f[0]!.offset).toBe(0);
    expect(f[1]!.offset).toBeCloseTo(0.4);
    expect(String(f[1]!.transform)).toBe(`translateY(${-100 * LIFT_SHARE}px) scale(${LIFT_GROW})`);
    expect(f[2]!.transform).toBe(f[1]!.transform);
    expect(f.at(-1)!.offset).toBe(1);
    expect(f.at(-1)!.transform).toBe("translateY(0px) scale(1)");
  });
});

describe("leaving.ts · which payment is an ability's card", () => {
  const equip = { kind: "ability", name: "Bonesplitter", card: "card:40", effect: "Equip {1}" };
  it("an activated ability, while asked: its card", () => {
    expect(payingAbility(true, equip)).toEqual({
      id: "card:40",
      name: "Bonesplitter",
      does: "Equip {1}",
    });
    expect(payingAbility(true, { ...equip, effect: null })?.does).toBeNull();
  });
  it("not asked, a trigger, a spell, or no card: none", () => {
    expect(payingAbility(false, equip)).toBeNull();
    expect(payingAbility(true, { ...equip, kind: "trigger" })).toBeNull();
    expect(payingAbility(true, { ...equip, kind: "spell" })).toBeNull();
    expect(payingAbility(true, { ...equip, card: null })).toBeNull();
    expect(payingAbility(true, null)).toBeNull();
  });
});

// 0184 fix d (Gate 9 live reshoot, 2026-12-17) -- Gemstone Array's charge ability, The Mind
// Stone's harness and Fleecemane Lion's monstrosity: once the ability had landed on the
// stack, its paid pips stood in a tall column over the ability's words on the payer's
// screen. The quiet pill kept the trigger pill's place inside the card's foot, and a pill
// centred at left 50% may take only half the card's width, so the pips wrapped one per row.
// Now: under the card, side by side, as a spell's cost row sits under its casting card, and
// as the paying card already held them. The real layout: e2e/match-ability-pips.spec.ts.
describe("0184 fix d · a landed ability's paid pips under the card, side by side", () => {
  const css = readFileSync(join(process.cwd(), "src", "battlefield", "battlefield.css"), "utf8");
  /** Every declaration of the rules whose selector list names `selector`, in order. */
  const declsOf = (selector: string) => {
    const out = new Map<string, string>();
    for (const m of css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^}]*)\}/g)) {
      const names = m[1]!.split(",").map((s) => s.trim().replace(/\s+/g, " "));
      if (!names.includes(selector)) continue;
      for (const d of m[2]!.split(";")) {
        const at = d.indexOf(":");
        if (at > 0) out.set(d.slice(0, at).trim(), d.slice(at + 1).trim());
      }
    }
    return out;
  };
  const gemstone: PayPip[] = [
    { symbol: "1", generic: true, paid: true, colour: "R", ball: "3:0" },
    { symbol: "1", generic: true, paid: true, colour: "R", ball: "3:1" },
  ];

  it("landed, paid with two mana: one pill of two pips beside the card, not inside it", () => {
    const view = render(
      draw(
        [equipper()],
        { stack: [] },
        {
          stackPay: gemstone,
          stackPayLive: true,
          stackPayCard: { id: "card:40", name: "Gemstone Array", does: "Put a charge counter" },
        },
      ),
    );
    const charge: StackView = {
      id: "stack:14",
      name: "Gemstone Array",
      kind: "ability",
      source: "card:40",
      targets: [],
      seat: 1,
      art: "gemstone.jpg",
      does: "RudeLeft puts a charge counter on Gemstone Array.",
    };
    view.rerender(
      draw([equipper()], { stack: [charge] }, { stackPay: gemstone, stackPayLive: false }),
    );
    const slot = slotOf(view.container, charge.id);
    const pill = slot.querySelector<HTMLElement>(".bf-owe-pips")!;
    expect(pill.querySelectorAll(".bf-owe-pip")).toHaveLength(2);
    // The slot's child, beside the card: never inside it, over its words plate.
    expect(pill.parentElement).toBe(slot);
    expect(pill.closest(".bf-stack-card")).toBeNull();
  });

  // Spec 0254 -- one row for every case (the paying card, a landed ability, a
  // trigger): under the card, side by side, a casting spell's cost row.
  it(".bf-owe-pips: under the card, side by side, never squeezed into a column", () => {
    const d = declsOf(".bf-owe-pips");
    expect(d.get("top")).toMatch(/^calc\(100% \+/);
    expect(d.get("display")).toBe("flex");
    expect(d.get("white-space")).toBe("nowrap");
  });
});
