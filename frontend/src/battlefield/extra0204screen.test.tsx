// @vitest-environment jsdom

// Spec 0204 (Phase 12 Decision 73, Canvases 28 A and 29 A) -- the extra-cost
// dial and the clash on the real game screen (its socket replaced, handed the
// questions the worker sends; harness as bid0201screen's).
//
// F-0204-E  Taste of Paradise's extra cost: "Pay the extra cost how many
//           times?", the card's own line, the dial at 0 with "Cast Taste of
//           Paradise", then "Pay it once", "Pay it twice", "Pay it three
//           times"; the Pass kept; the count chosen is the answer sent.
// F-0204-F  a real X (Fireball) keeps "Choose X" and "Cast Fireball with X = n".
// F-0204-G  a clash's top or bottom: "Clash: top or bottom?", "<card>: both
//           players saw these cards", the game's own line; never "Scry" or
//           "only you can see". A scry of one card keeps its scry words.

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
  matchId: "m-204",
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

const SAYS = "As an additional cost to cast this spell, you may pay {1}{G} any number of times.";
const values = Array.from({ length: 10 }, (_, i) => i);

/** Taste of Paradise's extra cost as the worker sends it (MatchController.announceRequirements, spec 0204). */
const extraCost = {
  prompt: "Pay the extra cost for Taste of Paradise how many times?",
  mandatory: false,
  about: { name: "Taste of Paradise", kind: "spell", from: "hand" },
  arrange: { number: { values, canMake: 6, says: SAYS, counts: "extra", each: "{1}{G}" } },
  options: values.map((n) => ({
    actionId: `number:${n}`,
    label: n === 0 ? "None" : `Pay it ${n}`,
    objectId: null,
    payable: n <= 1,
    cost: `{${3 + n}}${"{G}".repeat(n + 1)}`,
  })),
};

const dial = (c: HTMLElement) => c.querySelector<HTMLElement>(".gs-dial")!.closest(".gs-win")!;
const go = (c: HTMLElement) => c.querySelector<HTMLButtonElement>(".gs-dial-go")!;
const buttons = (el: Element) =>
  [...el.querySelectorAll("button")].map((b) => b.textContent.trim());

describe("F-0204-E · the extra-cost dial (Decision 73, Canvas 28 A)", () => {
  it("says what it counts, opens at 0, words each count, and keeps the Pass", () => {
    const c = open();
    send(state());
    ask(extraCost);
    const win = dial(c);
    expect(win.querySelector(".gs-win-title")?.textContent).toBe(
      "Pay the extra cost how many times?",
    );
    expect(win.textContent).not.toContain("Choose X");
    expect(win.querySelector(".gs-question-prompt")?.textContent).toBe(SAYS);
    expect(win.querySelector(".gs-dial-n")?.textContent).toBe("0");
    expect(go(c).textContent).toBe("Cast Taste of Paradise");
    expect(buttons(win)).toContain("Pass");
    const more = win.querySelector<HTMLButtonElement>('[aria-label="One more"]')!;
    fireEvent.click(more);
    expect(go(c).textContent).toBe("Pay it once");
    fireEvent.click(more);
    expect(go(c).textContent).toBe("Pay it twice");
    fireEvent.click(more);
    expect(go(c).textContent).toBe("Pay it 3 times");
    fireEvent.click(win.querySelector<HTMLButtonElement>('[aria-label="One less"]')!);
    fireEvent.click(go(c));
    expect(socket.answers).toEqual(["number:2"]);
  });

  it("an ability's extra cost (an Adversary's trigger) pays nothing at 0, never 'Cast'", () => {
    const c = open();
    send(state());
    ask({
      ...extraCost,
      prompt: "Pay the extra cost for Intrepid Adversary how many times?",
      about: { name: "Intrepid Adversary", kind: "ability", from: "stack" },
    });
    expect(go(c).textContent).toBe("Don't pay");
  });
});

describe("F-0204-F · a real X keeps its words", () => {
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
    expect(go(c).textContent).toBe("Cast Fireball with X = 3");
    expect(buttons(win)).toContain("Back to your hand");
  });
});

const lashOut = {
  id: "card:80",
  seat: 1,
  owner: 1,
  name: "Lash Out",
  kind: "spell",
  types: "Instant",
  faceDown: false,
  known: true,
};
const revealed = {
  id: "card:81",
  seat: 1,
  owner: 1,
  name: "Order of Succession",
  types: "Sorcery",
  faceDown: false,
  known: true,
};
function topOrBottom(clash: boolean) {
  return {
    kind: "willPutCardOnTop",
    prompt: "Put Order of Succession on the top or the bottom of your library?",
    mandatory: true,
    looking: [revealed],
    arrange: { to: "bottom", ...(clash ? { clash: true } : {}) },
    options: [
      { actionId: "index:0", label: "Top", objectId: null },
      { actionId: "index:1", label: "Bottom", objectId: null },
    ],
  };
}
const tray = (c: HTMLElement) => c.querySelector<HTMLElement>(".gs-tray")!;

describe("F-0204-G · a clash says it is a clash (Decision 73, Canvas 29 A)", () => {
  it("Clash: top or bottom?, both players saw these cards, the game's own line", () => {
    const c = open();
    send(state({ stack: [lashOut] }));
    ask(topOrBottom(true));
    const t = tray(c);
    expect(t.querySelector(".gs-win-title")?.textContent).toBe("Clash: top or bottom?");
    expect(t.querySelector(".gs-win-from")?.textContent).toBe(
      "Lash Out: both players saw these cards",
    );
    expect(t.querySelector(".gs-win-prompt")?.textContent).toBe(
      "Put Order of Succession on the top or the bottom of your library?",
    );
    expect(c.textContent).not.toMatch(/scry/i);
    expect(c.textContent).not.toMatch(/only you can see/i);
    // Rows and Done unchanged: moved to the bottom, Done sends "Bottom".
    fireEvent.click(t.querySelector<HTMLButtonElement>('[aria-label^="Order of Succession"]')!);
    fireEvent.click([...t.querySelectorAll("button")].find((b) => b.textContent === "Done")!);
    expect(socket.answers).toEqual(["index:1"]);
  });

  it("a scry of one card keeps its scry words", () => {
    const c = open();
    send(state({ stack: [lashOut] }));
    ask(topOrBottom(false));
    const t = tray(c);
    expect(t.querySelector(".gs-win-title")?.textContent).toBe("Scry: top or bottom?");
    expect(t.querySelector(".gs-win-from")?.textContent).toBe("Lash Out: only you can see these");
  });
});
