// How a life total and a poison count shake when they are hit.

import { paced } from "./motion";
import { COLOUR, tint } from "../look/colours";
import { DROP, SPACE, T } from "../look/lookValues";

/** Spec 0067, item 1 -- the shield's short red shake as a blow lands (the canvas's A). */
export const LIFE_HIT_MS = paced(T[320]);
export const LIFE_HIT_FRAMES: Keyframe[] = [
  { transform: "translateX(0)", filter: DROP.lifeHit },
  { transform: `translateX(${SPACE[3]}px)`, offset: 0.17 },
  { transform: `translateX(${SPACE["n2-5"]}px)`, offset: 0.33 },
  { transform: `translateX(${SPACE[2]}px)`, offset: 0.5 },
  { transform: `translateX(${SPACE.n1}px)`, offset: 0.67 },
  { transform: "translateX(0)", filter: `drop-shadow(0 0 0 ${tint(COLOUR.red57, 0)})` },
];

/** Spec 0077 -- a poison hit: the poison row's picture pulses green. */
export const POISON_PULSE_MS = paced(T[400]);
export const POISON_PULSE_FRAMES: Keyframe[] = [
  { transform: "scale(1.25)", filter: DROP.poisonPulse },
  { transform: "scale(1)", filter: `drop-shadow(0 0 0 ${tint(COLOUR.gain, 0)})` },
];

/** Spec 0067, item 8 (A) -- three characters ("-12", "100"): the shield's number shrinks to fit. */
export function lifeIsLong(life: number): boolean {
  return String(life).length >= 3;
}
