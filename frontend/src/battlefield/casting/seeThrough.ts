// The big card goes see-through over what a player must click.

import { useEffect, useRef, useState } from "react";
import { focusByKey } from "../sigils/ControlNote";

/**
 * Something to click for the question being asked (Board marks it, a stack
 * card the question lets you choose included).
 * The owner's choice: only that. With every stack card, choosable or not,
 * crossing the stack column under the card would fade it for nothing.
 */
const CHOOSABLE = '[data-choosable="true"]';

/**
 * The owner's choice: pointing over the stack
 * fades nothing: a stack card, choosable or not, never makes the big card
 * see-through (the card waits beside the stack instead of over it).
 */
const NEVER_SEE_THROUGH = '[data-zone="stack"]';

/** What, under the pointer or the focus, makes the card see-through. */
function seeThroughOf(target: Element | null): Element | null {
  const hit = target?.closest(CHOOSABLE) ?? null;
  return hit && !hit.closest(NEVER_SEE_THROUGH) ? hit : null;
}

function inside(r: DOMRect, x: number, y: number): boolean {
  return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
}

function overlap(a: DOMRect, b: DOMRect): boolean {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

/**
 * Whether the card is see-through now: the pointer is
 * inside it and on something to click for the question (the card itself
 * takes no pointer, so what is under the pointer is what it covers), or
 * the keyboard's focus is on such a thing under it. Read again for each
 * new question ([asking]), from where the pointer last was, so a question
 * that arrives with the pointer already on its Elf fades the card too.
 */
export function useSeeThrough(
  ref: { current: HTMLElement | null },
  enabled: boolean,
  asking: number | null,
): boolean {
  const [pointed, setPointed] = useState(false);
  const [focused, setFocused] = useState(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => {
    if (!enabled) {
      setPointed(false);
      setFocused(false);
      return undefined;
    }
    const covers = (target: Element | null, x: number, y: number) => {
      const el = ref.current;
      if (!el || !seeThroughOf(target) || el.contains(target)) return false;
      return inside(el.getBoundingClientRect(), x, y);
    };
    const move = (event: PointerEvent) => {
      last.current = { x: event.clientX, y: event.clientY };
      setPointed(covers(event.target as Element | null, event.clientX, event.clientY));
    };
    const leave = () => {
      last.current = null;
      setPointed(false);
    };
    const focusIn = (event: FocusEvent) => {
      const el = ref.current;
      const target = seeThroughOf(event.target as Element | null);
      setFocused(
        !!el &&
          !!target &&
          !el.contains(target) &&
          // A click focuses a card too; the pointer says for itself.
          focusByKey(event.target as HTMLElement) &&
          overlap(el.getBoundingClientRect(), target.getBoundingClientRect()),
      );
    };
    const focusOut = () => setFocused(false);
    document.addEventListener("pointermove", move, { passive: true });
    document.documentElement.addEventListener("pointerleave", leave);
    document.addEventListener("focusin", focusIn);
    document.addEventListener("focusout", focusOut);
    return () => {
      document.removeEventListener("pointermove", move);
      document.documentElement.removeEventListener("pointerleave", leave);
      document.removeEventListener("focusin", focusIn);
      document.removeEventListener("focusout", focusOut);
    };
  }, [enabled, ref]);
  // Each new question: what is clickable may have changed under a pointer
  // that has not moved.
  useEffect(() => {
    const at = last.current;
    if (!enabled || !at || typeof document.elementFromPoint !== "function") return;
    const el = ref.current;
    const target = document.elementFromPoint(at.x, at.y);
    const now =
      !!el &&
      !!seeThroughOf(target) &&
      !el.contains(target) &&
      inside(el.getBoundingClientRect(), at.x, at.y);
    setPointed(now);
  }, [enabled, ref, asking]);
  return enabled && (pointed || focused);
}
