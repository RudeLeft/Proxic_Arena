// @vitest-environment jsdom

// The owner's choice: one system for the player plate: every
// mark a row, in one order, the same in the list; at most six rows, five while
// mana floats; a note when pointed at; the sticker sheets; floating mana on its
// own line; nothing jumps. The real game screen, its socket replaced, handed
// the boards the worker sends, from both seats and a spectator.

import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_LOBBY, type MatchView } from "../../lobby/state";
import type { PlayerState } from "../../match/board";
import { asPlayerStates } from "../../match/readBoard";
import { reduceMatch, type MatchState } from "../../match/state";
import { endLifeSteps } from "../motion/lifeTicks";
import { plateNotePlace } from "../sigils/ControlNote";
import {
  FOUR_PILES,
  INNER_LEFT,
  INNER_W,
  PILES,
  PLATE_BOTTOM,
  PLATE_LEFT,
  PLATE_TOP,
  PLATE_W,
} from "./plate";
import {
  RING_WORDS,
  completedLine,
  howLong,
  manaLines,
  meaning,
  plateMarks,
  rimOf,
  rowsOf,
  sourceLine,
  type Who,
} from "./plateMarks";
import { PlateFace } from "./PlateFace";
import { ROW_MS } from "./PlateRows";
import { symbolUrl } from "../card/ManaCost";
import { TestPlate, plainPlayer } from "./testPlate";
import { RIM_COLOUR } from "../sigils/sigils";
import { COLOUR } from "../look/colours";
import { withLookTokens } from "../look/lookTokens";
import { gameText } from "../../testing/gameFiles";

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

type Recorded = {
  element: Element;
  frames: Keyframe[];
  options: KeyframeAnimationOptions;
  animation: { onfinish: null | (() => void) };
};
let animations: Recorded[] = [];
let still = false;
beforeEach(() => {
  animations = [];
  still = false;
  endLifeSteps();
  window.sessionStorage.clear();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("reduce") ? still : false,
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
  Element.prototype.animate = function (this: Element, frames: Keyframe[], options: unknown) {
    const animation = {
      cancel() {},
      finish() {},
      onfinish: null,
      oncancel: null,
      playState: "running",
      currentTime: 0,
      playbackRate: 1,
      effect: { getComputedTiming: () => ({ endTime: 0, iterations: 1 }) },
      updatePlaybackRate: () => {},
    } as unknown as Animation & { onfinish: null | (() => void) };
    animations.push({
      element: this,
      frames,
      options: (typeof options === "number" ? { duration: options } : options) as never,
      animation,
    });
    return animation;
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
  matchId: "m-250",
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
const alice = (over: Record<string, unknown> = {}) => ({
  seat: 1,
  name: "Alice",
  life: 20,
  handCount: 3,
  libraryCount: 41,
  ...over,
});
const bob = { seat: 2, name: "Bob", life: 20, handCount: 5, libraryCount: 44 };
function state(seat: number | null, over: Record<string, unknown> = {}): Record<string, unknown> {
  revision += 1;
  return {
    stateRevision: revision,
    gameEpoch: 1,
    turn: 4,
    phase: "MAIN1",
    activeSeat: 1,
    ...(seat === null ? { spectator: true, viewFrom: 1 } : { seat }),
    players: [alice(), bob],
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
// As the worker sends them (the Lab's check-player-sigils.py saw these).
const LEYLINE = { kind: "hexproof", from: "Leyline of Sanctity", how: "while" };
const GRACE = { kind: "cantLose", from: "Angel's Grace", how: "eot" };
const TEFERI_LIFE = {
  kind: "lifeCantChange",
  from: "Teferi's Protection",
  how: "nextTurn",
  until: 1,
};
const TEFERI_PRO = { kind: "protection", what: "everything" };
const withStates = (seat: number | null, states: unknown[], over: Record<string, unknown> = {}) =>
  state(seat, { players: [alice({ states, ...over }), bob], ...over });

const plate = (c: HTMLElement, seat: number) =>
  c.querySelector<HTMLElement>(`.gs-seat[data-seat="${seat}"]`)!;
/** The kinds of the rows drawn on a plate, top to bottom. */
const rows = (c: HTMLElement, seat: number) =>
  [...plate(c, seat).querySelectorAll<HTMLElement>("button.gs-mark:not(.gs-mark-gone)")].map(
    (r) => r.dataset.mark,
  );
const row = (c: HTMLElement, kind: string) =>
  c.querySelector<HTMLElement>(`button.gs-mark[data-mark="${kind}"]`)!;
const list = () => document.querySelector<HTMLElement>(".gs-status-list");
const note = () => document.querySelector<HTMLElement>(".gs-player-note");

function open(seat: number | null) {
  const holder = document.body.appendChild(document.createElement("div"));
  holder.className = "gs-popouts";
  const view = render(
    <GameScreen
      match={match}
      me={seat === 2 ? "u-2" : seat === 1 ? "u-1" : "u-9"}
      onLeave={() => {}}
    />,
  );
  send(state(seat));
  return view;
}
afterEach(() => {
  document.querySelectorAll(".gs-popouts").forEach((h) => h.remove());
});

const who = (over: Partial<Who> = {}): Who => ({
  name: "Alice",
  you: false,
  names: { 1: "Alice", 2: "Bob" },
  viewer: 2,
  ...over,
});
const s = (x: Record<string, unknown>) => x as unknown as PlayerState;

const facts = (over: Partial<Parameters<typeof plateMarks>[0]> = {}) => ({
  player: plainPlayer(),
  who: who(),
  poison: 0,
  prevent: 0,
  emblems: [],
  curses: [],
  triggers: [],
  ...over,
});
/** Every kind of mark at once. */
const EVERYTHING = plainPlayer({
  counters: [
    { name: "TICKET", count: 2 },
    { name: "OIL", count: 2 },
    { name: "EXPERIENCE", count: 3 },
    { name: "ENERGY", count: 6 },
    { name: "RAD", count: 2 },
    { name: "POISON", count: 4 },
  ],
  designations: ["initiative", "city's blessing", "monarch"],
  ringTempted: 2,
  coolness: 60,
  command: ["The Ring", "Emblem — Liliana, Defiant Necromancer", "Undercity (room: Forge)"],
  commandIds: ["card:80", "card:81", "card:82"],
  commandWords: [
    { name: "The Ring" },
    { name: "Emblem — Liliana, Defiant Necromancer", says: "Whenever a creature dies, return it." },
    {
      name: "Undercity",
      rooms: [
        { name: "Forge", says: "Put two +1/+1 counters.", next: ["Trap!"], here: true },
        { name: "Trap!", says: "Target player loses 5 life.", next: [], here: false },
      ],
    },
  ],
  dungeonsCompleted: ["Tomb of Annihilation"],
  stickerSheets: [
    {
      name: "Eldrazi Guacamole Tightrope",
      stickers: [{ key: "a", kind: "name", says: "Tightrope", used: true }],
    },
  ],
  states: [
    { kind: "noMaxHand" },
    { kind: "extraLand", n: 1 },
    { kind: "speed", n: 2 },
    LEYLINE,
    GRACE,
    TEFERI_LIFE,
  ],
} as never);
const CURSE = { id: "card:90", name: "Curse of Thirst", rulesText: "Deals damage." } as never;

describe("every mark is a row, in one order", () => {
  it("counts, then titles, then rules, whatever order the game sends them in", () => {
    const all = plateMarks(facts({ player: EVERYTHING, poison: 4, prevent: 3, curses: [CURSE] }));
    expect(all.map((m) => [m.name, m.n])).toEqual([
      ["Poison", "4"],
      ["Rad", "2"],
      ["Energy", "6"],
      ["Experience", "3"],
      ["Tickets", "2"],
      ["Oil counters", "2"],
      ["The Ring", "2"],
      ["Speed", "2"],
      ["Coolness", "60%"],
      ["Monarch", undefined],
      ["Initiative", undefined],
      ["City's blessing", undefined],
      ["Dungeon", "1"],
      ["Liliana emblem", undefined],
      ["Curse of Thirst", undefined],
      ["Stickers", undefined],
      ["Can't be targeted", undefined],
      ["Can't lose", undefined],
      ["Life can't change", undefined],
      ["Prevent damage", "3"],
      ["More lands", "+1"],
      ["No hand limit", undefined],
    ]);
    // Every one says what it means.
    for (const m of all) expect(m.lines.length, m.name).toBeGreaterThan(0);
  });

  it("violet hurts you, ice protects you, bone is the rest, never gold", () => {
    const of = (rim: string) =>
      plateMarks(facts({ player: EVERYTHING, poison: 4, prevent: 3, curses: [CURSE] }))
        .filter((m) => rimOf(m.kind) === rim)
        .map((m) => m.kind);
    expect(of("violet")).toEqual(["poison", "rad", "curse"]);
    expect(of("ice")).toEqual(["target", "cantLose", "lifeCantChange", "prevent"]);
    expect(RIM_COLOUR.bone).not.toBe(COLOUR.gold);
  });

  it("several of a kind: a row each, as the game has them; any number of lands is ∞", () => {
    const two = plateMarks(
      facts({
        player: plainPlayer({
          command: ["Emblem — Sorin, Lord of Innistrad", "Emblem — Domri Rade", "Odd Piece"],
          states: [{ kind: "extraLand", what: "any" }],
        }),
      }),
    );
    expect(two.map((m) => m.name)).toEqual([
      "Sorin emblem",
      "Domri Rade emblem",
      "Odd Piece",
      "More lands",
    ]);
    expect(two[3]!.n).toBe("∞");
    expect(new Set(two.map((m) => m.key)).size).toBe(4);
  });

  it("the parser keeps only known states, and no 'how long' without a card", () => {
    expect(asPlayerStates(undefined)).toBeUndefined();
    expect(asPlayerStates([])).toBeUndefined();
    expect(
      asPlayerStates([
        { kind: "flying" },
        { kind: "shroud", how: "eot" },
        TEFERI_LIFE,
        { kind: "cantLose", from: "Platinum Angel", how: "sometimes" },
      ]),
    ).toEqual([{ kind: "shroud" }, TEFERI_LIFE, { kind: "cantLose", from: "Platinum Angel" }]);
  });

  it("from the other seat: the row on Alice's plate, none on Bob's; gone when the game stops sending it", () => {
    const c = open(2).container;
    expect(rows(c, 1)).toEqual([]);
    send(withStates(2, [LEYLINE]));
    expect(rows(c, 1)).toEqual(["target"]);
    expect(rows(c, 2)).toEqual([]);
    expect(row(c, "target").textContent).toBe("Can't be targeted");
    expect(row(c, "target").querySelector(".bf-rim-ice svg path")).toBeTruthy();
    send(state(2));
    expect(rows(c, 1)).toEqual([]);
  });

  it("life can't change stays for every board it is sent (item 10)", () => {
    const c = open(1).container;
    send(withStates(1, [TEFERI_PRO, TEFERI_LIFE]));
    send(
      withStates(1, [TEFERI_PRO, TEFERI_LIFE], { turn: 5, activeSeat: 2, phase: "COMBAT_DAMAGE" }),
    );
    expect(rows(c, 1)).toEqual(["target", "lifeCantChange"]);
    send(state(1, { turn: 6 }));
    expect(rows(c, 1)).toEqual([]);
  });
});

describe("at most six rows, five while mana floats", () => {
  const all = plateMarks(facts({ player: EVERYTHING, poison: 4, prevent: 3, curses: [CURSE] }));

  it("more than fit: the ones that matter most, still in the one order, and the rest behind See all", () => {
    expect(rowsOf(all.slice(0, 6), 6)).toEqual({ rows: all.slice(0, 6), folded: [] });
    const six = rowsOf(all, 6);
    expect(six.rows.map((m) => m.kind)).toEqual([
      "poison",
      "monarch",
      "initiative",
      "target",
      "cantLose",
    ]);
    expect(six.folded).toEqual(all.filter((m) => !six.rows.includes(m)));
    expect(rowsOf(all, 5).rows.map((m) => m.kind)).toEqual([
      "poison",
      "monarch",
      "target",
      "cantLose",
    ]);
  });

  it("the plate: five rows and See all naming the rest, one fewer with mana; See all opens everything", () => {
    const view = render(<TestPlate player={EVERYTHING} />);
    const c = view.container;
    expect(rows(c, 1)).toHaveLength(5);
    const more = c.querySelector<HTMLElement>(".gs-mark-more")!;
    // The owner's choice: the button names every mark behind it, no count.
    expect(more.querySelector("b")!.textContent).toBe("See All");
    expect(more.querySelector("span")!.textContent).toBe(
      "Rad, Energy, Experience, Tickets, Oil counters, The Ring, Speed, Coolness, City's blessing, Dungeon, Liliana emblem, Stickers, Life can't change, More lands, No hand limit",
    );
    view.rerender(<TestPlate player={{ ...EVERYTHING, manaPool: { R: 2 } }} />);
    expect(rows(c, 1)).toHaveLength(4);
    fireEvent.click(more);
    expect(list()!.querySelectorAll("[data-list-mark]")).toHaveLength(20);
    fireEvent.click(more);
    expect(list()).toBeNull();
  });

  it("your rows stand above the plate's head, the other player's below their piles", () => {
    const c = open(1).container;
    send(
      state(1, {
        players: [alice({ designations: ["monarch"] }), { ...bob, designations: ["initiative"] }],
      }),
    );
    const order = (seat: number) =>
      [...plate(c, seat).querySelectorAll(".gs-marks, .gs-seat-head, .gs-zones")].map(
        (el) => el.classList[0],
      );
    expect(order(1)).toEqual(["gs-marks", "gs-seat-head", "gs-zones"]);
    expect(order(2)).toEqual(["gs-seat-head", "gs-zones", "gs-marks"]);
  });
});

describe("pointing at a row says what it means", () => {
  it("its name, what it means and its card and how long, in the pop-out layer", () => {
    const c = open(2).container;
    send(withStates(2, [LEYLINE]));
    fireEvent.pointerEnter(row(c, "target"));
    expect(note()!.closest(".gs-popouts")).not.toBeNull();
    expect(note()!.textContent).toBe(
      "Can't be targetedSpells and abilities you control can't target Alice.From Leyline of Sanctity, while it stays.",
    );
    fireEvent.pointerLeave(row(c, "target"));
    expect(note()).toBeNull();
    fireEvent.pointerEnter(row(c, "target"), { pointerType: "touch" });
    expect(note(), "a touch has no pointing").toBeNull();
  });

  it("the monarch, and floating mana with the cards that made it", () => {
    const c = open(1).container;
    send(
      state(1, {
        players: [
          alice({
            designations: ["monarch"],
            manaPool: { R: 2 },
            manaFrom: [
              { colour: "R", from: "card:1", turn: 4 },
              { colour: "R", from: "card:2", turn: 4 },
            ],
          }),
          bob,
        ],
      }),
    );
    fireEvent.pointerEnter(row(c, "monarch"));
    expect(note()!.textContent).toContain(
      "You draw a card at the end of your turn. Deal combat damage to you to take it.",
    );
    fireEvent.pointerLeave(row(c, "monarch"));
    fireEvent.pointerEnter(plate(c, 1).querySelector(".gs-mana")!);
    expect(note()!.textContent).toContain("Gone when this step ends.");
  });

  it("the mana's cards are named only when the game knows them all", () => {
    const player = {
      manaPool: { R: 2, G: 1 },
      manaFrom: [
        { colour: "R", from: "card:1" },
        { colour: "R", from: "card:2" },
        { colour: "G", from: "card:9" },
      ],
    } as never;
    const names: Record<string, string> = { "card:1": "Mountain", "card:2": "Dark Ritual" };
    expect(manaLines(player, (id) => names[id])).toEqual(["{R} 2 from Mountain and Dark Ritual."]);
  });

  it("how long, in words: whose next turn from each seat, and a spectator's", () => {
    const life = s(TEFERI_LIFE);
    expect(howLong(life, who({ you: true, viewer: 1 }))).toBe("until your next turn");
    expect(howLong(life, who())).toBe("until Alice's next turn");
    expect(howLong(life, who({ viewer: null }))).toBe("until Alice's next turn");
    expect(howLong(s(GRACE), who())).toBe("until end of turn");
    expect(howLong(s({ kind: "cantLose", from: "X", how: "game" }), who())).toBe(
      "for the rest of the game",
    );
    // No card, no source line: never guessed.
    expect(sourceLine(s(TEFERI_PRO), who())).toBeNull();
    expect(meaning(s(TEFERI_PRO), who({ you: true }))).toBe(
      "Protection from everything: nothing can target you, and all damage to you is prevented.",
    );
    expect(meaning(s(LEYLINE), who({ viewer: null }))).toBe(
      "Spells and abilities Alice's opponents control can't target Alice.",
    );
  });

  it("dungeons completed, each named once with how many times", () => {
    expect(
      completedLine(
        ["Tomb of Annihilation", "Lost Mine of Phandelver", "Tomb of Annihilation"],
        who(),
      ),
    ).toBe("Alice completed Tomb of Annihilation twice and Lost Mine of Phandelver.");
    expect(completedLine(["Undercity"], who({ you: true }))).toBe("You completed Undercity.");
  });
});

describe("what was shown for a row that went does not come back by itself", () => {
  it("the note of floating mana spent under the pointer", () => {
    const c = open(1).container;
    const mana = (R: number) => send(state(1, { players: [alice({ manaPool: { R } }), bob] }));
    mana(2);
    fireEvent.pointerEnter(c.querySelector('[data-row="mana"]')!, { pointerType: "mouse" });
    expect(note()?.textContent).toContain("Floating mana");
    mana(0);
    expect(note()).toBeNull();
    mana(1);
    expect(note()).toBeNull();
  });
  it("the list, when its last mark went", () => {
    const c = open(1).container;
    send(withStates(1, [LEYLINE]));
    fireEvent.click(row(c, "target"));
    expect(list()).not.toBeNull();
    send(withStates(1, []));
    send(withStates(1, [LEYLINE]));
    expect(rows(c, 1)).toEqual(["target"]);
    expect(list()).toBeNull();
  });
});

describe("the picture's note", () => {
  const face = (userId: string, you = false) => {
    document.body.appendChild(document.createElement("div")).className = "gs-popouts";
    const lobby = {
      ...EMPTY_LOBBY,
      standings: {
        podium: ["u-1", "u-2"].map((id) => ({ userId: id })),
        last: null,
        belt: "u-1",
      },
    } as unknown as typeof EMPTY_LOBBY;
    const view = render(
      <PlateFace lobby={lobby} userId={userId} name="Alice" you={you} dropped={false} />,
    );
    const el = view.container.querySelector(".gs-life-face")!;
    // The plate's own picture is plain: no place, no Belt.
    expect(el.textContent).toBe("");
    expect(el.querySelector(".pa-rank, .pa-belt-mark")).toBeNull();
    fireEvent.pointerEnter(el, { pointerType: "mouse" });
    const lines = [...note()!.querySelectorAll(".gs-face-line")].map((l) => l.textContent);
    const said = note()!.textContent;
    view.unmount();
    return { lines, said };
  };
  it("the name, and only what is true: the Hall place with its disc, the Belt, you", () => {
    expect(face("u-1", true).lines).toEqual([
      "11st place in the Hall of Champions",
      "Holds the Champion's Belt",
    ]);
    expect(face("u-1", true).said).toContain("AliceThat's you");
    expect(face("u-2").lines).toEqual(["22nd place in the Hall of Champions"]);
    expect(face("u-3")).toEqual({ lines: [], said: "Alice" });
  });
});

describe("the list: every mark explained, in the plate's order", () => {
  it("a click on a row opens it; the same marks in the same order, and Close", () => {
    const c = open(1).container;
    send(
      state(1, {
        players: [alice({ states: [LEYLINE, GRACE, TEFERI_LIFE], designations: ["monarch"] }), bob],
      }),
    );
    fireEvent.click(row(c, "cantLose"));
    expect(list()!.querySelector(".gs-status-title")!.textContent).toBe("Alice: In Effect for You");
    const said = [...list()!.querySelectorAll<HTMLElement>("[data-list-mark]")];
    expect(said.map((r) => r.dataset.listMark)).toEqual(rows(c, 1));
    expect([...list()!.querySelectorAll("h3")].map((h) => h.textContent)).toEqual([
      "Titles and Emblems",
      "Rules on You",
    ]);
    expect(said[1]!.textContent).toContain("From Leyline of Sanctity, while it stays.");
    expect(said[2]!.textContent).toContain("From Angel's Grace, until end of turn.");
    expect(said[3]!.textContent).toContain("From Teferi's Protection, until your next turn.");
    fireEvent.click(
      [...list()!.querySelectorAll("button")].find((b) => b.textContent === "Close")!,
    );
    expect(list()).toBeNull();
  });

  it("the Ring's four lines with the earned ones lit; the dungeon's rooms, where they are and what is next", () => {
    const c = render(<TestPlate player={EVERYTHING} side="opponent" />).container;
    fireEvent.click(c.querySelector(".gs-mark-more")!);
    const said = (kind: string) =>
      list()!.querySelector<HTMLElement>(`[data-list-mark="${kind}"]`)!;
    expect(said("ring").textContent).toContain("It has tempted RudeLeft twice.");
    const steps = [...said("ring").querySelectorAll("li")];
    expect(steps.map((li) => li.className)).toEqual([
      "gs-status-lit",
      "gs-status-lit",
      "gs-status-off",
      "gs-status-off",
    ]);
    expect(steps[0]!.textContent).toContain(RING_WORDS[0]);
    expect(said("dungeon").textContent).toContain("Undercity, in Forge.");
    expect(said("dungeon").textContent).toContain("Next: Trap! (Target player loses 5 life).");
    expect(said("dungeon").textContent).toContain("RudeLeft completed Tomb of Annihilation.");
    expect(said("emblem").textContent).toContain("Whenever a creature dies, return it.");
    fireEvent.keyDown(document.body, { key: "Escape" });
  });

  it("the dungeon's map: where they are, what is next, and the words of the room pointed at", () => {
    const c = render(<TestPlate player={EVERYTHING} side="opponent" />).container;
    fireEvent.click(c.querySelector(".gs-mark-more")!);
    fireEvent.click(
      [...list()!.querySelectorAll("button")].find((b) => /look at the map/i.test(b.textContent))!,
    );
    const map = document.querySelector(".gs-status-chart")!;
    expect(map.querySelector(".gs-status-title")!.textContent).toBe("Undercity");
    expect(map.querySelector(".gs-chart-here")!.textContent).toBe("Forge");
    expect(map.querySelector(".gs-chart-next")!.textContent).toBe("Trap!");
    // Only to look at.
    expect(map.querySelector("button.gs-chart-room")).toBeNull();
    const read = () => map.querySelector('[data-read="true"]')!.textContent;
    expect(read()).toBe("ForgePut two +1/+1 counters.");
    fireEvent.pointerEnter(map.querySelector(".gs-chart-next")!);
    expect(read()).toBe("Trap!Target player loses 5 life.");
    fireEvent.click([...map.querySelectorAll("button")].find((b) => b.textContent === "Close")!);
    expect(document.querySelector(".gs-status-chart")).toBeNull();
  });

  it("pointing at the Ring shows its four lines too", () => {
    document.body.appendChild(document.createElement("div")).className = "gs-popouts";
    const c = render(
      <TestPlate player={plainPlayer({ ringTempted: 1 })} side="opponent" />,
    ).container;
    fireEvent.pointerEnter(row(c, "ring"));
    const steps = [...note()!.querySelectorAll<HTMLElement>("li")];
    expect(steps.map((li) => li.textContent.slice(2))).toEqual([...RING_WORDS]);
    expect(steps.map((li) => li.className === "gs-status-lit")).toEqual([
      true,
      false,
      false,
      false,
    ]);
  });

  it("Escape, a click away and the row again close it; opening one player's closes the other's", () => {
    const c = open(1).container;
    send(
      state(1, {
        players: [alice({ designations: ["monarch"] }), { ...bob, designations: ["initiative"] }],
      }),
    );
    fireEvent.click(row(c, "monarch"));
    act(() => void fireEvent.keyDown(document.body, { key: "Escape" }));
    expect(list()).toBeNull();
    fireEvent.click(row(c, "monarch"));
    act(() => void fireEvent.pointerDown(c.querySelector(".gs-ladder")!));
    expect(list()).toBeNull();
    fireEvent.click(row(c, "monarch"));
    act(() => void fireEvent.pointerDown(row(c, "initiative")));
    fireEvent.click(row(c, "initiative"));
    const open2 = document.querySelectorAll(".gs-status-list .gs-status-title");
    expect([...open2].map((l) => l.textContent)).toEqual(["Bob: In Effect for Them"]);
    fireEvent.click(row(c, "initiative"));
    expect(list()).toBeNull();
  });

  it("fades while Space or Peek is held, and comes back", () => {
    const c = render(<TestPlate player={plainPlayer({ designations: ["monarch"] })} />).container;
    fireEvent.click(row(c, "monarch"));
    const faded = () => list()!.classList.contains("gs-win-peek");
    act(() => void fireEvent.keyDown(document.body, { code: "Space", key: " " }));
    expect(faded()).toBe(true);
    act(() => void fireEvent.keyUp(window, { code: "Space", key: " " }));
    expect(faded()).toBe(false);
    const peek = list()!.querySelector<HTMLButtonElement>(".gs-peek-btn")!;
    act(() => void fireEvent.pointerDown(peek, { pointerId: 1 }));
    expect(faded()).toBe(true);
    act(() => void fireEvent.pointerUp(peek, { pointerId: 1 }));
    expect(faded()).toBe(false);
    act(() => void fireEvent.keyDown(document.body, { key: "Escape" }));
  });
});

describe("the Stickers row opens the sheets, to look at", () => {
  it("for either player: the sheets, the used one marked, nothing to choose", () => {
    const c = render(
      <TestPlate
        player={{ ...EVERYTHING, designations: [], states: [], command: [] }}
        side="opponent"
      />,
    ).container;
    fireEvent.click(c.querySelector(".gs-mark-more")!);
    fireEvent.click(
      [...list()!.querySelectorAll("button")].find((b) => b.textContent === "Look at the Sheets")!,
    );
    expect(list()!.querySelector(".gs-status-title")!.textContent).toBe(
      "RudeLeft's Sticker Sheets",
    );
    expect(list()!.textContent).toContain("1 used so far. RudeLeft has 2 tickets.");
    expect(list()!.textContent).toContain("Tightrope");
    expect(list()!.textContent).toContain("used");
    expect([...list()!.querySelectorAll("button")].map((b) => b.textContent)).toEqual([
      "Peek",
      "Close",
    ]);
    act(() => void fireEvent.keyDown(document.body, { key: "Escape" }));
    const few = render(
      <TestPlate player={plainPlayer({ stickerSheets: EVERYTHING.stickerSheets })} />,
    ).container;
    fireEvent.click(row(few, "stickers"));
    expect(list()!.querySelector(".gs-status-title")!.textContent).toBe("Your Sticker Sheets");
  });
});

describe("floating mana, on its own line", () => {
  it("real symbols with their counts, in WUBRG order, at the plate's inner edge", () => {
    const player = plainPlayer({ manaPool: { R: 5, U: 1 }, designations: ["monarch"] });
    const parts = (side: "viewer" | "opponent") => {
      const c = render(<TestPlate player={player} side={side} />).container;
      return [...c.querySelector(".gs-marks")!.children].map((el) => el.classList[0]);
    };
    expect(parts("viewer")).toEqual(["gs-mana", "gs-mark"]);
    expect(parts("opponent")).toEqual(["gs-mark", "gs-mana"]);
    const mana = document.querySelector(".gs-mana")!;
    expect([...mana.querySelectorAll("img")].map((i) => i.getAttribute("src"))).toEqual([
      symbolUrl("U"),
      symbolUrl("R"),
    ]);
    expect(mana.textContent).toBe("15floating mana");
  });
});

describe("nothing jumps", () => {
  /** Rows as tall as they are drawn: 28 and the 4 between. */
  function heights() {
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.classList.contains("gs-marks") ? this.children.length * 32 : 28;
    });
    vi.spyOn(HTMLElement.prototype, "offsetTop", "get").mockImplementation(function (
      this: HTMLElement,
    ) {
      return [...(this.parentElement?.children ?? [])].indexOf(this) * 32;
    });
  }
  const anims = (el: Element) =>
    animations.filter((a) => a.element === el && a.options.duration === ROW_MS);

  it("a row comes in: the block opens, the rows above glide, the new one fades in at its place", () => {
    heights();
    const at = (designations: string[]) => <TestPlate player={plainPlayer({ designations })} />;
    const view = render(at(["monarch", "city's blessing"]));
    animations = [];
    view.rerender(at(["monarch", "initiative", "city's blessing"]));
    const c = view.container;
    expect(anims(c.querySelector(".gs-marks")!)[0]!.frames).toEqual([
      { height: "64px" },
      { height: "96px" },
    ]);
    // Yours grow upward: the crown moves up, the blessing at the foot stays.
    expect(anims(row(c, "monarch"))[0]!.frames[0]).toEqual({ transform: "translateY(32px)" });
    expect(anims(row(c, "blessing"))).toEqual([]);
    expect(anims(row(c, "initiative"))[0]!.frames[0]).toEqual({ opacity: 0 });
  });

  it("a row comes in while the last is still opening: on from the height it shows", () => {
    heights();
    const at = (designations: string[]) => <TestPlate player={plainPlayer({ designations })} />;
    const view = render(at(["monarch"]));
    view.rerender(at(["monarch", "initiative"]));
    const block = view.container.querySelector(".gs-marks")!;
    const opening = anims(block)[0]!.animation as unknown as { cancel: () => void };
    let shows = 40;
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(function (
      this: HTMLElement,
    ) {
      return this === block ? shows : 28;
    });
    opening.cancel = () => (shows = 96);
    animations = [];
    view.rerender(at(["monarch", "initiative", "city's blessing"]));
    expect(anims(block)[0]!.frames).toEqual([{ height: "40px" }, { height: "96px" }]);
  });

  it("a row goes: it fades where it stood, not clickable, then is gone", () => {
    heights();
    const view = render(<TestPlate player={plainPlayer({ designations: ["monarch"] })} />);
    view.rerender(<TestPlate player={plainPlayer()} />);
    const ghost = view.container.querySelector<HTMLElement>(".gs-mark-gone")!;
    expect(ghost.textContent).toBe("Monarch");
    expect(ghost.inert).toBe(true);
    act(() => anims(ghost)[0]!.animation.onfinish!());
    expect(view.container.querySelector(".gs-mark-gone")).toBeNull();
  });

  it("reduce motion: the rows are simply there", () => {
    still = true;
    const view = render(<TestPlate player={plainPlayer()} />);
    animations = [];
    view.rerender(<TestPlate player={plainPlayer({ designations: ["monarch"] })} />);
    expect(rows(view.container, 1)).toEqual(["monarch"]);
    expect(animations).toEqual([]);
  });
});

describe("the plate's places: plate.ts and game.css say the same", () => {
  const css = withLookTokens(gameText("game.css"));
  const px = (selector: string, prop: string) => {
    const body = css.split(`\n${selector} {`)[1]!.split("}")[0]!;
    return Number(new RegExp(`(?:^|[;\\s])${prop}:\\s*(-?[\\d.]+)px`).exec(body)![1]);
  };
  it("left, width, top and bottom edges, the head and the piles", () => {
    expect(px(".gs-seat", "left")).toBe(PLATE_LEFT);
    expect(px(".gs-seat", "width")).toBe(PLATE_W);
    expect(px(".gs-seat-opponent", "top")).toBe(PLATE_TOP);
    expect(px(".gs-seat-viewer", "bottom")).toBe(900 - PLATE_BOTTOM);
    expect(px(".gs-seat-head", "height")).toBe(68);
    expect(px(".gs-zone", "height")).toBe(PILES.viewer.bottom - PILES.viewer.top);
    const four = css.split('\n.gs-zones:has([data-zone-tile$="sideboard"]) {')[1]!.split("}")[0]!;
    expect(four).toContain(`grid-template-columns: ${FOUR_PILES.map((w) => `${w}fr`).join(" ")};`);
    expect(FOUR_PILES.reduce<number>((sum, w) => sum + w, 0) + 3 * 4).toBe(INNER_W);
    // The same margin both sides, and the content inside the column.
    expect(PLATE_LEFT * 2 + PLATE_W).toBeCloseTo(235.4);
    expect(INNER_LEFT + INNER_W).toBeLessThan(235.4 - PLATE_LEFT);
  });
});

describe("a plate note stays on the screen, beside the plate", () => {
  const layer = new DOMRect(0, 0, 1920, 1080);
  // The 0185 shot: the far plate's sigil sits at the very top of the screen.
  const plate = new DOMRect(1648, 32, 258, 238);
  const sigil = new DOMRect(1872, 20, 22, 22);

  it("never past the top or the bottom edge", () => {
    const top = plateNotePlace(sigil, plate, layer, 96);
    expect(Number(top.top) - 48).toBeGreaterThanOrEqual(0);
    const low = plateNotePlace(new DOMRect(1872, 1070, 22, 22), plate, layer, 96);
    expect(Number(low.top) + 48).toBeLessThanOrEqual(1080);
  });

  it("left of the whole plate, not over its name or life", () => {
    const at = plateNotePlace(sigil, plate, layer, 96);
    expect(at.right).toBe(1920 - 1648 + 8);
    expect(at.left).toBeUndefined();
  });

  it("level with the sigil when there is room", () => {
    const mid = plateNotePlace(new DOMRect(1872, 800, 22, 22), plate, layer, 96);
    expect(Number(mid.top)).toBeCloseTo(811);
  });
});

describe("the turn area", () => {
  it("a game restarted mid-turn (Karn): before turn 1 no step is on and none comes next", () => {
    const { container } = open(1);
    const line = () => container.querySelector(".gs-step-line")!.textContent;
    expect(line()).toBe("Main 1then Combat");
    send(state(1, { turn: 0, gameEpoch: 2 }));
    expect(line()).toBe("Choosing opening hands");
    expect(container.querySelector(".gs-step-now, .gs-step-past")).toBeNull();
    expect(container.querySelector(".gs-ladder-foot")!.textContent).toBe("Game 2");
  });
});

// --- The owner's choice: what the plate did not say ---------------------------

// As the worker sends them (PlayerRulesTest.java has each with its card).
const RULES = [
  { kind: "cantGainLife", from: "Erebos, God of the Dead", how: "while" },
  { kind: "cantCast", from: "Silence", how: "eot" },
  { kind: "castLimit", n: 1, from: "Rule of Law", how: "while" },
  { kind: "drawLimit", n: 1, from: "Narset, Parter of Veils", how: "while" },
  { kind: "cantPlayLands", from: "Aggressive Mining", how: "while" },
  { kind: "skipTurn", n: 1, from: "Meditate" },
  { kind: "skipStep", what: "draw", from: "Fatigue" },
  { kind: "handLimit", n: 4, from: "Gnat Miser", how: "while" },
  { kind: "extraTurn", n: 1, from: "Time Warp" },
  { kind: "preventAll", from: "Glacial Chasm", how: "while" },
];
/** The marks of a player the worker sends with these states. */
const marksOf = (states: unknown[], you = false) =>
  plateMarks(facts({ player: plainPlayer({ states: asPlayerStates(states) }), who: who({ you }) }));

describe("the rules on a player, a row each", () => {
  it("their names, numbers, colours and notes", () => {
    expect(marksOf(RULES).map((m) => [m.name, m.n, rimOf(m.kind), ...m.lines])).toEqual([
      [
        "Can't gain life",
        undefined,
        "violet",
        "Alice can't gain life.",
        "From Erebos, God of the Dead, while it stays.",
      ],
      [
        "Can't cast spells",
        undefined,
        "violet",
        "Alice can't cast spells.",
        "From Silence, until end of turn.",
      ],
      [
        "One spell a turn",
        undefined,
        "violet",
        "Alice can cast only one spell each turn.",
        "From Rule of Law, while it stays.",
      ],
      [
        "One draw a turn",
        undefined,
        "violet",
        "Alice can draw only one card each turn.",
        "From Narset, Parter of Veils, while it stays.",
      ],
      [
        "Can't play lands",
        undefined,
        "violet",
        "Alice can't play lands.",
        "From Aggressive Mining, while it stays.",
      ],
      ["Skips next turn", undefined, "violet", "Alice skips their next turn.", "From Meditate."],
      [
        "Skips next draw",
        undefined,
        "violet",
        "Alice skips their next draw step.",
        "From Fatigue.",
      ],
      [
        "Smaller hand limit",
        "4",
        "violet",
        "At the end of their turn Alice discards down to 4 cards.",
        "From Gnat Miser, while it stays.",
      ],
      [
        "Extra turn next",
        "1",
        "ice",
        "Alice takes an extra turn after this one.",
        "From Time Warp.",
      ],
      [
        "Prevent all damage",
        undefined,
        "ice",
        "All damage to Alice is prevented.",
        "From Glacial Chasm, while it stays.",
      ],
    ]);
  });

  it("one kind of spell, some spells in the card's own words, and the rarer numbers", () => {
    const said = (state: Record<string, unknown>) => {
      const [m] = marksOf([state], true);
      return [m!.name, m!.n, m!.lines[0]];
    };
    expect(said({ kind: "cantCast", what: "creature" })).toEqual([
      "Can't cast creatures",
      undefined,
      "You can't cast creatures.",
    ]);
    expect(said({ kind: "cantCast", what: "instant,sorcery" })[0]).toBe(
      "Can't cast instants or sorceries",
    );
    expect(said({ kind: "cantCast", what: "noncreature" })[0]).toBe(
      "Can't cast noncreature spells",
    );
    const MAGE = {
      kind: "cantCast",
      what: "some",
      from: "Drannith Magistrate",
      how: "while",
      says: "Your opponents can't cast spells from anywhere other than their hands.",
    };
    expect(said(MAGE)).toEqual(["Can't cast some spells", undefined, MAGE.says]);
    expect(said({ kind: "castLimit", what: "noncreature", n: 1 })[0]).toBe(
      "One noncreature spell a turn",
    );
    expect(said({ kind: "drawLimit", n: 0 })).toEqual([
      "Can't draw cards",
      undefined,
      "You can't draw cards.",
    ]);
    expect(said({ kind: "skipTurn", n: 2 })).toEqual([
      "Skips next turn",
      "2",
      "You skip your next 2 turns.",
    ]);
    expect(said({ kind: "handLimit", n: 0 })).toEqual([
      "Smaller hand limit",
      "0",
      "At the end of your turn you discard your whole hand.",
    ]);
    expect(said({ kind: "preventAll", what: "combat" })).toEqual([
      "Prevent combat damage",
      undefined,
      "All combat damage to you is prevented.",
    ]);
  });

  it("the same rule from two cards is one row naming both; different rules are a row each", () => {
    const two = marksOf([
      RULES[2],
      { ...RULES[2], from: "Eidolon of Rhetoric" },
      { kind: "cantCast", what: "creature" },
      { kind: "cantCast", what: "artifact" },
    ]);
    expect(two.map((m) => m.name)).toEqual([
      "Can't cast creatures",
      "Can't cast artifacts",
      "One spell a turn",
    ]);
    expect(two[2]!.lines).toEqual([
      "Alice can cast only one spell each turn.",
      "From Rule of Law, while it stays.",
      "From Eidolon of Rhetoric, while it stays.",
    ]);
  });

  it("a full plate keeps the four that matter before energy, the others before the Ring", () => {
    const full = plateMarks(
      facts({
        player: plainPlayer({
          counters: [{ name: "ENERGY", count: 6 }],
          ringTempted: 1,
          states: asPlayerStates(RULES),
        }),
      }),
    );
    expect(rowsOf(full, 5).rows.map((m) => m.name)).toEqual([
      "Can't gain life",
      "Can't cast spells",
      "Extra turn next",
      "Prevent all damage",
    ]);
    const most = rowsOf(full, 11).rows.map((m) => m.kind);
    expect(most).toContain("energy");
    expect(most).not.toContain("ring");
  });
});

describe("the combats still waiting, under the turn bar", () => {
  it("said while one waits, with how many past one, then gone", () => {
    const c = open(2).container;
    const foot = () => c.querySelector(".gs-ladder-foot")!.textContent;
    expect(foot()).toBe("");
    send(state(2, { extraCombats: 1 }));
    expect(foot()).toBe("Extra combat next");
    send(state(2, { extraCombats: 2 }));
    expect(foot()).toBe("2 extra combats next");
    send(state(2));
    expect(foot()).toBe("");
  });
});

describe("a Curse's light", () => {
  const curse = (id: string) => ({
    id,
    seat: 2,
    owner: 2,
    name: "Curse of Opulence",
    kind: "other",
    types: "Enchantment — Aura Curse",
    known: true,
    attachedToPlayer: 1,
  });
  const light = (c: HTMLElement) => c.querySelector<HTMLElement>(".gs-curse-light");
  /** The next frame drawn, when a landed card's light starts. */
  const frame = () =>
    act(() => new Promise<void>((go) => window.requestAnimationFrame(() => queueMicrotask(go))));

  it("runs once, on the cursed player's plate, as the Curse lands; then it is gone", async () => {
    const c = open(1).container;
    send(state(1, { battlefield: [curse("card:40")] }));
    await frame();
    expect(light(c)!.closest(".gs-seat")).toBe(plate(c, 1));
    expect(light(c)!.dataset.lightOf).toBe("card:40");
    act(() => void vi.advanceTimersByTime(3000));
    expect(light(c)).toBeNull();
    send(state(1, { battlefield: [curse("card:40")] }));
    await frame();
    expect(light(c)).toBeNull();
    send(state(1, { battlefield: [curse("card:40"), curse("card:41")] }));
    await frame();
    expect(light(c)!.dataset.lightOf).toBe("card:41");
  });

  it("not for a Curse already there when the page opens, nor with reduced motion", async () => {
    const late = render(<GameScreen match={match} me="u-2" onLeave={() => {}} />).container;
    send(state(2, { battlefield: [curse("card:40")] }));
    expect(rows(late, 1)).toEqual(["curse"]);
    await frame();
    expect(light(late)).toBeNull();
    still = true;
    send(state(2, { battlefield: [curse("card:40"), curse("card:41")] }));
    expect(rows(late, 1)).toEqual(["curse", "curse"]);
    await frame();
    expect(light(late)).toBeNull();
  });

  it("two at once: each has its light", async () => {
    const c = open(1).container;
    send(state(1, { battlefield: [curse("card:40"), curse("card:41")] }));
    await frame();
    expect(
      [...c.querySelectorAll<HTMLElement>(".gs-curse-light")].map((l) => l.dataset.lightOf),
    ).toEqual(["card:40", "card:41"]);
  });
});
