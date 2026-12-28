// The poison mark and where it lands.

import type { Geometry } from "../board/layoutTypes";
import type { Point } from "./motion";
import { POISON_DROP_PATH } from "../look/iconPaths";
import type { FightMark } from "./ghosts";

/** Half the Poison row's tile, in the rail's 900-pixel units: what a poison hit meets. */
export const POISON_R = 13;

/** Spec 0077 -- the poison drop, the poison mark's picture. */
export const POISON_DROP = (
  <svg viewBox="-8 -11 16 18" data-drop="poison">
    <path d={POISON_DROP_PATH} />
  </svg>
);

/**
 * Spec 0077 -- poison given: a dark pill in the badge's colours, the drop and
 * the number, rising a little off the Poison row. Never the gain's bare green
 * "+N" off the shield: a different picture in a different place.
 */
export function poisonMark(
  key: string,
  badge: Point,
  amount: number,
  g: Geometry,
  duration: number,
  delay: number,
  of: string,
): FightMark {
  const unit = g.height / 900;
  return {
    key,
    kind: "poison",
    style: { left: badge.x, top: badge.y, fontSize: 15 * unit },
    frames: [
      { offset: 0, opacity: 0, transform: "translate(-50%, -50%) scale(0.6)" },
      { offset: 0.15, opacity: 1, transform: "translate(-50%, -110%) scale(1)" },
      { offset: 0.75, opacity: 1, transform: "translate(-50%, -150%) scale(1)" },
      { offset: 1, opacity: 0, transform: "translate(-50%, -170%) scale(1)" },
    ],
    duration,
    delay,
    text: `${amount}`,
    of,
  };
}
/**
 * Spec 0250 -- where a player's poison is on the board: their plate's Poison
 * row, there from the board that gives it (its number waits for the hit).
 */
export function poisonPoint(root: HTMLElement | null, seat: number, life: Point): Point {
  const tile = document.querySelector(`[data-count-kind="poison"][data-seat="${seat}"]`);
  if (!root || !tile) return life;
  const drawn = tile.getBoundingClientRect();
  const rb = root.getBoundingClientRect();
  const k = root.offsetWidth > 0 ? rb.width / root.offsetWidth || 1 : 1;
  return {
    x: (drawn.left + drawn.width / 2 - rb.left) / k,
    y: (drawn.top + drawn.height / 2 - rb.top) / k,
  };
}
