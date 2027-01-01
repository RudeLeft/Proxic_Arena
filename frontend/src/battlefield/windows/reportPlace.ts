// Where the reports column lies now: a question opens clear of it.

import { useLayoutEffect, useSyncExternalStore, type RefObject } from "react";
import type { Rect } from "../board/layoutTypes";

let now: Rect | null = null;
const heard = new Set<() => void>();

function put(next: Rect | null): void {
  if (JSON.stringify(next) === JSON.stringify(now)) return;
  now = next;
  heard.forEach((tell) => tell());
}

/** The column tells its place while it is open. */
export function useTellsReportPlace(column: RefObject<HTMLElement | null>): void {
  // Every render on purpose: its rows change its height. Tells only a changed place.
  useLayoutEffect(() => {
    const el = column.current;
    if (el && el.offsetHeight > 0)
      put({ x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight });
  });
  useLayoutEffect(() => () => put(null), []);
}

const listen = (tell: () => void) => {
  heard.add(tell);
  return () => void heard.delete(tell);
};

export function useReportPlace(): Rect | null {
  return useSyncExternalStore(listen, () => now);
}
