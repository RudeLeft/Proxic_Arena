// @vitest-environment jsdom

// Spec 0266 (Decision 134, Canvas 65) -- the 13 taste notes, on the real game
// screen (its socket replaced, handed the worker's frames), read as a player
// reads it (TEST-014).
//
// F-0266-1   List choices: the last row starts at the left.
// F-0266-2   "Choose X" opens at 0.
// F-0266-3   target windows say what and how many.
// F-0266-6   the other player's arriving spell wears their red from the start.
// F-0266-4   a modal spell's later target windows use their mode's words.
// F-0266-7   Resolve and the Next label appear together.
// F-0266-9   a table card with no picture: its name on its colour, its marks.
// F-0266-10  the Next label names targets with whose, in their owner's colour.
// F-0266-12  small pictures in windows show the whole name.

import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_LOBBY, type MatchView } from "../lobby/state";
import { reduceMatch, type MatchState } from "../match/state";
import { endLifeSteps } from "./lifeTicks";
import { wordsOf } from "../testing/test-screen";
import { readFileSync } from "node:fs";
import { join } from "node:path";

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
  matchId: "m-266",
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
const nextLabel = (c: HTMLElement) => c.querySelector<HTMLElement>(".gs-next");
function actOf(c: HTMLElement): HTMLElement {
  const boxes = c.querySelectorAll<HTMLElement>(".gs-rail .gs-act, .gs-rail .gs-waiting");
  expect(boxes).toHaveLength(1);
  return boxes[0]!;
}

describe("F-0266-2 · Choose X opens at 0", () => {
  const values = Array.from({ length: 9 }, (_, i) => i);
  it("Fireball with nine lands: 0, the minus greyed, the button and the most you can pay", () => {
    const c = open();
    send({
      hand: [
        card("card:7", 1, "Fireball", {
          kind: "sorcery",
          types: "Sorcery",
          power: null,
          toughness: null,
        }),
      ],
    });
    ask({
      kind: "announceRequirements",
      prompt: "Choose X for Fireball.",
      about: { name: "Fireball", kind: "spell", from: "hand" },
      arrange: {
        number: {
          values,
          canMake: 9,
          says: "Fireball deals X damage divided evenly, rounded down, among any number of targets.",
        },
      },
      options: values.map((n) => ({
        actionId: `number:${n}`,
        label: String(n),
        objectId: null,
        payable: true,
        cost: n === 0 ? "{R}" : `{${n}}{R}`,
      })),
    });
    const win = c.querySelector<HTMLElement>(".gs-dial")!.closest<HTMLElement>(".gs-win")!;
    expect(wordsOf(win.querySelector(".gs-dial-n"))).toBe("0");
    expect(win.querySelectorAll<HTMLButtonElement>(".gs-dial-step")[0]!.disabled).toBe(true);
    expect(wordsOf(win.querySelector(".gs-dial-go"))).toBe("Cast Fireball with X = 0");
    expect(wordsOf(win.querySelector(".gs-dial-cost"))).toBe("Cost: {R}");
    expect(wordsOf(win)).toContain("Most You Can Pay: 8");
    expect(socket.answers).toEqual([]);
  });
});

/** The open question window (one at a time). */
const windowOf = (c: HTMLElement) => c.querySelector<HTMLElement>(".gs-win")!;
const titleOf = (c: HTMLElement) => wordsOf(windowOf(c).querySelector(".gs-question-title"));
const buttonsOf = (c: HTMLElement) =>
  [...windowOf(c).querySelectorAll<HTMLButtonElement>(".gs-win-btn")].map((b) => ({
    words: wordsOf(b),
    gold: b.className.includes("gs-win-btn-main"),
  }));

describe("F-0266-3 · target windows say what and how many", () => {
  const bears = card("card:62", 2, "Grizzly Bears");
  const fireball = (chosen: string[]) => ({
    kind: "chooseTargetsFor",
    prompt: "Fireball deals 8 damage divided evenly, rounded down, among any number of targets.",
    about: { name: "Fireball", kind: "spell", from: "hand" },
    arrange: {
      targets: {
        chosen,
        enough: true,
        more: 8 - chosen.length,
        least: 0,
        most: 8,
        cancel: "target:cancel",
      },
    },
    options: [
      { actionId: "target:card:62", label: "Grizzly Bears", objectId: "card:62" },
      { actionId: "target:player:2", label: "Bob", objectId: "player:2" },
      { actionId: "target:cancel", label: "Cancel", objectId: null },
    ],
  });

  it('Fireball, up to 8: "Choose up to 8 targets", "None chosen yet", an outlined "Cast with no target"', () => {
    const c = open();
    send({ battlefield: [bears] });
    ask(fireball([]));
    expect(titleOf(c)).toBe("Choose Up to 8 Targets");
    expect(wordsOf(windowOf(c).querySelector(".gs-pick-count"))).toBe("None chosen yet");
    const buttons = buttonsOf(c);
    expect(buttons.find((b) => b.words === "Cast with No Target")).toEqual({
      words: "Cast with No Target",
      gold: false,
    });
    expect(buttons.some((b) => b.gold)).toBe(false);
  });

  it('after two picks: "2 chosen" and a gold "Done with 2 targets"', () => {
    const c = open();
    send({ battlefield: [bears] });
    ask(fireball(["card:62", "player:2"]));
    expect(wordsOf(windowOf(c).querySelector(".gs-pick-count"))).toBe("2 chosen");
    expect(buttonsOf(c).filter((b) => b.gold)).toEqual([
      { words: "Done with 2 Targets", gold: true },
    ]);
  });

  it('a window needing exactly two keeps "1 of 2"', () => {
    const c = open();
    send({ battlefield: [bears] });
    ask({
      ...fireball(["card:62"]),
      arrange: {
        targets: { chosen: ["card:62"], enough: false, more: 1, least: 2, most: 2, cancel: null },
      },
    });
    expect(wordsOf(windowOf(c).querySelector(".gs-pick-count"))).toBe("1 of 2");
  });

  it('Reanimate: "Choose a creature card", the sentence said at most once', () => {
    const c = open();
    send({
      graveyard: [card("card:70", 1, "Grizzly Bears", { zone: "graveyard" })],
      casting: [{ id: "casting", seat: 1, name: "Reanimate", art: ART, manaCost: "{B}" }],
    });
    ask({
      kind: "chooseTargetsFor",
      prompt:
        "Reanimate: Put target creature card from a graveyard onto the battlefield under your control.",
      about: { name: "Reanimate", kind: "spell", from: "hand" },
      arrange: {
        targets: { chosen: [], enough: false, more: 1, least: 1, most: 1, cancel: "target:cancel" },
      },
      options: [
        { actionId: "target:card:70", label: "Grizzly Bears", objectId: "card:70" },
        { actionId: "target:cancel", label: "Cancel", objectId: null },
      ],
    });
    expect(titleOf(c)).toBe("Choose a Creature Card");
    const said = wordsOf(windowOf(c));
    expect(said.split("Choose a target creature card.").length - 1).toBeLessThanOrEqual(1);
  });

  it('Hyena Umbra: "Choose a creature to enchant"', () => {
    const c = open();
    send({ battlefield: [bears] });
    ask({
      kind: "chooseTargetsFor",
      prompt: "Hyena Umbra: Enchant creature",
      about: { name: "Hyena Umbra", kind: "spell", from: "hand" },
      arrange: {
        targets: { chosen: [], enough: false, more: 1, least: 1, most: 1, cancel: "target:cancel" },
      },
      options: [
        { actionId: "target:card:62", label: "Grizzly Bears", objectId: "card:62" },
        { actionId: "target:cancel", label: "Cancel", objectId: null },
      ],
    });
    expect(titleOf(c)).toBe("Choose a Creature to Enchant");
  });
});

describe("F-0266-4 · a modal spell's every target window uses its mode's words", () => {
  const bears = card("card:62", 2, "Grizzly Bears");
  const brutality = (prompt: string) => ({
    kind: "chooseTargetsFor",
    prompt,
    about: { name: "Collective Brutality", kind: "spell", from: "hand" },
    arrange: {
      targets: { chosen: [], enough: false, more: 1, least: 1, most: 1, cancel: null, mode: true },
    },
    options: [{ actionId: "target:card:62", label: "Grizzly Bears", objectId: "card:62" }],
  });

  it('the second target window: "Target creature gets -2/-2 until end of turn"', () => {
    const c = open();
    send({ battlefield: [bears] });
    ask(brutality("Collective Brutality: Target creature gets -2/-2 until end of turn."));
    expect(titleOf(c)).toBe("Target creature gets -2/-2 until end of turn");
  });

  it('the third: "Target opponent loses 2 life and you gain 2 life"', () => {
    const c = open();
    send({ battlefield: [bears] });
    ask({
      ...brutality("Collective Brutality: Target opponent loses 2 life and you gain 2 life."),
      options: [{ actionId: "target:player:2", label: "Bob", objectId: "player:2" }],
    });
    expect(titleOf(c)).toBe("Target opponent loses 2 life and you gain 2 life");
  });
});

describe("F-0266-7 · Resolve and the Next label appear together", () => {
  it("Bob's Fireball still arriving: no Resolve and no label; on landing both, in one render", () => {
    const c = open();
    send();
    send({ stack: [entry("stack:5", "Fireball", "spell", 2, { x: 3 })], prioritySeat: 1 });
    ask({ kind: "chooseSpellAbilityToPlay" });
    // On its way: the act button offers no Resolve, and no label names it.
    expect(wordsOf(actOf(c))).not.toContain("Resolve");
    expect(nextLabel(c)).toBeNull();
    act(() => {
      vi.advanceTimersByTime(30_000);
    });
    // Landed: both at once.
    expect(wordsOf(actOf(c))).toContain("Resolve");
    expect(wordsOf(nextLabel(c))).toBe("Next Bob's Fireball");
  });
});

describe("F-0266-10 · the Next label names each target with whose it is, in its owner's colour", () => {
  /** The label's target parts: each name's words and its colour. */
  const toned = (c: HTMLElement) =>
    [...nextLabel(c)!.querySelectorAll<HTMLElement>(".gs-next-at span[class^='bf-said']")].map(
      (el) => `${el.textContent} ${el.className.replace("bf-said-", "")}`,
    );
  const grapeshot = (seat: number) =>
    entry("stack:3", "Grapeshot", "spell", seat, { copy: true, copyOf: "stack:1" });

  it("Bob's Counterspell at a copy of Alice's Grapeshot: \"a copy of your Grapeshot\", gold", () => {
    const c = open();
    send({
      stack: [
        entry("stack:9", "Counterspell", "spell", 2, { targets: [{ object: "stack:3" }] }),
        grapeshot(1),
        entry("stack:1", "Grapeshot", "spell", 1),
      ],
    });
    act(() => {
      vi.advanceTimersByTime(30_000);
    });
    expect(wordsOf(nextLabel(c))).toBe("Next Bob's Counterspell → a copy of your Grapeshot");
    expect(toned(c)).toEqual(["your Grapeshot mine"]);
  });

  it("the same from Bob's seat: \"a copy of Alice's Grapeshot\", red", () => {
    const c = open("u-2");
    send({
      seat: 2,
      stack: [
        entry("stack:9", "Counterspell", "spell", 2, { targets: [{ object: "stack:3" }] }),
        grapeshot(1),
        entry("stack:1", "Grapeshot", "spell", 1),
      ],
    });
    act(() => {
      vi.advanceTimersByTime(30_000);
    });
    expect(wordsOf(nextLabel(c))).toBe("Next Your Counterspell → a copy of Alice's Grapeshot");
    expect(toned(c)).toEqual(["Alice's Grapeshot theirs"]);
  });

  it("table cards and players: whose, in their owner's colour", () => {
    const c = open();
    send({
      battlefield: [card("card:20", 2, "Serra Angel"), card("card:21", 1, "Grizzly Bears")],
      stack: [entry("stack:4", "Lightning Bolt", "spell", 1, { targets: [{ object: "card:20" }] })],
    });
    act(() => {
      vi.advanceTimersByTime(30_000);
    });
    expect(wordsOf(nextLabel(c))).toBe("Next Your Lightning Bolt → Bob's Serra Angel");
    expect(toned(c)).toEqual(["Bob's Serra Angel theirs"]);
    send({
      battlefield: [card("card:20", 2, "Serra Angel"), card("card:21", 1, "Grizzly Bears")],
      stack: [
        entry("stack:6", "Hyena Umbra", "spell", 1, { targets: [{ object: "card:21" }] }),
        entry("stack:5", "Fireball", "spell", 2, { targets: [{ player: 1 }, { player: 2 }] }),
      ],
    });
    act(() => {
      vi.advanceTimersByTime(30_000);
    });
    expect(wordsOf(nextLabel(c))).toBe("Next Your Hyena Umbra → your Grizzly Bears");
    expect(toned(c)).toEqual(["your Grizzly Bears mine"]);
  });
});

/** game.css's rules, selectors and declarations (comments out). */
const css = readFileSync(join(__dirname, "game.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
  selector: m[1]!.trim(),
  body: m[2]!,
}));
/** Every value game.css gives [prop] on [el], in the file's order. */
const declared = (el: Element, prop: string) =>
  rules
    .filter((r) => {
      try {
        return el.matches(r.selector);
      } catch {
        return false;
      }
    })
    .map((r) => new RegExp(`(?:^|[;\\s])${prop}:\\s*([^;]+)`).exec(r.body)?.[1]?.trim())
    .filter(Boolean);

describe("F-0266-1 · List choices: every row starts at the left, the last too", () => {
  it("seven cards' groups: the wrapped last row is not centred", () => {
    const c = open();
    const names = ["Bonesplitter", "Pacifism", "Grizzly Bears", "Shock", "Opt", "Duress", "Ponder"];
    send({ hand: names.map((n, i) => card(`card:${80 + i}`, 1, n)) });
    ask({
      kind: "chooseSpellAbilityToPlay",
      options: names.map((n, i) => ({
        actionId: `play:card:${80 + i}`,
        label: `${n} · {1}`,
        objectId: `card:${80 + i}`,
      })),
    });
    fireEvent.click(c.querySelector<HTMLElement>(".gs-list-choices")!);
    const groups = c.querySelector<HTMLElement>(".gs-win-groups")!;
    expect(groups.querySelectorAll(".gs-win-group")).toHaveLength(7);
    // A wrapping row (flex-wrap) whose rows are not centred starts each at the left edge.
    expect(declared(groups, "justify-content")).not.toContain("center");
  });
});

describe("F-0266-6 · the other player's arriving spell wears their red from the start", () => {
  const shock = (faceUp: boolean) =>
    card("card:61", 2, "Shock", {
      kind: "instant",
      types: "Instant",
      power: null,
      toughness: null,
      manaCost: "{R}",
      known: faceUp,
      art: ART,
    });
  /** The edge game.css draws on a cast card (its last rule wins). */
  const edgeOf = (el: Element) => declared(el, "--gs-cast-edge").at(-1);
  for (const [me, seat, edge] of [
    ["u-1", 1, "var(--c-theirs)"],
    ["u-2", 2, "var(--c-gold-edge)"],
  ] as const) {
    it(`Bob's Shock seen by ${seat === 1 ? "Alice: red" : "Bob, its caster: gold"} while paid for and once cast`, () => {
      const c = open(me);
      const board = (over: Record<string, unknown>) =>
        send({ seat, activeSeat: 2, ...(seat === 2 ? { hand: [] } : {}), ...over });
      board({});
      // Being paid for: Alice sees its back, Bob its face (spec 0044).
      board({ casting: [shock(seat === 2)] });
      const rising = c.querySelector<HTMLElement>(".gs-cast")!;
      expect(
        rising.querySelector(seat === 1 ? ".gs-cast-back" : ".gs-cast-picture"),
      ).not.toBeNull();
      expect(edgeOf(rising)).toBe(edge);
      // Cast: on the stack, the arriving card turns over and settles, the same edge.
      board({ stack: [entry("stack:61", "Shock", "spell", 2, { source: "card:61" })] });
      const arriving = c.querySelector<HTMLElement>(".gs-cast")!;
      expect(edgeOf(arriving)).toBe(edge);
      // The stack card it lands on: the same colour (spec 0181's stack edge).
      const slot = c.querySelector<HTMLElement>('button[data-zone="stack"]')!;
      expect(slot.className).toContain(seat === 1 ? "bf-stack-theirs" : "bf-stack-mine");
    });
  }
});
