// @vitest-environment jsdom

// Spec 0185 (Phase 12 Standard 6 items 7, 10 and 11; Decision 50 D6) --
// player sigils on the plate and the tray key: the ice shield for "can't be
// targeted", the lock for "can't lose", the ice heart for "life can't change"
// (on the plate while it lasts), the crown and the initiative explaining
// themselves, and the tray list as the key with each card and how long. The
// real game screen, its socket replaced, handed the boards the worker sends,
// from both seats and a spectator.

import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_LOBBY, type MatchView } from "../lobby";
import { asPlayerStates, reduceMatch, type MatchState, type PlayerState } from "../match";
import { endLifeSteps } from "./lifeTicks";
import {
  PLATE_ORDER,
  PLAYER_SIGILS,
  howLong,
  meaning,
  plateNote,
  plateNotePlace,
  plateSigils,
  sourceLine,
  type Who,
} from "./PlayerSigils";
import { RIM_COLOUR } from "./sigils";
import { COLOUR } from "./colours";

const socket = vi.hoisted(() => ({
  onState: null as null | ((apply: (previous: MatchState) => MatchState) => void),
}));
vi.mock("../match", async (original) => ({
  ...(await original<typeof import("../match")>()),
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
vi.mock("../shell/LobbyConnection", () => ({
  useLobbyConnection: () => ({ lobby: EMPTY_LOBBY, setLobby: () => {}, send: () => {} }),
}));

const { GameScreen } = await import("./GameScreen");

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
  matchId: "m-185",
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
const sigils = (c: HTMLElement, seat: number) =>
  [...plate(c, seat).querySelectorAll<HTMLElement>("[data-player-sigil]")].map(
    (s) => s.dataset.playerSigil,
  );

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

describe("F-0185-A · the plate's sigils come from what the game sent", () => {
  it("each kind to its sigil, in the plate's order, one sigil for all the 'can't be targeted' kinds", () => {
    // Spec 0213 put speed, more land plays and no maximum hand size left of these;
    // spec 0220 (Decision 95 S3 A) dungeons completed left of them all.
    expect(PLATE_ORDER).toEqual([
      "dungeons",
      "noMaxHand",
      "extraLand",
      "speed",
      "target",
      "cantLose",
      "lifeCantChange",
    ]);
    expect(plateSigils(undefined)).toEqual([]);
    const all = plateSigils([TEFERI_LIFE, GRACE, TEFERI_PRO, LEYLINE, { kind: "shroud" }].map(s));
    expect(all.map((x) => x.id)).toEqual(["target", "cantLose", "lifeCantChange"]);
    expect(all[0]!.states.map((x) => x.kind)).toEqual(["protection", "hexproof", "shroud"]);
  });

  it("the parser keeps only known kinds, and no 'how long' without a card", () => {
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

  it("from the other seat: the shield on Alice's plate, none on Bob's; gone when the game stops sending it", () => {
    const c = open(2).container;
    expect(sigils(c, 1)).toEqual([]);
    send(withStates(2, [LEYLINE]));
    expect(sigils(c, 1)).toEqual(["target"]);
    expect(sigils(c, 2)).toEqual([]);
    const shield = plate(c, 1).querySelector<HTMLElement>('[data-player-sigil="target"]')!;
    expect(shield.classList.contains("bf-rim-ice")).toBe(true);
    expect(shield.querySelector("svg path")).toBeTruthy();
    // Said too: the plate's words for a screen reader.
    expect(plate(c, 1).querySelector(".pa-visually-hidden")!.textContent).toContain(
      "can't be targeted",
    );
    // Nothing stale (item 11): the next board without it, the sigil goes.
    send(state(2));
    expect(sigils(c, 1)).toEqual([]);
  });

  it("life can't change stays on the plate for every board it is sent (item 10)", () => {
    const c = open(1).container;
    send(withStates(1, [TEFERI_PRO, TEFERI_LIFE]));
    expect(sigils(c, 1)).toEqual(["target", "lifeCantChange"]);
    // Bob's turn, a later step, another board: still there while the game says so.
    send(
      withStates(1, [TEFERI_PRO, TEFERI_LIFE], { turn: 5, activeSeat: 2, phase: "COMBAT_DAMAGE" }),
    );
    expect(sigils(c, 1)).toEqual(["target", "lifeCantChange"]);
    // Alice's next turn: the game stops sending it, and it is gone.
    send(state(1, { turn: 6 }));
    expect(sigils(c, 1)).toEqual([]);
  });
});

describe("F-0185-B · the look: round, the sigil family, never gold", () => {
  it("ice for can't be targeted and life can't change, bone for can't lose and the holders", () => {
    expect(PLAYER_SIGILS.target.rim).toBe("ice");
    expect(PLAYER_SIGILS.lifeCantChange.rim).toBe("ice");
    expect(PLAYER_SIGILS.cantLose.rim).toBe("bone");
    for (const kind of Object.values(PLAYER_SIGILS)) {
      expect(RIM_COLOUR[kind.rim]).not.toBe(COLOUR.gold);
    }
  });
});

describe("F-0185-C · each plate icon explains itself when pointed at", () => {
  it("the shield: its name, what it means and its card and how long, in the pop-out layer", () => {
    const c = open(2).container;
    send(withStates(2, [LEYLINE]));
    const shield = plate(c, 1).querySelector<HTMLElement>('[data-player-sigil="target"]')!;
    fireEvent.pointerEnter(shield);
    const note = document.querySelector<HTMLElement>(".gs-popouts .gs-player-note")!;
    expect(note.dataset.playerNote).toBe("target");
    expect(note.getAttribute("role")).toBe("tooltip");
    expect(note.textContent).toContain("Can't be targeted");
    expect(note.textContent).toContain("Spells and abilities you control can't target Alice.");
    expect(note.textContent).toContain("From Leyline of Sanctity, while it stays.");
    fireEvent.pointerLeave(shield);
    expect(document.querySelector(".gs-player-note")).toBeNull();
  });

  it("a touch has no pointing", () => {
    const c = open(2).container;
    send(withStates(2, [LEYLINE]));
    fireEvent.pointerEnter(plate(c, 1).querySelector("[data-player-sigil]")!, {
      pointerType: "touch",
    });
    expect(document.querySelector(".gs-player-note")).toBeNull();
  });

  it("the crown explains itself the same way (no browser title any more)", () => {
    const c = open(1).container;
    send(state(1, { players: [alice({ designations: ["monarch"] }), bob] }));
    const crown = plate(c, 1).querySelector<HTMLElement>('[data-holder="monarch"]')!;
    expect(crown.getAttribute("title")).toBeNull();
    fireEvent.pointerEnter(crown);
    const note = document.querySelector<HTMLElement>(".gs-player-note")!;
    expect(note.dataset.playerNote).toBe("monarch");
    expect(note.textContent).toContain(
      "You draw a card at the end of your turn. Deal combat damage to you to take it.",
    );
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
    expect(plateNote("lifeCantChange", [life], who({ you: true, viewer: 1 })).lines).toEqual([
      "Your life total can't change.",
      "From Teferi's Protection, until your next turn.",
    ]);
  });
});

describe("F-0185-D · the tray list is the key", () => {
  it("a click on a plate sigil opens the list with each sigil, its card and how long", () => {
    const c = open(1).container;
    send(
      state(1, {
        players: [alice({ states: [LEYLINE, GRACE, TEFERI_LIFE], designations: ["monarch"] }), bob],
      }),
    );
    fireEvent.click(plate(c, 1).querySelector('[data-player-sigil="cantLose"]')!);
    const list = document.querySelector<HTMLElement>(".gs-status-list")!;
    expect(list).toBeTruthy();
    const rows = [...list.querySelectorAll<HTMLElement>(".gs-sigil-key-row")];
    expect(rows.map((r) => r.dataset.keySigil)).toEqual([
      "target",
      "cantLose",
      "lifeCantChange",
      "monarch",
    ]);
    expect(rows[0]!.textContent).toContain("From Leyline of Sanctity, while it stays.");
    expect(rows[1]!.textContent).toContain("From Angel's Grace, until end of turn.");
    expect(rows[2]!.textContent).toContain("From Teferi's Protection, until your next turn.");
    expect(rows[3]!.textContent).toContain("Until someone deals combat damage to you.");
    // The monarch is in the key, not twice (the Held section keeps the rest).
    expect(list.textContent.match(/monarch/gi)?.length ?? 0).toBe(1);
    expect(list.querySelectorAll(".gs-status-thing").length).toBe(0);
  });
});

describe("F-0185-F · a plate note stays on the screen, beside the plate", () => {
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
