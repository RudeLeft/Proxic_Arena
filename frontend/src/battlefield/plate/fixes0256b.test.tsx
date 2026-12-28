// @vitest-environment jsdom

// Spec 0256 (Decision 123) -- item 20: a graveyard's target window keeps every
// card where it was, pick after pick, and a chosen card wears its gem there.
// Items 3 and 15: your hand and the game's windows keep clear of the corner
// buttons. (Both are measured on the page too: e2e/match-next-label.spec.ts.)

import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_LOBBY, type MatchView } from "../../lobby/state";
import { reduceMatch, type MatchState } from "../../match/state";
import { cornerButtons } from "./cornerButtons";
import { geometry } from "../board/geometry";
import { layout } from "../board/layout";
import { type Rect } from "../board/layoutTypes";
import { endLifeSteps } from "../motion/lifeTicks";
import { placeWindow, tableFor, windowAsk } from "../casting/pointing";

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

const overlap = (a: Rect, b: Rect) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe("spec 0256 items 3 and 15 · the corner buttons", () => {
  it.each([
    [1920, 1080],
    [2560, 1440],
  ])("at %ix%i no hand reaches them, however big", (width, height) => {
    const corner = cornerButtons(geometry({ width, height }));
    for (const n of [7, 11, 15, 25]) {
      const hand = Array.from({ length: n }, (_, i) => ({ id: `card:${i}` }));
      const out = layout({ battlefield: [], hand, viewerSeat: 1 }, { width, height });
      for (const { id } of hand) expect(overlap(out.boxes.get(id)!, corner), id).toBe(false);
    }
  });

  it("F-0258-Q · item 15: at 1280x720 at 150% (853x480) the buttons keep their size and no hand card reaches them", () => {
    const [width, height] = [853, 480];
    const corner = cornerButtons(geometry({ width, height }));
    // The row as game.css draws it: 1080's size below 1080 tall.
    expect(corner.w).toBe(408);
    for (const n of [3, 7, 11]) {
      const hand = Array.from({ length: n }, (_, i) => ({ id: `card:${i}` }));
      const out = layout({ battlefield: [], hand, viewerSeat: 1 }, { width, height });
      for (const { id } of hand)
        expect(overlap(out.boxes.get(id)!, corner), `${n}: ${id}`).toBe(false);
    }
  });

  it("a hand card's window stands off them, still next to its card", () => {
    const g = geometry({ width: 1920, height: 1080 });
    const hand = Array.from({ length: 5 }, (_, i) => ({ id: `card:${i}` }));
    const at = layout({ battlefield: [], hand, viewerSeat: 1 }, { width: 1920, height: 1080 });
    const box = at.boxes.get("card:0")!;
    const row = (kind: string) =>
      Array.from({ length: 12 }, (_, i) => ({ id: `${kind}:${i}`, seat: 1, kind }));
    const [lands, creatures] = [row("land"), row("creature")];
    const ask = windowAsk({
      subject: { id: "card:0", box, inHand: true },
      question: null,
      // A full board, as in the owner's game: only your lands may be under the window.
      board: {
        seat: 1,
        battlefield: [...lands, ...creatures],
        hand,
        stack: [],
      } as never,
      geometry: g,
      at: (id) =>
        at.boxes.get(id) ?? {
          ...box,
          x: 90 + Number(id.split(":")[1]) * 113,
          y: id.startsWith("land") ? 846 : 547,
        },
      casting: null,
    });
    const placed = placeWindow(ask, { w: 380, h: 304 }, tableFor(g));
    expect(overlap(placed, cornerButtons(g))).toBe(false);
    expect(placed.step).toBeLessThan(4);
  });
});
