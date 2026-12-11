// Spec 0175 (Phase 12 Standard 4 item 2, Decision 36: "a: gold gem") -- the
// one "chosen" mark: a faceted gold gem with its number in the card-title
// lettering (1 = chosen first), popping in with a small burst of golden light
// (game.css `.bf-gem`; still under reduced motion). The same gem on a card on
// the battlefield, in the hand, on the stack, on a life total and on a
// window's tile; the window says "1 of 2". A pick is never drawn like a state
// (Standard 6 item 1): it is a gem, never a word tag.
//
// Spec 0178 (Standard 6 item 8) -- chosen with no number (Phase 9 Amendment
// 17's "Target", a window's "Chosen"): the same gem with a tick.

import { createContext, useContext } from "react";
import { COLOUR } from "./colours";

/**
 * Spec 0177 (Decision 38: "a: orange damage gem") -- while damage is dealt
 * by clicking, every gem on the table is the damage gem: the same cut in
 * the damage colour (orange, Standard 2), its number the points given, and
 * a − that takes one back when pointed at. A gold gem means "chosen 1st";
 * an orange one "1 damage": the two are never shown together.
 */
export const GemTone = createContext<"gold" | "damage">("gold");

/** The facets' fills, lit from the top left: gold, or the damage colour. */
const FILLS = {
  gold: [
    COLOUR.gold53,
    COLOUR.gold96,
    COLOUR.gold91,
    COLOUR.gold81,
    COLOUR.gold60,
    COLOUR.gold49,
    COLOUR.gold,
  ],
  damage: [
    COLOUR.orange42,
    COLOUR.orange79,
    COLOUR.orange72,
    COLOUR.orange66,
    COLOUR.orange55,
    COLOUR.orange33,
    COLOUR.attack,
  ],
} as const;

/** The gem's facets: an eight-sided cut, lit from the top left. */
const OUTLINE = "M12 1.5 L19.4 4.6 L22.5 12 L19.4 19.4 L12 22.5 L4.6 19.4 L1.5 12 L4.6 4.6 Z";
const TABLE = "M12 5.6 L16.5 7.5 L18.4 12 L16.5 16.5 L12 18.4 L7.5 16.5 L5.6 12 L7.5 7.5 Z";

export function PickGem({
  n,
  corner,
}: {
  /** Its number (1 = chosen first); none: a tick. */
  n?: number | undefined;
  /** Where it sits on its card (game.css): the battlefield's top left, the hand's top middle. */
  corner?: "top-left" | "top" | undefined;
}) {
  const tone = useContext(GemTone);
  const [edge, rim, top, left, right, bottom, table] = FILLS[tone];
  return (
    <span
      className={`bf-gem${corner ? ` bf-gem-${corner}` : ""}${tone === "damage" ? " bf-gem-damage" : ""}`}
      data-gem={n ?? "tick"}
      data-gem-tone={tone === "damage" ? "damage" : undefined}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24">
        <path d={OUTLINE} fill={edge} stroke={rim} strokeWidth="1.2" />
        <path d="M12 1.5 L19.4 4.6 L16.5 7.5 L12 5.6 L7.5 7.5 L4.6 4.6 Z" fill={top} />
        <path d="M1.5 12 L4.6 4.6 L7.5 7.5 L5.6 12 Z" fill={left} />
        <path d="M22.5 12 L19.4 19.4 L16.5 16.5 L18.4 12 Z" fill={right} />
        <path d="M12 22.5 L4.6 19.4 L7.5 16.5 L12 18.4 L16.5 16.5 L19.4 19.4 Z" fill={bottom} />
        <path d={TABLE} fill={table} />
      </svg>
      {n !== undefined ? (
        <b>{n}</b>
      ) : (
        <svg className="bf-gem-tick" viewBox="0 0 24 24">
          <path
            d="M7.5 12.5l3 3 6-6.5"
            fill="none"
            stroke={COLOUR.mainInk}
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}
      {/* Spec 0177 -- pointing at a damage gem shows a − that takes one point back. */}
      {tone === "damage" && (
        <i className="bf-gem-minus" data-gem-minus="" aria-hidden="true">
          −
        </i>
      )}
    </span>
  );
}
