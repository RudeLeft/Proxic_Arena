// @vitest-environment jsdom

// Spec 0203 (Phase 12 Decisions 72 and 73) -- paying a tax or an "unless"
// says what it is for, on the real game screen (its socket replaced, handed
// the questions the worker sends; harness as fixes0180screen's).
//
// F-0203-F  Propaganda's tax: from-line PROPAGANDA, its picture, "Pay {2} for
//           Grizzly Bears to attack", the line, "Don't attack with Grizzly
//           Bears / Nothing is spent.", the coins at the Bears' foot, no
//           ABILITY card, Propaganda lit in the other player's colour.
// F-0203-G  the block form (War Cadence) and two taxes (Propaganda and Ghostly
//           Prison): "to block", "Don't block with Wall of Wood", both named.
// F-0203-H  paying for Make Disappear's "unless": "Pay {2} for Giant
//           Growth?", the asking spell's sentence, "Don't pay / Giant Growth
//           is countered.", no corner picture, the coins on its stack card.
// F-0203-I  the words alone: cancelWords and payTitle for each case.

import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_LOBBY, type MatchView } from "../../lobby/state";
import type { Decision, DecisionAbout } from "../../match/decision";
import { reduceMatch, type MatchState } from "../../match/state";
import { cancelWords } from "../../match/cancelWords";
import { endLifeSteps } from "./lifeTicks";
import { payTitle } from "../windows/QuestionWindows";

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
  matchId: "m-203",
  status: "RUNNING",
  failureCode: null,
  participants: [
    { seatNumber: 1, userId: "u-1", displayName: "Alice" },
    { seatNumber: 2, userId: "u-2", displayName: "Bob" },
  ],
  outcome: null,
} as unknown as MatchView;

const card = (id: string, seat: number, name: string, over: Record<string, unknown> = {}) => ({
  id,
  seat,
  owner: seat,
  name,
  kind: "creature",
  types: "Creature",
  manaCost: "",
  tapped: false,
  faceDown: false,
  known: true,
  ...over,
});
const enchantment = (id: string, seat: number, name: string) =>
  card(id, seat, name, { kind: "enchantment", types: "Enchantment" });
const land = (id: string, seat: number, name: string) =>
  card(id, seat, name, { kind: "land", types: "Basic Land" });

const bears = card("card:5", 1, "Grizzly Bears", { power: 2, toughness: 2 });
const wall = card("card:6", 1, "Wall of Wood", { power: 0, toughness: 3 });
const propaganda = enchantment("card:7", 2, "Propaganda");
const prison = enchantment("card:8", 2, "Ghostly Prison");
const cadence = enchantment("card:9", 2, "War Cadence");
const forests = [land("card:3", 1, "Forest"), land("card:4", 1, "Forest")];

let revision = 0;
function send(over: Record<string, unknown>) {
  revision += 1;
  const state = {
    stateRevision: revision,
    gameEpoch: 1,
    turn: 3,
    phase: "COMBAT_DECLARE_ATTACKERS",
    activeSeat: 1,
    seat: 1,
    players: [
      { seat: 1, name: "Alice", life: 20, handCount: 0, libraryCount: 40, graveyardCount: 0 },
      { seat: 2, name: "Bob", life: 20, handCount: 1, libraryCount: 40, graveyardCount: 0 },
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
  act(() =>
    socket.onState!((previous) => reduceMatch(previous, { type: "MATCH_SNAPSHOT", state })),
  );
}
let decisionId = 60;
function ask(question: Record<string, unknown>) {
  decisionId += 1;
  act(() =>
    socket.onState!((previous) =>
      reduceMatch(previous, {
        type: "DECISION_REQUEST",
        decisionId,
        actedForSeat: 1,
        authorisedSeat: 1,
        kind: "applyManaToCost",
        stateVersion: revision,
        mandatory: false,
        ...question,
      }),
    ),
  );
}
const open = () => render(<GameScreen match={match} me="u-1" onLeave={() => {}} />).container;
const tapOptions = forests.map((f) => ({
  actionId: `mana:${f.id}`,
  label: "Forest",
  objectId: f.id,
}));

/** What the worker sends for Propaganda's tax on the attacking Bears. */
const taxAbout = (over: Record<string, string> = {}) => ({
  name: "Propaganda",
  kind: "tax",
  tax: "attack",
  creature: "Grizzly Bears",
  card: "card:5",
  seen: "card:5",
  source: "card:7",
  sources: "card:7",
  pay: "for Grizzly Bears to attack",
  ...over,
});

const win = (c: HTMLElement) => c.querySelector<HTMLElement>(".gs-bubble")!;
const titleOf = (c: HTMLElement) => win(c).querySelector(".gs-win-title")!.textContent ?? "";
const fromOf = (c: HTMLElement) => win(c).querySelector(".gs-win-from")!.textContent ?? "";
const cancelOf = (c: HTMLElement) => c.querySelector<HTMLButtonElement>(".gs-act-cancel")!;
const slotOf = (c: HTMLElement, id: string) =>
  c.querySelector<HTMLElement>(`[data-object-id="${id}"]`)!.closest<HTMLElement>(".bf-slot")!;

describe("F-0203-F · Propaganda's tax names Propaganda; the coins go with the Bears", () => {
  it("from-line, picture, title, line and the escape button", () => {
    const c = open();
    send({ battlefield: [bears, ...forests, propaganda] });
    ask({
      prompt: "Propaganda: pay it, or pass and Grizzly Bears doesn't attack.",
      owing: "{2}",
      about: taxAbout(),
      options: tapOptions,
    });
    expect(fromOf(c)).toBe("Propaganda");
    expect(titleOf(c)).toContain("for Grizzly Bears to Attack");
    expect(titleOf(c)).not.toContain("'s ability");
    expect(win(c).textContent).toContain(
      "Propaganda: pay it, or pass and Grizzly Bears doesn't attack.",
    );
    // The small corner picture is Propaganda's.
    const picture = win(c).querySelector(".gs-win-picture");
    expect(picture?.textContent).toContain("Propaganda");
    const cancel = cancelOf(c);
    // Spec 0255: the button's two lines; the creature is named in its note.
    expect(cancel.querySelector(".gs-act-word")?.textContent).toBe("Don't Attack");
    expect(cancel.querySelector(".gs-act-sub")?.textContent).toBe("Nothing is spent (Esc)");
    expect(cancel.dataset["hoverNote"]).toBe("Don't attack with Grizzly Bears");
    expect(cancel.dataset["hoverNoteLine"]).toBe("Nothing is spent. (Esc)");
    fireEvent.click(cancel);
    expect(socket.answers).toEqual([null]);
  });

  it("the coins at the Bears' foot, no ABILITY card, Propaganda lit in their colour", () => {
    const c = open();
    send({ battlefield: [bears, ...forests, propaganda] });
    ask({ prompt: "x", owing: "{2}", about: taxAbout(), options: tapOptions });
    const foot = c.querySelector<HTMLElement>('.bf-owe-foot[data-pay-for="card:5"]');
    expect(foot).not.toBeNull();
    expect(foot!.querySelectorAll(".bf-owe-pip")).toHaveLength(2);
    expect(c.querySelector(".bf-stack-paying")).toBeNull();
    expect(c.querySelector(".bf-pay-ability")).toBeNull();
    expect(slotOf(c, "card:7").querySelector(".bf-lifted-theirs")).not.toBeNull();
    expect(slotOf(c, "card:5").querySelector(".bf-lifted")).toBeNull();
  });
});

describe("F-0203-G · the block form, and two taxes at once", () => {
  it("War Cadence: Pay {2} for Wall of Wood to block; Don't block with Wall of Wood", () => {
    const c = open();
    send({ battlefield: [wall, ...forests, cadence], activeSeat: 2 });
    ask({
      prompt: "War Cadence: pay it, or pass and Wall of Wood doesn't block.",
      owing: "{2}",
      about: taxAbout({
        name: "War Cadence",
        tax: "block",
        creature: "Wall of Wood",
        card: "card:6",
        seen: "card:6",
        source: "card:9",
        sources: "card:9",
        pay: "for Wall of Wood to block",
      }),
      options: tapOptions,
    });
    expect(fromOf(c)).toBe("War Cadence");
    expect(titleOf(c)).toContain("for Wall of Wood to Block");
    expect(win(c).textContent).toContain(
      "War Cadence: pay it, or pass and Wall of Wood doesn't block.",
    );
    expect(cancelOf(c).querySelector(".gs-act-word")?.textContent).toBe("Don't Block");
    expect(cancelOf(c).dataset["hoverNote"]).toBe("Don't block with Wall of Wood");
    expect(c.querySelector('.bf-owe-foot[data-pay-for="card:6"]')).not.toBeNull();
  });

  it("Propaganda and Ghostly Prison: both named, the first's picture, both lit", () => {
    const c = open();
    send({ battlefield: [bears, ...forests, propaganda, prison] });
    ask({
      prompt: "Propaganda and Ghostly Prison: pay it, or pass and Grizzly Bears doesn't attack.",
      owing: "{4}",
      about: taxAbout({
        name: "Propaganda and Ghostly Prison",
        sources: "card:7\ncard:8",
      }),
      options: tapOptions,
    });
    expect(fromOf(c)).toBe("Propaganda and Ghostly Prison");
    expect(win(c).querySelector(".gs-win-picture")?.textContent).toContain("Propaganda");
    expect(win(c).querySelector(".gs-win-picture")?.textContent).not.toContain("Ghostly Prison");
    expect(slotOf(c, "card:7").querySelector(".bf-lifted-theirs")).not.toBeNull();
    expect(slotOf(c, "card:8").querySelector(".bf-lifted-theirs")).not.toBeNull();
    expect(c.querySelectorAll('.bf-owe-foot[data-pay-for="card:5"] .bf-owe-pip')).toHaveLength(4);
  });
});

describe("F-0203-H · paying for Make Disappear's unless", () => {
  const growth = {
    id: "stack:11",
    kind: "spell",
    source: "card:20",
    controller: 1,
    name: "Giant Growth",
    description: "",
    targets: [{ object: "card:5" }],
  };
  const disappear = {
    id: "stack:12",
    kind: "spell",
    source: "card:21",
    controller: 2,
    name: "Make Disappear",
    description: "",
    targets: [{ object: "stack:11" }],
  };
  it("the question, the sentence, Don't pay and what happens, no corner picture", () => {
    const c = open();
    // Alice holds a Make Disappear of her own: still no corner picture (it is not the one asking).
    const mine = card("card:30", 1, "Make Disappear", { kind: "instant", types: "Instant" });
    send({
      phase: "MAIN1",
      battlefield: [bears, ...forests],
      hand: [mine],
      stack: [disappear, growth],
    });
    ask({
      prompt: "Make Disappear: counter Giant Growth unless its controller pays {2}.",
      owing: "{2}",
      resolving: "stack:12",
      about: {
        name: "Make Disappear",
        kind: "spell",
        from: "hand",
        cancel: "decline",
        unless: "Giant Growth",
        decline: "Giant Growth is countered.",
      },
      options: tapOptions,
    });
    expect(fromOf(c)).toBe("Make Disappear");
    expect(titleOf(c)).toMatch(/^Pay .*for Giant Growth\?$/);
    expect(win(c).textContent).toContain(
      "Make Disappear: counter Giant Growth unless its controller pays",
    );
    expect(win(c).querySelector(".gs-win-picture")).toBeNull();
    const cancel = cancelOf(c);
    expect(cancel.querySelector(".gs-act-word")?.textContent).toBe("Don't Pay");
    expect(cancel.dataset["hoverNoteLine"]).toBe("Giant Growth is countered. (Esc)");
    // The coins stay on the asking stack card; none at a creature's foot.
    expect(c.querySelector(".bf-owe-foot")).toBeNull();
    expect(slotOf(c, "stack:12").querySelector(".bf-owe-pips")).not.toBeNull();
  });
});

describe("F-0203-I · the words", () => {
  const about = (over: Partial<DecisionAbout>): DecisionAbout => ({
    name: "Propaganda",
    kind: "tax",
    from: null,
    copy: null,
    copies: null,
    ...over,
  });
  const decision = (a: DecisionAbout, owing = "{2}") =>
    ({ kind: "applyManaToCost", owing, about: a, options: [] }) as unknown as Decision;

  it("a tax: attack and block, and what was tapped untaps", () => {
    expect(cancelWords(about({ tax: "attack", creature: "Grizzly Bears" }))).toEqual({
      word: "Don't attack with",
      of: "Grizzly Bears",
      sub: "Nothing is spent.",
      act: { word: "Don't attack", sub: "Nothing is spent (Esc)" },
    });
    expect(cancelWords(about({ tax: "block", creature: "Wall of Wood" }))).toEqual({
      word: "Don't block with",
      of: "Wall of Wood",
      sub: "Nothing is spent.",
      act: { word: "Don't block", sub: "Nothing is spent (Esc)" },
    });
    expect(cancelWords(about({ tax: "block", creature: "Wall of Wood", untap: true })).sub).toBe(
      "What you tapped untaps.",
    );
    expect(payTitle(decision(about({ pay: "for Wall of Wood to block" })))).toBe(
      "Pay {2} for Wall of Wood to block",
    );
  });

  it("an unless: Don't pay, what happens, and the title as a question", () => {
    const unless = about({
      name: "Make Disappear",
      kind: "spell",
      cancel: "decline",
      unless: "Giant Growth",
      decline: "Giant Growth is countered.",
    });
    expect(cancelWords(unless)).toEqual({
      word: "Don't pay",
      sub: "Giant Growth is countered.",
      act: { word: "Don't pay", sub: "Decline it (Esc)" },
    });
    expect(cancelWords({ ...unless, untap: true }).sub).toBe(
      "Giant Growth is countered. What you tapped untaps.",
    );
    expect(payTitle(decision(unless))).toBe("Pay {2} for Giant Growth?");
    const study = about({
      name: "Rhystic Study",
      kind: "trigger",
      cancel: "decline",
      decline: "Rhystic Study: Bob draws a card.",
    });
    expect(payTitle(decision(study, "{1}"))).toBe("Pay {1}?");
    expect(cancelWords(study)).toEqual({
      word: "Don't pay",
      sub: "Rhystic Study: Bob draws a card.",
      act: { word: "Don't pay", sub: "Decline it (Esc)" },
    });
    // Never the old words for backing out of your own spell.
    expect(cancelWords(unless).sub).not.toContain("goes back to your hand");
  });
});
