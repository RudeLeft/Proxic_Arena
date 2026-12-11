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

import { COLOUR } from "./colours";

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
  return (
    <span
      className={`bf-gem${corner ? ` bf-gem-${corner}` : ""}`}
      data-gem={n ?? "tick"}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24">
        <path d={OUTLINE} fill={COLOUR.gold53} stroke={COLOUR.gold96} strokeWidth="1.2" />
        <path d="M12 1.5 L19.4 4.6 L16.5 7.5 L12 5.6 L7.5 7.5 L4.6 4.6 Z" fill={COLOUR.gold91} />
        <path d="M1.5 12 L4.6 4.6 L7.5 7.5 L5.6 12 Z" fill={COLOUR.gold81} />
        <path d="M22.5 12 L19.4 19.4 L16.5 16.5 L18.4 12 Z" fill={COLOUR.gold60} />
        <path
          d="M12 22.5 L4.6 19.4 L7.5 16.5 L12 18.4 L16.5 16.5 L19.4 19.4 Z"
          fill={COLOUR.gold49}
        />
        <path d={TABLE} fill={COLOUR.gold} />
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
    </span>
  );
}
