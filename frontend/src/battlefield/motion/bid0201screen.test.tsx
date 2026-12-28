// @vitest-environment jsdom

// Spec 0201 (Phase 12 Decision 71, Canvas 26 A) -- Pain's Reward's starting
// bid on the real game screen (its socket replaced, handed the question the
// worker sends; harness as fixes0176screen's).
//
// F-0201-C  the bid window: "Your starting bid", the card's own line, the
//           dial at 0, "Bid N life", and no Pass, no Cancel and no Esc answer.
// F-0201-D  a real X (Fireball, while being cast) keeps "Choose X", its
//           "Cast ... with X = n" and its way back, "Back to your hand" (spec 0258 item 10).

import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_LOBBY, type MatchView } from "../../lobby/state";
import { reduceMatch, type MatchState } from "../../match/state";
import { endLifeSteps } from "./lifeTicks";

const socket = vi.hoisted(() => ({
  onState: null as null | ((apply: (previous: MatchState) => MatchState) => void),
  answers: [] as (string | null)[],
}));
vi.mock("../../match/connection", async (original) => ({
  ...(await original<typeof import("../../match/connection")>()),
  connectMatch: (_url: string, onState: (apply: (previous: MatchState) => MatchState) => void) => {
    socket.onState = onState;
    return {
      answer: (_id: number, actionId: string | null) => socket.answers.push(actionId),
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

beforeEach(() => {
  socket.answers = [];
  endLifeSteps();
  window.sessionStorage.clear();
  window.localStorage.clear();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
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
      playState: "finished",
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
  matchId: "m-201",
  status: "RUNNING",
  failureCode: null,
  participants: [
    { seatNumber: 1, userId: "u-1", displayName: "Alice" },
    { seatNumber: 2, userId: "u-2", displayName: "Bob" },
  ],
  outcome: null,
} as unknown as MatchView;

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
    turn: 3,
    phase: "MAIN1",
    activeSeat: 1,
    seat: 1,
    players: [
      { seat: 1, name: "Alice", life: 20, handCount: 6, libraryCount: 50, graveyardCount: 0 },
      { seat: 2, name: "Bob", life: 20, handCount: 7, libraryCount: 50, graveyardCount: 0 },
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
function ask(question: Record<string, unknown>) {
  act(() =>
    socket.onState!((previous) =>
      reduceMatch(previous, {
        type: "DECISION_REQUEST",
        decisionId: 31,
        actedForSeat: 1,
        authorisedSeat: 1,
        kind: "announceRequirements",
        stateVersion: revision,
        ...question,
      }),
    ),
  );
}
const open = () => render(<GameScreen match={match} me="u-1" onLeave={() => {}} />).container;

const values = Array.from({ length: 10 }, (_, i) => i);
const SAYS = "Each player may bid life. You start the bidding with a bid of any number.";

/** The starting bid as the worker sends it (MatchController.announceRequirements, spec 0201). */
const startingBid = {
  prompt: "Your starting bid for Pain's Reward.",
  mandatory: true,
  about: { name: "Pain's Reward", kind: "spell", from: "stack" },
  arrange: { number: { values, says: SAYS, counts: "bid" } },
  options: values.map((n) => ({
    actionId: `number:${n}`,
    label: `Bid ${n} life`,
    objectId: null,
  })),
};
const painsReward = {
  id: "card:70",
  seat: 1,
  owner: 1,
  name: "Pain's Reward",
  kind: "spell",
  types: "Sorcery",
  faceDown: false,
  known: true,
};

const dial = (c: HTMLElement) => c.querySelector<HTMLElement>(".gs-dial")!.closest(".gs-win")!;
const go = (c: HTMLElement) => c.querySelector<HTMLButtonElement>(".gs-dial-go")!;
const buttons = (el: Element) =>
  [...el.querySelectorAll("button")].map((b) => b.textContent.trim());

describe("F-0201-C · the starting bid (Decision 71, Canvas 26 A)", () => {
  it("says what it is, opens at 0, bids N life, and has no Pass", () => {
    const c = open();
    send(state({ stack: [painsReward] }));
    ask(startingBid);
    const win = dial(c);
    expect(win.textContent).toContain("Your Starting Bid");
    expect(win.textContent).not.toContain("Choose X");
    expect(win.querySelector(".gs-question-prompt")?.textContent).toBe(SAYS);
    expect(win.querySelector(".gs-dial-n")?.textContent).toBe("0");
    expect(go(c).textContent).toBe("Bid 0 Life");
    // No way to answer "no bid": no Pass, no Cancel, no "Most You Can Pay".
    const all = buttons(win);
    expect(all.some((b) => /^(Pass|Cancel)/.test(b))).toBe(false);
    expect(all.some((b) => /Most You Can Pay/.test(b))).toBe(false);
    expect(
      [...c.querySelectorAll("button")].some((b) => /^\s*(Pass|Cancel)\b/.test(b.textContent)),
    ).toBe(false);
    // Esc answers nothing (it would be a pass).
    fireEvent.keyDown(window, { key: "Escape" });
    expect(socket.answers).toEqual([]);
    // + three times: "Bid 3 life", and that is the answer sent.
    const more = [...win.querySelectorAll("button")].find((b) => b.textContent === "+")!;
    fireEvent.click(more);
    fireEvent.click(more);
    fireEvent.click(more);
    expect(win.querySelector(".gs-dial-n")?.textContent).toBe("3");
    expect(go(c).textContent).toBe("Bid 3 Life");
    fireEvent.click(go(c));
    expect(socket.answers).toEqual(["number:3"]);
  });
});

describe("F-0201-D · a real X keeps its words and its way back", () => {
  it("Fireball being cast: Choose X, Cast Fireball with X = n, Back to your hand (spec 0258 item 10)", () => {
    const c = open();
    send(state());
    ask({
      prompt: "Choose X for Fireball.",
      mandatory: false,
      about: { name: "Fireball", kind: "spell", from: "hand" },
      arrange: { number: { values: [0, 1, 2, 3], canMake: 3, says: "Fireball deals X damage." } },
      options: [0, 1, 2, 3].map((n) => ({
        actionId: `number:${n}`,
        label: `X = ${n}`,
        objectId: null,
        payable: true,
      })),
    });
    const win = dial(c);
    expect(win.textContent).toContain("Choose X");
    // Spec 0266 item 2 (Decision 134 Q2 A): it opens at 0; "Most You Can Pay" sets the most.
    expect(go(c).textContent).toBe("Cast Fireball with X = 0");
    fireEvent.click(
      [...win.querySelectorAll("button")].find((b) => /Most You Can Pay/.test(b.textContent))!,
    );
    expect(go(c).textContent).toBe("Cast Fireball with X = 3");
    expect(buttons(win)).toContain("Back to Your Hand");
  });
});
