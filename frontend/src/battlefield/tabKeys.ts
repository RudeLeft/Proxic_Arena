import type { KeyboardEvent } from "react";

/**
 * Spec 0239 (Phase 12 Decision 103, G22) -- a row of tabs by the keyboard, as
 * every tab list works: the arrows go round it, Home and End to its ends, and
 * the tab reached is the one shown. For the tab list's onKeyDown.
 */
export function tabKeys(event: KeyboardEvent<HTMLElement>): void {
  const tabs = [...event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')];
  const at = tabs.indexOf(event.target as HTMLElement);
  if (at < 0) return;
  const to = {
    ArrowRight: (at + 1) % tabs.length,
    ArrowLeft: (at - 1 + tabs.length) % tabs.length,
    Home: 0,
    End: tabs.length - 1,
  }[event.key];
  if (to === undefined) return;
  event.preventDefault();
  event.stopPropagation();
  tabs[to]!.focus();
  tabs[to]!.click();
}
