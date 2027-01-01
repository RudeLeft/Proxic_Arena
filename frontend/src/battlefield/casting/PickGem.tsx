// The owner's choice: the one "chosen" mark ("gem" in the code): a small dark blue banner
// with gold trim hanging from a gold bar, its number in the card-title lettering (1 = chosen
// first). It unrolls as it comes (still under reduced motion). The same banner on a card on
// the battlefield, in the hand, on the stack, on a life total and on a window's tile; the
// window says "1 of 2". A pick is never drawn like a state, and never as a word tag.
//
// Chosen with no number (a target, a window's "Chosen"): the same banner with a tick.

import { createContext, useContext } from "react";
import { COLOUR } from "../look/colours";
import { ensureSigilDefs } from "../sigils/SigilTile";

/**
 * The owner's choice: while damage is dealt by clicking, every banner on the table is the
 * damage banner: its trim and number orange, its number the points given, and a − that takes
 * one back when pointed at. Gold means "chosen 1st", orange "1 damage": never shown together.
 */
export const GemTone = createContext<"gold" | "damage">("gold");

const METAL = {
  gold: `url(#bf-metal-gold) ${COLOUR.gold81b}`,
  damage: `url(#bf-metal-damage) ${COLOUR.orange66}`,
} as const;

/** The cloth, its foot a point, from the bar down. */
const TRIM = "M-15 -24H15V12L0 24L-15 12Z";
const CLOTH = "M-11.5 -24H11.5V10L0 19.5L-11.5 10Z";
const FOLD = "M-11.5 -24H-4V16L-11.5 10Z";

export function PickGem({
  n,
  corner,
}: {
  /** Its number (1 = chosen first); none: a tick. */
  n?: number | undefined;
  /** Where it sits on its card (game.css): the battlefield's top right, the hand's top middle. */
  corner?: "top-left" | "top" | undefined;
}) {
  const tone = useContext(GemTone);
  ensureSigilDefs();
  const metal = METAL[tone];
  return (
    <span
      className={`bf-gem${corner ? ` bf-gem-${corner}` : ""}${tone === "damage" ? " bf-gem-damage" : ""}`}
      data-gem={n ?? "tick"}
      data-gem-tone={tone === "damage" ? "damage" : undefined}
    >
      <svg viewBox="-21 -29.5 42 55.5">
        <path
          d={TRIM}
          fill={COLOUR.slate4}
          stroke={COLOUR.slate4}
          strokeWidth="4"
          strokeLinejoin="round"
        />
        <path d={TRIM} fill={metal} />
        <path d={CLOTH} fill={COLOUR.blue20} />
        <path d={FOLD} fill={COLOUR.white} fillOpacity=".07" />
        <rect
          x="-19"
          y="-28"
          width="38"
          height="6"
          rx="3"
          fill={metal}
          stroke={COLOUR.slate4}
          strokeWidth="1.5"
        />
        {n === undefined && (
          <path
            className="bf-gem-tick"
            d="M-7 -2L-2 3L8 -9"
            fill="none"
            stroke={COLOUR.gold91}
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
      </svg>
      {n !== undefined && <b>{n}</b>}
      {/* Pointing at a damage banner shows a − that takes one point back. */}
      {tone === "damage" && (
        <i className="bf-gem-minus" data-gem-minus="">
          −
        </i>
      )}
    </span>
  );
}
