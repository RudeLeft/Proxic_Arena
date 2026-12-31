// @vitest-environment jsdom

// The owner's choice: no words over a card's
// picture, and the trigger popup. On the real game screen (its socket
// replaced, handed the worker's frames), read as a player reads it (TEST-014).
//
// a modal spell's card shows only its picture; the Next label names
//           its chosen modes and its target, in the caster's colour, from both
//           seats; a long mode is cut, and pointing at the label shows it whole.
// no TRIGGER / ABILITY panel: on the stack, as it leaves, being paid.
// pointing (or Tab) at a trigger or an ability opens its popup: the
//           heading, the name in its owner's colour, the words with mana
//           symbols; its pointer 8 px clear; over no card, side column or Next.
// every note about a card has the popup's look and pointer; the
//           others keep theirs.
// the library's top card: no name over its picture; pointing names it.
// the copy mark: a gold-rimmed square up on the picture.

import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_LOBBY, type MatchView } from "../../lobby/state";
import { reduceMatch, type MatchState } from "../../match/state";
import { endLifeSteps } from "../motion/lifeTicks";
import { leave, noteOn, point, wordsOf } from "../../testing/test-screen";
import { AbilityPaying } from "./AbilityPaying";
import { CARD_NOTE_W, cardNotePlace, type NoteRect } from "../sigils/ControlNote";
import { NOTCH_DEPTH } from "./pointing";
import { gameText } from "../../testing/gameFiles";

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
const open = (me = "u-1") =>
  render(<GameScreen match={match} me={me} onLeave={() => {}} />).container;

/** A card picture, by its content hash, as the game sends it. */
const ART = "f0".repeat(32);

/** A stack entry as the worker sends it. */
const entry = (id: string, name: string, kind: string, controller: number, over = {}) => ({
  id,
  source: "card:44",
  name,
  description: name,
  kind,
  controller,
  targets: [],
  art: ART,
  manaCost: null,
  ...over,
});
const stackCards = (c: HTMLElement) => [
  ...c.querySelectorAll<HTMLElement>('button[data-zone="stack"]'),
];
const nextLabel = (c: HTMLElement) => c.querySelector<HTMLElement>(".gs-next");
/** The Tab key moves focus to [el], as a player's Tab does. */
function tabTo(el: HTMLElement) {
  fireEvent.keyDown(document.body, { key: "Tab" });
  act(() => el.focus());
}

const CRYPTIC = [
  { text: "Counter target spell.", chosen: true },
  { text: "Return target permanent to its owner's hand.", chosen: false },
  { text: "Tap all creatures your opponents control.", chosen: false },
  { text: "Draw a card.", chosen: true },
];
const BOLT = { id: "stack:3", name: "Lightning Bolt", kind: "spell", controller: 1 };

describe("a modal spell: its picture alone; the Next label names its modes", () => {
  const cast = (over = {}) =>
    send({
      ...over,
      stack: [
        entry("stack:4", "Cryptic Command", "spell", 2, {
          modes: CRYPTIC,
          targets: [{ object: "stack:3" }],
        }),
        entry(BOLT.id, BOLT.name, BOLT.kind, BOLT.controller),
      ],
    });

  it("Bob's Cryptic Command, from Alice's seat: no mode on the card; the label in Bob's red", () => {
    const c = open();
    cast();
    expect(wordsOf(stackCards(c)[0]!)).toBe("");
    const next = nextLabel(c)!;
    expect(wordsOf(next)).toBe(
      "Next Bob's Cryptic Command ◆ Counter target spell. ◆ Draw a card. → your Lightning Bolt",
    );
    expect(next.querySelector(".gs-next-name")!.className).toContain("bf-said-theirs");
  });

  it('the same from Bob\'s seat: "Your Cryptic Command", in gold', () => {
    const c = open("u-2");
    cast({ seat: 2 });
    expect(wordsOf(stackCards(c)[0]!)).toBe("");
    const next = nextLabel(c)!;
    expect(wordsOf(next)).toBe(
      "Next Your Cryptic Command ◆ Counter target spell. ◆ Draw a card. → Alice's Lightning Bolt",
    );
    expect(next.querySelector(".gs-next-name")!.className).toContain("bf-said-mine");
  });

  it("a Collective Brutality mode past two lines is cut; pointing at the label shows it whole", () => {
    const long =
      "Opponent reveals their hand. You choose an instant or sorcery card from it. That player discards that card.";
    // The browser cuts a mode after two lines: its words run past its box.
    const real = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollHeight");
    Object.defineProperty(HTMLElement.prototype, "scrollHeight", {
      configurable: true,
      get(this: HTMLElement) {
        return (this.textContent ?? "").length > 60 ? 5000 : 0;
      },
    });
    try {
      const c = open();
      send({
        stack: [
          entry("stack:4", "Collective Brutality", "spell", 2, {
            modes: [
              { text: long, chosen: true },
              { text: "Target creature gets -2/-2 until end of turn.", chosen: true },
            ],
          }),
        ],
      });
      const next = nextLabel(c)!;
      point(next);
      expect(wordsOf(noteOn(c))).toBe(
        `Next Bob's Collective Brutality ◆ ${long} ◆ Target creature gets -2/-2 until end of turn.`,
      );
    } finally {
      if (real) Object.defineProperty(HTMLElement.prototype, "scrollHeight", real);
    }
  });

  it("a modal spell lower in the stack names its chosen modes in its note", () => {
    const c = open();
    send({
      stack: [
        entry("stack:5", "Lightning Bolt", "spell", 1),
        entry("stack:4", "Cryptic Command", "spell", 2, { modes: CRYPTIC }),
      ],
    });
    point(stackCards(c)[1]!);
    expect(wordsOf(noteOn(c))).toBe("Bob's Cryptic Command ◆ Counter target spell. ◆ Draw a card.");
  });
});

const STORM =
  "Storm (When you cast this spell, copy it for each other spell that was cast before it this turn. You may choose new targets for the copies.)";

describe("no TRIGGER / ABILITY panel over a card's picture", () => {
  it("on the stack, and as it leaves the stack", () => {
    const c = open();
    send({ stack: [entry("stack:7", "Grapeshot", "trigger", 1, { description: STORM })] });
    const card = stackCards(c)[0]!;
    expect(card.querySelector(".bf-stack-whole")).not.toBeNull();
    expect(wordsOf(card)).toBe("");
    send({ stack: [] });
    const ghost = c.querySelector<HTMLElement>('.bf-ghost[data-ghost-of="stack:7"]')!;
    expect(ghost.querySelector(".bf-stack-whole")).not.toBeNull();
    expect(wordsOf(ghost)).toBe("");
  });

  it("the ability's card while it is paid for", () => {
    const view = render(
      <AbilityPaying
        ability={{
          id: "card:40",
          name: "Bonesplitter",
          art: "b.jpg",
          manaCost: "{1}",
          keyword: "Foretell",
        }}
        artUrl={(a) => a}
        face={null}
        pips={null}
      />,
    );
    expect(view.container.querySelector("[data-paying-ability] img")).not.toBeNull();
    expect(wordsOf(view.container)).toBe("");
  });
});

describe("pointing at a trigger or an ability opens its popup", () => {
  const popup = (c: HTMLElement) => {
    const note = noteOn(c)!;
    expect(note.classList.contains("gs-card-note")).toBe(true);
    return {
      heading: wordsOf(note.querySelector(".gs-card-note-kicker")),
      name: note.querySelector<HTMLElement>(".gs-card-note-name")!,
      words: [...note.querySelectorAll(".gs-card-note-said")].map((w) => wordsOf(w)),
      notch: note.querySelector(".gs-card-note-notch"),
    };
  };

  it("your Grapeshot's storm trigger: TRIGGER, your name in gold, the game's words", () => {
    const c = open();
    send({ stack: [entry("stack:7", "Grapeshot", "trigger", 1, { description: STORM })] });
    expect(noteOn(c)).toBeNull();
    point(stackCards(c)[0]!);
    const p = popup(c);
    expect(p.heading).toBe("Trigger");
    expect(wordsOf(p.name)).toBe("Your Grapeshot's trigger");
    expect(p.name.className).toContain("bf-said-mine");
    expect(p.words).toEqual([STORM]);
    expect(p.notch).not.toBeNull();
    leave(stackCards(c)[0]!);
    expect(noteOn(c)).toBeNull();
  });

  it("the same trigger from Bob's seat: Alice's, in red", () => {
    const c = open("u-2");
    send({ seat: 2, stack: [entry("stack:7", "Grapeshot", "trigger", 1, { description: STORM })] });
    point(stackCards(c)[0]!);
    const p = popup(c);
    expect(wordsOf(p.name)).toBe("Alice's Grapeshot's trigger");
    expect(p.name.className).toContain("bf-said-theirs");
  });

  it("Bob's equip: ABILITY, Bob's name in red, the words with mana as symbols", () => {
    const c = open();
    send({
      stack: [
        entry("stack:8", "Bonesplitter", "ability", 2, {
          description: "Equip {1}: Attach to target creature you control.",
        }),
      ],
    });
    point(stackCards(c)[0]!);
    const p = popup(c);
    expect(p.heading).toBe("Ability");
    expect(wordsOf(p.name)).toBe("Bob's Bonesplitter's ability");
    expect(p.name.className).toContain("bf-said-theirs");
    expect(p.words.join(" ")).toContain("{1}");
  });

  it("a trigger tucked behind its own spell, reached with Tab", () => {
    const c = open();
    send({
      stack: [
        entry("stack:9", "Grapeshot", "spell", 1),
        entry("stack:7", "Grapeshot", "trigger", 1, { description: STORM }),
      ],
    });
    tabTo(stackCards(c)[1]!);
    const p = popup(c);
    expect(p.heading).toBe("Trigger");
    expect(wordsOf(p.name)).toBe("Your Grapeshot's trigger");
    tabTo(stackCards(c)[0]!);
    expect(popup(c).heading).toBe("");
    expect(wordsOf(popup(c).name)).toBe("Your Grapeshot");
  });

  it("a trigger the worker sent no words for: the heading and the name only, never a guess", () => {
    const c = open();
    send({ stack: [entry("stack:7", "Grapeshot", "trigger", 1, { description: "" })] });
    point(stackCards(c)[0]!);
    const p = popup(c);
    expect(wordsOf(p.name)).toBe("Your Grapeshot's trigger");
    expect(p.words.join(" ")).not.toContain("Storm");
  });
});

describe("where the popup stands (cardNotePlace)", () => {
  it("in a row of cards: above its card, or below it, never over the next one", () => {
    const card = (i: number, y: number) => ({ x: 700 + i * 130, y, w: 120, h: 168 });
    const over = (a: NoteRect, b: NoteRect) =>
      a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    for (const [y, side] of [
      [500, "above"],
      [20, "below"],
    ] as const) {
      const row = [card(0, y), card(2, y)];
      const at = cardNotePlace(
        card(1, y),
        { x: 0, y: 0, w: 1920, h: 1080 },
        40,
        [],
        undefined,
        row,
      );
      expect(at.side).toBe(side);
      for (const c of [...row, card(1, y)]) expect(over(at.box, c)).toBe(false);
      // Its pointer over the card's middle.
      expect(at.box.x + at.notch * at.scale).toBeCloseTo(890);
    }
  });
  const overlaps = (a: NoteRect, b: NoteRect) =>
    a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  for (const [w, h] of [
    [1920, 1080],
    [2560, 1440],
  ] as const) {
    it(`at ${w} x ${h}: left of the stack card, its tip 8 px (1080 units) clear, over nothing it must leave`, () => {
      const k = h / 1080;
      const layer = { x: 0, y: 0, w, h };
      const card = { x: 1380 * k, y: 330 * k, w: 165 * k, h: 230 * k };
      const rail = { x: 1600 * k, y: 0, w: 320 * k, h };
      const next = { x: 1612 * k, y: 662 * k, w: 259 * k, h: 70 * k };
      const at = cardNotePlace(card, layer, 120, [rail, next]);
      expect(at.side).toBe("left");
      const tip = at.box.x + at.box.w + NOTCH_DEPTH * at.scale;
      expect((card.x - tip) / k).toBeCloseTo(8, 5);
      expect(at.box.w).toBeCloseTo(CARD_NOTE_W * (h / 900), 5);
      for (const clear of [card, rail, next]) expect(overlaps(at.box, clear)).toBe(false);
      // Its middle level with the card's: the pointer aims at the card's middle.
      expect(at.box.y + at.notch * at.scale).toBeCloseTo(card.y + card.h / 2, 5);
    });
  }

  it("near the screen's foot it slides up along its side, the pointer still at the card", () => {
    const layer = { x: 0, y: 0, w: 1920, h: 1080 };
    const card = { x: 1380, y: 900, w: 165, h: 170 };
    const at = cardNotePlace(card, layer, 200, []);
    expect(at.box.y + at.box.h).toBeLessThanOrEqual(1080);
    expect(at.side).toBe("left");
  });
});

describe("one look for a note about a card", () => {
  /** Points at [el]: the note drawn is the card note, pointing at it, naming [name]. */
  function cardNoteOn(c: HTMLElement, el: Element, name: string) {
    point(el);
    const note = noteOn(c)!;
    expect(note.classList.contains("gs-card-note")).toBe(true);
    expect(note.querySelector(".gs-card-note-notch")).not.toBeNull();
    expect(wordsOf(note.querySelector(".gs-card-note-name"))).toBe(name);
    leave(el);
  }

  it("a choice list's card", () => {
    const c = open();
    const elves = card("card:20", 1, "Llanowar Elves", { power: 1, toughness: 1, art: ART });
    send({ battlefield: [elves] });
    ask({
      kind: "chooseSpellAbilityToPlay",
      options: [{ actionId: "play:1", label: "{T}: Add {G}.", objectId: "card:20" }],
    });
    fireEvent.click(c.querySelector<HTMLElement>(".gs-list-choices")!);
    cardNoteOn(c, c.querySelector(".gs-win-group-card img")!, "Llanowar Elves");
  });

  it("an opening-hand card", () => {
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
    const cards = [...c.querySelectorAll<HTMLElement>(".gs-opening-card")];
    cardNoteOn(c, cards[1]!, "Grizzly Bears");
  });

  it("the pile viewer's card, by pointing and by Tab", () => {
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
    const shown = c.querySelector<HTMLElement>(".gs-viewer-card")!;
    cardNoteOn(c, shown, "Lightning Bolt");
    tabTo(shown);
    expect(noteOn(c)!.classList.contains("gs-card-note")).toBe(true);
  });

  it("a spell on the stack: its name, no heading", () => {
    const c = open();
    send({ stack: [entry("stack:4", "Lightning Bolt", "spell", 2)] });
    cardNoteOn(c, stackCards(c)[0]!, "Bob's Lightning Bolt");
    point(stackCards(c)[0]!);
    expect(noteOn(c)!.querySelector(".gs-card-note-kicker")).toBeNull();
  });

  it("a note that is not about a card keeps its look", () => {
    const c = open();
    send();
    point(c.querySelector(".pa-report-coin")!);
    expect(noteOn(c)!.classList.contains("gs-card-note")).toBe(false);
    expect(noteOn(c)!.querySelector(".gs-card-note-notch")).toBeNull();
  });
});

describe("the library's top card", () => {
  it("Grapeshot on top (Courser of Kruphix): no name over its picture; pointing names it", () => {
    const c = open();
    send({
      libraryTop: [card("card:70", 1, "Grapeshot", { zone: "library", art: ART, public: true })],
    });
    const top = c.querySelector<HTMLElement>("[data-library-top]")!;
    expect(wordsOf(top)).toBe("");
    point(top);
    const note = noteOn(c)!;
    expect(note.classList.contains("gs-card-note")).toBe(true);
    expect(wordsOf(note)).toBe("Grapeshot Top of your library");
  });
});

describe("the copy mark: a gold-rimmed square up on the picture", () => {
  const css = gameText("battlefield.css");
  const rule = (sel: string) => {
    const at = css.indexOf(`${sel} {`);
    expect(at, sel).toBeGreaterThan(-1);
    return css.slice(at, css.indexOf("}", at));
  };
  const share = (text: string, prop: string) =>
    Number(new RegExp(`${prop}: calc\\(var\\(--card-h\\) \\* ([\\d.]+)\\)`).exec(text)?.[1]);

  it("a storm copy with its picture: the mark has its gold rim and lies within the picture", () => {
    const c = open();
    send({
      stack: [entry("stack:12", "Grapeshot", "spell", 1, { copy: true, copyOf: "stack:11" })],
    });
    const mark = stackCards(c)[0]!.querySelector<HTMLElement>("[data-copy-mark]")!;
    expect(mark.classList.contains("bf-copy-on-picture")).toBe(true);
    expect(rule(".bf-copy-on-stack")).toMatch(
      /border: var\(--border-2\) solid var\(--c-gold-line\)/,
    );
    // The mark is 0.17 of the card high (the card marks' size); the picture runs from about
    // 0.11 to 0.55 of a card's height, the printed words below it.
    const top = share(rule(".bf-copy-on-picture"), "top");
    expect(top).toBeGreaterThanOrEqual(0.11);
    expect(top + 0.17).toBeLessThanOrEqual(0.55);
  });
});
