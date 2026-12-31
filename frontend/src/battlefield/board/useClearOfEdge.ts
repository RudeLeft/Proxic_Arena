// A note or a list that opens over the table from the side column, a card or a button: once it
// is placed, slid just far enough to stand clear of the table's gold edge and its corner pieces
// (the owner's choice: nothing on the table touches them).

import { useLayoutEffect, type RefObject } from "react";
import { EDGE_CORNER, EDGE_ROOM } from "./sizes";
import { screenZoom } from "./uiScale";

interface Sides {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** How far [box] slides to stand clear of [table]'s edge: past the corner pieces from the sides. */
export function offTheEdge(box: Sides, table: Sides): { x: number; y: number } {
  const h = table.bottom - table.top;
  const side = (EDGE_CORNER + EDGE_ROOM / 10) * h;
  const end = EDGE_ROOM * h;
  // Not over the table at all, or no table drawn (a catalog stage).
  if (h <= 0 || box.left >= table.right || box.right <= table.left) return { x: 0, y: 0 };
  const slide = (from: number, to: number, least: number, most: number) =>
    from < least ? least - from : Math.min(0, most - to);
  return {
    x: slide(box.left, box.right, table.left + side, table.right - side),
    y: slide(box.top, box.bottom, table.top + end, table.bottom - end),
  };
}

export function useClearOfEdge(ref: RefObject<HTMLElement | null>): void {
  // After every drawing: what it says and where it opens from change its box.
  useLayoutEffect(() => {
    const el = ref.current;
    const table = el?.closest(".gs-screen")?.querySelector(".bf-gold-edge");
    if (!el || !table) return;
    el.style.translate = "";
    const { x, y } = offTheEdge(el.getBoundingClientRect(), table.getBoundingClientRect());
    const z = screenZoom(el);
    if (x !== 0 || y !== 0) el.style.translate = `${x / z}px ${y / z}px`;
  });
}
