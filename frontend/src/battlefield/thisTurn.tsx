// Spec 0103, item 5 (owner 2026-11-17, Q5 B; canvas "deep3-reports-comfort-
// 1117", section Q5, option B) -- small "this turn" counts always on each
// plate, under the name: spells cast this turn, life gained this turn, and
// whether a permanent of theirs left the table (revolt). Mana spent is
// dropped (Decided 3: Forge keeps none per player). Pointing at them shows
// the list in words, beside the plate, with everything else the game keeps of
// the turn (spec 0252). Both plates, both players: public.
// Forge's own numbers (players[i].thisTurn); nothing is counted here.

import { useRef, useState } from "react";
import type { ThisTurn } from "../match";
import { PopOut } from "./PopOut";
import { COLOUR } from "./colours";

/** The canvas's three pictures (TI.spell, TI.life, TI.left). */
function SpellIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M13.5 2 L5 13.5 H11 L9.5 22 L19 9.5 H12.8 Z"
        fill={COLOUR.gold}
        stroke={COLOUR.gold6}
        strokeWidth=".8"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function LifeIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M12 20.5 C5.5 16 3 12.5 3 9.2 C3 6.6 5 4.5 7.5 4.5 C9.5 4.5 11 5.7 12 7.4 C13 5.7 14.5 4.5 16.5 4.5 C19 4.5 21 6.6 21 9.2 C21 12.5 18.5 16 12 20.5 Z"
        fill={COLOUR.green57}
      />
      <path
        d="M12 9.2 V15.4 M8.9 12.3 H15.1"
        stroke={COLOUR.white}
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function LeftIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect
        x="3.5"
        y="5"
        width="9"
        height="13"
        rx="1.6"
        fill="none"
        stroke={COLOUR.moss83}
        strokeWidth="1.8"
        strokeDasharray="2.6 2"
      />
      <path
        d="M11 11.5 H21 M17.5 7.8 L21.2 11.5 L17.5 15.2"
        fill="none"
        stroke={COLOUR.grey92}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** The three counts on the plate itself: [key, picture, as shown, none]. */
const plateCounts = (c: ThisTurn) =>
  [
    ["spells", SpellIcon, String(c.spells), c.spells === 0],
    ["life", LifeIcon, c.lifeGained > 0 ? `+${c.lifeGained}` : "0", c.lifeGained === 0],
    ["left", LeftIcon, c.leftBattlefield ? "✓" : "", !c.leftBattlefield],
  ] as const;

/** The list, in words (spec 0252): all the game keeps; how many cards were drawn, never which. */
const listRows = (c: ThisTurn): readonly (readonly [string, number | boolean])[] => [
  ["Spells cast", c.spells],
  ["Cards drawn", c.drawn],
  ["Land played", c.landPlayed],
  ["Life gained", c.lifeGained],
  ["Life lost", c.lifeLost],
  ["Attacked", c.attacked],
  ["A permanent left", c.leftBattlefield],
  ["Crime committed", c.crime],
];

/**
 * The three counts under a plate's name, and their list on pointing. [side]:
 * which plate (the list opens beside it, level with it).
 */
export function ThisTurnCounts({
  counts,
  name,
  side,
}: {
  counts: ThisTurn | undefined;
  name: string;
  side: "viewer" | "opponent";
}) {
  const [open, setOpen] = useState(false);
  // Spec 0170 -- the list is a pop-out (PopOut.tsx) over the table, placed
  // from the plate piece this span sits in (its offsetParent).
  const own = useRef<HTMLSpanElement | null>(null);
  if (!counts) return null;
  return (
    <span
      ref={own}
      className="gs-thisturn"
      tabIndex={0}
      data-spells={counts.spells}
      data-life-gained={counts.lifeGained}
      data-left={counts.leftBattlefield ? "true" : "false"}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
    >
      {plateCounts(counts).map(([key, Icon, shown, none]) => (
        <span
          key={key}
          className={`gs-thisturn-n${none ? " gs-thisturn-zero" : ""}`}
          data-count={key}
        >
          <Icon />
          {shown}
        </span>
      ))}
      {open && (
        // Where the rail's CSS put it: 12 rail units left of the plate
        // piece, level with its top (the opponent's) or bottom (yours).
        <PopOut
          anchor={(own.current?.offsetParent as HTMLElement | null) ?? own.current}
          corner={side === "opponent" ? "top-right" : "bottom-right"}
          dx={-12}
        >
          <span
            className={`gs-thisturn-list gs-thisturn-list-${side}`}
            role="tooltip"
            aria-hidden="true"
          >
            <span className="gs-thisturn-by">{`${name}, this turn`}</span>
            {listRows(counts).map(([words, value]) => (
              <span key={words} className="gs-thisturn-row">
                <span>{words}</span>
                <b>{typeof value === "number" ? value : value ? "Yes" : "No"}</b>
              </span>
            ))}
          </span>
        </PopOut>
      )}
    </span>
  );
}
