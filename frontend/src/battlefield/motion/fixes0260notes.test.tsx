// @vitest-environment jsdom

// Spec 0260 item 4 follow-up (Phase 12 Decision 127, Canvas 59 A) -- a card
// drawn only as its picture names itself in the game's hover note, shown
// while it is pointed at, never otherwise; a card whose name is written beside
// it gets no note. On the real game screen (its socket replaced, handed the
// worker's frames), by pointing as a player does (TEST-014).
//
// F-0260-N  a choice list's card, a whole card on the stack, an opening-hand
//           card and the pile viewer's card: pointing shows the card's name.

import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_LOBBY, type MatchView } from "../../lobby/state";
import { reduceMatch, type MatchState } from "../../match/state";
import { endLifeSteps } from "./lifeTicks";
import { leave, noteOn, point, wordsOf } from "../../testing/test-screen";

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
  matchId: "m-260",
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

/** A card picture, by its content hash, as the game sends it. */
const ART = "f0".repeat(32);

describe("F-0260-N · Decision 127: a picture-only card names itself in its hover note", () => {
  /** Points at [el]: the note on the screen says [name]; leaving, it goes. */
  function namesItself(c: HTMLElement, el: Element, name: string) {
    // (jsdom counts the code's focus as the keyboard's, so a window's focused × may show its own note.)
    expect(wordsOf(noteOn(c))).not.toBe(name);
    point(el);
    expect(wordsOf(noteOn(c))).toBe(name);
    leave(el);
    expect(noteOn(c)).toBeNull();
  }

  it("a choice list: the card beside its choices", () => {
    const c = open();
    const elves = card("card:20", 1, "Llanowar Elves", { power: 1, toughness: 1, art: ART });
    send({ battlefield: [elves] });
    ask({
      kind: "chooseSpellAbilityToPlay",
      options: [{ actionId: "play:1", label: "{T}: Add {G}.", objectId: "card:20" }],
    });
    fireEvent.click(c.querySelector<HTMLElement>(".gs-list-choices")!);
    const picture = c.querySelector(".gs-win-group-card img")!;
    namesItself(c, picture, "Llanowar Elves");
  });

  it("a whole card on the stack", () => {
    const c = open();
    send({
      stack: [
        {
          id: "stack:4",
          source: "card:44",
          name: "Lightning Bolt",
          kind: "spell",
          controller: 2,
          targets: [],
          art: ART,
        },
      ],
    });
    const entry = c.querySelector('button[data-zone="stack"]')!;
    expect(entry.querySelector(".bf-stack-whole")).not.toBeNull();
    expect(wordsOf(entry)).toBe("");
    // Spec 0265 (Decision 133): named in the Next label's words, whose it is.
    namesItself(c, entry.querySelector(".bf-stack-whole")!, "Bob's Lightning Bolt");
  });

  it("an opening hand", () => {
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
    const cards = [...c.querySelectorAll(".gs-opening-card")];
    expect(cards).toHaveLength(2);
    namesItself(c, cards[1]!.querySelector("img")!, "Grizzly Bears");
  });

  it("the pile viewer: a graveyard's card", () => {
    const c = open();
    const bolt = card("card:50", 1, "Lightning Bolt", {
      kind: "instant",
      types: "Instant",
      art: ART,
    });
    send({
      players: [
        { seat: 1, name: "Alice", life: 14, handCount: 2, libraryCount: 39, graveyardCount: 1 },
        { seat: 2, name: "Bob", life: 14, handCount: 3, libraryCount: 38, graveyardCount: 0 },
      ],
      graveyard: [bolt],
    });
    const pile = [...c.querySelectorAll<HTMLElement>(".gs-seat-viewer .gs-zone")].find((b) =>
      wordsOf(b).endsWith("Graveyard"),
    )!;
    fireEvent.click(pile);
    const shown = c.querySelector(".gs-viewer-card")!;
    namesItself(c, shown.querySelector("img")!, "Lightning Bolt");
  });

  it("a card with its name written under it gets no note: a trigger's tile", () => {
    const c = open();
    const warden = card("card:40", 1, "Soul Warden", { power: 1, toughness: 1, art: ART });
    const nadaar = card("card:41", 1, "Nadaar, Selfless Paladin", { power: 3, toughness: 3 });
    send({ battlefield: [warden, nadaar] });
    ask({
      kind: "orderSimultaneousAbilities",
      mandatory: true,
      options: [
        {
          actionId: "order:0",
          objectId: "card:40",
          label: "Soul Warden · Whenever another creature enters, you gain 1 life.",
        },
        {
          actionId: "order:1",
          objectId: "card:41",
          label:
            "Nadaar, Selfless Paladin · Whenever Nadaar enters or attacks, venture into the dungeon.",
        },
      ],
    });
    const tile = [...c.querySelectorAll(".gs-win-tile")].find((t) => t.querySelector("img"))!;
    expect(wordsOf(tile.querySelector(".gs-win-tile-says"))).toBe("Soul Warden");
    point(tile.querySelector("img")!);
    expect(noteOn(c)).toBeNull();
  });
});

// Spec 0262 (Decision 128 S6 A; deep dive 6 A-02, A-04, D-01) -- the notes a
// keyboard player and a pointing player both see.
describe("F-0262-N · notes on Tab focus and on the × and report buttons", () => {
  /** The Tab key moves focus to [el], as a player's Tab does. */
  function tabTo(el: HTMLElement) {
    fireEvent.keyDown(document.body, { key: "Tab" });
    act(() => el.focus());
  }

  it("Choose from these: Tab on a card drawn only as its picture shows its name", () => {
    const c = open();
    const bears = card("card:60", 1, "Grizzly Bears", { art: ART });
    const elves = card("card:61", 1, "Llanowar Elves", { power: 1, toughness: 1, art: ART });
    send({
      players: [
        { seat: 1, name: "Alice", life: 14, handCount: 2, libraryCount: 39, graveyardCount: 2 },
        { seat: 2, name: "Bob", life: 14, handCount: 3, libraryCount: 38, graveyardCount: 0 },
      ],
      graveyard: [bears, elves],
    });
    ask({
      kind: "chooseSingleEntity",
      mandatory: true,
      prompt: "Choose a creature card in your graveyard.",
      options: [
        { actionId: "pick:0", label: "Grizzly Bears", objectId: "card:60" },
        { actionId: "pick:1", label: "Llanowar Elves", objectId: "card:61" },
      ],
    });
    const tile = c.querySelector<HTMLElement>("button.gs-win-tile")!;
    expect(wordsOf(tile)).toBe("");
    expect(noteOn(c)).toBeNull();
    tabTo(tile);
    expect(wordsOf(noteOn(c))).toBe("Grizzly Bears");
  });

  it("the pile viewer's × says Close when pointed at", () => {
    const c = open();
    send({
      players: [
        { seat: 1, name: "Alice", life: 14, handCount: 2, libraryCount: 39, graveyardCount: 1 },
        { seat: 2, name: "Bob", life: 14, handCount: 3, libraryCount: 38, graveyardCount: 0 },
      ],
      graveyard: [card("card:50", 1, "Lightning Bolt", { kind: "instant", types: "Instant" })],
    });
    const pile = [...c.querySelectorAll<HTMLElement>(".gs-seat-viewer .gs-zone")].find((b) =>
      wordsOf(b).endsWith("Graveyard"),
    )!;
    fireEvent.click(pile);
    const close = c.querySelector<HTMLElement>(".gs-ztray-head button:last-child")!;
    expect(wordsOf(close)).toBe("");
    point(close);
    expect(wordsOf(noteOn(c))).toBe("Close");
  });

  it("the report coin explains itself with the game's note", () => {
    const c = open();
    send();
    const coin = c.querySelector<HTMLElement>(".pa-report-coin")!;
    expect(wordsOf(coin)).toBe("");
    point(coin);
    expect(wordsOf(noteOn(c))).toBe("Report a problem or an idea");
  });
});
