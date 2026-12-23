// Spec 0190 (Phase 12 Decision 62, Canvas 18 D "pointer above") -- what a
// spell or ability on the stack targets.
//
// The target wears a small glowing arrow bobbing just above it, pointing
// down at it, and a thin outline round it, in the stack item's owner's
// colour: gold yours, red theirs (spec 0181's stack edges, the same
// names). It replaced spec 0088's four sight corners and spec 0069's ripple
// at the end of the aiming beam, which went with the beam.
//
// The canvas's numbers on its 128-high card: the arrow 22 px wide and 14 px
// tall, its point 10 px above the card's top edge, bobbing 5 px up and back
// every 1.4 s; the outline 2 px. Here in fractions of the card's height
// (--card-h), so they scale with it. The bob moves by transform only and its
// glow is a still drop shadow (spec 0090: composited, never repainted); with
// reduced motion the arrow stands still (battlefield.css).
//
// A stack card is drawn at the table's card size and scaled up to be read
// (spec 0181's pile): `scale` undoes that for the pointer, so the arrow and
// outline on a stack card are the size they are on a table card.
//
// Spec 0212 (Phase 12 Decision 86 F-B, Canvas 35 A) -- on a card on the
// table (and one risen from a pile) the arrow stands INSIDE its target,
// just under its name bar, within its outline: above it, it covered the
// card in the row above when the rows touch. It never covers the target's
// own marks: it starts right of the zZz, haste, the pile's count and the
// gem; below the name bar and the tap mark's foot (its bob included); left
// of nothing on the right; and the left column's roof steps down below it
// (CardBadges `pointerRoof`). A stack card's pointer stays above (Decision
// 66 left the pile's case as it is).

import { NAME_BAR_H, sigilH, TAP_POKE } from "./SigilParts";

/** How far above the card's top edge the arrow's point stands, of its height (canvas: 10 / 128). */
export const POINTER_GAP = 10 / 128;
/** The arrow's height, of the card's height (canvas: 14 / 128). */
export const POINTER_H = 14 / 128;
/** The arrow's width, of the card's height (canvas: 22 / 128). */
export const POINTER_W = 22 / 128;

/** The arrow's size follows the card up to a 160 px card (battlefield.css `--tp-h`). */
export const POINTER_CAP_PX = 160;
/** Spec 0212 -- inside: the arrow's left edge, in card heights (right of the zZz's box, 0.295 + its border). */
export const POINTER_LEFT = 0.31;
/** The bob's reach upward, of the arrow's own scale (battlefield.css bf-tpointer-bob: 5 / 128). */
export const POINTER_BOB = 0.039;
/** Spec 0212 -- between the name bar (or the tap mark's foot) and the bob's highest point. */
export const POINTER_DROP = 0.015;
/** Spec 0212 -- the divided-damage share inside: its gap after the arrow, of the arrow's scale. */
export const SHARE_GAP = 0.03;
/** Its box, in card heights: the number bubble, 9 px text on a 90 px card ("10" fits), 1.3 lines, not its ring. */
export const SHARE_FONT = 0.1;
/** The ring round the bubble, in px (--shadow-pile). */
export const SHARE_RING = 2;
export const SHARE_W = SHARE_FONT * 1.5;
export const SHARE_H = SHARE_FONT * 1.3;
/** The share never stands higher than this: below the attack seal's foot (game.css .bf-marked-n). */
export const SHARE_TOP_MIN = 0.2;

/** The arrow's own scale on a card [drawnH] px tall, of that height. */
export function pointerScale(drawnH: number): number {
  return drawnH > 0 ? Math.min(drawnH, POINTER_CAP_PX) / drawnH : 1;
}

/**
 * Spec 0212 -- the arrow's top inside a card [drawnH] px tall, in card
 * heights: under the name bar, or the tap mark's foot where a 20 px sigil
 * reaches lower (SigilParts.tapPlace), the bob's reach and a gap below.
 */
export function pointerTop(drawnH: number): number {
  const s = sigilH(drawnH);
  return Math.max(NAME_BAR_H, s - TAP_POKE) + (POINTER_BOB + POINTER_DROP) * pointerScale(drawnH);
}

/**
 * Spec 0212 -- the pointer's boxes inside its card, in card heights from the
 * card's top-left corner: the arrow (with its bob's reach) and, for divided
 * damage, the share. Battlefield.css draws these numbers.
 */
export function pointerBoxes(
  drawnH: number,
  share = false,
): { name: string; x: number; y: number; w: number; h: number }[] {
  const k = pointerScale(drawnH);
  const top = pointerTop(drawnH);
  const w = POINTER_W * k;
  const out = [
    {
      name: "target pointer",
      x: POINTER_LEFT,
      y: top - POINTER_BOB * k,
      w,
      h: POINTER_H * k + POINTER_BOB * k,
    },
  ];
  if (share)
    out.push({
      name: "divided damage share",
      x: POINTER_LEFT + w + SHARE_GAP * k - SHARE_RING / drawnH,
      y: Math.max(top, SHARE_TOP_MIN) - SHARE_RING / drawnH,
      w: SHARE_W + (2 * SHARE_RING) / drawnH,
      h: SHARE_H + (2 * SHARE_RING) / drawnH,
    });
  return out;
}

/** Spec 0212 -- the pointer's foot inside a card [drawnH] px tall (the left column stays below it). */
export function pointerFoot(drawnH: number, share = false): number {
  return Math.max(...pointerBoxes(drawnH, share).map((b) => b.y + b.h));
}

/**
 * The pointer, drawn over the card's slot (absolute: the outline on the
 * card's edges, the arrow inside under the name, spec 0212; or above them on
 * a stack card). `theirs`: aimed by the other player's spell or ability,
 * red. `share`: its part of divided damage (spec 0100 item 4), beside the
 * arrow. `scale`: the card's own drawn scale (a stack card's), undone for
 * the pointer. `drawnH`: the card's drawn height, inside (where its tap
 * mark's foot is).
 */
export function TargetPointer({
  theirs = false,
  share,
  scale = 1,
  inside = true,
  drawnH,
  shown,
}: {
  theirs?: boolean;
  share?: number | undefined;
  scale?: number;
  inside?: boolean;
  drawnH?: number | undefined;
  /**
   * Spec 0264 item 5e (A-11) -- a stack card under another shows only its top
   * strip: the part of its height in sight, and the outline goes round that.
   */
  shown?: number | undefined;
} = {}) {
  const style: Record<string, string | number> = {};
  if (scale !== 1 && scale > 0) style["--tp-scale"] = scale;
  if (shown !== undefined && shown > 0 && shown < 1) style["--tp-shown"] = shown.toFixed(4);
  if (inside && drawnH !== undefined && drawnH > 0)
    style["--tp-top"] = pointerTop(drawnH).toFixed(4);
  return (
    <span
      className={`bf-tpointer${inside ? " bf-tpointer-inside" : ""}${theirs ? " bf-tpointer-theirs" : ""}`}
      data-pointer={theirs ? "theirs" : "mine"}
      data-pointer-at={inside ? "inside" : "above"}
      style={Object.keys(style).length > 0 ? style : undefined}
    >
      <span className="bf-tpointer-outline" />
      <span className="bf-tpointer-arrow" data-pointer-arrow="true">
        <svg viewBox="0 0 22 14">
          <path d="M0 0H22L11 14Z" />
        </svg>
      </span>
      {share !== undefined && (
        <span className="bf-tpointer-share" data-share={share}>
          {share}
        </span>
      )}
    </span>
  );
}
