// @vitest-environment jsdom

// Spec 0239 (Phase 12 Decision 103; deep dive 3, G9) -- the game's
// connection: reconnecting never shows an older table, a missing full board
// is always got, a catch-up can't stick, and a drop after a link was handed
// to another app (Discord) is seen and mended.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startEarly } from "./early";
import { endEarlyGame, takeEarlyGame } from "./gameSocket";
import { EMPTY_MATCH, type MatchState } from "../match/state";
import { MATCH_RESYNC_WAIT_MS, connectMatch } from "../match/connection";
import { STAYED_MS, pageIsLeaving } from "../shell/pageLife";

class FakeSocket extends EventTarget {
  static made: FakeSocket[] = [];
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;
  sent: string[] = [];
  readyState = 0;
  onopen: ((event: Event) => void) | null = null;
  onmessage: ((event: MessageEvent) => void) | null = null;
  onclose: ((event: CloseEvent) => void) | null = null;
  constructor(readonly url: string) {
    super();
    FakeSocket.made.push(this);
  }
  send(data: string) {
    this.sent.push(data);
  }
  close(code = 1000) {
    this.dropped(code);
  }
  private tell(event: Event) {
    this.dispatchEvent(event);
    const handler = this[`on${event.type}` as "onopen"];
    handler?.(event);
  }
  opened() {
    this.readyState = 1;
    this.tell(new Event("open"));
  }
  says(message: Record<string, unknown>) {
    this.tell(new MessageEvent("message", { data: JSON.stringify(message) }));
  }
  dropped(code = 1006) {
    if (this.readyState === 3) return;
    this.readyState = 3;
    this.tell(new CloseEvent("close", { code }));
  }
}

let rev = 0;
function board(over: Record<string, unknown> = {}) {
  rev += 1;
  return {
    stateRevision: rev,
    gameEpoch: 1,
    turn: 3,
    phase: "MAIN1",
    activeSeat: 2,
    seat: 1,
    players: [
      { seat: 1, name: "Alice", life: 20, handCount: 0, libraryCount: 40, graveyardCount: 0 },
      { seat: 2, name: "Bob", life: 20, handCount: 0, libraryCount: 40, graveyardCount: 0 },
    ],
    battlefield: [],
    hand: [],
    otherHands: [],
    graveyard: [],
    exile: [],
    stack: [],
    casting: [],
    ...over,
  };
}
const step = (phase: string) => ({
  type: "MATCH_STEP",
  state: { gameEpoch: 1, turn: 3, phase },
});

function game(options: Parameters<typeof connectMatch>[4] = {}) {
  let state: MatchState = EMPTY_MATCH;
  const socket = connectMatch(
    "ws://x/ws/matches/m?deltas=1",
    (apply) => {
      state = apply(state);
    },
    (url) => new FakeSocket(url) as unknown as WebSocket,
    [100],
    options,
  );
  return { socket, state: () => state, now: () => FakeSocket.made[FakeSocket.made.length - 1]! };
}
const types = (s: FakeSocket) => s.sent.map((m) => (JSON.parse(m) as { type: string }).type);

/** On board 1, then dropped and back. */
function returned() {
  const g = game();
  g.now().opened();
  g.now().says({ type: "MATCH_HELLO", matchId: "m", seat: 1 });
  g.now().says({ type: "MATCH_SNAPSHOT", state: board() });
  g.now().dropped();
  vi.advanceTimersByTime(100);
  g.now().opened();
  g.now().says({ type: "MATCH_HELLO", matchId: "m", seat: 1 });
  return g;
}

beforeEach(() => {
  FakeSocket.made = [];
  rev = 0;
  vi.useFakeTimers({
    toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"],
  });
  vi.setSystemTime(1_000_000);
});
afterEach(() => {
  endEarlyGame();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("F-0239-D · G9: a catch-up ends, and never from an older table", () => {
  it("only steps missed: over at once, the page says it is ready, and the next one starts from the table as it is", () => {
    const g = returned();
    g.now().says({ type: "MATCH_CATCHUP", from: { gameEpoch: 1, stateRevision: 1 }, count: 2 });
    g.now().says(step("COMBAT_BEGIN"));
    expect(types(g.now())).not.toContain("CAUGHT_UP");
    g.now().says(step("MAIN2"));
    expect(g.state().catchUp ?? null).toBeNull();
    expect(types(g.now())).toEqual(["CAUGHT_UP"]);
    // Two live boards later, another drop: the replay starts from board 3, never board 1.
    g.now().says({ type: "MATCH_SNAPSHOT", state: board() });
    g.now().says({ type: "MATCH_SNAPSHOT", state: board() });
    g.now().dropped();
    vi.advanceTimersByTime(100);
    g.now().opened();
    g.now().says({ type: "MATCH_HELLO", matchId: "m", seat: 1 });
    g.now().says({ type: "MATCH_CATCHUP", from: { gameEpoch: 1, stateRevision: 3 }, count: 1 });
    expect(g.state().catchUp?.from?.stateRevision).toBe(3);
  });

  it("a board and steps missed: still the screen's to finish", () => {
    const g = returned();
    g.now().says({ type: "MATCH_CATCHUP", from: { gameEpoch: 1, stateRevision: 1 }, count: 2 });
    g.now().says({ type: "MATCH_SNAPSHOT", state: board() });
    g.now().says(step("MAIN2"));
    expect(g.state().catchUp?.boards).toHaveLength(1);
    expect(types(g.now())).not.toContain("CAUGHT_UP");
  });

  it("an update that does not fit part way: the whole board asked for ends the wait, straight to now", () => {
    const g = returned();
    g.now().says({ type: "MATCH_CATCHUP", from: { gameEpoch: 1, stateRevision: 1 }, count: 3 });
    // The first missed update builds on a board this page never had.
    g.now().says({ type: "MATCH_DELTA", gameEpoch: 1, from: 77, to: 78 });
    expect(types(g.now())).toContain("MATCH_RESYNC");
    g.now().says({ type: "MATCH_DELTA", gameEpoch: 1, from: 78, to: 79 });
    g.now().says({ type: "MATCH_DELTA", gameEpoch: 1, from: 79, to: 80 });
    rev = 79;
    g.now().says({ type: "MATCH_SNAPSHOT", state: board() });
    const catchUp = g.state().catchUp!;
    expect([catchUp.missed, catchUp.jump]).toEqual([0, true]);
    expect(catchUp.boards.map((b) => b.stateRevision)).toEqual([80]);
  });
});

describe("F-0239-E · G9: a missing full board is got after a refresh too", () => {
  it("the page's first (early) connection: no full board in time, a new connection brings one", async () => {
    vi.stubGlobal("WebSocket", FakeSocket);
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise(() => {})),
    );
    document.cookie = "proxicarena_csrf=token; path=/";
    startEarly("/game");
    const early = FakeSocket.made.find((s) => s.url.includes("/ws/"))!;
    expect(early).toBeTruthy();
    early.opened();
    const g = game({
      first: (_url, own) => takeEarlyGame({ matchId: "m", watching: false, own }),
    });
    await Promise.resolve();
    early.says({ type: "MATCH_HELLO", matchId: "m", seat: 1 });
    early.says({ type: "MATCH_SNAPSHOT", state: board() });
    expect(g.state().board?.stateRevision).toBe(1);
    const before = FakeSocket.made.length;
    early.says({ type: "MATCH_DELTA", gameEpoch: 1, from: 77, to: 78 });
    expect(types(early)).toContain("MATCH_RESYNC");
    vi.advanceTimersByTime(MATCH_RESYNC_WAIT_MS + 100);
    expect(FakeSocket.made.length).toBe(before + 1);
    expect(g.now().url).toContain("resume=1.1");
  });
});

describe("F-0239-F · G9: a page that seemed to leave and did not", () => {
  it("a drop while a link went to another app is mended; a question on screen waits for the server", () => {
    const g = game();
    g.now().opened();
    g.now().says({ type: "MATCH_HELLO", matchId: "m", seat: 1 });
    g.now().says({ type: "MATCH_SNAPSHOT", state: board() });
    g.now().says({
      type: "DECISION_REQUEST",
      decisionId: 7,
      actedForSeat: 1,
      kind: "chooseSpellAbilityToPlay",
      stateVersion: rev,
      options: [{ actionId: "action:0:card:7", label: "Mountain - tap" }],
    });
    expect(g.state().decision?.decisionId).toBe(7);
    window.dispatchEvent(new Event("beforeunload"));
    expect(pageIsLeaving()).toBe(true);
    // A refresh closes the line on its way out: nothing is said.
    g.now().dropped();
    expect(g.state().connection).not.toBe("reconnecting");
    expect(FakeSocket.made).toHaveLength(1);
    // The page is still here: it was Discord's link. The question waits for the server to ask again.
    vi.advanceTimersByTime(STAYED_MS);
    expect(pageIsLeaving()).toBe(false);
    expect(g.state().connection).toBe("reconnecting");
    expect(g.state().decision).toBeNull();
    expect(FakeSocket.made).toHaveLength(2);
    // And the next drop is an ordinary one.
    g.now().opened();
    g.now().dropped();
    vi.advanceTimersByTime(100);
    expect(FakeSocket.made).toHaveLength(3);
  });

  it("a page that does leave says nothing however long it takes to go", () => {
    const g = game();
    g.now().opened();
    g.now().says({ type: "MATCH_HELLO", matchId: "m", seat: 1 });
    window.dispatchEvent(new Event("beforeunload"));
    window.dispatchEvent(new Event("pagehide"));
    g.now().dropped();
    vi.advanceTimersByTime(STAYED_MS * 3);
    expect(pageIsLeaving()).toBe(true);
    expect(g.state().connection).not.toBe("reconnecting");
    expect(FakeSocket.made).toHaveLength(1);
    window.dispatchEvent(new Event("pageshow"));
    expect(pageIsLeaving()).toBe(false);
    g.socket.close();
  });
});
