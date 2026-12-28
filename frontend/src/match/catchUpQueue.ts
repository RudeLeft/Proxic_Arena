// The catch-up queue (spec 0119): a message as it arrived, reduced in order,
// and the late or missed boards kept for the screen to replay (battlefield/board/catchUp.ts).

import { type MatchState, reduceMatch, beginCatchUp } from "./state";

/** P11-D6 -- how long after a jump the rest of the same stall's late boards follow it. */
const CATCH_UP_TAIL_MS = 3_000;

/**
 * P11-D6 (spec 0119) -- how a message arrived: [late] (a board well behind
 * the line's usual: a stall on an open connection) or [jump] (the whole
 * board a returning page is sent when its own was not kept).
 */
export interface Arrival {
  late?: boolean;
  jump?: boolean;
}

/**
 * Apply one server message as it arrived (connectMatch): reduceMatch, then,
 * P11-D6 (spec 0119), a board that came late, or was missed, or any board
 * while a catch-up is under way, joins the catch-up queue for the screen to
 * replay (battlefield/board/catchUp.ts). Every message is still reduced in order,
 * so `board` is always the newest.
 */
export function arrive(
  state: MatchState,
  message: Record<string, unknown>,
  how: Arrival = {},
): MatchState {
  const next = reduceMatch(state, message);
  const type = message["type"];
  const queued = next.catchUp ?? null;
  if (type === "MATCH_SNAPSHOT" || type === "MATCH_DELTA") {
    // Not taken (an older board, a delta that did not fit): nothing to draw.
    if (!next.board || next.board === state.board) return next;
    const active = queued !== null && queued.boards.length + queued.missed > 0;
    const tail = queued?.tail !== undefined && Date.now() < queued.tail ? queued : null;
    // Live again: a jump's tail is over.
    if (!active && !how.late && !how.jump) return queued?.tail ? { ...next, catchUp: null } : next;
    const now = active ? queued : (tail ?? beginCatchUp(state));
    // Spec 0239 (G9) -- an update did not fit, and this is the whole board
    // asked for instead: the missed ones before it never come (straight to now).
    const whole = active && state.resync === true && type === "MATCH_SNAPSHOT";
    return {
      ...next,
      catchUp: {
        ...now,
        boards: [...now.boards, next.board],
        missed: whole ? 0 : Math.max(0, now.missed - 1),
        updates: now.updates + 1,
        ...(how.jump || tail || whole ? { jump: true } : {}),
      },
    };
  }
  if (type === "MATCH_STEP" && queued && queued.missed > 0) {
    const missed = queued.missed - 1;
    // Spec 0239 (G9) -- only steps were missed: nothing to draw, so it is
    // over here (left open, the next one would start from this old board).
    if (missed === 0 && queued.boards.length === 0) return { ...next, catchUp: null };
    return { ...next, catchUp: { ...queued, missed, updates: queued.updates + 1 } };
  }
  return next;
}

/**
 * P11-D6 (spec 0119) -- the screen drew or passed the first [count] queued
 * boards: they leave the queue; a queue with nothing left or to come is over.
 */
export function settleCatchUp(state: MatchState, count: number, jumped = false): MatchState {
  const queued = state.catchUp;
  if (!queued) return state;
  const boards = queued.boards.slice(count);
  if (boards.length === 0 && queued.missed === 0) {
    // After a jump, the same stall's late boards still on their way follow it (CATCH_UP_TAIL_MS).
    return jumped
      ? {
          ...state,
          catchUp: {
            ...queued,
            boards: [],
            updates: 0,
            from: state.board,
            tail: Date.now() + CATCH_UP_TAIL_MS,
          },
        }
      : { ...state, catchUp: null };
  }
  return {
    ...state,
    catchUp: {
      ...queued,
      boards,
      from: queued.boards[count - 1] ?? queued.from,
      updates: boards.length,
    },
  };
}
