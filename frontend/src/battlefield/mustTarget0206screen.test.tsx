// @vitest-environment jsdom

// Spec 0206 (Gate 9 B4-D4) -- a spell the game took back because its targets
// broke a "must target ... if able" rule says why, on the real game screen
// (its socket replaced, handed the messages the server sends; TEST-003). The
// worker keeps the refusal for the caster's next question, which is their
// priority; the act button's note shows it (spec 0097's combat-button note,
// the same look), and nothing is shown when there is no refusal.

import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_LOBBY, type MatchView } from "../lobby";
import { reduceMatch, type MatchState } from "../match";

const socket = vi.hoisted(() => ({
  onState: null as null | ((apply: (previous: MatchState) => MatchState) => void),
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
      reportsClosed: () => {},
      close: () => {},
    };
  },
}));
vi.mock("../shell/LobbyConnection", () => ({
  useLobbyConnection: () => ({ lobby: EMPTY_LOBBY, setLobby: () => {}, send: () => {} }),
}));

const { GameScreen } = await import("./GameScreen");

beforeEach(() => {
  window.sessionStorage.clear();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"] });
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
      commitStyles() {},
      onfinish: null,
      oncancel: null,
      playState: "running",
      currentTime: 0,
      playbackRate: 1,
      effect: { getComputedTiming: () => ({ endTime: 0, iterations: 1 }), updateTiming() {} },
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
  get: () => 1080,
});

const match = {
  matchId: "m-206",
  status: "RUNNING",
  failureCode: null,
  participants: [
    { seatNumber: 1, userId: "u-1", displayName: "Alice" },
    { seatNumber: 2, userId: "u-2", displayName: "Bob" },
  ],
  outcome: null,
} as unknown as MatchView;

let revision = 0;
const deliver = (message: Record<string, unknown>) =>
  act(() => socket.onState!((previous) => reduceMatch(previous, message)));

function board(): Record<string, unknown> {
  revision += 1;
  return {
    stateRevision: revision,
    gameEpoch: 1,
    turn: 5,
    phase: "MAIN1",
    activeSeat: 1,
    prioritySeat: 1,
    seat: 1,
    players: [
      { seat: 1, name: "Alice", life: 20, handCount: 1, libraryCount: 41 },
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
  };
}

const WORDS = "Agony Warp wasn't cast: you must choose a Flagbearer if you can.";

function yourMove(refused: string | null) {
  render(<GameScreen match={match} me="u-1" onLeave={() => {}} />);
  deliver({ type: "MATCH_SNAPSHOT", state: board() });
  deliver({
    type: "DECISION_REQUEST",
    decisionId: 7,
    actedForSeat: 1,
    authorisedSeat: 1,
    kind: "chooseSpellAbilityToPlay",
    stateVersion: revision,
    options: [],
    ...(refused ? { refused } : {}),
  });
}

describe("F-0206-E · a spell taken back for its targets says why, at the act button", () => {
  it("the refusal is the act button's note on the caster's next priority", () => {
    yourMove(WORDS);
    const note = document.querySelector(".gs-act-group .gs-refusal-note");
    expect(note?.querySelector("b")?.textContent).toBe("Agony Warp wasn't cast");
    expect(note?.querySelector("b + span")?.textContent).toBe(
      "You must choose a Flagbearer if you can.",
    );
    expect(note?.getAttribute("role")).toBe("alert");
  });

  it("no refusal, no note", () => {
    yourMove(null);
    expect(document.querySelector(".gs-refusal-note")).toBeNull();
  });
});
