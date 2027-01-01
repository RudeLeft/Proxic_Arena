// The owner's choice: the space left and right of what a game window
// offers, measured on the page: each row of cards, answers, dice or colors
// inside its window (the cards of a pile, a scry row or a sticker sheet inside its box), and
// the footer's two ends. Passed whole to `evaluate`, so it uses nothing from
// outside itself.

import type { Page } from "@playwright/test";

export interface Margins {
  width: number;
  height: number;
  /** Each row, top to bottom: its space on the left, on the right. */
  rows: [number, number][];
  /** Peek's space on the left and the last button's on the right (null: no button). */
  foot: [number, number | null] | null;
}

export function marginsOf(win: Element): Margins {
  const words =
    ".gs-win-head, .gs-win-actions, .gs-peek-foot, .gs-win-filters, .gs-ztray-head, .gs-ztray-tabs, .gs-ztray-close";
  const boxes = ".gs-win-pile, .gs-win-row, .gs-sticker-sheet";
  const pieces = `button, .gs-win-row-slot, .gs-win-group, .gs-win-bigcard, .gs-dice-pick, ${boxes}`;
  const box = win.getBoundingClientRect();
  const rows: [number, number][] = [];
  const read = (root: Element) => {
    const frame = root.getBoundingClientRect();
    const found = [...root.querySelectorAll(pieces)].filter(
      (el) =>
        !el.closest(words) &&
        // The outermost piece only: a card's button, not the picture in it.
        el.parentElement!.closest(`${pieces}, [data-window]`) === (root === win ? win : root) &&
        el.getBoundingClientRect().width > 0,
    );
    const lines: { top: number; bottom: number; left: number; right: number }[] = [];
    for (const el of found) {
      const r = el.getBoundingClientRect();
      const middle = (r.top + r.bottom) / 2;
      const line = lines.find((l) => middle > l.top && middle < l.bottom);
      if (line) {
        line.left = Math.min(line.left, r.left);
        line.right = Math.max(line.right, r.right);
      } else lines.push({ top: r.top, bottom: r.bottom, left: r.left, right: r.right });
      if (el.matches(boxes)) read(el);
    }
    for (const l of lines) rows.push([l.left - frame.left, frame.right - l.right]);
  };
  read(win);
  const foot = win.querySelector(".gs-win-actions, .gs-peek-foot");
  const ends = foot && [...foot.querySelectorAll("button")].map((b) => b.getBoundingClientRect());
  return {
    width: box.width,
    height: box.height,
    rows,
    foot: ends?.length
      ? [
          ends[0]!.left - box.left,
          ends.length > 1 ? box.right - Math.max(...ends.slice(1).map((r) => r.right)) : null,
        ]
      : null,
  };
}

/** Every × on the page that is not 36 or 28, has its cross out of the middle, or is a window's and not 12 px in from its corner. */
export const crossesOff = (page: Page): Promise<string[]> =>
  page.locator(".pa-window-close:visible").evaluateAll((all) =>
    all.flatMap((x) => {
      const box = x.getBoundingClientRect();
      const cross = x.querySelector("path")!.getBoundingClientRect();
      const small = x.classList.contains("pa-window-close-small");
      const faults: string[] = [];
      const size = small ? 28 : 36;
      if (Math.abs(box.width - size) > 0.5 || Math.abs(box.height - size) > 0.5)
        faults.push(`${box.width} by ${box.height}`);
      const across = cross.x + cross.width / 2 - box.x - box.width / 2;
      const down = cross.y + cross.height / 2 - box.y - box.height / 2;
      if (Math.abs(across) > 0.5 || Math.abs(down) > 0.5)
        faults.push(`the cross is ${across} and ${down} out of the middle`);
      const frame = (x as HTMLElement).offsetParent as HTMLElement;
      if (!small && !x.classList.contains("pa-zoom-close")) {
        const of = frame.getBoundingClientRect();
        const right = of.right - frame.clientLeft - box.right;
        const top = box.y - of.y - frame.clientTop;
        if (Math.abs(right - 12) > 0.5 || Math.abs(top - 12) > 0.5)
          faults.push(`${right} and ${top} from the corner`);
      }
      return faults.map((fault) => `${frame.className}: ${fault}`);
    }),
  );
