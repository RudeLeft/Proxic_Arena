// @vitest-environment jsdom

// The owner's choice: the choosing
// look and the click / Done rules on the real game screen (its socket
// replaced, handed the boards and questions the worker sends; TEST-003;
// harness as outcomesScreen's).
//
// chosen targets and picks wear the gold gem, numbered in the order
//           chosen, on battlefield cards and life totals; no TARGET word tag.
// "N of M" in the window.
// one pick: the click answers; several: the gold Done with the
//           count sends the game's Done; a click on a picked card takes it back.
// one "no": a may trigger's decline only; a spell's Cancel on the
//           act button; a trigger that must happen has neither.
// no question (the waiting player's screen): no gem anywhere.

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
  matchId: "m-175",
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
const lifeGem = (c: HTMLElement, seat: number) =>
  c.querySelector(`.gs-life[data-object-id="player:${seat}"] .bf-gem`)?.textContent ?? null;
const cardOf = (c: HTMLElement, id: string) =>
  c.querySelector<HTMLElement>(`button.bf-card[data-object-id="${id}"]`)!;

describe('targets: the gold gem, "2 of 2", and Done at the count', () => {
  it("Electrolyze's 2 targets, chosen: a gem each in the order chosen, then Done sends the game's Done", () => {
    const c = open();
    send(board());
    ask({
      prompt: "Electrolyze deals 2 damage divided as you choose among one or two targets.",
      about: { name: "Electrolyze", kind: "spell", from: "hand" },
      arrange: {
        targets: {
          chosen: ["card:60", "player:2"],
          enough: true,
          more: 0,
          cancel: "target:cancel",
        },
      },
      options: [
        { actionId: "picks:done", label: "Done", objectId: null },
        { actionId: "target:cancel", label: "Cancel", objectId: null },
      ],
    });
    expect(gemOn(c, "card:60")).toBe("1");
    expect(c.querySelectorAll(".bf-gem[data-gem]").length).toBe(2);
    expect(lifeGem(c, 2)).toBe("2");
    // The gem stands for the pick: no TARGET word tag on the card or the life.
    expect(c.querySelector(".gs-life-target")).toBeNull();
    expect(cardOf(c, "card:60").className).toContain("bf-gem-chosen");
    // "2 of 2" in the window; Done is not listed as a choice.
    expect(c.querySelector(".gs-pick-count")?.textContent).toBe("2 of 2");
    expect(c.querySelectorAll(".gs-bubble li button").length).toBe(0);
    const done = c.querySelector<HTMLButtonElement>(".gs-bubble .gs-targets-done")!;
    expect(done.textContent).toBe("Done with 2 Targets");
    fireEvent.click(done);
    expect(socket.answers).toEqual(["picks:done"]);
  });

  it("crewing: the title names it, the power is counted, and a creature answers with no Done", () => {
    const c = open();
    send(board());
    ask({
      kind: "CostTapType",
      prompt: "Tap creatures with 3 power in all.",
      about: { name: "Heart of Kiran", kind: "ability", keyword: "Crew" },
      picking: { word: "TAP", tone: "tap", lean: true, picked: [], power: 1, powerNeeded: 3 },
      options: [{ actionId: "cost:card:60", label: "Hill Giant", objectId: "card:60" }],
    });
    const win = c.querySelector(".gs-bubble")!;
    expect(win.querySelector(".gs-question-title")?.textContent).toBe("Crew Heart of Kiran");
    expect(win.textContent).toContain("Tap creatures with 3 power in all.");
    expect(win.querySelector(".gs-pick-count")?.textContent).toBe("1 of 3 power");
    expect(win.querySelector(".gs-targets-done")).toBeNull();
    expect(win.textContent).not.toContain("part of paying");
    fireEvent.click(cardOf(c, "card:60"));
    expect(socket.answers).toEqual(["cost:card:60"]);
  });

  it("one target needed (Shock): no Done, no count, and the click on the card answers", () => {
    const c = open();
    send(board());
    ask({
      prompt: "Shock deals 2 damage to any target.",
      about: { name: "Shock", kind: "spell", from: "hand" },
      arrange: { targets: { chosen: [], enough: false, more: 1, cancel: "target:cancel" } },
      options: [
        { actionId: "target:card:60", label: "Hill Giant", objectId: "card:60" },
        { actionId: "target:cancel", label: "Cancel", objectId: null },
      ],
    });
    expect(c.querySelector(".gs-targets-done")).toBeNull();
    expect(c.querySelector(".gs-pick-count")).toBeNull();
    expect(c.querySelector(".bf-gem")).toBeNull();
    fireEvent.click(cardOf(c, "card:60"));
    expect(socket.answers).toEqual(["target:card:60"]);
  });
});

describe("identical tokens in one pile", () => {
  const twins = [70, 71, 72].map((n) =>
    card(`card:${n}`, 2, "Saproling", { power: 1, toughness: 1, token: true }),
  );
  const twoOf = (chosen: string[]) => ({
    prompt: "Electrolyze deals 2 damage divided as you choose among one or two targets.",
    about: { name: "Electrolyze", kind: "spell", from: "hand" },
    arrange: {
      targets: {
        chosen,
        back: chosen.map((id) => `untarget:${id}`),
        enough: chosen.length > 0,
        more: 2 - chosen.length,
        cancel: "target:cancel",
      },
    },
    options: [
      ...twins
        .filter((t) => !chosen.includes(t.id))
        .map((t) => ({ actionId: `target:${t.id}`, label: "Saproling", objectId: t.id })),
      { actionId: "target:cancel", label: "Cancel", objectId: null },
    ],
  });
  const drawn = (c: HTMLElement) => [
    ...c.querySelectorAll<HTMLElement>('button.bf-card[data-object-id^="card:7"]'),
  ];

  it("a chosen one stands apart, so the next click on the pile chooses another", () => {
    const c = open();
    send(state({ battlefield: twins }));
    ask(twoOf([]));
    expect(drawn(c)).toHaveLength(1);
    fireEvent.click(drawn(c)[0]!);
    expect(socket.answers).toHaveLength(1);
    const first = socket.answers[0]!.slice("target:".length);
    ask({ decisionId: 22, ...twoOf([first]) });
    expect(drawn(c)).toHaveLength(2);
    fireEvent.click(drawn(c).find((one) => one.dataset["objectId"] !== first)!);
    expect(socket.answers[1]).toMatch(/^target:card:7/);
    expect(socket.answers[1]).not.toBe(`target:${first}`);
    // The chosen one still takes its own choice back.
    ask({ decisionId: 23, ...twoOf([first]) });
    fireEvent.click(cardOf(c, first));
    expect(socket.answers[2]).toBe(`untarget:${first}`);
  });
});

describe("a cost picked card by card: gems, the count, take-back and Done", () => {
  const sac = (picked: string[], options: Record<string, unknown>[]) => ({
    kind: "CostSacrifice",
    prompt: "Goblin Bombardment: sacrifice 2 creatures to pay its cost. (2 of 2)",
    about: { name: "Goblin Bombardment", kind: "ability" },
    picking: {
      word: "SACRIFICE",
      tone: "sacrifice",
      picked: picked.map((objectId) => ({
        objectId,
        actionId: `unpick:${objectId}`,
        label: objectId,
      })),
      least: 2,
      most: 2,
    },
    options,
  });

  it('one picked of 2: its gem and "1 of 2"; a second click on it takes it back', () => {
    const c = open();
    send(board());
    ask(
      sac(["card:61"], [{ actionId: "cost:card:62", label: "Grizzly Bears", objectId: "card:62" }]),
    );
    expect(gemOn(c, "card:61")).toBe("1");
    expect(gemOn(c, "card:62")).toBeNull();
    expect(c.querySelector(".gs-pick-count")?.textContent).toBe("1 of 2");
    // Before the count a cost has no Done: its pass backs out (the act button's Cancel).
    expect(c.querySelector(".gs-targets-done")).toBeNull();
    fireEvent.click(cardOf(c, "card:61"));
    expect(socket.answers).toEqual(["unpick:card:61"]);
  });

  it("both picked: never paid by itself -- Done with 2 cards sends cost:done", () => {
    const c = open();
    send(board());
    ask(sac(["card:61", "card:62"], [{ actionId: "cost:done", label: "Done", objectId: null }]));
    expect(gemOn(c, "card:61")).toBe("1");
    expect(gemOn(c, "card:62")).toBe("2");
    expect(c.querySelector(".gs-pick-count")?.textContent).toBe("2 of 2");
    const done = c.querySelector<HTMLButtonElement>(".gs-targets-done")!;
    expect(done.textContent).toBe("Done with 2 Cards");
    fireEvent.click(done);
    expect(socket.answers).toEqual(["cost:done"]);
  });
});

describe('one "no", and Cancel only where the rules allow it', () => {
  const options = (cancel: boolean) => [
    { actionId: "target:player:2", label: "Bob", objectId: "player:2" },
    ...(cancel ? [{ actionId: "target:cancel", label: "Cancel", objectId: null }] : []),
  ];

  it("a may trigger (Boggart Shenanigans): its decline in the window, no act-button Cancel", () => {
    const c = open();
    send(board());
    ask({
      prompt:
        "Boggart Shenanigans: Boggart Shenanigans may deal 1 damage to target player or planeswalker.",
      about: { name: "Boggart Shenanigans", kind: "trigger" },
      arrange: {
        targets: { chosen: [], enough: false, more: 1, cancel: "target:cancel", may: true },
      },
      options: options(true),
    });
    const decline = c.querySelector<HTMLButtonElement>(".gs-win-decline");
    expect(decline?.textContent).toBe("Don't Deal Damage");
    expect(c.querySelector(".gs-act-cancel")).toBeNull();
    expect(c.querySelector(".gs-targets-done")).toBeNull();
    fireEvent.click(decline!);
    expect(socket.answers).toEqual(["target:cancel"]);
  });

  it("a trigger that must happen (Flametongue Kavu): no decline and no Cancel", () => {
    const c = open();
    send(board());
    ask({
      prompt:
        "Flametongue Kavu: When Flametongue Kavu enters, it deals 4 damage to target creature.",
      about: { name: "Flametongue Kavu", kind: "trigger" },
      mandatory: true,
      arrange: { targets: { chosen: [], enough: false, more: 1 } },
      options: [{ actionId: "target:card:60", label: "Hill Giant", objectId: "card:60" }],
    });
    expect(c.querySelector(".gs-bubble")).toBeTruthy();
    expect(c.querySelector(".gs-win-decline")).toBeNull();
    expect(c.querySelector(".gs-act-cancel")).toBeNull();
  });

  it("a spell you started (Shock): Cancel on the act button, no decline", () => {
    const c = open();
    send(board());
    ask({
      prompt: "Shock deals 2 damage to any target.",
      about: { name: "Shock", kind: "spell", from: "hand" },
      arrange: { targets: { chosen: [], enough: false, more: 1, cancel: "target:cancel" } },
      options: options(true),
    });
    // The card is named in the act button's note.
    expect(c.querySelector<HTMLElement>(".gs-act-cancel")?.dataset["hoverNote"]).toBe(
      "Cancel Shock",
    );
    expect(c.querySelector(".gs-win-decline")).toBeNull();
  });
});

describe("the waiting player: no unfinished picks", () => {
  it("the question taken away before Done: its gems go with it", () => {
    const c = open();
    send(board());
    ask({
      prompt: "Electrolyze deals 2 damage divided as you choose among one or two targets.",
      about: { name: "Electrolyze", kind: "spell", from: "hand" },
      arrange: { targets: { chosen: ["card:60"], enough: true, more: 1, cancel: "target:cancel" } },
      options: [
        { actionId: "target:player:2", label: "Pat", objectId: "player:2" },
        { actionId: "picks:done", label: "Done", objectId: null },
        { actionId: "target:cancel", label: "Cancel", objectId: null },
      ],
    });
    expect(gemOn(c, "card:60")).toBe("1");
    act(() => socket.onState!((previous) => reduceMatch(previous, { type: "DECISION_CLEARED" })));
    expect(c.querySelectorAll(".bf-gem")).toHaveLength(0);
  });
});
