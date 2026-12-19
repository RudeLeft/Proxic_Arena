// "Are you sure?" on every page outside the game -- spec 0244 (Phase 12
// Decision 107 S1 A, Canvas 45). One look and one order: "no" first, saying
// what you keep, then "yes", saying what it does, in red when it is risky.
// The keyboard starts on "no" (spec 0240), Escape is "no" too, and the button
// that asked gets the keyboard back. The game's own questions are windows
// (Canvas 44).

import type { ReactNode, RefObject } from "react";

export function Ask({
  ask,
  why,
  no,
  yes,
  risky = true,
  busy = false,
  back,
  role,
  onNo,
  onYes,
}: {
  ask: string;
  why?: ReactNode;
  no: string;
  yes: string;
  /** Red, or gold when nothing is lost. */
  risky?: boolean;
  busy?: boolean;
  /** The button that asked: it has the keyboard again once this is answered. */
  back?: RefObject<HTMLElement | null>;
  /** Only where the question was read aloud before spec 0244; no new one is (Decision 109). */
  role?: "alert";
  onNo: () => void;
  onYes: () => void;
}) {
  const answer = (run: () => void) => {
    run();
    // It may only be drawn again now; gone for good, the focus stays put.
    requestAnimationFrame(() => {
      const at = document.activeElement;
      if (at === null || at === document.body) back?.current?.focus();
    });
  };
  return (
    <div
      className="pa-ask"
      role={role}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.stopPropagation();
        answer(onNo);
      }}
    >
      <p>
        <strong>{ask}</strong>
        {why && <> {why}</>}
      </p>
      <div className="pa-btn-row">
        <button type="button" className="pa-btn" autoFocus onClick={() => answer(onNo)}>
          {no}
        </button>
        <button
          type="button"
          className={`pa-btn ${risky ? "pa-btn-danger" : "pa-btn-main"}`}
          disabled={busy}
          onClick={() => answer(onYes)}
        >
          {yes}
        </button>
      </div>
    </div>
  );
}
