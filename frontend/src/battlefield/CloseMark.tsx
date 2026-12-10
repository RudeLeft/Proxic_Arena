// Spec 0171 (Phase 12 Standard 2 item 6, Canvas 6 "common") -- close drawn ONE
// way on the game screen: this × (two strokes on a 24 grid, the act pill's
// cancel coin's own drawing), in the colour of the button it sits in. It
// replaced the "×" and "✕" letters (font-dependent) and the zone tray's
// round letter button. A window with a foot says CLOSE in words instead
// (the second button); that is a button, not a drawing.

/** The × on a 24 × 24 grid: the act pill's cancel coin draws the same path. */
export const CLOSE_PATH = "M7 7l10 10M17 7L7 17";

/** The × itself, sized by the text round it (1em), stroked in currentColor. */
export function CloseMark() {
  return (
    <svg
      className="gs-close-mark"
      viewBox="0 0 24 24"
      width="1em"
      height="1em"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.4}
      strokeLinecap="round"
      aria-hidden="true"
      focusable="false"
      style={{ verticalAlign: "-0.125em" }}
    >
      <path d={CLOSE_PATH} />
    </svg>
  );
}
