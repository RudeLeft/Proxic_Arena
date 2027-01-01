// @vitest-environment jsdom

// The owner's choice: how choosing answers a click and a key, on the
// real game screen (its socket replaced, handed the questions the worker
// sends; harness as choosingLook's).
//
// - a wrong click: the card shakes, then the game's reason at it; the
//   picks so far are kept and nothing is answered.
// - a chosen target clicked again sends its take-back.
// - Enter presses the window's gold button, Esc its decline or the
//   act button's Cancel; no number keys.
// - a "may" asked once, as it resolves, named for the effect.
// - attackers selected wear the gem, keeping combat's own ring.

import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_LOBBY, type MatchView } from "../../lobby/state";
import { reduceMatch, type MatchState } from "../../match/state";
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
  matchId: "m-176",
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
function ask(question: Record<string, unknown>) {
  act(() =>
    socket.onState!((previous) =>
      reduceMatch(previous, {
        type: "DECISION_REQUEST",
        decisionId: 21,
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

const giant = card("card:60", 2, "Hill Giant", { power: 3, toughness: 3 });
const goblin = card("card:61", 1, "Raging Goblin", { power: 1, toughness: 1 });
const bears = card("card:62", 1, "Grizzly Bears");
const board = () => state({ battlefield: [giant, goblin, bears] });
const gemOn = (c: HTMLElement, id: string) =>
  c.querySelector<HTMLElement>(`[data-object-id="${id}"]`)?.getAttribute("data-gem") ?? null;
const cardOf = (c: HTMLElement, id: string) =>
  c.querySelector<HTMLElement>(`button.bf-card[data-object-id="${id}"]`)!;

const electrolyze = (chosen: string[], options: Record<string, unknown>[]) => ({
  prompt: "Electrolyze deals 2 damage divided as you choose among one or two targets.",
  about: { name: "Electrolyze", kind: "spell", from: "hand" },
  arrange: {
    targets: {
      chosen,
      back: chosen.map((id) => `unpick:${id}`),
      enough: chosen.length > 0,
      more: 2 - chosen.length,
      cancel: "target:cancel",
    },
  },
  options,
});
const hexproof = "Hexproof: your spells and abilities can't target it.";

describe("a wrong click shakes, then says why", () => {
  it("a card the target can't be: a shake and the game's reason; the pick so far kept", () => {
    const c = open();
    send(board());
    ask({
      ...electrolyze(
        ["card:60"],
        [
          { actionId: "target:player:2", label: "Bob", objectId: "player:2" },
          { actionId: "target:cancel", label: "Cancel", objectId: null },
        ],
      ),
      unavailable: { "card:61": hexproof },
    });
    fireEvent.click(cardOf(c, "card:61"));
    expect(socket.answers).toEqual([]);
    expect(cardOf(c, "card:61").className).toContain("bf-shake-1");
    expect(c.querySelector("[data-wrong-note] b")?.textContent).toBe("Hexproof");
    expect(c.querySelector("[data-wrong-note] b + span")?.textContent).toBe(
      "Your spells and abilities can't target it.",
    );
    // The pick so far is kept.
    expect(gemOn(c, "card:60")).toBe("1");
    // Again: it shakes again (the other name of the same shake).
    fireEvent.click(cardOf(c, "card:61"));
    expect(cardOf(c, "card:61").className).toContain("bf-shake-0");
    expect(cardOf(c, "card:61").className).not.toContain("bf-shake-1");
    // About three seconds, then the note goes.
    act(() => {
      vi.advanceTimersByTime(3700);
    });
    expect(c.querySelector("[data-wrong-note]")).toBeNull();
  });

  it("no reason from the game: your own move's words, still a shake", () => {
    const c = open();
    send(board());
    ask(
      electrolyze([], [{ actionId: "target:card:60", label: "Hill Giant", objectId: "card:60" }]),
    );
    fireEvent.click(cardOf(c, "card:62"));
    expect(socket.answers).toEqual([]);
    expect(cardOf(c, "card:62").className).toContain("bf-shake-1");
    expect(c.querySelector("[data-wrong-note]")?.textContent).toBe(
      "This card can't do anything right now",
    );
  });

  it("on your move a click still only selects: no shake", () => {
    const c = open();
    send(board());
    ask({ kind: "chooseSpellAbilityToPlay", prompt: null, options: [] });
    fireEvent.click(cardOf(c, "card:62"));
    expect(cardOf(c, "card:62").className).not.toContain("bf-shake");
    expect(c.querySelector("[data-wrong-note]")).toBeNull();
  });
});

describe("a chosen target clicked again is taken back", () => {
  it("Hill Giant chosen for Electrolyze: a second click sends its take-back", () => {
    const c = open();
    send(board());
    ask(
      electrolyze(
        ["card:60"],
        [
          { actionId: "target:player:2", label: "Bob", objectId: "player:2" },
          { actionId: "target:cancel", label: "Cancel", objectId: null },
        ],
      ),
    );
    expect(gemOn(c, "card:60")).toBe("1");
    fireEvent.click(cardOf(c, "card:60"));
    expect(socket.answers).toEqual(["unpick:card:60"]);
  });
});

describe("Enter and Esc, no number keys", () => {
  it("Enter presses the lit gold Done; a number key does nothing", () => {
    open();
    send(board());
    ask(
      electrolyze(
        ["card:60", "player:2"],
        [
          { actionId: "picks:done", label: "Done", objectId: null },
          { actionId: "target:cancel", label: "Cancel", objectId: null },
        ],
      ),
    );
    fireEvent.keyDown(document.body, { key: "1", code: "Digit1" });
    expect(socket.answers).toEqual([]);
    fireEvent.keyDown(document.body, { key: "Enter", code: "Enter" });
    expect(socket.answers).toEqual(["picks:done"]);
  });

  it("a card just clicked keeps focus: Enter still presses Done, never the card again", () => {
    const c = open();
    send(board());
    ask(
      electrolyze(
        ["card:60", "player:2"],
        [
          { actionId: "picks:done", label: "Done", objectId: null },
          { actionId: "target:cancel", label: "Cancel", objectId: null },
        ],
      ),
    );
    const giantCard = cardOf(c, "card:60");
    giantCard.focus();
    fireEvent.keyDown(giantCard, { key: "Enter", code: "Enter" });
    expect(socket.answers).toEqual(["picks:done"]);
  });

  it("Esc backs out of a spell you started (its Cancel), and does nothing on a trigger that must happen", () => {
    open();
    send(board());
    ask(
      electrolyze(
        [],
        [
          { actionId: "target:card:60", label: "Hill Giant", objectId: "card:60" },
          { actionId: "target:cancel", label: "Cancel", objectId: null },
        ],
      ),
    );
    fireEvent.keyDown(document.body, { key: "Escape", code: "Escape" });
    expect(socket.answers).toEqual(["target:cancel"]);
  });

  it("a trigger that must happen: Esc and Enter do nothing", () => {
    open();
    send(board());
    ask({
      prompt:
        "Flametongue Kavu: When Flametongue Kavu enters, it deals 4 damage to target creature.",
      about: { name: "Flametongue Kavu", kind: "trigger" },
      mandatory: true,
      arrange: { targets: { chosen: [], enough: false, more: 1 } },
      options: [{ actionId: "target:card:60", label: "Hill Giant", objectId: "card:60" }],
    });
    fireEvent.keyDown(document.body, { key: "Escape", code: "Escape" });
    fireEvent.keyDown(document.body, { key: "Enter", code: "Enter" });
    expect(socket.answers).toEqual([]);
  });
});

describe('Esc presses every window\'s "no"', () => {
  const escape = () => fireEvent.keyDown(document.body, { key: "Escape", code: "Escape" });
  const said = (c: HTMLElement) =>
    [...c.querySelectorAll(".gs-win .gs-win-btn")].map((b) => b.textContent);
  const cost = {
    kind: "chooseOptionalCosts",
    prompt: "Choose optional costs",
    about: { name: "Archon's Glory", kind: "spell", from: "hand" },
    options: [{ actionId: "cost:0", label: "Bargain" }],
  };

  it("an optional cost's No: the spell is cast without it", () => {
    const c = open();
    send(board());
    ask(cost);
    expect(said(c)).toContain("No");
    escape();
    expect(socket.answers).toEqual([null]);
  });

  it("an extra named by its title alone never says the game's general line", () => {
    const c = open();
    send(board());
    ask({
      ...cost,
      prompt: "Pay any optional costs for Archon's Glory?",
      options: [{ actionId: "cost:0", label: "Entwine {2}" }],
    });
    const window = c.querySelector(".gs-win")!;
    expect(window.textContent).toContain("Entwine");
    expect(window.textContent).not.toContain("optional costs");
  });

  it("an extra cost asked by what it does", () => {
    const c = open();
    send(board());
    ask({
      ...cost,
      about: { ...cost.about, title: "Promise a gift?", line: "Your opponent draws a card." },
      options: [{ actionId: "cost:0", label: "Promise it" }],
    });
    const window = c.querySelector(".gs-win")!;
    expect(window.textContent).toContain("Promise a Gift?");
    expect(window.textContent).toContain("Your opponent draws a card.");
    expect(window.textContent).not.toContain("Pay it as you cast");
    expect(window.textContent).toMatch(/Promise it/i);
    expect(said(c)).toContain("No");
  });

  it("a choice titled as a question is refused in words", () => {
    const c = open();
    send(board());
    ask({
      kind: "chooseSingleEntityForEffect",
      prompt: "Discard a card to draw one?",
      options: [{ actionId: "card:9", label: "Forest" }],
    });
    expect(said(c)).toContain("Don't Discard");
    expect(said(c)).not.toContain("Pass");
  });

  it("a window's Pass", () => {
    const c = open();
    send(board());
    ask({ ...cost, kind: "chooseSingleCard", prompt: "Choose a card" });
    expect(said(c)).toContain("Pass");
    escape();
    expect(socket.answers).toEqual([null]);
  });

  it('no "no" in the window: Esc answers nothing', () => {
    open();
    send(board());
    ask({ ...cost, mandatory: true });
    escape();
    expect(socket.answers).toEqual([]);
  });
});

describe('a "may" is asked once, as it resolves, named for the effect', () => {
  it("Boggart Shenanigans resolving: Deal 1 damage / Don't deal 1 damage, Esc declines, Enter deals", () => {
    const c = open();
    send(board());
    ask({
      kind: "confirmTrigger",
      prompt: "Use Boggart Shenanigans's triggered ability?",
      about: {
        name: "Boggart Shenanigans",
        kind: "trigger",
        effect: "Boggart Shenanigans may deal 1 damage to target player or planeswalker.",
      },
      options: [
        { actionId: "confirm:yes", label: "Yes", role: "yes" },
        { actionId: "confirm:no", label: "No", role: "no" },
      ],
    });
    const buttons = [
      ...c.querySelectorAll<HTMLButtonElement>(".gs-bubble .gs-win-actions .gs-win-btn"),
    ].map((b) => b.textContent);
    expect(buttons.filter((b) => b !== "Peek")).toEqual(["Don't Deal 1 Damage", "Deal 1 Damage"]);
    fireEvent.keyDown(document.body, { key: "Escape", code: "Escape" });
    expect(socket.answers).toEqual(["confirm:no"]);
  });

  it('its target step has no "no": the game sends no cancel, so no decline and no Cancel', () => {
    const c = open();
    send(board());
    ask({
      prompt:
        "Boggart Shenanigans: Boggart Shenanigans may deal 1 damage to target player or planeswalker.",
      about: { name: "Boggart Shenanigans", kind: "trigger" },
      mandatory: true,
      arrange: { targets: { chosen: [], enough: false, more: 1, may: true } },
      options: [{ actionId: "target:player:2", label: "Bob", objectId: "player:2" }],
    });
    expect(c.querySelector(".gs-win-decline")).toBeNull();
    expect(c.querySelector(".gs-act-cancel")).toBeNull();
  });
});

describe("attackers selected wear the gem, combat keeps its ring", () => {
  it("two creatures selected to attack: gems 1 and 2, no gold edge, no check seal", () => {
    const c = open();
    send(state({ phase: "COMBAT_DECLARE_ATTACKERS", battlefield: [giant, goblin, bears] }));
    ask({
      kind: "declareAttackers",
      prompt: null,
      options: [
        { actionId: "attacker:card:61", label: "Raging Goblin", objectId: "card:61" },
        { actionId: "attacker:card:62", label: "Grizzly Bears", objectId: "card:62" },
      ],
    });
    fireEvent.click(cardOf(c, "card:62"));
    fireEvent.click(cardOf(c, "card:61"));
    expect(socket.answers).toEqual([]);
    expect(gemOn(c, "card:62")).toBe("1");
    expect(gemOn(c, "card:61")).toBe("2");
    expect(cardOf(c, "card:62").className).toContain("bf-marked");
    expect(cardOf(c, "card:62").className).not.toContain("bf-gem-chosen");
    expect(c.querySelector(".bf-marked-n")).toBeNull();
  });
});
