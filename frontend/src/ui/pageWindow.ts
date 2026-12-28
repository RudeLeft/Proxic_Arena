// A page window and the keyboard -- spec 0240, as spec 0231 did for the
// game's windows (which have their own shell, battlefield/windows/GameWindow.tsx).
//
// While a window is open: the focus goes into it, Tab stays in it, Escape
// closes it wherever the focus is, and when it closes the focus goes back to
// what opened it. A window that takes another's place (the invitation's link
// after the invitation) gives the focus back to what opened the first.

import { useEffect, useRef, type RefObject } from "react";

const STOPS =
  'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

const open: { box: RefObject<HTMLElement | null>; opener: Element | null }[] = [];

/** [first]: what takes the focus (else the window's first control, unless something in it has it). */
export function usePageWindow(
  box: RefObject<HTMLElement | null>,
  onClose: (() => void) | undefined,
  first?: RefObject<HTMLElement | null>,
): void {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const me = {
      box,
      opener: open.length > 0 ? open[open.length - 1]!.opener : document.activeElement,
    };
    // `autoFocus` inside the window ran before this: what had the focus then is gone.
    if (box.current?.contains(me.opener)) me.opener = null;
    open.push(me);
    const stops = () => [...(box.current?.querySelectorAll<HTMLElement>(STOPS) ?? [])];
    if (!box.current?.contains(document.activeElement))
      (first?.current ?? stops()[0] ?? box.current)?.focus({ preventScroll: true });

    const onKey = (event: KeyboardEvent) => {
      if (open[open.length - 1] !== me) return;
      if (event.key === "Escape") {
        close.current?.();
        return;
      }
      if (event.key !== "Tab") return;
      const all = stops();
      const start = all[0];
      const end = all[all.length - 1];
      const at = document.activeElement;
      if (!start || !end) {
        event.preventDefault();
        return;
      }
      if (!box.current?.contains(at)) {
        event.preventDefault();
        (event.shiftKey ? end : start).focus();
      } else if (event.shiftKey && (at === start || at === box.current)) {
        event.preventDefault();
        end.focus();
      } else if (!event.shiftKey && at === end) {
        event.preventDefault();
        start.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      open.splice(open.indexOf(me), 1);
      // Only a focus that went with the window: never take it from what has it now.
      const at = document.activeElement;
      if ((at === null || at === document.body) && me.opener instanceof HTMLElement)
        me.opener.focus({ preventScroll: true });
    };
  }, [box, first]);
}
