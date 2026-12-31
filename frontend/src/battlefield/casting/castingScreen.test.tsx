// @vitest-environment jsdom

// How the casting card and the stack hand over (the owner's choice). The real
// game screen, its socket replaced, handed the boards and questions the worker
// sends.
//
// - the flight lands solid, and its stack card is drawn whole UNDER it before
//   it goes: never a frame with neither.
// - the response countdown (ring and 5 s) starts when the stack card has
//   landed, not when the question came; the auto-pass is 5 s after.
// - the other player's waiting card is placed for the stack this viewer sees:
//   beside the readable stack, never over the card it answers.
// - a modal spell is the big casting card from its mode question on; the hand
//   card is not drawn twice; the window points at the big card; the same
//   element carries on once the game casts it.

import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_LOBBY, type MatchView } from "../../lobby/state";
import { EMPTY_MATCH, reduceMatch, type MatchState } from "../../match/state";
import { FLIGHT_END_OPACITY } from "./castingTimes";
import {
  STACK_READ_SCALE,
  STACK_SCALE,
  stackBadgeRects,
  stackSpotBoxes,
} from "../motion/stackPlaces";
import { expectNearPx } from "../../testing/test-css";
import { geometry as layoutGeometry } from "../board/geometry";
import { castingStackBox } from "./stepAside";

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
const { castOnItsWay, announcedFromHand, CAST_PLACE } = await import("./castOnItsWay");
const { LANDED_FADE_MS } = await import("../motion/boardTimes");

type Recorded = { element: Element; frames: Keyframe[]; animation: Animation };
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
  Element.prototype.animate = function (this: Element, frames: Keyframe[]) {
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
    animations.push({ element: this, frames, animation });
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
  matchId: "m-174",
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
const clockRing = (c: ParentNode) => c.querySelector(".gs-coin.gs-coin-timer");
const actWords = (c: ParentNode) => c.querySelector(".gs-act")?.textContent ?? "";

/** Alice casts Shock: the casting board, then Shock on the stack with her response window. */
function aliceCastsShock(c: HTMLElement) {
  const shock = spell("card:5", 1, "Shock");
  send(state(1, { hand: [shock] }));
  send(state(1, { casting: [shock] }));
  send(state(1, { stack: [entry("stack:4", "card:5", 1, "Shock")] }));
  ask("chooseSpellAbilityToPlay", { window: true });
  expect(leaving(c)).not.toBeNull();
  // DECIDE_MS: it sets off.
  advance(200);
  return animations.filter((a) => a.element === leaving(c)).at(-1)!;
}

// --- ---------------------------------------------------------------------------------

describe("no blank frame: the stack card is drawn whole under the flight before it goes", () => {
  it("the flight lands solid; on landing the stack card shows at once (no fade from 0), the flight goes a frame later", () => {
    const c = open("u-1");
    const flight = aliceCastsShock(c);
    expect(flight).toBeDefined();
    // It lands solid: no dim to 0.35 on its way.
    expect(flight.frames.at(-1)!["opacity"]).toBe(FLIGHT_END_OPACITY);
    expect(FLIGHT_END_OPACITY).toBe(1);
    // In the air: its stack card is not drawn yet (one card at a time).
    expect(slotOf(c, "stack:4").style.opacity).toBe("0");
    // It lands.
    act(() => {
      flight.animation.onfinish?.call(
        flight.animation,
        new Event("finish") as AnimationPlaybackEvent,
      );
    });
    // The same frame: the flight still there, the stack card under it, whole,
    // shown at once (no opacity transition from 0).
    expect(leaving(c)).not.toBeNull();
    const slot = slotOf(c, "stack:4");
    expect(slot.style.opacity).not.toBe("0");
    expect(slot.style.transitionProperty).toBe("transform");
    // A painted frame later (here the cap: no frame comes in jsdom), the flight goes.
    advance(120);
    expect(leaving(c)).toBeNull();
    expect(slotOf(c, "stack:4").style.opacity).not.toBe("0");
  });

  it("castOnItsWay: a landed flight no longer hides its stack card", () => {
    const flight = { card: { id: "card:5" }, hidden: false };
    expect(castOnItsWay(flight, null, null, null)).toBe("card:5");
    expect(castOnItsWay({ ...flight, landed: true }, null, null, null)).toBeNull();
    // A cancelled flight (the other player's back going home) never hid one.
    expect(castOnItsWay({ ...flight, hidden: true }, null, null, null)).toBeNull();
  });
});

// --- ---------------------------------------------------------------------------------

describe("the response countdown starts when the card has landed", () => {
  it("no ring and no 'Resolves in' while the card is in the air; then its whole time, and the pass only after it", () => {
    const c = open("u-1");
    const flight = aliceCastsShock(c);
    // The question with its window has arrived, the card is still flying.
    expect(clockRing(c)).toBeNull();
    expect(actWords(c)).not.toContain("Resolves in");
    // However long it flies, nothing is answered for her.
    advance(4000);
    expect(socket.answered).toEqual([]);
    expect(clockRing(c)).toBeNull();
    // Landed: the flight goes, the card settles (LANDED_FADE_MS), then the ring and the 3.
    act(() => {
      flight.animation.onfinish?.call(
        flight.animation,
        new Event("finish") as AnimationPlaybackEvent,
      );
    });
    advance(120);
    expect(clockRing(c)).toBeNull();
    advance(LANDED_FADE_MS + 20);
    expect(clockRing(c)).not.toBeNull();
    expect(actWords(c)).toContain("Resolves in 3");
    // The page's pass comes 2.5 s after the landing, not after the question.
    advance(2300);
    expect(socket.answered).toEqual([]);
    advance(400);
    expect(socket.answered).toEqual([null]);
  });

  /** Shock has landed and counts down; Alice also holds Opt, which she could cast. */
  function counting() {
    const c = open("u-1");
    const opt = spell("card:6", 1, "Opt");
    const onStack = { hand: [opt], stack: [entry("stack:4", "card:5", 1, "Shock")] };
    const cast = { actionId: "cast:6", label: "Opt", objectId: "card:6", payable: true };
    send(state(1, onStack));
    ask("chooseSpellAbilityToPlay", { window: true, options: [cast] });
    advance(400);
    expect(actWords(c)).toContain("Resolves in 3");
    return { c, onStack };
  }

  it("a second spell while the first counts down: it counts again, and never says Paused", () => {
    const { c, onStack } = counting();
    advance(1500);
    fireEvent.click(c.querySelector('[data-object-id="card:6"]')!);
    expect(socket.answered).toEqual(["cast:6"]);
    // Opt is cast and gone; the game asks about Shock again.
    send(state(1, { ...onStack, hand: [] }));
    ask("chooseSpellAbilityToPlay", { window: true });
    advance(400);
    expect(actWords(c)).toContain("Resolves in 3");
    advance(2600);
    expect(socket.answered).toEqual(["cast:6", null]);
  });

  it("reading a card holds the count; closing it starts the count again", () => {
    const { c } = counting();
    advance(1500);
    fireEvent.contextMenu(c.querySelector('[data-object-id="stack:4"]')!);
    advance(8000);
    expect(socket.answered).toEqual([]);
    fireEvent.keyDown(document.body, { key: "Escape" });
    advance(300);
    expect(actWords(c)).toContain("Resolves in 3");
    advance(2600);
    expect(socket.answered).toEqual([null]);
  });
});

// --- ---------------------------------------------------------------------------------

describe("the other player's waiting card, for the stack the viewer sees", () => {
  it("castingStackBox at the readable size: beside the stack, clear of every card and badge, for 1-5 items", () => {
    for (let n = 1; n <= 5; n += 1) {
      const box = castingStackBox(g, n, STACK_READ_SCALE);
      const spots = stackSpotBoxes(g, n, STACK_READ_SCALE);
      for (const spot of spots) expect(overlaps(box, spot), `n=${n}`).toBe(false);
      for (const b of stackBadgeRects(spots, g.cardH))
        expect(box.x + box.w, `n=${n} badges`).toBeLessThanOrEqual(b.x0);
      // On the table, under the turn track.
      expect(box.x).toBeGreaterThanOrEqual(g.play.x);
      expect(box.y).toBeGreaterThanOrEqual(g.height * 0.1 - 0.5);
    }
    // At the half size (the viewer is asked), and with nothing to cover: as before.
    expect(castingStackBox(g, 2, STACK_SCALE)).toEqual(castingStackBox(g, 2));
    expect(castingStackBox(g, 0, STACK_READ_SCALE)).toEqual(castingStackBox(g, 0));
  });

  // Every casting card is placed for the readable stack, the stack's one size.
  it("every casting card is placed for the readable stack (CAST_PLACE)", () => {
    expect(CAST_PLACE).toBe(STACK_READ_SCALE);
  });

  it("Bob's screen: Alice's back while she pays for Counterspell is beside his readable Lightning Bolt, not over it", () => {
    const c = open("u-2");
    const bolt = entry("stack:3", "card:40", 2, "Lightning Bolt");
    send(state(2, { stack: [bolt], players: undefined }));
    const counter = spell("card:7", 1, "Counterspell", { faceDown: false });
    send(state(2, { stack: [bolt], casting: [counter] }));
    const back = castCard(c)!;
    expect(back).not.toBeNull();
    const boltBox = stackBox(c, "stack:3");
    // He is asked nothing: his stack is readable...
    expect(boltBox.scale).toBe(STACK_READ_SCALE);
    // ...and the card waits beside it.
    expect(overlaps(styleBox(back), boltBox)).toBe(false);
  });
});

// --- ---------------------------------------------------------------------------------

describe("a modal spell is the big casting card from its mode question on", () => {
  const abrade = spell("card:9", 1, "Abrade", { manaCost: "{1}{R}" });
  const modes = {
    prompt: "Choose a mode for Abrade.",
    about: { name: "Abrade", kind: "spell", card: "card:9", from: "hand", seen: "casting" },
    mandatory: true,
    options: [
      {
        actionId: "mode:0:card:9",
        label: "Abrade deals 3 damage to target creature.",
        objectId: "card:9",
      },
      { actionId: "mode:1:card:9", label: "Destroy target artifact.", objectId: "card:9" },
    ],
    arrange: {
      modes: { num: 1, min: 1, repeat: false, chosen: [], paws: [0, 0], escalate: null },
    },
  };

  it("the big card at its place, the hand card not drawn twice, the window pointing at the big card; the same card goes on", () => {
    const c = open("u-1");
    send(state(1, { hand: [abrade] }));
    expect(castCard(c)).toBeNull();
    ask("chooseModeForAbility", modes);
    const card = castCard(c)!;
    expect(card).not.toBeNull();
    expect(card.querySelector(".gs-cast-words b")!.textContent).toBe("Abrade");
    const place = castingStackBox(g, 0);
    expectNearPx(styleBox(card), { x: place.x, y: place.y, w: place.w, h: place.h });
    // Not also in the hand (its place there kept), and not lifted there.
    const handSlot = slotOf(c, "card:9");
    expect(handSlot.style.opacity).toBe("0");
    // The pointer still on it after the click: no reading card, no rise (a
    // second big Abrade, seen in the real game).
    const raisedBefore = handSlot.style.transform;
    act(() => {
      fireEvent.pointerEnter(c.querySelector<HTMLElement>('button[data-object-id="card:9"]')!);
    });
    expect(c.querySelector(".bf-read")).toBeNull();
    expect(handSlot.style.transform).toBe(raisedBefore);
    // The window beside the big card, pointing at it (the owner's choice).
    const bubble = c.querySelector<HTMLElement>(".gs-bubble")!;
    expect(bubble).not.toBeNull();
    const b = styleBox(bubble);
    const box = styleBox(card);
    expect(bubble.dataset["side"]).toBe("left");
    expect(b.x + b.w).toBeLessThanOrEqual(box.x);
    expect(b.y).toBeLessThan(box.y + box.h);
    expect(b.y + b.h).toBeGreaterThan(box.y);
    // Answered: the question goes before the next board comes; the card stays.
    message({ type: "DECISION_CLEARED", decisionId: asked });
    expect(castCard(c)).toBe(card);
    expect(leaving(c)).toBeNull();
    // The game casts it: the same element, no second rise.
    const rises = () => animations.filter((a) => a.element === card).length;
    const before = rises();
    send(state(1, { casting: [abrade] }));
    expect(castCard(c)).toBe(card);
    expect(rises()).toBe(before);
    expect(leaving(c)).toBeNull();
  });

  it("it waits while the spell before it still turns over at the same place: never drawn under Bob's Counterspell", () => {
    const c = open("u-1");
    const counter = spell("card:7", 2, "Counterspell", { manaCost: "{U}{U}" });
    send(state(1, { hand: [abrade] }));
    send(state(1, { hand: [abrade], casting: [counter] }));
    expect(castCard(c)).not.toBeNull();
    // Paid, on the stack, and resolved before it was ever shown here: it
    // turns face up where it waited (its reveal flight).
    send(state(1, { hand: [abrade], stack: [entry("stack:6", "card:7", 2, "Counterspell")] }));
    send(state(1, { hand: [abrade] }));
    ask("chooseModeForAbility", modes);
    const turning = leaving(c);
    expect(turning).not.toBeNull();
    expect(turning!.getAttribute("data-card")).toBe("card:7");
    // Abrade's big card is not drawn under it meanwhile.
    expect(castCard(c)).toBeNull();
    // It turns over and fades where it stands, then goes (a painted frame later).
    advance(5000);
    for (const a of animations.filter((r) => r.element === turning))
      act(() => (a.animation.onfinish as null | (() => void))?.call(a.animation));
    advance(120);
    expect(leaving(c)).toBeNull();
    expect(castCard(c)?.querySelector(".gs-cast-words b")?.textContent).toBe("Abrade");
  });

  it("announcedFromHand: only a spell in this hand that the mode question names", () => {
    const b = reduceMatch(EMPTY_MATCH, {
      type: "MATCH_SNAPSHOT",
      state: state(1, { hand: [abrade] }),
    }).board;
    expect(b).not.toBeNull();
    const d = (over: Record<string, unknown>) =>
      ({ kind: "chooseModeForAbility", about: modes.about, ...over }) as unknown as Parameters<
        typeof announcedFromHand
      >[1];
    expect(announcedFromHand(b, d({}))?.id).toBe("card:9");
    // A modal ability or trigger is not a spell being cast.
    expect(announcedFromHand(b, d({ about: { ...modes.about, kind: "ability" } }))).toBeNull();
    // Another question about the card (no modes) is not.
    expect(announcedFromHand(b, d({ kind: "chooseTargetsFor" }))).toBeNull();
    // A card not in this hand, or no card named: never matched by name.
    expect(announcedFromHand(b, d({ about: { ...modes.about, card: "card:99" } }))).toBeNull();
    expect(announcedFromHand(b, d({ about: { ...modes.about, card: null } }))).toBeNull();
  });
});
