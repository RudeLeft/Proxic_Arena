// @vitest-environment jsdom

// A Commander game for 4 on the real game screen: what each player sees of who is playing.

import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_LOBBY, type MatchView } from "../lobby/state";
import { reduceMatch, type MatchState } from "../match/state";
import { endLifeSteps } from "./motion/lifeTicks";
import { wordsOf } from "../testing/test-screen";

const socket = vi.hoisted(() => ({
  onState: null as null | ((apply: (previous: MatchState) => MatchState) => void),
  answers: [] as (string | null)[],
}));
vi.mock("../match/connection", async (original) => ({
  ...(await original<typeof import("../match/connection")>()),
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
vi.mock("../shell/LobbyConnection", () => ({
  useLobbyConnection: () => ({ lobby: EMPTY_LOBBY, setLobby: () => {}, send: () => {} }),
}));

const { GameScreen } = await import("./GameScreen");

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
  matchId: "m-323",
  status: "RUNNING",
  failureCode: null,
  participants: [
    { seatNumber: 1, userId: "u-1", displayName: "Alice" },
    { seatNumber: 2, userId: "u-2", displayName: "Bob" },
    { seatNumber: 3, userId: "c-3", displayName: "Rook" },
    { seatNumber: 4, userId: "c-4", displayName: "Wren" },
  ],
  outcome: null,
} as unknown as MatchView;

/** The 4 players, each with what a test changes. */
const table = (over: Record<number, Record<string, unknown>> = {}) =>
  ["Alice", "Bob", "Rook", "Wren"].map((name, i) => ({
    seat: i + 1,
    name,
    life: 40,
    handCount: 3,
    libraryCount: 50,
    graveyardCount: 0,
    ...over[i + 1],
  }));

let revision = 0;
function frame(message: Record<string, unknown>) {
  act(() => socket.onState!((previous) => reduceMatch(previous, message)));
}
function state(over: Record<string, unknown> = {}): Record<string, unknown> {
  revision += 1;
  return {
    stateRevision: revision,
    gameEpoch: 1,
    turn: 9,
    phase: "MAIN1",
    activeSeat: 1,
    seat: 1,
    players: table(),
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
const send = (over: Record<string, unknown> = {}) =>
  frame({ type: "MATCH_SNAPSHOT", state: state(over) });
let decisionId = 50;
function ask(question: Record<string, unknown>) {
  decisionId += 1;
  frame({
    type: "DECISION_REQUEST",
    decisionId,
    actedForSeat: 1,
    authorisedSeat: 1,
    stateVersion: revision,
    mandatory: false,
    options: [],
    ...question,
  });
}
const open = (me = "u-1") =>
  render(<GameScreen match={match} me={me} onLeave={() => {}} />).container;

const gone = { life: 0, libraryCount: 0, out: "LifeReachedZero" };
const PAY = {
  kind: "confirmAction",
  prompt: "Pay {1}?",
  options: [
    { actionId: "yes", label: "Yes" },
    { actionId: "no", label: "No" },
  ],
};
const plate = (c: HTMLElement, name: string) =>
  [...c.querySelectorAll(".gs-seat")].find((el) => wordsOf(el).includes(name))!;
const settle = () => act(() => void vi.advanceTimersByTime(1200));
const entry = (id: string, name: string, kind: string, controller: number, over = {}) => ({
  id,
  source: "card:44",
  name,
  description: name,
  kind,
  controller,
  targets: [],
  manaCost: null,
  ...over,
});
const krenko = {
  id: "card:90",
  seat: 2,
  owner: 2,
  name: "Krenko, Mob Boss",
  kind: "creature",
  known: true,
};

describe("a game for 4", () => {
  it("gives each other player 1 color, on their plate and their name", () => {
    const c = open();
    send();
    const look = (el: Element) => /pa-player-(?!you)\w+/.exec(el.className)?.[0];
    const plates = ["Bob", "Rook", "Wren"].map((name) => look(plate(c, name)));
    expect(new Set(plates).size).toBe(3);
    expect(plates).not.toContain(undefined);
  });

  it("the player whose spell is shown has the lit plate, and the card says who and what", () => {
    const c = open();
    send();
    send({ stack: [entry("stack:7", "Shock", "spell", 3)], prioritySeat: 1 });
    act(() => void vi.advanceTimersByTime(30_000));
    expect(c.querySelectorAll(".gs-seat-lit")).toHaveLength(1);
    expect(plate(c, "Rook").className).toContain("gs-seat-lit");
    expect(wordsOf(c)).toContain("Rook Casts");
  });

  it("a turn begins: whose it is crosses the table, and their side keeps the light", () => {
    const c = open();
    send({ activeSeat: 1, turn: 9 });
    send({ activeSeat: 3, turn: 10 });
    expect(wordsOf(c.querySelector(".gs-turn-banner"))).toBe("Rook's Turn");
    expect(c.querySelector("[data-turn-light]")!.getAttribute("data-turn-light")).toBe("3");
    send({ activeSeat: 1, turn: 11 });
    expect(wordsOf(c.querySelector(".gs-turn-banner"))).toBe("Your Turn");
  });

  it("out while the game asks: the question, its answers and List Choices go at once", () => {
    const c = open();
    send();
    ask(PAY);
    settle();
    expect(wordsOf(c)).toContain("Pay {1}");
    expect(wordsOf(c)).toContain("List Choices");
    send({ players: table({ 1: gone }) });
    expect(wordsOf(c)).not.toContain("Pay {1}");
    expect(wordsOf(c)).not.toContain("List Choices");
  });

  it("warns of an empty library, but not a player who is out", () => {
    const c = open();
    send({ players: table({ 3: { libraryCount: 0 } }) });
    expect(wordsOf(plate(c, "Rook"))).toContain("Next draw loses");
    send({ players: table({ 3: gone }) });
    expect(wordsOf(c)).not.toContain("Next draw loses");
  });

  it("Choose a Player says where the players are", () => {
    const c = open();
    send();
    ask({
      kind: "chooseSingleEntityForEffect",
      prompt: "Choose a player",
      mandatory: true,
      options: [2, 3, 4].map((n) => ({
        actionId: `player:${n}`,
        label: `P${n}`,
        objectId: `player:${n}`,
      })),
    });
    settle();
    expect(wordsOf(c)).toContain("Choose a player at the right.");
  });

  it("the damage of the commander across has a face or You for each player hit", () => {
    const c = open();
    const damage = [
      { seat: 1, dealt: 7 },
      { seat: 2, dealt: 16 },
    ];
    send({
      commanders: [
        { seat: 3, place: "battlefield", id: "card:90", card: krenko, casts: 1, damage },
      ],
    });
    const [you, bob] = c.querySelectorAll(".gs-command-hit");
    expect(wordsOf(you!)).toBe("You 7 of 21");
    expect(wordsOf(bob!)).toBe("16 of 21");
    expect(bob!.querySelector(".pa-avatar")).not.toBeNull();
  });
});
