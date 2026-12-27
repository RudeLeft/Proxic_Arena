// @vitest-environment jsdom

// Owner report 2026-10-21: after a server update players had to reload,
// sometimes several times, before they saw each other online, and
// leaving a room sometimes did not take. These are the client's halves
// of those fixes: a connection that comes back on its own, a session
// that says it has ended, and a room you have left that stays left.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_LOBBY, type LobbyState, type RoomView } from "./state";
import { PING_MS, QUIET_MS, WAKE_REPLY_MS, adoptCurrentRoom, connectLobby } from "./connection";
import { reduceLobby } from "./reduce";
import { EMPTY_MATCH, type MatchState } from "../match/state";
import { connectMatch } from "../match/connection";
import { PROTOCOL_VERSION } from "../base/protocol";
import { onServerNewer } from "../shell/updateReload";

const PING = JSON.stringify({ type: "PING" });

class FakeSocket extends EventTarget {
  static made: FakeSocket[] = [];
  sent: string[] = [];
  static readonly OPEN = 1;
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
  close() {}
  opened() {
    this.readyState = 1;
    const event = new Event("open");
    this.dispatchEvent(event);
    this.onopen?.(event);
  }
  dropped(code = 1006) {
    this.readyState = 3;
    const event = Object.assign(new Event("close"), { code }) as CloseEvent;
    this.dispatchEvent(event);
    this.onclose?.(event);
  }
  says(message: Record<string, unknown>) {
    const event = Object.assign(new Event("message"), {
      data: JSON.stringify(message),
    }) as MessageEvent;
    this.dispatchEvent(event);
    this.onmessage?.(event);
  }
}

function room(overrides: Partial<RoomView> = {}): RoomView {
  return {
    roomId: "r-1",
    name: "Pat's room",
    hostUserId: "u-pat",
    presetId: "OPEN_FORMAT_1V1",
    desiredPlayerCount: 2,
    status: "OPEN",
    revision: 5,
    everyoneReady: false,
    members: [],
    ...overrides,
  };
}

/** Every connection a test opened, closed after it (each listens for the page coming back). */
const opened: { close(): void }[] = [];

/** A lobby wired to a fake socket; returns the state as it stands. */
function lobby(onReopen = () => {}) {
  let state: LobbyState = EMPTY_LOBBY;
  const socket = connectLobby(
    "ws://x/ws/user",
    (next) => {
      state = next(state);
    },
    FakeSocket as unknown as typeof WebSocket,
    { onReopen, delays: [100, 200] },
  );
  opened.push(socket);
  return { socket, now: () => state };
}

beforeEach(() => {
  FakeSocket.made = [];
  vi.useFakeTimers();
});
afterEach(() => {
  for (const socket of opened.splice(0)) socket.close();
  vi.useRealTimers();
});

describe("the lobby connection", () => {
  it("reconnects on its own after a drop, and catches up once back", () => {
    const onReopen = vi.fn();
    const { now } = lobby(onReopen);
    FakeSocket.made[0]!.opened();
    expect(now().connection).toBe("open");

    FakeSocket.made[0]!.dropped();
    expect(now().connection).toBe("reconnecting");
    vi.advanceTimersByTime(100);
    expect(FakeSocket.made).toHaveLength(2);

    // The server is still down: the next wait is longer.
    FakeSocket.made[1]!.dropped();
    vi.advanceTimersByTime(150);
    expect(FakeSocket.made).toHaveLength(2);
    vi.advanceTimersByTime(50);
    expect(FakeSocket.made).toHaveLength(3);

    FakeSocket.made[2]!.opened();
    expect(now().connection).toBe("open");
    expect(onReopen).toHaveBeenCalledTimes(1);
  });

  /**
   * 2026-10-24: a network that vanishes without closing the connection
   * left the header saying "Connected" for minutes. It pings; silence
   * past QUIET_MS is a drop like any other, and it reconnects.
   */
  it("pings while open, and counts a long silence as a drop", () => {
    const onReopen = vi.fn();
    const { now } = lobby(onReopen);
    const first = FakeSocket.made[0]!;
    first.opened();

    vi.advanceTimersByTime(PING_MS);
    expect(first.sent).toContain(JSON.stringify({ type: "PING" }));
    first.says({ type: "PONG" }); // the server answered: still here
    vi.advanceTimersByTime(PING_MS * 2);
    expect(now().connection).toBe("open");

    // Nothing heard since the PONG: lost, said so, and back again.
    vi.advanceTimersByTime(QUIET_MS);
    expect(now().connection).toBe("reconnecting");
    vi.advanceTimersByTime(100);
    expect(FakeSocket.made).toHaveLength(2);
    FakeSocket.made[1]!.opened();
    expect(now().connection).toBe("open");
    expect(onReopen).toHaveBeenCalledTimes(1);
  });

  /**
   * P11-E13: a hidden tab's timers run late -- Chromium's once a minute
   * after 5 minutes hidden -- while its connection is fine and every PING
   * is answered at once. Here the clock jumps 40 s before each of the page's
   * timers fires (each runs once, a minute apart), as in such a tab. The old
   * check saw "nothing heard for 60 s" and dropped the connection at the
   * first such beat; ten minutes of them must keep the one socket.
   */
  it("keeps a hidden tab's connection while its slowed beats are answered", () => {
    const onReopen = vi.fn();
    const { now } = lobby(onReopen);
    const first = FakeSocket.made[0]!;
    first.opened();
    for (let minute = 0; minute < 10; minute++) {
      vi.setSystemTime(Date.now() + 40_000);
      vi.advanceTimersToNextTimer(); // the beat, a minute late: asks afresh
      expect(first.sent.at(-1)).toBe(PING);
      first.says({ type: "PONG" });
      vi.advanceTimersToNextTimer(); // its check: answered
      expect(now().connection).toBe("open");
    }
    expect(FakeSocket.made).toHaveLength(1);
    expect(onReopen).not.toHaveBeenCalled();
  });

  /**
   * P11-E13: a frozen tab (Edge's sleeping tabs, Chrome's savers) runs no
   * code at all for minutes; its connection stays open. On waking, the
   * first beat is ten minutes late: that is the page asleep, not the
   * connection silent, so it asks again rather than dropping it -- and a
   * check that itself wakes far too late judges nothing either.
   */
  it("asks again, rather than dropping, when a frozen tab wakes", () => {
    const { now } = lobby(vi.fn());
    const first = FakeSocket.made[0]!;
    first.opened();
    vi.advanceTimersByTime(PING_MS);
    first.says({ type: "PONG" });

    vi.setSystemTime(Date.now() + 10 * 60_000);
    vi.advanceTimersToNextTimer(); // the late beat
    expect(now().connection).toBe("open");
    expect(first.sent.at(-1)).toBe(PING);
    // Frozen again before the answer was read: its check fires ten minutes on.
    vi.setSystemTime(Date.now() + 10 * 60_000);
    vi.advanceTimersToNextTimer();
    expect(now().connection).toBe("open");
    first.says({ type: "PONG" }); // the answer, read on waking
    // Then beats on time again, each PING answered as soon as it is sent.
    for (let timer = 0, sent = first.sent.length; timer < 8; timer++) {
      vi.advanceTimersToNextTimer();
      if (first.sent.length > sent) first.says({ type: "PONG" });
      sent = first.sent.length;
    }
    expect(now().connection).toBe("open");
    expect(FakeSocket.made).toHaveLength(1);
  });

  /**
   * P11-E13: and a connection that really died is still found -- in a
   * slowed hidden tab (its fresh PING unanswered at the next wake-up), and
   * in a tab that woke from a freeze onto a dead network (WAKE_REPLY_MS on).
   */
  it("still drops a dead connection in a slowed tab, and after a freeze", () => {
    const slowed = lobby(vi.fn());
    const a = FakeSocket.made[0]!;
    a.opened();
    vi.setSystemTime(Date.now() + 40_000);
    vi.advanceTimersToNextTimer(); // a late beat: PING, never answered
    expect(slowed.now().connection).toBe("open");
    vi.setSystemTime(Date.now() + 55_000);
    vi.advanceTimersToNextTimer(); // its check, at the next wake-up a minute on
    expect(slowed.now().connection).toBe("reconnecting");
    slowed.socket.close();

    FakeSocket.made = [];
    const woken = lobby(vi.fn());
    const b = FakeSocket.made[0]!;
    b.opened();
    vi.setSystemTime(Date.now() + 10 * 60_000);
    vi.advanceTimersToNextTimer(); // late: asks, does not judge
    expect(woken.now().connection).toBe("open");
    vi.advanceTimersByTime(WAKE_REPLY_MS - 1);
    expect(woken.now().connection).toBe("open");
    vi.advanceTimersByTime(1); // that fresh PING unanswered: found at once, not a minute on
    expect(woken.now().connection).toBe("reconnecting");
  });

  /**
   * Owner 2026-10-24: a refresh closes the connection on its way out,
   * and for an instant the page said "Reconnecting…". A page that is
   * leaving says nothing and does not reconnect; one the browser brings
   * back from its back/forward cache connects again.
   */
  it("says nothing when the page itself is leaving, and comes back with the page", () => {
    const { now } = lobby(vi.fn());
    FakeSocket.made[0]!.opened();

    window.dispatchEvent(new Event("pagehide"));
    FakeSocket.made[0]!.dropped();
    expect(now().connection).toBe("open");
    vi.advanceTimersByTime(1000);
    expect(FakeSocket.made).toHaveLength(1);

    window.dispatchEvent(new Event("pageshow"));
    expect(FakeSocket.made).toHaveLength(2);
  });

  it("does not catch up on the first connection", () => {
    const onReopen = vi.fn();
    lobby(onReopen);
    FakeSocket.made[0]!.opened();
    expect(onReopen).not.toHaveBeenCalled();
  });

  it("stops when the session has ended, and says so", () => {
    const { now } = lobby();
    FakeSocket.made[0]!.opened();
    FakeSocket.made[0]!.says({ type: "SESSION_ENDED", reason: "revoked" });
    FakeSocket.made[0]!.dropped(1008);
    expect(now().connection).toBe("ended");
    vi.advanceTimersByTime(10_000);
    expect(FakeSocket.made).toHaveLength(1);
  });

  it("does not reconnect when refused for not being signed in", () => {
    const { now } = lobby();
    FakeSocket.made[0]!.dropped(1008);
    expect(now().connection).toBe("ended");
    vi.advanceTimersByTime(10_000);
    expect(FakeSocket.made).toHaveLength(1);
  });

  it("does not reconnect after the page closes it", () => {
    const { socket } = lobby();
    FakeSocket.made[0]!.opened();
    socket.close();
    FakeSocket.made[0]!.dropped();
    vi.advanceTimersByTime(10_000);
    expect(FakeSocket.made).toHaveLength(1);
  });
});

describe("a room you have left", () => {
  it("is not brought back by a late message from before you left", () => {
    const left: LobbyState = { ...EMPTY_LOBBY, left: { roomId: "r-1", revision: 6 } };
    const late = reduceLobby(left, { type: "ROOM", room: room({ revision: 6 }) });
    expect(late.room).toBeNull();
  });

  it("can still be joined again", () => {
    const left: LobbyState = { ...EMPTY_LOBBY, left: { roomId: "r-1", revision: 6 } };
    const back = reduceLobby(left, { type: "ROOM", room: room({ revision: 7 }) });
    expect(back.room?.revision).toBe(7);
  });

  it("is remembered when the room closes", () => {
    const inRoom: LobbyState = { ...EMPTY_LOBBY, room: room() };
    const closed = reduceLobby(inRoom, { type: "ROOM_CLOSED", roomId: "r-1", reason: "HOST_LEFT" });
    expect(closed.left).toEqual({ roomId: "r-1", revision: 5 });
  });
});

describe("catching up after a reconnect", () => {
  it("drops a room the server no longer has you in", () => {
    const after = adoptCurrentRoom({ ...EMPTY_LOBBY, room: room() }, null);
    expect(after.room).toBeNull();
    expect(after.left).toEqual({ roomId: "r-1", revision: 5 });
  });

  it("takes a newer room and keeps a newer one it already has", () => {
    const shown: LobbyState = { ...EMPTY_LOBBY, room: room({ revision: 5 }) };
    expect(adoptCurrentRoom(shown, room({ revision: 8 })).room?.revision).toBe(8);
    expect(adoptCurrentRoom(shown, room({ revision: 3 })).room?.revision).toBe(5);
  });
});

/**
 * What waits for an answer, after a reconnect. The server sends again what
 * still stands and says nothing of what ended while the line was down, so the
 * page lets go of the rest once it has heard everything (its PING answered).
 */
describe("an invitation or a request, after the connection was lost", () => {
  const pat = { userId: "u-pat", displayName: "Pat" };
  const place = { roomId: "r-1", roomName: "Pat's room" };
  const invited = { type: "INVITED", ...place, from: pat };
  const waiting: [string, Record<string, unknown>, (state: LobbyState) => unknown][] = [
    ["an invitation to you", invited, (s) => s.invitation],
    ["your invitation", { type: "INVITATION_SENT", roomId: "r-1", to: pat }, (s) => s.outgoing],
    ["your request to join", { type: "JOIN_ASK_SENT", ...place, host: pat }, (s) => s.asking],
    ["a request to join your room", { type: "JOIN_ASKED", ...place, from: pat }, (s) => s.askedBy],
  ];
  const back = (message: Record<string, unknown>) => {
    const { now } = lobby();
    FakeSocket.made[0]!.opened();
    FakeSocket.made[0]!.says(message);
    FakeSocket.made[0]!.dropped();
    vi.advanceTimersByTime(100);
    const socket = FakeSocket.made[1]!;
    socket.opened();
    return { now, socket };
  };

  it.each(waiting)("%s that ended meanwhile is gone", (_, message, held) => {
    const { now, socket } = back(message);
    expect(held(now())).not.toBeNull();
    socket.says({ type: "PRESENCE", users: [] });
    socket.says({ type: "PONG" });
    expect(held(now())).toBeNull();
    expect(socket.sent).toContain(PING);
  });

  it.each(waiting)("%s that still stands never leaves the page", (_, message, held) => {
    const { now, socket } = back(message);
    expect(held(now())).not.toBeNull();
    socket.says(message);
    expect(held(now())).not.toBeNull();
    socket.says({ type: "PONG" });
    expect(held(now())).not.toBeNull();
    // A later answer to a PING is only that.
    socket.says({ type: "PONG" });
    expect(held(now())).not.toBeNull();
  });

  it("one that came after the reconnect stays", () => {
    const { now, socket } = back({ type: "PRESENCE", users: [] });
    socket.says({ type: "PONG" });
    socket.says(invited);
    socket.says({ type: "PONG" });
    expect(now().invitation?.roomId).toBe("r-1");
  });
});

describe("the game connection", () => {
  function game() {
    let state: MatchState = { ...EMPTY_MATCH };
    const socket = connectMatch(
      "ws://x/ws/matches/m",
      (apply) => {
        state = apply(state);
      },
      (url) => new FakeSocket(url) as unknown as WebSocket,
      [100],
    );
    opened.push(socket);
    return () => state;
  }

  it("reconnects on its own and sets the question on screen aside meanwhile", () => {
    const now = game();
    FakeSocket.made[0]!.opened();
    FakeSocket.made[0]!.says({ type: "MATCH_HELLO", seat: 1 });
    FakeSocket.made[0]!.says({
      type: "DECISION_REQUEST",
      decisionId: 7,
      actedForSeat: 1,
      kind: "chooseSpellAbilityToPlay",
      stateVersion: 42,
      options: [{ actionId: "action:0:card:7", label: "Mountain - tap" }],
    });
    expect(now().decision?.decisionId).toBe(7);
    FakeSocket.made[0]!.dropped();
    expect(now().connection).toBe("reconnecting");
    expect(now().decision).toBeNull();
    vi.advanceTimersByTime(100);
    expect(FakeSocket.made).toHaveLength(2);
    FakeSocket.made[1]!.says({ type: "MATCH_HELLO", seat: 1 });
    expect(now().connection).toBe("open");
  });

  // Spec 0067 (F-0067-D) -- a spectator's game ended: told, then closed
  // normally by the server. No retry, no "no longer connected".
  it("does not retry once the game has ended", () => {
    const now = game();
    FakeSocket.made[0]!.opened();
    FakeSocket.made[0]!.says({ type: "MATCH_HELLO", seat: 0, spectator: true });
    FakeSocket.made[0]!.says({
      type: "MATCH_ENDED",
      matchId: "m",
      status: "ENDED",
      outcome: "WINNER",
      winningSeat: 1,
      endedOnTurn: 9,
      lossReason: "LifeReachedZero",
    });
    FakeSocket.made[0]!.dropped(1000);
    expect(now().connection).toBe("closed");
    expect(now().ended?.outcome?.winningSeat).toBe(1);
    vi.advanceTimersByTime(10_000);
    expect(FakeSocket.made).toHaveLength(1);
  });

  // Spec 0067 (F-0067-D) -- a hiccup while spectating: back on its own.
  it("a spectator's dropped connection comes back, and the game is not over", () => {
    const now = game();
    FakeSocket.made[0]!.opened();
    FakeSocket.made[0]!.says({ type: "MATCH_HELLO", seat: 0, spectator: true });
    FakeSocket.made[0]!.dropped(1006);
    expect(now().connection).toBe("reconnecting");
    expect(now().ended ?? null).toBeNull();
    vi.advanceTimersByTime(100);
    expect(FakeSocket.made).toHaveLength(2);
    FakeSocket.made[1]!.says({ type: "MATCH_HELLO", seat: 0, spectator: true });
    expect(now().connection).toBe("open");
  });

  it("a concession sent as the page was leaving says so when the page comes back", () => {
    let state: MatchState = { ...EMPTY_MATCH };
    vi.stubGlobal("WebSocket", FakeSocket);
    const socket = connectMatch(
      "ws://x/ws/matches/m",
      (apply) => {
        state = apply(state);
      },
      (url) => new FakeSocket(url) as unknown as WebSocket,
      [100],
    );
    opened.push(socket);
    FakeSocket.made[0]!.opened();
    socket.concede();
    window.dispatchEvent(new Event("pagehide"));
    FakeSocket.made[0]!.dropped();
    window.dispatchEvent(new Event("pageshow"));
    vi.unstubAllGlobals();
    expect(FakeSocket.made).toHaveLength(2);
    expect(state.concession).toBe("UNREACHABLE");
  });

  it("does not retry when it is not your match", () => {
    const now = game();
    FakeSocket.made[0]!.dropped(1008);
    expect(now().connection).toBe("closed");
    vi.advanceTimersByTime(10_000);
    expect(FakeSocket.made).toHaveLength(1);
  });
});

/**
 * Spec 0260 item 10 (deep dive 5, D2): back from the browser's back/forward
 * cache while a retry waits. One connection, not two: the waiting retry is
 * the one that opens, and the old connection's late close and messages are
 * not this page's.
 */
describe("spec 0260 item 10: one Lobby connection", () => {
  it("back while a retry waits: one new connection, and the old one's close and messages are ignored", () => {
    const { now } = lobby();
    const old = FakeSocket.made[0]!;
    old.opened();
    old.dropped();
    expect(now().connection).toBe("reconnecting");
    // Away and back (the back/forward cache) before the retry's 100 ms.
    window.dispatchEvent(new Event("pagehide"));
    window.dispatchEvent(new Event("pageshow"));
    expect(FakeSocket.made).toHaveLength(2);
    vi.advanceTimersByTime(1_000);
    expect(FakeSocket.made, "the waiting retry opened a second connection").toHaveLength(2);
    const current = FakeSocket.made[1]!;
    current.opened();
    expect(now().connection).toBe("open");
    // The old connection's late words and close change nothing.
    old.says({ type: "UPDATE_WAITING", on: true });
    expect(now().updateWaiting).toBe(false);
    old.dropped();
    expect(now().connection).toBe("open");
    vi.advanceTimersByTime(1_000);
    expect(FakeSocket.made).toHaveLength(2);
  });

  it("a connection still closing when the page comes back: its close, when it comes, opens nothing", () => {
    const { now } = lobby();
    const old = FakeSocket.made[0]!;
    old.opened();
    old.readyState = 2; // closing; the browser has not said "close" yet
    window.dispatchEvent(new Event("pagehide"));
    window.dispatchEvent(new Event("pageshow"));
    expect(FakeSocket.made).toHaveLength(2);
    FakeSocket.made[1]!.opened();
    old.dropped();
    expect(now().connection).toBe("open");
    vi.advanceTimersByTime(1_000);
    expect(FakeSocket.made, "the old connection's close started a retry").toHaveLength(2);
  });
});

/**
 * Spec 0260 item 9 (deep dive 5, D1): a frame of the next protocol version,
 * on the Lobby's connection and on a game's, is acted on by neither; the page
 * is told the server is newer (its update notice asks for a reload).
 */
describe("spec 0260 item 9: a newer server's frame", () => {
  it("the Lobby and a game act on nothing in it, and the page is told once", () => {
    const told = vi.fn();
    const stop = onServerNewer(told);
    const { now } = lobby();
    FakeSocket.made[0]!.opened();
    FakeSocket.made[0]!.says({
      protocolVersion: PROTOCOL_VERSION + 1,
      type: "UPDATE_WAITING",
      on: true,
    });
    expect(now().updateWaiting).toBe(false);
    expect(told).toHaveBeenCalledTimes(1);
    // The same frame from this version is acted on.
    FakeSocket.made[0]!.says({
      protocolVersion: PROTOCOL_VERSION,
      type: "UPDATE_WAITING",
      on: true,
    });
    expect(now().updateWaiting).toBe(true);

    let game: MatchState = EMPTY_MATCH;
    const match = connectMatch(
      "ws://x/ws/match/m",
      (apply) => {
        game = apply(game);
      },
      (url) => new FakeSocket(url) as unknown as WebSocket,
    );
    opened.push(match);
    const socket = FakeSocket.made[FakeSocket.made.length - 1]!;
    socket.opened();
    socket.says({
      protocolVersion: PROTOCOL_VERSION + 1,
      type: "MATCH_HELLO",
      matchId: "m",
      seat: 1,
    });
    expect(game).toEqual(EMPTY_MATCH);
    socket.says({ protocolVersion: PROTOCOL_VERSION, type: "MATCH_HELLO", matchId: "m", seat: 1 });
    expect(game).not.toEqual(EMPTY_MATCH);
    expect(told).toHaveBeenCalledTimes(1);
    stop();
  });
});
