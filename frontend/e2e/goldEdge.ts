import { expect, type Page } from "@playwright/test";

/**
 * Nothing drawn on the table touches its gold edge or a corner piece: every picture, word, frame
 * and window as the screen shows it, cut to what is seen. The two hands come in through the
 * edge's openings, and what fills the whole table (its light, a dimmed table) lies under them.
 */
export async function clearOfGoldEdge(page: Page, when: string): Promise<void> {
  const touching = await page.evaluate(() => {
    const edge = document.querySelector(".bf-gold-edge")!.getBoundingClientRect();
    const k = edge.height / 1080;
    const [rail, corner, air] = [11 * k, 26 * k, 6 * k];
    const hands = '.bf-gold-edge, [data-zone$="hand"], .bf-hand, .bf-opp-hand';
    const out: string[] = [];
    for (const el of document.querySelectorAll(".gs-screen *")) {
      if (
        el.closest(hands) ||
        !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })
      )
        continue;
      const s = getComputedStyle(el);
      const paints =
        el.tagName === "IMG" ||
        s.backgroundImage !== "none" ||
        s.backgroundColor !== "rgba(0, 0, 0, 0)" ||
        parseFloat(s.borderTopWidth) > 0 ||
        [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim() !== "");
      const r = el.getBoundingClientRect();
      if (!paints || r.width >= edge.width * 0.85 || r.height >= edge.height * 0.97) continue;
      let { left, top, right, bottom } = r;
      for (let p = el.parentElement; p && !p.matches(".gs-screen"); p = p.parentElement) {
        if (getComputedStyle(p).overflowX === "visible") continue;
        const c = p.getBoundingClientRect();
        left = Math.max(left, c.left);
        top = Math.max(top, c.top);
        right = Math.min(right, c.right);
        bottom = Math.min(bottom, c.bottom);
      }
      if (right - left < 2 || bottom - top < 2 || left >= edge.right) continue;
      const x = Math.min(left - edge.left, edge.right - right);
      const y = Math.min(top - edge.top, edge.bottom - bottom);
      if (Math.min(x, y) < rail + air || Math.max(x, y) < corner)
        out.push(
          `${String(el.className)} ${Math.round(x)} from the side, ${Math.round(y)} from the end`,
        );
    }
    return out;
  });
  expect(touching, when).toEqual([]);
}
