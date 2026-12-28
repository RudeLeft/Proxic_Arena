// Spec 0091 (owner 2026-11-13, C · the casting card steps aside) -- while
// a card under the casting card is spent, sacrificed or tapped to pay for
// the spell, the casting card and its cost pips (or, for the other player,
// the face-down back, with no line under it since spec 0097 item 8) slide
// aside just far enough to uncover
// it, the card's own movement plays in full view, and the casting card
// glides back to its place once it is over. It never stays aside (spec
// 0068, Amendment 1).
//
// Spec 0110 (owner 2026-11-20, A · at its stack place through targeting
// and paying) -- that place is the stack's next slot, not the middle of the
// screen (spec 0068's castingBox, gone): castingStackBox.
//
// Everything here is pure: where the casting card is (castingStackBox),
// what it covers, which way and how far it steps, and where it is at any
// moment of a step. The board (Board.tsx), the balls (manaBalls.tsx) and
// the card (CastingCard.tsx) all read the same answers.

import {
  castCardH,
  STACK_READ_SCALE,
  STACK_SCALE,
  stackBadgeRects,
  stackManyW,
  stackSpotBoxes,
} from "../motion/stackPlaces";
import type { Box, Geometry } from "../board/layoutTypes";
import { stackLane } from "../board/companion";
import { ABILITY_PAY_SCALE } from "./leaving";
import { BALL_LAG_MS, BALL_MS, POP_MS } from "./manaBalls";
import { curveOf, paced, MOVE_MS, SPENT_BEAT_MS, SPENT_FOLD_MS } from "../motion/motion";
import { PEEL_MS } from "../board/piles";
import { EASE, O, T } from "../look/lookValues";

/** Spec 0110 -- the turn track's band at the top of the play area (effects.ts stackSpotBoxes keeps under it too). */
const TRACK = 0.1;
/** The line under the card -- the cost pips (yours; theirs has no caption since spec 0097 item 8). */
export const UNDER = 66;

/**
 * Spec 0110 (owner 2026-11-20, "the card sits at its stack spot, big,
 * through targeting and paying") -- where the card being cast is drawn,
 * for every question of the cast and for either seat: the stack's next
 * slot ([stack] entries already there, not counting this spell), at spec
 * 0068's casting size (2.5 table cards, at most half the screen tall).
 * It keeps the slot's right edge and middle, growing left from the stack
 * column, kept inside the play area: under the turn track, its cost pips
 * above the hand, never right of the stack column (so never under the
 * rail, which holds the act panel). A pure function of the board's size
 * and the stack's count (UI-003). [many]: the digits of the stack's biggest
 * "×N" (0: none), so the place is the same whichever card is rolled into view.
 */
export function castingStackBox(
  g: Geometry,
  stack: number,
  seen: number = STACK_SCALE,
  many: number = 0,
): Box {
  const h = castCardH(g);
  const w = (h * g.cardW) / g.cardH;
  // Spec 0215 -- and between the two players' companions, when any waits.
  const lane = stackLane(g);
  const top = Math.max(g.height * TRACK, lane.top);
  const bottom = Math.max(top + h, Math.min(g.handTop - g.inset - UNDER, lane.bottom - UNDER));
  const n = Math.max(0, stack);
  if (seen > STACK_SCALE && n > 0) {
    // Spec 0174 (Gate 7a E0 0.3, Decision 47 E6) -- the stack this viewer
    // sees is the readable one (they are asked nothing): the card waits
    // beside it, never over the card it answers. Left of the front card and
    // its number badges, by one gap, its middle on the front card's.
    const spots = stackSpotBoxes(g, n, seen);
    const front = spots[0]!;
    const badges = Math.min(front.x, ...stackBadgeRects(spots, g.cardH).map((b) => b.x0));
    // Spec 0245 (Decision 110) -- a stack longer than fits has its arrow marks
    // there too ("12 more"): left of them, and of a "×N" that pushes one out (spec 0248).
    const mark = STACK_MARK_W * g.cardH + stackManyW(g, many);
    const left = n > spots.length ? badges - mark : badges;
    const x = Math.max(g.play.x + g.inset, left - BESIDE_GAP - w);
    const y = Math.min(Math.max(front.y + front.h / 2 - h / 2, top), bottom - h);
    return { x, y, w, h, scale: h / g.cardH, rotation: 0, z: 0 };
  }
  const slot = stackSpotBoxes(g, n + 1, STACK_SCALE)[0]!;
  const y = Math.min(Math.max(slot.y + slot.h / 2 - h / 2, top), bottom - h);
  let right = slot.x + slot.w;
  if (n > 0) {
    // Spec 0264 item 5f (A-12) -- over a stack, it waits just left of the stack
    // cards' caster pictures and order numbers (they stay in sight).
    const spots = stackSpotBoxes(g, n, STACK_SCALE);
    const badges = Math.min(
      ...spots.map((b) => b.x),
      ...stackBadgeRects(spots, g.cardH).map((b) => b.x0),
    );
    const mark = n > spots.length ? STACK_MARK_W * g.cardH + stackManyW(g, many) : 0;
    right = Math.min(right, badges - mark - BESIDE_GAP);
  }
  const x = Math.max(g.play.x + g.inset, right - w);
  return { x, y, w, h, scale: h / g.cardH, rotation: 0, z: 0 };
}

/**
 * Spec 0254 (Decision 120) -- where the activated ability being paid for is
 * drawn, at ABILITY_PAY_SCALE: onto an empty stack, the stack's next spot (spec
 * 0184); over [stack] entries, where a spell being cast waits beside them
 * (`castingStackBox` for the readable stack, as GameScreen's CAST_PLACE): its
 * side nearest the stack and its middle, so it never covers another stack card
 * and its pips have the casting card's room under it.
 */
export function abilityPayBox(g: Geometry, stack: number, many: number): Box {
  if (stack <= 0) return stackSpotBoxes(g, 1, ABILITY_PAY_SCALE)[0]!;
  const cast = castingStackBox(g, stack, STACK_READ_SCALE, many);
  const w = g.cardW * ABILITY_PAY_SCALE;
  const h = g.cardH * ABILITY_PAY_SCALE;
  const x = cast.x + cast.w - w;
  const y = cast.y + (cast.h - h) / 2;
  return { x, y, w, h, scale: ABILITY_PAY_SCALE, rotation: 0, z: 0 };
}

/** The room a long stack's arrow mark takes beside its badges, in card heights. */
export const STACK_MARK_W = 0.88;

/** Spec 0174 (E0 0.3) -- the room between the waiting card and the readable stack's badges. */
export const BESIDE_GAP = 12;

/** Spec 0091, item 1 -- the slide aside, and the glide back (about 0.25 s each). */
export const ASIDE_MS = paced(T[250]);
/** Spec 0091, item 3 -- it starts back this long after the last card has finished. */
export const BACK_AFTER_MS = T[250]; // not paced: a wait (spec 0106)
/** Spec 0091, item 6 -- reduce motion: see-through this long, fading in and out quickly. */
export const STILL_HOLD_MS = T[700]; // not paced: a wait (spec 0106)
export const STILL_FADE_MS = paced(T[120]);
/** The gap left between the moved card (with its line) and what it uncovers. */
const CLEAR_GAP = 14;
const SIDE_PAD = 24;
/** "Aside": a little sideways, as a share of the card's width (the canvas's 50 px of 244). */
const SIDEWAYS = 0.2;
/** A card counts as under it when this much of it is covered. */
const COVERED_SHARE = 0.2;

/**
 * What the casting card hides: the card itself ([card], where it is drawn:
 * castingStackBox, spec 0110) and the line under it (its cost pips; the
 * other player's card has had no caption since spec 0097, item 8, and
 * keeps the same room).
 */
export function castCoverBox(card: Box): Box {
  return { ...card, x: card.x - SIDE_PAD, w: card.w + 2 * SIDE_PAD, h: card.h + UNDER };
}

/** Whether [box] (a card on the table) is under [cover]: a fifth of it or more. */
export function covers(cover: Box, box: Box): boolean {
  const w = Math.min(cover.x + cover.w, box.x + box.w) - Math.max(cover.x, box.x);
  const h = Math.min(cover.y + cover.h, box.y + box.h) - Math.max(cover.y, box.y);
  if (w <= 0 || h <= 0 || box.w <= 0 || box.h <= 0) return false;
  return w * h >= COVERED_SHARE * box.w * box.h;
}

/**
 * Spec 0179 (Decision 46 E2 B) -- whether a card the question lets you choose
 * ([choosable], drawn at [boxes]) lies under the readable stack column of
 * [count] items: the one case the stack steps back to its small size.
 */
export function chooseUnderStack(
  g: Geometry,
  boxes: ReadonlyMap<string, Box>,
  choosable: Iterable<string>,
  count: number,
): boolean {
  if (count <= 0) return false;
  const column = stackSpotBoxes(g, count, STACK_READ_SCALE);
  for (const id of choosable) {
    const box = boxes.get(id);
    if (box && column.some((spot) => covers(spot, box))) return true;
  }
  return false;
}

export interface Offset {
  dx: number;
  dy: number;
}

/** A card acting under it this update: spent (folds and goes) or tapped (stays; its ball flies). */
export interface Acting {
  id: string;
  box: Box;
  kind: "spent" | "tapped";
}

/**
 * How long the movements of this update take, from the moment it arrives,
 * when the covered cards wait ASIDE_MS for the card to move first: a spent
 * card folds and goes (its pile's peel first; several spent go a beat
 * apart, spec 0084); a mana's ball flies to its pip and pops (spec 0062).
 */
export function actingMs(spent: number, balls: number): number {
  const fold = spent > 0 ? PEEL_MS + SPENT_BEAT_MS * (spent - 1) + SPENT_FOLD_MS + MOVE_MS : 0;
  // manaBalls: BALL_LAG_MS apart, BALL_MS in flight, POP_MS -- at the
  // table's pace (spec 0106), as manaBalls flies them, so the card is not
  // back before the last ball has landed and popped.
  const ball = balls > 0 ? BALL_LAG_MS * (balls - 1) + BALL_MS + POP_MS : 0;
  // A tapped card leans in MOVE_MS.
  return ASIDE_MS + Math.max(fold, ball, MOVE_MS);
}

/**
 * Spec 0091, item 1 -- which way and how far ([card]: where the casting
 * card is, spec 0110): away from the cards it
 * uncovers, up when they are below its middle (your cards, for you) and
 * down when above (the other player's view of yours), just far enough to
 * clear them, a little sideways; never off the top, nor into the hand.
 * Null when none of [acting] is under it.
 */
export function asideOffset(g: Geometry, card: Box, acting: readonly Acting[]): Offset | null {
  const cover = castCoverBox(card);
  const under = acting.filter((a) => covers(cover, a.box));
  if (under.length === 0) return null;
  const left = Math.min(...under.map((a) => a.box.x));
  const right = Math.max(...under.map((a) => a.box.x + a.box.w));
  const top = Math.min(...under.map((a) => a.box.y));
  const bottom = Math.max(...under.map((a) => a.box.y + a.box.h));
  const up = (top + bottom) / 2 >= cover.y + cover.h / 2;
  const dy = up
    ? Math.max(Math.min(0, top - CLEAR_GAP - (cover.y + cover.h)), 8 - card.y)
    : Math.min(
        Math.max(0, bottom + CLEAR_GAP - cover.y),
        Math.max(0, g.handTop - 8 - (cover.y + cover.h)),
      );
  const away = (left + right) / 2 <= card.x + card.w / 2 ? 1 : -1;
  // Spec 0110 -- at the stack column there is no room on the right (the
  // rail, with the act panel): it steps the other way instead, and never
  // off the play area.
  const step = card.w * SIDEWAYS;
  const roomRight = g.play.x + g.play.w - g.inset - (card.x + card.w);
  const roomLeft = card.x - (g.play.x + g.inset);
  const side = (away > 0 ? roomRight : roomLeft) >= step ? away : -away;
  const dx = Math.min(Math.max(side * step, -Math.max(0, roomLeft)), Math.max(0, roomRight));
  return { dx, dy };
}

/**
 * One step aside, on the page's clock (performance.now): from where it was
 * (`from`: its place, or still aside from the last step) to `to` over
 * `outMs`, held there until `holdUntil`, then back to its place over
 * `backMs`. `still` (reduce motion): no slide; see-through instead.
 */
export interface AsideRun {
  key: string;
  /** The card being cast. */
  card: string;
  start: number;
  from: Offset;
  to: Offset;
  outMs: number;
  holdUntil: number;
  backMs: number;
  still: boolean;
  /** Its animation finished (or was hurried to the end). */
  done: boolean;
}

export function runMs(run: AsideRun): number {
  return run.holdUntil + run.backMs;
}

// Spec 0267 item 11 (B-05) -- the shared curves (lookValues.ts), as graves.ts reads them.
const ease = curveOf(EASE.quadInOut);

function mix(a: Offset, b: Offset, t: number): Offset {
  return { dx: a.dx + (b.dx - a.dx) * t, dy: a.dy + (b.dy - a.dy) * t };
}

const NONE: Offset = { dx: 0, dy: 0 };

/** Where the run has the card at [t] (the page's clock): its offset from its place. */
export function offsetAt(run: AsideRun | null, t: number): Offset {
  if (!run || run.done || run.still) return NONE;
  const e = t - run.start;
  if (e <= 0) return run.from;
  if (e < run.outMs) return mix(run.from, run.to, ease(e / run.outMs));
  if (e < run.holdUntil) return run.to;
  if (e < run.holdUntil + run.backMs)
    return mix(run.to, NONE, ease((e - run.holdUntil) / run.backMs));
  return NONE;
}

/** Whether the run still has the card away from its place (or see-through) at [t]. */
function asideAt(run: AsideRun | null, t: number): boolean {
  return !!run && !run.done && t - run.start < runMs(run);
}

/**
 * A new step for this update ([key]): it starts from wherever the last one
 * has the card now, so a second payment while it is still aside carries
 * on from there, and is held until the longer of the two is over (one
 * return, spec 0091 item 3).
 */
export function nextRun(
  previous: AsideRun | null,
  key: string,
  card: string,
  to: Offset,
  acting: number,
  now: number,
  still: boolean,
): AsideRun {
  const carried = previous && previous.card === card && asideAt(previous, now) ? previous : null;
  const left = carried ? Math.max(0, carried.start + carried.holdUntil - now) : 0;
  if (still) {
    return {
      key,
      card,
      start: now,
      from: NONE,
      to: NONE,
      outMs: STILL_FADE_MS,
      holdUntil: Math.max(STILL_HOLD_MS, left),
      backMs: STILL_FADE_MS,
      still: true,
      done: false,
    };
  }
  return {
    key,
    card,
    start: now,
    from: offsetAt(carried, now),
    to,
    outMs: ASIDE_MS,
    holdUntil: Math.max(acting + BACK_AFTER_MS, left),
    backMs: ASIDE_MS,
    still: false,
    done: false,
  };
}

/** The run as Web Animation keyframes on the casting card (added to its own movements). */
export function runFrames(run: AsideRun): Keyframe[] {
  const total = runMs(run);
  if (run.still) {
    return [
      { opacity: 1, offset: 0 },
      { opacity: O[14], offset: run.outMs / total },
      { opacity: O[14], offset: run.holdUntil / total },
      { opacity: 1, offset: 1 },
    ];
  }
  const tf = (o: Offset) => `translate(${o.dx.toFixed(1)}px, ${o.dy.toFixed(1)}px)`;
  const curve = EASE.quadInOut;
  return [
    { transform: tf(run.from), offset: 0, easing: curve },
    { transform: tf(run.to), offset: run.outMs / total },
    { transform: tf(run.to), offset: run.holdUntil / total, easing: curve },
    { transform: tf(NONE), offset: 1 },
  ];
}
