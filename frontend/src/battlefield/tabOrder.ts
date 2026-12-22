// Spec 0258 item 1 (Phase 12 Decision 125, Canvas 57 S1 A) -- Tab on the
// board goes in screen order: row by row, top to bottom, left to right. The
// cards stay in the page in the order they came (spec 0256 item 18: a card
// moved in the page would lose its hover and the keyboard's focus), so the
// Tab key between cards is steered here; the plate column and the act button
// come first, as the page has them.

import { useEffect, type RefObject } from "react";

interface Placed {
  top: number;
  bottom: number;
  left: number;
}

/**
 * [boxes] in reading order: a row is every box whose middle is within the
 * first box's height, top to bottom; inside a row, left to right. Returns
 * the indexes of [boxes].
 */
export function screenOrder(boxes: readonly Placed[]): number[] {
  const left = boxes.map((_, i) => i).sort((a, b) => boxes[a]!.top - boxes[b]!.top);
  const out: number[] = [];
  while (left.length > 0) {
    const first = boxes[left[0]!]!;
    const row = left.filter((i) => {
      const b = boxes[i]!;
      return (b.top + b.bottom) / 2 < first.bottom;
    });
    row.sort((a, b) => boxes[a]!.left - boxes[b]!.left);
    out.push(...row);
    for (const i of row) left.splice(left.indexOf(i), 1);
  }
  return out;
}

const CARD = "button.bf-card:not([tabindex='-1']):not([disabled])";
const TABBABLE =
  "button:not([disabled]):not([tabindex='-1']), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])";

const shown = (el: Element) => el.getClientRects().length > 0;

/** The board's cards in screen order. */
function cardsOf(board: HTMLElement): HTMLElement[] {
  const cards = [...board.querySelectorAll<HTMLElement>(CARD)].filter(shown);
  const order = screenOrder(cards.map((c) => c.getBoundingClientRect()));
  return order.map((i) => cards[i]!);
}

/** The first tabbable outside [cards], after (or before, [back]) all of them in the page. */
function outside(cards: readonly HTMLElement[], back: boolean): HTMLElement | null {
  const all = [...document.querySelectorAll<HTMLElement>(TABBABLE)].filter(shown);
  const at = all.map((el, i) => (cards.includes(el) ? i : -1)).filter((i) => i >= 0);
  if (at.length === 0) return null;
  if (back) return all.slice(0, Math.min(...at)).reverse()[0] ?? null;
  return all.slice(Math.max(...at) + 1)[0] ?? null;
}

/** Steers the Tab key among [board]'s cards into screen order. */
export function useScreenTabOrder(board: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    let tabbing: "forward" | "back" | null = null;
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Tab" || event.ctrlKey || event.altKey || event.metaKey) return;
      const root = board.current;
      const at = document.activeElement as HTMLElement | null;
      tabbing = event.shiftKey ? "back" : "forward";
      if (!root || !at || !root.contains(at) || !at.matches(CARD)) return;
      const cards = cardsOf(root);
      const i = cards.indexOf(at);
      if (i < 0) return;
      const next = cards[i + (event.shiftKey ? -1 : 1)] ?? outside(cards, event.shiftKey);
      if (!next) return;
      event.preventDefault();
      next.focus();
    };
    const up = (event: KeyboardEvent) => {
      if (event.key === "Tab") tabbing = null;
    };
    // Tabbing in from outside the cards: the first (or, going back, the last) in screen order.
    const focus = (event: FocusEvent) => {
      const root = board.current;
      const to = event.target as HTMLElement | null;
      const from = event.relatedTarget as HTMLElement | null;
      if (!tabbing || !root || !to || !root.contains(to) || !to.matches(CARD)) return;
      if (from && root.contains(from) && from.matches(CARD)) return;
      const cards = cardsOf(root);
      const want = tabbing === "back" ? cards[cards.length - 1] : cards[0];
      if (want && want !== to) want.focus();
    };
    document.addEventListener("keydown", key);
    document.addEventListener("keyup", up);
    document.addEventListener("focusin", focus);
    return () => {
      document.removeEventListener("keydown", key);
      document.removeEventListener("keyup", up);
      document.removeEventListener("focusin", focus);
    };
  }, [board]);
}
