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
/**
 * What a piece shows, its pieces of text apart: its words, and each mana
 * picture as its symbol ("{2}", read from the picture drawn); nothing hidden
 * from sight.
 */
function wordsOf(el: Element | null): string {
  if (!el) return "";
  const walk = (n: Node): string => {
    if (n.nodeType === 3) return n.textContent ?? "";
    const e = n as Element;
    if (e.tagName === "IMG") {
      const sym = /sym_([^./]+)\.png/.exec(e.getAttribute("src") ?? "");
      return sym ? `{${sym[1]}}` : "";
    }
    return Array.from(e.childNodes, walk).join(" ");
  };
  return walk(el).replace(/\s+/g, " ").replace(/\} \{/g, "}{").trim();
}
/** The hover note drawn on the screen now, or null. */
const noteOn = (c: HTMLElement) => c.querySelector<HTMLElement>(".gs-notes .gs-control-note");
const point = (el: Element) => {
  fireEvent.pointerOver(el, { pointerType: "mouse" });
};
const leave = (el: Element) => {
  fireEvent.pointerOut(el, { pointerType: "mouse", relatedTarget: document.body });
};

/** A card picture, by its content hash, as the game sends it. */
const ART = "f0".repeat(32);

describe("F-0260-N · Decision 127: a picture-only card names itself in its hover note", () => {
  /** Points at [el]: the note on the screen says [name]; leaving, it goes. */
  function namesItself(c: HTMLElement, el: Element, name: string) {
    expect(noteOn(c)).toBeNull();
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
    namesItself(c, entry.querySelector(".bf-stack-whole")!, "Lightning Bolt");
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
