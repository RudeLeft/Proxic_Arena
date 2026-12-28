// @vitest-environment jsdom

// The game screen's minor React risks the hooks study found
// (group c) and the "Yes to all" blink, on the real game screen: its socket
// replaced and handed the server's messages as connectMatch hands them
// (harness as endRefused's). Every commit React makes is recorded
// (a Profiler's onRender runs as each one lands, the page already changed),
// so "for one paint" is checked frame by frame: question A, then question
// B, and B's very first commit shows nothing of A's.

import { act, fireEvent, render } from "@testing-library/react";
import { Profiler } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_LOBBY, type MatchView } from "../../lobby/state";
import type { MatchState } from "../../match/state";
import { arrive, type Arrival } from "../../match/catchUpQueue";
import { endLifeSteps } from "./lifeTicks";

const socket = vi.hoisted(() => ({
  onState: null as null | ((apply: (previous: MatchState) => MatchState) => void),
  answers: [] as (string | null)[],
  searched: [] as string[],
}));
vi.mock("../../match/connection", async (original) => ({
  ...(await original<typeof import("../../match/connection")>()),
  connectMatch: (_url: string, onState: (apply: (previous: MatchState) => MatchState) => void) => {
    socket.onState = onState;
    return {
      answer: (_id: number, actionId: string | null) => socket.answers.push(actionId),
      search: (_id: number, query: string) => socket.searched.push(query),
      concede: () => {},
      endForAway: () => {},
      reportsClosed: () => {},
      caughtUp: () => {},
      close: () => {},
    };
  },
}));
vi.mock("../../shell/LobbyConnection", () => ({
  useLobbyConnection: () => ({
    lobby: { ...EMPTY_LOBBY, players: [{ userId: "u-2", displayName: "Bob" }] },
    setLobby: () => {},
    send: () => {},
  }),
}));

const { GameScreen } = await import("../GameScreen");

beforeEach(() => {
  socket.answers = [];
  socket.searched = [];
  endLifeSteps();
  window.sessionStorage.clear();
  vi.useFakeTimers({
    toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"],
  });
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
      onfinish: null,
      oncancel: null,
      playState: "running",
      currentTime: 0,
      playbackRate: 1,
      effect: { getComputedTiming: () => ({ endTime: 0, iterations: 1 }) },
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
  get: () => 947,
});

const match = {
  matchId: "m-0131",
  status: "RUNNING",
  failureCode: null,
  participants: [
    { seatNumber: 1, userId: "u-1", displayName: "Alice" },
    { seatNumber: 2, userId: "u-2", displayName: "Bob" },
  ],
  outcome: null,
} as unknown as MatchView;

let revision = 0;
function send(state: Record<string, unknown>, how: Arrival = {}) {
  act(() =>
    socket.onState!((previous) => arrive(previous, { type: "MATCH_SNAPSHOT", state }, how)),
  );
}
function message(m: Record<string, unknown>) {
  act(() => socket.onState!((previous) => arrive(previous, m)));
}
function state(over: Record<string, unknown> = {}): Record<string, unknown> {
  revision += 1;
  return {
    stateRevision: revision,
    gameEpoch: 1,
    turn: 5,
    phase: "MAIN1",
    activeSeat: 1,
    seat: 1,
    players: [
      { seat: 1, name: "Alice", life: 20, handCount: 2, libraryCount: 40, graveyardCount: 0 },
      { seat: 2, name: "Bob", life: 20, handCount: 3, libraryCount: 40, graveyardCount: 0 },
    ],
    battlefield: [],
    hand: HAND,
    otherHands: [],
    graveyard: [],
    exile: [],
    stack: [],
    casting: [],
    moves: [],
    ...over,
  };
}
const handCard = (id: string, name: string) => ({
  id,
  seat: 1,
  owner: 1,
  name,
  kind: "instant",
  types: "Instant",
  manaCost: "{R}",
  tapped: false,
  faceDown: false,
  known: true,
});
const HAND = [handCard("card:5", "Lightning Bolt"), handCard("card:6", "Shock")];

let asked = 0;
function ask(kind: string, options: Record<string, unknown>[], over: Record<string, unknown> = {}) {
  asked += 1;
  message({
    type: "DECISION_REQUEST",
    decisionId: asked,
    actedForSeat: 1,
    stateVersion: revision,
    kind,
    options: options.map((o) => ({ objectId: null, label: null, ...o })),
    prompt: "",
    mandatory: false,
    ...over,
  });
  return asked;
}

/** Every commit React made since the last `take()`, as `look` saw the page then. */
let frames: unknown[] = [];
let look: (c: HTMLElement) => unknown = () => null;
function open() {
  frames = [];
  let container: HTMLElement | null = null;
  const view = render(
    <Profiler
      id="screen"
      onRender={() => {
        if (container) frames.push(look(container));
      }}
    >
      <GameScreen match={match} me="u-1" onLeave={() => {}} />
    </Profiler>,
  );
  container = view.container;
  message({ type: "MATCH_HELLO", seat: 1 });
  send(state());
  return view.container;
}
const take = () => frames.splice(0);

describe("a new question is drawn without the last one's list, selection or offer", () => {
  it("List choices opened for question A is not drawn open for question B, not even once", () => {
    const c = open();
    const listButton = () =>
      [...c.querySelectorAll<HTMLButtonElement>("button.gs-list-choices")].find((b) =>
        /^List Choices/.test(b.textContent ?? ""),
      ) ?? null;
    look = () => (listButton() ? String(!!c.querySelector(".gs-win-groups")) : "none");
    const options = [
      { actionId: "a:1", label: "First" },
      { actionId: "a:2", label: "Second" },
      { actionId: "a:3", label: "Third" },
    ];
    ask("chooseSingleEntityForEffect", options, { prompt: "Choose one" });
    fireEvent.click(listButton()!);
    expect(c.querySelector(".gs-win-groups")).toBeTruthy();
    take();
    ask("chooseSingleEntityForEffect", options, { prompt: "Choose another" });
    const seen = take();
    expect(seen.length).toBeGreaterThan(0);
    // Every commit of question B, the first included: the list is closed.
    expect(seen).toEqual(seen.map(() => "false"));
  });
});

describe("Choose Each One on a yes or no", () => {
  it("is not asked again at the next copy", () => {
    const c = open();
    const button = (word: string) =>
      [...c.querySelectorAll<HTMLButtonElement>(".gs-bubble button")].find(
        (b) => b.textContent === word,
      );
    const copies = (n: number) =>
      Array.from({ length: n }, (_, i) => ({
        id: `stack:${10 + i}`,
        source: "card:1",
        name: "Soul Warden",
        owner: 1,
        controller: 1,
        kind: "trigger",
      }));
    const may = () =>
      ask(
        "confirmTrigger",
        [
          { actionId: "yes", label: "Gain life", role: "yes" },
          { actionId: "no", label: "Don't gain life", role: "no" },
        ],
        { prompt: "Gain 1 life?", about: { name: "Soul Warden", kind: "trigger" } },
      );
    send(state({ stack: copies(3).reverse() }));
    may();
    fireEvent.click(button("Choose Each One")!);
    fireEvent.click(button("Gain Life")!);
    send(state({ stack: copies(2).reverse() }));
    may();
    expect(button("Choose Each One")).toBeUndefined();
    expect(button("Gain Life")).toBeTruthy();
  });
});

// The owner's choice: the copies window has no tick box, it offers
// "Choose Each One". A new batch's first copy
// is drawn as the one window for all of them from its first frame, never
// with the last batch's "Choose Each One" still chosen.
describe("a new first copy is the window for all of them from its first frame", () => {
  it("Choose each one on one batch's first copy; the next batch's first copy asks for all at once", () => {
    const c = open();
    const eachButton = () =>
      [...c.querySelectorAll<HTMLButtonElement>(".gs-bubble button")].find(
        (b) => b.textContent === "Choose Each One",
      ) ?? null;
    look = () => (eachButton() ? "all" : "each");
    const goblin = (n: number) =>
      Array.from({ length: n }, (_, i) => ({
        id: `stack:${10 + i}`,
        source: "card:1",
        name: "Goblin Arsonist",
        owner: 1,
        controller: 1,
        kind: "trigger",
      }));
    send(state({ stack: goblin(3) }));
    const targets = [
      { actionId: "t:1", objectId: "player:2" },
      { actionId: "t:2", objectId: "player:1" },
    ];
    const first = (batch: string) =>
      ask("chooseTargetsFor", targets, {
        prompt: "Goblin Arsonist deals 1 damage to any target.",
        about: { name: "Goblin Arsonist", kind: "trigger", copy: "1", copies: "3", batch },
      });
    first("a");
    expect(c.querySelector(".gs-bubble input[type=checkbox]")).toBeNull();
    expect(eachButton()).not.toBeNull();
    fireEvent.click(eachButton()!);
    expect(eachButton()).toBeNull();
    take();
    // The game takes the question back (priority moved) and asks a new batch's first copy.
    first("b");
    const seen = take();
    expect(seen.length).toBeGreaterThan(0);
    expect(seen).toEqual(seen.map(() => "all"));
  });
});

describe("a new name question is drawn without the last one's look-up", () => {
  it("Naming Grizzly Bears… on question A is never drawn on question B", () => {
    const c = open();
    const bears = {
      id: "card:7",
      seat: 1,
      owner: 1,
      name: "Grizzly Bears",
      kind: "creature",
      types: "Creature — Bear",
      power: 2,
      toughness: 2,
      tapped: false,
      faceDown: false,
      known: true,
    };
    send(state({ battlefield: [bears] }));
    look = (el) => /Naming /.test(el.textContent ?? "");
    const name = (says: string) =>
      ask("chooseCardName", [], {
        prompt: says,
        searchable: true,
        arrange: { name: { title: "Name a card", says, objects: ["card:7"] } },
      });
    name("Choose a card name");
    const card = [...c.querySelectorAll<HTMLElement>(".bf-cards button")].find((el) =>
      /Grizzly Bears/.test(el.textContent ?? ""),
    );
    expect(card).toBeTruthy();
    fireEvent.click(card!);
    expect(socket.searched).toEqual(["Grizzly Bears"]);
    expect(c.textContent).toContain("Naming Grizzly Bears");
    take();
    name("Choose another card name");
    const seen = take();
    expect(seen.length).toBeGreaterThan(0);
    expect(seen).toEqual(seen.map(() => false));
  });
});

describe("the discard's picks never outlast it by a paint", () => {
  it("a picked card is not drawn picked once the discard question is gone", () => {
    const c = open();
    const picked = () => c.querySelectorAll('[data-zone="viewer:hand"][data-picked="true"]').length;
    look = () => picked();
    ask(
      "chooseCardsToDiscardToMaximumHandSize",
      HAND.map((h) => ({ actionId: `d:${h.id}`, objectId: h.id, label: h.name })),
      { prompt: "Discard a card", arrange: { min: 1, max: 1 } },
    );
    const bolt = c.querySelector<HTMLElement>('[data-zone="viewer:hand"]')!;
    fireEvent.click(bolt);
    expect(picked()).toBe(1);
    take();
    message({ type: "DECISION_CLEARED" });
    const seen = take();
    expect(seen.length).toBeGreaterThan(0);
    expect(seen).toEqual(seen.map(() => 0));
  });
});

describe("after Yes to all, no copy's yes window is drawn, not even for a frame", () => {
  it("three Boggart Shenanigans copies: one click; the page answers two; no window for them", () => {
    const c = open();
    const boggartWindows = () =>
      [...c.querySelectorAll(".gs-bubble")].filter((b) =>
        (b.querySelector(".gs-win-from")?.textContent ?? "").startsWith("Boggart Shenanigans"),
      ).length;
    look = () => boggartWindows();
    const copies = (n: number) =>
      Array.from({ length: n }, (_, i) => ({
        id: `stack:${20 + i}`,
        source: "card:1",
        name: "Boggart Shenanigans",
        owner: 1,
        controller: 1,
        kind: "trigger",
      }));
    const confirm = () =>
      ask(
        "confirmTrigger",
        [
          { actionId: "yes", label: "Yes", role: "yes" },
          { actionId: "no", label: "No", role: "no" },
        ],
        {
          prompt: "Use Boggart Shenanigans's triggered ability?",
          about: { name: "Boggart Shenanigans", kind: "trigger" },
        },
      );
    send(state({ stack: copies(3) }));
    const one = confirm();
    const all = [...c.querySelectorAll<HTMLButtonElement>(".gs-bubble button")].find(
      (b) => b.textContent === "Yes to All 3",
    );
    expect(all).toBeTruthy();
    fireEvent.click(all!);
    expect(socket.answers).toEqual(["yes"]);
    message({ type: "DECISION_ACCEPTED", decisionId: one });
    take();
    // The other two copies: the page answers each itself.
    for (const left of [2, 1]) {
      send(state({ stack: copies(left + 1) }));
      const id = confirm();
      const seen = take();
      expect(seen.length).toBeGreaterThan(0);
      expect(seen, `copy with ${left} left: a yes window was drawn`).toEqual(seen.map(() => 0));
      message({ type: "DECISION_ACCEPTED", decisionId: id });
    }
    expect(socket.answers).toEqual(["yes", "yes", "yes"]);
    // The next question is the player's own again.
    send(state({ stack: copies(1) }));
    confirm();
    expect(boggartWindows()).toBe(1);
  });
});

describe("a spell held on screen is not drawn once the table catches up", () => {
  it("Bob's spell held for a look; a stall's late boards start a catch-up: the held board is never drawn after", () => {
    const c = open();
    look = (el) => el.querySelector("[data-drawn]")?.getAttribute("data-drawn") ?? "none";
    const spell = {
      id: "stack:40",
      source: "card:41",
      name: "Lightning Bolt",
      owner: 2,
      controller: 2,
      manaCost: "{R}",
      kind: "spell",
      targets: [{ player: 1 }],
    };
    const held = state({ activeSeat: 2, stack: [spell] });
    send(held);
    const heldAt = `1.${held["stateRevision"] as number}`;
    expect(look(c)).toBe(heldAt);
    // The spell resolves; the board that says so waits while the spell is held.
    send(state({ activeSeat: 2 }));
    expect(look(c)).toBe(heldAt);
    take();
    // A stall: the next board arrives late, and the table catches up.
    send(state({ activeSeat: 2, turn: 6 }), { late: true });
    const seen = take();
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.filter((drawn) => drawn === heldAt)).toEqual([]);
  });
});

describe("reading a spell on the stack that then resolves", () => {
  it("the next response window counts down again", () => {
    const c = open();
    const spell = (id: string, name: string) => ({
      id,
      source: null,
      name,
      controller: 2,
      kind: "trigger",
      targets: [],
    });
    send(state({ activeSeat: 2, stack: [spell("stack:1", "Soul Warden")] }));
    const top = c.querySelector<HTMLElement>('[data-object-id="stack:1"]')!;
    fireEvent.contextMenu(top);
    expect(c.querySelector(".gs-inspect, [data-stack-inspect]")).not.toBeNull();
    send(state({ activeSeat: 2, stack: [spell("stack:2", "Essence Warden")] }));
    act(() => void vi.advanceTimersByTime(3000));
    ask("chooseSpellAbilityToPlay", [], { window: true });
    act(() => void vi.advanceTimersByTime(20000));
    expect(socket.answers).toEqual([null]);
  });
});
