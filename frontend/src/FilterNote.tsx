// Spec 0292 (Decision 169 Q6 A, Canvas 92) -- the note beside the Deck
// Builder's filters: pointing at a filter, or reaching it with the Tab key,
// shows what it does, at the column's right-hand edge. A press puts it away.
// What wears `noted(...)` has a note; the innermost one speaks.

import { useEffect, useRef, useState, type RefObject } from "react";

/** Resting on a filter this long shows its note, so moving across the column doesn't. */
const REST_MS = 350;

/** The note's attributes: its heading, and what it says. */
export const noted = (title: string, line: string) => ({
  "data-filter-note": title,
  "data-filter-note-line": line,
});

interface Shown {
  title: string;
  line: string;
  left: number;
  top: number;
}

export function FilterNote({ column }: { column: RefObject<HTMLElement | null> }) {
  const [shown, setShown] = useState<Shown | null>(null);
  const [lift, setLift] = useState(0);
  const box = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const scope = column.current;
    if (!scope) return;
    let timer = 0;
    let at: Element | null = null;
    const show = (el: Element) => {
      setLift(0);
      setShown({
        title: el.getAttribute("data-filter-note")!,
        line: el.getAttribute("data-filter-note-line")!,
        left: scope.getBoundingClientRect().right,
        top: el.getBoundingClientRect().top,
      });
    };
    const away = () => {
      window.clearTimeout(timer);
      setShown(null);
    };
    const over = (event: PointerEvent) => {
      const el = (event.target as Element).closest("[data-filter-note]");
      if (el === at || event.pointerType === "touch") return;
      at = el;
      away();
      if (el) timer = window.setTimeout(() => show(el), REST_MS);
    };
    const leave = () => {
      at = null;
      away();
    };
    const focus = (event: FocusEvent) => {
      const target = event.target as Element;
      const el = target.closest("[data-filter-note]");
      // A text box is focused by a click as well: there the pointer speaks.
      if (el && target.matches("button:focus-visible")) show(el);
    };
    const listeners = [
      ["pointerover", over],
      ["pointerleave", leave],
      ["pointerdown", away],
      ["keydown", away],
      ["focusin", focus],
      ["focusout", away],
    ] as [string, EventListener][];
    for (const [name, on] of listeners) scope.addEventListener(name, on);
    scope.addEventListener("scroll", away, true);
    return () => {
      window.clearTimeout(timer);
      for (const [name, on] of listeners) scope.removeEventListener(name, on);
      scope.removeEventListener("scroll", away, true);
    };
  }, [column]);
  // Near the page's foot it moves up, to be wholly in sight.
  useEffect(() => {
    if (shown && box.current)
      setLift(Math.max(0, box.current.getBoundingClientRect().bottom - window.innerHeight + 12));
  }, [shown]);
  if (!shown) return null;
  return (
    <div
      ref={box}
      className="pa-db-filter-note"
      style={{ left: shown.left + 12, top: shown.top - lift }}
    >
      <b>{shown.title}</b>
      {shown.line}
    </div>
  );
}
