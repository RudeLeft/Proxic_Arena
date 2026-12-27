// @vitest-environment jsdom

// Spec 0207 (Phase 12 Decision 76, F-0207-F) -- a card that specialized or
// flipped is the standard report on the other player's screen: the real game
// screen, its socket replaced (the test hands it the worker's reveal itself),
// shows the sentence, the new card, the chosen colour's plate, no "where it
// went" tag, and a card with no picture keeps its words inside its tile. Who
// is sent the report is the worker's (Report0207Test) and the Lab's
// (FACE-SPECIALIZE, FACE-FLIP "reported" steps).

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_LOBBY, type MatchView } from "../lobby/lobby";
import { reduceMatch, type MatchState } from "../match/state";

const socket = vi.hoisted(() => ({
  onState: null as null | ((apply: (previous: MatchState) => MatchState) => void),
}));
vi.mock("../match/connection", async (original) => ({
  ...(await original<typeof import("../match/connection")>()),
  connectMatch: (_url: string, onState: (apply: (previous: MatchState) => MatchState) => void) => {
    socket.onState = onState;
    return {
      answer: () => {},
      search: () => {},
      concede: () => {},
      endForAway: () => {},
      close: () => {},
    };
  },
}));
vi.mock("../shell/LobbyConnection", () => ({
  useLobbyConnection: () => ({ lobby: EMPTY_LOBBY, setLobby: () => {}, send: () => {} }),
}));

const { GameScreen } = await import("./GameScreen");

const size = { width: 1920, height: 1080 };
beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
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
      playState: "running",
    } as unknown as Animation;
  };
});
afterEach(() => {
  vi.unstubAllGlobals();
  delete (Element.prototype as { animate?: unknown }).animate;
  document.body.innerHTML = "";
});
HTMLCanvasElement.prototype.getContext = (() => null) as never;
Object.defineProperty(HTMLElement.prototype, "clientWidth", {
  configurable: true,
  get: () => size.width,
});
Object.defineProperty(HTMLElement.prototype, "clientHeight", {
  configurable: true,
  get: () => size.height,
});

const match = {
  matchId: "m-1",
  status: "RUNNING",
  failureCode: null,
  participants: [
    { seatNumber: 1, userId: "u-1", displayName: "Alice" },
    { seatNumber: 2, userId: "u-2", displayName: "Bob" },
  ],
  outcome: null,
} as unknown as MatchView;

const card = (id: number, name: string, seat = 1, extra: Record<string, unknown> = {}) => ({
  id: `card:${id}`,
  seat,
  name,
  kind: "creature",
  types: "Creature — Bear",
  known: true,
  power: 2,
  toughness: 2,
  ...extra,
});

let revision = 0;
function send(message: Record<string, unknown>) {
  act(() => socket.onState!((previous) => reduceMatch(previous, message)));
}
function board(over: Record<string, unknown>) {
  revision += 1;
  send({
    type: "MATCH_SNAPSHOT",
    state: {
      stateRevision: revision,
      gameEpoch: 1,
      turn: 5,
      phase: "MAIN1",
      activeSeat: 2,
      seat: 1,
      players: [
        { seat: 1, name: "Alice", life: 20, handCount: 1, libraryCount: 50 },
        { seat: 2, name: "Bob", life: 20, handCount: 5, libraryCount: 50 },
      ],
      battlefield: [],
      hand: [card(1, "Grizzly Bears")],
      graveyard: [],
      exile: [],
      stack: [],
      ...over,
    },
  });
}
function open() {
  return render(<GameScreen match={match} me="u-1" onLeave={() => {}} />).container;
}

describe("a card that changed in place is the standard report (F-0207-F)", () => {
  const skanos = {
    key: "reveal:4",
    stamp: 4,
    title: "Skanos, Dragon Vassal specialized into Skanos, White Dragon Vassal.",
    by: 2,
    source: "Skanos, Dragon Vassal",
    said: "Skanos, Dragon Vassal specialized into Skanos, White Dragon Vassal.",
    // The worker's card, shown with no picture (the deck brought none) and no "to".
    cards: [
      {
        ...card(0, "Skanos, White Dragon Vassal", 2, {
          types: "Legendary Creature — Dragon Ranger",
        }),
        id: "revealed:4:0",
      },
    ],
    marks: [{ kind: "color", color: "white" }],
  };

  it("Bob's Skanos specialized: his medallion, the sentence, the new card, the white plate, no tag", () => {
    const c = open();
    board({ reveal: skanos });
    const tray = c.querySelector<HTMLElement>(".gs-reveal")!;
    expect(tray).not.toBeNull();
    expect(tray.querySelector(".gs-reveal-by")!.textContent).toBe("Bob · Skanos, Dragon Vassal");
    expect(tray.querySelector(".gs-reveal-said")!.textContent).toBe(
      "Skanos, Dragon Vassal specialized into Skanos, White Dragon Vassal.",
    );
    expect(tray.textContent).not.toMatch(/Revealed by/);
    const shown = tray.querySelector<HTMLElement>('[data-revealed-id="revealed:4:0"]')!;
    expect(shown.querySelector(".gs-reveal-name")!.textContent).toBe("Skanos, White Dragon Vassal");
    expect(shown.querySelector(".gs-reveal-to")).toBeNull();
    expect(shown.querySelector(".gs-win-bigcard-words")).not.toBeNull();
    const plate = tray.querySelector<HTMLElement>('[data-mark="color"]')!;
    expect(plate.querySelector(".gs-reveal-mark-white")).not.toBeNull();
    expect(plate.querySelector(".gs-reveal-name")!.textContent).toBe("White");
    expect(plate.querySelector(".gs-reveal-to")!.textContent).toBe("Chosen");
  });

  it("a flip card: the same report, no plate", () => {
    const c = open();
    board({
      reveal: {
        key: "reveal:5",
        stamp: 5,
        title: "Bushi Tenderfoot flipped into Kenzo the Hardhearted.",
        by: 2,
        source: "Bushi Tenderfoot",
        said: "Bushi Tenderfoot flipped into Kenzo the Hardhearted.",
        cards: [{ ...card(0, "Kenzo the Hardhearted", 2), id: "revealed:5:0" }],
      },
    });
    const tray = c.querySelector<HTMLElement>(".gs-reveal")!;
    expect(tray.querySelector(".gs-reveal-said")!.textContent).toBe(
      "Bushi Tenderfoot flipped into Kenzo the Hardhearted.",
    );
    expect(tray.querySelector("[data-mark]")).toBeNull();
    expect(tray.querySelector(".gs-reveal-to")).toBeNull();
  });

  it("a card with no picture keeps its words inside its tile in the report column", () => {
    const css = readFileSync(join(process.cwd(), "src", "battlefield", "game.css"), "utf8");
    const tile = /\.gs-report-column \.gs-win-bigcard-words \{([^}]*)\}/.exec(css)![1]!;
    expect(tile).toMatch(/overflow:\s*hidden/);
    const name = /\.gs-report-column \.gs-win-bigcard-words b \{([^}]*)\}/.exec(css)![1]!;
    expect(name).toMatch(/-webkit-line-clamp:\s*3/);
  });
});
