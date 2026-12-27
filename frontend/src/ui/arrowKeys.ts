// The arrow keys in a row of tabs, a set of choices or a menu -- spec 0240.
//
// On the box around the buttons: `onKeyDown={arrowKeys("across")}`. A tab or
// a choice is chosen as the focus reaches it, as a click does; a menu's
// buttons (`arrowKeys("down", false)`) are only focused.

import type { KeyboardEvent } from "react";

/** "across" Left and Right, "down" Up and Down, "both" all four; Home and End in each. */
export function arrowKeys(way: "across" | "down" | "both", choose = true) {
  return (event: KeyboardEvent<HTMLElement>) => {
    const items = [...event.currentTarget.querySelectorAll<HTMLButtonElement>("button")].filter(
      (item) => !item.disabled,
    );
    // Its own document's: the game chat can stand in a window of its own (spec 0239).
    const from = items.indexOf(
      event.currentTarget.ownerDocument.activeElement as HTMLButtonElement,
    );
    if (from < 0) return;
    const key = event.key;
    const next =
      (way !== "down" && key === "ArrowRight") || (way !== "across" && key === "ArrowDown")
        ? (from + 1) % items.length
        : (way !== "down" && key === "ArrowLeft") || (way !== "across" && key === "ArrowUp")
          ? (from - 1 + items.length) % items.length
          : key === "Home"
            ? 0
            : key === "End"
              ? items.length - 1
              : null;
    if (next === null) return;
    event.preventDefault();
    const item = items[next]!;
    item.focus();
    if (choose && next !== from) item.click();
  };
}
