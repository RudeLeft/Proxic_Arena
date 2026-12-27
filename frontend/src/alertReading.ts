// The reading behind Admin's red dot -- spec 0298: one for the card list
// (cardList.ts) and one for the picture copy (pictureCopy.ts). The header and
// the Admin page share it: read at most every five minutes while a page is
// seen, and at once by the Admin page's own reads (so the dot goes as soon
// as a check there goes fine).

import { useEffect, useState } from "react";

const READ_MS = 5 * 60_000;
const FIRST_READ_MS = 5_000;

export function alertReading<T>(
  read: () => Promise<T | null>,
  words: (state: T | null) => string | null,
) {
  let shared: T | null = null;
  let sharedAt = 0;
  const listeners = new Set<() => void>();

  const share = (state: T) => {
    shared = state;
    sharedAt = Date.now();
    for (const listener of listeners) listener();
  };

  /**
   * The red dot's words for an administrator outside a game ([enabled]), or
   * null. The header [reads] (its first read a few seconds after the page opens,
   * behind the page's own); the Admin page only listens.
   */
  const useAlert = (enabled: boolean, reads = false): string | null => {
    const [, redraw] = useState(0);
    useEffect(() => {
      if (!enabled) return;
      const listener = () => redraw((n) => n + 1);
      listeners.add(listener);
      const look = () => {
        if (document.hidden || Date.now() - sharedAt < READ_MS) return;
        sharedAt = Date.now();
        void read().then((state) => state && share(state));
      };
      const first = reads ? window.setTimeout(look, FIRST_READ_MS) : 0;
      const timer = reads ? window.setInterval(look, 60_000) : 0;
      if (reads) document.addEventListener("visibilitychange", look);
      return () => {
        listeners.delete(listener);
        window.clearTimeout(first);
        window.clearInterval(timer);
        document.removeEventListener("visibilitychange", look);
      };
    }, [enabled, reads]);
    return enabled ? words(shared) : null;
  };

  return { share, useAlert };
}
