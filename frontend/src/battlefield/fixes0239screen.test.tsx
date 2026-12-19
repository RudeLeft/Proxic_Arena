// @vitest-environment jsdom

// Spec 0239 (Phase 12 Decision 103) -- game screen bugs found by reading the
// code, on the real game screen over the real connection (connectMatch): only
// the browser's WebSocket is replaced, so a question comes, an answer leaves
// and the line drops exactly as they do in a game (TEST-003).

import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_LOBBY, type MatchView } from "../lobby";

vi.mock("../shell/LobbyConnection", () => ({
  useLobbyConnection: () => ({ lobby: EMPTY_LOBBY, setLobby: () => {}, send: () => {} }),
}));

const { GameScreen } = await import("./GameScreen");

type Message = Record<string, unknown>;

class FakeSocket extends EventTarget {
  static made: FakeSocket[] = [];
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;
  readyState = 0;
  sent: Message[] = [];
  onopen: ((event: Event) => void) | null = null;
  onmessage: ((event: MessageEvent) => void) | null = null;
  onclose: ((event: CloseEvent) => void) | null = null;
  constructor(readonly url: string) {
    super();
    FakeSocket.made.push(this);
  }
  send(data: string) {
    this.sent.push(JSON.parse(data) as Message);
  }
  close() {
    this.readyState = 3;
  }
  drop() {
    this.readyState = 3;
    const event = Object.assign(new Event("close"), { code: 1006 }) as CloseEvent;
    this.dispatchEvent(event);
    this.onclose?.(event);
  }
}
const line = () => FakeSocket.made[FakeSocket.made.length - 1]!;
const says = (message: Message) =>
  act(() => line().onmessage?.(new MessageEvent("message", { data: JSON.stringify(message) })));
/** The line opens (again) and the server greets it. */
const opens = () =>
  act(() => {
    line().readyState = 1;
    line().onopen?.(new Event("open"));
    line().onmessage?.(
      new MessageEvent("message", {
        data: JSON.stringify({ type: "MATCH_HELLO", matchId: "m-239", seat: 1 }),
      }),
    );
  });
/** The line drops, and the page opens a new one by itself. */
const dropsAndReturns = () => {
  const before = FakeSocket.made.length;
  act(() => line().drop());
  act(() => {
    vi.advanceTimersByTime(600);
  });
  expect(FakeSocket.made.length).toBe(before + 1);
  opens();
};
/** Every answer the page sent, on every connection, in order. */
const answers = () =>
  FakeSocket.made.flatMap((s) =>
    s.sent
      .filter((m) => m["type"] === "DECISION_RESPONSE")
      .map((m) => [m["decisionId"], m["actionId"]]),
  );
/** The server took the answer to [id]. */
const took = (id: number) => says({ type: "DECISION_ACCEPTED", decisionId: id });
const refuses = (id: number, reason: string) =>
  says({ type: "DECISION_REFUSED", decisionId: id, reason });

beforeEach(() => {
  FakeSocket.made = [];
  window.sessionStorage.clear();
  vi.useFakeTimers({
    toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"],
  });
  vi.stubGlobal("WebSocket", FakeSocket);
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
      playState: "running",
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
  matchId: "m-239",
  status: "RUNNING",
  failureCode: null,
  participants: [
    { seatNumber: 1, userId: "u-1", displayName: "Alice" },
    { seatNumber: 2, userId: "u-2", displayName: "Bob" },
  ],
  outcome: null,
} as unknown as MatchView;

let revision = 0;
function state(over: Message = {}): Message {
  revision += 1;
  return {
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
  };
}
const card = (id: string, seat: number, name: string, over: Message = {}) => ({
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
const ask = (decisionId: number, question: Message) =>
  says({
    type: "DECISION_REQUEST",
    decisionId,
    actedForSeat: 1,
    authorisedSeat: 1,
    stateVersion: revision,
    ...question,
  });
/** The game screen, its line open, this board on it. */
function open(over: Message = {}) {
  const c = render(<GameScreen match={match} me="u-1" onLeave={() => {}} />).container;
  opens();
  says({ type: "MATCH_SNAPSHOT", state: state(over) });
  return c;
}
const cardOf = (c: HTMLElement, id: string) =>
  c.querySelector<HTMLElement>(`button.bf-card[data-object-id="${id}"]`)!;
const button = (c: HTMLElement, words: string) =>
  [...c.querySelectorAll<HTMLButtonElement>("button")].find((b) =>
    (b.textContent ?? "").startsWith(words),
  );
const press = (c: HTMLElement, words: string) => {
  const found = button(c, words);
  expect(found, `no "${words}" button`).toBeTruthy();
  fireEvent.click(found!);
};

const giant = card("card:60", 2, "Hill Giant", { power: 3, toughness: 3 });
const goblin = card("card:61", 1, "Raging Goblin", { power: 1, toughness: 1 });
const bears = card("card:62", 1, "Grizzly Bears");
const ogre = card("card:63", 1, "Gray Ogre");
const hand = [
  card("card:70", 1, "Lightning Bolt", { types: "Instant", kind: "other" }),
  card("card:71", 1, "Shock", { types: "Instant", kind: "other" }),
  card("card:72", 1, "Giant Growth", { types: "Instant", kind: "other" }),
];

// ---- The six ways one action answers several questions: each gives the
// first answer by a click; the page gives the next by itself.

const discard = (ids: string[]) => ({
  kind: "chooseCardsToDiscardToMaximumHandSize",
  mandatory: true,
  arrange: { discard: ids.length },
  options: ids.map((id) => ({ actionId: id, objectId: id, label: id })),
});
const order = (names: string[]) => ({
  kind: "orderSimultaneousAbilities",
  mandatory: true,
  options: names.map((n) => ({ actionId: `order:${n}`, objectId: null, label: n })),
});
const modes = (labels: string[], chosen: string[], over: Message = {}) => ({
  kind: "chooseModeForAbility",
  about: { name: "Cryptic Command", kind: "spell" },
  mandatory: false,
  arrange: { modes: { num: 3, min: 3, chosen } },
  options: labels.map((l) => ({ actionId: `mode:${l}`, objectId: null, label: l })),
  ...over,
});
const copyTarget = (copy: number) => ({
  kind: "chooseTargetsFor",
  mandatory: true,
  prompt: "Goblin Arsonist deals 1 damage to any target.",
  about: { name: "Goblin Arsonist", kind: "trigger", copy: String(copy), copies: "3" },
  arrange: { targets: { chosen: [], enough: false, more: 1 } },
  options: [
    { actionId: "target:card:60", objectId: "card:60", label: "Hill Giant" },
    { actionId: "target:player:2", objectId: "player:2", label: "Bob" },
  ],
});
const scry = (ids: string[]) => ({
  kind: "orderMoveToZoneList",
  mandatory: true,
  prompt: "Choose the order",
  arrange: { to: "top", first: "next" },
  looking: ids.map((id) => card(id, 1, id)),
  options: ids.map((id) => ({ actionId: id, objectId: id, label: id })),
});
const attack = (ids: string[]) => ({
  kind: "declareAttackers",
  prompt: null,
  arrange: { attack: ["player:2", "card:64"] },
  options: ids.map((id) => ({ actionId: `attacker:${id}`, objectId: id, label: id })),
});
const defender = {
  kind: "chooseDefender",
  mandatory: true,
  options: [
    { actionId: "defender:player:1", objectId: "player:2", label: "Bob" },
    { actionId: "defender:card:64", objectId: "card:64", label: "Jace" },
  ],
};

interface Case {
  name: string;
  board?: Message;
  /** The first question, and the player's one action on it. */
  first: Message;
  act: (c: HTMLElement) => void;
  /** What that action sent. */
  sent: string;
  /** The next question, and what the page answers it with. */
  next: Message;
  auto: string;
  /** The question is on screen to be answered: a click that answers it, and what it sends. */
  again: (c: HTMLElement) => void;
  resent: string;
  /** False: the question has no window of its own (the hand and the act button are it). */
  window?: false;
}
const cases: Case[] = [
  {
    name: "discarding 3 cards",
    board: { hand, phase: "CLEANUP" },
    first: discard(["card:70", "card:71", "card:72"]),
    act: (c) => {
      for (const id of ["card:70", "card:71", "card:72"]) fireEvent.click(cardOf(c, id));
      press(c, "Discard");
    },
    sent: "card:70",
    next: discard(["card:71", "card:72"]),
    auto: "card:71",
    again: (c) => {
      fireEvent.click(cardOf(c, "card:72"));
      fireEvent.click(cardOf(c, "card:71"));
      press(c, "Discard");
    },
    resent: "card:72",
    window: false,
  },
  {
    name: "the order triggers resolve in",
    first: order(["Alpha", "Beta", "Gamma"]),
    act: (c) => press(c, "Done"),
    sent: "order:Alpha",
    next: order(["Beta", "Gamma"]),
    auto: "order:Beta",
    again: (c) => press(c, "Done"),
    resent: "order:Beta",
  },
  {
    name: "a card's 3 modes",
    first: modes(["Counter", "Bounce", "Draw"], []),
    act: (c) => {
      for (const l of ["Counter", "Bounce", "Draw"])
        fireEvent.click(
          [...c.querySelectorAll<HTMLElement>(".gs-mode")].find((b) => b.textContent.includes(l))!,
        );
      press(c, "Done");
    },
    sent: "mode:Counter",
    next: modes(["Bounce", "Draw"], ["Counter"]),
    auto: "mode:Bounce",
    again: (c) => {
      for (const l of ["Bounce", "Draw"])
        fireEvent.click(
          [...c.querySelectorAll<HTMLElement>(".gs-mode")].find((b) => b.textContent.includes(l))!,
        );
      press(c, "Done");
    },
    resent: "mode:Bounce",
  },
  {
    name: "one target for 3 copies",
    board: { battlefield: [giant] },
    first: copyTarget(1),
    act: (c) => fireEvent.click(cardOf(c, "card:60")),
    sent: "target:card:60",
    next: copyTarget(2),
    auto: "target:card:60",
    again: (c) => fireEvent.click(cardOf(c, "card:60")),
    resent: "target:card:60",
  },
  {
    name: "the order of 3 cards on top",
    first: scry(["card:70", "card:71", "card:72"]),
    act: (c) => {
      for (const id of ["card:70", "card:71", "card:72"])
        fireEvent.click(c.querySelector<HTMLElement>(`.gs-win [aria-label^="${id}"]`)!);
      press(c, "Done");
    },
    sent: "card:70",
    next: scry(["card:71", "card:72"]),
    auto: "card:71",
    again: (c) => {
      for (const id of ["card:71", "card:72"])
        fireEvent.click(c.querySelector<HTMLElement>(`.gs-win [aria-label^="${id}"]`)!);
      press(c, "Done");
    },
    resent: "card:71",
  },
  {
    name: "a combat plan",
    board: {
      phase: "COMBAT_DECLARE_ATTACKERS",
      battlefield: [goblin, bears, ogre, card("card:64", 2, "Jace", { types: "Planeswalker" })],
    },
    first: attack(["card:61", "card:62", "card:63"]),
    act: (c) => {
      fireEvent.click(cardOf(c, "card:61"));
      fireEvent.click(cardOf(c, "card:62"));
      fireEvent.click(cardOf(c, "card:64"));
    },
    sent: "attacker:card:61",
    next: defender,
    auto: "defender:card:64",
    again: (c) => fireEvent.click(cardOf(c, "card:64")),
    resent: "defender:card:64",
  },
];

describe("F-0239-A · G1: a question that comes back is answerable again", () => {
  for (const one of cases) {
    /** The player's one action given, the next question answered by the page. */
    const begun = () => {
      const c = open(one.board ?? {});
      ask(101, one.first);
      one.act(c);
      expect(answers()).toEqual([[101, one.sent]]);
      took(101);
      ask(102, one.next);
      expect(answers()).toEqual([
        [101, one.sent],
        [102, one.auto],
      ]);
      return c;
    };

    it(`${one.name}: the line drops under the second answer; the question is asked again`, () => {
      const c = begun();
      dropsAndReturns();
      // The server never took it: it asks the same question, by the same id.
      ask(102, one.next);
      if (one.window !== false) expect(c.querySelector(".gs-win")).toBeTruthy();
      // Nothing is sent again by the page on its own...
      expect(answers()).toHaveLength(2);
      // ...and the player can answer it.
      one.again(c);
      expect(answers().slice(2)).toEqual([[102, one.resent]]);
    });

    it(`${one.name}: the second answer refused; the question is on screen again`, () => {
      const c = begun();
      refuses(102, "PAUSED");
      expect(answers()).toHaveLength(2);
      one.again(c);
      expect(answers().slice(2)).toEqual([[102, one.resent]]);
    });

    it(`${one.name}: the server took it before the drop: the next question goes on, nothing sent twice`, () => {
      begun();
      dropsAndReturns();
      const sentIds = answers().map(([id]) => id);
      expect(new Set(sentIds).size).toBe(sentIds.length);
    });
  }

  it("a pause between two of the page's answers: it goes on where it was once the game does", () => {
    const c = open({ battlefield: [giant] });
    ask(101, copyTarget(1));
    fireEvent.click(cardOf(c, "card:60"));
    took(101);
    says({ type: "MATCH_PAUSED", seat: 2, since: 1, awayAt: 999_999_999, now: 1 });
    ask(102, copyTarget(2));
    expect(answers()).toHaveLength(1);
    says({ type: "MATCH_RESUMED", seat: 2 });
    expect(answers()).toEqual([
      [101, "target:card:60"],
      [102, "target:card:60"],
    ]);
  });

  it("a pause as the player gives the first answer: nothing is sent, and nothing after it out of turn", () => {
    const c = open();
    ask(101, order(["Alpha", "Beta", "Gamma"]));
    says({ type: "MATCH_PAUSED", seat: 2, since: 1, awayAt: 999_999_999, now: 1 });
    press(c, "Done");
    says({ type: "MATCH_RESUMED", seat: 2 });
    expect(answers()).toEqual([]);
    press(c, "Done");
    expect(answers()).toEqual([[101, "order:Alpha"]]);
  });
});

describe("F-0239-B · G8: one answer to one question", () => {
  const target = {
    kind: "chooseTargetsFor",
    mandatory: true,
    prompt: "Shock deals 2 damage to any target.",
    about: { name: "Shock", kind: "spell" },
    arrange: { targets: { chosen: [], enough: false, more: 1 } },
    options: [
      { actionId: "target:card:60", objectId: "card:60", label: "Hill Giant" },
      { actionId: "target:card:62", objectId: "card:62", label: "Grizzly Bears" },
    ],
  };

  it("a second click while the first answer travels sends nothing", () => {
    const c = open({ battlefield: [giant, bears] });
    ask(101, target);
    fireEvent.click(cardOf(c, "card:60"));
    fireEvent.click(cardOf(c, "card:62"));
    fireEvent.click(cardOf(c, "card:60"));
    expect(answers()).toEqual([[101, "target:card:60"]]);
  });

  it("a refusal of the question before says nothing on the next one, and frees nothing on it", () => {
    const c = open({ battlefield: [giant, bears] });
    ask(101, target);
    fireEvent.click(cardOf(c, "card:60"));
    took(101);
    ask(102, target);
    refuses(101, "DUPLICATE");
    expect(c.textContent).not.toContain("already answered");
    fireEvent.click(cardOf(c, "card:62"));
    refuses(101, "DUPLICATE");
    fireEvent.click(cardOf(c, "card:60"));
    expect(answers()).toEqual([
      [101, "target:card:60"],
      [102, "target:card:62"],
    ]);
  });
});

describe("F-0239-C · G10: Concede and End the game say so when they can't be sent", () => {
  it("Concede with the line down", () => {
    const c = open();
    act(() => line().drop());
    fireEvent.click(c.querySelector<HTMLElement>('[aria-label="Game menu"]')!);
    press(c, "Concede");
    press(c.querySelector<HTMLElement>(".gs-end-ask")!, "Concede");
    expect(c.querySelector(".gs-menu-failure")?.textContent).toBe(
      "The game did not receive that. It may have stopped.",
    );
  });

  it("Concede sent on a line that was already dead", () => {
    const c = open();
    fireEvent.click(c.querySelector<HTMLElement>('[aria-label="Game menu"]')!);
    press(c, "Concede");
    press(c.querySelector<HTMLElement>(".gs-end-ask")!, "Concede");
    expect(c.querySelector(".gs-menu-failure")).toBeNull();
    act(() => line().drop());
    expect(c.querySelector(".gs-menu-failure")?.textContent).toBe(
      "The game did not receive that. It may have stopped.",
    );
  });

  it("End the game with the line down: said in the away window, which stays", () => {
    const c = open();
    says({ type: "MATCH_PAUSED", seat: 2, since: 1, awayAt: 2, now: 700_000 });
    act(() => {
      vi.advanceTimersByTime(3_000);
    });
    expect(button(c, "End the game")).toBeTruthy();
    // The line is gone, and the browser has not said so yet.
    line().readyState = 3;
    press(c, "End the game");
    expect(c.querySelector(".gs-away")?.textContent ?? c.textContent).toContain(
      "The game did not receive that. It may have stopped.",
    );
    expect(button(c, "End the game")).toBeTruthy();
  });
});

const trigger = (id: string, seat: number, name: string, over: Message = {}) => ({
  id,
  name,
  kind: "trigger",
  controller: seat,
  description: "You may draw a card.",
  targets: [],
  ...over,
});

describe("F-0239-G · G4: Enter never ends the game", () => {
  it("the other player gone too long, a question with no lit gold button: Enter ends nothing", () => {
    const c = open();
    ask(101, modes(["Counter", "Bounce", "Draw"], []));
    says({ type: "MATCH_PAUSED", seat: 2, since: 1, awayAt: 2, now: 700_000 });
    act(() => {
      vi.advanceTimersByTime(3_000);
    });
    expect(button(c, "End the game")).toBeTruthy();
    fireEvent.keyDown(document.body, { key: "Enter" });
    const sent = FakeSocket.made.flatMap((s) => s.sent.map((m) => m["type"]));
    expect(sent).not.toContain("END_FOR_AWAY");
  });
});

describe("F-0239-H · G5: Yes to all is for your copies, and for this batch only", () => {
  const may = {
    kind: "confirmTrigger",
    mandatory: true,
    prompt: "Draw a card?",
    about: { name: "Elvish Visionary", kind: "trigger", effect: "You may draw a card." },
    options: [
      { actionId: "yes", objectId: null, label: "Draw a card", role: "yes" },
      { actionId: "no", objectId: null, label: "Don't draw", role: "no" },
    ],
  };
  const mine = (n: number) => trigger(`stack:${n}`, 1, "Elvish Visionary");
  const theirs = (n: number) => trigger(`stack:${n}`, 2, "Elvish Visionary");

  it('one copy each side: no "Yes to both", this one is asked alone', () => {
    const c = open({ stack: [mine(1), theirs(2)] });
    ask(101, may);
    expect(button(c, "Yes to")).toBeUndefined();
    expect(button(c, "No to")).toBeUndefined();
  });

  for (const [words, gave] of [
    ["Yes to", "yes"],
    ["No to", "no"],
  ] as const) {
    it(`${words} both, one leaves unanswered: the same card's next trigger is asked`, () => {
      const c = open({ stack: [mine(1), mine(2)] });
      ask(101, may);
      press(c, words);
      took(101);
      // The second copy was countered: nothing of it is asked, and none is left.
      says({ type: "MATCH_SNAPSHOT", state: state({ stack: [], turn: 11 }) });
      says({ type: "MATCH_SNAPSHOT", state: state({ stack: [mine(3)], turn: 11 }) });
      ask(102, may);
      expect(answers()).toEqual([[101, gave]]);
      press(c, "Don't draw");
      expect(answers()).toEqual([
        [101, gave],
        [102, "no"],
      ]);
    });
  }

  it("both still there: the second is answered by the page, as before", () => {
    const c = open({ stack: [mine(1), mine(2)] });
    ask(101, may);
    press(c, "Yes to");
    took(101);
    says({ type: "MATCH_SNAPSHOT", state: state({ stack: [mine(2)] }) });
    ask(102, may);
    expect(answers()).toEqual([
      [101, "yes"],
      [102, "yes"],
    ]);
  });
});

describe("F-0239-I · G6: choosing nothing, where the game allows it", () => {
  it("choose any number of modes: Done is lit with none ticked, and passes", () => {
    const c = open();
    ask(
      101,
      modes(["Discard", "Lose life", "Sacrifice"], [], {
        arrange: { modes: { num: 3, min: 0, chosen: [] } },
      }),
    );
    const done = c.querySelector<HTMLButtonElement>(".gs-modes-done")!;
    expect(done.textContent).toBe("Done");
    expect(done.disabled).toBe(false);
    fireEvent.click(done);
    expect(answers()).toEqual([[101, null]]);
  });

  it("at least one mode needed: Done still waits for it", () => {
    const c = open();
    ask(
      101,
      modes(["Discard", "Lose life"], [], { arrange: { modes: { num: 2, min: 1, chosen: [] } } }),
    );
    expect(c.querySelector<HTMLButtonElement>(".gs-modes-done")!.disabled).toBe(true);
  });

  const upTo = (copy: number, over: Message = {}) => ({
    ...copyTarget(copy),
    mandatory: false,
    arrange: { targets: { chosen: [], enough: true, more: 1, cancel: null, ...over } },
  });

  it('copies of an "up to one target" trigger: Done with no target', () => {
    const c = open({ battlefield: [giant] });
    ask(101, upTo(1));
    press(c, "Done with no target");
    expect(answers()).toEqual([[101, null]]);
  });

  it("a copy whose target must be chosen has no Done", () => {
    const c = open({ battlefield: [giant] });
    ask(101, copyTarget(1));
    expect(button(c, "Done")).toBeUndefined();
  });
});

describe("F-0239-J · G3: what can be attacked is the game's answer, never a guess", () => {
  const siege = (id: string, seat: number) =>
    card(id, seat, "Invasion of Zendikar", { types: "Battle — Siege", kind: "other" });
  // Your Siege (card:80), protected by Bob: attackable. Bob's own (card:81),
  // which you protect: not. The game says so, with the question.
  const table = {
    phase: "COMBAT_DECLARE_ATTACKERS",
    battlefield: [goblin, siege("card:80", 1), siege("card:81", 2)],
  };
  const attackSiege = {
    ...attack(["card:61"]),
    arrange: { attack: ["player:2", "card:80"] },
  };

  it("your own Siege: click the creature, click the Siege, and that is what it attacks", () => {
    const c = open(table);
    ask(101, attackSiege);
    fireEvent.click(cardOf(c, "card:61"));
    fireEvent.click(cardOf(c, "card:80"));
    expect(answers()).toEqual([[101, "attacker:card:61"]]);
    took(101);
    ask(102, {
      ...defender,
      options: [
        { actionId: "defender:player:1", objectId: "player:2", label: "Bob" },
        { actionId: "defender:card:80", objectId: "card:80", label: "Invasion of Zendikar" },
      ],
    });
    expect(answers()[1]).toEqual([102, "defender:card:80"]);
  });

  it("a Siege you protect is no target: a click on it sends nothing", () => {
    const c = open(table);
    ask(101, attackSiege);
    fireEvent.click(cardOf(c, "card:61"));
    fireEvent.click(cardOf(c, "card:81"));
    expect(answers()).toEqual([]);
  });
});

describe("F-0239-P · G22: Esc presses the one no, and what you know on top opens by keyboard", () => {
  it('Esc presses "No to both"', () => {
    const c = open({
      stack: [trigger("stack:1", 1, "Elvish Visionary"), trigger("stack:2", 1, "Elvish Visionary")],
    });
    ask(101, {
      kind: "confirmTrigger",
      mandatory: true,
      prompt: "Draw a card?",
      about: { name: "Elvish Visionary", kind: "trigger", effect: "You may draw a card." },
      options: [
        { actionId: "yes", objectId: null, label: "Draw a card", role: "yes" },
        { actionId: "no", objectId: null, label: "Don't draw", role: "no" },
      ],
    });
    expect(button(c, "No to")).toBeTruthy();
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(answers()).toEqual([[101, "no"]]);
  });
});

describe("F-0239-Z · G22: the cards you know on top, without a mouse", () => {
  it("the Library can be reached, and shows them while it has the keyboard", () => {
    const c = open({ knownTop: [card("card:71", 1, "Forest", { types: "Land" })] });
    const library = c.querySelector<HTMLElement>('[data-zone-tile="viewer:library"]')!;
    expect(library.tabIndex).toBe(0);
    // G2: nor does the library's own note cover them.
    expect(library.hasAttribute("data-hover-note")).toBe(false);
    fireEvent.focus(library);
    expect(c.querySelectorAll(".gs-known-card")).toHaveLength(1);
    fireEvent.blur(library);
    expect(c.querySelector(".gs-known")).toBeNull();
  });
});

describe("F-0239-Q · G14: a second deal starts empty", () => {
  const fight = (total: number, given: [number, number]) => ({
    kind: "assignCombatDamage",
    mandatory: true,
    about: { name: "Two-Headed Dragon", kind: null },
    arrange: {
      damage: {
        attacker: "card:61",
        damage: total,
        trample: false,
        divides: false,
        blockers: [
          { card: "card:60", lethal: 1 },
          { card: "card:65", lethal: 1 },
        ],
      },
    },
    options: [
      { actionId: "damage:card:60", objectId: "card:60", label: `Hill Giant ${given[0]}` },
      { actionId: "damage:card:65", objectId: "card:65", label: `Hill Giant ${given[1]}` },
    ],
  });
  const second = card("card:65", 2, "Bog Imp");
  const gems = (c: HTMLElement) => c.querySelector(".gs-win")!.textContent;

  it("first strike damage, then regular damage to the same two blockers: no points given yet", () => {
    const table = { battlefield: [goblin, giant, second] };
    const c = open({ ...table, phase: "COMBAT_FIRST_STRIKE_DAMAGE" });
    ask(101, fight(2, [0, 0]));
    const empty = gems(c);
    fireEvent.click(cardOf(c, "card:60"));
    fireEvent.click(cardOf(c, "card:65"));
    expect(gems(c)).not.toBe(empty);
    press(c, "Done");
    for (let id = 101; answers().length > id - 101 && id < 105; id++) {
      took(id);
      if (id === 101) ask(102, fight(2, [1, 0]));
    }
    says({ type: "MATCH_SNAPSHOT", state: state({ ...table, phase: "COMBAT_DAMAGE" }) });
    ask(110, fight(2, [0, 0]));
    expect(gems(c)).toBe(empty);
  });
});

describe("F-0239-R · G16: the opening hand asks once", () => {
  it("two cards ticked to begin on the battlefield: both, then no more, unasked", () => {
    const leylines = ["card:70", "card:71", "card:72"].map((id) =>
      card(id, 1, `Leyline ${id}`, { types: "Enchantment", kind: "other" }),
    );
    const begin = (ids: string[]) => ({
      kind: "chooseSaToActivateFromOpeningHand",
      mandatory: false,
      prompt: "Begin the game with any of these on the battlefield?",
      options: ids.map((id) => ({ actionId: `opening:${id}`, objectId: id, label: id })),
    });
    const c = open({ hand: leylines, turn: 0, phase: "NONE" });
    ask(101, begin(["card:70", "card:71", "card:72"]));
    act(() => {
      vi.advanceTimersByTime(5_000);
    });
    const tiles = [...c.querySelectorAll<HTMLElement>(".gs-opening [data-object-id]")];
    expect(tiles.length, c.querySelector(".gs-opening")?.innerHTML ?? "no window").toBeGreaterThan(
      2,
    );
    fireEvent.click(tiles[0]!);
    fireEvent.click(tiles[1]!);
    fireEvent.click(
      c.querySelector<HTMLElement>(".gs-opening-button:not(.gs-opening-quiet):not(:disabled)")!,
    );
    took(101);
    ask(102, begin(["card:71", "card:72"]));
    took(102);
    ask(103, begin(["card:72"]));
    expect(answers()).toEqual([
      [101, "opening:card:70"],
      [102, "opening:card:71"],
      [103, null],
    ]);
  });
});

describe("F-0239-S · G12, G13, G17: the words say what is so", () => {
  const library = (owner: number | null) => ({
    kind: "chooseSingleEntityForEffect",
    mandatory: false,
    prompt: "Choose a creature card.",
    about: { name: "Bribery", kind: "spell" },
    arrange: { zone: "library", ...(owner === null ? {} : { owner }) },
    looking: Array.from({ length: 12 }, (_, i) => card(`card:${200 + i}`, 2, `Beast ${i}`)),
    options: Array.from({ length: 12 }, (_, i) => ({
      actionId: `card:${200 + i}`,
      objectId: `card:${200 + i}`,
      label: `Beast ${i}`,
    })),
  });
  it("Bribery: you search the other player's library, by their name", () => {
    const c = open();
    ask(101, library(2));
    expect(c.querySelector(".gs-win")!.textContent).toContain("Search Bob's library");
    expect(c.querySelector(".gs-win")!.textContent).not.toContain("your library");
  });
  it("your own search reads as it did", () => {
    const c = open();
    ask(101, library(1));
    expect(c.querySelector(".gs-win")!.textContent).toContain("Search your library");
  });

  const says6 =
    "Separate all permanents target player controls into two piles. That player sacrifices all permanents in the pile of their choice.";
  it("a pile choice says what the card says, never Fact or Fiction's hand and graveyard", () => {
    const c = open({ battlefield: [goblin, bears] });
    ask(101, {
      kind: "chooseCardsPile",
      mandatory: true,
      prompt: "Liliana of the Veil: choose a pile.",
      about: { name: "Liliana of the Veil", kind: "ability" },
      arrange: {
        says: says6,
        piles: [
          { cards: ["card:61"], count: 1 },
          { cards: ["card:62"], count: 1 },
        ],
      },
      looking: [goblin, bears],
      options: [
        { actionId: "0", objectId: null, label: "Pile 1" },
        { actionId: "1", objectId: null, label: "Pile 2" },
      ],
    });
    const said = c.querySelector(".gs-win")!.textContent;
    expect(said).toContain("sacrifices all permanents in the pile of their choice");
    expect(said).not.toContain("into your hand");
    expect(said).not.toContain("Take this pile");
  });
  it("a split says what the card says", () => {
    const c = open({
      battlefield: [goblin, bears],
      stack: [trigger("stack:1", 1, "Liliana of the Veil", { kind: "ability" })],
    });
    ask(101, {
      kind: "chooseEntitiesForEffect",
      mandatory: false,
      prompt: "Divide cards into two piles.",
      about: { name: "Liliana of the Veil", kind: "ability" },
      arrange: { split: "piles", says: says6 },
      looking: [goblin, bears],
      options: ["card:61", "card:62"].map((id) => ({ actionId: id, objectId: id, label: id })),
    });
    const said = c.querySelector(".gs-win")!.textContent;
    expect(said).toContain("sacrifices all permanents in the pile of their choice");
    expect(said).not.toContain("graveyard");
    expect(said).not.toContain("spell");
  });

  it("their creature from their last turn didn't come in this turn", () => {
    const c = open({
      activeSeat: 1,
      battlefield: [
        { ...giant, sick: true },
        { ...bears, sick: true },
      ],
    });
    const theirs = cardOf(c, "card:60").getAttribute("aria-label")!;
    expect(theirs).not.toContain("came in this turn");
    expect(theirs).toContain("can attack next turn");
    expect(cardOf(c, "card:62").getAttribute("aria-label")).toContain("came in this turn");
  });

  it("a card a name question won't take: the land rule only where the game says lands", () => {
    const c = open({ battlefield: [card("card:66", 1, "Mutavault", { types: "Land" })] });
    ask(101, {
      kind: "chooseCardName",
      mandatory: true,
      searchable: true,
      about: { name: "Runed Halo", kind: null },
      arrange: { name: { objects: [], says: null } },
      options: [],
    });
    fireEvent.click(cardOf(c, "card:66"));
    expect(c.textContent).toContain("can't name that card");
  });
});
