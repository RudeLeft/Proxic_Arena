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
import { useEffect, type RefObject } from "react";

type Holder = { el: HTMLElement; modal: boolean; n: number };
const holders = new Set<Holder>();
let made = 0;
let listening = false;

/** Where Tab is the browser's own, window or no window. */
const FREE = ".gs-chat";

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

/**
 * This window holds the keyboard while it is open (`active`). `modal`: a
 * close-up, which holds it before any other open window.
 */
export function useHoldsFocus(
  ref: RefObject<HTMLElement | null>,
  modal = false,
  active = true,
): void {
  useEffect(() => {
    const el = ref.current;
    if (!active || !el) return undefined;
    const holder: Holder = { el, modal, n: ++made };
    holders.add(holder);
    if (!listening) {
      listening = true;
      // Capture: before a focused card's own key handler sees the Tab.
      document.addEventListener("keydown", onTab, true);
    }
    return () => {
      holders.delete(holder);
    };
  }, [ref, modal, active]);
}
