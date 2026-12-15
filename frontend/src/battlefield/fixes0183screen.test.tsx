// @vitest-environment jsdom

// Spec 0183 (Decision 54, and two fixes) on the real game screen (its socket
// replaced, handed the questions the worker sends; harness as fixes0180screen's).
//
// F-0183-C  a land tapped for the payment wears its TAP sign; clicking it
//           sends its take-back ("unpick:card:N"), never a payment.
// F-0183-D  a "Choose one" with ONE legal mode lists it as a button.
// F-0183-E  the Cancel's whole sentence is on the act button (fix b).
// F-0183-C2 (spec 0210) no land paying mana is numbered after the receipt
//           either: not at once, not 1000 ms later (the 1.5 s hold).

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
  matchId: "m-183",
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
const land = (id: string, tapped: boolean) => ({
  id,
  seat: 1,
  owner: 1,
  name: "Mountain",
  kind: "land",
  types: "Basic Land - Mountain",
  tapped,
  faceDown: false,
  known: true,
});
const strike = {
  id: "card:9",
  seat: 1,
  owner: 1,
  name: "Lightning Strike",
  kind: "instant",
  types: "Instant",
  manaCost: "{1}{R}",
  tapped: false,
  faceDown: false,
  known: true,
};
function board(over: Record<string, unknown> = {}): Record<string, unknown> {
  revision += 1;
  return {
    stateRevision: revision,
    gameEpoch: 1,
    turn: 9,
    phase: "MAIN1",
    activeSeat: 1,
    seat: 1,
    players: [
      { seat: 1, name: "Alice", life: 14, handCount: 1, libraryCount: 39, graveyardCount: 0 },
      { seat: 2, name: "Bob", life: 14, handCount: 3, libraryCount: 38, graveyardCount: 0 },
    ],
    battlefield: [land("card:4", true), land("card:5", false), land("card:6", false)],
    hand: [],
    otherHands: [],
    graveyard: [],
    exile: [],
    stack: [],
    casting: [strike],
    moves: [],
    ...over,
  };
}
let decisionId = 40;
function ask(question: Record<string, unknown>) {
  decisionId += 1;
  act(() =>
    socket.onState!((previous) =>
      reduceMatch(previous, {
        type: "DECISION_REQUEST",
        decisionId,
        actedForSeat: 1,
        authorisedSeat: 1,
        stateVersion: revision,
        ...question,
      }),
    ),
  );
}
const open = () => render(<GameScreen match={match} me="u-1" onLeave={() => {}} />).container;
const cardOf = (c: HTMLElement, id: string) =>
  c.querySelector<HTMLElement>(`button.bf-card[data-object-id="${id}"]`)!;

/** The worker's payment question after card:4 was tapped for Lightning Strike. */
const paying = {
  kind: "applyManaToCost",
  prompt: "Pay {R} for Lightning Strike.",
  owing: "{R}",
  mandatory: false,
  about: { name: "Lightning Strike", kind: "spell", from: "hand", card: "card:9" },
  options: [
    { actionId: "mana:card:5", label: "Mountain", objectId: "card:5" },
    { actionId: "mana:card:6", label: "Mountain", objectId: "card:6" },
  ],
  picking: {
    word: "TAP",
    tone: "tap",
    picked: [{ objectId: "card:4", actionId: "unpick:card:4", label: "Mountain" }],
  },
};

describe("F-0183-C · a land tapped for the payment is taken back by a click", () => {
  it("it wears TAP and a click on it sends its take-back", () => {
    const c = open();
    send(board());
    ask(paying);
    const tapped = cardOf(c, "card:4");
    expect(tapped).not.toBeNull();
    fireEvent.click(tapped);
    expect(socket.answers).toEqual(["unpick:card:4"]);
  });

  it("an untapped land still pays", () => {
    const c = open();
    send(board());
    ask(paying);
    fireEvent.click(cardOf(c, "card:5"));
    expect(socket.answers).toEqual(["mana:card:5"]);
  });

  it("no gold Done and no numbered gem on a payment's picks", () => {
    const c = open();
    send(board());
    ask(paying);
    expect(c.textContent).not.toMatch(/Done with/);
    expect(cardOf(c, "card:4").getAttribute("data-gem")).toBeNull();
  });
});

describe("F-0183-C2 · spec 0210: no numbered gem on lands while the answer travels", () => {
  const gemmed = (c: HTMLElement) =>
    ["card:4", "card:5", "card:6"].filter((id) => cardOf(c, id).getAttribute("data-gem") !== null);

  it("a land clicked, the receipt in: no land has a gem, at once and 1000 ms later", () => {
    const c = open();
    send(board());
    ask(paying);
    fireEvent.click(cardOf(c, "card:5"));
    expect(socket.answers).toEqual(["mana:card:5"]);
    expect(gemmed(c)).toEqual([]);
    // The server's receipt clears the question until the next one comes.
    act(() =>
      socket.onState!((previous) =>
        reduceMatch(previous, { type: "DECISION_ACCEPTED", decisionId }),
      ),
    );
    // The TAP signs are still held (spec 0070), so the check is not empty for lack of marks.
    expect(cardOf(c, "card:4").className).toContain("bf-pay-tap");
    expect(cardOf(c, "card:5").className).toContain("bf-pay-tap");
    expect(gemmed(c)).toEqual([]);
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(gemmed(c)).toEqual([]);
  });

  it("a cost picked by its own question (Convoke) still numbers its picks", () => {
    const c = open();
    send(board());
    ask({
      ...paying,
      kind: "chooseCardsForConvokeOrImprovise",
      prompt: "Choose creatures to tap for convoke.",
    });
    expect(cardOf(c, "card:4").getAttribute("data-gem")).toBe("1");
  });
});

describe("F-0183-D · one legal mode is still a button", () => {
  it("Abrade with no artifact anywhere: its one mode is listed", () => {
    const c = open();
    send(board({ casting: [{ ...strike, name: "Abrade", manaCost: "{1}{R}" }] }));
    ask({
      kind: "chooseModeForAbility",
      prompt: "Choose a mode for Abrade.",
      mandatory: false,
      about: { name: "Abrade", kind: "spell", from: "hand", card: "card:9", cancel: "cast" },
      arrange: { modes: { num: 1, min: 1, repeat: false, chosen: [], paws: [0], escalate: null } },
      options: [
        {
          actionId: "mode:0:card:9",
          label: "Abrade deals 3 damage to target creature.",
          objectId: "card:9",
        },
      ],
    });
    const mode = [...c.querySelectorAll<HTMLButtonElement>("button")].find((b) =>
      (b.textContent ?? "").includes("Abrade deals 3 damage to target creature."),
    );
    expect(mode).toBeDefined();
    fireEvent.click(mode!);
    expect(socket.answers).toEqual(["mode:0:card:9"]);
  });
});

describe("F-0183-E · the Cancel says its whole sentence", () => {
  it("the act button carries every word, not a cut", () => {
    const c = open();
    send(board({ casting: [{ ...strike, name: "Abrade" }] }));
    ask({
      kind: "chooseModeForAbility",
      prompt: "Choose a mode for Abrade.",
      mandatory: false,
      about: { name: "Abrade", kind: "spell", from: "hand", card: "card:9", cancel: "cast" },
      arrange: {
        modes: { num: 1, min: 1, repeat: false, chosen: [], paws: [0, 0], escalate: null },
      },
      options: [
        {
          actionId: "mode:0:card:9",
          label: "Abrade deals 3 damage to target creature.",
          objectId: "card:9",
        },
        { actionId: "mode:1:card:9", label: "Destroy target artifact.", objectId: "card:9" },
      ],
    });
    const sub = c.querySelector(".gs-act-cancel .gs-act-sub");
    expect(sub?.textContent).toBe("It goes back to your hand. Nothing is spent. (Esc)");
  });
});
