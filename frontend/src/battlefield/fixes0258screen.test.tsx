// @vitest-environment jsdom

// Spec 0258 (Phase 12 Decision 125, Canvas 57) -- the game screen, on the
// real game screen (its socket replaced, handed the worker's frames): what a
// player sees in each moment the spec names, never a hidden word (TEST-014).
//
// F-0258-A  item 7: no hover note that only repeats the act button's words.
// F-0258-B  item 8: the attacker list says its line once.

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
  matchId: "m-258",
  status: "RUNNING",
  failureCode: null,
  participants: [
    { seatNumber: 1, userId: "u-1", displayName: "Alice" },
    { seatNumber: 2, userId: "u-2", displayName: "Bob" },
  ],
  outcome: null,
} as unknown as MatchView;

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
const card = (id: string, seat: number, name: string, over: Record<string, unknown> = {}) => ({
  id,
  seat,
  owner: seat,
  name,
  kind: "creature",
  types: "Creature",
  tapped: false,
  faceDown: false,
  known: true,
  power: 2,
  toughness: 2,
  ...over,
});
const open = () => render(<GameScreen match={match} me="u-1" onLeave={() => {}} />).container;
/** The act button on the screen: exactly one. */
function actOf(c: HTMLElement): HTMLElement {
  const boxes = c.querySelectorAll<HTMLElement>(".gs-rail .gs-act, .gs-rail .gs-waiting");
  expect(boxes).toHaveLength(1);
  return boxes[0]!;
}
/** The words a piece shows, its pieces of text apart. */
const wordsOf = (el: Element | null): string =>
  !el
    ? ""
    : Array.from(el.childNodes, (n) => (n.nodeType === 3 ? (n.textContent ?? "") : wordsOf(n as Element)))
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
/** The hover note drawn on the screen now, or null. */
const noteOn = (c: HTMLElement) => c.querySelector<HTMLElement>(".gs-notes .gs-control-note");
const point = (el: Element) => {
  fireEvent.pointerOver(el, { pointerType: "mouse" });
};
const leave = (el: Element) => {
  fireEvent.pointerOut(el, { pointerType: "mouse", relatedTarget: document.body });
};

describe("F-0258-A · item 7: no hover note that only repeats the button", () => {
  const bears = card("card:62", 1, "Grizzly Bears");
  const moments: [string, Record<string, unknown>, string][] = [
    ["To attacks", { phase: "MAIN1", battlefield: [bears] }, "Next To attacks"],
    ["To your main phase", { phase: "UPKEEP" }, "Next To your main phase"],
    [
      "To damage",
      { phase: "COMBAT_DECLARE_BLOCKERS", battlefield: [{ ...bears, attacking: true }] },
      "Next To damage",
    ],
    ["Your turn next", { phase: "END_OF_TURN", activeSeat: 2 }, "Pass Your turn next"],
  ];
  for (const [name, over, says] of moments) {
    it(`"${name}": the button says it, and pointing at it shows no note`, () => {
      const c = open();
      send(over);
      ask({ kind: "chooseSpellAbilityToPlay" });
      const box = actOf(c);
      expect(wordsOf(box)).toBe(says);
      point(box);
      expect(noteOn(c)).toBeNull();
    });
  }
  it('"Nothing can attack, so this goes on to Main 2." is shown: it adds something', () => {
    const c = open();
    send({ phase: "MAIN1" });
    ask({ kind: "chooseSpellAbilityToPlay" });
    const box = actOf(c);
    expect(wordsOf(box)).toBe("Next To Main 2");
    point(box);
    expect(wordsOf(noteOn(c))).toBe("Next Nothing can attack, so this goes on to Main 2.");
    leave(box);
    expect(noteOn(c)).toBeNull();
  });
});

describe("F-0258-B · item 8: the attacker list says it once", () => {
  it("the list of attackers shows its line once", () => {
    const c = open();
    const bears = card("card:62", 1, "Grizzly Bears");
    send({ phase: "COMBAT_DECLARE_ATTACKERS", battlefield: [bears] });
    ask({
      kind: "declareAttackers",
      // The worker's question (CombatChoices.ATTACK_PROMPT).
      prompt: "Choose attackers, then what they attack.",
      options: [{ actionId: "attacker:card:62", label: "Grizzly Bears", objectId: "card:62" }],
    });
    fireEvent.click(c.querySelector<HTMLElement>(".gs-list-choices")!);
    const tray = c.querySelector(".gs-tray")!;
    expect(wordsOf(tray.querySelector(".gs-win-title"))).toBe("Declare attackers");
    const text = wordsOf(tray);
    expect(text.split("Choose attackers, then what they attack.").length - 1).toBe(1);
  });
});
