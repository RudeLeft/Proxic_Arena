// The large card read beside the pointer, and a name that fits its bar.

import { sameProps } from "../board/sameProps";
import { type CSSProperties, memo } from "react";
import { ManaCost } from "./ManaCost";
import { closeUpOf, SharpCard } from "../../cards/closeUp";
import type { Side } from "../board/sizes";
import type { Box } from "../board/layoutTypes";
import type { PayTone } from "../casting/payPicks";
import { PaySign } from "../casting/PaySign";
import { SeenMark, seenPlace, sigilH } from "../sigils/SigilParts";
import { Breath } from "../motion/Breath";
import { CardFace } from "./CardFace";
import type { Drawn } from "../motion/drawn";

/** Spec 0094 -- what the reading card shows: the card pointed at in a hand, and its marks. */
export interface Reading {
  id: string;
  side: Side;
  box: Box;
  cardW: number;
  cardH: number;
  name: string;
  /** The whole scan's table copy; SharpCard swaps in the close-up once it is whole. */
  art: string | null;
  /** Spec 0058 -- the cost now, when Forge says it differs from the printed one. */
  cost: string | null;
  change: "down" | "up" | null;
  /** The hand card's marks (act()'s classes): playable, unpayable, picked, paying. */
  className: string;
  breathes: boolean;
  pay: PayTone | null;
  seen: boolean;
  /** No scan (a server without card pictures): the table face, enlarged. */
  face: Drawn;
}

/**
 * Spec 0094 (owner 2026-11-16, A) -- the reading card: the whole printed
 * card at HAND_READ times the card's size, clear of the fan, with the hand
 * card's marks. It can't be clicked or pointed at. Drawn at its real size, not
 * scaled, so the scan is sharp; its marks size off its own height.
 */
/**
 * Spec 0216 (Decision 91 Q4 A) -- a card wearing the seen eye: its corner's
 * bar (the top in your hand, the bottom in theirs) starts after the eye
 * (`seenPlace`'s clear), so the eye covers no name, cost or type.
 */
export function seenClear(
  seen: boolean,
  drawnH: number,
  corner: "top-left" | "bottom-left",
  style?: CSSProperties,
): { "data-seen-mark"?: "top-left" | "bottom-left"; style?: CSSProperties } {
  if (!seen) return style ? { style } : {};
  return {
    "data-seen-mark": corner,
    style: {
      ...style,
      ["--seen-clear" as string]: seenPlace(sigilH(drawnH)).clear.toFixed(4),
    },
  };
}

function ReadingCardView({ reading: r }: { reading: Reading }) {
  return (
    <div
      className={`bf-read bf-read-${r.side}${r.className}`}
      data-reading={r.id}
      data-read-side={r.side}
      // Spec 0170 (Standard 1, item 6) -- a click on the reading card goes to
      // its own hand card, never to a neighbour it covers (F-LAY-11).
      onClick={(event) => {
        const own = event.currentTarget.parentElement?.querySelector<HTMLElement>(
          `[data-object-id="${r.id}"]`,
        );
        own?.click();
      }}
      style={{
        width: r.box.w,
        height: r.box.h,
        transform: `translate3d(${r.box.x}px, ${r.box.y}px, 0)`,
        zIndex: r.box.z,
        ["--card-h" as string]: `${r.box.h}px`,
      }}
    >
      {r.art ? (
        <SharpCard low={r.art} high={closeUpOf(r.art)} className="bf-read-scan" />
      ) : (
        <div
          className="bf-card bf-read-face"
          {...seenClear(
            r.seen && !r.pay,
            r.box.h,
            r.side === "viewer" ? "top-left" : "bottom-left",
            {
              width: r.cardW,
              height: r.cardH,
              transform: `scale(${r.box.scale})`,
              ["--card-h" as string]: `${r.cardH}px`,
            },
          )}
        >
          <CardFace {...r.face} />
        </div>
      )}
      {r.cost && (
        <span className="bf-read-cost" data-read-cost={r.change ?? undefined}>
          <ManaCost cost={r.cost} change={r.change} />
        </span>
      )}
      {r.breathes && <Breath />}
      {r.pay ? (
        <PaySign tone={r.pay} corner="top-left" />
      ) : (
        r.seen && (
          // Spec 0216 (Decision 91 Q4 A) -- the eye on its mark tile.
          <SeenMark h={sigilH(r.box.h)} corner={r.side === "viewer" ? "top-left" : "bottom-left"} />
        )
      )}
    </div>
  );
}
export const ReadingCard = memo(ReadingCardView, sameProps);
