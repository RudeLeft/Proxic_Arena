// The owner's choice: what is targeted is held by 4 ornate gold corners (red for the
// other player's), and by nothing else: no outline, no line from the stack.

import { COLOUR } from "../look/colours";
import { ensureSigilDefs } from "../sigils/SigilTile";

/** One corner, its point at the top left, 30 long each way. */
const CORNER = "M0 30V6Q0 0 6 0H30L24 6H10Q6 6 6 10V24Z";

const TONE = {
  mine: { metal: `url(#bf-metal-gold) ${COLOUR.gold81b}`, ink: COLOUR.gold6, stone: COLOUR.gold91 },
  theirs: {
    metal: `url(#bf-metal-red) ${COLOUR.theirsRing}`,
    ink: COLOUR.slate4,
    stone: COLOUR.red80,
  },
} as const;

export function CornerPiece({ theirs = false }: { theirs?: boolean }) {
  ensureSigilDefs();
  const c = theirs ? TONE.theirs : TONE.mine;
  return (
    <>
      <path d={CORNER} fill={c.ink} stroke={c.ink} strokeWidth="5" strokeLinejoin="round" />
      <path d={CORNER} fill={c.metal} />
      <circle cx="6" cy="6" r="3.4" fill={c.stone} />
    </>
  );
}

/** Which way each corner faces: across, down. */
export const CORNERS = [
  [1, 1],
  [-1, 1],
  [1, -1],
  [-1, -1],
] as const;

/** How far outside a card's edge the corners stand, in card heights, and outside a life shield's, in px. */
export const CORNER_OUT = 0.021;
export const LIFE_CORNER_OUT = 11;
