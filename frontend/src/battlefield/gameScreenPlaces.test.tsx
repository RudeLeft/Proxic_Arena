// @vitest-environment jsdom

// The owner's choice: the game screen, on the
// real game screen (its socket replaced, handed the worker's frames): what a
// player sees in each moment the spec names, never a hidden word (TEST-014).
//
// item 7: no hover note that only repeats the act button's words.
// item 8: the attacker list says its line once.
// The arrow keys move between the pile viewer's
//           tabs and the Chat & Log window's, and what they show changes.

import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_LOBBY, type MatchView } from "../lobby/state";
import { mainWords } from "../base/words";
import { reduceMatch, type MatchState } from "../match/state";
import { endLifeSteps } from "./motion/lifeTicks";
import { leave, noteOn, point, wordsOf } from "../testing/test-screen";

const socket = vi.hoisted(() => ({
  onState: null as null | ((apply: (previous: MatchState) => MatchState) => void),
  answers: [] as (string | null)[],
}));
vi.mock("../match/connection", async (original) => ({
  ...(await original<typeof import("../match/connection")>()),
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

describe("no hover note that only repeats the button", () => {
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

describe("the attacker list says it once", () => {
  it("the list of attackers shows its line once", () => {
    const c = open();
    const bears = card("card:62", 1, "Grizzly Bears");
    send({ phase: "COMBAT_DECLARE_ATTACKERS", battlefield: [bears] });
    ask({
      kind: "declareAttackers",
      // The worker's question (Attacks.ATTACK_PROMPT).
      prompt: "Choose attackers, then what they attack.",
      options: [{ actionId: "attacker:card:62", label: "Grizzly Bears", objectId: "card:62" }],
    });
    fireEvent.click(c.querySelector<HTMLElement>(".gs-list-choices")!);
    const tray = c.querySelector(".gs-tray")!;
    expect(wordsOf(tray.querySelector(".gs-win-title"))).toBe("Declare Attackers");
    const text = wordsOf(tray);
    expect(text.split("Choose attackers, then what they attack.").length - 1).toBe(1);
  });
});

describe("the act button names the window's question", () => {
  const goblin = card("card:61", 1, "Craw Wurm", { power: 6, toughness: 4, attacking: true });
  const bears = card("card:60", 2, "Grizzly Bears", { blocking: true });
  const giant = card("card:65", 2, "Hill Giant", { power: 3, toughness: 3, blocking: true });
  const looking = Array.from({ length: 12 }, (_, i) => card(`card:${200 + i}`, 1, `Forest ${i}`));
  const windows: [string, Record<string, unknown>, Record<string, unknown>, string][] = [
    [
      "Fact or Fiction's split",
      {},
      {
        kind: "chooseEntitiesForEffect",
        prompt: "Divide cards into two piles.",
        about: { name: "Fact or Fiction", kind: "spell" },
        arrange: { split: "piles" },
        looking: looking.slice(0, 5),
        options: looking
          .slice(0, 5)
          .map((c) => ({ actionId: c.id, objectId: c.id, label: c.name })),
      },
      "Split these into 2 piles",
    ],
    [
      "a search of your library",
      {},
      {
        kind: "chooseSingleEntityForEffect",
        prompt: "Choose a basic land card.",
        about: { name: "Invasion of Zendikar", kind: "trigger" },
        arrange: { zone: "library", owner: 1 },
        looking,
        options: looking.map((c) => ({ actionId: c.id, objectId: c.id, label: c.name })),
      },
      "Search your library",
    ],
    [
      "dealing 9 damage",
      { phase: "COMBAT_DAMAGE", battlefield: [goblin, bears, giant] },
      {
        kind: "assignCombatDamage",
        mandatory: true,
        about: { name: "Craw Wurm", kind: null },
        arrange: {
          damage: {
            attacker: "card:61",
            damage: 9,
            trample: false,
            divides: false,
            blockers: [
              { card: "card:60", lethal: 2 },
              { card: "card:65", lethal: 3 },
            ],
          },
        },
        options: [
          { actionId: "damage:card:60", objectId: "card:60", label: "Grizzly Bears 0" },
          { actionId: "damage:card:65", objectId: "card:65", label: "Hill Giant 0" },
        ],
      },
      "Assign 9 damage",
    ],
    [
      "triggers at once",
      {},
      {
        kind: "orderSimultaneousAbilities",
        mandatory: true,
        options: ["Soul Warden: gain 1 life", "Nadaar, Selfless Paladin: venture"].map((n, i) => ({
          actionId: `order:${i}`,
          objectId: null,
          label: n,
        })),
      },
      "Which resolves first?",
    ],
  ];
  for (const [name, over, question, title] of windows) {
    it(`${name}: the window asks "${title}", and so does the act button`, () => {
      const c = open();
      send(over);
      ask(question);
      const win = c.querySelector(".gs-win")!;
      expect(wordsOf(win.querySelector(".gs-win-title"))).toBe(mainWords(title));
      const box = actOf(c);
      expect(wordsOf(box.querySelector(".gs-waiting-name"))).toBe("Your move");
      expect(wordsOf(box.querySelector(".gs-waiting-sub"))).toBe(title);
    });
  }
});

describe("a choice that can't be picked stands in its place", () => {
  const MODES = [
    "Counter target spell.",
    "Return target permanent to its owner's hand.",
    "Tap all creatures your opponents control.",
    "Draw a card.",
  ];
  /** Cryptic Command's question as the worker sends it: [offered] of the four, the rest left out. */
  const cryptic = (offered: string[], cant: { at: number; text: string; why: string }[]) => ({
    kind: "chooseModeForAbility",
    mandatory: false,
    prompt: "Choose a mode for Cryptic Command.",
    about: { name: "Cryptic Command", kind: "spell", cancel: "cast" },
    arrange: {
      modes: { num: 2, min: 2, repeat: false, chosen: [], paws: offered.map(() => 0), cant },
    },
    options: offered.map((label, i) => ({ actionId: `mode:${i}`, objectId: null, label })),
  });
  const rows = (c: HTMLElement) =>
    [...c.querySelectorAll(".gs-win .gs-modes > li")].map((li) => wordsOf(li));

  it("nothing on the stack: four rows, the counter row greyed with its reason, and a click does nothing", () => {
    const c = open();
    send();
    ask(cryptic(MODES.slice(1), [{ at: 0, text: MODES[0]!, why: "No spell to counter" }]));
    expect(rows(c)).toEqual([
      "Counter target spell. No spell to counter",
      "Return target permanent to its owner's hand.",
      "Tap all creatures your opponents control.",
      "Draw a card.",
    ]);
    const counter = c.querySelector<HTMLElement>(".gs-win .gs-modes > li")!;
    expect(counter.querySelector("button")).toBeNull();
    const before = counter.innerHTML;
    fireEvent.click(counter.firstElementChild!);
    expect(counter.innerHTML).toBe(before);
    expect(wordsOf(c.querySelector(".gs-modes-done"))).toBe("Choose 2 More");
    expect(socket.answers).toEqual([]);
  });

  it("a spell on the stack: all four can be picked", () => {
    const c = open();
    send({
      stack: [{ id: "stack:4", name: "Lightning Bolt", kind: "spell", controller: 2, targets: [] }],
    });
    ask(cryptic(MODES, []));
    expect(rows(c)).toEqual(MODES);
    const counter = c.querySelector<HTMLElement>(".gs-win .gs-modes > li button")!;
    fireEvent.click(counter);
    expect(wordsOf(c.querySelector(".gs-modes-done"))).toBe("Choose 1 More");
  });

  it("a choose-one card says it the same way: Izzet Charm with nothing to counter", () => {
    const c = open();
    send();
    ask({
      kind: "chooseModeForAbility",
      mandatory: false,
      prompt: "Choose a mode for Izzet Charm.",
      about: { name: "Izzet Charm", kind: "spell", cancel: "cast" },
      arrange: {
        modes: {
          num: 1,
          min: 1,
          repeat: false,
          chosen: [],
          paws: [0, 0],
          cant: [
            {
              at: 0,
              text: "Counter target noncreature spell unless its controller pays {2}.",
              why: "No noncreature spell to counter",
            },
          ],
        },
      },
      options: [
        "Izzet Charm deals 2 damage to target creature.",
        "Draw two cards, then discard two cards.",
      ].map((label, i) => ({ actionId: `mode:${i}`, objectId: null, label })),
    });
    const listed = [...c.querySelectorAll(".gs-win .gs-win-list > li")].map((li) => wordsOf(li));
    expect(listed[0]).toContain("No noncreature spell to counter");
    expect(listed).toHaveLength(3);
    expect(c.querySelectorAll(".gs-win .gs-win-list > li button")).toHaveLength(2);
  });
});

describe("foretell is called foretell", () => {
  it("Saw It Coming foretold: 'Pay {2} to foretell Saw It Coming', its card 'Foretell', and 'Not foretold (Esc)'", () => {
    const c = open();
    const saw = card("card:9", 1, "Saw It Coming", {
      kind: "instant",
      types: "Instant",
      power: null,
      toughness: null,
    });
    send({
      hand: [saw],
      battlefield: [
        card("card:5", 1, "Island", {
          kind: "land",
          types: "Basic Land",
          power: null,
          toughness: null,
        }),
        card("card:6", 1, "Island", {
          kind: "land",
          types: "Basic Land",
          power: null,
          toughness: null,
        }),
      ],
    });
    // The worker's payment question for the foretell (QuestionFacts.offerSubject, CostSentences.payFor).
    ask({
      kind: "applyManaToCost",
      prompt: "Pay {2} to foretell Saw It Coming.",
      owing: "{2}",
      about: {
        name: "Saw It Coming",
        kind: "ability",
        keyword: "Foretell",
        card: "card:9",
        pay: "to foretell Saw It Coming",
      },
      options: [
        { actionId: "mana:card:5", label: "Island", objectId: "card:5" },
        { actionId: "mana:card:6", label: "Island", objectId: "card:6" },
      ],
    });
    const screenWords = wordsOf(c);
    expect(screenWords).toContain("Pay {2} to foretell Saw It Coming");
    // The card being paid for, at the stack's spot: its type line.
    expect(wordsOf(c.querySelector(".bf-pay-ability .bf-type"))).toBe("Foretell");
    expect(screenWords).not.toMatch(/\bAbility\b/);
    const box = actOf(c);
    expect(wordsOf(box)).toBe("Cancel Not foretold (Esc)");
  });
});

describe("casting face down is said as a choice", () => {
  it("Exalted Angel's menu: 'Cast face down · 3 mana' and its hint, never the reminder", () => {
    const c = open();
    const angel = card("card:30", 1, "Exalted Angel", { power: 4, toughness: 5 });
    send({ hand: [angel] });
    ask({
      kind: "chooseSpellAbilityToPlay",
      options: [
        {
          actionId: "play:1",
          label: "Exalted Angel · {4}{W}{W} · 4/5 creature",
          objectId: "card:30",
        },
        {
          actionId: "play:2",
          label:
            "Exalted Angel · {3} · (You may cast this card face down as a 2/2 creature for {3}.)",
          objectId: "card:30",
          // The worker's words for it (PlayLines.faceDownUse).
          use: {
            kind: "facedown",
            title: "Cast face down · 3 mana",
            line: "A hidden 2/2. Turn it face up later for its morph cost.",
          },
        },
      ],
    });
    fireEvent.click(c.querySelector<HTMLElement>('[data-object-id="card:30"]')!);
    const rows = [...c.querySelectorAll(".gs-popup-actions > li")].map((li) => wordsOf(li));
    expect(rows).toContain(
      "Cast face down · 3 mana A hidden 2/2. Turn it face up later for its morph cost.",
    );
    expect(wordsOf(c.querySelector(".gs-popup"))).not.toContain("You may cast this card face down");
  });
});

describe("trigger tiles are named", () => {
  it("Soul Warden and Nadaar: each tile shows its card's name under it", () => {
    const c = open();
    const warden = card("card:40", 1, "Soul Warden", { power: 1, toughness: 1 });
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
    const captions = [...c.querySelectorAll(".gs-win-tile")].map((t) =>
      wordsOf(t.querySelector(".gs-win-tile-says")),
    );
    expect(captions.sort()).toEqual(["Nadaar, Selfless Paladin", "Soul Warden"]);
  });
});

describe("Choose X", () => {
  const SAYS = "Create X 1/1 colorless Thopter artifact creature tokens with flying.";
  const values = Array.from({ length: 8 }, (_, i) => i);
  /** Secure the Wastes' X as the worker sends it (MatchController.announceRequirements), 7 mana up. */
  const chooseX = {
    kind: "announceRequirements",
    prompt: "Choose X for Secure the Wastes.",
    about: { name: "Secure the Wastes", kind: "spell", from: "hand" },
    arrange: { number: { values, canMake: 7, says: SAYS } },
    options: values.map((n) => ({
      actionId: `number:${n}`,
      label: String(n),
      objectId: null,
      payable: n <= 6,
      cost: n === 0 ? "{W}" : `{${n}}{W}`,
    })),
  };
  const dialWin = (c: HTMLElement) => c.querySelector<HTMLElement>(".gs-dial")!.closest(".gs-win")!;

  it("Secure the Wastes with 7 mana: the card's words alone, 'You have 7 mana', 'Cost: {6}{W}' at X = 6", () => {
    const c = open();
    send({
      hand: [
        card("card:7", 1, "Secure the Wastes", {
          kind: "instant",
          types: "Instant",
          power: null,
          toughness: null,
        }),
      ],
    });
    ask(chooseX);
    const win = dialWin(c);
    expect(wordsOf(win.querySelector(".gs-question-prompt"))).toBe(SAYS);
    expect(wordsOf(win)).not.toContain("You can make");
    expect(wordsOf(win)).toContain("You have 7 mana");
    // It opens at 0; "Most You Can Pay" is one click away: 6.
    expect(wordsOf(win.querySelector(".gs-dial-n"))).toBe("0");
    expect(wordsOf(win.querySelector(".gs-dial-cost"))).toBe("Cost: {W}");
    fireEvent.click(
      [...win.querySelectorAll<HTMLButtonElement>(".gs-win-chip-btn")].find((b) =>
        wordsOf(b).startsWith("Most You Can Pay"),
      )!,
    );
    expect(wordsOf(win.querySelector(".gs-dial-cost"))).toBe("Cost: {6}{W}");
    fireEvent.click(win.querySelectorAll<HTMLButtonElement>(".gs-dial-step")[0]!);
    expect(wordsOf(win.querySelector(".gs-dial-cost"))).toBe("Cost: {5}{W}");
    const buttons = [...win.querySelectorAll(".gs-win-btn")].map((b) => wordsOf(b));
    expect(buttons.slice(-2)).toEqual(["Cast Secure the Wastes with X = 5", "Back to Your Hand"]);
    expect(wordsOf(actOf(c))).toBe("Your move Choose X");
  });

  it("Esc does what 'Back to your hand' does: the cast is backed out of", () => {
    const c = open();
    send({
      hand: [
        card("card:7", 1, "Secure the Wastes", {
          kind: "instant",
          types: "Instant",
          power: null,
          toughness: null,
        }),
      ],
    });
    ask(chooseX);
    expect(dialWin(c)).toBeTruthy();
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(socket.answers).toEqual([null]);
  });
});

describe("the arrow keys choose a tab, as a click does", () => {
  /** The words of what is shown, leaving out whatever is hidden. */
  const shownWords = (el: Element) =>
    [...el.querySelectorAll(".gs-cw-body")]
      .filter((body) => !body.closest("[hidden]"))
      .map((body) => wordsOf(body))
      .join(" ");

  it("the pile viewer: Right Arrow on the first tab opens the next pile, Left Arrow goes back", () => {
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
    const title = () => wordsOf(c.querySelector(".gs-viewer-title"));
    expect(title()).toBe("Your Graveyard");
    const tabs = () => [...c.querySelectorAll<HTMLButtonElement>(".gs-ztray-tabs button")];
    expect(wordsOf(tabs()[0]!)).toBe("Your Graveyard · 1");
    tabs()[0]!.focus();
    fireEvent.keyDown(tabs()[0]!, { key: "ArrowRight" });
    expect(title()).toBe("Your Exile");
    expect(document.activeElement).toBe(tabs()[1]);
    fireEvent.keyDown(tabs()[1]!, { key: "ArrowLeft" });
    expect(title()).toBe("Your Graveyard");
    expect(document.activeElement).toBe(tabs()[0]);
  });

  it("Chat & Log: Right Arrow on Chat shows the play log, Left Arrow the chat again", () => {
    const c = open();
    send();
    const button = [...c.querySelectorAll("button")].find((b) => wordsOf(b) === "Chat & Log")!;
    fireEvent.click(button);
    const chat = c.querySelector("aside.gs-chat")!;
    const tab = (says: string) =>
      [...chat.querySelectorAll<HTMLButtonElement>("button")].find((b) => wordsOf(b) === says)!;
    expect(shownWords(chat)).not.toContain("Nothing has happened yet.");
    tab("Chat").focus();
    fireEvent.keyDown(tab("Chat"), { key: "ArrowRight" });
    expect(shownWords(chat)).toContain("Nothing has happened yet.");
    expect(document.activeElement).toBe(tab("Play Log"));
    fireEvent.keyDown(tab("Play Log"), { key: "ArrowLeft" });
    expect(shownWords(chat)).not.toContain("Nothing has happened yet.");
    expect(document.activeElement).toBe(tab("Chat"));
  });
});

describe("choosing attackers", () => {
  const top = (c: HTMLElement, id: string) => {
    const slot = c.querySelector(`[data-object-id="${id}"]`)!.closest<HTMLElement>(".bf-slot")!;
    const [, x, y] = /translate3d\((-?[\d.]+)px, (-?[\d.]+)px/.exec(slot.style.transform)!;
    return { x: Number(x), y: Number(y) };
  };
  const bears = card("card:62", 1, "Grizzly Bears");
  const giant = card("card:63", 1, "Hill Giant");
  const attacking = [{ ...bears, attacking: true }, giant];
  const question = {
    kind: "declareAttackers",
    options: [{ actionId: "attacker:card:63", label: "Hill Giant", objectId: "card:63" }],
  };
  const phase = "COMBAT_DECLARE_ATTACKERS";

  it("the chosen one steps up in its place; the row moves only once the attack is sent", () => {
    const c = open();
    send({ phase, battlefield: [bears, giant] });
    ask(question);
    const home = { bears: top(c, "card:62"), giant: top(c, "card:63") };
    // The game took the first one and has not asked again yet: still in place.
    send({ phase, battlefield: attacking });
    ask(question);
    const stepped = top(c, "card:62");
    expect(stepped.x).toBeCloseTo(home.bears.x, 3);
    expect(stepped.y).toBeLessThan(home.bears.y);
    expect(top(c, "card:63")).toEqual(home.giant);
    fireEvent.click(c.querySelector<HTMLElement>("button.gs-act")!);
    send({ phase, battlefield: attacking });
    ask({ kind: "chooseSpellAbilityToPlay" });
    // Sent: Hill Giant, which stays home, is out of the attackers' line.
    expect(top(c, "card:63")).not.toEqual(home.giant);
  });
});

describe('"Always This Order"', () => {
  const [token, swell] = ["Hero of Bladehold: make 2 Soldiers", "Hero of Bladehold: battle cry"];
  const both = (...labels: string[]) =>
    ask({
      kind: "orderSimultaneousAbilities",
      mandatory: true,
      options: labels.map((label, i) => ({ actionId: `trigger:${i}`, label, objectId: "card:62" })),
    });
  const windowOf = (c: HTMLElement) => c.querySelector(".gs-tray");
  const button = (c: HTMLElement, word: string) =>
    [...windowOf(c)!.querySelectorAll("button")].find((b) => wordsOf(b) === word)!;

  it("the same abilities go in that order without asking; a different mix is asked", () => {
    window.sessionStorage.clear();
    const c = open();
    send({ battlefield: [card("card:62", 1, "Hero of Bladehold")] });
    both(token, swell);
    // Their own order: the other one first.
    fireEvent.click(button(c, "Start Over"));
    for (const label of ["battle cry", "2 Soldiers"])
      fireEvent.click(
        [...windowOf(c)!.querySelectorAll(".gs-win-tile")].find((t) => wordsOf(t).includes(label))!,
      );
    fireEvent.click(button(c, "Always This Order"));
    expect(socket.answers).toEqual(["trigger:1"]);
    ask({ kind: "chooseSpellAbilityToPlay" });
    // The next attack, the abilities the other way round: answered, no window.
    both(swell, token);
    expect(windowOf(c)).toBeNull();
    expect(socket.answers).toEqual(["trigger:1", "trigger:0"]);
    ask({ kind: "chooseSpellAbilityToPlay" });
    both(token, swell, "Soul Warden: gain 1 life");
    expect(windowOf(c)).not.toBeNull();
    expect(socket.answers).toHaveLength(2);
  });
});

describe("a required choice with 1 answer", () => {
  const army = (more: object = {}) => ({
    kind: "chooseSingleEntityForEffect",
    mandatory: true,
    prompt: "Choose an Army to put counters on.",
    options: [{ actionId: "card:62", label: "Zombie Army", objectId: "card:62" }],
    ...more,
  });
  const field = () => send({ battlefield: [card("card:62", 1, "Zombie Army")] });

  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

  it("the card wears the gem with no window, then the game goes on", () => {
    const c = open();
    field();
    ask(army());
    expect(c.querySelector(".gs-bubble, .gs-tray")).toBeNull();
    const slot = c.querySelector('[data-object-id="card:62"]')!.closest(".bf-slot")!;
    expect(slot.querySelector(".bf-gem")).not.toBeNull();
    expect(socket.answers).toEqual([]);
    wait(1000);
    expect(socket.answers).toEqual(["card:62"]);
  });

  it("a player's plate wears the gem, and no button says it is your move", () => {
    const c = open();
    field();
    ask(army({ options: [{ actionId: "player:2", label: "Bob", objectId: "player:2" }] }));
    expect(c.querySelectorAll(".gs-rail .bf-gem")).toHaveLength(1);
    expect(c.querySelector(".gs-rail")!.textContent).not.toContain("Your move");
    wait(1000);
    expect(socket.answers).toEqual(["player:2"]);
  });

  it.each([
    ["a may", army({ mandatory: false })],
    ["a spell's target", army({ kind: "chooseTargetsFor" })],
    [
      "2 to choose from",
      army({
        options: [
          { actionId: "card:62", label: "Zombie Army", objectId: "card:62" },
          { actionId: "player:1", label: "Alice", objectId: "player:1" },
        ],
      }),
    ],
    [
      "a card not on the table",
      army({ options: [{ actionId: "card:9", label: "Bear", objectId: "card:9" }] }),
    ],
  ])("%s is asked", (_, question) => {
    open();
    field();
    ask(question);
    wait(5000);
    expect(socket.answers).toEqual([]);
  });
});

describe("paying", () => {
  const land = { actionId: "mana:card:62", label: "Mountain", objectId: "card:62" };
  const life = { actionId: "mana:life:phyrexian", label: "Pay 2 life instead (you have 20)" };
  const about = { name: "Dismember", kind: "spell" };
  const pay = (more: object = {}) =>
    ask({ kind: "applyManaToCost", owing: "{1}", about, options: [land], ...more });

  it("has no window: the lands and the mana circles say it; life or a yes and no opens one", () => {
    const c = open();
    send({ battlefield: [card("card:62", 1, "Mountain", { types: "Basic Land — Mountain" })] });
    pay();
    expect(c.querySelector(".gs-bubble, .gs-tray")).toBeNull();
    pay({ options: [land, life] });
    expect(c.querySelector(".gs-bubble, .gs-tray")?.textContent).toContain("2 life");
    pay({ about: { ...about, cancel: "decline", unless: "Dismember" } });
    expect(c.querySelector(".gs-bubble, .gs-tray")).not.toBeNull();
  });

  it("which mana: each color a big symbol with its name, and what it costs besides", () => {
    const c = open();
    send({ battlefield: [card("card:62", 1, "Aether Hub", { types: "Land" })] });
    ask({
      kind: "chooseManaAbility",
      about: { name: "Aether Hub", kind: "card", card: "card:62" },
      options: ["Red: Pay 1 energy", "Colorless"].map((label, i) => ({
        actionId: `mana:ability:${i}:card:62`,
        label,
        objectId: "card:62",
      })),
    });
    const win = c.querySelector(".gs-bubble")!;
    expect(win.querySelector(".gs-question-title")?.textContent).toBe("Which Mana?");
    const colors = [...win.querySelectorAll<HTMLElement>(".gs-win-colour")];
    expect(colors.map((b) => b.querySelector("span")?.textContent)).toEqual(["Red", "Colorless"]);
    expect(colors[0]!.querySelector("small")?.textContent).toBe("Pay 1 energy");
    expect(win.textContent).not.toContain("highlighted");
    // The land clicked again: still the one window, and nothing is answered.
    fireEvent.click(c.querySelector('[data-object-id="card:62"]')!);
    expect(c.querySelectorAll(".gs-bubble")).toHaveLength(1);
    expect(socket.answers).toEqual([]);
    fireEvent.click(colors[1]!);
    expect(socket.answers).toEqual(["mana:ability:1:card:62"]);
  });

  it("a hand card you can't pay for: a click says how much is missing, a second tries it anyway", () => {
    const c = open();
    send({ hand: [card("card:30", 1, "Karn Liberated")] });
    ask({
      kind: "chooseSpellAbilityToPlay",
      options: [
        {
          actionId: "action:0:card:30",
          label: "Karn Liberated",
          objectId: "card:30",
          payable: false,
          missing: 3,
        },
      ],
    });
    const karn = () => c.querySelector<HTMLElement>('[data-object-id="card:30"]')!;
    expect(karn().classList.contains("bf-unpayable")).toBe(true);
    fireEvent.click(karn());
    expect(c.querySelector(".gs-wrong-note")?.textContent).toBe("3 more mana");
    expect(socket.answers).toEqual([]);
    fireEvent.click(karn());
    expect(socket.answers).toEqual(["action:0:card:30"]);
  });
});
