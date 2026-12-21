// Spec 0222 (Phase 12 Decision 95 S9, finding F-LAY-12) -- with a window
// open, the keyboard stays inside it: Tab and Shift+Tab go round the open
// window's own buttons and fields, and never reach the cards behind it. Only
// Tab is held. The pointer still reaches the table (a target is chosen by
// clicking its card), so the table is not made inert. Escape, Space and Enter
// keep their one owner each (keys.ts, spec 0170).
//
// The window that holds the keyboard is the newest open one, a close-up
// (modal) before any other. Typing in the chat keeps its own Tab: the chat is
// on top of every window (spec 0170, Standard 1).
//
// Spec 0238 (Phase 12 Decision 103, deep dive 3 B5) -- and an opening window
// takes the keyboard, a closing one gives it back to what had it. The window
// itself is focused, not its first button: a focused button would keep its
// own Enter and Space, and those stay the gold button's and Peek's (keys.ts).
// Typing (the chat, a search field) is never interrupted.
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { typing } from "./keys";

type Holder = {
  el: HTMLElement;
  modal: boolean;
  n: number;
  /** The pointer pressed something in it (so its focus is the pointer's, not ours). */
  touched: boolean;
};
const holders = new Set<Holder>();
let made = 0;
let listening = false;

/** Where Tab is the browser's own, window or no window. */
const FREE = ".gs-chat, .gs-chat-button";

/** The element Tab goes round inside, in their order on the page. */
export function tabbables(root: HTMLElement): HTMLElement[] {
  // What Tab can reach inside a window.
  const found: NodeListOf<HTMLElement> = root.querySelectorAll(
    'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
  );
  return [...found].filter((el) => el.tabIndex >= 0 && !el.closest("[hidden], [inert]"));
}

/** The open window holding the keyboard: the newest close-up, else the newest window. */
export function holdingWindow(): HTMLElement | null {
  let best: Holder | null = null;
  for (const h of holders) {
    if (!h.el.isConnected) continue;
    if (!best || (h.modal && !best.modal) || (h.modal === best.modal && h.n > best.n)) best = h;
  }
  return best?.el ?? null;
}

function onTab(event: KeyboardEvent) {
  if (event.key !== "Tab" || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.defaultPrevented) return;
  const win = holdingWindow();
  if (!win) return;
  const at = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  if (at && !win.contains(at) && at.closest(FREE)) return;
  const list = tabbables(win);
  event.preventDefault();
  if (list.length === 0) {
    // Nothing to press in it: the window itself holds the keyboard.
    if (!win.hasAttribute("tabindex")) win.setAttribute("tabindex", "-1");
    win.focus();
    return;
  }
  const i = at ? list.indexOf(at) : -1;
  const next =
    i < 0
      ? event.shiftKey
        ? list[list.length - 1]!
        : list[0]!
      : list[(i + (event.shiftKey ? list.length - 1 : 1)) % list.length]!;
  next.focus();
}

/** What had the keyboard before each window (kept for one closed by the next). */
const hadIt = new WeakMap<HTMLElement, HTMLElement | null>();
/** Every window that has held the keyboard. */
const isWindow = (el: HTMLElement) => hadIt.has(el);

/** The focused element, or null when nothing on the page is. */
function focused(): HTMLElement | null {
  const at = document.activeElement;
  return at instanceof HTMLElement && at !== document.body ? at : null;
}

/** The keyboard into [win], unless the player is typing, or in the chat, or already in it. */
function take(win: HTMLElement): void {
  const at = focused();
  if (at && (win.contains(at) || typing(at) || at.closest(FREE))) return;
  // Spec 0251 -- cards that scroll take it, so the arrows and Page Down scroll them at once.
  const to = win.querySelector<HTMLElement>("[data-scrolls]") ?? win;
  if (!to.hasAttribute("tabindex")) to.setAttribute("tabindex", "-1");
  to.focus({ preventScroll: true });
}

/**
 * What [win] gives the keyboard back to: what had it before, or, where that
 * was in a window closed since, what had it before that one.
 */
function backTo(win: HTMLElement): HTMLElement | null {
  let el = hadIt.get(win) ?? null;
  for (let hops = 0; el && !el.isConnected && hops < 20; hops++) {
    let up: HTMLElement | null = el;
    while (up && !isWindow(up)) up = up.parentElement;
    el = up ? (hadIt.get(up) ?? null) : null;
  }
  return el?.isConnected ? el : null;
}

/** A press inside an open window: from here its focus is the player's own. */
function onPress(event: PointerEvent) {
  for (const h of holders) if (h.el.contains(event.target as Node)) h.touched = true;
}

/**
 * This window holds the keyboard while it is open (`active`). `modal`: a
 * close-up, which holds it before any other open window. Spec 0238: it takes
 * the keyboard as it opens and gives it back as it closes.
 */
export function useHoldsFocus(
  ref: RefObject<HTMLElement | null>,
  modal = false,
  active = true,
): void {
  // What has the keyboard as the window is drawn, before a field of its own takes it.
  const [before] = useState(() => (typeof document === "undefined" ? null : focused()));
  const opened = useRef(false);
  // Whether it had the keyboard as it closed: read before its element goes.
  const holds = useRef(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!active || !el) return undefined;
    holds.current = false;
    return () => {
      holds.current = el.contains(document.activeElement);
    };
  }, [ref, active]);
  useEffect(() => {
    const el = ref.current;
    if (!active || !el) return undefined;
    const at = opened.current ? focused() : before;
    opened.current = true;
    hadIt.set(el, at && el.contains(at) ? null : at);
    const holder: Holder = { el, modal, n: ++made, touched: false };
    holders.add(holder);
    if (!listening) {
      listening = true;
      // Capture: before a focused card's own key handler sees the Tab.
      document.addEventListener("keydown", onTab, true);
      document.addEventListener("pointerdown", onPress, true);
    }
    // Under an open close-up it waits its turn (it is given the keyboard back later).
    if (holdingWindow() === el) take(el);
    return () => {
      holders.delete(holder);
      if (!holds.current) return; // the player had moved on: their place is theirs
      // Closed with the pointer: the keyboard was left on nothing, as ever
      // (else Space would press the button clicked before the window).
      const pointer = document.documentElement.dataset["focusBy"] === "pointer";
      if (pointer && holder.touched) return;
      const back = backTo(el);
      const open = holdingWindow();
      if (open && !open.contains(back)) take(open);
      else back?.focus({ preventScroll: true });
    };
  }, [ref, modal, active, before]);
}
