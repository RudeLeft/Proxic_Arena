// The lobby's connection: opened, kept open, reopened after a drop, and what a
// reconnect catches up on.

import { pageIsLeaving, onPageBack } from "../shell/pageLife";
import { otherProtocol } from "../base/protocol";
import { serverIsNewer } from "../shell/updateReload";
import { matchAnswer } from "./gameRequests";
import { reduceLobby, adoptRoom } from "./reduce";
import { asNamed } from "./readMessages";
import { currentRoomAnswer } from "./roomRequests";
import type { LobbyState, RoomView } from "./state";

export interface LobbySocket {
  send: (message: Record<string, unknown>) => void;
  close: () => void;
}

/** Waits before each try to reconnect, in milliseconds; the last one repeats. */
const RECONNECT_DELAYS: readonly number[] = [500, 1000, 2000, 4000, 8000, 15000];

/**
 * How often an open connection says PING, and how long it may hear
 * nothing at all before it counts as lost. A network that
 * vanishes without closing the connection -- Wi-Fi off, a laptop asleep
 * -- gives the browser no "close" for minutes; the header said
 * "Connected" all that time. The server answers PING with PONG.
 */
export const PING_MS = 20_000;
const PING = JSON.stringify({ type: "PING" });
export const QUIET_MS = 45_000;

/**
 * Hidden tabs. A browser slows a hidden tab's timers (Chromium:
 * at most once a minute after 5 minutes hidden) or freezes the tab
 * outright (Edge's sleeping tabs, Chrome's savers, Safari), while the
 * connection itself stays open and the browser keeps answering the
 * server's own pings. "Nothing heard for 45 s" then only meant "this
 * page's clock didn't look for a minute": the check dropped a healthy
 * connection and reconnected, once a minute, all the while the tab was
 * hidden. So silence is judged by what a hidden tab can still do: answer a
 * PING it has just sent.
 *
 * - A beat on time (visible tab) judges as before: a PING unanswered for
 *   [REPLY_MS], nothing heard for QUIET_MS -- the same moment as ever.
 * - A beat later than [LATE_BEAT_MS] means this page was slowed or asleep,
 *   and an answer may be waiting unread behind it: it judges nothing, sends
 *   a fresh PING, and checks that one [WAKE_REPLY_MS] later. So a dead
 *   connection is still found in a slowed tab (at its next wake-up) and on
 *   waking from a freeze (5 s on).
 * - That check fires late too in a frozen tab; one more than [ASLEEP_MS]
 *   after its PING judges nothing (the next beat, late, asks again).
 */
const REPLY_MS = QUIET_MS - PING_MS;
const LATE_BEAT_MS = 30_000;
export const WAKE_REPLY_MS = 5_000;
const ASLEEP_MS = 90_000;

/** The server's close for "not signed in": reconnecting cannot fix it. */
const POLICY_CLOSE = 1008;

/** After a reconnect, what waits for an answer is said again: what was not ([said]) ended while this page was away. */
function onlyStanding(state: LobbyState, said: readonly Record<string, unknown>[]): LobbyState {
  const again = (type: string) => said.filter((message) => message["type"] === type);
  const has = (type: string, who: string, userId: string) =>
    again(type).some((message) => asNamed(message[who])?.userId === userId);
  return {
    ...state,
    invitation: again("INVITED").length > 0 ? state.invitation : null,
    asking: again("JOIN_ASK_SENT").length > 0 ? state.asking : null,
    outgoing: state.outgoing.filter((sent) => has("INVITATION_SENT", "to", sent.to.userId)),
    askedBy: state.askedBy.filter((asked) => has("JOIN_ASKED", "from", asked.from.userId)),
  };
}

/**
 * Open /ws/user and reduce it into lobby state -- and keep it open.
 *
 * The same socket the server authenticates and revalidates
 * (carry-forward C3). There is no second connection and no token in
 * the URL: the session cookie authenticates the upgrade,
 * which is also why this takes no credentials.
 *
 * A dropped connection is retried on its own (owner report
 * After a server update every page went quietly deaf
 * until each player reloaded, so players saw each other offline).
 * The server re-sends who is online, the players, the rooms and
 * your room on every connection; [onReopen] catches up on what a
 * socket cannot re-send -- a room you were removed from, a match
 * that ended -- while this one was away.
 */
export function connectLobby(
  url: string,
  onState: (next: (previous: LobbyState) => LobbyState) => void,
  WebSocketImpl: typeof WebSocket = WebSocket,
  options: {
    onReopen?: () => void;
    delays?: readonly number[];
    /**
     * A connection already opened for [url] (lobbySocket.ts
     * `takeEarlySocket`), used as the first instead of a new one; its
     * earlier events arrive once the listeners are on. Never for a reconnect.
     */
    first?: (url: string) => WebSocket | null;
  } = {},
): LobbySocket {
  const delays = options.delays ?? RECONNECT_DELAYS;
  let firstOpen = true;
  let closedByUs = false;
  let ended = false;
  let everOpened = false;
  let attempt = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let ws: WebSocket | null = null;

  const open = () => {
    const given = firstOpen ? (options.first?.(url) ?? null) : null;
    firstOpen = false;
    const socket = given ?? new WebSocketImpl(url);
    ws = socket;
    let dropped = false;
    let heard = Date.now();
    let beat: ReturnType<typeof setInterval> | null = null;
    // The first PING since anything was last heard, and the last beat.
    let asked: number | null = null;
    let beatAt = Date.now();
    // On a reconnect, until the server has said all it says on connecting: the
    // messages heard so far. It reads what this page sends only after that, so
    // the answer to a PING sent at once marks the end of it.
    let said: Record<string, unknown>[] | null = null;

    // Silence: lost, and the connection let go.
    const silent = () => {
      lost(1006);
      try {
        socket.close();
      } catch {
        /* already gone */
      }
    };
    // Lost: by the browser's "close", or by silence.
    const lost = (code: number) => {
      // Nor a connection another has already taken over from.
      if (dropped || closedByUs || socket !== ws) return;
      dropped = true;
      if (beat !== null) clearInterval(beat);
      if (ended || code === POLICY_CLOSE) {
        ended = true;
        onState((previous) => ({ ...previous, connection: "ended" }));
        return;
      }
      // A page that is not being told must say so; it also
      // says it is putting that right.
      onState((previous) => ({ ...previous, connection: "reconnecting" }));
      const wait = delays[Math.min(attempt, delays.length - 1)] ?? 0;
      attempt += 1;
      timer = setTimeout(() => {
        timer = null;
        if (!closedByUs) open();
      }, wait);
    };

    socket.addEventListener("open", () => {
      attempt = 0;
      const again = everOpened;
      everOpened = true;
      heard = Date.now();
      beatAt = heard;
      onState((previous) => ({ ...previous, connection: "open" }));
      if (again) {
        said = [];
        socket.send(PING);
        options.onReopen?.();
      }
      beat = setInterval(() => {
        if (closedByUs) {
          if (beat !== null) clearInterval(beat);
          return;
        }
        const now = Date.now();
        const late = now - beatAt > LATE_BEAT_MS;
        beatAt = now;
        // Asleep: an answer may be waiting unread; ask afresh instead.
        if (late) asked = null;
        else if (asked !== null && now - asked >= REPLY_MS && now - heard > QUIET_MS) {
          silent();
          return;
        }
        try {
          socket.send(PING);
        } catch {
          // The silence check catches a socket that cannot send.
        }
        asked ??= now;
        if (late) {
          const woke = asked;
          setTimeout(() => {
            if (dropped || closedByUs || asked !== woke) return; // answered, or gone
            if (Date.now() - woke <= ASLEEP_MS) silent();
          }, WAKE_REPLY_MS);
        }
      }, PING_MS);
    });

    socket.addEventListener("message", (event: MessageEvent) => {
      // An older connection's late messages are not this page's.
      if (socket !== ws) return;
      heard = Date.now();
      asked = null;
      let parsed: unknown;
      try {
        parsed = JSON.parse(String(event.data));
      } catch {
        // A malformed frame is dropped, never interpreted.
        return;
      }
      if (typeof parsed !== "object" || parsed === null) return;
      const message = parsed as Record<string, unknown>;
      // A newer server's frame is not acted on; the page asks for a reload.
      if (otherProtocol(message)) return serverIsNewer();
      if (message["type"] === "SESSION_ENDED") ended = true;
      onState((previous) => reduceLobby(previous, message));
      if (said === null) return;
      if (message["type"] !== "PONG") {
        said.push(message);
        return;
      }
      const standing = said;
      said = null;
      onState((previous) => onlyStanding(previous, standing));
    });

    // A browser fires "close" after every failed or lost connection,
    // "error" or not, and only "close" carries the server's reason.
    socket.addEventListener("close", (event: CloseEvent) => {
      if (beat !== null) clearInterval(beat);
      // A refresh closes it on the way out: that is not a lost
      // connection, and the page says nothing.
      if (pageIsLeaving()) {
        dropped = true;
        return;
      }
      lost(event.code);
    });
  };

  open();
  // Back from the browser's back/forward cache with the connection gone.
  const stopBack = onPageBack(() => {
    if (closedByUs || ended || (ws !== null && ws.readyState < 2)) return;
    // (as connectMatch) the retry that was waiting is this one.
    if (timer !== null) clearTimeout(timer);
    timer = null;
    open();
  });

  return {
    send: (message) => {
      try {
        ws?.send(JSON.stringify(message));
      } catch {
        // A send on a dying socket is not worth an exception in a
        // click handler; the close event is about to arrive.
      }
    },
    close: () => {
      closedByUs = true;
      stopBack();
      if (timer !== null) clearTimeout(timer);
      try {
        ws?.close();
      } catch {
        /* already closed */
      }
    },
  };
}

/**
 * After a reconnect: what the socket cannot re-send.
 *
 * The server re-sends your room when you are in one, but says nothing
 * when you are not -- so a room you were removed from while away, or
 * one that closed, would stay on screen. And a match that ended while
 * the page was away would still look like it was running.
 */
export async function catchUp(
  apply: (next: (previous: LobbyState) => LobbyState) => void,
  current: () => LobbyState,
  fetchFn: typeof fetch = fetch,
): Promise<void> {
  const room = await currentRoomAnswer(fetchFn);
  if (room.ok) apply((previous) => adoptCurrentRoom(previous, room.room));

  const now = await matchAnswer("/api/matches/current", fetchFn);
  const match = now.ok ? now.match : null;
  if (match) {
    apply((previous) => reduceLobby(previous, { ...match, type: "MATCH" }));
    return;
  }
  const shown = current().match;
  if (!shown || shown.status === "ENDED" || shown.status === "FAILED_RUNTIME") return;
  const ended = await matchAnswer(`/api/matches/${encodeURIComponent(shown.matchId)}`, fetchFn);
  const last = ended.ok ? ended.match : null;
  if (last) apply((previous) => reduceLobby(previous, { ...last, type: "MATCH" }));
}

/** The room the server says you are in now; null when none. */
export function adoptCurrentRoom(state: LobbyState, room: RoomView | null): LobbyState {
  if (room) return adoptRoom(state, room);
  if (!state.room) return state;
  return {
    ...state,
    room: null,
    left: { roomId: state.room.roomId, revision: state.room.revision },
    setupProblem: null,
  };
}
