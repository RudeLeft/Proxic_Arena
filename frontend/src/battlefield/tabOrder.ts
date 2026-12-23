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

/**
 * Spec 0267 (A-02, A-04, A-05) -- the share of [card] that shows: a stack
 * strip from its top to the card in front of it (its slot's `--stack-band`),
 * 1 for any other card.
 */
export function bandOf(card: Element): number {
  const slot = card.closest<HTMLElement>(".bf-stack-slot");
  const band = Number(slot?.style.getPropertyValue("--stack-band") || 1);
  return band > 0 ? Math.min(1, band) : 1;
}

/** Spec 0267 -- the part of [card] that shows, as a box on the screen. */
function shownBox(card: Element): Placed {
  const r = card.getBoundingClientRect();
  return { left: r.left, top: r.top, bottom: r.top + (r.bottom - r.top) * bandOf(card) };
}

const STRIP = ".bf-stack-card";

const CARD = "button.bf-card:not([tabindex='-1']):not([disabled])";
const TABBABLE =
  "button:not([disabled]):not([tabindex='-1']), a[href], input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])";

/** Drawn and in sight: a stack strip rolled out of sight is hidden, so no stop (spec 0267, A-05). */
const shown = (el: Element) =>
  el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden";

/**
 * The board's stops in screen order: its cards, each followed by its own
 * controls -- whatever sits in the page between it and the next card (an
 * Aura's or Equipment's tab), or a control naming it (`data-split`: "Change
 * split" on its attacker). What comes after the last card stays outside.
 * Spec 0262 (A-01).
 */
function stopsOf(board: HTMLElement): HTMLElement[] {
  const all = [...board.querySelectorAll<HTMLElement>(TABBABLE)].filter(shown);
  const cards = all.filter((el) => el.matches(CARD));
  const own = new Map<HTMLElement, HTMLElement[]>(cards.map((c) => [c, []]));
  let host: HTMLElement | null = null;
  let waiting: HTMLElement[] = [];
  for (const el of all) {
    const named = el.dataset.split
      ? cards.find((c) => c.dataset.objectId === el.dataset.split)
      : undefined;
    if (own.has(el)) {
      if (host) own.get(host)!.push(...waiting);
      host = el;
      waiting = [];
    } else if (named) own.get(named)!.push(el);
    else if (host) waiting.push(el);
  }
  // Spec 0267 (A-05) -- the stack's strips are one run, top to bottom, read
  // where its top strip stands; each card by the part of it that shows.
  const boxes = cards.map(shownBox);
  const strips = cards
    .map((_, i) => i)
    .filter((i) => cards[i]!.matches(STRIP))
    .sort((a, b) => boxes[a]!.top - boxes[b]!.top);
  const rest = cards.map((_, i) => i).filter((i) => !strips.includes(i));
  const read = strips.length > 0 ? [...rest, strips[0]!] : rest;
  const order = screenOrder(read.map((i) => boxes[i]!)).flatMap((at) =>
    read[at] === strips[0] ? strips : [read[at]!],
  );
  return order.flatMap((i) => [cards[i]!, ...own.get(cards[i]!)!]);
}

/** The first tabbable outside [stops], after (or before, [back]) all of them in the page. */
function outside(stops: readonly HTMLElement[], back: boolean): HTMLElement | null {
  const all = [...document.querySelectorAll<HTMLElement>(TABBABLE)].filter(shown);
  const at = all.map((el, i) => (stops.includes(el) ? i : -1)).filter((i) => i >= 0);
  if (at.length === 0) return null;
  if (back) return all.slice(0, Math.min(...at)).reverse()[0] ?? null;
  return all.slice(Math.max(...at) + 1)[0] ?? null;
}

/**
 * Steers the Tab key among [board]'s stops into screen order. Focus that
 * arrives from outside is steered only when it is this Tab's own move: the
 * page's record says the keyboard moved it (`useFocusBy`, `<html
 * data-focus-by>`, reset by any pointer) and the Tab key went down in this
 * same turn of the page (cleared on the next), so a lost key-up cannot leave
 * it stuck (C-01) and a focus the code gives later is not moved.
 */
export function useScreenTabOrder(board: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    let back = false;
    let tabbing = false;
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Tab" || event.ctrlKey || event.altKey || event.metaKey) return;
      back = event.shiftKey;
      tabbing = true;
      setTimeout(() => {
        tabbing = false;
      });
      const root = board.current;
      const at = document.activeElement as HTMLElement | null;
      if (!root || !at || !root.contains(at)) return;
      const stops = stopsOf(root);
      const i = stops.indexOf(at);
      if (i < 0) return;
      const next = stops[i + (back ? -1 : 1)] ?? outside(stops, back);
      if (!next) return;
      event.preventDefault();
      next.focus();
    };
    // Tabbing in from outside the board's stops: the first (or, going back, the last).
    const focus = (event: FocusEvent) => {
      const root = board.current;
      const to = event.target as HTMLElement | null;
      const from = event.relatedTarget as HTMLElement | null;
      if (!tabbing || document.documentElement.dataset.focusBy !== "key") return;
      if (!root || !to || !from || !root.contains(to)) return;
      const stops = stopsOf(root);
      if (!stops.includes(to) || stops.includes(from)) return;
      const want = back ? stops[stops.length - 1] : stops[0];
      if (want && want !== to) want.focus();
    };
    document.addEventListener("keydown", key);
    document.addEventListener("focusin", focus);
    return () => {
      document.removeEventListener("keydown", key);
      document.removeEventListener("focusin", focus);
    };
  }, [board]);
}
