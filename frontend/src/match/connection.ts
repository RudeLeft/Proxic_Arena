// The game's connection: opened, kept open, resumed after a drop, and what the
// page sends on it.
//
// The browser's own idea of who it is
// carries no authority. Nothing sent from here names a seat, a
// user or a state version — only which decision, and which
// action. Everything else is the server's to know.

import { logLine, summarise } from "../report/reportLog";
import { pageIsLeaving, onPageBack } from "../shell/pageLife";
import { otherProtocol } from "../base/protocol";
import { serverIsNewer } from "../shell/updateReload";
import { arrivedAt } from "../early/gameSocket";
import type { MatchState } from "./state";
import { type Arrival, arrive } from "./catchUpQueue";

/**
 * How long the page waits for the full board it asked for
 * (MATCH_RESYNC) before closing the socket; the reconnect then brings one.
 */
export const MATCH_RESYNC_WAIT_MS = 3_000;

/**
 * A board this much later than the line's usual (its
 * `sentAt` against its arrival, less the connection's smallest gap) is late:
 * the page fell behind, and it is caught up rather than drawn at once.
 */
export const LATE_MS = 1_500;

/**
 * Nothing heard on an open connection
 * for this long: the page says it is reconnecting (after the notice's own
 * 1.5 s settle: about 6.5 s). The server's beat (MATCH_BEAT, every 2 s of
 * quiet) keeps a healthy quiet line from ever reaching it.
 */
export const SILENCE_MS = 5_000;
/** And for this long: the page closes the connection and comes back with `resume`. */
export const SILENCE_CLOSE_MS = 10_000;
/** How often the silence is looked at. */
const SILENCE_LOOK_MS = 1_000;
/**
 * The owner's choice: a look that runs this much later than
 * asked judges nothing and starts again: a hidden tab's timers run once a
 * minute and a frozen tab's not at all, while its messages still arrive.
 */
const SILENCE_LATE_MS = 2_000;

/** Waits before each try to reconnect to a game, in milliseconds; the last one repeats. */
const MATCH_RECONNECT_DELAYS: readonly number[] = [500, 1000, 2000, 4000, 8000];

export interface MatchSocket {
  /** The decision and the action. Nothing else. */
  answer(decisionId: number, actionId: string | null): void;
  /** Search a searchable question. Results arrive as DECISION_OPTIONS. */
  search(decisionId: number, query: string): void;
  /**
   * Concede. Nothing else is sent: who concedes is the session's.
   * Sent on no connection, or on one that goes before the
   * server has replied: the state says UNREACHABLE.
   */
  concede(): void;
  /** End the game because the other player is away; the server checks. (G10: as above.) */
  endForAway(): void;
  /**
   * The report window was closed, showing reports up to
   * the stamp [upTo]: they are gone from this seat's next boards. Whose
   * window it was is the session's.
   */
  reportsClosed(upTo: number): void;
  /** Go on without waiting for stack entry [entry] ("stack:7") to finish resting. */
  restOver(entry: string): void;
  /** The attacks of damage wave [key] ("damage:41") have been shown here: the game waits for that. */
  fightsSeen(key: string): void;
  /**
   * The table is live again after a catch-up (CAUGHT_UP).
   * Nothing else is said; the server only notes it.
   */
  caughtUp(): void;
  close(): void;
}

export function matchUrl(matchId: string): string {
  const scheme = location.protocol === "https:" ? "wss" : "ws";
  // `?deltas=1`: this page takes MATCH_DELTA (only what changed).
  return `${scheme}://${location.host}/ws/matches/${matchId}?deltas=1`;
}

/** [url] with the board the page holds, for the server to resume from. */
export function resumeUrl(url: string, base: Record<string, unknown> | null | undefined): string {
  const epoch = base?.["gameEpoch"];
  const rev = base?.["stateRevision"];
  if (typeof epoch !== "number" || typeof rev !== "number") return url;
  return `${url}${url.includes("?") ? "&" : "?"}resume=${epoch}.${rev}`;
}

/**
 * What the server says to every page that opens its game, before the boards
 * it missed: hearing these alone does not mean nothing was missed.
 */
const GREETING = new Set([
  "MATCH_HELLO",
  "WATCHING",
  "MATCH_PAUSED",
  "MATCH_RESUMED",
  "ABANDON_ASKED",
]);

/**
 * Connect to a match -- and stay connected.
 *
 * Coming back is a real sequence (re-authenticate, re-verify
 * participation, re-send the snapshot and the still-valid pending
 * question), and the server performs all of it on every fresh
 * connection. So a dropped connection simply opens a fresh one, on its own,
 * as reloading the page would. The question on screen is set aside meanwhile -- the
 * server re-sends it if it is still the question -- so nothing is
 * answered against a question that has moved on.
 */
export function connectMatch(
  url: string,
  onState: (apply: (previous: MatchState) => MatchState) => void,
  factory: (url: string) => WebSocket = (u) => new WebSocket(u),
  delays: readonly number[] = MATCH_RECONNECT_DELAYS,
  options: {
    /**
     * A connection already opened for this game
     * (gameSocket.ts `takeEarlyGame`), used as the FIRST instead of a new one;
     * never for a reconnect. [own] opens the page's own, as [factory] would.
     */
    first?: (url: string, own: () => WebSocket) => WebSocket | null;
  } = {},
): MatchSocket {
  let socket: WebSocket;
  let hush = () => {};
  let closedByUs = false;
  let attempt = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let over = false;
  // The board this page holds (its delta base), for a resume.
  let held: Record<string, unknown> | null = null;
  let opened = 0;
  // Concede or End the game sent, and not yet replied to.
  const unheard = new Set<"concession" | "awayEnd">();
  const notSent = (what: "concession" | "awayEnd") => {
    unheard.delete(what);
    onState((previous) => ({ ...previous, [what]: "UNREACHABLE" }));
  };
  /** Set aside until the server asks again: nothing is answered on a connection that is gone. */
  const gone = (previous: MatchState): MatchState => ({
    ...previous,
    connection: "reconnecting",
    stalled: false,
    decision: null,
    // An answer still on its way may never have got there:
    // the same question asked again says so.
    lostAnswer: previous.awaiting ?? previous.lostAnswer ?? null,
    awaiting: null,
    // Told again on reconnect; stale meanwhile.
    asking: null,
  });

  const open = () => {
    // A fresh page asks for nothing (a refresh starts fresh); a page coming back says which board it holds.
    const early = opened === 0 ? (options.first?.(url, () => factory(url)) ?? null) : null;
    const current = early ?? factory(opened > 0 ? resumeUrl(url, held) : url);
    const resuming = opened > 0 && held !== null;
    opened += 1;
    socket = current;
    let dropped = false;
    // This connection's smallest gap between a message's sentAt and
    // its arrival (the clocks' difference and the line's usual delay).
    let skew: number | null = null;
    // The updates of a MATCH_CATCHUP still to come (their sentAt is old: not late).
    let catchingUp = 0;
    let boardMissed = false;
    // A resumed connection that has not yet said what it needs.
    let unsure = resuming;
    let caughtUpSent = false;
    const sayCaughtUp = () => {
      if (caughtUpSent || current.readyState !== WebSocket.OPEN) return;
      caughtUpSent = true;
      current.send(JSON.stringify({ type: "CAUGHT_UP" }));
    };
    // The silence check: a quiet connection is marked stalled, then replaced.
    let heard = Date.now();
    let looked = Date.now();
    let stalled = false;
    // Only once this server has been heard beating (MATCH_BEAT): an older
    // server, and a spectator's connection (no beat), are never judged silent.
    let beating = false;
    const silence = setInterval(() => {
      const now = Date.now();
      const late = now - looked > SILENCE_LOOK_MS + SILENCE_LATE_MS;
      looked = now;
      if (late) {
        // A hidden or frozen tab's timer: it judges nothing, and starts again.
        heard = now;
        return;
      }
      if (!beating || current.readyState !== WebSocket.OPEN || closedByUs) return;
      const quiet = now - heard;
      if (quiet >= SILENCE_CLOSE_MS) {
        logLine("connection", "game connection silent: reconnecting");
        current.close(4001, "silent");
        lost(4001);
      } else if (quiet >= SILENCE_MS && !stalled) {
        stalled = true;
        onState((previous) => ({ ...previous, stalled: true }));
      }
    }, SILENCE_LOOK_MS);
    // This socket asked for a full board; the timer that closes it
    // (the reconnect then brings one) if none has come in time.
    let resyncAsked = false;
    let resyncTimer: ReturnType<typeof setTimeout> | null = null;
    const askForBoard = (base: Record<string, unknown> | null | undefined) => {
      if (resyncAsked || current.readyState !== WebSocket.OPEN) return;
      resyncAsked = true;
      const have =
        base && typeof base["gameEpoch"] === "number" && typeof base["stateRevision"] === "number"
          ? { gameEpoch: base["gameEpoch"], stateRevision: base["stateRevision"] }
          : undefined;
      logLine("game", "asked for the whole table again");
      current.send(JSON.stringify({ type: "MATCH_RESYNC", ...(have ? { have } : {}) }));
      resyncTimer = setTimeout(() => {
        resyncTimer = null;
        if (!resyncAsked || closedByUs) return;
        current.close(4000, "no full board");
        // Given up here, as a silent line is: the page's
        // first connection may be the early one, which tells no close of its own.
        lost(4000);
      }, MATCH_RESYNC_WAIT_MS);
    };
    // Its timers, stopped once it is gone or the page has left the game.
    hush = () => {
      clearInterval(silence);
      if (resyncTimer !== null) clearTimeout(resyncTimer);
      resyncTimer = null;
    };
    current.addEventListener?.("close", hush);
    current.onopen = () => {
      if (attempt > 0) logLine("connection", "game connection back");
      attempt = 0;
    };
    current.onmessage = (event) => {
      // A connection given up as silent says nothing more.
      if (dropped) return;
      // When it really arrived: a message the early connection
      // kept while the page's code came is judged at that time, not now
      // (its replay). The silence check starts at the hand-over, as for any
      // fresh connection, so a kept message never moves it back.
      const arrived = arrivedAt(event) ?? Date.now();
      heard = Math.max(heard, arrived);
      if (stalled) {
        stalled = false;
        onState((previous) => ({ ...previous, stalled: false }));
      }
      const parsed = parse(event.data);
      if (!parsed) return;
      // A newer server's frame is not acted on; the page asks for a reload.
      if (otherProtocol(parsed)) return serverIsNewer();
      const type = parsed["type"];
      if (type === "MATCH_BEAT") beating = true;
      // Late, missed, or the whole board after a resume.
      const how: Arrival = {};
      const isBoard = type === "MATCH_SNAPSHOT" || type === "MATCH_DELTA";
      if (type === "MATCH_CATCHUP") {
        unsure = false;
        catchingUp = Math.max(0, Number(parsed["count"]) || 0);
        boardMissed = false;
      } else if (isBoard || type === "MATCH_STEP") {
        if (catchingUp > 0) {
          catchingUp -= 1;
          if (isBoard) boardMissed = true;
          // Only steps were missed: nothing to replay, live now.
          if (catchingUp === 0 && !boardMissed) sayCaughtUp();
        } else if (typeof parsed["sentAt"] === "number") {
          const gap = arrived - parsed["sentAt"];
          skew = skew === null ? gap : Math.min(skew, gap);
          if (isBoard && gap - skew > LATE_MS) how.late = true;
        }
        if (unsure && isBoard) how.jump = true;
        unsure = false;
      } else if (unsure && !GREETING.has(String(type))) {
        // Back, and holding the newest board already: live at once.
        unsure = false;
        sayCaughtUp();
      }
      // The game is over: the server closes this socket next,
      // and there is nothing to come back to.
      if (parsed["type"] === "MATCH_ENDED") over = true;
      // A full board answers a request for one.
      if (parsed["type"] === "MATCH_SNAPSHOT" && resyncAsked) {
        resyncAsked = false;
        if (resyncTimer !== null) clearTimeout(resyncTimer);
        resyncTimer = null;
        catchingUp = 0; // The missed updates before it never come.
      }
      if (type === "CONCEDE_ACCEPTED" || type === "CONCEDE_REFUSED") unheard.delete("concession");
      if (type === "AWAY_END_ACCEPTED" || type === "AWAY_END_REFUSED") unheard.delete("awayEnd");
      logLine("game", summarise("in", parsed)); // the game's log, sent with a report
      onState((previous) => {
        const next = arrive(previous, parsed, how);
        // A delta that does not fit: ask once for the whole board.
        if (next.resync && !previous.resync) askForBoard(previous.base);
        held = next.base ?? held;
        return next;
      });
      // A resumed page sent today's whole board: it is drawn at once (no replay).
      if (how.jump) sayCaughtUp();
      // A fresh page (a refresh starts fresh) is live as
      // soon as it has its board: said at once, so the game goes on 2 s later
      // rather than at the server's 8 s cap.
      if (!resuming && isBoard) sayCaughtUp();
    };
    // The connection is gone: closed by either side, or given up
    // as silent (a browser may wait a long time for a frozen line's close).
    const lost = (code: number) => {
      clearInterval(silence);
      if (resyncTimer !== null) clearTimeout(resyncTimer);
      resyncTimer = null;
      // Nor one another connection has already taken over from.
      if (dropped || closedByUs || current !== socket) return;
      dropped = true;
      logLine("connection", `game connection closed (${code})`);
      // Closed after the game ended (a spectator's): no retry,
      // and nothing to report.
      if (over) {
        onState((previous) => ({ ...previous, connection: "closed" }));
        return;
      }
      // A refresh closes it on the way out: not a lost connection, and
      // the game screen says nothing (the owner's choice).
      if (pageIsLeaving()) return;
      for (const what of [...unheard]) notSent(what);
      // 1008: not signed in, or not a player in this match. A retry
      // cannot fix either.
      if (code === 1008) {
        onState((previous) => ({ ...previous, connection: "closed" }));
        return;
      }
      onState(gone);
      const wait = delays[Math.min(attempt, delays.length - 1)] ?? 0;
      attempt += 1;
      timer = setTimeout(() => {
        timer = null;
        if (!closedByUs) open();
      }, wait);
    };
    current.onclose = (event) => lost(event.code);
  };
  open();
  // Back from the browser's back/forward cache with the connection gone.
  const stopBack = onPageBack(() => {
    if (closedByUs || over || socket.readyState < 2) return;
    if (timer !== null) clearTimeout(timer);
    timer = null;
    // Lost while it seemed to be leaving: nothing was said then.
    for (const what of [...unheard]) notSent(what);
    onState(gone);
    open();
  });

  return {
    answer(decisionId, actionId) {
      if (socket.readyState !== WebSocket.OPEN) return;
      // A null action is a PASS, and it is sent explicitly rather than by
      // omitting the field, so "I choose to do nothing" and "this message
      // lost a field" are not the same message.
      const response = { type: "DECISION_RESPONSE", decisionId, actionId };
      logLine("game", summarise("out", response)); // the game's log, sent with a report
      socket.send(JSON.stringify(response));
    },
    search(decisionId, query) {
      if (socket.readyState !== WebSocket.OPEN) return;
      socket.send(JSON.stringify({ type: "DECISION_SEARCH", decisionId, query }));
    },
    concede() {
      if (socket.readyState !== WebSocket.OPEN) return notSent("concession");
      unheard.add("concession");
      socket.send(JSON.stringify({ type: "CONCEDE" }));
    },
    endForAway() {
      if (socket.readyState !== WebSocket.OPEN) return notSent("awayEnd");
      unheard.add("awayEnd");
      socket.send(JSON.stringify({ type: "END_FOR_AWAY" }));
    },
    reportsClosed(upTo) {
      if (socket.readyState !== WebSocket.OPEN) return;
      socket.send(JSON.stringify({ type: "REPORTS_CLOSED", upTo }));
    },
    restOver(entry) {
      if (socket.readyState !== WebSocket.OPEN) return;
      socket.send(JSON.stringify({ type: "REST_OVER", entry: Number(entry.split(":")[1]) }));
    },
    fightsSeen(key) {
      if (socket.readyState !== WebSocket.OPEN) return;
      socket.send(JSON.stringify({ type: "FIGHTS_SEEN", wave: Number(key.split(":")[1]) }));
    },
    caughtUp() {
      if (socket.readyState !== WebSocket.OPEN) return;
      socket.send(JSON.stringify({ type: "CAUGHT_UP" }));
    },
    close() {
      closedByUs = true;
      stopBack();
      hush();
      if (timer !== null) clearTimeout(timer);
      socket.close();
    },
  };
}

function parse(data: unknown): Record<string, unknown> | null {
  if (typeof data !== "string") return null;
  try {
    const parsed = JSON.parse(data) as unknown;
    return typeof parsed === "object" && parsed !== null
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}
