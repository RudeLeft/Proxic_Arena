// @vitest-environment jsdom

// Spec 0254 item 6 (Phase 12 Decision 120, Canvas 51 section 4 A) -- paying for
// an ability shows on its own card, at the stack's next spot, also when the
// stack is not empty (its pips sat on the front stack card, another card); small
// cost circles under it, no words; a paid circle shows the symbol of the mana
// that paid it. A trigger's circles stand under its own stack card, a tax's at
// its creature's foot. The real game: e2e, filmed on a test server.

import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Board } from "../board/Board";
import { type BoardCard, type StackView } from "../board/boardTypes";
import { ABILITY_PAY_SCALE, watchedAbility } from "./leaving";
import { symbolUrl } from "../card/manaPictures";
import type { PayPip } from "./manaBalls";

type Call = { element: Element; frames: Keyframe[] };
const calls: Call[] = [];
beforeEach(() => {
  calls.length = 0;
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(1920);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(1080);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  (Element.prototype as unknown as { animate: unknown }).animate = function (
    this: Element,
    frames: Keyframe[],
    options: KeyframeAnimationOptions,
  ) {
    calls.push({ element: this, frames });
    return {
      onfinish: null,
      oncancel: null,
      cancel() {},
      playState: "running",
      currentTime: 0,
      playbackRate: 1,
      id: options.id ?? "",
      effect: { getComputedTiming: () => ({ endTime: 0, iterations: 1 }) },
      updatePlaybackRate() {},
    } as unknown as Animation;
  };
});
afterEach(() => {
  delete (Element.prototype as unknown as { animate?: unknown }).animate;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

let entered = 0;
function card(id: string, name: string, extra: Partial<BoardCard> = {}): BoardCard {
  return {
    id,
    seat: 1,
    name,
    kind: "creature",
    types: `Creature — ${name}`,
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
    enteredAt: ++entered,
    art: null,
    ...extra,
  };
}
const watchdogs = card("card:3", "Mushroom Watchdogs");
const food = card("card:9", "Food Token", {
  kind: "artifact",
  types: "Artifact — Food",
  art: "food.jpg",
});
const battlegrowth: StackView = {
  id: "stack:20",
  name: "Battlegrowth",
  kind: "spell",
  source: null,
  targets: [],
  seat: 1,
};
// Food Token's "{2}, {T}, Sacrifice this artifact: You gain 3 life.", one Forest paid.
const onePaid: PayPip[] = [
  { symbol: "1", generic: true, paid: true, colour: "G", ball: "4:0" },
  { symbol: "1", generic: true, paid: false },
];
const foodPaying = { id: "card:9", name: "Food Token", does: "You gain 3 life." };

function draw(
  battlefield: BoardCard[],
  stack: StackView[],
  more: Partial<Parameters<typeof Board>[0]> = {},
) {
  return (
    <Board
      battlefield={battlefield}
      hand={[]}
      opponentHand={[]}
      opponentName="Bob"
      viewerSeat={1}
      artUrl={(art) => art}
      arrivals={new Map()}
      departures={new Map()}
      returns={new Map()}
      tileMoves={[]}
      countered={new Set()}
      stack={stack}
      combat={null}
      damage={null}
      {...more}
    />
  );
}
const slotOf = (c: HTMLElement, id: string) =>
  c.querySelector(`[data-object-id="${id}"]`)!.closest<HTMLElement>(".bf-slot")!;
/** A slot's box on the board, from its transform and the table card's size. */
function boxOf(slot: HTMLElement) {
  const m = /translate3d\(([-\d.e]+)px, ([-\d.e]+)px, 0(?:px)?\).*?scale\(([-\d.e]+)/.exec(
    slot.style.transform,
  )!;
  const s = Number(m[3]);
  const w = Number.parseFloat(slot.style.width) * s;
  const h = Number.parseFloat(slot.style.height) * s;
  return { x0: Number(m[1]), y0: Number(m[2]), x1: Number(m[1]) + w, y1: Number(m[2]) + h, s };
}
const overlaps = (a: ReturnType<typeof boxOf>, b: ReturnType<typeof boxOf>) =>
  a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

describe("F-0254-F · an ability paid over a stack that is not empty", () => {
  it("its own card at the stack's next spot, beside the stack; the front card has no pips", () => {
    const c = render(
      draw([watchdogs, food], [battlegrowth], {
        stackPay: onePaid,
        stackPayLive: true,
        stackPayCard: foodPaying,
      }),
    ).container;
    const paying = c.querySelector<HTMLElement>(".bf-stack-paying")!;
    expect(paying.querySelector("[data-paying-ability]")!.getAttribute("data-paying-ability")).toBe(
      "card:9",
    );
    // Spec 0265 (Decision 133): its card is clean -- the pay window explains it.
    expect(paying.textContent).not.toContain("You gain 3 life.");
    const own = boxOf(paying);
    expect(own.s).toBeCloseTo(ABILITY_PAY_SCALE);
    // Never on another card: clear of Battlegrowth's stack card, its pips under it.
    const front = slotOf(c, battlegrowth.id);
    expect(overlaps(own, boxOf(front))).toBe(false);
    expect(front.querySelector(".bf-owe-pips")).toBeNull();
    expect(paying.querySelectorAll(".bf-owe-pips .bf-owe-pip")).toHaveLength(2);
    expect(c.querySelectorAll(".bf-owe-pips")).toHaveLength(1);
    // No words: the circles only.
    expect(c.textContent).not.toContain("Still to pay");
    expect(c.querySelector(".bf-owe-pips")!.textContent).toBe("");
  });

  it("paid: its stack card rises from its card, in front of the stack, and the card goes", () => {
    const view = render(
      draw([watchdogs, food], [battlegrowth], {
        stackPay: onePaid,
        stackPayLive: true,
        stackPayCard: foodPaying,
      }),
    );
    const was = boxOf(view.container.querySelector<HTMLElement>(".bf-stack-paying")!);
    calls.length = 0;
    // The Food was sacrificed to pay: its ability names where it was (leftFrom).
    const gain: StackView = {
      id: "stack:21",
      name: "Food Token",
      kind: "ability",
      source: null,
      leftFrom: "card:9",
      targets: [],
      seat: 1,
      does: "You gain 3 life.",
    };
    const paid = onePaid.map((p) => ({ ...p, paid: true, colour: "G", ball: p.ball ?? "5:0" }));
    view.rerender(draw([watchdogs], [gain, battlegrowth], { stackPay: paid, stackPayLive: false }));
    expect(view.container.querySelector(".bf-stack-paying")).toBeNull();
    const slot = slotOf(view.container, gain.id);
    const rise = calls.filter((x) => x.element === slot).at(-1)!;
    expect(rise).toBeTruthy();
    const at = /translate3d\(([-\d.e]+)px, ([-\d.e]+)px/.exec(String(rise.frames[0]!.transform))!;
    expect(Number(at[1])).toBeCloseTo(was.x0, 0);
    expect(Number(at[2])).toBeCloseTo(was.y0, 0);
    // Its circles stay under its own stack card while the last ball lands; none on Battlegrowth.
    expect(slot.querySelectorAll(".bf-owe-pips .bf-owe-pip")).toHaveLength(2);
    expect(slotOf(view.container, battlegrowth.id).querySelector(".bf-owe-pips")).toBeNull();
  });
});

describe("F-0254-G · a paid circle shows the mana that paid it", () => {
  it("a generic circle paid by a Forest shows the tree and keeps it; unpaid, a dim grey circle", () => {
    const c = render(
      draw([watchdogs, food], [battlegrowth], {
        stackPay: onePaid,
        stackPayLive: true,
        stackPayCard: foodPaying,
      }),
    ).container;
    const [first, second] = [...c.querySelectorAll<HTMLElement>(".bf-owe-pip")];
    expect(first!.tagName).toBe("IMG");
    expect(first!.getAttribute("src")).toBe(symbolUrl("G"));
    expect(first!.classList.contains("bf-owe-pip-paid")).toBe(true);
    expect(first!.dataset["ball"]).toBe("4:0");
    expect(second!.tagName).toBe("SPAN");
    expect(second!.getAttribute("src")).toBeNull();
    expect(second!.classList.contains("bf-owe-pip-generic")).toBe(true);
    expect(second!.classList.contains("bf-owe-pip-paid")).toBe(false);
  });

  it("a coloured symbol keeps its own symbol, lit once paid", () => {
    const pips: PayPip[] = [
      { symbol: "R", paid: true, colour: "R", ball: "6:0" },
      { symbol: "W", paid: false },
    ];
    const c = render(
      draw([watchdogs, food], [], { stackPay: pips, stackPayLive: true, stackPayCard: foodPaying }),
    ).container;
    const [red, white] = [...c.querySelectorAll<HTMLElement>(".bf-owe-pip")];
    expect(red!.getAttribute("src")).toBe(symbolUrl("R"));
    expect(red!.classList.contains("bf-owe-pip-paid")).toBe(true);
    expect(white!.getAttribute("src")).toBe(symbolUrl("W"));
    expect(white!.classList.contains("bf-owe-pip-paid")).toBe(false);
  });
});

describe("F-0254-H · a trigger's and a tax's circles", () => {
  it("a trigger asking for mana: the circles under its own stack card", () => {
    const trigger: StackView = {
      id: "stack:30",
      name: "Rhystic Study",
      kind: "trigger",
      source: "card:3",
      targets: [],
      seat: 1,
    };
    const c = render(
      draw([watchdogs], [trigger, battlegrowth], { stackPay: onePaid, stackPayLive: true }),
    ).container;
    expect(c.querySelector(".bf-stack-paying")).toBeNull();
    const own = slotOf(c, trigger.id).querySelector(".bf-owe-pips")!;
    expect(own.querySelectorAll(".bf-owe-pip")).toHaveLength(2);
    expect(own.querySelector("img")!.getAttribute("src")).toBe(symbolUrl("G"));
    expect(c.querySelectorAll(".bf-owe-pips")).toHaveLength(1);
  });

  it("a tax: the same circles at the creature's foot, nowhere on the stack", () => {
    const c = render(
      draw([watchdogs], [battlegrowth], {
        stackPay: onePaid,
        stackPayLive: true,
        stackPayAt: "card:3",
      }),
    ).container;
    const foot = c.querySelector<HTMLElement>('.bf-owe-foot[data-pay-for="card:3"]')!;
    expect(foot.querySelectorAll(".bf-owe-pips .bf-owe-pip")).toHaveLength(2);
    expect(foot.querySelector("img")!.getAttribute("src")).toBe(symbolUrl("G"));
    expect(c.querySelectorAll(".bf-owe-pips")).toHaveLength(1);
    expect(c.textContent).not.toContain("Still to pay");
  });
});

describe("F-0254-I · the other player sees the ability's own card", () => {
  const board = { seat: 2, battlefield: [{ id: "card:9", name: "Food Token" }] };
  it("their payment for a card on the battlefield: that card, by its name", () => {
    expect(watchedAbility(board, { for: "card:9", seat: 1 })).toEqual({
      id: "card:9",
      name: "Food Token",
      theirs: true,
    });
  });
  it("drawn with their edge, over their stack, its circles under it", () => {
    const c = render(
      draw([watchdogs, food], [battlegrowth], {
        stackPay: onePaid,
        stackPayCard: { id: "card:9", name: "Food Token", theirs: true },
      }),
    ).container;
    const paying = c.querySelector<HTMLElement>(".bf-stack-paying")!;
    expect(paying.querySelector(".bf-stack-card.bf-stack-theirs")).not.toBeNull();
    expect(paying.querySelector(".bf-stack-mine")).toBeNull();
    expect(paying.querySelectorAll(".bf-owe-pips .bf-owe-pip")).toHaveLength(2);
    expect(slotOf(c, battlegrowth.id).querySelector(".bf-owe-pips")).toBeNull();
  });
  it("your own payment, a card not on the battlefield, or none: nothing", () => {
    expect(watchedAbility(board, { for: "card:9", seat: 2 })).toBeNull();
    expect(watchedAbility(board, { for: "card:44", seat: 1 })).toBeNull();
    expect(watchedAbility(board, { for: null, seat: 1 })).toBeNull();
    expect(watchedAbility(null, { for: "card:9", seat: 1 })).toBeNull();
  });
});
