// Spec 0222 (Phase 12 Decision 95 S9, finding F-LAY-14) -- a mark that plays
// once (a board wipe's flash, the dusk or dawn wash, a Curse's thread, the
// "nothing to do" note) goes when its time is up, whether or not its
// animation ran: in a hidden or hurried tab an animation may never end, and
// a mark removed only by its animation's end would stay. The animation is
// for looks; this is its lifetime. (An earlier animation end may still take
// it away first.)
import { useEffect, type Dispatch, type SetStateAction } from "react";

/** A little past the animation's own length, so a running one always finishes first. */
export const GONE_MARGIN_MS = 250; // not paced: a limit (spec 0106)

/**
 * While `mark` is set, clear it `ms` after it was set (plus the margin) --
 * only if it is still that same mark, so a newer one keeps its own time.
 */
export function useGoneAfter<T>(
  mark: T | null,
  ms: number,
  clear: Dispatch<SetStateAction<T | null>>,
): void {
  useEffect(() => {
    if (mark === null) return undefined;
    const timer = window.setTimeout(
      () => clear((now) => (now === mark ? null : now)),
      ms + GONE_MARGIN_MS,
    );
    return () => window.clearTimeout(timer);
  }, [mark, ms, clear]);
}
