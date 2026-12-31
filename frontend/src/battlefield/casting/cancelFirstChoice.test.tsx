// @vitest-environment jsdom

// The owner's choice: Cancel at a spell's first "Choose one", on the
// real game screen (its socket replaced, handed the questions the worker
// sends; harness as choosingScreen's).
//
// the first "Choose one" the game marks `cancel: "cast"`: the act
//           button's Cancel ("Cancel Abrade -- It goes back to your hand.
//           Nothing is spent."), Esc presses it, no Pass and no "you may pass".
// every other mode question as before: a required one has no Cancel
//           and Esc does nothing; a later pick keeps its Pass.

import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_LOBBY, type MatchView } from "../../lobby/state";
import type { Decision } from "../../match/decision";
import { EMPTY_MATCH, reduceMatch, type MatchState } from "../../match/state";
import { cancelWords } from "../../match/cancelWords";
import { cancelsCast, mustChoose } from "./choosing";
import { endLifeSteps } from "../motion/lifeTicks";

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
  matchId: "m-180",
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
const abrade = {
  id: "card:9",
  seat: 1,
  owner: 1,
  name: "Abrade",
  kind: "instant",
  types: "Instant",
  manaCost: "{1}{R}",
  tapped: false,
  faceDown: false,
  known: true,
};
function board(): Record<string, unknown> {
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
    battlefield: [],
    hand: [abrade],
    otherHands: [],
    graveyard: [],
    exile: [],
    stack: [],
    casting: [],
    moves: [],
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
        kind: "chooseModeForAbility",
        stateVersion: revision,
        ...question,
      }),
    ),
  );
}
const open = () => render(<GameScreen match={match} me="u-1" onLeave={() => {}} />).container;

const modes = [
  {
    actionId: "mode:0:card:9",
    label: "Abrade deals 3 damage to target creature.",
    objectId: "card:9",
  },
  { actionId: "mode:1:card:9", label: "Destroy target artifact.", objectId: "card:9" },
];
/** The worker's first "Choose one" of Abrade cast from the hand. */
const first = (over: Record<string, unknown> = {}) => ({
  prompt: "Choose a mode for Abrade.",
  mandatory: false,
  about: { name: "Abrade", kind: "spell", from: "hand", card: "card:9", cancel: "cast" },
  arrange: { modes: { num: 1, min: 1, repeat: false, chosen: [], paws: [0, 0], escalate: null } },
  options: modes,
  ...over,
});
const passButtons = (c: HTMLElement) =>
  [...c.querySelectorAll<HTMLButtonElement>("button")].filter((b) =>
    /^Pass\b/.test(b.textContent ?? ""),
  );

describe("Cancel at a spell's first Choose one", () => {
  it("the act button says Cancel Abrade, back to the hand, nothing spent; clicking it answers no", () => {
    const c = open();
    send(board());
    ask(first());
    const cancel = c.querySelector<HTMLButtonElement>(".gs-act-cancel");
    expect(cancel).not.toBeNull();
    expect(cancel!.querySelector(".gs-act-word")?.textContent).toBe("Cancel");
    expect(cancel!.querySelector(".gs-act-sub")?.textContent).toBe("Back to your hand (Esc)");
    expect(cancel!.dataset["hoverNote"]).toBe("Cancel Abrade");
    expect(cancel!.dataset["hoverNoteLine"]).toBe(
      "It goes back to your hand. Nothing is spent. (Esc)",
    );
    // One "no": no Pass beside it, and no "you may pass" words.
    expect(passButtons(c)).toEqual([]);
    expect(c.textContent).not.toContain("You may pass");
    fireEvent.click(cancel!);
    expect(socket.answers).toEqual([null]);
  });

  it("Esc presses it", () => {
    open();
    send(board());
    ask(first());
    fireEvent.keyDown(document.body, { key: "Escape", code: "Escape" });
    expect(socket.answers).toEqual([null]);
  });

  it("a mode is still one click", () => {
    const c = open();
    send(board());
    ask(first());
    const mode = [...c.querySelectorAll<HTMLButtonElement>(".gs-bubble button")].find((b) =>
      (b.textContent ?? "").includes("Destroy target artifact"),
    );
    expect(mode).toBeDefined();
    fireEvent.click(mode!);
    expect(socket.answers).toEqual(["mode:1:card:9"]);
  });

  it("a double click on the card in your hand opens 1 window, not 2", () => {
    const c = open();
    send(board());
    const play = { actionId: "action:9", label: "Abrade", objectId: "card:9" };
    ask({ kind: "chooseSpellAbilityToPlay", mandatory: false, options: [play] });
    const inHand = c.querySelector<HTMLButtonElement>("button.bf-hand")!;
    fireEvent.click(inHand);
    expect(socket.answers).toEqual(["action:9"]);
    ask(first());
    fireEvent.click(c.querySelector<HTMLButtonElement>("button.bf-hand") ?? inHand);
    act(() => void vi.advanceTimersByTime(2000));
    expect(c.querySelectorAll(".gs-popup")).toHaveLength(0);
    expect(c.querySelectorAll(".gs-bubble")).toHaveLength(1);
    expect(socket.answers).toHaveLength(1);
  });
});

describe("every other mode question as before", () => {
  it("a required Choose one (a trigger's, or an opponent's pick): no Cancel, Esc does nothing", () => {
    const c = open();
    send(board());
    ask(
      first({
        mandatory: true,
        about: { name: "Charming Prince", kind: "trigger" },
      }),
    );
    expect(c.querySelector(".gs-act-cancel")).toBeNull();
    expect(passButtons(c)).toEqual([]);
    fireEvent.keyDown(document.body, { key: "Escape", code: "Escape" });
    expect(socket.answers).toEqual([]);
  });

  it("a later pick (escalate's second mode) keeps its Pass: no more modes, not a Cancel", () => {
    const c = open();
    send(board());
    ask(
      first({
        mandatory: false,
        about: { name: "Collective Brutality", kind: "spell", from: "hand" },
        arrange: {
          modes: {
            num: 3,
            min: 1,
            repeat: false,
            chosen: ["Target creature gets -2/-2 until end of turn."],
            paws: [0, 0],
            escalate: "Discard a card",
          },
        },
        options: modes.slice(1),
      }),
    );
    expect(c.querySelector(".gs-act-cancel")).toBeNull();
  });
});

describe("the rule, pure", () => {
  const d = (over: Record<string, unknown>) =>
    ({
      kind: "chooseModeForAbility",
      mandatory: false,
      options: [],
      ...over,
    }) as unknown as Decision;
  it("only a mode question the game marks cancel 'cast' cancels the cast", () => {
    expect(cancelsCast(d({ about: { name: "Abrade", kind: "spell", cancel: "cast" } }))).toBe(true);
    expect(cancelsCast(d({ about: { name: "Abrade", kind: "spell" } }))).toBe(false);
    expect(cancelsCast(d({ about: { name: "Ral", kind: "spell", cancel: "stop" } }))).toBe(false);
    expect(
      cancelsCast(
        d({ kind: "chooseTargetsFor", about: { name: "Abrade", kind: "spell", cancel: "cast" } }),
      ),
    ).toBe(false);
    expect(cancelsCast(null)).toBe(false);
  });
  it("such a question has no pass: mustChoose", () => {
    expect(mustChoose(d({ about: { name: "Abrade", kind: "spell", cancel: "cast" } }))).toBe(true);
    expect(mustChoose(d({ about: { name: "Season of Weaving", kind: "spell" } }))).toBe(false);
    expect(mustChoose(d({ mandatory: true }))).toBe(true);
  });
  it("the words: back where it came from, nothing spent", () => {
    expect(
      cancelWords({ name: "Abrade", kind: "spell", from: "hand", cancel: "cast" } as never),
    ).toEqual({
      word: "Cancel",
      of: "Abrade",
      sub: "It goes back to your hand. Nothing is spent.",
      act: { word: "Cancel", sub: "Back to your hand (Esc)" },
    });
    expect(
      cancelWords({ name: "Abrade", kind: "spell", from: "graveyard", cancel: "cast" } as never)
        .sub,
    ).toBe("It goes back to your graveyard. Nothing is spent.");
  });
  it("the game's about carries cancel 'cast' through to the page", () => {
    const state = reduceMatch(
      reduceMatch(EMPTY_MATCH, { type: "MATCH_SNAPSHOT", state: board() }),
      {
        type: "DECISION_REQUEST",
        decisionId: 99,
        actedForSeat: 1,
        authorisedSeat: 1,
        kind: "chooseModeForAbility",
        stateVersion: revision,
        ...first(),
      },
    );
    expect(state.decision?.about?.cancel).toBe("cast");
  });
});
