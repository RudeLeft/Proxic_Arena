// @vitest-environment jsdom

// Spec 0202 (Phase 12 Decision 70, Canvas 24 A; Gate 9 defect G9-B3-D01) --
// the stack plaque says who is choosing. While the top of the stack resolves
// and asks its question (scry, search, discard...), the plaque's second line
// reads "You are choosing" on the asked player's screen and "<name> is
// choosing" on the other, from the same "who is being asked" fact the side
// panel reads -- never "<name> may respond" from the priority seat, which
// Forge leaves on whoever passed last for the whole resolution. The real game
// screen, its socket replaced, handed the boards and questions the worker
// sends (TEST-003).
//
// F-0202-A: the asked player's screen, both pass orders.
// F-0202-B: the other player's screen, both pass orders.
// F-0202-C: a plain priority question is unchanged on both screens.

import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_LOBBY, type MatchView } from "../lobby";
import { reduceMatch, type MatchState } from "../match";
import { moveSaid, whoIsChoosing } from "./stackRead";

const socket = vi.hoisted(() => ({
  onState: null as null | ((apply: (previous: MatchState) => MatchState) => void),
  answered: [] as (string | null)[],
}));
vi.mock("../match", async (original) => ({
  ...(await original<typeof import("../match")>()),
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
vi.mock("../shell/LobbyConnection", () => ({
  useLobbyConnection: () => ({ lobby: EMPTY_LOBBY, setLobby: () => {}, send: () => {} }),
}));

const { GameScreen } = await import("./GameScreen");

type Recorded = { element: Element; frames: Keyframe[]; animation: Animation };
let animations: Recorded[] = [];
let clock = 0;
const size = { width: 1920, height: 947 };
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
  matchId: "m-202",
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

const entry = (id: string, source: string, seat: number, name: string) => ({
  id,
  kind: "spell",
  source,
  controller: seat,
  name,
  description: name,
  manaCost: "{U}",
  targets: [],
});
// Alice's Opt resolving: stack:2, its card card:5.
const opt = entry("stack:2", "card:5", 1, "Opt");
const plaqueLine = (c: ParentNode) => c.querySelector<HTMLElement>("[data-stack-move]");

/** Alice's Opt on the stack, priority left on `passedLast`, as seen from `seat`. */
function optOnStack(seat: number, passedLast: number) {
  send(state(seat, { stack: [opt], prioritySeat: passedLast }));
  advance(2000);
}
/** The worker asks Alice her scry as the Opt resolves. */
function scryAsked(viewer: number) {
  message({ type: "MATCH_ASKING", seat: 1, doing: "Choosing", subject: "stack:2" });
  if (viewer === 1) {
    ask("confirmAction", {
      resolving: "stack:2",
      mandatory: true,
      options: [
        { actionId: "yes", label: "Yes" },
        { actionId: "no", label: "No" },
      ],
    });
  }
  advance(500);
}

describe('F-0202-A · the asked player reads "You are choosing"', () => {
  for (const passedLast of [2, 1]) {
    it(`with priority left on seat ${passedLast}`, () => {
      const c = open("u-1");
      optOnStack(1, passedLast);
      scryAsked(1);
      const line = plaqueLine(c);
      expect(line?.textContent).toBe("You are choosing");
      expect(line?.dataset["stackMove"]).toBe("choosing");
      expect(c.textContent).not.toContain("may respond");
      // No countdown ring: nobody is being given a chance to respond.
      expect(c.querySelector(".bf-stack-move-ring")).toBeNull();
    });
  }
});

describe('F-0202-B · the other player reads "Alice is choosing"', () => {
  for (const passedLast of [2, 1]) {
    it(`with priority left on seat ${passedLast}`, () => {
      const c = open("u-2");
      optOnStack(2, passedLast);
      scryAsked(2);
      const line = plaqueLine(c);
      expect(line?.textContent).toBe("Alice is choosing");
      expect(line?.dataset["stackMove"]).toBe("choosing");
      expect(c.textContent).not.toContain("may respond");
    });
  }
});

describe("F-0202-C · a priority question is read as before", () => {
  it('Alice has priority: "Your turn to respond" on hers, "Alice may respond" on Bob\'s', () => {
    const mine = open("u-1");
    optOnStack(1, 1);
    message({ type: "MATCH_ASKING", seat: 1 });
    ask("chooseSpellAbilityToPlay", { window: true });
    advance(500);
    expect(plaqueLine(mine)?.textContent).toMatch(/^Your turn to respond/);
    expect(plaqueLine(mine)?.dataset["stackMove"]).toBe("mine");
  });

  it("Bob's screen while Alice has priority", () => {
    const theirs = open("u-2");
    optOnStack(2, 1);
    message({ type: "MATCH_ASKING", seat: 1 });
    advance(500);
    expect(plaqueLine(theirs)?.textContent).toBe("Alice may respond");
    expect(plaqueLine(theirs)?.dataset["stackMove"]).toBe("theirs");
  });

  it("whoIsChoosing: nobody for a priority question, a casting question or nobody asked", () => {
    const names = (seat: number) => (seat === 1 ? "Alice" : "Bob");
    expect(whoIsChoosing(2, { seat: 1 }, null, names)).toBeNull();
    expect(whoIsChoosing(2, { seat: null }, null, names)).toBeNull();
    expect(whoIsChoosing(2, null, null, names)).toBeNull();
    // A target chosen while casting: not a resolving entry's question.
    expect(
      whoIsChoosing(2, { seat: 1, doing: "Choosing a target", subject: "casting" }, null, names),
    ).toBeNull();
    expect(whoIsChoosing(1, null, { resolving: null, priority: false }, names)).toBeNull();
    expect(whoIsChoosing(1, null, { resolving: "stack:2", priority: true }, names)).toBeNull();
    // A spectator reads the name.
    expect(
      whoIsChoosing(null, { seat: 2, doing: "Choosing", subject: "stack:7" }, null, names),
    ).toEqual({ mine: false, name: "Bob" });
    // Resting still wins; with no one choosing the old words stand.
    expect(moveSaid({ mine: false, name: "Bob", countdown: null, choosing: null })).toBe(
      "Bob may respond",
    );
  });
});
