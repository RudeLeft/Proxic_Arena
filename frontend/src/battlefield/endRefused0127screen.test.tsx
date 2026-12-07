// @vitest-environment jsdom

// Spec 0127 (owner 2026-11-29, Option A) -- "End the game" refused by the
// game. Alice pressed it while Bob was away; the server said AWAY_END_ACCEPTED,
// then the game refused Bob's concession (the game was over, or the seat or
// game was gone; before spec 0128 also while the opening hands were chosen,
// which the page still words) and the server sent AWAY_END_REFUSED with the
// game's reason to Alice. The real game screen, its socket replaced and handed
// the server's messages as connectMatch hands them (harness as pauseScreen's):
// the standard report window with the game's shield and the words, End the
// game back, and Close puts the window away. The server's own refusals
// (NOT_AWAY) stay in the away window, and a refused concession of your own
// stays in the menu.

import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_LOBBY, type MatchView } from "../lobby";
import { arrive, type Arrival, type MatchState } from "../match";
import { endLifeSteps } from "./lifeTicks";

const socket = vi.hoisted(() => ({
  onState: null as null | ((apply: (previous: MatchState) => MatchState) => void),
  closed: [] as number[],
  caughtUp: 0,
  answers: [] as (string | null)[],
  ended: 0,
}));
vi.mock("../match", async (original) => ({
  ...(await original<typeof import("../match")>()),
  connectMatch: (_url: string, onState: (apply: (previous: MatchState) => MatchState) => void) => {
    socket.onState = onState;
    return {
      answer: (_id: number, actionId: string | null) => socket.answers.push(actionId),
      search: () => {},
      concede: () => {},
      endForAway: () => {
        socket.ended += 1;
      },
      reportsClosed: (upTo: number) => socket.closed.push(upTo),
      caughtUp: () => {
        socket.caughtUp += 1;
      },
      close: () => {},
    };
  },
}));
vi.mock("../shell/LobbyConnection", () => ({
  // The other player's name, as the lobby says it (the away window's and the report's).
  useLobbyConnection: () => ({
    lobby: { ...EMPTY_LOBBY, players: [{ userId: "u-2", displayName: "Bob" }] },
    setLobby: () => {},
    send: () => {},
  }),
}));

// Spec 0105: the other player's hold is derived from the flight it covers.
const { GameScreen } = await import("./GameScreen");

type Recorded = {
  element: Element;
  frames: Keyframe[];
  options: KeyframeAnimationOptions;
};
let animations: Recorded[] = [];
let reduce = false;
beforeEach(() => {
  animations = [];
  socket.closed = [];
  socket.caughtUp = 0;
  socket.answers = [];
  socket.ended = 0;
  reduce = false;
  endLifeSteps();
  window.sessionStorage.clear();
  vi.useFakeTimers({
    toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"],
  });
  vi.stubGlobal("matchMedia", (q: string) => ({
    matches: reduce && q.includes("reduce"),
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
  Element.prototype.animate = function (this: Element, frames: Keyframe[], options: unknown) {
    animations.push({
      element: this,
      frames,
      options: (typeof options === "number" ? { duration: options } : options) as never,
    });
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
  matchId: "m-end-refused",
  status: "RUNNING",
  failureCode: null,
  participants: [
    { seatNumber: 1, userId: "u-1", displayName: "Alice" },
    { seatNumber: 2, userId: "u-2", displayName: "Bob" },
  ],
  outcome: null,
} as unknown as MatchView;

let revision = 0;
function send(state: Record<string, unknown>, how: Arrival = {}) {
  act(() =>
    socket.onState!((previous) => arrive(previous, { type: "MATCH_SNAPSHOT", state }, how)),
  );
}
function message(m: Record<string, unknown>) {
  act(() => socket.onState!((previous) => arrive(previous, m)));
}
function state(over: Record<string, unknown> = {}): Record<string, unknown> {
  revision += 1;
  return {
    stateRevision: revision,
    gameEpoch: 1,
    turn: 12,
    phase: "MAIN1",
    activeSeat: 2,
    seat: 1,
    players: [
      { seat: 1, name: "Alice", life: 11, handCount: 1, libraryCount: 43, graveyardCount: 2 },
      { seat: 2, name: "Bob", life: 16, handCount: 2, libraryCount: 44, graveyardCount: 0 },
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

function open() {
  const view = render(<GameScreen match={match} me="u-1" onLeave={() => {}} />);
  message({ type: "MATCH_HELLO", seat: 1 });
  send(state());
  return view.container;
}

/** Bob's away window, open at once (the budget spent). */
function bobAway(c: HTMLElement) {
  message({
    type: "MATCH_PAUSED",
    seat: 2,
    since: Date.now(),
    awayAt: Date.now(),
    now: Date.now(),
    endNow: true,
  });
  act(() => {
    vi.advanceTimersByTime(2000);
  });
  const away = c.querySelector<HTMLElement>(".gs-away-win:not(.gs-pause-win)");
  expect(away).not.toBeNull();
  return away!;
}
const endButton = (away: HTMLElement) =>
  [...away.querySelectorAll<HTMLButtonElement>("button")].find(
    (b) => b.textContent === "End the game. You win.",
  )!;
const reportWindow = (c: HTMLElement) => c.querySelector<HTMLElement>(".gs-reveal");

describe("spec 0127: End the game refused by the game", () => {
  it("NOT_STARTED: the report window tells the player who pressed it, and End the game comes back", () => {
    const c = open();
    const away = bobAway(c);
    fireEvent.click(endButton(away));
    expect(socket.ended).toBe(1);
    message({ type: "AWAY_END_ACCEPTED" });
    expect(endButton(away).disabled).toBe(true);
    expect(reportWindow(c)).toBeNull();

    message({ type: "AWAY_END_REFUSED", reason: "NOT_STARTED" });
    const win = screen.getByRole("region", { name: "The game couldn't be ended yet." });
    expect(win.querySelector("[data-medallion='game']")).not.toBeNull();
    expect(win.querySelector(".gs-reveal-by")?.textContent).toBe("The game · End the game");
    expect(win.querySelector(".gs-reveal-why")?.textContent).toBe(
      "The game hasn't started yet, so it can't be ended for Bob. " +
        "You can leave it from the game menu: Abandon match ends it with no winner.",
    );
    // The button is back; the away window says nothing of its own about it.
    const again = c.querySelector<HTMLElement>(".gs-away-win:not(.gs-pause-win)")!;
    expect(endButton(again).disabled).toBe(false);
    expect(again.querySelector(".gs-win-notice")).toBeNull();

    // Close puts it away, and nothing is sent for it (it is the page's own).
    const closed = socket.closed.length;
    fireEvent.click(win.querySelector<HTMLButtonElement>(".gs-reveal-close")!);
    expect(reportWindow(c)).toBeNull();
    expect(socket.closed.length).toBe(closed);
  });

  it("GAME_OVER: the game is already over", () => {
    const c = open();
    const away = bobAway(c);
    fireEvent.click(endButton(away));
    message({ type: "AWAY_END_ACCEPTED" });
    message({ type: "AWAY_END_REFUSED", reason: "GAME_OVER" });
    const win = screen.getByRole("region", { name: "The game is already over." });
    expect(win.querySelector(".gs-reveal-why")).toBeNull();
  });

  it("the server's own refusal (NOT_AWAY) stays in the away window: no report window", () => {
    const c = open();
    const away = bobAway(c);
    fireEvent.click(endButton(away));
    message({ type: "AWAY_END_REFUSED", reason: "NOT_AWAY" });
    expect(reportWindow(c)).toBeNull();
    expect(away.querySelector(".gs-win-notice")?.textContent).toMatch(/^Bob is back/);
  });

  it("a refused concession of your own is not this window", () => {
    const c = open();
    message({ type: "CONCEDE_REFUSED", reason: "NOT_STARTED" });
    expect(reportWindow(c)).toBeNull();
  });
});
