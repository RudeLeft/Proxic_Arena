// @vitest-environment jsdom

// Spec 0169 (Phase 12, Canvas 3, Decision 17) -- the first bug batch's page
// halves: B1 the turn head's approved words, B4 the result banner over any
// report (the report closes, the top layer rises), B6 the mode hint only when
// passing is possible. The real game screen, its socket replaced, handed the
// boards the worker sends (as fixes0088screen.test.tsx does).

import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_LOBBY, type MatchView } from "../lobby";
import { reduceMatch, type MatchState } from "../match";
import { hintFor } from "../matchText";
import { plainHint } from "./QuestionWindows";

const socket = vi.hoisted(() => ({
  onState: null as null | ((apply: (previous: MatchState) => MatchState) => void),
  closed: [] as number[],
}));
vi.mock("../match", async (original) => ({
  ...(await original<typeof import("../match")>()),
  connectMatch: (_url: string, onState: (apply: (previous: MatchState) => MatchState) => void) => {
    socket.onState = onState;
    return {
      answer: () => {},
      search: () => {},
      concede: () => {},
      endForAway: () => {},
      reportsClosed: (upTo: number) => socket.closed.push(upTo),
      close: () => {},
    };
  },
}));
vi.mock("../shell/LobbyConnection", () => ({
  useLobbyConnection: () => ({ lobby: EMPTY_LOBBY, setLobby: () => {}, send: () => {} }),
}));

const { GameScreen } = await import("./GameScreen");

beforeEach(() => {
  socket.closed = [];
  window.sessionStorage.clear();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  vi.stubGlobal("CSSAnimation", class {});
  vi.stubGlobal("CSSTransition", class {});
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  Element.prototype.animate = function () {
    return {
      cancel() {},
      finish() {},
      onfinish: null,
      oncancel: null,
      playState: "running",
      currentTime: 0,
      playbackRate: 1,
      effect: { getComputedTiming: () => ({ endTime: 0, iterations: 1 }) },
      updatePlaybackRate: () => {},
    } as unknown as Animation;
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
  get: () => 1920,
});
Object.defineProperty(HTMLElement.prototype, "clientHeight", {
  configurable: true,
  get: () => 947,
});

const match = {
  matchId: "m-169",
  status: "RUNNING",
  failureCode: null,
  participants: [
    { seatNumber: 1, userId: "u-1", displayName: "Alice" },
    { seatNumber: 2, userId: "u-2", displayName: "Bob" },
  ],
  outcome: null,
} as unknown as MatchView;
const ended = (over: Record<string, unknown>) =>
  ({
    ...match,
    status: "ENDED",
    outcome: {
      kind: "WINNER",
      winningSeat: 1,
      endedOnTurn: 8,
      reason: null,
      concededSeat: null,
      ...over,
    },
  }) as unknown as MatchView;

let revision = 0;
function send(state: Record<string, unknown>) {
  act(() =>
    socket.onState!((previous) => reduceMatch(previous, { type: "MATCH_SNAPSHOT", state })),
  );
}
function state(over: Record<string, unknown> = {}): Record<string, unknown> {
  revision += 1;
  return {
    stateRevision: revision,
    gameEpoch: 1,
    turn: 7,
    phase: "MAIN1",
    activeSeat: 1,
    seat: 1,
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
const fizzle = {
  key: "action:5",
  stamp: 5,
  by: 2,
  source: "Abrade",
  said: "Bob's Abrade did nothing: its target was gone.",
  cards: [{ id: "action:5:0", seat: 2, faceDown: true, known: false, to: "graveyard" }],
};

describe("F-0169-A · B1: the turn head reads the approved words on both seats", () => {
  it("'Your turn' to the active seat, 'Opponent's turn' to the other, a name only to a spectator", () => {
    // Each from a fresh page: the head's words roll over when the turn
    // changes, so a changed board holds both for a moment.
    const mine = render(<GameScreen match={match} me="u-1" onLeave={() => {}} />);
    send(state({ activeSeat: 1 }));
    expect(mine.container.querySelector(".gs-whose")!.textContent).toBe("Your turn");
    mine.unmount();
    const theirs = render(<GameScreen match={match} me="u-1" onLeave={() => {}} />);
    send(state({ activeSeat: 2 }));
    expect(theirs.container.querySelector(".gs-whose")!.textContent).toBe("Opponent’s turn");
    theirs.unmount();
    // Bob's own page: the same words from his side.
    const bob = render(<GameScreen match={match} me="u-2" onLeave={() => {}} />);
    send(state({ activeSeat: 1, seat: 2 }));
    expect(bob.container.querySelector(".gs-whose")!.textContent).toBe("Opponent’s turn");
  });
});

describe("F-0169-D · B4: the result banner closes any open report and rises above it", () => {
  it("a report left open from an earlier turn: gone when the game ends, the top layer raised", () => {
    const view = render(<GameScreen match={match} me="u-1" onLeave={() => {}} />);
    const c = view.container;
    send(state({ action: fizzle }));
    expect(c.querySelector(".gs-reveal")!.textContent).toContain("Abrade did nothing");
    // The top layer is at its usual level while the game runs.
    expect(c.querySelector(".bf-top")?.classList.contains("bf-top-over") ?? false).toBe(false);
    // Bob concedes (a concession shows the banner at once, spec 0089).
    view.rerender(<GameScreen match={ended({ concededSeat: 2 })} me="u-1" onLeave={() => {}} />);
    send(state({ action: fizzle }));
    expect(c.querySelector(".gs-over")).toBeTruthy();
    expect(c.querySelector(".gs-reveal")).toBeNull();
    const top = c.querySelector<HTMLElement>(".bf-top")!;
    expect(top.classList.contains("bf-top-over")).toBe(true);
    expect(top.querySelector(".gs-over")).toBeTruthy();
    // The worker keeps sending the report with the next board: still closed.
    send(state({ action: fizzle, turn: 8 }));
    expect(c.querySelector(".gs-reveal")).toBeNull();
  });

  it("the banner put aside (Look at the board): the top layer is back at its level, the report stays closed", () => {
    const view = render(<GameScreen match={match} me="u-1" onLeave={() => {}} />);
    const c = view.container;
    send(state({ action: fizzle }));
    view.rerender(<GameScreen match={ended({ concededSeat: 2 })} me="u-1" onLeave={() => {}} />);
    send(state({ action: fizzle }));
    act(() => {
      c.querySelector<HTMLButtonElement>(".gs-over-buttons .pa-button-quiet")!.click();
    });
    expect(c.querySelector(".gs-over")).toBeNull();
    expect(c.querySelector(".bf-top")?.classList.contains("bf-top-over") ?? false).toBe(false);
    expect(c.querySelector(".gs-reveal")).toBeNull();
  });
});

describe("F-0169-F · B6: the mode hint speaks of passing only when passing is possible", () => {
  it("a mode that must be chosen: the first sentence alone; an optional one: the passing hint", () => {
    expect(hintFor("chooseModeForAbility", 2, true)).toBe("The card does the mode you pick.");
    expect(hintFor("chooseModeForAbility", 2, false)).toBe(
      "The card does the mode you pick. If you can pass, passing means no more modes.",
    );
    expect(plainHint("chooseModeForAbility", 2, true)).toBe("The card does the mode you pick.");
    // Other kinds do not change with the flag.
    expect(hintFor("chooseCounterType", 2, true)).toBe(hintFor("chooseCounterType", 2, false));
    expect(hintFor("chooseSingleEntityForEffect", 1, true)).toBe(
      hintFor("chooseSingleEntityForEffect", 1),
    );
  });
});
