// Spec 0190 (Phase 12 Decision 62, Canvas 18 D "pointer above") -- what a
// spell or ability on the stack targets.
//
// The target wears a small glowing arrow bobbing just above it, pointing
// down at it, and a thin outline round it, in the stack item's owner's
// colour: gold yours, magenta theirs (spec 0181's stack edges, the same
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

/** How far above the card's top edge the arrow's point stands, of its height (canvas: 10 / 128). */
export const POINTER_GAP = 10 / 128;
/** The arrow's height, of the card's height (canvas: 14 / 128). */
export const POINTER_H = 14 / 128;
/** The arrow's width, of the card's height (canvas: 22 / 128). */
export const POINTER_W = 22 / 128;

/**
 * The pointer, drawn over the card's slot (absolute: the outline on the
 * card's edges, the arrow above them). `theirs`: aimed by the other
 * player's spell or ability, magenta. `share`: its part of divided damage
 * (spec 0100 item 4), beside the arrow. `scale`: the card's own drawn
 * scale (a stack card's), undone for the pointer.
 */
export function TargetPointer({
  theirs = false,
  share,
  scale = 1,
}: {
  theirs?: boolean;
  share?: number | undefined;
  scale?: number;
} = {}) {
  return (
    <span
      className={`bf-tpointer${theirs ? " bf-tpointer-theirs" : ""}`}
      aria-hidden="true"
      data-pointer={theirs ? "theirs" : "mine"}
      style={scale !== 1 && scale > 0 ? { ["--tp-scale" as string]: scale } : undefined}
    >
      <span className="bf-tpointer-outline" />
      <span className="bf-tpointer-arrow" data-pointer-arrow="true">
        <svg viewBox="0 0 22 14" focusable="false">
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
