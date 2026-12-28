// @vitest-environment jsdom

// Spec 0245 (Phase 12 Decision 107 S8 to S10) -- the game choices of Canvas 45.
//
// F-0245-C  a long stack rolls by the wheel, a drag and its arrow marks; what it marks and when.
// F-0245-D  a hand you have seen: backs on the table, and the list as it was, with what everybody saw since.
// F-0245-E  MTG Arena's rebalanced card: its real name, one line in its window, still its own card.
// F-0245-F  two triggers of one card say their words; "target player draw a card".
// How far it rolls: stackRoll.test.ts. The real-click games: e2e/match-game-choices.spec.ts.

import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isRebalanced, listedName, realName, realWords } from "../../cards/cardNames";
import type { SeenHand } from "../../match/board";
import type { Decision } from "../../match/decision";
import { readNoun, targetWords } from "../../match/targetWords";
import { Board } from "./Board";
import { type StackView } from "./boardTypes";
import { snapCard, snapshot } from "../catalog/madeUp";
import { sameTrigger } from "../windows/triggers";
import { combatScript } from "../dev/fixture";
import { Inspect } from "../windows/Inspect";
import { ZoneViewer } from "../windows/ZoneViewer";
import { geometry } from "./geometry";
import { OrderTray } from "../windows/TriggerWindows";
import { groupCopies, lookedOn, sinceThen } from "./zoneTray";

const size = { width: 1920, height: 1080 };
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(size.width);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(size.height);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  (HTMLElement.prototype as unknown as { animate: unknown }).animate = () => ({
    finished: new Promise<void>(() => {}),
    onfinish: null,
    cancel() {},
    playState: "running",
    currentTime: 0,
    playbackRate: 1,
    effect: { getComputedTiming: () => ({ endTime: 0 }) },
  });
});
afterEach(() => {
  delete (HTMLElement.prototype as unknown as { animate?: unknown }).animate;
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const script = combatScript(8).board;
const spells = (n: number, from = 100): StackView[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `stack:${from + n - i}`,
    name: `Spell ${n - i}`,
    by: i % 2 ? "Ash" : "Bree",
    seat: i % 2 ? 1 : 2,
    kind: "spell",
    source: null,
    targets: [],
  }));

function table(stack: StackView[], extra: Partial<Parameters<typeof Board>[0]> = {}) {
  return (
    <Board
      battlefield={script.battlefield}
      hand={script.hand}
      viewerSeat={1}
      opponentName="Bree"
      artUrl={(a) => a}
      stack={stack}
      {...extra}
    />
  );
}
/** jsdom lays nothing out: every stack card answers as the one place the pointer is at. */
const overTheStack = (c: Element) => {
  for (const el of c.querySelectorAll(".bf-stack-slot"))
    vi.spyOn(el, "getBoundingClientRect").mockReturnValue(new DOMRect(1300, 100, 300, 420));
};
const wheel = (c: Element, deltaY: number, at = { clientX: 1400, clientY: 200 }) =>
  fireEvent.wheel(c.querySelector(".bf-root") ?? c.firstElementChild!, { deltaY, ...at });
const slot = (c: Element, id: string) =>
  c.querySelector(`[data-object-id="${id}"]`)!.closest<HTMLElement>(".bf-stack-slot")!;
const seen = (c: Element) =>
  [...c.querySelectorAll(".bf-stack-slot:not([data-rolled]) [data-object-id]")].map((el) =>
    el.getAttribute("data-object-id"),
  );
const marks = (c: Element): { above?: number; below?: number } =>
  Object.fromEntries<number>(
    [...c.querySelectorAll("[data-stack-more]")].map((el) => [
      el.getAttribute("data-stack-side")!,
      Number(el.getAttribute("data-stack-more")),
    ]),
  );

describe("F-0245-C · a long stack rolls", () => {
  const stack = spells(18);
  const ids = stack.map((s) => s.id);

  it("the wheel rolls the strips; the front card and the numbers stay; it ends at both ends", () => {
    const c = render(table(stack)).container;
    overTheStack(c);
    const slots = seen(c).length;
    const out = 18 - slots;
    expect(marks(c)).toEqual({ above: out });
    const front = slot(c, ids[0]!).style.transform;
    wheel(c, -100);
    expect(seen(c)).toEqual([ids[0], ...ids.slice(2, slots + 1)]);
    expect(marks(c)).toEqual({ above: out - 1, below: 1 });
    expect(slot(c, ids[0]!).style.transform).toBe(front);
    // Numbers stay true: entry 3 is still 3.
    expect(slot(c, ids[2]!).querySelector("[data-order]")!.getAttribute("data-order")).toBe("3");
    for (let i = 0; i < 30; i += 1) wheel(c, -100);
    expect(marks(c)).toEqual({ below: out });
    expect(seen(c).at(-1)).toBe(ids.at(-1));
    for (let i = 0; i < 30; i += 1) wheel(c, 100);
    expect(marks(c)).toEqual({ above: out });
  });

  it("a quick turn of the wheel, several notches between two draws, loses none", () => {
    const c = render(table(stack)).container;
    overTheStack(c);
    act(() => {
      for (let i = 0; i < 4; i += 1) wheel(c, -100);
    });
    expect(marks(c).below).toBe(4);
  });

  it("the wheel elsewhere, or over a stack that fits, does nothing", () => {
    const c = render(table(stack)).container;
    overTheStack(c);
    wheel(c, -100, { clientX: 400, clientY: 900 });
    expect(marks(c).below).toBeUndefined();
    const few = render(table(spells(4))).container;
    overTheStack(few);
    wheel(few, -100);
    expect(marks(few)).toEqual({});
    expect(few.querySelector("[data-rolled]")).toBeNull();
  });

  it("a click on a mark rolls a page; the marks say how many there really are", () => {
    const c = render(table(stack)).container;
    const slots = seen(c).length;
    fireEvent.click(c.querySelector('[data-stack-side="above"]')!);
    expect(marks(c).below).toBe(Math.min(slots - 1, 18 - slots));
    fireEvent.click(c.querySelector('[data-stack-side="below"]')!);
    expect(marks(c)).toEqual({ above: 18 - slots });
  });

  it("a mark is gold only while one out of sight there can be chosen; rolled into view, a click chooses it", () => {
    const last = ids.at(-1)!;
    const onAct = vi.fn();
    const c = render(table(stack, { choosable: new Set([last]), onPick: onAct })).container;
    overTheStack(c);
    const up = () => c.querySelector('[data-stack-side="above"]');
    expect(up()!.className).toContain("bf-stack-more-pick");
    for (let i = 0; i < 30; i += 1) wheel(c, -100);
    expect(up()).toBeNull();
    expect(c.querySelector('[data-stack-side="below"]')!.className).not.toContain("pick");
    expect(seen(c)).toContain(last);
    fireEvent.click(c.querySelector(`[data-object-id="${last}"]`)!);
    expect(onAct.mock.calls[0]?.[0]).toBe(last);
  });

  it("a drag rolls, and the click that ends it chooses nothing", () => {
    vi.useFakeTimers();
    const onAct = vi.fn();
    const c = render(table(stack, { choosable: new Set(ids), onPick: onAct })).container;
    overTheStack(c);
    const third = slot(c, ids[2]!);
    fireEvent.pointerDown(third, { button: 0, clientX: 1400, clientY: 200 });
    act(
      () =>
        void window.dispatchEvent(new MouseEvent("pointermove", { clientX: 1400, clientY: 340 })),
    );
    expect(marks(c).below).toBeGreaterThan(0);
    act(
      () => void window.dispatchEvent(new MouseEvent("pointerup", { clientX: 1400, clientY: 340 })),
    );
    fireEvent.click(c.querySelector(`[data-object-id="${ids[2]}"]`)!);
    expect(onAct).not.toHaveBeenCalled();
    act(() => void vi.runOnlyPendingTimers());
    expect(marks(c).below, "it stays where it was dragged").toBeGreaterThan(0);
    fireEvent.click(c.querySelector(`[data-object-id="${seen(c)[1]}"]`)!);
    expect(onAct).toHaveBeenCalledTimes(1);
  });

  it("something new rolls it back -- but never under a pointer that is pressing a strip", () => {
    vi.useFakeTimers();
    const view = render(table(stack));
    const c = view.container;
    overTheStack(c);
    wheel(c, -100);
    wheel(c, -100);
    const strip = seen(c)[3]!;
    const at = slot(c, strip).style.transform;
    fireEvent.pointerDown(slot(c, strip), { button: 0, clientX: 1400, clientY: 200 });
    const more = [{ ...stack[0]!, id: "stack:999", name: "New" }, ...stack];
    view.rerender(table(more));
    expect(slot(c, strip).style.transform, "pressed: it stays put").toBe(at);
    act(
      () => void window.dispatchEvent(new MouseEvent("pointerup", { clientX: 1400, clientY: 200 })),
    );
    act(() => void vi.runOnlyPendingTimers());
    expect(marks(c).below, "let go: back to rest").toBeUndefined();
    expect(seen(c).slice(0, 2)).toEqual(["stack:999", ids[0]]);
    // And with nothing pressed, at once; the old list coming back starts at rest too.
    wheel(c, -100);
    view.rerender(table(stack));
    expect(marks(c).below).toBeUndefined();
    view.rerender(table(more));
    expect(marks(c).below).toBeUndefined();
  });

  it("every entry stays on the board, so nothing has to appear: the covered ones take no click", () => {
    const c = render(table(stack)).container;
    expect(c.querySelectorAll(".bf-stack-slot")).toHaveLength(18);
    const covered = [...c.querySelectorAll<HTMLElement>(".bf-stack-slot[data-rolled]")];
    const top = slot(c, seen(c).at(-1)!).style.transform;
    covered.forEach((el) => expect(el.style.transform, "right behind the last strip").toBe(top));
  });
});

const hand = (over: Partial<SeenHand> = {}): SeenHand => ({
  seat: 2,
  turn: 4,
  of: 2,
  cards: [
    snapCard("seen:2:0", "Willbender", { seat: 2, owner: 2 }),
    snapCard("seen:2:1", "Opt", { seat: 2, owner: 2 }),
  ],
  since: [{ what: "faceDown", count: 1 }],
  ...over,
});

describe("F-0245-D · a hand you have seen", () => {
  it("says what everybody saw since, and that it could be any of them only while one is unseen", () => {
    expect(sinceThen(hand())).toBe(
      "1 card played face down. It could be one of these, or a card drawn later.",
    );
    expect(
      sinceThen(
        hand({
          since: [
            { what: "cast", count: 1, name: "Opt" },
            { what: "faceDown", count: 1, then: "up", name: "Willbender" },
            { what: "drawn", count: 1 },
          ],
        }),
      ),
    ).toBe("1 Opt cast. 1 card played face down, then turned up: Willbender. 1 card drawn.");
    expect(sinceThen(hand({ since: [{ what: "faceDown", count: 2 }] }))).toContain(
      "They could be any of these, or cards drawn later.",
    );
    expect(
      sinceThen(
        hand({
          since: [
            { what: "faceDown", count: 1 },
            { what: "drawn", count: 1 },
          ],
        }),
      ),
    ).toBe(
      "1 card played face down. It could be one of these, or a card drawn later. 1 card drawn.",
    );
    expect(lookedOn(hand())).toBe("You looked on turn 4");
  });

  it("the list shows the cards as they were seen, whose, when, and the line", () => {
    const c = render(
      <ZoneViewer
        board={snapshot({ seenHands: [hand()] })}
        seat={2}
        zone="hand"
        mySeat={1}
        artUrl={(a) => a}
        onZone={vi.fn()}
        onInspect={vi.fn()}
        onClose={vi.fn()}
      />,
    ).container;
    expect(c.textContent).toContain("Hand, As You Saw It");
    expect(c.querySelector(".gs-ztray-count")!.textContent).toContain("You looked on turn 4");
    expect(c.querySelectorAll(".gs-ztray-card")).toHaveLength(2);
    expect(c.querySelector(".gs-ztray-since")!.textContent).toBe(
      `Since then: ${sinceThen(hand())}`,
    );
  });
});

describe("F-0245-E · MTG Arena's rebalanced card", () => {
  const cat = (over = {}) =>
    snapCard("card:7", "Cauldron Familiar", {
      art: null,
      rulesText: "Cauldron Familiar can't block.",
      ...over,
    });
  const open = (card: ReturnType<typeof cat>) =>
    render(
      <Inspect
        card={card}
        name={card.name}
        costNow={null}
        artUrl={(a) => a}
        board={snapshot()}
        mySeat={1}
        onClose={vi.fn()}
      />,
    ).container;

  it("its window says so, and the printed card's does not", () => {
    expect(open(cat({ rebalanced: true })).querySelector("[data-rebalanced]")!.textContent).toBe(
      "MTG Arena's rebalanced version of this card",
    );
    expect(open(cat()).querySelector("[data-rebalanced]")).toBeNull();
  });

  it("never counted as a copy of the printed card", () => {
    const a = cat({ rebalanced: true });
    expect(groupCopies([a, { ...a, id: "card:8" }]).map((g) => g.copies)).toEqual([2]);
    expect(groupCopies([a, cat({ id: "card:8" })])).toHaveLength(2);
    const t = {
      id: "stack:1",
      kind: "trigger",
      name: "Cauldron Familiar",
      controller: 1,
      description: "x",
      targets: [],
    };
    type Entry = Parameters<typeof sameTrigger>[0];
    expect(sameTrigger(t as unknown as Entry, { ...t, id: "stack:2" } as unknown as Entry)).toBe(
      true,
    );
    expect(
      sameTrigger(
        t as unknown as Entry,
        { ...t, id: "stack:2", rebalanced: true } as unknown as Entry,
      ),
    ).toBe(false);
  });

  it("a deck's name, the player's name for it, and back", () => {
    expect(realName("A-Cauldron Familiar")).toBe("Cauldron Familiar");
    expect(realName("A-ha")).toBe("A-ha");
    expect(isRebalanced("Cauldron Familiar")).toBe(false);
    expect(listedName({ name: "Cauldron Familiar", rebalanced: true })).toBe("A-Cauldron Familiar");
    expect(realWords("A-Cauldron Familiar can't block. Half-A-Dozen.")).toBe(
      "Cauldron Familiar can't block. Half-A-Dozen.",
    );
  });
});

describe("F-0245-F · small words", () => {
  it("two triggers of one card are told apart by their words; a lone one is not repeated", () => {
    const ask = (labels: [string, string][]) =>
      render(
        <OrderTray
          decision={
            {
              decisionId: 1,
              kind: "orderSimultaneousAbilities",
              prompt: null,
              options: labels.map(([label, objectId], i) => ({
                actionId: `trigger:${i}:${objectId}`,
                label,
                objectId,
                payable: true,
              })),
              looking: [],
            } as unknown as Decision
          }
          board={snapshot({
            battlefield: [
              snapCard("card:5", "Omnath, Locus of Creation"),
              snapCard("card:6", "Soul Warden"),
            ],
          })}
          geometry={geometry(size)}
          busy={false}
          artUrl={(a) => a}
          onDone={vi.fn()}
        />,
      ).container;
    const c = ask([
      ["Omnath, Locus of Creation · When this creature enters, draw a card.", "card:5"],
      [
        "Omnath, Locus of Creation · Whenever a land you control enters, you gain 4 life.",
        "card:5",
      ],
      ["Soul Warden · Whenever another creature enters, you gain 1 life.", "card:6"],
    ]);
    const says = [...c.querySelectorAll(".gs-win-tile")].map(
      (t) => t.querySelector(".gs-win-tile-says")?.textContent ?? null,
    );
    // Spec 0258 item 21: every tile is named; the lone one's ability is not repeated.
    expect(says.sort()).toEqual([
      "Omnath, Locus of Creation When this creature enters, draw a card.",
      "Omnath, Locus of Creation Whenever a land you control enters, you gain 4 life.",
      "Soul Warden",
    ]);
  });

  it("a target player who does something is chosen as a player", () => {
    expect(
      targetWords("Cephalid Broker may have target player draw a card.", "Cephalid Broker")!.choose,
    ).toBe("Choose a target player.");
    expect(readNoun("opponent discard two cards.", true)).toBe("opponent");
    expect(readNoun("player or planeswalker.", true)).toBe("player or planeswalker");
    expect(readNoun("creature an opponent controls.", true)).toBe("creature an opponent controls");
  });
});
