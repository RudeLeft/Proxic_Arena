// Spec 0103, item 5 (owner 2026-11-17) put "this turn" on each plate, under
// the name, with the list in words beside the plate (spec 0252: everything the
// game keeps of the turn). Spec 0254 (Decision 120, Canvas 51 A): the three
// small pictures could not stand for the eight lines, so one "This turn"
// button opens the list instead. It stays open until the button is clicked
// again, a click lands elsewhere, or Esc is pressed. Both plates, both
// players: public. Forge's own numbers (players[i].thisTurn); nothing is
// counted here.

import { useEffect, useRef, useState } from "react";
import type { ThisTurn } from "../../match/board";
import { PopOut } from "../plate/PopOut";
import { useKeyOwner } from "../windows/keys";
import { ESCAPE_ORDER } from "../look/layers";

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
 * The "This turn" button under a plate's name, and its list. [side]: which
 * plate (the list opens beside it, level with it). [waiting]: no turn yet
 * (opening hands): it keeps its place, unseen, until turn 1 (spec 0262,
 * Decision 128 S4 A), so nothing moves when it appears.
 */
export function ThisTurnButton({
  counts,
  name,
  side,
  waiting = false,
}: {
  counts: ThisTurn | undefined;
  name: string;
  side: "viewer" | "opponent";
  waiting?: boolean;
}) {
  const [open, setOpen] = useState(false);
  // Spec 0170 -- the list is a pop-out (PopOut.tsx) over the table, placed
  // from the plate piece the button sits in (its offsetParent).
  const own = useRef<HTMLButtonElement | null>(null);
  const holder = useRef<HTMLElement | null>(null);
  useKeyOwner("Escape", ESCAPE_ORDER.popOut, open, () => setOpen(false));
  useEffect(() => {
    if (!open) return undefined;
    const away = (event: PointerEvent) => {
      const at = event.target as Node;
      // The button's own click opens and closes it.
      if (own.current?.contains(at) || holder.current?.contains(at)) return;
      setOpen(false);
    };
    window.addEventListener("pointerdown", away, true);
    return () => window.removeEventListener("pointerdown", away, true);
  }, [open]);
  if (!counts) return null;
  return (
    <>
      <button
        ref={own}
        type="button"
        className={`gs-thisturn${open ? " gs-thisturn-open" : ""}`}
        onClick={() => setOpen((was) => !was)}
        disabled={waiting}
        style={waiting ? { visibility: "hidden" } : undefined}
      >
        <svg viewBox="0 0 24 24">
          <path d="M15 5l-7 7 7 7" />
        </svg>
        This Turn
      </button>
      {open && !waiting && (
        // Where the rail's CSS put it: 12 rail units left of the plate
        // piece, level with its top (the opponent's) or bottom (yours).
        <PopOut
          anchor={(own.current?.offsetParent as HTMLElement | null) ?? own.current}
          corner={side === "opponent" ? "top-right" : "bottom-right"}
          dx={-12}
          holderRef={holder}
        >
          <span className={`gs-thisturn-list gs-thisturn-list-${side}`}>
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
    </>
  );
}
