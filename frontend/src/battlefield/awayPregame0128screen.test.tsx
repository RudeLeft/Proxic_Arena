// @vitest-environment jsdom

// Spec 0128 (owner 2026-11-29, Option B, and the part common to both
// options) -- "End the game" before the first turn. Alice is waiting at the
// opening hands and Bob has been gone the away time. The real game screen,
// its socket replaced and handed the server's messages as connectMatch hands
// them (harness as endRefused0127screen's): the away window's words before
// turn 1 ("End the game", nobody wins) and from turn 1 on (unchanged), and
// the away window in front of Alice's own opening question, End the game
// pressable without answering it, Keep waiting putting it away.

import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_LOBBY, type MatchView } from "../lobby/state";
import { awayEndText } from "../match/words";
import type { MatchState } from "../match/state";
import { arrive, type Arrival } from "../match/catchUpQueue";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { endLifeSteps } from "./lifeTicks";
import { LAYER } from "./layers";

const socket = vi.hoisted(() => ({
  onState: null as null | ((apply: (previous: MatchState) => MatchState) => void),
  closed: [] as number[],
  caughtUp: 0,
  answers: [] as (string | null)[],
  ended: 0,
}));
vi.mock("../match/connection", async (original) => ({
  ...(await original<typeof import("../match/connection")>()),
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
  matchId: "m-away-pregame",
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

function open(turn = 12) {
  const view = render(<GameScreen match={match} me="u-1" onLeave={() => {}} />);
  message({ type: "MATCH_HELLO", seat: 1 });
  send(state(turn === 0 ? { turn: 0, phase: "" } : { turn }));
  return view.container;
}

let asked = 0;
/** Alice's own opening question: keep this hand or mulligan. */
function keepOrMulligan() {
  message({
    type: "DECISION_REQUEST",
    decisionId: ++asked,
    actedForSeat: 1,
    stateVersion: revision,
    kind: "mulliganKeepHand",
    options: [
      { objectId: null, actionId: "mulligan:keep", label: "Keep" },
      { objectId: null, actionId: "mulligan:again", label: "Mulligan" },
    ],
    prompt: "Keep?",
    mandatory: true,
  });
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
const buttons = (away: HTMLElement) =>
  [...away.querySelectorAll<HTMLButtonElement>("button")].map((b) => b.textContent);
const button = (away: HTMLElement, name: string) =>
  [...away.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === name)!;
const prompt = (away: HTMLElement) =>
  away.querySelector(".gs-win-prompt:not(.gs-win-notice)")?.textContent;
/** A rule's z-index in game.css (jsdom does not load the sheet): a layer name
 * from layers.ts since spec 0170, with a sibling offset where one is written. */
const css = readFileSync(join(__dirname, "game.css"), "utf8").replace(/\r\n/g, "\n");
const zOf = (selector: string) => {
  const at = css.indexOf(`\n${selector} {`);
  expect(at, selector).toBeGreaterThanOrEqual(0);
  const rule = css.slice(at, css.indexOf("}", at));
  const m = /z-index:\s*(?:calc\()?var\(--layer-([a-z]+)\)(?:\s*\+\s*(\d+))?/.exec(rule);
  expect(m, `${selector} names a layer`).not.toBeNull();
  return LAYER[m![1] as keyof typeof LAYER] + Number(m![2] ?? 0);
};

describe("spec 0128: End the game before the first turn", () => {
  it("before turn 1: End the game (no 'You win'), and nobody wins", () => {
    const c = open(0);
    const away = bobAway(c);
    expect(prompt(away)).toBe("The game hasn't started, so ending it now means nobody wins.");
    expect(buttons(away)).toContain("End the Game");
    expect(buttons(away)).not.toContain("End the game. You win.");
    fireEvent.click(button(away, "End the Game"));
    expect(socket.ended).toBe(1);
    message({ type: "AWAY_END_ACCEPTED" });
    expect(button(away, "End the Game").disabled).toBe(true);
    expect(away.querySelector(".gs-win-notice")?.textContent).toBe("Ending the game.");
  });

  it("from turn 1 on, unchanged: Bob conceding, you win", () => {
    const c = open(1);
    const away = bobAway(c);
    expect(prompt(away)).toBe("Ending the game counts as Bob conceding: you win.");
    fireEvent.click(button(away, "End the game. You win."));
    message({ type: "AWAY_END_ACCEPTED" });
    expect(away.querySelector(".gs-win-notice")?.textContent).toBe(
      "Ending the game: Bob concedes.",
    );
    expect(awayEndText("SENT", "Bob")).toBe("Ending the game: Bob concedes.");
  });

  it("the away window is in front of your own opening question; Keep waiting puts it away", () => {
    const c = open(0);
    keepOrMulligan();
    const opening = c.querySelector<HTMLElement>(".gs-opening");
    expect(opening).not.toBeNull();
    const away = bobAway(c);
    // Its own layer, after the game windows in the same layer, and above them.
    const front = away.closest<HTMLElement>(".gs-away-front");
    expect(front).not.toBeNull();
    expect(front!.parentElement).toBe(opening!.parentElement);
    expect(
      opening!.compareDocumentPosition(front!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(away.closest(".bf-top")).toBeNull();
    expect(zOf(".gs-away-front")).toBeGreaterThan(zOf(".gs-win"));
    expect(zOf(".gs-away-front")).toBeGreaterThan(zOf(".gs-opening"));
    // End the game is pressable at once, the question unanswered.
    fireEvent.click(button(away, "End the Game"));
    expect(socket.ended).toBe(1);
    expect(socket.answers).toEqual([]);

    // Keep waiting: the away window goes, and the question is there to answer.
    fireEvent.click(button(away, "Keep Waiting"));
    expect(c.querySelector(".gs-away-win:not(.gs-pause-win)")).toBeNull();
    expect(c.querySelector(".gs-opening")).not.toBeNull();
  });
});
