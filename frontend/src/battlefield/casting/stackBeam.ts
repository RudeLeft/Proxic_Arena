// The lines from the stack: what each points at.

import type { PointerEvent } from "react";
import type { Box } from "../board/layoutTypes";
import type { Point } from "../motion/motion";
import { ringEdge, type Route, type TargetRef } from "../motion/arcs";
import { stackBadgeRects, studY } from "../motion/stackPlaces";
import { lightGiven } from "../sigils/SigilParts";

export const refKey = (ref: TargetRef) => ("player" in ref ? `player:${ref.player}` : ref.object);

/** Spec 0066, item 2 -- where a stack card's arrows leave: its stud, on its left edge. */
export function studAtOf(spot: readonly Box[], index: number, cardH: number): Point | null {
  const box = spot[index];
  return box ? { x: box.x - box.h * 0.02, y: studY(spot, index, cardH) } : null;
}

/**
 * Spec 0069, item 4 -- a beam from a stack card's stud (`from`) to another
 * stack card (`to`, its place): the ripple beside that card's name, left of
 * its badges. Spec 0074: a countering spell's beam strikes along this.
 */
export function stackBeam(
  spot: readonly Box[],
  from: Point,
  to: number,
  cardH: number,
  gap: number,
): { route: Route; aim: { at: Point; r: number } } {
  const r = cardH * 0.1;
  const badge = stackBadgeRects(spot, cardH)[to]!;
  const at = { x: badge.x0 - r - gap * 2, y: (badge.y0 + badge.y1) / 2 };
  const end = ringEdge(at, from, r + gap);
  const d = Math.hypot(end.x - from.x, end.y - from.y) * 0.5;
  return {
    route: [
      {
        start: from,
        c1: { x: from.x - d, y: from.y },
        c2: { x: end.x - d * 0.35, y: end.y + (from.y - end.y) * 0.45 },
        end,
      },
    ],
    aim: { at, r },
  };
}

/** Spec 0182 -- a tab's pointing: light the host's sigils and number that name it. */
export function givenPointing(id: string) {
  return {
    onPointerEnter: (event: PointerEvent<HTMLElement>) => {
      if (event.pointerType !== "touch") lightGiven(event.currentTarget.ownerDocument, id, true);
    },
    onPointerLeave: (event: PointerEvent<HTMLElement>) =>
      lightGiven(event.currentTarget.ownerDocument, id, false),
  };
}
