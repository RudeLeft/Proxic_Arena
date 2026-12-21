// @vitest-environment jsdom

// Spec 0256 (Decision 123) -- item 20: a graveyard's target window keeps every
// card where it was, pick after pick, and a chosen card wears its gem there.
// (That nothing moves is measured on the page: e2e/match-next-label.spec.ts.)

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
  matchId: "m-256",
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
    turn: 9,
    phase: "MAIN1",
    activeSeat: 1,
    seat: 1,
    players: [
      { seat: 1, name: "Alice", life: 14, handCount: 2, libraryCount: 39, graveyardCount: 0 },
      { seat: 2, name: "Bob", life: 14, handCount: 3, libraryCount: 38, graveyardCount: 0 },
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
const card = (id: string, seat: number, name: string, over: Record<string, unknown> = {}) => ({
  id,
  seat,
  owner: seat,
  name,
  kind: "creature",
  types: "Creature",
  power: 2,
  toughness: 2,
  tapped: false,
  faceDown: false,
  known: true,
  ...over,
});
let asked = 20;
function ask(question: Record<string, unknown>) {
  act(() =>
    socket.onState!((previous) =>
      reduceMatch(previous, {
        type: "DECISION_REQUEST",
        decisionId: (asked += 1),
        actedForSeat: 1,
        authorisedSeat: 1,
        kind: "chooseTargetsFor",
        stateVersion: revision,
        ...question,
      }),
    ),
  );
}
const open = () => render(<GameScreen match={match} me="u-1" onLeave={() => {}} />).container;

const cat = card("card:71", 1, "Alley Cat");
const elf = card("card:72", 1, "Boreal Elf");
const ogre = card("card:73", 2, "Cave Ogre");
const LABEL: Record<string, string> = {
  "card:71": "Alley Cat",
  "card:72": "Boreal Elf",
  "card:73": "Cave Ogre",
};
/** Faerie Macabre: exile up to two target cards from graveyards, [chosen] so far. */
function macabre(chosen: string[]) {
  const open = chosen.length === 2 ? [] : Object.keys(LABEL).filter((id) => !chosen.includes(id));
  ask({
    prompt: "Faerie Macabre: Exile up to two target cards from graveyards.",
    about: { name: "Faerie Macabre", kind: "ability" },
    arrange: {
      targets: {
        chosen,
        back: chosen.map((id) => `unpick:${id}`),
        enough: true,
        more: 2 - chosen.length,
        cancel: "target:cancel",
      },
    },
    options: [
      ...open.map((id) => ({ actionId: `target:${id}`, label: LABEL[id], objectId: id })),
      ...(open.length === 0 ? [{ actionId: "picks:done", label: "Done", objectId: null }] : []),
      { actionId: "target:cancel", label: "Cancel", objectId: null },
    ],
  });
}
const tiles = (c: HTMLElement) => [
  ...c.querySelectorAll<HTMLButtonElement>(".gs-win .gs-win-tile"),
];
/** The window as seen: each card with its gem, in order; a card that can't be chosen now in brackets. */
const seen = (c: HTMLElement) =>
  tiles(c).map((t) => {
    const name = LABEL[t.dataset["tileOf"]!];
    const gem = t.querySelector(".bf-gem")?.textContent;
    return t.disabled ? `(${name})` : gem ? `${name} ${gem}` : name;
  });

describe("spec 0256 item 20 · targets in a graveyard", () => {
  it("every card keeps its place from the first pick to Done; a second click takes one back", () => {
    const c = open();
    send(state({ graveyard: [cat, elf, ogre] }));
    macabre([]);
    expect(seen(c)).toEqual(["Alley Cat", "Boreal Elf", "Cave Ogre"]);
    fireEvent.click(tiles(c)[1]!);
    macabre(["card:72"]);
    expect(seen(c)).toEqual(["Alley Cat", "Boreal Elf 1", "Cave Ogre"]);
    macabre(["card:72", "card:71"]);
    expect(seen(c)).toEqual(["Alley Cat 2", "Boreal Elf 1", "(Cave Ogre)"]);
    fireEvent.click(tiles(c)[1]!);
    expect(socket.answers).toEqual(["target:card:72", "unpick:card:72"]);
  });
});
