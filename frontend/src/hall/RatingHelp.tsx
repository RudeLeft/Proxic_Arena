import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { RANKED_GAMES } from "./hall";

/**
 * How the points work: a quiet button whose words show while the mouse is over
 * it, or after a click until it is clicked again or left. The leaderboard's box
 * would cut them off, so they are drawn on top of the whole page (a portal into
 * <body>), under the button's right edge, or above it when there is no room below.
 */
const TIP_GAP = 8;
const TIP_MARGIN = 8;

export function placeTip(
  button: { top: number; bottom: number; right: number },
  tip: { width: number; height: number },
  view: { width: number; height: number },
): { top: number; left: number } {
  const below = button.bottom + TIP_GAP;
  const above = button.top - TIP_GAP - tip.height;
  const top = below + tip.height <= view.height - TIP_MARGIN || above < TIP_MARGIN ? below : above;
  const left = Math.max(
    TIP_MARGIN,
    Math.min(button.right - tip.width, view.width - TIP_MARGIN - tip.width),
  );
  return { top, left };
}

export function RatingHelp() {
  const [hover, setHover] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [place, setPlace] = useState<{ top: number; left: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const tipRef = useRef<HTMLSpanElement>(null);
  const open = hover || pinned;
  useLayoutEffect(() => {
    if (!open) {
      setPlace(null);
      return;
    }
    const measure = () => {
      const button = buttonRef.current;
      const tip = tipRef.current;
      if (!button || !tip) return;
      setPlace(
        placeTip(button.getBoundingClientRect(), tip.getBoundingClientRect(), {
          width: window.innerWidth,
          height: window.innerHeight,
        }),
      );
    };
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [open]);
  return (
    <span
      className="pa-hp-help"
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      <button
        ref={buttonRef}
        type="button"
        className="pa-btn pa-btn-sm pa-btn-quiet"
        onClick={() => setPinned((now) => !now)}
        onBlur={() => setPinned(false)}
      >
        <span className="pa-hp-help-i">i</span>
        How Rating Works
      </button>
      {open &&
        createPortal(
          <span
            ref={tipRef}
            className="pa-hp-help-tip"
            style={
              place
                ? { top: place.top, left: place.left }
                : { top: 0, left: 0, visibility: "hidden" }
            }
          >
            A season is 2 months, and everyone starts it at 1,000. A win adds points and a loss
            takes them away; beating a higher-rated player is worth more (up to 32), a lower-rated
            one less. In a game for 3 or 4 the losers share that loss. A draw changes nothing. You
            need {RANKED_GAMES} games in a season to be ranked.
          </span>,
          document.body,
        )}
    </span>
  );
}
