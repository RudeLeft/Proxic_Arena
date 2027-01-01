// Movement on the battlefield (docs/architecture/BATTLEFIELD_RENDERING.md).
//
// Pure geometry, like layout(): where each card is drawn (as a CSS
// transform), where the zones in the rail are (cards travel to and from
// them), and where a pointed-at hand card rises to. (Nothing clips a tilted
// card's corners: a 5-degree tilt fits its line.) The Board only applies
// what these return; the timing is CSS's and the Web Animations API's.

import { commandCardBox, type CommandSpot } from "../board/companion";
import { UI_BASE_HEIGHT } from "../board/uiScale";
import type { Box, Geometry } from "../board/layoutTypes";
import { CARD_ASPECT, type Place, type Side, type Wing } from "../board/sizes";
import { WING } from "../board/wings";
import { HAND_READ_LIFT, HAND_RISE_LIFT, LAYER } from "../look/layers";
import { COLOUR, rgbOf, tint } from "../look/colours";
import { DROP, EASE, T } from "../look/lookValues";
import {
  HEAD,
  INNER_LEFT,
  INNER_W,
  LIFE_X,
  LIFE_Y,
  PILES,
  PLATE_LEFT,
  PLATE_W,
  pileX,
  SMALL_COUNTS,
  SMALL_H,
  smallCount,
  smallLife,
  smallTop,
} from "../plate/plate";

/**
 * The owner's choice: the pace of every movement
 * on the table: 1.25x the canvases' times. Each movement constant is written
 * `paced(<the canvas's ms>)`, so the spec's number still reads in the code;
 * waits and limits are not paced (each says so). The style sheets read the
 * same number as `--pa-pace` (GameScreen's root sets it from this).
 */
export const PACE = 1.25;
/** A canvas time at the table's pace. */
export const paced = (ms: number) => Math.round(ms * PACE);

/**
 * How long a move takes (the owner's choice, "Glide"): 450 ms, a gentle arc,
 * the card lifting as it travels.
 */
export const MOVE_MS = paced(T[450]);
/** Glide's curve: eases in and out. */
export const MOVE_EASING = EASE.glide;
/** How far the path bows upward, as a share of the distance travelled. */
const GLIDE_ARC = 0.14;
/** How much bigger a card is mid-flight (a long move; less for a short one). */
export const GLIDE_LIFT = 0.08;
/**
 * The quick settle for what is not a journey -- a pointed-at hand card
 * rising, the stack re-ordering (CSS transitions).
 */
export const SETTLE_MS = paced(T[250]);
export const SETTLE_EASING = EASE.settle;
/**
 * The owner's choice: when the
 * player acts while things move, what is moving finishes in this long --
 * never snaps.
 */
export const HURRY_MS = T[100]; // not paced: a wait
/** How small a card is at a rail zone, as it arrives there or leaves it. */
export const AT_ZONE_SCALE = 0.3;
/**
 * The owner's choice: pointing at a hand card shows the whole
 * printed card this many times the card's size.
 */
export const HAND_READ = 2.6;
/** The pointed-at hand card itself only rises this much of its height. */
export const HAND_RISE = 0.1;
/** The reading card's gap over the fan's top (10 px at 1080, scaled). */
export const READ_GAP = 10 / UI_BASE_HEIGHT;

export interface Point {
  x: number;
  y: number;
}

/** The transform that draws a card of cardW x cardH where `box` says, with
 * scale and rotation about `origin` (fractions of the card). */
export function placement(
  box: Box,
  cardW: number,
  cardH: number,
  origin: { x: number; y: number },
): { transform: string; transformOrigin: string } {
  const ox = origin.x * cardW;
  const oy = origin.y * cardH;
  const tx = box.x - ox * (1 - box.scale);
  const ty = box.y - oy * (1 - box.scale);
  return {
    transformOrigin: `${ox}px ${oy}px`,
    transform: `translate3d(${tx}px, ${ty}px, 0) rotate(${box.rotation}deg) scale(${box.scale})`,
  };
}

// --- Glide ----------------------------------------------------

/** A CSS cubic-bezier as a function of progress (0..1 -> 0..1). */
export function cubicBezier(p1x: number, p1y: number, p2x: number, p2y: number) {
  const cx = 3 * p1x;
  const bx = 3 * (p2x - p1x) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * p1y;
  const by = 3 * (p2y - p1y) - cy;
  const ay = 1 - cy - by;
  const x = (t: number) => ((ax * t + bx) * t + cx) * t;
  const dx = (t: number) => (3 * ax * t + 2 * bx) * t + cx;
  const y = (t: number) => ((ay * t + by) * t + cy) * t;
  return (progress: number) => {
    let t = progress;
    for (let i = 0; i < 8; i++) {
      const error = x(t) - progress;
      const slope = dx(t);
      if (Math.abs(error) < 1e-5 || Math.abs(slope) < 1e-6) break;
      t -= error / slope;
    }
    return y(Math.min(1, Math.max(0, t)));
  };
}

/** The CSS keyword curves' control points (CSS Easing 1). */
const KEYWORD_CURVES: Record<string, readonly [number, number, number, number]> = {
  ease: [0.25, 0.1, 0.25, 1],
  "ease-in": [0.42, 0, 1, 1],
  "ease-out": [0, 0, 0.58, 1],
  "ease-in-out": [0.42, 0, 0.58, 1],
  linear: [0, 0, 1, 1],
};

/**
 * A curve from the look list (`EASE.glide`) or a CSS keyword
 * (`"ease-out"`) as a function of progress: code that samples a motion itself
 * reads the same curve the sheets name, never its numbers.
 */
export function curveOf(easing: string) {
  const m = /^cubic-bezier\(([^)]*)\)$/.exec(easing);
  const p = m ? m[1]!.split(",").map(Number) : KEYWORD_CURVES[easing];
  if (!p || p.length !== 4 || p.some((n) => Number.isNaN(n)))
    throw new Error(`not a curve: ${easing}`);
  return cubicBezier(p[0], p[1], p[2], p[3]);
}

const glideEase = curveOf(EASE.glide);
/** Samples per move: enough that the arc reads as a curve, not a polygon. */
const GLIDE_STEPS = 20;

/** A placement's numbers: translation, rotation, scale. */
export interface Placed {
  x: number;
  y: number;
  r: number;
  s: number;
}

/**
 * Where an element is drawn right now, mid-animation included (null when
 * the browser can't say). A card interrupted mid-Glide by a newer board
 * sets off again from here, not from where it was heading.
 */
export function placedNow(element: Element): Placed | null {
  if (typeof getComputedStyle !== "function" || typeof DOMMatrixReadOnly !== "function")
    return null;
  const transform = getComputedStyle(element).transform;
  if (!transform || transform === "none") return null;
  try {
    const m = new DOMMatrixReadOnly(transform);
    return { x: m.e, y: m.f, r: (Math.atan2(m.b, m.a) * 180) / Math.PI, s: Math.hypot(m.a, m.b) };
  } catch {
    return null;
  }
}

/**
 * Where a slot's card is drawn right now, a flyer's
 * hover (its `.bf-flight`) included.
 */
export function drawnNow(slot: Element): Placed | null {
  const at = placedNow(slot);
  const flight = slot.querySelector(":scope > .bf-flight.bf-fly");
  if (!at || !flight) return at;
  const hover = getComputedStyle(flight);
  const up = (parseFloat(hover.translate?.split(" ")[1] ?? "") || 0) * at.s;
  const turn = (at.r * Math.PI) / 180;
  return {
    x: at.x - Math.sin(turn) * up,
    y: at.y + Math.cos(turn) * up,
    r: at.r + (parseFloat(hover.rotate) || 0),
    s: at.s,
  };
}

/** The box a card of cardW x cardH is drawn in at `p` (`parts`, the other way round). */
export function boxOfPlaced(
  p: Placed,
  cardW: number,
  cardH: number,
  origin: { x: number; y: number },
  z: number,
): Box {
  return {
    x: p.x + origin.x * cardW * (1 - p.s),
    y: p.y + origin.y * cardH * (1 - p.s),
    w: cardW * p.s,
    h: cardH * p.s,
    scale: p.s,
    rotation: p.r,
    z,
  };
}

function parts(box: Box, cardW: number, cardH: number, origin: { x: number; y: number }) {
  const ox = origin.x * cardW;
  const oy = origin.y * cardH;
  return {
    x: box.x - ox * (1 - box.scale),
    y: box.y - oy * (1 - box.scale),
    r: box.rotation,
    s: box.scale,
  };
}

/**
 * The keyframes of one Glide move: from where a card is
 * drawn to where it goes, along a gentle upward arc, lifting mid-flight,
 * eased in and out. Run them with a linear timing over MOVE_MS: the easing
 * is in the samples, so the arc and the speed stay together. The last frame
 * is exactly `placement(to, ..., toOrigin)`, so the card lands where the
 * layout puts it.
 */
export function glideFrames(
  from: Box,
  to: Box,
  cardW: number,
  cardH: number,
  origin: { x: number; y: number },
  toOrigin: { x: number; y: number } = origin,
  opacity: { from: number; to: number } | null = null,
  start: Placed | null = null,
  /**
   * A merge's pull: a wider bow, and a lean into the turn (degrees). `about`:
   * the point the moving element itself turns about, when that is not where
   * the card it lands on does.
   */
  shape: { arc?: number; lean?: number; about?: Point } = {},
): Keyframe[] {
  const a = start ?? parts(from, cardW, cardH, origin);
  const b = parts(to, cardW, cardH, toOrigin);
  if (shape.about) {
    // The same place on the screen, counted from the element's own turning point.
    const ox = (toOrigin.x - shape.about.x) * cardW;
    const oy = (toOrigin.y - shape.about.y) * cardH;
    const turn = (b.r * Math.PI) / 180;
    b.x += ox - b.s * (Math.cos(turn) * ox - Math.sin(turn) * oy);
    b.y += oy - b.s * (Math.sin(turn) * ox + Math.cos(turn) * oy);
  }
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const distance = Math.hypot(dx, dy);
  // Perpendicular to the path, pointing up the screen.
  let nx = distance ? -dy / distance : 0;
  let ny = distance ? dx / distance : 0;
  if (ny > 0) {
    nx = -nx;
    ny = -ny;
  }
  // A short hop (a row re-centring) barely lifts; a journey lifts fully.
  const lift = GLIDE_LIFT * Math.min(1, distance / (cardH * 2));
  const frames: Keyframe[] = [];
  for (let k = 0; k <= GLIDE_STEPS; k++) {
    const t = k / GLIDE_STEPS;
    const e = k === GLIDE_STEPS ? 1 : glideEase(t);
    const bow = Math.sin(Math.PI * e) * (shape.arc ?? GLIDE_ARC) * distance;
    const lean = (shape.lean ?? 0) * Math.sin(Math.PI * e) * Math.sign(dx || 1);
    // The ends are exact: the card starts and lands precisely in place.
    const at = k === 0 ? a : k === GLIDE_STEPS ? b : null;
    const x = at ? at.x : a.x + dx * e + nx * bow;
    const y = at ? at.y : a.y + dy * e + ny * bow;
    const r = at ? at.r : a.r + (b.r - a.r) * e + lean;
    const s = at ? at.s : (a.s + (b.s - a.s) * e) * (1 + lift * Math.sin(Math.PI * e));
    const frame: Keyframe = {
      offset: t,
      transform: `translate3d(${x}px, ${y}px, 0) rotate(${r}deg) scale(${s})`,
    };
    if (opacity) frame["opacity"] = opacity.from + (opacity.to - opacity.from) * e;
    frames.push(frame);
  }
  return frames;
}

/**
 * One Glide (glideFrames: from `from` to `to`, a table card of
 * cardW x cardH turning about `origin`) drawn by a bigger element instead:
 * the card being cast, laid out at `rest` (its own box, the same shape as a
 * card) and turning about its centre. Every frame covers exactly what the
 * table card would, so the casting card rising out of the other player's
 * hand -- or going back into it while the hand's new back makes the same
 * Glide -- follows the very path every other card on the table does.
 */
export function glideFramesAs(
  rest: Box,
  from: Box,
  to: Box,
  cardW: number,
  cardH: number,
  origin: { x: number; y: number },
  opacity: { from: number; to: number } | null = null,
): Keyframe[] {
  const k = cardW / rest.w;
  const ox = origin.x * cardW;
  const oy = origin.y * cardH;
  const cx = cardW / 2;
  const cy = cardH / 2;
  return glideFrames(from, to, cardW, cardH, origin, origin, opacity).map((frame) => {
    const m = /translate3d\(([^p]+)px, ([^p]+)px, 0\) rotate\(([^d]+)deg\) scale\(([^)]+)\)/.exec(
      String(frame["transform"]),
    )!;
    const [tx, ty, r, s] = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
    const a = (r * Math.PI) / 180;
    // Where the table card's centre is drawn, less where the casting card's is at rest.
    const vx = (cx - ox) * s;
    const vy = (cy - oy) * s;
    const x = ox + tx + vx * Math.cos(a) - vy * Math.sin(a) - (rest.x + rest.w / 2);
    const y = oy + ty + vx * Math.sin(a) + vy * Math.cos(a) - (rest.y + rest.h / 2);
    const out: Keyframe = {
      offset: frame.offset ?? null,
      transform: `translate(${x}px, ${y}px) rotate(${r}deg) scale(${s * k})`,
    };
    if (frame["opacity"] !== undefined) out["opacity"] = frame["opacity"];
    return out;
  });
}

/**
 * When a Glide changes its opacity, only over its last
 * quarter: the other player's cancelled spell (an upright back) hands over
 * to their hand's new back (drawn upside down, as their fan is) close to the
 * fan, small, rather than as a double picture across the table.
 */
const LATE_FADE_FROM = 0.75;
/** An ability's card fading into its own creature: over the second half. */
export const HOME_FADE_FROM = 0.5;
export function lateFade(
  frames: Keyframe[],
  from: number,
  to: number,
  since = LATE_FADE_FROM,
): Keyframe[] {
  return frames.map((frame) => {
    const t = Number(frame.offset ?? 0);
    const p = Math.min(1, Math.max(0, (t - since) / (1 - since)));
    return { ...frame, opacity: from + (to - from) * p };
  });
}

// --- A card changing form --------------------------------------

/**
 * "C · Lift, flip, settle" (the owner's choice): a card that
 * transforms, changes with day and night, or is turned face up lifts off
 * the table, flips over in the air with a glow, and settles back. The old
 * face (a ghost) lifts and turns edge-on; the card itself, already its new
 * face, turns round from edge-on and settles.
 */
export const FLIP_MS = paced(T[760]);
const FLIP_LIFT = 0.16; // of the card's height
const FLIP_GROW = 1.14;
const EDGE = 0.475; // when it is edge-on
const UNGLOWED = `drop-shadow(0px 0px 0px ${tint(COLOUR.gold, 0)})`;
const GLOWED = DROP.flipGlow;

/** The keyframes for one half of a flip, run on the card itself (`.bf-card`),
 * linear over FLIP_MS: "out" -- the old face; "in" -- the new face. */
export function flipFrames(cardH: number, half: "out" | "in"): Keyframe[] {
  const up = -FLIP_LIFT * cardH;
  const pose = (y: number, s: number, turn: number) =>
    `translateY(${y}px) scale(${s}) perspective(${cardH * 4}px) rotateY(${turn}deg)`;
  if (half === "out") {
    return [
      { offset: 0, transform: pose(0, 1, 0), filter: UNGLOWED, opacity: 1 },
      { offset: 0.25, transform: pose(up, FLIP_GROW, 0), filter: GLOWED, opacity: 1 },
      { offset: EDGE, transform: pose(up, FLIP_GROW, 90), filter: GLOWED, opacity: 1 },
      { offset: EDGE + 0.005, transform: pose(up, FLIP_GROW, 90), filter: GLOWED, opacity: 0 },
      { offset: 1, transform: pose(up, FLIP_GROW, 90), filter: GLOWED, opacity: 0 },
    ];
  }
  return [
    { offset: 0, transform: pose(up, FLIP_GROW, -90), filter: GLOWED, opacity: 0 },
    { offset: EDGE, transform: pose(up, FLIP_GROW, -90), filter: GLOWED, opacity: 0 },
    { offset: EDGE + 0.005, transform: pose(up, FLIP_GROW, -90), filter: GLOWED, opacity: 1 },
    { offset: 0.7, transform: pose(up, FLIP_GROW, 0), filter: GLOWED, opacity: 1 },
    { offset: 1, transform: pose(0, 1, 0), filter: UNGLOWED, opacity: 1 },
  ];
}

// --- Two cards becoming one ------------------------------------

/**
 * "B · Fusion burst" (the owner's choice), as the canvas's
 * `burst()` plays it: the table dims; the two cards are pulled together
 * with a small wind-up away from each other and slam at the merged card's
 * spot (MERGE_PULL_MS); a white flash with rays, sparks and a ring in the
 * merge's colour; the merged card shakes and rises out of the light to
 * MERGE_RISE_SCALE, glowing, and settles (MERGE_RISE_MS). Meld, mutate on
 * top and mutate underneath all look like this.
 */
export type MergeKind = "meld" | "mutate";
export const MERGE_PULL_MS = paced(T[560]);
export const MERGE_RISE_MS = paced(T[760]);
/** The whole of it: every part runs this long, so a hurry keeps them together. */
export const MERGE_MS = MERGE_PULL_MS + MERGE_RISE_MS;
export const MERGE_RISE_SCALE = 1.18;
/** The table's dimming at its deepest (black, over the table; not the hand). */
export const MERGE_DIM = 0.45;
/** The flash, sparks and ring after the slam; the merged card's brightening and glow. */
export const MERGE_FLASH_MS = paced(T[800]);
export const MERGE_RING_MS = paced(T[600]);
const MERGE_BRIGHT_MS = paced(T[600]);
const MERGE_GLOW_MS = paced(T[900]);
/** The merge's colour (r g b): a meld purple, a mutate green (the canvas's). */
export const MERGE_COLOUR: Record<MergeKind, string> = {
  meld: rgbOf(COLOUR.violet67).join(" "),
  mutate: rgbOf(COLOUR.mutateLight).join(" "),
};
// The canvas's curves: the pull speeds into its slam; the rise eases out.
const pullEase = curveOf(EASE.pull);
const riseEase = curveOf("ease-out");
const MERGE_STEPS = 14;

/** The old face and the merging card fade out from just after the slam (the canvas's 0.05 s, 0.35 s). */
export const MERGE_FADE_AT = paced(T[50]);
export const MERGE_FADE_MS = paced(T[350]);

/**
 * One part of a merge, run linear over MERGE_MS on its element:
 * "partner" -- the card merging in (a meld partner on the table, a
 * mutating spell on the stack), pulled to the right of the spot and fading
 * out where it slammed (MERGE_FADE_MS); "old" -- the merged card's old face
 * (a ghost), pulled to the left of the spot and fading out the same; "new" -- the merged card itself,
 * its new face, unseen until the slam, then shaking and rising out of the
 * light, glowing in `colour`, and settling. The canvas's distances are in
 * its 110-pixel-wide card's pixels, scaled to `to`'s width. The last frame
 * of "new" is exactly `placement(to, ..., origin)`: it lands where the
 * layout puts it. `origin` is the element's own transform origin.
 */
export function mergeFrames(
  part: "partner" | "old" | "new",
  from: Box,
  to: Box,
  cardW: number,
  cardH: number,
  origin: { x: number; y: number },
  colour: string,
  start: Placed | null = null,
): Keyframe[] {
  const a = start ?? parts(from, cardW, cardH, origin);
  const b = parts(to, cardW, cardH, origin);
  const k = (cardW * to.scale) / 110;
  const pull: Placed[] =
    part === "partner"
      ? [
          a,
          { x: a.x + (a.x - b.x) * 0.08, y: a.y - 16 * k, r: a.r + 5, s: a.s * 1.05 },
          { x: b.x + 18 * k, y: b.y, r: b.r - 3, s: b.s },
        ]
      : [
          a,
          { x: a.x + (a.x - b.x) * 0.12, y: a.y - 6 * k, r: a.r - 4, s: a.s },
          { x: b.x - 18 * k, y: b.y, r: b.r + 3, s: b.s },
        ];
  const rise: Placed[] = [
    pull[2]!,
    { x: b.x - 6 * k, y: b.y - 4 * k, r: b.r - 2, s: b.s * 1.1 },
    { x: b.x + 5 * k, y: b.y - 14 * k, r: b.r + 2, s: b.s * 1.16 },
    { x: b.x - 3 * k, y: b.y - 18 * k, r: b.r - 1, s: b.s * MERGE_RISE_SCALE },
    { x: b.x, y: b.y - 16 * k, r: b.r, s: b.s * MERGE_RISE_SCALE },
    b,
  ];
  // Along evenly spaced points by eased progress, as the canvas's keyframes.
  const along = (points: Placed[], e: number): Placed => {
    const span = e * (points.length - 1);
    const i = Math.min(points.length - 2, Math.floor(span));
    const f = span - i;
    const p = points[i]!;
    const q = points[i + 1]!;
    return {
      x: p.x + (q.x - p.x) * f,
      y: p.y + (q.y - p.y) * f,
      r: p.r + (q.r - p.r) * f,
      s: p.s + (q.s - p.s) * f,
    };
  };
  // The new face's light: 3x bright at the slam, back to 1 by 600 ms; a
  // glow peaking at 360 ms and gone by 900 ms (the canvas's glowPulse).
  const lightAt = (ms: number) => {
    if (part !== "new" || ms < MERGE_PULL_MS) return { bright: 1, glow: 0 };
    const t = ms - MERGE_PULL_MS;
    const bright = 3 - 2 * Math.min(1, t / MERGE_BRIGHT_MS);
    const peak = MERGE_GLOW_MS * 0.4;
    const glow = t <= peak ? t / peak : Math.max(0, 1 - (t - peak) / (MERGE_GLOW_MS - peak));
    return { bright, glow };
  };
  const frame = (p: Placed, ms: number, seen: boolean | number): Keyframe => {
    const { bright, glow } = lightAt(ms);
    return {
      offset: ms / MERGE_MS,
      transform: `translate3d(${p.x}px, ${p.y}px, 0) rotate(${p.r}deg) scale(${p.s})`,
      opacity: typeof seen === "number" ? seen : seen ? 1 : 0,
      filter: `brightness(${bright}) drop-shadow(0px 0px ${40 * k * glow}px ${tint(colour, 0.95 * glow)})`,
    };
  };
  const before = part !== "new";
  const frames: Keyframe[] = [];
  for (let i = 0; i <= MERGE_STEPS; i++) {
    const t = i / MERGE_STEPS;
    const p = i === 0 ? a : i === MERGE_STEPS ? pull[2]! : along(pull, pullEase(t));
    frames.push(frame(p, t * MERGE_PULL_MS, before));
  }
  // The slam: what was not seen is there. What was seen --
  // the old face, the mutating spell -- fades into the merge where it
  // slammed (MERGE_FADE_MS, under the flash), never gone at full strength.
  const fading = (ms: number) =>
    before ? Math.max(0, 1 - Math.max(0, ms - MERGE_PULL_MS - MERGE_FADE_AT) / MERGE_FADE_MS) : 1;
  frames.push({
    ...frame(pull[2]!, MERGE_PULL_MS, before ? 1 : true),
    offset: (MERGE_PULL_MS + 1) / MERGE_MS,
  });
  for (let i = 1; i <= MERGE_STEPS; i++) {
    const t = i / MERGE_STEPS;
    const ms = MERGE_PULL_MS + t * MERGE_RISE_MS;
    const p = i === MERGE_STEPS ? b : along(rise, riseEase(t));
    // Only the new face rises; the others fade where they slammed.
    frames.push(frame(part === "new" ? p : pull[2]!, ms, before ? fading(ms) : true));
  }
  return frames;
}

// --- A creature changing sides ---------------------------------

/**
 * "C · Pulled across" (the owner's choice): a gold line reaches
 * from the spell that took it (or, given back, its new controller's side)
 * to the creature, which is pulled along a wider bow, leaning into the
 * turn, gold-edged, and lands with a gold pulse.
 */
export const TETHER_MS = paced(T[260]);
export const PULL_MS = paced(T[560]);
export const PULL_ARC = 0.22;
export const PULL_LEAN = 9;

// --- Defeated and exiled ---------------------------

/**
 * How a card leaves the table (the owner's choice):
 * "defeated" -- destroyed, died or sacrificed, to a graveyard: A · Shatter,
 * a red flash and a shake, it cracks and darkens, then Glides there;
 * "exiled" -- A · Banished: pale light rises, it brightens and lifts, then
 * Glides to exile still glowing.
 */
export type Fate = "defeated" | "exiled" | "spent";
/** Shatter: the shake, then the crack and darken. */
export const SHAKE_MS = paced(T[220]);
export const CRACK_MS = paced(T[300]);
/** Banished: the light rising. */
export const BANISH_MS = paced(T[520]);
/** A board wipe: the flash across the table before they all go. */
export const SWEEP_MS = paced(T[220]);
/** This many leaving the table at once is a board wipe (the flash). Spent cards never count. */
export const WIPE_AT = 3;
/**
 * (1 A, "Fold and go") a card used up, not killed (a Treasure,
 * a fetch land, a Clue): it dims and folds flat over SPENT_FOLD_MS (to
 * SPENT_FLAT of its height), then Glides to the graveyard still flat,
 * fading as it arrives. Several spent at once go one after another, a
 * SPENT_BEAT_MS apart (the canvas's Treasures, one per mana).
 */
export const SPENT_FOLD_MS = paced(T[320]);
export const SPENT_FLAT = 0.14;
export const SPENT_BEAT_MS = paced(T[220]);
/** The Treasure's coin spark, as its mana flies (the canvas's 0.6 s). */
export const COIN_MS = paced(T[600]);

/** How long the fate shows before the card sets off. */
export function fateMs(fate: Fate): number {
  return fate === "defeated" ? SHAKE_MS + CRACK_MS : fate === "spent" ? SPENT_FOLD_MS : BANISH_MS;
}

const SHATTERED = `brightness(0.55) grayscale(0.6) drop-shadow(0px 0px 0px ${tint(COLOUR.ice, 0)})`;
const WHOLE = `brightness(1) grayscale(0) drop-shadow(0px 0px 0px ${tint(COLOUR.ice, 0)})`;
const BANISHED = `brightness(1.9) grayscale(0.5) ${DROP.banished}`;
/** Dimmed and greyed as it folds (the canvas's 0.6 brightness, 0.55 grey). */
const SPENT = `brightness(0.6) grayscale(0.55) drop-shadow(0px 0px 0px ${tint(COLOUR.ice, 0)})`;

/**
 * One animation for the whole leaving -- the fate, then the Glide -- so a
 * click hurries all of it. Run linear over the returned duration;
 * the last frame is exactly `placement(to, ..., toOrigin)`.
 */
export function fateFrames(
  fate: Fate,
  from: Box,
  to: Box,
  cardW: number,
  cardH: number,
  origin: { x: number; y: number },
  toOrigin: { x: number; y: number },
): { frames: Keyframe[]; duration: number } {
  const a = parts(from, cardW, cardH, origin);
  const lead = fateMs(fate);
  const duration = lead + MOVE_MS;
  const at = (ms: number) => ms / duration;
  const pose = (p: Placed, filter: string, ms: number): Keyframe => ({
    offset: at(ms),
    transform: `translate3d(${p.x}px, ${p.y}px, 0) rotate(${p.r}deg) scale(${p.s})`,
    filter,
    opacity: 1,
  });
  const frames: Keyframe[] = [];
  let off: Placed;
  let filter: string;
  if (fate === "spent") {
    // Fold and go: it folds flat where it stands (no shake, no crack, no
    // red), then Glides flat to the graveyard, fading into it.
    const flat = (p: Placed, f: number) =>
      `translate3d(${p.x}px, ${p.y}px, 0) rotate(${p.r}deg) scale(${p.s}) scaleY(${f})`;
    const steps = 6;
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const e = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
      frames.push({
        offset: at(SPENT_FOLD_MS * t),
        transform: flat(a, 1 - (1 - SPENT_FLAT) * e),
        filter: k === 0 ? WHOLE : SPENT,
        opacity: 1,
      });
    }
    const trip = glideFrames(from, to, cardW, cardH, origin, toOrigin, { from: 1, to: 0 }, a);
    for (const frame of trip.slice(1)) {
      frames.push({
        ...frame,
        transform: `${String(frame["transform"])} scaleY(${SPENT_FLAT})`,
        offset: at(lead + Number(frame["offset"]) * MOVE_MS),
        filter: SPENT,
      });
    }
    return { frames, duration };
  }
  if (fate === "defeated") {
    // A shake: a few pixels each way, then still.
    [0, -5, 5, -4, 3, 0].forEach((dx, i, all) =>
      frames.push(pose({ ...a, x: a.x + dx }, WHOLE, (SHAKE_MS * i) / (all.length - 1))),
    );
    off = { ...a, y: a.y + 4, r: a.r - 6 };
    filter = SHATTERED;
  } else {
    frames.push(pose(a, WHOLE, 0));
    off = { ...a, y: a.y - 18, s: a.s * 1.08 };
    filter = BANISHED;
  }
  frames.push(pose(off, filter, lead));
  // Then Glide, from that pose, fading as it reaches its pile.
  const trip = glideFrames(from, to, cardW, cardH, origin, toOrigin, { from: 1, to: 0.15 }, off);
  for (const frame of trip.slice(1)) {
    frames.push({ ...frame, offset: at(lead + Number(frame["offset"]) * MOVE_MS), filter });
  }
  return { frames, duration };
}

// --- Back to a hand, onto or into a library --------------------

/**
 * "D · Lift and glide" (the owner's choice), as the canvas's
 * `lift()` plays it: the card rises a little (RETURN_RISE of its height,
 * growing to RETURN_GROW) with a soft gold glow over RETURN_RISE_MS, then
 * glides on a gentle arc (RETURN_ARC of its height above the straight
 * line) to where it goes and settles there over RETURN_GLIDE_MS. Going
 * somewhere hidden (a library, the other player's hand) it turns face down
 * on the way (returnBackFrames). The canvas's distances are in its
 * 134-pixel-high card's pixels, scaled to the card.
 */
export const RETURN_RISE_MS = paced(T[180]);
export const RETURN_GLIDE_MS = paced(T[520]);
/** The whole of it: one animation, so a click hurries all of it. */
export const RETURN_MS = RETURN_RISE_MS + RETURN_GLIDE_MS;
export const RETURN_RISE = 12 / 134;
export const RETURN_GROW = 1.05;
export const RETURN_ARC = 50 / 134;
/** The face turns down between these shares of the glide (the canvas's 45%-55%). */
const RETURN_TURN = [0.45, 0.55] as const;
/** The gold glow: up by this long into it (the canvas's 30% of 900 ms), gone as it lands. */
const RETURN_GLOW_PEAK_MS = paced(T[270]);
/** Into a library, it fades into the pile over the glide's last share. */
const RETURN_SINK = 0.15;
/** Shuffled in: the library riffles -- this many backs fan out and back, a beat apart. */
export const RIFFLE_MS = paced(T[700]);
export const RIFFLE_BEAT_MS = paced(T[50]);
export const RIFFLE_CARDS = 6;

const riseEaseOut = curveOf("ease-out");
// The shared curve, read from the list.
const easeInOutQuad = curveOf(EASE.quadInOut);
const RETURN_STEPS = 16;
const returnGlow = (ms: number) => {
  const g =
    ms <= RETURN_GLOW_PEAK_MS
      ? ms / RETURN_GLOW_PEAK_MS
      : (RETURN_MS - ms) / (RETURN_MS - RETURN_GLOW_PEAK_MS);
  const a = Math.max(0, Math.min(1, g));
  return `drop-shadow(0px 0px ${12 * a}px ${tint(COLOUR.gold, 0.7 * a)})`;
};

/**
 * The keyframes of one return, run linear over RETURN_MS on the card's
 * element: rise, then the arc. The first frame is exactly where the card
 * was (or `start`, where it is drawn mid-move); the last is exactly
 * `placement(to, ..., toOrigin)` -- it lands where the layout puts it (a
 * card of that hand) or on the library pile. `sink`: fade into the pile at
 * the end (a library), otherwise it lands whole.
 */
export function returnFrames(
  from: Box,
  to: Box,
  cardW: number,
  cardH: number,
  origin: { x: number; y: number },
  toOrigin: { x: number; y: number } = origin,
  /**
   * How it is seen on the way: "whole"; "sink" -- fading into a library
   * pile at the end; "out" / "in" -- the two halves of turning face down
   * into the other player's hidden hand: the card fading out, and the
   * hand's new card back fading in on the same path, over the turn.
   */
  seen: "whole" | "sink" | "out" | "in" = "whole",
  start: Placed | null = null,
): Keyframe[] {
  const a = start ?? parts(from, cardW, cardH, origin);
  const b = parts(to, cardW, cardH, toOrigin);
  const top: Placed = { ...a, y: a.y - RETURN_RISE * cardH * a.s, s: a.s * RETURN_GROW };
  const arc = RETURN_ARC * cardH * a.s;
  const frames: Keyframe[] = [];
  const pose = (p: Placed, ms: number, opacity: number): Keyframe => ({
    offset: ms / RETURN_MS,
    transform: `translate3d(${p.x}px, ${p.y}px, 0) rotate(${p.r}deg) scale(${p.s})`,
    filter: returnGlow(ms),
    opacity,
  });
  for (let k = 0; k <= RETURN_STEPS; k++) {
    const e = riseEaseOut(k / RETURN_STEPS);
    const p =
      k === 0
        ? a
        : k === RETURN_STEPS
          ? top
          : {
              x: a.x + (top.x - a.x) * e,
              y: a.y + (top.y - a.y) * e,
              r: a.r,
              s: a.s + (top.s - a.s) * e,
            };
    frames.push(pose(p, (k / RETURN_STEPS) * RETURN_RISE_MS, seen === "in" ? 0 : 1));
  }
  for (let k = 1; k <= RETURN_STEPS; k++) {
    const t = k / RETURN_STEPS;
    const e = easeInOutQuad(t);
    const p: Placed =
      k === RETURN_STEPS
        ? b
        : {
            x: top.x + (b.x - top.x) * e,
            y: top.y + (b.y - top.y) * e - Math.sin(Math.PI * e) * arc,
            r: top.r + (b.r - top.r) * e,
            s: top.s + (b.s - top.s) * e,
          };
    const turned = Math.max(
      0,
      Math.min(1, (t - RETURN_TURN[0]) / (RETURN_TURN[1] - RETURN_TURN[0])),
    );
    const opacity =
      seen === "sink"
        ? t > 1 - RETURN_SINK
          ? (1 - t) / RETURN_SINK
          : 1
        : seen === "out"
          ? 1 - turned
          : seen === "in"
            ? turned
            : 1;
    frames.push(pose(p, RETURN_RISE_MS + t * RETURN_GLIDE_MS, opacity));
  }
  return frames;
}

/**
 * The card back drawn over a returning card's face, run linear over
 * RETURN_MS: unseen through the rise and the first part of the glide, then
 * turned down (the canvas's fade between 45% and 55% of the glide).
 */
export function returnBackFrames(): Keyframe[] {
  const at = (share: number) => (RETURN_RISE_MS + share * RETURN_GLIDE_MS) / RETURN_MS;
  return [
    { offset: 0, opacity: 0 },
    { offset: at(RETURN_TURN[0]), opacity: 0 },
    { offset: at(RETURN_TURN[1]), opacity: 1 },
    { offset: 1, opacity: 1 },
  ];
}

/**
 * One back of a riffling library (the canvas's `riffle()`), `k` its size
 * against the canvas's 56-pixel pile. `down` -- a pile at the top
 * of the screen fans downward, so the backs stay on screen.
 */
export function riffleFrames(i: number, k: number, down = false): Keyframe[] {
  const dx = (i % 2 ? 1 : -1) * (14 + i * 3) * k;
  const dy = (down ? 1 : -1) * (10 + i * 3) * k;
  return [
    { offset: 0, opacity: 1, transform: "translate(-50%, -50%) translate(0px, 0px) rotate(0deg)" },
    {
      offset: 0.4,
      opacity: 1,
      transform: `translate(-50%, -50%) translate(${dx}px, ${dy}px) rotate(${dx / 2 / k}deg)`,
    },
    { offset: 1, opacity: 1, transform: "translate(-50%, -50%) translate(0px, 0px) rotate(0deg)" },
  ];
}

/** The countdowns' keyframes (ci/look/check-motion.mjs lists them too): time left, not movement. */
const CLOCKS = new Set(["bf-stack-rest-drain", "gs-coin-drain", "gs-reveal-drain"]);

/**
 * The player acted: everything still moving in `root`
 * finishes in HURRY_MS. Endless animations (a breathing glow) and countdowns
 * (CLOCKS) are left alone.
 */
export function hurry(root: Element) {
  if (typeof root.getAnimations !== "function") return;
  for (const animation of root.getAnimations({ subtree: true })) {
    const timing = animation.effect?.getComputedTiming();
    if (!timing || timing.iterations === Infinity || animation.playState !== "running") continue;
    if (CLOCKS.has((animation as CSSAnimation).animationName)) continue;
    const end = Number(timing.endTime ?? 0);
    const now = Number(animation.currentTime ?? 0);
    const left = (end - now) / Math.abs(animation.playbackRate || 1);
    if (left > HURRY_MS) animation.updatePlaybackRate(animation.playbackRate * (left / HURRY_MS));
  }
}

// --- the rail's zones (from the canvas) --------------------------

export type ZoneName = "library" | "graveyard" | "exile" | "hand" | "life" | CommandSpot;
export type AnchorId = `${Place}:${ZoneName}` | "stack";

const PILE_ORDER = ["library", "graveyard", "exile"] as const;
const STACK_Y = 424;
/** The radius lines and hits stop at, so they meet the life shield's edge, not its number. */
export const LIFE_R = 34 / 900;

/**
 * The parts of each player's plate an arrow must not cross:
 * its picture and name (the head, left of the life banner) and its tiles.
 * The banner itself is the life circle the arrow lands on.
 */
export function plateRects(g: Geometry): { x0: number; y0: number; x1: number; y1: number }[] {
  const at = (v: number) => (v / 900) * g.height;
  const x0 = g.rail.x + at(INNER_LEFT);
  const right = g.rail.x + at(INNER_LEFT + INNER_W);
  if (g.around)
    return [
      ...g.around.plates.map((_, nth) => ({
        x0,
        y0: at(smallTop(nth)),
        x1: right,
        y1: at(smallTop(nth) + SMALL_H),
      })),
      ...platePieces(g, "viewer"),
    ];
  return [...platePieces(g, "viewer"), ...platePieces(g, "opponent")];
}

function platePieces(
  g: Geometry,
  side: Side,
): { x0: number; y0: number; x1: number; y1: number }[] {
  const at = (v: number) => (v / 900) * g.height;
  const x0 = g.rail.x + at(INNER_LEFT);
  return [
    { x0, y0: at(HEAD[side].top), x1: g.rail.x + at(LIFE_X - 27), y1: at(HEAD[side].bottom) },
    {
      x0,
      y0: at(PILES[side].top),
      x1: g.rail.x + at(INNER_LEFT + INNER_W),
      y1: at(PILES[side].bottom),
    },
  ];
}

/** Where each zone is on the board: a card travels to or from here. */
export function anchors(g: Geometry): Record<AnchorId, Point> {
  const at = (v: number) => (v / 900) * g.height;
  const out = {
    stack: { x: g.rail.x + at(PLATE_LEFT + PLATE_W / 2), y: at(STACK_Y) },
  } as Record<AnchorId, Point>;
  for (const side of ["viewer", "opponent"] as const) {
    out[`${side}:life`] = { x: g.rail.x + at(LIFE_X), y: at(LIFE_Y[side]) };
    // The commander's box; no card goes there without one.
    for (const spot of ["command", "partner"] as const) {
      const box = commandCardBox(g, side, spot);
      out[`${side}:${spot}`] = box
        ? { x: box.x + box.w / 2, y: box.y + box.h / 2 }
        : out[`${side}:life`];
    }
    // One row of piles; your Sideboard, when you have one, is its fourth.
    const piles = side === "viewer" && g.sideboard ? 4 : 3;
    PILE_ORDER.forEach((zone, i) => {
      out[`${side}:${zone}`] = {
        x: g.rail.x + at(pileX(i, piles)),
        y: at((PILES[side].top + PILES[side].bottom) / 2),
      };
    });
  }
  // A game of 3 or 4: every other player's life and piles are on their small plate; a hand at
  // the sides is only its count there.
  if (g.around) {
    const { around } = g;
    const seated: [Place, number | undefined][] = [
      ["opponent", around.across],
      ["left", around.left],
      ["right", around.right],
    ];
    for (const [place, seat] of seated) {
      const nth = seat === undefined ? -1 : around.plates.indexOf(seat);
      if (nth < 0) continue;
      const on = (p: Point): Point => ({ x: g.rail.x + at(p.x), y: at(p.y) });
      out[`${place}:life`] = on(smallLife(nth));
      SMALL_COUNTS.forEach((zone, i) => (out[`${place}:${zone}`] = on(smallCount(nth, i))));
      const wing = place === "opponent" ? undefined : g.wings?.[place as Wing];
      if (!wing) continue;
      const lead = {
        x: wing.x + wing.w * 0.2,
        y: ((WING.leadTop + WING.leadW / CARD_ASPECT / 2) / UI_BASE_HEIGHT) * g.height,
      };
      out[`${place}:command`] = lead;
      out[`${place}:partner`] = lead;
    }
  }
  // Hands: the viewer's fans along the bottom; the player across has theirs down from
  // the top edge, its mirror.
  const mid = g.play.x + g.play.w / 2;
  out["viewer:hand"] = { x: mid, y: g.handTop + g.cardH / 2 };
  const across = g.halves.opponent;
  out["opponent:hand"] = { x: across.x + across.w / 2, y: g.height - g.handTop - g.cardH / 2 };
  return out;
}

/** Whether [at] is a place in a commander's box: a card stands there whole, never sunk into a pile. */
export const inCommandBox = (at: string): boolean =>
  at.endsWith(":command") || at.endsWith(":partner");

/** The box that puts a card's centre on `at`, small; whole at [scale] 1. */
export function boxAt(at: Point, g: Geometry, scale = AT_ZONE_SCALE): Box {
  const w = g.cardW * scale;
  const h = g.cardH * scale;
  return { x: at.x - w / 2, y: at.y - h / 2, w, h, scale, rotation: 0, z: 0 };
}

// --- the pointed-at hand card and its reading card ---------------

/** A hand's turning point (layout's HAND_ORIGIN and OPPONENT_HAND_ORIGIN). */
const handOrigin = (side: Side) => ({ x: 0.5, y: side === "viewer" ? 1.2 : -0.2 });

/** A card box's four corners as drawn (its tilt about `origin`). */
function cornersOf(box: Box, origin: { x: number; y: number }): Point[] {
  const px = box.x + origin.x * box.w;
  const py = box.y + origin.y * box.h;
  const t = (box.rotation * Math.PI) / 180;
  return [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ].map(([fx, fy]) => {
    const dx = box.x + fx! * box.w - px;
    const dy = box.y + fy! * box.h - py;
    return {
      x: px + dx * Math.cos(t) - dy * Math.sin(t),
      y: py + dx * Math.sin(t) + dy * Math.cos(t),
    };
  });
}

/**
 * Where a hand card goes while it is pointed at: where
 * it was, tilt and all, risen HAND_RISE of its height (the other player's
 * comes down as much), so every card along the hand stays under the
 * pointer as it slides along. Drawn over its neighbours.
 */
export function handRiseBox(rest: Box, g: Geometry, side: Side = "viewer"): Box {
  const rise = HAND_RISE * g.cardH * (side === "viewer" ? -1 : 1);
  return { ...rest, y: rest.y + rise, z: rest.z + HAND_RISE_LIFT };
}

/** Where a card of your hand rests, pointed at now or not. */
export function handRestBox(box: Box, g: Geometry): Box {
  if (box.z < LAYER.hand + HAND_RISE_LIFT) return box;
  return { ...box, y: box.y + HAND_RISE * g.cardH, z: box.z - HAND_RISE_LIFT };
}

/**
 * The reading card: the whole printed card, upright,
 * HAND_READ times the card's size, READ_GAP clear of the fan -- above your
 * hand (its bottom over the top of the risen card, and of the resting fan),
 * below theirs -- centred on the card as drawn, kept inside the play area
 * and clear of the pile fan beside the plate (`keep`, the hand's keepRight).
 * `lift` is how much more the card is lifted (a card picked to discard, 0.08 of
 * its height). A Box like any other: CastingCard rises from it.
 */
export function handReadBox(
  rest: Box,
  g: Geometry,
  side: Side = "viewer",
  keep = 0,
  lift = 0,
): Box {
  const w = g.cardW * HAND_READ;
  const h = g.cardH * HAND_READ;
  const gap = READ_GAP * g.height;
  const risen = handRiseBox(rest, g, side);
  const extra = lift * g.cardH * (side === "viewer" ? -1 : 1);
  const corners = cornersOf({ ...risen, y: risen.y + extra }, handOrigin(side));
  const top = corners[0]!;
  const topRight = corners[1]!;
  // The middle of the card's own edge toward the reading card.
  const centre = side === "viewer" ? (top.x + topRight.x) / 2 : (corners[2]!.x + corners[3]!.x) / 2;
  const left = Math.min(
    Math.max(centre - w / 2, g.play.x + g.edge),
    g.play.x + g.play.w - Math.max(g.edge, keep) - w,
  );
  const y =
    side === "viewer"
      ? Math.min(g.handTop, ...corners.map((c) => c.y)) - gap - h
      : Math.max(g.height - g.handTop, ...corners.map((c) => c.y)) + gap;
  return { x: left, y, w, h, scale: HAND_READ, rotation: 0, z: rest.z + HAND_READ_LIFT };
}
