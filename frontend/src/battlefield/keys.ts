// Spec 0170, Standard 1 item 7 (Decision 22) -- one key, one owner. Escape
// and Space each go to ONE piece: the open one that comes first in the
// order layers.ts states (ESCAPE_ORDER: close-up, game menu, plate pop-out,
// action pop-up, cancel a target or payment, unselect attackers; SPACE_ORDER:
// "resolve now", then Peek, and typing in the chat before either). One
// document-level listener decides; the pieces register what they own instead
// of each listening for the key (the inventory's F-LAY-12: one press closed
// the status list AND cancelled the spell).
import { useEffect, useRef } from "react";

/** The keys with one owner each (spec 0170; Enter since spec 0176). */
export type OwnedKey = "Escape" | "Space" | "Enter";

type Owner = {
  rank: number;
  handle: (event: KeyboardEvent) => void;
  /** Whether this owner wants THIS press (a focused button keeps its own Space). */
  when: (event: KeyboardEvent) => boolean;
};
const owners = new Map<string, Set<Owner>>();
let listening = false;

/** A text field, the chat box: the key is the browser's (typing). */
export function typing(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement && !!target.closest("input, textarea, select, [contenteditable]")
  );
}

function keyOf(event: KeyboardEvent): string | null {
  if (event.key === "Escape") return "Escape";
  // Spec 0176 (Decision 41) -- Enter presses a window's gold button.
  if (event.key === "Enter") return "Enter";
  if (event.code === "Space" || event.key === " ") return "Space";
  return null;
}

function decide(event: KeyboardEvent) {
  const key = keyOf(event);
  if (!key || event.defaultPrevented || typing(event.target)) return;
  const open = owners.get(key);
  if (!open || open.size === 0) return;
  let first: Owner | null = null;
  for (const owner of open)
    if ((!first || owner.rank < first.rank) && owner.when(event)) first = owner;
  if (!first) return;
  // The one owner acts; nothing else listening for the key may (preventDefault
  // is what the remaining document listeners check).
  event.preventDefault();
  first.handle(event);
}

function listen(doc: Document) {
  if (listening) return;
  listening = true;
  // At the bubble phase, so a piece's own key handler (a report picture's
  // Enter or Space, which calls preventDefault) has had the key first.
  doc.addEventListener("keydown", decide);
}

/** For tests: forget every owner and the listener. */
export function resetKeyOwners(
  doc: Document | null = typeof document === "undefined" ? null : document,
) {
  owners.clear();
  if (listening && doc) doc.removeEventListener("keydown", decide);
  listening = false;
}

/** The ranks registered for a key right now, lowest first (tests and the dev note). */
export function keyOwners(key: OwnedKey): number[] {
  return [...(owners.get(key) ?? [])].map((o) => o.rank).sort((a, b) => a - b);
}

/**
 * While `active`, this piece owns [key] at [rank] (lower wins). The handler
 * is the latest render's.
 */
export function useKeyOwner(
  key: OwnedKey,
  rank: number,
  active: boolean,
  handle: (event: KeyboardEvent) => void,
  when: (event: KeyboardEvent) => boolean = () => true,
): void {
  const latest = useRef({ handle, when });
  latest.current = { handle, when };
  useEffect(() => {
    if (!active) return undefined;
    listen(document);
    const owner: Owner = {
      rank,
      handle: (event) => latest.current.handle(event),
      when: (event) => latest.current.when(event),
    };
    const set = owners.get(key) ?? new Set<Owner>();
    owners.set(key, set);
    set.add(owner);
    return () => {
      set.delete(owner);
    };
  }, [key, rank, active]);
}

/**
 * Spec 0171 (Standard 2, the white ring) -- how focus last moved: the Tab key
 * ("key") or the pointer ("pointer"), on <html data-focus-by>. A typing box
 * counts as focus-visible on a click too; the sheet shows its ring only after
 * the Tab key. Listens for Tab and pointer presses only: Escape and Space stay
 * with their owners above.
 */
export function useFocusBy(): void {
  useEffect(() => {
    const root = document.documentElement;
    const key = (event: KeyboardEvent) => {
      if (event.key === "Tab") root.dataset.focusBy = "key";
    };
    const pointer = () => {
      root.dataset.focusBy = "pointer";
    };
    document.addEventListener("keydown", key, true);
    document.addEventListener("pointerdown", pointer, true);
    return () => {
      document.removeEventListener("keydown", key, true);
      document.removeEventListener("pointerdown", pointer, true);
      delete root.dataset.focusBy;
    };
  }, []);
}
