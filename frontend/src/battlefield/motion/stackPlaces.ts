// Where the stack's cards and the spell being cast stand.

import type { Box, Geometry } from "../board/layoutTypes";
import { stackLane } from "../board/companion";
import { type Rect, STUD_AT } from "./arcs";
import { UI_BASE_HEIGHT } from "../board/uiScale";

// --- the stack, as cards -----------------------------------

/** How much bigger than a battlefield card a spell on the stack is drawn. */
export const STACK_SCALE = 1.5;
/**
 * The owner's choice: the stack drawn readable:
 * the whole card, the close-up's size. Only while nothing is to be chosen
 * on the table; then the stack steps back to STACK_SCALE, off what might
 * be clicked under it.
 */
export const STACK_READ_SCALE = 3;

/**
 * A stack card drawn whole -- its own picture at the readable size, a known
 * card -- as the stack, its flights and its hover note (the owner's choice) all
 * ask it (one answer, not eight).
 */
export function drawnWhole<T extends { art?: string | null | undefined; name: string }>(
  s: T,
  scale: number,
): s is T & { art: string } {
  return scale >= STACK_READ_SCALE && !!s.art && s.name !== "Face-down";
}

/**
 * The size the stack is drawn at for this
 * viewer: STACK_SCALE while "Still to pay" shows ([paying]) or
 * (the owner's choice: one size otherwise) while a card the question lets you
 * choose lies under the readable column ([chooseUnder]), never for any other
 * question, so the stack does not zoom with each; else readable.
 * Casting cards are placed for the readable stack (GameScreen `CAST_PLACE`),
 * which keeps them clear of the smaller one too.
 */
export function stackScaleSeen(chooseUnder: boolean, paying: boolean): number {
  return chooseUnder || paying ? STACK_SCALE : STACK_READ_SCALE;
}
/**
 * The owner's choice: a card printed lying down (a Room, a split card, a
 * battle) is turned to be read: a stack card's place a quarter round, its right
 * edge and its middle kept. Turned about its first corner, as every stack box is.
 */
export function lieDown(box: Box): Box {
  return { ...box, x: box.x + box.w, y: box.y + (box.h - box.w) / 2, rotation: 90 };
}

/** That place as it stood before it was turned. */
export function standUp(box: Box): Box {
  if (box.rotation !== 90) return box;
  return { ...box, x: box.x - box.w, y: box.y - (box.h - box.w) / 2, rotation: 0 };
}

/** The outline a stack card's place has on the screen: a turned one is wider than tall. */
export function seenBox(box: Box): Box {
  if (box.rotation !== 90) return box;
  return { ...box, x: box.x - box.h, w: box.h, h: box.w, rotation: 0 };
}

/** How much of each card behind the front one shows: its name bar and a little art. */
export const STACK_PEEK = 0.2;
/** The least of it that may show when a tall stack has to tighten: the name bar. */
export const STACK_PEEK_MIN = 0.12;

/**
 * The banner over the stack's front card in a game of 3 or 4 (StackWho.tsx): its height and
 * its room to the card, at 1080, and the slim one's when more waits behind that card.
 */
export const STACK_WHO = { h: 54, gap: 10, slim: 28 };

/** Which banner has room over the front of [spots]: never over the name of the card behind it. */
export function stackWhoFits(g: Geometry, spots: readonly Box[]): "full" | "slim" | null {
  const [front, behind] = spots;
  if (!g.around || !front) return null;
  if (!behind) return front.scale >= STACK_READ_SCALE ? "full" : "slim";
  const free = front.y - behind.y - front.h * STACK_PEEK_MIN * 0.9;
  return free >= (STACK_WHO.slim * g.height) / UI_BASE_HEIGHT ? "slim" : null;
}

/** The stack's right edge: the table's, or clear of whoever sits at the right (a game of 3 or 4). */
export function stackRight(g: Geometry): number {
  const { x, w } = g.wings?.right ? g.halves.opponent : g.play;
  return x + w - g.edge;
}

/**
 * Where the stack's objects are drawn while they wait: a
 * cascade at the right edge of the play area. The object that resolves
 * next is the front card, lowest; each one under it on the stack sits
 * higher, behind it, so its name bar shows. Every object is drawn, all
 * the same size. A tall stack tightens towards STACK_PEEK_MIN; past what
 * still fits between the turn track and the hand, the rest roll
 * (`stackPlaces`): these are the places there are. Centred on the board's
 * middle line when there is room. The boxes come top-of-stack first, as the
 * stack does.
 */
export function stackSpotBoxes(
  g: Geometry,
  count: number,
  scale = STACK_SCALE,
  /** The front card's top where the readable stack's front card's top is. */
  high = false,
): Box[] {
  if (count <= 0) return [];
  if (high) {
    const spots = stackSpotBoxes(g, count, scale);
    const dy = stackSpotBoxes(g, count, STACK_READ_SCALE)[0]!.y - spots[0]!.y;
    return spots.map((b) => ({ ...b, y: b.y + dy }));
  }
  const w = g.cardW * scale;
  const h = g.cardH * scale;
  const right = stackRight(g);
  // Between the turn track (the top tenth) and the hand, and
  // between the two players' companions, when any waits.
  const lane = stackLane(g);
  const top = Math.max(g.height * 0.1, lane.top);
  const bottom = Math.max(top + h, Math.min(g.handTop - g.inset, lane.bottom));
  const room = bottom - top;
  const most = Math.max(1, Math.floor((room - h) / (h * STACK_PEEK_MIN)) + 1);
  const shown = Math.min(count, most);
  const peek =
    shown > 1
      ? Math.min(h * STACK_PEEK, Math.max(h * STACK_PEEK_MIN, (room - h) / (shown - 1)))
      : 0;
  const total = h + peek * (shown - 1);
  // Alone, the front card keeps its banner's room over it.
  const banner =
    g.around && count === 1 && scale >= STACK_READ_SCALE
      ? ((STACK_WHO.h + STACK_WHO.gap) * g.height) / UI_BASE_HEIGHT
      : 0;
  const y0 = Math.min(Math.max(g.height / 2 - total / 2, top + banner), bottom - total);
  return Array.from({ length: shown }, (_, i) => ({
    x: right - w,
    y: y0 + (shown - 1 - i) * peek,
    w,
    h,
    scale,
    rotation: 0,
    z: 0,
  }));
}

/** The line naming whose graveyard, over a target beside the spell: of a table card's height. */
export const WITH_SPELL_LABEL = 0.16;

/**
 * The owner's choice: where the front spell's
 * [n] graveyard targets stand beside it at table-card size, inside the space
 * its readable card takes: two under the spell (stepped down to 1.5, at that
 * space's top), the third left of it; four or more overlap down the left of
 * it, each one's name bar showing. Each is labelled (`labelled`) unless the
 * card before it in the same place covers its label.
 */
export function withSpellBoxes(
  g: Geometry,
  count: number,
  n: number,
): { box: Box; labelled: boolean }[] {
  const region = stackSpotBoxes(g, count, STACK_READ_SCALE)[0];
  const spell = stackSpotBoxes(g, count, STACK_SCALE, true)[0];
  if (!region || !spell || n <= 0) return [];
  const { cardW: w, cardH: h } = g;
  const gap = g.inset * 2;
  const label = h * WITH_SPELL_LABEL;
  const right = region.x + region.w;
  const card = (x: number, y: number, i: number): Box => ({
    x,
    y,
    w,
    h,
    scale: 1,
    rotation: 0,
    z: i,
  });
  const left = spell.x - gap - w;
  if (n <= 3) {
    const under = spell.y + spell.h + gap + label;
    const places = [
      card(right - w, under, 0),
      card(right - 2 * w - gap, under, 1),
      card(left, region.y + label, 2),
    ];
    return places.slice(0, n).map((box) => ({ box, labelled: true }));
  }
  const top = region.y + label;
  const step = Math.min(h + gap + label, (region.y + region.h - top - h) / (n - 1));
  return Array.from({ length: n }, (_, i) => ({
    box: card(left, top + i * step, i),
    labelled: i === 0 || step >= h + label,
  }));
}

export interface StackPlaces {
  /** Every entry's box, top of the stack first; one out of sight lies right behind the card that covers it. */
  boxes: Box[];
  /** The place each entry is drawn at: 0 the front card, 1 the strip behind it, and so on. */
  place: number[];
  /** Whether it is out of sight: rolled under the front card, or still behind the last strip. */
  covered: boolean[];
  /** How many are out of sight past the last strip, and under the front card. */
  above: number;
  below: number;
  /** How many places there are. */
  slots: number;
  /**
   * The share of each entry's card that shows:
   * a strip from its top to the top of the card in front of it, 1 for the front
   * card. Its note, its keyboard ring and its Tab place go by this band.
   */
  band: number[];
}

/**
 * The owner's choice: where every entry of the stack is,
 * the strips rolled by [roll]. The front card keeps its place; entry 1 + roll
 * is the strip behind it. The others stand exactly behind the front card or
 * behind the topmost strip, hidden by them, so they glide out from there: no
 * card is ever drawn beside the stack, and nothing appears or jumps. While
 * everything fits this is `stackSpotBoxes`. (A negative roll leaves the first
 * strip's place empty: a strip held by a press as the front card resolves.)
 */
export function stackPlaces(
  g: Geometry,
  count: number,
  scale = STACK_SCALE,
  roll = 0,
  high = false,
  /** The front card is printed lying down: turned to be read, where it is drawn whole. */
  lies = false,
): StackPlaces {
  const spots = stackSpotBoxes(g, count, scale, high);
  const last = spots.length - 1;
  const at = Array.from({ length: count }, (_, i) => (i === 0 ? 0 : i - roll));
  const place = at.map((p) => Math.max(0, Math.min(last, p)));
  return {
    boxes: place.map((p, i) =>
      i === 0 && lies && scale >= STACK_READ_SCALE ? lieDown(spots[p]!) : spots[p]!,
    ),
    place,
    covered: at.map((p, i) => i > 0 && (p < 1 || p > last)),
    above: at.filter((p, i) => i > 0 && p > last).length,
    below: at.filter((p, i) => i > 0 && p < 1).length,
    slots: spots.length,
    band: place.map((p) =>
      p === 0 ? 1 : Math.min(1, (spots[p - 1]!.y - spots[p]!.y) / spots[p]!.h),
    ),
  };
}

/** The height one strip shows, in board px. */
export function stripStep(g: Geometry, count: number, scale: number): number {
  const spots = stackSpotBoxes(g, count, scale);
  return spots.length > 1 ? spots[0]!.y - spots[1]!.y : 0;
}

/**
 * The right end and the top of the arrow mark beside a strip's
 * badges (Board.tsx `.bf-stack-tag`: the number, the caster's S 40 picture and
 * a "×N" of [many] digits), in board px.
 */
export function stackMarkAt(
  box: Box,
  g: Geometry,
  faceW: number,
  many: number,
): { right: number; top: number; h: number } {
  const h = 0.15 * g.cardH * 1.5;
  return {
    right: box.x - 4 * box.scale - h - 6 - faceW - 6 - stackManyW(g, many) - 4,
    top: box.y + box.h * 0.01,
    h,
  };
}

/** The room a "×N" of [many] digits takes among a stack card's badges, in board px (0: there is none). */
export function stackManyW(g: Geometry, many: number): number {
  return many > 0 ? (0.08 + 0.065 * (many + 1)) * g.cardH * 1.5 + 6 : 0;
}

/**
 * The casting card's size: 2.5 table cards, at most half
 * the screen tall (stepAside.ts castingStackBox reads it from here).
 */
const CAST_GROW = 2.5;
/** The casting card's height on this table. */
export function castCardH(g: Geometry): number {
  return Math.min(g.cardH * CAST_GROW, g.height * 0.5);
}
/**
 * Where each stack card's number and face badges are drawn
 * (Board.tsx's `.bf-stack-tag`: two badges 0.15 card heights each and
 * 4 px apart, at 1.5x whatever the stack's size, 4 px left of the card,
 * at its top; a little room for a "×N" chip).
 */
export function stackBadgeRects(spots: readonly Box[], cardH: number): Rect[] {
  return spots.map(seenBox).map((b) => {
    const right = b.x - 4 * b.scale;
    const y0 = b.y + b.h * 0.01;
    return {
      x0: right - (0.3 * cardH + 4) * 1.5 - 0.05 * cardH,
      x1: right,
      y0,
      y1: y0 + 0.15 * cardH * 1.5,
    };
  });
}

/**
 * The height of stack card `index`'s stud: at the picture
 * (STUD_AT), or -- a card further back, whose stud would sit on a front
 * card's badges -- just below those badges.
 */
export function studY(spots: readonly Box[], index: number, cardH: number): number {
  const box = spots[index]!;
  let y = box.y + box.h * STUD_AT;
  for (const b of stackBadgeRects(spots, cardH))
    if (y > b.y0 - 0.06 * cardH && y < b.y1 + 0.06 * cardH) y = b.y1 + 0.08 * cardH;
  return y;
}
