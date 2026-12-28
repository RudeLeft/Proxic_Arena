// The pointer's line while choosing on the table.

import { useReducer, useRef } from "react";
import { TargetPointer } from "./TargetPointer";
import type { CombatView } from "../board/boardTypes";
import { UntilSizeShows } from "../board/tableCard";

/**
 * Spec 0222 (F-LAY-13) -- the attacker pointed at, while it is still one of
 * this combat's attackers; else none.
 */
export function liveAimed(
  aimed: string | null,
  combat: Pick<CombatView, "attackers"> | null | undefined,
): string | null {
  if (aimed === null) return null;
  return (combat?.attackers ?? []).some((a) => a.id === aimed) ? aimed : null;
}

interface PointerLook {
  theirs: boolean;
  share: number | undefined;
  drawnH: number;
}

/**
 * Spec 0253 -- a table card's target pointer. When the spell or ability that
 * targeted it changes its size (a +1/+1 counter), the pointer stays until the
 * new size shows; it once went as the spell left the stack, the counter still
 * to come.
 */
export function TablePointer({
  card,
  targeted,
  look,
}: {
  card: string;
  targeted: boolean;
  look: PointerLook;
}) {
  const shown = useRef<PointerLook | null>(null);
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  if (targeted) shown.current = look;
  if (!shown.current) return null;
  return (
    <>
      {!targeted && (
        <UntilSizeShows
          card={card}
          onShown={() => {
            shown.current = null;
            redraw();
          }}
        />
      )}
      <TargetPointer {...shown.current} />
    </>
  );
}
