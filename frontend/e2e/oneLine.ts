// Spec 0157 (owner, 2026-12-06): every button label stays on ONE line --
// JOIN ROOM VOICE CHAT, JOIN LOBBY VOICE CHAT, OPEN HALL OF CHAMPIONS.
//
// Measured, not assumed: the label's text boxes all sit on one line, the
// label is not cut off, and it does not leave the row it sits in. Then the
// same again with the label made 20% wider (CI's Linux has no Segoe UI and
// draws wider: docs say leave about 20% spare), to show the room is there.

import { expect, type Locator } from "@playwright/test";

export interface LineCheck {
  /** Distinct line tops of the label's text. */
  lines: number;
  /** The text is wider than its box (cut off or spilling). */
  clipped: boolean;
  /** The label left its row: it wrapped below what was beside it, or out of its panel. */
  moved: boolean;
}

/** [label] measured as drawn, then 20% wider; both must be one line, uncut and in place. */
export async function expectOneLine(label: Locator, spare = 0.2) {
  await expect(label).toBeVisible();
  const seen = await label.evaluate((el: HTMLElement, spare: number) => {
    const measure = (): LineCheck & { top: number } => {
      // The words only: a picture beside them (the voice dot) sits at its own height.
      const tops = new Set<number>();
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!node.textContent?.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        for (const r of range.getClientRects()) if (r.width > 0) tops.add(Math.round(r.top));
      }
      const box = el.getBoundingClientRect();
      const panel = (el.closest(".pa-panel") ?? document.body).getBoundingClientRect();
      return {
        lines: tops.size,
        clipped: el.scrollWidth > el.clientWidth + 1,
        moved: box.right > panel.right + 0.5 || box.left < panel.left - 0.5,
        top: Math.round(box.top),
      };
    };
    const now = measure();
    const was = el.style.paddingRight;
    const pad = parseFloat(getComputedStyle(el).paddingRight) || 0;
    el.style.paddingRight = `${pad + el.getBoundingClientRect().width * spare}px`;
    const wider = measure();
    el.style.paddingRight = was;
    return {
      now: { lines: now.lines, clipped: now.clipped, moved: now.moved },
      wider: {
        lines: wider.lines,
        clipped: wider.clipped,
        moved: wider.moved || Math.abs(wider.top - now.top) > 2,
      },
    };
  }, spare);
  const one: LineCheck = { lines: 1, clipped: false, moved: false };
  expect(seen).toEqual({ now: one, wider: one });
}
