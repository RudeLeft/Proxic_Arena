// @vitest-environment jsdom

// Spec 0230 (Phase 12 Decision 100) -- pictures for card halves, flipped
// cards and failed pictures, on the real game screen (TEST-003):
//
// F-0230-A  A card half the server pictured with its whole card (Stomp on
//           the stack, Ice being cast) draws that picture; the server's
//           `whole` never matters to the page.
// F-0230-B  A flipped card (`flipped`) wears its picture upside down: on the
//           table (the scan and the crop in the art window), in the close-up
//           and in a report's big card; an unflipped card never.
// F-0230-C  Words when a picture fails: every card carries `rulesText`; a
//           pictured card shows no words while its picture loads or once it
//           has loaded; when its <img> fires `error` the picture is dropped
//           from every card wearing it and its words show -- on the table, on
//           the stack and in the close-up -- and a close-up's sharp copy
//           failing is not a failure.

import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_LOBBY, type MatchView } from "../../lobby/state";
import type { Snapshot, SnapshotCard } from "../../match/board";
import { reduceMatch, type MatchState } from "../../match/state";
import { endLifeSteps } from "./lifeTicks";
import { BigCard } from "../windows/windowParts";
import { failedPictures, failedSha, forgetFailures, withoutFailed } from "../card/artFailures";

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
const { Inspect } = await import("../windows/Inspect");

beforeEach(() => {
  endLifeSteps();
  forgetFailures();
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
  matchId: "m-230",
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
const players = [
  { seat: 1, name: "Alice", life: 20, handCount: 3, libraryCount: 41 },
  { seat: 2, name: "Bob", life: 20, handCount: 5, libraryCount: 44 },
];
function state(seat: number, over: Record<string, unknown> = {}): Record<string, unknown> {
  revision += 1;
  return {
    stateRevision: revision,
    gameEpoch: 1,
    turn: 4,
    phase: "MAIN1",
    activeSeat: 1,
    seat,
    players,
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

const AKKI_ART = "a".repeat(64);
const ELVES_ART = "e".repeat(64);
const GIANT_ART = "b".repeat(64);

const card = (over: Record<string, unknown>) => ({
  seat: 1,
  owner: 1,
  known: true,
  tapped: false,
  faceDown: false,
  kind: "creature",
  types: "Creature",
  power: 2,
  toughness: 2,
  enteredAt: 3,
  ...over,
});
const TOKTOK = card({
  id: "card:7",
  name: "Tok-Tok, Volcano Born",
  types: "Legendary Creature — Goblin Shaman",
  art: AKKI_ART,
  flipped: true,
  rulesText: "Protection from red",
});
const ELVES = card({
  id: "card:8",
  name: "Llanowar Elves",
  types: "Creature — Elf Druid",
  power: 1,
  toughness: 1,
  art: ELVES_ART,
  rulesText: "{T}: Add {G}.",
});
const STOMP = {
  id: "stack:3",
  source: "card:9",
  name: "Stomp",
  owner: 1,
  controller: 1,
  kind: "spell",
  description: "Stomp",
  art: GIANT_ART,
  manaCost: "{1}{R}",
  rulesText: "Damage can't be prevented this turn. Stomp deals 2 damage to any target.",
  targets: [],
};

const tableCard = (c: HTMLElement, id: string) =>
  c.querySelector<HTMLElement>(`[data-object-id="${id}"]`)!;
/** An <img>'s load failing, as the browser fires it (error does not bubble). */
const fail = (img: Element) => act(() => void fireEvent.error(img));

describe("F-0230-A · a card half wears its whole card's picture", () => {
  it("Stomp on the stack draws the picture the server put on it", () => {
    const c = open(2).container;
    send(state(2, { stack: [STOMP] }));
    const stomp = tableCard(c, "stack:3");
    const pictures = [...stomp.querySelectorAll("img")].map((i) => i.getAttribute("src"));
    expect(
      pictures.some((src) => src?.includes(GIANT_ART)),
      String(pictures),
    ).toBe(true);
    expect(stomp.querySelector(".bf-window-words")).toBeNull();
  });
});

describe("F-0230-B · a flipped card is its own card upside down", () => {
  it("on the table: the art window turned, an unflipped card not", () => {
    const c = open(2).container;
    send(state(2, { battlefield: [TOKTOK, ELVES] }));
    const window = tableCard(c, "card:7").querySelector<HTMLElement>(".bf-window")!;
    expect(window.classList.contains("bf-flipped")).toBe(true);
    expect(window.querySelector(".bf-art, .bf-crop")).not.toBeNull();
    expect(
      tableCard(c, "card:8").querySelector(".bf-window")!.classList.contains("bf-flipped"),
    ).toBe(false);
  });

  const snap = { seat: 1, players: [], battlefield: [] } as unknown as Snapshot;
  const asCard = (over: Record<string, unknown>) =>
    ({
      ...TOKTOK,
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

  it("in the close-up and a report's big card: the whole scan upside down", () => {
    const tok = asCard({});
    const inspect = render(
      <Inspect
        card={tok}
        name={tok.name}
        costNow={null}
        artUrl={(a) => `/api/pictures/${a}`}
        board={snap}
        mySeat={2}
        onClose={vi.fn()}
      />,
    );
    expect(inspect.container.querySelector(".gs-inspect-art.bf-scan-flipped")).not.toBeNull();
    inspect.unmount();
    const big = render(<BigCard card={tok} artUrl={(a) => `/api/pictures/${a}`} />);
    expect(big.container.querySelector(".gs-win-bigcard.bf-scan-flipped")).not.toBeNull();
    big.unmount();
    const plain = render(
      <BigCard card={asCard({ flipped: undefined })} artUrl={(a) => `/api/pictures/${a}`} />,
    );
    expect(plain.container.querySelector(".bf-scan-flipped")).toBeNull();
  });
});

describe("F-0230-C · words when a picture fails", () => {
  // Spec 0266 item 9 (Decision 134 Q9): on the table a failed picture leaves the card's name on
  // its face, never its small words (the stack keeps its words, below).
  it("no name while the picture loads; its name once it fails, on every card wearing it", () => {
    const c = open(2).container;
    // Another card wearing the same picture (never piled with the Elves: another name).
    const twin = { ...ELVES, id: "card:10", name: "Elvish Mystic", enteredAt: 4 };
    send(state(2, { battlefield: [ELVES, twin, TOKTOK] }));
    const elves = () => tableCard(c, "card:8");
    // Loading (no load or error yet): the picture, never the words.
    expect(elves().querySelector(".bf-art, .bf-crop")).not.toBeNull();
    expect(elves().querySelector(".bf-window-name")).toBeNull();
    fail(elves().querySelector(".bf-art, .bf-crop")!);
    for (const [id, name] of [
      ["card:8", "Llanowar Elves"],
      ["card:10", "Elvish Mystic"],
    ]) {
      const window = tableCard(c, id!).querySelector<HTMLElement>(".bf-window")!;
      expect(window.textContent, id).toBe(name);
      expect(window.querySelector(".bf-window-words")).toBeNull();
      expect(tableCard(c, id!).querySelector(".bf-art, .bf-crop")).toBeNull();
    }
    // Another card's picture is untouched, and a later board keeps the name.
    expect(tableCard(c, "card:7").querySelector(".bf-art, .bf-crop")).not.toBeNull();
    send(state(2, { battlefield: [{ ...ELVES, tapped: true }, twin, TOKTOK] }));
    expect(elves().querySelector(".bf-window-name")?.textContent).toBe("Llanowar Elves");
  });

  it("on the stack: a spell whose picture fails shows its words", () => {
    const c = open(2).container;
    send(state(2, { stack: [STOMP] }));
    const img = [...tableCard(c, "stack:3").querySelectorAll("img")].find((i) =>
      i.getAttribute("src")?.includes(GIANT_ART),
    )!;
    // The sharp copy failing is not a failure: the table copy stays.
    expect(failedSha(`/api/pictures/${GIANT_ART}?size=full`)).toBeNull();
    fail(img);
    const stomp = tableCard(c, "stack:3");
    expect(stomp.querySelector(`img[src*="${GIANT_ART}"]`)).toBeNull();
    expect(stomp.querySelector(".bf-window-words")?.textContent).toContain(
      "Damage can't be prevented",
    );
  });

  it("the card being cast with no picture shows its words", () => {
    const c = open(1).container;
    const stomp = card({
      id: "card:9",
      name: "Stomp",
      kind: "instant",
      types: "Instant — Adventure",
      manaCost: "{1}{R}",
      art: null,
      rulesText: "Damage can't be prevented this turn. Stomp deals 2 damage to any target.",
    });
    send(state(1, { casting: [stomp] }));
    const cast = c.querySelector<HTMLElement>(".gs-cast:not(.gs-cast-leaving)")!;
    expect(cast.querySelector(".gs-cast-words .bf-rules")?.textContent).toContain(
      "Damage can't be prevented",
    );
  });

  it("withoutFailed copies only what changes and drops art, crop and backArt", () => {
    const board = {
      battlefield: [
        { id: "a", art: "x1", crop: "x2" },
        { id: "b", art: "y" },
      ],
    };
    expect(withoutFailed(board, new Set())).toBe(board);
    const out = withoutFailed(board, new Set(["x1", "x2", "z"]));
    expect(out.battlefield[0]).toEqual({ id: "a", art: null, crop: null });
    expect(out.battlefield[1]).toBe(board.battlefield[1]);
    const back = withoutFailed({ c: { art: "k", backArt: "z" } }, new Set(["z"]));
    expect(back.c).toEqual({ art: "k", backArt: null });
    expect(failedPictures().size).toBe(0);
    expect(failedSha(`/api/pictures/${ELVES_ART}`)).toBe(ELVES_ART);
    expect(failedSha("/assets/mana/G.svg")).toBeNull();
  });
});
