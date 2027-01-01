// @vitest-environment jsdom

// The owner's choice: no words on a card's
// picture: a rare counter's badge and the opening hand's picked cards say
// what they say with pictures. On the real game screen (its socket replaced,
// handed the worker's frames), read as a player sees it (TEST-014).
//
// a quest counter's badge: its number and a plain counter picture,
//            no word; pointing at it names the kind.
// the opening hand: no words on any card; a card going to the
//            bottom wears the "to the bottom" mark, a card picked to start on
//            the battlefield the gold tick gem; the window's line asks.

import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_LOBBY, type MatchView } from "../../lobby/state";
import { reduceMatch, type MatchState } from "../../match/state";
import { endLifeSteps } from "../motion/lifeTicks";
import { point, wordsOf } from "../../testing/test-screen";

const socket = vi.hoisted(() => ({
  onState: null as null | ((apply: (previous: MatchState) => MatchState) => void),
}));
vi.mock("../../match/connection", async (original) => ({
  ...(await original<typeof import("../../match/connection")>()),
  connectMatch: (_url: string, onState: (apply: (previous: MatchState) => MatchState) => void) => {
    socket.onState = onState;
    return {
      answer: () => {},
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
  matchId: "m-265",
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
const send = (over: Record<string, unknown> = {}) => {
  revision += 1;
  frame({
    type: "MATCH_SNAPSHOT",
    state: {
      stateRevision: revision,
      gameEpoch: 1,
      turn: 9,
      phase: "MAIN1",
      activeSeat: 1,
      seat: 1,
      players: [
        { seat: 1, name: "Alice", life: 14, handCount: 3, libraryCount: 39, graveyardCount: 0 },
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
    },
  });
};
let decisionId = 50;
function ask(question: Record<string, unknown>) {
  decisionId += 1;
  frame({
    type: "DECISION_REQUEST",
    decisionId,
    actedForSeat: 1,
    authorisedSeat: 1,
    stateVersion: revision,
    mandatory: true,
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

describe("a rare counter's badge: its number and a picture, no word", () => {
  it("3 quest counters on Young Wolf: the badge shows 3 and a picture; pointing names the kind", () => {
    const c = open();
    send({
      battlefield: [
        card("card:9", 1, "Young Wolf", {
          power: 1,
          toughness: 1,
          art: ART,
          counters: [{ name: "QUEST", count: 3 }],
        }),
      ],
    });
    const badge = c.querySelector<HTMLElement>('[data-object-id="card:9"] .bf-badge')!;
    expect(wordsOf(badge)).toBe("3");
    expect(badge.querySelector("svg")).not.toBeNull();
    point(badge);
    // The badge's note, drawn beside it as every counter's and sigil's is.
    expect(wordsOf(document.querySelector(".bf-sigil-note"))).toBe("3 quest counters");
  });
});

describe("the opening hand: no words on a card, a mark for each pick", () => {
  const hand = ["Leyline of Sanctity", "Grizzly Bears", "Forest"].map((n, i) =>
    card(`card:${30 + i}`, 1, n, { zone: "hand", art: ART }),
  );
  const cards = (c: HTMLElement) => [...c.querySelectorAll<HTMLElement>(".gs-opening-hand > li")];
  /** The cards' own pictures (the art and the card back laid over it), and what else is drawn. */
  const marksOn = (li: HTMLElement) => li.querySelectorAll("svg").length;

  it("a card going to the bottom: no word, the bottom mark; the others neither", () => {
    const c = open();
    send({ turn: 0, phase: null, hand });
    ask({
      kind: "tuckCardsViaMulligan",
      prompt: "Choose a card to put on the bottom (1 to go)",
      options: hand.map((h) => ({ actionId: `tuck:${h.id}`, objectId: h.id, label: h.name })),
    });
    fireEvent.click(cards(c)[1]!.querySelector("button")!);
    for (const li of cards(c)) expect(wordsOf(li)).toBe("");
    // The arrow down onto a line, drawn beside the dropped card only.
    const arrow = cards(c)[1]!.querySelector("svg path");
    expect(arrow?.getAttribute("d")).toBe("M12 4v12m-5-5 5 5 5-5M5 20h14");
    expect(marksOn(cards(c)[0]!)).toBe(0);
    expect(marksOn(cards(c)[2]!)).toBe(0);
  });

  it("a Leyline picked to start on the battlefield: the gold tick gem; the line asks the question", () => {
    const c = open();
    // The other player's mulligan is said here too: their own question may not have shown it.
    send({
      turn: 0,
      phase: null,
      hand,
      players: [
        { seat: 1, name: "Alice", life: 20, mulligans: 0 },
        { seat: 2, name: "Bob", life: 20, mulligans: 1 },
      ],
    });
    ask({
      kind: "chooseSaToActivateFromOpeningHand",
      mandatory: false,
      prompt: "Begin the game with any of these on the battlefield?",
      options: ["card:30", "card:31"].map((id) => ({
        actionId: `opening:${id}`,
        objectId: id,
        label: id,
      })),
    });
    expect(wordsOf(c.querySelector(".gs-opening-line"))).toBe(
      "Which cards start on the battlefield? They aren't cast, and nothing is paid. Bob mulliganed once.",
    );
    // Only the cards that may start there, not the whole hand.
    expect(cards(c)).toHaveLength(2);
    for (const li of cards(c)) expect(wordsOf(li)).toBe("");
    fireEvent.click(cards(c)[0]!.querySelector("button")!);
    for (const li of cards(c)) expect(wordsOf(li)).toBe("");
    const gem = cards(c)[0]!.querySelector(".bf-gem");
    expect(gem?.getAttribute("data-gem")).toBe("tick");
    expect(marksOn(cards(c)[1]!)).toBe(0);
  });
});
