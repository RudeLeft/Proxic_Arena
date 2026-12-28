// Spec 0085 (owner 2026-11-13, canvas gaps-marks-1113) -- how the marks and
// the held-card tabs move. Pure, like motion.ts: the canvas's numbers and the
// frames they make; the Board decides what changed (from the game's boards).
//
//   2 B · A new mark grows in place in its square (spec 0254 item 7, owner
//   2026-12-20: it used to rise off the card in a gold square and drop back);
//   several cards a beat apart (MARK_BEAT_MS). A mark that ends shrinks away
//   (CardBadges' MARK_OUT_MS).
//   4 A · A picture tab on the holder: it shows once the held card has gone
//   into exile, with a glow, and the holder glows. When the holder goes, the
//   tab flies to the held card's exile pile (HELD_FLY_MS), the pile glows,
//   and the card rises out of it (0074's Rise and show) FREED_WAIT_MS after
//   the holder set off; a card that stays in exile (an imprint, a Hideaway
//   card) is sunk into the pile with its tab and never rises.
import { curveOf, paced } from "./motion";
import { COLOUR, tint } from "../look/colours";
import { EASE, SHADOW, T } from "../look/lookValues";

/** Several cards gaining at once (Heroic Intervention) start this far apart (the canvas's 0.1 s). */
export const MARK_BEAT_MS = paced(T[100]);

// Spec 0267 item 11 (B-05) -- the shared curves (lookValues.ts), as graves.ts reads them.
const easeIO = curveOf(EASE.cubicInOut);

/**
 * Spec 0085 -- the canvas's "the red mark pulses: that is why": a protection
 * mark swells once (x1.35) as a spell aimed at its card does nothing.
 */
export const WHY_PULSE_MS = paced(T[500]);
export function whyPulseFrames(): Keyframe[] {
  return [0, 0.25, 0.5, 0.75, 1].map((p) => ({
    offset: p,
    transform: `scale(${(1 + 0.35 * Math.sin(Math.PI * p)).toFixed(3)})`,
  }));
}

/**
 * Spec 0101, item 3 (combat Q1 A) -- a printed combat square popping on as
 * the attack is declared (the canvas's markIn: from nothing, past its size,
 * settling), compositor-only. Since spec 0254 (item 7) every new mark
 * grows in this way, in place, as its effect arrives.
 */
export const COMBAT_POP_MS = paced(T[360]);
export function combatPopFrames(): Keyframe[] {
  const backOut = (p: number) => 1 + 2.9 * (p - 1) ** 3 + 1.9 * (p - 1) ** 2;
  return [0, 0.2, 0.4, 0.6, 0.8, 1].map((p) => ({
    offset: p,
    opacity: Math.min(1, p * 4),
    transform: `scale(${Math.max(0.01, p === 0 ? 0.01 : backOut(p)).toFixed(3)})`,
  }));
}

// --- 4 A · the held card's tab --------------------------------------------------------

/** The tab grows in with a glow (the canvas: in over 0.12 s, the glow a bump over 0.6 s). */
export const HELD_IN_MS = paced(T[600]);
export function heldInFrames(): Keyframe[] {
  const glow = (g: number) =>
    `${SHADOW.tag}, 0 0 ${(12 * g).toFixed(1)}px ${(4 * g).toFixed(1)}px ${tint(COLOUR.gold, 0.9 * g)}`;
  return [0, 0.2, 0.4, 0.6, 0.8, 1].map((p) => ({
    offset: p,
    opacity: Math.min(1, p / 0.2),
    boxShadow: glow(Math.sin(Math.PI * p)),
  }));
}

/** The tab's flight to the exile pile (the canvas's 0.6 s, a 30 px arc, half its size, gone by the end). */
export const HELD_FLY_MS = paced(T[600]);
/** The arc, as a share of the card's height (the canvas's 30 px of a 76 px card). */
export const HELD_ARC = 0.4;
/**
 * The tab's frames from now: held on its holder's edge for `wait` (until the
 * holder's fate starts), then its flight. Run linear over the duration.
 */
export function heldFlyFrames(
  dx: number,
  dy: number,
  arc: number,
  sink: boolean,
  wait: number,
): { frames: Keyframe[]; duration: number } {
  const duration = wait + HELD_FLY_MS;
  const steps = 8;
  const flight = Array.from({ length: steps + 1 }, (_, k) => {
    const q = k / steps;
    const e = easeIO(q);
    const x = dx * e;
    const y = dy * e - Math.sin(Math.PI * q) * arc;
    // A card that stays in exile sinks into the pile with its tab: smaller.
    const s = 1 - (sink ? 0.7 : 0.5) * q;
    return {
      offset: (wait + q * HELD_FLY_MS) / duration,
      opacity: q < 0.85 ? 1 : k === steps ? 0 : 1 - (q - 0.85) / 0.15,
      transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${s.toFixed(3)})`,
    };
  });
  const frames: Keyframe[] =
    wait > 0
      ? [{ offset: 0, opacity: 1, transform: "translate(0px, 0px) scale(1)" }, ...flight]
      : flight;
  return { frames, duration };
}

/** The freed card rises out of its pile this long after its holder set off (the canvas's 0.6 s). */
export const FREED_WAIT_MS = paced(T[600]);
/** The pile glows from this long before the card rises, for TILE_GLOW_MS (the canvas's 0.15 s, 0.6 s). */
export const TILE_GLOW_LEAD_MS = paced(T[150]);
export const TILE_GLOW_MS = paced(T[600]);
export function tileGlowFrames(): Keyframe[] {
  return [0, 0.25, 0.5, 0.75, 1].map((p) => {
    const v = Math.sin(Math.PI * p) * 1.2;
    return {
      offset: p,
      boxShadow:
        v > 0
          ? `0 0 0 ${(1.5 * Math.min(1, v)).toFixed(2)}px ${COLOUR.gold}, 0 0 ${(14 * v).toFixed(1)}px ${tint(COLOUR.gold, Math.min(1, 0.8 * v))}`
          : "none",
    };
  });
}
/** The freed card glows gold as it rises and is shown, fading as it goes home (the canvas's 0.8 to 0). */
export function freedGlowFrames(duration: number): Keyframe[] {
  const fadeFrom = Math.min(1, 1100 / duration);
  const glow = (g: number) =>
    `drop-shadow(0px 0px ${(16 * g).toFixed(1)}px ${tint(COLOUR.gold, 0.8 * g)})`;
  return [
    { offset: 0, filter: glow(0.8) },
    { offset: fadeFrom, filter: glow(0.8) },
    { offset: 1, filter: glow(0) },
  ];
}
