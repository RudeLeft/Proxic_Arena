// @vitest-environment jsdom

// Spec 0222 (Phase 12 Decision 95 S9, F-WIN-05) -- the old question bar is
// retired, on the real game screen (its socket replaced, handed the questions
// the worker sends; harness as bid0201screen's). The three questions it still
// drew get the standard windows; your move with nothing to list and nothing
// to say has no window, and a screen reader is still told whose move it is.
//
// F-0222-D  naming a card with no name layout, cards you are looking at with
//           no tray, your move with a refusal: each in a game window; no bar.

import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_LOBBY, type MatchView } from "../lobby";
import { reduceMatch, type MatchState } from "../match";
import { endLifeSteps } from "./lifeTicks";

const socket = vi.hoisted(() => ({
  onState: null as null | ((apply: (previous: MatchState) => MatchState) => void),
  answers: [] as (string | null)[],
}));
vi.mock("../match", async (original) => ({
  ...(await original<typeof import("../match")>()),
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
  matchId: "m-222",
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
        stateVersion: revision,
        ...question,
      }),
    ),
  );
}
const open = () => render(<GameScreen match={match} me="u-1" onLeave={() => {}} />).container;

const giant = {
  id: "card:80",
  seat: 1,
  owner: 1,
  name: "Hill Giant",
  kind: "creature",
  types: "Creature — Giant",
  faceDown: false,
  known: true,
  power: 3,
  toughness: 3,
};
const bears = { ...giant, id: "card:81", name: "Grizzly Bears", power: 2, toughness: 2 };

/** Nothing of the old bar is drawn: its frame, its lines, its own Pass. */
function noBar(c: HTMLElement) {
  expect(
    c.querySelector(
      ".gs-question:not(.gs-win), .gs-question-slim, .gs-question-looking, .gs-looking, .name-search",
    ),
  ).toBeNull();
}

describe("F-0222-D · the old question bar's questions in the standard windows", () => {
  it("naming a card with no name layout: the naming window, its search box, its results", () => {
    const c = open();
    send(state());
    ask({
      kind: "chooseCardName",
      prompt: "Name a card.",
      mandatory: true,
      searchable: true,
      optionCount: 20000,
      options: [],
    });
    noBar(c);
    const win = c.querySelector<HTMLElement>('.gs-win[data-kind="chooseCardName"]')!;
    expect(win).toBeTruthy();
    expect(win.querySelector(".gs-win-title")!.textContent).toBe("Name a card");
    expect(win.querySelector('input[role="searchbox"]')).toBeTruthy();
  });

  it("cards you are looking at with no tray: the standard tray, the cards as cards", () => {
    const c = open();
    send(state());
    ask({
      kind: "chooseSingleEntityForEffect",
      prompt: "Choose a creature to put into your hand.",
      mandatory: false,
      about: { name: "Lead the Stampede", kind: "spell", from: "stack" },
      looking: [giant, bears],
      options: [{ actionId: "pick:80", label: "Hill Giant", objectId: "card:80" }],
    });
    noBar(c);
    const win = c.querySelector<HTMLElement>(".gs-win.gs-tray")!;
    expect(win).toBeTruthy();
    expect(win.querySelector(".gs-win-from")!.textContent).toBe("Lead the Stampede");
    const tiles = [...win.querySelectorAll<HTMLButtonElement>(".gs-win-tile")];
    expect(tiles.map((t) => t.getAttribute("aria-label"))).toEqual([
      "Hill Giant, can be chosen",
      "Grizzly Bears, chosen",
    ]);
    // While another is still being chosen, a card no answer is about is
    // already chosen: its gem, and no answer (as the bar had it).
    expect(tiles[1]!.disabled).toBe(true);
    expect(tiles[1]!.querySelector(".bf-gem")).toBeTruthy();
    fireEvent.click(tiles[0]!);
    expect(socket.answers).toEqual(["pick:80"]);
  });

  it("cards only shown (no answer is about them): full strength, never the faded tile", () => {
    const c = open();
    send(state());
    ask({
      kind: "chooseSingleEntityForEffect",
      prompt: "Choose a mode.",
      mandatory: true,
      looking: [giant],
      options: [{ actionId: "mode:1", label: "Draw a card", objectId: null }],
    });
    const win = c.querySelector<HTMLElement>(".gs-win.gs-tray")!;
    const tile = win.querySelector<HTMLButtonElement>(".gs-win-tile")!;
    expect(tile.getAttribute("aria-label")).toBe("Hill Giant");
    expect(tile.disabled).toBe(true);
    expect(tile.classList.contains("gs-win-tile-shown")).toBe(true);
    // The question's other choices are buttons in the same window.
    const mode = [...win.querySelectorAll<HTMLButtonElement>("li button")].find((b) =>
      b.textContent.includes("Draw a card"),
    )!;
    fireEvent.click(mode);
    expect(socket.answers).toEqual(["mode:1"]);
  });

  it("cards you are looking at: Done where the rules let you stop", () => {
    const c = open();
    send(state());
    ask({
      kind: "chooseSingleEntityForEffect",
      prompt: "Choose a creature.",
      mandatory: false,
      looking: [giant],
      options: [{ actionId: "pick:80", label: "Hill Giant", objectId: "card:80" }],
    });
    const done = [...c.querySelectorAll<HTMLButtonElement>(".gs-win button")].find(
      (b) => b.textContent === "Done",
    )!;
    expect(done).toBeTruthy();
    // The class the scripted games' catch-alls click, as they clicked the bar's Done.
    expect(done.classList.contains("gs-pass")).toBe(true);
    fireEvent.click(done);
    expect(socket.answers).toEqual([null]);
  });

  it("your move with a refusal: a window says it; with nothing to say, no window and the words for a screen reader", () => {
    const c = open();
    send(state({ hand: [] }));
    ask({ kind: "chooseSpellAbilityToPlay", mandatory: false, options: [] });
    noBar(c);
    // Nothing to list, nothing to say: no window over the table.
    expect(c.querySelector(".gs-win")).toBeNull();
    const said = c.querySelector<HTMLElement>(
      '.gs-your-move[data-kind="chooseSpellAbilityToPlay"]',
    )!;
    expect(said).toBeTruthy();
    expect(said.querySelector("h2")!.classList.contains("pa-visually-hidden")).toBe(true);
    // The game refuses an answer: the standard window says why.
    act(() =>
      socket.onState!((previous) =>
        reduceMatch(previous, { type: "DECISION_REFUSED", decisionId: 31, reason: "DUPLICATE" }),
      ),
    );
    noBar(c);
    const win = c.querySelector<HTMLElement>('.gs-win[data-kind="chooseSpellAbilityToPlay"]')!;
    expect(win).toBeTruthy();
    expect(win.querySelector('[role="alert"]')!.textContent).toBe("That was already answered.");
    expect(c.querySelector(".gs-your-move")).toBeNull();
  });
});
