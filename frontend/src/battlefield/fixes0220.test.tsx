// @vitest-environment jsdom

// Spec 0220 (Phase 12 Decision 95 S1-S4, Canvas 40) -- the last Gate 2
// findings on cards and plates:
//
// F-0220-A  S1 A: a protection or hexproof sigil holds what it names -- a
//           colour's mana symbol (hexproof from black holds black, as
//           protection from red holds red), a claw for creatures, a gear for
//           artifacts, a star for everything; anything else the plain picture.
// F-0220-B  S2 A: several regeneration shields are one sigil with the count
//           drawn on it, as prevent damage and a sprocket draw theirs.
// F-0220-C  S3 A: dungeons completed are a map sigil on the plate with the
//           count, from the first; its note names them; the tray key lists
//           them. Nothing before the first. (The real game screen.)
// F-0220-D  S4 A: a card or token with no picture shows its rules text, with
//           mana symbols, in the picture's place -- on the table (the real
//           game screen), in the close-up and in a report's big card; a card
//           with a picture is unchanged.

import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_LOBBY, type MatchView } from "../lobby";
import { reduceMatch, type MatchState, type Snapshot, type SnapshotCard } from "../match";
import { endLifeSteps } from "./lifeTicks";
import { cardMarks, columnSigils, holdsOf, protectionColours } from "./marks";
import { dungeonNote, plateSigils, type Who } from "./PlayerSigils";
import { BigCard } from "./windowParts";
import { Sigil } from "./SigilParts";
import { SigilTile } from "./SigilTile";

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

const { GameScreen, Inspect } = await import("./GameScreen");

beforeEach(() => {
  endLifeSteps();
  window.sessionStorage.clear();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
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
  document.querySelectorAll(".gs-popouts").forEach((h) => h.remove());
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
  matchId: "m-220",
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
function state(seat: number, over: Record<string, unknown> = {}): Record<string, unknown> {
  revision += 1;
  return {
    stateRevision: revision,
    gameEpoch: 1,
    turn: 4,
    phase: "MAIN1",
    activeSeat: 1,
    seat,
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
function open(seat: number) {
  const holder = document.body.appendChild(document.createElement("div"));
  holder.className = "gs-popouts";
  const view = render(
    <GameScreen match={match} me={seat === 2 ? "u-2" : "u-1"} onLeave={() => {}} />,
  );
  send(state(seat));
  return view;
}
const plate = (c: HTMLElement, seat: number) =>
  c.querySelector<HTMLElement>(`.gs-seat[data-seat="${seat}"]`)!;

const kw = (keywords: string[]) => cardMarks({ keywords });

describe("F-0220-A · a protection or hexproof sigil holds what it names (S1 A)", () => {
  it("hexproof from black holds the black symbol, as protection from red holds red", () => {
    const [hex] = kw(["Hexproof from black"]);
    expect(hex!.sigil).toBe("hexproof");
    expect(hex!.colours).toEqual(["B"]);
    const [pro] = kw(["Protection from red"]);
    expect(pro!.colours).toEqual(["R"]);
    for (const mark of [hex!, pro!]) {
      const { container, unmount } = render(<Sigil mark={mark} />);
      // (The card tile's dark under-copy draws it too, hidden: `.bf-gl-shade image`.)
      const mana = [...container.querySelectorAll(".bf-pro-mana")].filter(
        (m) => !m.closest(".bf-gl-shade"),
      );
      expect(mana.length, mark.words).toBe(1);
      expect(mana[0]!.getAttribute("data-mana")).toBe(mark.colours![0]);
      unmount();
    }
    // Plain hexproof keeps its hexagon and aim mark, no symbol.
    const [plain] = kw(["Hexproof"]);
    expect(plain!.colours).toBeUndefined();
    const { container } = render(<Sigil mark={plain!} />);
    expect(container.querySelector(".bf-pro-mana, [data-holds]")).toBeNull();
  });

  it("a claw for creatures, a gear for artifacts, a star for everything", () => {
    // Forge's own titles (RulesText0220Test F-0220-W5): "creature", "artifact".
    const cases: [string, string][] = [
      ["Protection from creature", "creatures"],
      ["Protection from artifact", "artifacts"],
      ["Protection from creatures", "creatures"],
      ["Protection from artifacts", "artifacts"],
      ["Protection from everything", "everything"],
      ["Hexproof from artifacts", "artifacts"],
    ];
    for (const [title, holds] of cases) {
      const [mark] = kw([title]);
      expect(mark!.holds, title).toBe(holds);
      expect(holdsOf(title)).toBe(holds);
      const { container, unmount } = render(<Sigil mark={mark!} />);
      expect(container.querySelector(`[data-holds="${holds}"]`), title).not.toBeNull();
      expect(container.querySelector(".bf-pro-mana")).toBeNull();
      unmount();
      // Drawn large too: the note's and the close-up's full tile.
      const full = render(
        <SigilTile mode="full" id={mark!.sigil} colours={mark!.colours} holds={mark!.holds} />,
      );
      expect(full.container.querySelector(`[data-holds="${holds}"]`), title).not.toBeNull();
      full.unmount();
    }
  });

  it("anything else keeps the plain picture and says it in the note", () => {
    for (const title of [
      "Protection from Dragons",
      "Protection from monocolored",
      "Hexproof from monocolored",
    ]) {
      expect(holdsOf(title), title).toBeNull();
      const [mark] = kw([title]);
      expect(mark!.holds).toBeUndefined();
      expect(mark!.words).toBe(title);
      const { container, unmount } = render(<Sigil mark={mark!} />);
      expect(container.querySelector("[data-holds], .bf-pro-mana"), title).toBeNull();
      unmount();
    }
    expect(protectionColours("Hexproof")).toEqual([]);
    expect(protectionColours("Protection from white and from blue")).toEqual(["W", "U"]);
  });

  it("hexproof's symbol stands outside the emboss in the full tile, at its own colour", () => {
    const { container } = render(<SigilTile mode="full" id="hexproof" colours={["B"]} />);
    const over = container.querySelector(".bf-emblem-mana");
    expect(over?.querySelector('[data-mana="B"]')).not.toBeNull();
    expect(container.querySelector(".bf-emblem [data-mana]")).toBeNull();
  });
});

describe("F-0220-B · several regeneration shields: one sigil with the count (S2 A)", () => {
  it("two shields draw a 2 on the one sigil; one shield draws no number", () => {
    const two = columnSigils({ shields: 2 }).filter((m) => m.sigil === "regen");
    expect(two).toHaveLength(1);
    expect(two[0]!.n).toBe(2);
    expect(two[0]!.words).toBe("Two regeneration shields");
    const { container } = render(<Sigil mark={two[0]!} />);
    expect(container.querySelector(".bf-sigil-n")?.textContent).toBe("2");
    const one = columnSigils({ shields: 1 }).filter((m) => m.sigil === "regen");
    expect(one[0]!.n).toBeUndefined();
  });
});

const who = (over: Partial<Who> = {}): Who => ({
  name: "Alice",
  you: false,
  names: { 1: "Alice", 2: "Bob" },
  viewer: 2,
  ...over,
});

describe("F-0220-C · dungeons completed: a map sigil with the count (S3 A)", () => {
  it("the note names each dungeon once, with how many times", () => {
    const note = dungeonNote(
      ["Tomb of Annihilation", "Lost Mine of Phandelver", "Tomb of Annihilation"],
      who(),
    );
    expect(note.title).toBe("Dungeons completed: three");
    expect(note.lines).toEqual([
      "Alice completed Tomb of Annihilation twice and Lost Mine of Phandelver.",
    ]);
    expect(dungeonNote(["Undercity"], who({ you: true })).lines).toEqual([
      "You completed Undercity.",
    ]);
    expect(plateSigils([], []).map((s) => s.id)).toEqual([]);
    expect(plateSigils([], ["Undercity"]).map((s) => s.id)).toEqual(["dungeons"]);
  });

  it("on the plate from the first dungeon, its count in the corner, its note when pointed at", () => {
    const c = open(2).container;
    expect(plate(c, 1).querySelector('[data-player-sigil="dungeons"]')).toBeNull();
    send(
      state(2, {
        players: [alice({ dungeonsCompleted: ["Tomb of Annihilation"] }), bob],
      }),
    );
    const map = plate(c, 1).querySelector<HTMLElement>('[data-player-sigil="dungeons"]')!;
    expect(map).not.toBeNull();
    expect(map.className).toContain("bf-rim-bone");
    expect(map.querySelector(".gs-psigil-n")?.textContent).toBe("1");
    fireEvent.pointerEnter(map);
    const note = document.querySelector<HTMLElement>(".gs-popouts .gs-player-note")!;
    expect(note.dataset.playerNote).toBe("dungeons");
    expect(note.textContent).toContain("Dungeons completed: one");
    expect(note.textContent).toContain("Alice completed Tomb of Annihilation.");
    // Bob's plate has none; a second dungeon counts up.
    expect(plate(c, 2).querySelector('[data-player-sigil="dungeons"]')).toBeNull();
    send(
      state(2, {
        players: [alice({ dungeonsCompleted: ["Tomb of Annihilation", "Undercity"] }), bob],
      }),
    );
    expect(
      plate(c, 1).querySelector('[data-player-sigil="dungeons"] .gs-psigil-n')?.textContent,
    ).toBe("2");
  });
});

const FOOD = {
  id: "card:5",
  seat: 1,
  owner: 1,
  name: "Food Token",
  known: true,
  tapped: false,
  faceDown: false,
  token: true,
  kind: "other",
  types: "Token Artifact — Food",
  enteredAt: 3,
  rulesText: "{2}, {T}, Sacrifice this token: You gain 3 life.",
};

describe("F-0220-D · no picture: the card's words in the picture's place (S4 A)", () => {
  it("on the table: the rules text, mana as symbols, in the art window", () => {
    const c = open(1).container;
    send(state(1, { battlefield: [FOOD] }));
    const card = c.querySelector<HTMLElement>('[data-object-id="card:5"]')!;
    const words = card.querySelector<HTMLElement>(".bf-window .bf-window-words")!;
    expect(words).not.toBeNull();
    expect(words.textContent).toContain("Sacrifice this token: You gain 3 life.");
    // {2} and {T} drawn as mana symbols (spoken as words, never braces).
    expect(words.querySelectorAll(".bf-mana-inline").length).toBe(2);
    expect(card.querySelector(".bf-glyph")).toBeNull();
  });

  it("a card with a picture is unchanged: its picture, no words", () => {
    const c = open(1).container;
    send(
      state(1, {
        // Spec 0230: the server sends a pictured card's words too; the page shows none.
        battlefield: [{ ...FOOD, id: "card:6", art: "f".repeat(64) }],
      }),
    );
    const card = c.querySelector<HTMLElement>('[data-object-id="card:6"]')!;
    expect(card.querySelector(".bf-art, .bf-crop")).not.toBeNull();
    expect(card.querySelector(".bf-window-words")).toBeNull();
  });

  const snap = { seat: 1, players: [], battlefield: [] } as unknown as Snapshot;
  const asCard = (over: Partial<SnapshotCard> = {}) =>
    ({
      ...FOOD,
      art: null,
      power: null,
      toughness: null,
      manaCost: null,
      damage: 0,
      sick: false,
      attacking: false,
      blocking: false,
      counters: [],
      keywords: [],
      attachedTo: null,
      ringBearer: false,
      ...over,
    }) as unknown as SnapshotCard;

  it("in the close-up: name, type and rules text where the picture would be", () => {
    const food = asCard();
    const { container } = render(
      <Inspect
        card={food}
        name={food.name}
        costNow={null}
        artUrl={(a) => `/p/${a}`}
        board={snap}
        mySeat={1}
        onClose={vi.fn()}
      />,
    );
    const art = container.querySelector<HTMLElement>(".gs-inspect-art.gs-inspect-words")!;
    expect(art).not.toBeNull();
    expect(art.textContent).not.toContain("No picture");
    expect(art.querySelector(".gs-inspect-words-name")?.textContent).toBe("Food Token");
    expect(art.querySelector(".gs-inspect-words-type")?.textContent).toBe("Token Artifact — Food");
    expect(art.querySelector(".bf-rules")?.textContent).toContain("You gain 3 life.");
    expect(art.querySelectorAll(".bf-mana-inline").length).toBe(2);
  });

  it("a face-down card's close-up stays its back", () => {
    const down = asCard({ faceDown: true, known: false, name: "Face-down", rulesText: undefined });
    const { container } = render(
      <Inspect
        card={down}
        name="Face-down"
        costNow={null}
        artUrl={(a) => `/p/${a}`}
        board={snap}
        mySeat={2}
        onClose={vi.fn()}
      />,
    );
    expect(container.querySelector(".gs-inspect-noart")?.textContent).toBe("Face down");
    expect(container.querySelector(".bf-rules")).toBeNull();
  });

  it("in a report's big card: its words with the name and type", () => {
    const { container } = render(<BigCard card={asCard()} artUrl={(a) => `/p/${a}`} />);
    const big = container.querySelector<HTMLElement>(".gs-win-bigcard-words")!;
    expect(big.textContent).toContain("Food Token");
    expect(big.querySelector(".bf-rules")?.textContent).toContain("You gain 3 life.");
    // With a picture: the picture alone.
    const pictured = render(
      <BigCard card={asCard({ art: "f".repeat(64) })} artUrl={(a) => `/p/${a}`} />,
    );
    expect(pictured.container.querySelector(".bf-rules")).toBeNull();
  });
});
