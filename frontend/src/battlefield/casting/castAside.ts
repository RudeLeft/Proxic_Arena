// The card being cast, and the one before it: where each goes when the board changes.

import type { Snapshot, SnapshotCard } from "../../match/board";
import type { BoardData } from "../board/boardData";
import type { Dispatch, RefObject, SetStateAction } from "react";
import type { Box, Geometry } from "../board/layoutTypes";
import {
  type Acting,
  actingMs,
  asideOffset,
  type AsideRun,
  nextRun,
  type Offset,
  offsetAt,
} from "./stepAside";
import type { CastOrigin } from "./theirCast";
import { CAST_PLACE, spellOf, stackUnder } from "./castOnItsWay";
import { FLIP_MS, FLY_MS, HOLD_MS as REVEAL_HOLD_MS } from "./castingTimes";
import { castingStackBox } from "./CastingCard";
import { reducedMotion } from "../motion/reducedMotion";

/** A new board while a card is held aside. */
export function castAside({
  board,
  data,
  asideSeen,
  frames,
  atRef,
  asideRun,
  castingNow,
  wasCasting,
  asideCut,
  geometryRef,
}: {
  board: Snapshot | null;
  data: BoardData | null;
  asideSeen: RefObject<Snapshot | null>;
  frames: RefObject<{ current: Snapshot | null; previous: Snapshot | null }>;
  atRef: RefObject<((objectId: string) => Box | null) | null>;
  asideRun: RefObject<AsideRun | null>;
  castingNow: SnapshotCard | null;
  wasCasting: {
    card: SnapshotCard;
    hidden: boolean;
    handCount: number;
    origin: CastOrigin | null;
    libraryCount: number;
    battlefield: Set<string>;
  } | null;
  asideCut: RefObject<{
    card: string;
    from: Offset;
    spot: Box | null;
    stackId: string;
    ms: number;
    board: Snapshot;
  } | null>;
  geometryRef: RefObject<Geometry | null>;
}) {
  // Once per board: the cards under the casting card spent (folding and
  // going) or tapped (its ball flying) to pay, where the board drew them
  // just before. The card being cast, or the one just cast (Village Rites'
  // creature is sacrificed as it goes on the stack): any of them under it,
  // it steps aside, and is held until it is back in the middle.
  if (board && data && board !== asideSeen.current) {
    asideSeen.current = board;
    const before = frames.current.previous;
    const atBefore = atRef.current;
    // Amendment 1 (owner, 2026-11-15) -- the card just cast, held aside for
    // its step, whose spell leaves the stack now (it resolved first): the
    // step is cut short and the card flies from where it is to the spell's
    // spot there, whose stack card waits unseen until it has landed. Never
    // two of it on screen, never a fade in the middle.
    const held = asideRun.current;
    if (!castingNow && wasCasting && held && !held.done && held.card === wasCasting.card.id) {
      const was = before?.stack.find((entry) => spellOf(entry, held.card));
      if (was && !board.stack.some((entry) => spellOf(entry, held.card))) {
        asideCut.current = {
          card: held.card,
          from: offsetAt(held, performance.now()),
          spot: atBefore?.(was.id) ?? null,
          stackId: was.id,
          ms: (wasCasting.hidden ? FLIP_MS + REVEAL_HOLD_MS : 0) + FLY_MS,
          board,
        };
        held.done = true;
      }
    }
    const shown = castingNow ?? wasCasting?.card ?? null;
    const g = geometryRef.current;
    if (shown && before && atBefore && g) {
      const acting: Acting[] = [];
      for (const id of data.moments?.spent ?? []) {
        const box = atBefore(id);
        if (box) acting.push({ id, box, kind: "spent" });
      }
      const untapped = new Set(before.battlefield.filter((c) => !c.tapped).map((c) => c.id));
      for (const card of board.battlefield) {
        if (!card.tapped || !untapped.has(card.id)) continue;
        const box = atBefore(card.id);
        if (box) acting.push({ id: card.id, box, kind: "tapped" });
      }
      const to = asideOffset(
        g,
        castingStackBox(
          g,
          stackUnder(board, shown.id).count,
          // Spec 0179 -- where it is drawn: beside the readable stack (CAST_PLACE).
          CAST_PLACE,
          stackUnder(board, shown.id).many,
        ),
        acting,
      );
      if (to) {
        const lastN = Math.max(0, ...(before.payments ?? []).map((p) => p.n));
        const mana = (board.payments ?? [])
          .filter((p) => p.n > lastN)
          .reduce((n, p) => n + p.mana.length, 0);
        asideRun.current = nextRun(
          asideRun.current,
          `${board.gameEpoch}:${board.stateRevision}`,
          shown.id,
          to,
          actingMs(data.moments?.spent.size ?? 0, mana),
          performance.now(),
          reducedMotion(),
        );
      }
    }
  }
}

/** A cast that ended: its card goes on to the stack, or home. */
export function castGone({
  lastCasting,
  casting,
  theirBack,
  handCountOf,
  asideCut,
  setFlight,
  lingering,
  castingHiddenBy,
  theirCast,
  theirOrigin,
  board,
  fieldWhileCasting,
}: {
  lastCasting: RefObject<{
    card: SnapshotCard;
    hidden: boolean;
    handCount: number;
    origin: CastOrigin | null;
    libraryCount: number;
    battlefield: Set<string>;
  } | null>;
  casting: SnapshotCard | null;
  theirBack: RefObject<{
    id: string;
    key: number;
    card: SnapshotCard;
    origin: CastOrigin;
    faceUp: boolean;
    backId: string | null;
  } | null>;
  handCountOf: (seat: number) => number;
  asideCut: RefObject<{
    card: string;
    from: Offset;
    spot: Box | null;
    stackId: string;
    ms: number;
    board: Snapshot;
  } | null>;
  setFlight: Dispatch<
    SetStateAction<{
      card: SnapshotCard;
      reveal: boolean;
      hidden: boolean;
      key: number;
      battlefield: Set<string>;
      from?: Offset | null;
      spot?: Box | null;
      landed?: boolean;
    } | null>
  >;
  lingering: SnapshotCard | null;
  castingHiddenBy: string | null;
  theirCast: SnapshotCard | null;
  theirOrigin: CastOrigin | null;
  board: Snapshot | null;
  fieldWhileCasting: RefObject<Set<string>>;
}) {
  const before = lastCasting.current;
  // Spec 0072 -- the other player's spell, cancelled, is already gliding back (theirBack).
  if (before && before.card.id !== casting?.id && theirBack.current?.id !== before.card.id) {
    // The opponent's card is a back to this viewer: cancelled, it went
    // back to their hand (one more card there); otherwise it was cast --
    // it may be on the stack, or already resolved, before this frame.
    const cancelled = handCountOf(before.card.seat) > before.handCount;
    const cut = asideCut.current?.card === before.card.id ? asideCut.current : null;
    setFlight({
      card: before.card,
      reveal: before.hidden && !cancelled,
      hidden: before.hidden && cancelled,
      key: Date.now(),
      battlefield: before.battlefield,
      from: cut?.from ?? null,
      spot: cut?.spot ?? null,
    });
  }
  // Lingering for its balls: what it was while cast is kept (a cancel is
  // read from the hand count before).
  if (lingering) return;
  lastCasting.current = casting
    ? {
        card: casting,
        hidden: castingHiddenBy !== null,
        handCount: handCountOf(casting.seat),
        origin: theirCast ? theirOrigin : null,
        libraryCount: board?.players.find((p) => p.seat === casting.seat)?.libraryCount ?? 0,
        battlefield: fieldWhileCasting.current,
      }
    : null;
}
