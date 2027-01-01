// The owner's choice: what a spell or ability on the stack targets is held by 4 gold
// corners (Corners.tsx), red for the other player's. They close in once, then pulse a
// little by transform only; with reduced motion they stand still (targetPointer.css).
//
// They stand a hair outside the card's own corners, so they cover no name, mark or
// number. A stack card is drawn at the table's card size and scaled up to be read:
// `scale` undoes that, so its corners are the size they are on a table card.
//
// A share of divided damage is a number bubble: inside a table card, under its name
// bar (or the tap mark's foot), right of the zZz, haste and the pile's count, left of
// the number banner; the left column's roof steps down below it (CardBadges
// `shareRoof`). On a stack card or a life shield it stands above.

import { NAME_BAR_H, sigilH, TAP_POKE } from "../sigils/SigilParts";
import { CornerPiece, CORNERS } from "./Corners";

/** The bubble's left edge, in card heights, its ring after the zZz's box. */
const SHARE_LEFT = 0.31;
/** Its gap under the name bar (or the tap mark's foot). */
const SHARE_DROP = 0.02;
/** Its box, in card heights: 9 px text on a 90 px card ("10" fits), 1.3 lines, not its ring. */
const SHARE_FONT = 0.1;
const SHARE_W = SHARE_FONT * 1.5;
const SHARE_H = SHARE_FONT * 1.3;
/** The ring round the bubble, in px (--shadow-pile). */
const SHARE_RING = 2;

/** The bubble's top inside a card [drawnH] px tall, in card heights. */
export function shareTop(drawnH: number): number {
  return Math.max(NAME_BAR_H, sigilH(drawnH) - TAP_POKE) + SHARE_DROP + SHARE_RING / drawnH;
}

/** The share's box with its ring, in card heights from the card's top left (targetPointer.css draws it). */
export function shareBox(drawnH: number): { x: number; y: number; w: number; h: number } {
  const ring = SHARE_RING / drawnH;
  return {
    x: SHARE_LEFT,
    y: shareTop(drawnH) - ring,
    w: SHARE_W + 2 * ring,
    h: SHARE_H + 2 * ring,
  };
}

/**
 * The corners, over the card's slot. `theirs`: aimed by the other player's spell or
 * ability, red. `share`: its part of divided damage. `scale`: the card's own drawn scale
 * (a stack card's), undone. `inside`: where the share stands. `drawnH`: the card's drawn
 * height (where its tap mark's foot is).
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
   * A stack card under another shows only its top strip: the part of its height
   * in sight, and the corners go round that.
   */
  shown?: number | undefined;
} = {}) {
  const style: Record<string, string | number> = {};
  if (scale !== 1 && scale > 0) style["--tp-scale"] = scale;
  if (shown !== undefined && shown > 0 && shown < 1) style["--tp-shown"] = shown.toFixed(4);
  if (inside && drawnH !== undefined && drawnH > 0) style["--tp-top"] = shareTop(drawnH).toFixed(4);
  return (
    <span
      className={`bf-tpointer${inside ? " bf-tpointer-inside" : ""}${theirs ? " bf-tpointer-theirs" : ""}`}
      data-pointer={theirs ? "theirs" : "mine"}
      data-pointer-at={inside ? "inside" : "above"}
      style={Object.keys(style).length > 0 ? style : undefined}
    >
      <span className="bf-tpointer-corners" data-pointer-corners="true">
        {CORNERS.map(([across, down]) => (
          <svg key={`${across}:${down}`} viewBox="0 0 30 30" preserveAspectRatio="xMinYMin">
            <CornerPiece theirs={theirs} />
          </svg>
        ))}
      </span>
      {share !== undefined && (
        <span className="bf-tpointer-share" data-share={share}>
          {share}
        </span>
      )}
    </span>
  );
}
