// @vitest-environment jsdom

// Spec 0179 -- Phase 12 Gate 7a, Standard 5 step 2: one card, one journey; no
// fades; the other player's back turns in place (Decisions 46 E2 B and E6 C,
// 47 E1 A+). The real game screen, its socket replaced, handed the boards and
// questions the worker sends.
//
// F-0179-A (E1 A+): the casting card is ONE element from its place to the
//   stack: never removed and drawn again; it calms (sway, sparks, cost) and
//   glides at once, solid the whole way, onto its stack card's box.
// F-0179-B (E1 A+, answer case): a spell cast while another is on the stack
//   waits beside the readable stack, never over the spell it answers, and
//   glides onto the top of the stack once paid.
// F-0179-C (E2 B): no fades, no jumps, one size: a question does not shrink
//   the stack (only a choosable card under its column does); pointing at a
//   stack card fades nothing and brings nothing forward.
// F-0179-D (E6 C): the other player's back turns face up on the same element,
//   where it waits, and that same card glides in; its face is not drawn
//   before (HID).
// F-0190-G (spec 0190, HID-005, Decision 39; added at Gate 9): no target
//   pointer on a card or a life shield while the other player's cast is
//   still a back on its way; there once it lands.

import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_LOBBY, type MatchView } from "../../lobby/state";
import { reduceMatch, type MatchState } from "../../match/state";
import { CALM_MS, FLIP_MS, HOLD_MS } from "./castingTimes";
import {
  STACK_READ_SCALE,
  STACK_SCALE,
  stackBadgeRects,
  stackSpotBoxes,
} from "../motion/stackPlaces";
import { expectNearPx } from "../../testing/test-css";
import { geometry as layoutGeometry } from "../board/geometry";
import { type Box } from "../board/layoutTypes";
import { LEVEL } from "../look/layers";
import { castingStackBox, chooseUnderStack } from "./stepAside";

const socket = vi.hoisted(() => ({
  onState: null as null | ((apply: (previous: MatchState) => MatchState) => void),
  answered: [] as (string | null)[],
}));
vi.mock("../../match/connection", async (original) => ({
  ...(await original<typeof import("../../match/connection")>()),
  connectMatch: (_url: string, onState: (apply: (previous: MatchState) => MatchState) => void) => {
    socket.onState = onState;
    return {
      answer: (_id: number, actionId: string | null) => socket.answered.push(actionId),
      search: () => {},
      concede: () => {},
      endForAway: () => {},
      reportsClosed: () => {},
      close: () => {},
    };
  },
}));
vi.mock("../../shell/LobbyConnection", () => ({
  useLobbyConnection: () => ({ lobby: EMPTY_LOBBY, setLobby: () => {}, send: () => {} }),
}));

const { GameScreen } = await import("../GameScreen");

type Recorded = {
  element: Element;
  frames: Keyframe[];
  animation: Animation;
  options?: KeyframeAnimationOptions | undefined;
};
let animations: Recorded[] = [];
let clock = 0;
const size = { width: 1920, height: 947 };
const g = layoutGeometry(size);
beforeEach(() => {
  animations = [];
  socket.answered = [];
  clock = 1000;
  window.sessionStorage.clear();
  vi.useFakeTimers({
    toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"],
  });
  vi.spyOn(performance, "now").mockImplementation(() => clock);
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  vi.stubGlobal("CSSAnimation", class {});
  vi.stubGlobal("CSSTransition", class {});
  // No frame ever comes here: afterPaint's cap is what removes a flight.
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  Element.prototype.animate = function (
    this: Element,
    frames: Keyframe[],
    options?: KeyframeAnimationOptions,
  ) {
    const animation = {
      cancel() {},
      finish() {},
      commitStyles() {},
      onfinish: null as null | (() => void),
      oncancel: null,
      playState: "running",
      currentTime: 0,
      playbackRate: 1,
      effect: { getComputedTiming: () => ({ endTime: 0, iterations: 1 }), updateTiming() {} },
      updatePlaybackRate: () => {},
    } as unknown as Animation;
    animations.push({ element: this, frames, animation, options });
    return animation;
  };
  (Element.prototype as { getAnimations?: unknown }).getAnimations = () => [];
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete (Element.prototype as { animate?: unknown }).animate;
  delete (Element.prototype as { getAnimations?: unknown }).getAnimations;
});
HTMLCanvasElement.prototype.getContext = (() => null) as never;
Object.defineProperty(HTMLElement.prototype, "clientWidth", {
  configurable: true,
  get: () => size.width,
});
Object.defineProperty(HTMLElement.prototype, "clientHeight", {
  configurable: true,
  get: () => size.height,
});
// jsdom lays nothing out: a box is what its inline style says.
const styleBox = (el: Element) => {
  const s = (el as HTMLElement).style;
  return {
    x: parseFloat(s.left) || 0,
    y: parseFloat(s.top) || 0,
    w: parseFloat(s.width) || 0,
    h: parseFloat(s.height) || 0,
  };
};
Element.prototype.getBoundingClientRect = function (this: Element) {
  const { x, y, w, h } = styleBox(this);
  return {
    x,
    y,
    left: x,
    top: y,
    width: w,
    height: h,
    right: x + w,
    bottom: y + h,
    toJSON: () => ({}),
  };
};

const match = {
  matchId: "m-179",
  status: "RUNNING",
  failureCode: null,
  participants: [
    { seatNumber: 1, userId: "u-1", displayName: "Alice" },
    { seatNumber: 2, userId: "u-2", displayName: "Bob" },
  ],
  outcome: null,
} as unknown as MatchView;

let revision = 0;
function message(m: Record<string, unknown>) {
  act(() => socket.onState!((previous) => reduceMatch(previous, m)));
}
const send = (state: Record<string, unknown>) => message({ type: "MATCH_SNAPSHOT", state });
function state(seat: number, over: Record<string, unknown> = {}): Record<string, unknown> {
  revision += 1;
  return {
    stateRevision: revision,
    gameEpoch: 1,
    turn: 5,
    phase: "MAIN1",
    activeSeat: 1,
    prioritySeat: 1,
    seat,
    players: [
      { seat: 1, name: "Alice", life: 20, handCount: 3, libraryCount: 41 },
      { seat: 2, name: "Bob", life: 20, handCount: 5, libraryCount: 44 },
    ],
    battlefield: [],
    hand: [],
    otherHands: [],
    graveyard: [],
    exile: [],
    stack: [],
    casting: [],
    moves: [],
    ...over,
  };
}
let asked = 500;
function ask(kind: string, over: Record<string, unknown> = {}) {
  asked += 1;
  message({
    type: "DECISION_REQUEST",
    decisionId: asked,
    stateVersion: revision,
    actedForSeat: 1,
    authorisedSeat: 1,
    kind,
    mandatory: false,
    options: [],
    ...over,
  });
}
const open = (me: string) =>
  render(<GameScreen match={match} me={me} onLeave={() => {}} />).container;
const advance = (ms: number) => {
  clock += ms;
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};
const spell = (id: string, seat: number, name: string, extra: Record<string, unknown> = {}) => ({
  id,
  seat,
  owner: seat,
  name,
  kind: "instant",
  types: "Instant",
  tapped: false,
  faceDown: false,
  known: true,
  manaCost: "{R}",
  art: null,
  ...extra,
});
const entry = (id: string, source: string, seat: number, name: string) => ({
  id,
  kind: "spell",
  source,
  controller: seat,
  name,
  description: name,
  manaCost: "{R}",
  targets: [],
});
const castCard = (c: ParentNode) => c.querySelector<HTMLElement>(".gs-cast:not(.gs-cast-leaving)");
const leaving = (c: ParentNode) => c.querySelector<HTMLElement>(".gs-cast-leaving");
const slotOf = (c: ParentNode, id: string) =>
  c.querySelector<HTMLElement>(`[data-object-id="${id}"]`)!.closest<HTMLElement>(".bf-slot")!;
/** A stack slot's drawn box: the board places it by transform. */
const stackBox = (c: ParentNode, id: string) => {
  const t = slotOf(c, id).style.transform;
  const m = /translate3d\((-?[\d.]+)px, (-?[\d.]+)px/.exec(t)!;
  const scale = Number(/scale\(([^)]+)\)/.exec(t)![1]);
  return { x: Number(m[1]), y: Number(m[2]), w: g.cardW * scale, h: g.cardH * scale, scale };
};
const overlaps = (
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

const allCasts = (c: ParentNode) => c.querySelectorAll(".gs-cast").length;
/** Every casting-card element taken out of the page since [watch] began. */
function watch(c: HTMLElement) {
  const removed: Element[] = [];
  const read = (list: MutationRecord[]) => {
    for (const m of list)
      m.removedNodes.forEach((n) => {
        if (n instanceof Element && (n.matches(".gs-cast") || n.querySelector(".gs-cast")))
          removed.push(n);
      });
  };
  const observer = new MutationObserver(read);
  observer.observe(c, { childList: true, subtree: true });
  return () => {
    read(observer.takeRecords());
    return removed;
  };
}
const finish = (a: Recorded) =>
  act(() => {
    (a.animation.onfinish as null | (() => void))?.call(a.animation);
  });
/** The glide's last keyframe as a box, from the card's own box (translate + scale about its middle). */
function endBox(from: { x: number; y: number; w: number; h: number }, frames: Keyframe[]) {
  const t = String(frames.at(-1)!["transform"]);
  const m = /translate\((-?[\d.]+)px, (-?[\d.]+)px\) scale\(([\d.]+)\)/.exec(t)!;
  const k = Number(m[3]);
  const cx = from.x + from.w / 2 + Number(m[1]);
  const cy = from.y + from.h / 2 + Number(m[2]);
  return { x: cx - (from.w * k) / 2, y: cy - (from.h * k) / 2, w: from.w * k, h: from.h * k };
}

// --- F-0179-A -----------------------------------------------------------------------------------

describe("F-0179-A (E1 A+) · one card, one journey: the casting card itself glides onto the stack", () => {
  it("the same element from its place to the stack: never removed and redrawn, calming as it sets off, solid all the way", () => {
    const c = open("u-1");
    const shock = spell("card:5", 1, "Shock");
    send(state(1, { hand: [shock] }));
    send(state(1, { casting: [shock] }));
    const card = castCard(c)!;
    expect(card).not.toBeNull();
    const place = styleBox(card);
    const removed = watch(c);
    // Paid: Shock on the stack, her response window.
    send(state(1, { stack: [entry("stack:4", "card:5", 1, "Shock")] }));
    ask("chooseSpellAbilityToPlay", { window: true });
    // The same element, now on its way; never a second one.
    expect(leaving(c)).toBe(card);
    expect(allCasts(c)).toBe(1);
    expect(removed()).toEqual([]);
    // It sets off at once (no wait): its glide is already running.
    const glides = animations.filter(
      (a) => a.element === card && String(a.frames.at(-1)?.["transform"] ?? "").includes("scale"),
    );
    expect(glides.length).toBe(1);
    const glide = glides[0]!;
    // Solid the whole way: no keyframe below full strength.
    for (const f of glide.frames) expect(f["opacity"] ?? 1).toBe(1);
    // It ends exactly on its stack card's box.
    const spot = stackSpotBoxes(g, 1, STACK_READ_SCALE)[0]!;
    expectNearPx(endBox(place, glide.frames), { x: spot.x, y: spot.y, w: spot.w, h: spot.h });
    // It calms as it sets off: the sway eases straight, the sparks die, the cost folds in.
    const calm = (sel: string) =>
      animations.find((a) => a.element === card.querySelector(sel) && a.frames.length === 2);
    expect(String(calm(".gs-cast-sway")!.frames[1]!["transform"])).toBe("none");
    expect(calm(".gs-cast-embers")!.frames[1]!["opacity"]).toBe(0);
    expect(calm(".gs-cast-cost")!.frames[1]!["opacity"]).toBe(0);
    for (const sel of [".gs-cast-sway", ".gs-cast-embers", ".gs-cast-cost"])
      expect(calm(sel)!.options?.duration, sel).toBe(CALM_MS);
    // In the air: its stack card waits (one card at a time).
    expect(slotOf(c, "stack:4").style.opacity).toBe("0");
    // Landed: the stack card under it, whole; a painted frame later, the card goes.
    finish(glide);
    expect(slotOf(c, "stack:4").style.opacity).not.toBe("0");
    expect(leaving(c)).toBe(card);
    advance(120);
    expect(allCasts(c)).toBe(0);
    // Taken away once, at the end, and never drawn again in between.
    expect(removed().length).toBe(1);
  });
});

// --- F-0179-B -----------------------------------------------------------------------------------

describe("F-0179-B (E1 A+, the answer case) · a spell answering one on the stack waits beside it", () => {
  it("Alice's Counterspell waits beside Bob's readable Shock while she aims and pays, then glides onto the top", () => {
    const c = open("u-1");
    const shock = entry("stack:3", "card:40", 2, "Shock");
    const counter = spell("card:7", 1, "Counterspell", { manaCost: "{U}{U}" });
    send(state(1, { stack: [shock], hand: [counter] }));
    send(state(1, { stack: [shock], casting: [counter] }));
    ask("chooseTargetsFor", {
      prompt: "Choose target spell",
      options: [{ actionId: "target:stack:3", label: "Shock", objectId: "stack:3" }],
    });
    const card = castCard(c)!;
    const box = styleBox(card);
    // Beside the readable stack (the stack's one size, even while she is asked).
    {
      const place = castingStackBox(g, 1, STACK_READ_SCALE);
      expectNearPx(box, { x: place.x, y: place.y, w: place.w, h: place.h });
    }
    const shockBox = stackBox(c, "stack:3");
    expect(shockBox.scale).toBe(STACK_READ_SCALE);
    // Never over the spell it answers, nor its number and face badges.
    expect(overlaps(box, shockBox)).toBe(false);
    for (const b of stackBadgeRects([{ ...shockBox, rotation: 0, z: 0 }], g.cardH))
      expect(box.x + box.w).toBeLessThanOrEqual(b.x0);
    // The Shock can be chosen, and is not under the card.
    expect(
      c.querySelector('button[data-object-id="stack:3"]')!.getAttribute("data-choosable"),
    ).toBe("true");
    // Paid: the same card glides onto the top of the stack.
    send(state(1, { stack: [entry("stack:8", "card:7", 1, "Counterspell"), shock] }));
    ask("chooseSpellAbilityToPlay", { window: true });
    expect(leaving(c)).toBe(card);
    const glide = animations.filter(
      (a) => a.element === card && String(a.frames.at(-1)?.["transform"] ?? "").includes("scale"),
    )[0]!;
    const front = stackSpotBoxes(g, 2, STACK_READ_SCALE)[0]!;
    expectNearPx(endBox(box, glide.frames), { x: front.x, y: front.y, w: front.w, h: front.h });
  });
});

// --- F-0179-C -----------------------------------------------------------------------------------

describe("F-0179-C (E2 B) · no fades, no jumps, one size", () => {
  it("a question keeps the stack readable; pointing at a stack card fades nothing and brings nothing forward", () => {
    const c = open("u-1");
    const first = entry("stack:3", "card:40", 2, "Shock");
    const second = entry("stack:2", "card:41", 2, "Lightning Bolt");
    const counter = spell("card:7", 1, "Counterspell", { manaCost: "{U}{U}" });
    const stack = [first, second];
    send(state(1, { stack, hand: [counter] }));
    // Not asked: readable.
    expect(stackBox(c, "stack:2").scale).toBe(STACK_READ_SCALE);
    send(state(1, { stack, casting: [counter] }));
    ask("chooseTargetsFor", {
      prompt: "Choose target spell",
      options: [
        { actionId: "target:stack:3", label: "Shock", objectId: "stack:3" },
        { actionId: "target:stack:2", label: "Lightning Bolt", objectId: "stack:2" },
      ],
    });
    // Asked: still readable (it zoomed to half size before).
    expect(stackBox(c, "stack:3").scale).toBe(STACK_READ_SCALE);
    expect(stackBox(c, "stack:2").scale).toBe(STACK_READ_SCALE);
    const card = castCard(c)!;
    const lower = slotOf(c, "stack:2");
    const zBefore = lower.style.zIndex;
    expect(Number(zBefore)).toBe(LEVEL.stackFront - 1);
    // Point at the strip behind, inside the card's box: no jump to the front, no fade.
    const strip = c.querySelector<HTMLElement>('button[data-object-id="stack:2"]')!;
    const box = styleBox(card);
    act(() => {
      fireEvent.pointerEnter(strip);
      strip.dispatchEvent(
        new PointerEvent("pointermove", {
          bubbles: true,
          clientX: box.x + box.w / 2,
          clientY: box.y + box.h / 2,
        }),
      );
    });
    expect(slotOf(c, "stack:2").style.zIndex).toBe(zBefore);
    expect(card.dataset["seeThrough"]).toBeUndefined();
  });

  it("chooseUnderStack: only a choosable card under the readable column makes it step back", () => {
    const column = stackSpotBoxes(g, 2, STACK_READ_SCALE);
    const under: Box = { ...column[0]!, w: g.cardW, h: g.cardH, scale: 1, rotation: 0, z: 0 };
    const away: Box = { ...under, x: g.play.x + 20 };
    const boxes = new Map([
      ["card:1", under],
      ["card:2", away],
    ]);
    expect(chooseUnderStack(g, boxes, ["card:1"], 2)).toBe(true);
    expect(chooseUnderStack(g, boxes, ["card:2"], 2)).toBe(false);
    expect(chooseUnderStack(g, boxes, [], 2)).toBe(false);
    // Nothing on the stack: nothing to step back.
    expect(chooseUnderStack(g, boxes, ["card:1"], 0)).toBe(false);
    expect(STACK_SCALE).toBeLessThan(STACK_READ_SCALE);
  });
});

// --- F-0179-D -----------------------------------------------------------------------------------

describe("F-0179-D (E6 C) · the other player's back turns face up in place, and that same card goes in", () => {
  it("Bob sees Alice's Counterspell back turn over on the same element, held, then glide onto his stack", () => {
    const c = open("u-2");
    const bolt = entry("stack:3", "card:40", 2, "Lightning Bolt");
    send(state(2, { stack: [bolt] }));
    const counter = spell("card:7", 1, "Counterspell", { manaCost: "{U}{U}" });
    send(state(2, { stack: [bolt], casting: [counter] }));
    const card = castCard(c)!;
    expect(card.querySelector(".gs-cast-back")).not.toBeNull();
    // HID: its face is not drawn while it is a back.
    expect(card.querySelector(".gs-cast-picture, .gs-cast-words")).toBeNull();
    expect(card.textContent).not.toContain("Counterspell");
    const box = styleBox(card);
    expect(overlaps(box, stackBox(c, "stack:3"))).toBe(false);
    const removed = watch(c);
    const mark = animations.length;
    // Committed: on the stack.
    send(state(2, { stack: [entry("stack:8", "card:7", 1, "Counterspell"), bolt] }));
    expect(leaving(c)).toBe(card);
    expect(allCasts(c)).toBe(1);
    // It turns over right here: its back leaf folds away, its face unfolds, on this card.
    const back = card.querySelector(".gs-cast-back")!.closest(".gs-cast-turn")!;
    const face = card.querySelector(
      ".gs-cast-turn .gs-cast-words, .gs-cast-turn .gs-cast-picture",
    )!;
    expect(face).not.toBeNull();
    expect(
      animations.some(
        (a) => a.element === back && String(a.frames[1]!["transform"]) === "scaleX(0)",
      ),
    ).toBe(true);
    expect(
      animations.some(
        (a) =>
          a.element === face.closest(".gs-cast-turn") &&
          String(a.frames[1]!["transform"]) === "scaleX(1)",
      ),
    ).toBe(true);
    // Held face up where it is: no glide yet.
    const glides = () =>
      animations
        .slice(mark)
        .filter(
          (a) =>
            a.element === card && String(a.frames.at(-1)?.["transform"] ?? "").includes("scale"),
        );
    advance(FLIP_MS + HOLD_MS - 50);
    expect(glides()).toEqual([]);
    advance(100);
    expect(glides().length).toBe(1);
    const front = stackSpotBoxes(g, 2, STACK_READ_SCALE)[0]!;
    expectNearPx(endBox(box, glides()[0]!.frames), {
      x: front.x,
      y: front.y,
      w: front.w,
      h: front.h,
    });
    for (const f of glides()[0]!.frames) expect(f["opacity"] ?? 1).toBe(1);
    finish(glides()[0]!);
    advance(120);
    expect(allCasts(c)).toBe(0);
    expect(removed().length).toBe(1);
  });
});

// --- F-0190-G (spec 0190, HID-005, Decision 39) -------------------------------------------------

// Gate 9 (2026-12-12): the target pointer never runs ahead of the table. While
// Bob's Shock is still a back turning over and flying in, Alice sees no pointer
// on the Bears it aims at, nor above her life shield; once his card has landed
// she does. Before he sends his target there is nothing to draw: the casting
// card carries no targets, and only Alice's own question marks chosen ones.
describe("F-0190-G · no target pointer while the other player's cast is hidden on its way", () => {
  it("Alice: Bob's Shock at her Bears and at her, no pointer until his card lands", () => {
    const c = open("u-1");
    const bears = spell("card:61", 1, "Grizzly Bears", {
      kind: "creature",
      types: "Creature — Bear",
      power: 2,
      toughness: 2,
    });
    send(state(1, { battlefield: [bears], activeSeat: 2, prioritySeat: 2 }));
    const shock = spell("card:71", 2, "Shock");
    // Bob is casting: his card is a back to Alice, and he is choosing targets.
    send(state(1, { battlefield: [bears], casting: [shock], activeSeat: 2, prioritySeat: 2 }));
    const pointerOn = (id: string) =>
      c
        .querySelector(`button[data-object-id="${id}"]`)!
        .closest(".bf-slot")!
        .querySelector("[data-pointer]");
    const shield = () => c.querySelector<HTMLElement>('.gs-seat[data-seat="1"] .gs-life')!;
    expect(pointerOn("card:61")).toBeNull();
    expect(shield().querySelector("[data-pointer]")).toBeNull();
    const card = castCard(c)!;
    expect(card.querySelector(".gs-cast-back")).not.toBeNull();
    const mark = animations.length;
    // Sent: on the stack aiming at both, its card still turning over beside it.
    const onStack = (targets: unknown[]) => ({
      ...entry("stack:9", "card:71", 2, "Shock"),
      targets,
    });
    send(
      state(1, {
        battlefield: [bears],
        stack: [onStack([{ object: "card:61" }, { player: 1 }])],
        activeSeat: 2,
        prioritySeat: 2,
      }),
    );
    expect(leaving(c)).toBe(card);
    const hidden = () => {
      expect(pointerOn("card:61")).toBeNull();
      expect(shield().querySelector("[data-pointer]")).toBeNull();
      expect(shield().className).not.toContain("gs-targeted");
    };
    hidden();
    // Turning over and held face up beside the stack: still none.
    advance(FLIP_MS + HOLD_MS - 50);
    hidden();
    // It glides and lands: now both wear Bob's pointer.
    advance(100);
    const glide = animations
      .slice(mark)
      .find(
        (a) => a.element === card && String(a.frames.at(-1)?.["transform"] ?? "").includes("scale"),
      )!;
    expect(glide).toBeTruthy();
    hidden();
    finish(glide);
    advance(120);
    expect(allCasts(c)).toBe(0);
    expect(pointerOn("card:61")!.getAttribute("data-pointer")).toBe("theirs");
    expect(shield().querySelector("[data-pointer]")!.getAttribute("data-pointer")).toBe("theirs");
  });
});
