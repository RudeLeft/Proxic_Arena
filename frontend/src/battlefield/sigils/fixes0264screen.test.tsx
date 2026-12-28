// @vitest-environment jsdom

// Spec 0264 (Decision 131, deep dive 7) -- what the player sees, on the real
// game screen (its socket replaced, handed the worker's questions).
//
// F-0264-C  item 1: List choices shows a spell that can't be cast now greyed,
//           with why ("No spell to counter"), and it is not a button.
// F-0264-D  item 3: Brainstorm's put-back is not numbered in the hand and not
//           answered for you: the order window asks.
// F-0264-E  item 4: a cost on the act button's line is drawn as mana symbols.
// F-0264-F  item 5a: Escape closes List choices.
// F-0264-G  item 5b: the act button says what the window asks.
// F-0264-H  item 5c: Tab reaches an opening-hand card that can't be chosen, and
//           its name note shows; a click on it does nothing.
// F-0264-I  item 5d: Tab to a List choices choice shows the card's name, beside
//           the whole row (never over the choice's words).

import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_LOBBY, type MatchView } from "../../lobby/state";
import { reduceMatch, type MatchState } from "../../match/state";
import { shortAsk } from "../../match/questionWords";
import { noteOn, wordsOf } from "../../testing/test-screen";
import { plateNotePlace } from "./ControlNote";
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
const { yourMoveWords } = await import("../casting/combatWords");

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
  matchId: "m-264",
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

const ART = "f0".repeat(32);
const sub = (c: HTMLElement) => c.querySelector<HTMLElement>(".gs-rail .gs-waiting-sub");

describe("F-0264-C · List choices: a spell that can't be cast now, greyed with why", () => {
  it("the foretold counterspell with nothing to counter", () => {
    const c = open();
    send({
      exile: [
        card("card:30", 1, "Saw It Coming", { kind: "instant", types: "Instant", zone: "exile" }),
      ],
      battlefield: [card("card:20", 1, "Llanowar Elves", { power: 1, toughness: 1 })],
    });
    ask({
      kind: "chooseSpellAbilityToPlay",
      options: [{ actionId: "play:1", label: "{T}: Add {G}.", objectId: "card:20" }],
      notNow: {
        "card:30": [{ label: "Saw It Coming · Counter target spell.", why: "No spell to counter" }],
      },
    });
    fireEvent.click(c.querySelector<HTMLElement>(".gs-list-choices")!);
    const row = [...c.querySelectorAll<HTMLElement>(".gs-win-option")].find((el) =>
      el.textContent?.includes("No spell to counter"),
    );
    expect(row, "the greyed row").toBeDefined();
    expect(row!.tagName).not.toBe("BUTTON");
    expect(row!.textContent).toBe("Counter target spell. (No spell to counter)");
    // Its card stands beside it, as a playable one does.
    expect(row!.closest(".gs-win-group")!.querySelector(".gs-win-group-card")).not.toBeNull();
  });
});

describe("F-0264-D · Brainstorm: picks, then the order window", () => {
  it("not numbered in the hand, and the order question is asked, not answered", () => {
    const c = open();
    const hand = [
      card("card:31", 1, "Island", { kind: "land", types: "Land", zone: "hand" }),
      card("card:32", 1, "Opt", { kind: "instant", types: "Instant", zone: "hand" }),
    ];
    send({ hand });
    const putBack = (picked: string[]) =>
      ask({
        kind: "chooseEntitiesForEffect",
        mandatory: true,
        prompt:
          "Put 2 cards from your hand on top of your library. Choose 2 cards in your hand. You choose their order next.",
        arrange: { to: "top" },
        options: hand
          .filter((h) => !picked.includes(h.id))
          .map((h) => ({ actionId: `pick:${h.id}`, objectId: h.id, label: h.name })),
      });
    putBack([]);
    expect(sub(c)?.textContent).toBe("Put 2 cards back");
    fireEvent.click(c.querySelector('[data-zone="viewer:hand"][data-object-id="card:31"]')!);
    putBack(["card:31"]);
    fireEvent.click(c.querySelector('[data-zone="viewer:hand"][data-object-id="card:32"]')!);
    expect(c.querySelector(".gs-hand-num")).toBeNull();
    const answered = socket.answers.length;
    ask({
      kind: "orderMoveToZoneList",
      mandatory: true,
      prompt: "Choose the order",
      arrange: { to: "top", first: "top" },
      looking: hand,
      options: hand.map((h) => ({ actionId: `order:${h.id}`, objectId: h.id, label: h.name })),
    });
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(socket.answers.length, "not answered for you").toBe(answered);
    expect(c.querySelector(".gs-win-title")?.textContent).toBe("Put Them Back in Order");
  });
});

describe("F-0264-E · mana symbols on the act button's line", () => {
  it("Reroll the 4 for {1}?", () => {
    const c = open();
    send({ battlefield: [card("card:904", 1, "Monitor Monitor")] });
    ask({
      kind: "chooseDiceToReroll",
      prompt: "You rolled 4. Choose dice to reroll, or pass.",
      options: [{ actionId: "chooseDiceToReroll:0", label: "Roll: 4" }],
      arrange: {
        dice: {
          how: "reroll",
          sides: 6,
          rolls: [4],
          by: [{ id: "card:904", name: "Monitor Monitor" }],
          price: "{1}",
        },
      },
    });
    const line = sub(c)!;
    expect(line.textContent).not.toContain("{");
    expect(wordsOf(line).replace(" ?", "?")).toBe("Reroll the 4 for {1}?");
  });
  it("{U}{U} is two symbols, never braces", () => {
    expect(yourMoveWords("Pay {U}{U}", "chooseEntitiesForEffect").sub).toBe("Pay {U}{U}");
  });
});

describe("F-0264-F · Escape closes List choices", () => {
  it("a real key press: the window is gone, the act button back", () => {
    const c = open();
    send({ battlefield: [card("card:20", 1, "Llanowar Elves", { power: 1, toughness: 1 })] });
    ask({
      kind: "chooseSpellAbilityToPlay",
      options: [{ actionId: "play:1", label: "{T}: Add {G}.", objectId: "card:20" }],
    });
    fireEvent.click(c.querySelector<HTMLElement>(".gs-list-choices")!);
    expect(c.querySelector(".gs-win-groups")).not.toBeNull();
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    expect(c.querySelector(".gs-win-groups")).toBeNull();
    expect(c.querySelector<HTMLButtonElement>(".gs-rail .gs-act")!.disabled).toBe(false);
  });
});

describe("F-0264-G · the act button says what the window asks", () => {
  it("Thoughtseize's hand choice: Choose one to discard", () => {
    const c = open();
    const theirs = [
      card("card:61", 2, "Tarmogoyf", { zone: "hand" }),
      card("card:62", 2, "Ponder", { kind: "sorcery", types: "Sorcery", zone: "hand" }),
    ];
    send({ otherHands: [{ seat: 2, cards: theirs }] });
    ask({
      kind: "chooseEntitiesForEffect",
      mandatory: true,
      prompt: "Discard one card from Bob's hand.",
      arrange: { zone: "hand", owner: 2 },
      looking: theirs,
      options: theirs.map((t) => ({ actionId: `pick:${t.id}`, objectId: t.id, label: t.name })),
    });
    // (The spec's "Choose a card to discard" is 157 px, wider than the line's 149.)
    expect(sub(c)?.textContent).toBe("Choose one to discard");
  });
  it("the short forms, and none for anything else", () => {
    expect(
      shortAsk("Put 2 cards from your hand on top of your library. Choose 2 cards in your hand."),
    ).toBe("Put 2 cards back");
    expect(
      shortAsk("Put a card from your hand on top of your library. Choose a card in your hand."),
    ).toBe("Put a card back");
    expect(shortAsk("Discard one card from Bob's hand.")).toBe("Choose one to discard");
    expect(shortAsk("Discard up to 2 cards from your hand.")).toBe("Choose 2 to discard");
    expect(shortAsk("Search your library")).toBeNull();
  });
});

describe("F-0264-H · Tab reaches the opening hand", () => {
  it("a card to keep: focusable, its name note shown, a click does nothing", () => {
    const c = open();
    const hand = ["Forest", "Grizzly Bears"].map((n, i) =>
      card(`card:${30 + i}`, 1, n, { zone: "hand", art: ART }),
    );
    send({ turn: 0, phase: null, hand });
    ask({
      kind: "mulliganKeepHand",
      mandatory: true,
      options: [
        { actionId: "keep", label: "Keep", objectId: null },
        { actionId: "mulligan", label: "Mulligan", objectId: null },
      ],
    });
    const second = c.querySelectorAll<HTMLButtonElement>(".gs-opening-card")[1]!;
    expect(second.disabled).toBe(false);
    act(() => second.focus());
    expect(document.activeElement).toBe(second);
    expect(wordsOf(noteOn(c))).toBe("Grizzly Bears");
    fireEvent.click(second);
    expect(second.classList.contains("gs-opening-on")).toBe(false);
    expect(socket.answers).toEqual([]);
  });
});

describe("F-0264-I · List choices: Tab names the card, beside the row", () => {
  it("the choice carries the name; the note stands outside the row", () => {
    const c = open();
    send({
      battlefield: [card("card:20", 1, "Llanowar Elves", { power: 1, toughness: 1, art: ART })],
    });
    ask({
      kind: "chooseSpellAbilityToPlay",
      options: [{ actionId: "play:1", label: "{T}: Add {G}.", objectId: "card:20" }],
    });
    fireEvent.click(c.querySelector<HTMLElement>(".gs-list-choices")!);
    const choice = c.querySelector<HTMLButtonElement>("button.gs-win-option")!;
    act(() => choice.focus());
    expect(wordsOf(noteOn(c))).toBe("Llanowar Elves");
    // Where it stands: beside the whole row (as a plate's piece), the row
    // being the picture and the choices' words.
    const row = new DOMRect(700, 600, 460, 90);
    const words = new DOMRect(800, 610, 340, 40);
    const place = plateNotePlace(words, row, new DOMRect(0, 0, 1920, 1080), 40);
    const left = Number(place.left ?? NaN);
    const right = Number(place.right ?? NaN);
    const noteLeft = Number.isNaN(left) ? NaN : left;
    if (!Number.isNaN(noteLeft)) expect(noteLeft).toBeGreaterThanOrEqual(row.right);
    else expect(1920 - right).toBeLessThanOrEqual(row.left);
  });
});
