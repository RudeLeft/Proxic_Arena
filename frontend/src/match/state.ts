// The match, as DATA — PHASE_06 §6.99–§6.104, §6.110–§6.113: what the page
// holds of a game, and how each server message changes it.
//
// UI-free, like lobby/state.ts and decks.ts, and for the same reason:
// everything that could be WRONG about a match in a browser lives
// here and in the readers beside it, and none of it should need a
// browser to test.
//
// ONE RULE runs through it all, inherited from §5.73 and
// sharpened by §6.39: FORGE OWNS THE GAME. This module never
// decides whether an action is legal, never removes an option it
// thinks has become invalid, never guesses what a choice will do
// and never answers on the player's behalf. It renders the
// question the server sent and sends back the answer the player
// picked. A client that filtered its own options would be a
// second rules engine (§6.50), and a second rules engine is a
// disagreement waiting to happen.

import { asTexts, asText } from "../base/read";
import type { MatchOutcome } from "../lobby/state";
import { asOutcome } from "../lobby/readMessages";
import { type HeldHistory, withHistory } from "./history";
import { applyDelta, DeltaError, firstDifference } from "./delta";
import type { Snapshot } from "./board";
import type { Decision, SearchResults } from "./decision";
import { asNumber } from "./readValues";
import { asSnapshot } from "./readBoard";
import { asDecision, asOptions } from "./readDecision";
import { type PlayLogLine, asPlayLog, mergePlayLog } from "./playLog";
import { refusalText } from "./words";

/** "reconnecting": dropped and being retried on its own; "closed": refused, reload. */
type MatchConnection = "connecting" | "open" | "reconnecting" | "closed";

/** Fixed while building spec 0102 -- the boards kept for carry.ts (a hold is never longer). */
const RECENT_KEPT = 50;

export interface MatchState {
  connection: MatchConnection;
  /** Your own seat, as the server greeted you (§6.110). */
  seat: number | null;
  /** What Forge is waiting for, or null when it is not waiting on you. */
  decision: Decision | null;
  /**
   * An answer that has been sent and not yet resolved.
   *
   * Held so the buttons can be disabled without removing the
   * question: §6.112 says a decision stays pending until it is
   * answered, and a page that cleared it optimistically would
   * show an empty game if the gate refused.
   */
  awaiting: number | null;
  /**
   * Spec 0239 (G1) -- the question whose answer was on its way when the
   * connection went: asked again by the same id, the answer never got there.
   */
  lostAnswer?: number | null;
  /**
   * Spec 0239 (G1) -- answers that did not take (refused, or lost with the
   * connection), counted: the question on screen is the player's to answer
   * again, and whatever the page still meant to answer after it is dropped.
   */
  untaken?: number;
  notice: string | null;
  /** The board, or null before the first snapshot arrives. */
  board: Snapshot | null;
  /**
   * Owner 2026-10-22 — the last board that brought something the OTHER
   * player put on the stack. Kept here, not left to the screen, because
   * when nobody could answer it the next board arrives milliseconds
   * later and the page would never draw this one; the screen shows it
   * for a moment.
   */
  spotlight: Snapshot | null;
  /**
   * Fixed while building spec 0102 (carry.ts) -- the last boards this seat
   * was sent, in order: one never drawn (skipped while another was held)
   * gives its one-time moments to the board that is drawn.
   */
  recent?: Snapshot[];
  /**
   * PHASE_07 §7.55 — a concession: "SENT" once the server has passed
   * it to Forge (the game's end follows), or why it was not taken.
   */
  concession: string | null;
  /**
   * Spec 0054 — "End the game" for an away player: "SENT" once the server
   * took it (the game's end follows), or why it was not.
   */
  awayEnd?: string | null;
  /**
   * Spec 0002 — who the server says is being asked: `{ seat: null }`
   * when nobody is and the rules engine is working; null before it has
   * said (an older server never does, and the screen then guesses from
   * priority as it used to). Phase 9 Amendment 21 -- `doing`: the server's
   * word for what they are doing ("Splitting the cards"). Spec 0173
   * (Decision 39) -- `subject`: what everyone can see they are choosing
   * for ("card:N" on the battlefield, "stack:N", or "casting"), named and
   * ringed from this reader's own board; absent for anything hidden.
   */
  asking: { seat: number | null; doing?: string | null; subject?: string | null } | null;
  /** Spec 0047 -- how many people are watching (players are told). */
  watching: number;
  /** Spec 0067 -- who is watching, by display name (players are told). */
  watchers?: string[];
  /**
   * Spec 0067 -- the game is over, as the server told a SPECTATOR on this
   * socket (players hear it as the lobby's MATCH): its status and result,
   * by seat. Null until then.
   */
  ended?: MatchEnding | null;
  /**
   * Spec 0054 -- minutes the other player is offline before "End the
   * game" is offered: the server's setting, from the greeting.
   */
  awayMinutes: number;
  /**
   * Spec 0056 — the server said it is stopping under this game (an update):
   * the game cannot be finished, and the screen says so plainly.
   */
  serverStopping?: boolean;
  /**
   * Spec 0064 -- this seat's play log, oldest first, as far as it has come
   * (each line says which board it came with; the screen holds back a line
   * until that board is on the table).
   */
  playLog?: PlayLogLine[];
  /**
   * P11-D3 -- the history lists (payments, rolls) as the board this
   * page last took had them: a board sends only the entries the page lacks.
   */
  history?: HeldHistory;
  /**
   * P11-D4 -- the BASE: the last whole board this page took, as sent (after
   * the history is rebuilt, before `asSnapshot`). A MATCH_DELTA builds on it.
   * Kept apart from `board`: MATCH_STEP moves the board shown, never this.
   */
  base?: Record<string, unknown> | null;
  /**
   * P11-D4 -- a delta did not fit (it builds on a board this page does not
   * have): the page has asked for a full board and drops deltas until one
   * comes. The table stays as it is meanwhile (owner decision 3: nothing shown).
   */
  resync?: boolean;
  /**
   * P11-D6 (spec 0119) -- boards that came late (a stall) or were sent again
   * on a resume (MATCH_CATCHUP), not yet drawn: the screen replays them or
   * jumps to now (battlefield/board/catchUp.ts). `board` is the newest meanwhile.
   */
  catchUp?: CatchUp | null;
  /**
   * P11-D6 (spec 0119; owner answer 4) -- nothing heard on an open
   * connection for SILENCE_MS: the screen says "Reconnecting to the game…"
   * after its usual settle (about 6.5 s in all).
   */
  stalled?: boolean;
  /**
   * Spec 0120 -- the game is paused: each dropped seat (a player's game
   * connection is down), by seat. Times are this page's clock (ms). Empty or
   * absent: the game is live. Told again on every connection (the greeting).
   */
  paused?: Readonly<Record<number, SeatPaused>>;
  /** Spec 0120 (Q4 B) -- the last seat back (MATCH_RESUMED) and when (this page's ms). */
  resumed?: { seat: number; at: number } | null;
}

/** Spec 0120 -- one dropped seat, as MATCH_PAUSED said it (in this page's time). */
export interface SeatPaused {
  /** Which drop this is: the server's own `since`, the same in every message about it. */
  key: number;
  /** When it dropped. */
  since: number;
  /** When "End the game" opens against it (the away clock, or its budget spent). */
  awayAt: number;
  /** It has a connection again and is catching up (canvas "Bob's return"). */
  back: boolean;
}

/** P11-D6 (spec 0119) -- what the page is catching up on (catchUpQueue.ts `arrive`, catchUp.ts). */
export interface CatchUp {
  /** The boards not yet drawn, oldest first. */
  boards: Snapshot[];
  /** Updates (boards and steps) still to come from a MATCH_CATCHUP. */
  missed: number;
  /** Every update queued so far (boards and steps): the limit counts them. */
  updates: number;
  /** The last play log line's number when the table stopped: the away window lists the ones after it. */
  logFrom: number;
  /** The board on the table when it stopped. */
  from: Snapshot | null;
  /** No replay: the page was sent today's whole board on its return (not among the kept ones). */
  jump?: boolean;
  /**
   * The table just went straight to now (past the limit): until this time
   * (ms), late boards still arriving from the same stall go straight to now
   * too, and the away window grows, rather than starting a replay of their own.
   */
  tail?: number;
}

/** Spec 0067 -- how a game ended, told to a spectator (MATCH_ENDED). */
interface MatchEnding {
  matchId: string | null;
  status: string;
  failureCode: string | null;
  outcome: MatchOutcome | null;
}

export const EMPTY_MATCH: MatchState = {
  connection: "connecting",
  seat: null,
  decision: null,
  awaiting: null,
  notice: null,
  board: null,
  spotlight: null,
  concession: null,
  asking: null,
  watching: 0,
  awayMinutes: 10,
};

/**
 * A whole board in (a MATCH_SNAPSHOT's, or one a MATCH_DELTA rebuilt), as
 * the worker made it: the play log merged, then the board taken unless it is
 * older than the one shown. P11-D4: it becomes the base too.
 */
function takeBoard(state: MatchState, raw: unknown, history: HeldHistory): MatchState {
  // Spec 0064 -- the play log first: a stale board (a reconnect's stored
  // one) still brings the log's history, which the page keeps by number.
  const lines = asPlayLog(
    typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>)["playLog"] : null,
  );
  if (lines.length > 0) state = { ...state, playLog: mergePlayLog(state.playLog ?? [], lines) };
  const board = asSnapshot(raw);
  if (!board) return state;
  // §6.41 — the revision is monotonic, so an older snapshot
  // arriving late must not overwrite a newer one. Frames are
  // ordered on one socket, but a reconnect sends the stored
  // snapshot while the live one may already be in flight.
  if (state.board && board.stateRevision < state.board.stateRevision) return state;
  const before = new Set((state.board?.stack ?? []).map((entry) => entry.id));
  const fresh = board.stack.some(
    (entry) =>
      entry.controller !== null && entry.controller !== board.seat && !before.has(entry.id),
  );
  return {
    ...state,
    board,
    history,
    base: raw as Record<string, unknown>,
    spotlight: fresh ? board : state.spotlight,
    recent: [...(state.recent ?? []).slice(-(RECENT_KEPT - 1)), board],
  };
}

/**
 * Apply one server message.
 *
 * Unknown types return the state unchanged. A newer server that
 * invents a message must not blank an older client's game.
 */
export function reduceMatch(state: MatchState, message: Record<string, unknown>): MatchState {
  const type = typeof message["type"] === "string" ? message["type"] : "";

  switch (type) {
    // Spec 0056 — no words come with it: the screen has them.
    case "SERVER_STOPPING":
      return { ...state, serverStopping: true, decision: null, awaiting: null };

    case "MATCH_HELLO": {
      const seat = asNumber(message["seat"]);
      if (seat === null) return state;
      const away = asNumber(message["awayMinutes"]);
      return {
        ...state,
        connection: "open",
        stalled: false,
        // Spec 0120 -- a new connection is told every pause under way again, after its hello.
        paused: {},
        // P11-D6 -- a new connection: nothing more comes from the last one's catch-up.
        ...(state.catchUp ? { catchUp: { ...state.catchUp, missed: 0 } } : {}),
        seat,
        ...(away !== null && away > 0 ? { awayMinutes: away } : {}),
      };
    }

    // Spec 0047 -- how many people are watching this game; spec 0067 -- and who.
    case "WATCHING": {
      const names = asTexts(message["names"]);
      return { ...state, watching: asNumber(message["count"]) ?? 0, watchers: names };
    }

    // Spec 0067 -- the game is over (to a spectator): who won and why, by
    // seat. The socket is closed after it; nothing more is asked.
    case "MATCH_ENDED": {
      const status = asText(message["status"]);
      if (!status) return state;
      return {
        ...state,
        decision: null,
        awaiting: null,
        ended: {
          matchId: asText(message["matchId"]),
          status,
          failureCode: asText(message["failureCode"]),
          outcome: asOutcome(message),
        },
      };
    }

    case "MATCH_SNAPSHOT": {
      // P11-D3 -- the history lists come once: the whole board first, from
      // the lists this page holds (history.ts), so everything below reads
      // the board the worker made.
      const whole = withHistory(state.history, message["state"]);
      // P11-D4 -- a full board is taken at any time, and ends a wait for one.
      return takeBoard(
        state.resync ? { ...state, resync: false } : state,
        whole.state,
        whole.history,
      );
    }

    // P11-D4 -- only what changed since the board this page was last sent.
    case "MATCH_DELTA": {
      // Waiting for a full board: deltas are dropped until it comes.
      if (state.resync) return state;
      const base = state.base;
      if (
        !base ||
        base["gameEpoch"] !== message["gameEpoch"] ||
        base["stateRevision"] !== message["from"]
      ) {
        // Builds on a board this page does not have: ask (connectMatch sends MATCH_RESYNC).
        return { ...state, resync: true };
      }
      let rebuilt: Record<string, unknown>;
      try {
        rebuilt = applyDelta(base, message);
      } catch (error) {
        if (error instanceof DeltaError) return { ...state, resync: true };
        throw error;
      }
      const whole = withHistory(state.history, rebuilt);
      // TEST ONLY (PROXIC_TEST_DELTA_CHECK): the server sent the full board
      // too. Compared, and a difference logged -- the REBUILT board is drawn.
      if ("whole" in message) {
        const at = firstDifference(whole.state, message["whole"]);
        if (at !== null)
          console.error(`DELTA_MISMATCH at ${at} (revision ${String(message["to"])})`);
      }
      return takeBoard(state, whole.state, whole.history);
    }

    // P11-D6 (spec 0119) -- a resume: the next `count` updates are the ones missed.
    case "MATCH_CATCHUP": {
      const count = asNumber(message["count"]);
      if (count === null || count <= 0) return state;
      const now = state.catchUp ?? beginCatchUp(state);
      return { ...state, catchUp: { ...now, missed: now.missed + count } };
    }

    // P11-D6 (spec 0119) -- a quiet line's beat: the board this connection
    // was sent last. A page holding an older one (a board lost on the way)
    // asks for the whole board (D4's way back); otherwise nothing.
    case "MATCH_BEAT": {
      const base = state.base;
      const epoch = message["gameEpoch"];
      const rev = message["stateRevision"];
      if (state.resync || !base || typeof epoch !== "number" || typeof rev !== "number")
        return state;
      const held = [Number(base["gameEpoch"]), Number(base["stateRevision"])] as const;
      const ahead = epoch > held[0] || (epoch === held[0] && rev > held[1]);
      return ahead ? { ...state, resync: true } : state;
    }

    case "MATCH_STEP": {
      // PHASE_07 AMENDMENT 13 — the game passed through a step nobody is
      // asked at: the step bar moves; the cards stay as the last board
      // has them (the next board comes with the next question).
      const step = message["state"];
      if (!state.board || typeof step !== "object" || step === null) return state;
      const row = step as Record<string, unknown>;
      const epoch = asNumber(row["gameEpoch"]);
      if (epoch !== null && epoch !== state.board.gameEpoch) return state;
      const phase = asText(row["phase"]);
      return {
        ...state,
        board: {
          ...state.board,
          turn: asNumber(row["turn"]) ?? state.board.turn,
          phase: phase ?? state.board.phase,
          activeSeat: asNumber(row["activeSeat"]) ?? state.board.activeSeat,
          prioritySeat: asNumber(row["prioritySeat"]) ?? state.board.prioritySeat,
        },
      };
    }

    case "DECISION_REQUEST": {
      const decision = asDecision(message);
      if (!decision) return state;
      const { decisionId } = decision;
      // Spec 0239 (G8) -- the same question again on the same connection
      // (a full board asked for): its answer is still on its way, and the
      // server replies to it.
      if (state.awaiting === decisionId) return { ...state, decision };
      // A new question clears any answer still in flight: the
      // server only asks once the previous one was taken.
      return {
        ...state,
        decision,
        awaiting: null,
        notice: null,
        ...(state.lostAnswer == null
          ? {}
          : {
              lostAnswer: null,
              // Spec 0239 (G1) -- asked again: the answer never got there.
              untaken: (state.untaken ?? 0) + (state.lostAnswer === decisionId ? 1 : 0),
            }),
      };
    }

    case "DECISION_ACCEPTED": {
      const decisionId = asNumber(message["decisionId"]);
      // Only the one we are waiting on. A receipt for an older
      // decision must not clear the question we are now being
      // asked — the server and Forge write those two from
      // different threads, so they can arrive in either order.
      if (decisionId === null || state.decision?.decisionId !== decisionId) return state;
      return { ...state, decision: null, awaiting: null };
    }

    case "DECISION_CLEARED": {
      // Priority moved to somebody else. Only one player holds it
      // at a time, so a prompt left on screen here is a prompt for
      // a question that no longer exists -- which is what the
      // first build did, and it made the game look broken.
      //
      // The notice goes too: whatever it said was about the
      // question being removed.
      return { ...state, decision: null, awaiting: null, notice: null };
    }

    case "MATCH_ASKING": {
      // Spec 0002 — a seat, or null for nobody; anything else is ignored.
      const seat = message["seat"];
      if (seat === null) return { ...state, asking: { seat: null } };
      const asked = asNumber(seat);
      const doing = asText(message["doing"]);
      const subject = asText(message["subject"]);
      return asked === null
        ? state
        : {
            ...state,
            asking: doing
              ? { seat: asked, doing, ...(subject ? { subject } : {}) }
              : { seat: asked },
          };
    }

    case "DECISION_OPTIONS": {
      const decisionId = asNumber(message["decisionId"]);
      const decision = state.decision;
      // Only for the question on screen: results for one that has
      // gone must not appear under the next.
      if (decisionId === null || decision?.decisionId !== decisionId) return state;
      const results: SearchResults = {
        query: asText(message["query"]) ?? "",
        options: asOptions(message["options"]),
        total: asNumber(message["total"]) ?? 0,
      };
      return { ...state, decision: { ...decision, results } };
    }

    case "DECISION_SEARCH_REFUSED": {
      const decisionId = asNumber(message["decisionId"]);
      if (decisionId === null || state.decision?.decisionId !== decisionId) return state;
      return { ...state, notice: refusalText(asText(message["reason"])) };
    }

    case "CONCEDE_ACCEPTED":
      return { ...state, concession: "SENT" };

    case "CONCEDE_REFUSED":
      return { ...state, concession: asText(message["reason"]) ?? "REFUSED" };

    case "AWAY_END_ACCEPTED":
      return { ...state, awayEnd: "SENT" };

    case "AWAY_END_REFUSED":
      return { ...state, awayEnd: asText(message["reason"]) ?? "REFUSED" };

    // Spec 0120 -- a player's game connection dropped (or is back and catching up).
    case "MATCH_PAUSED": {
      const seat = asNumber(message["seat"]);
      const since = asNumber(message["since"]);
      const awayAt = asNumber(message["awayAt"]);
      if (seat === null || since === null || awayAt === null) return state;
      // The server's times, in this page's clock: `now` is the server's as it was sent.
      const serverNow = asNumber(message["now"]);
      const offset = serverNow === null ? 0 : Date.now() - serverNow;
      return {
        ...state,
        paused: {
          ...(state.paused ?? {}),
          [seat]: {
            key: since,
            since: since + offset,
            awayAt: awayAt + offset,
            back: message["back"] === true,
          },
        },
      };
    }

    case "MATCH_RESUMED": {
      const seat = asNumber(message["seat"]);
      if (seat === null) return state;
      const rest = { ...(state.paused ?? {}) };
      delete rest[seat];
      return { ...state, paused: rest, resumed: { seat, at: Date.now() } };
    }

    case "DECISION_REFUSED": {
      const decisionId = asNumber(message["decisionId"]);
      // Spec 0239 (G8) -- about a question no longer on screen: it says
      // nothing on the next one, and leaves that one's answer on its way.
      if (decisionId === null || state.decision?.decisionId !== decisionId) return state;
      const untaken = (state.untaken ?? 0) + 1;
      // Spec 0120 -- refused because the game is paused: quietly (the pause's
      // own look is the answer), and the question stays for when it goes on.
      if (message["reason"] === "PAUSED") return { ...state, awaiting: null, untaken };
      // The question STAYS. A refusal means the answer did not
      // take, not that the game moved on — and if it did move on,
      // the next DECISION_REQUEST is what says so.
      return {
        ...state,
        awaiting: null,
        untaken,
        notice: refusalText(asText(message["reason"])),
      };
    }

    default:
      return state;
  }
}

/** P11-D6 (spec 0119) -- a catch-up starting now: from the board on the table and the log as it is. */
export function beginCatchUp(state: MatchState): CatchUp {
  const log = state.playLog ?? [];
  return {
    boards: [],
    missed: 0,
    updates: 0,
    logFrom: log.length > 0 ? log[log.length - 1]!.n : 0,
    from: state.board,
  };
}
