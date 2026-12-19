// Spec 0242 (Phase 12 Decision 105 S1 A): on the plate of whoever holds the
// Champion's Belt, no line covers another, leaves the plate or is cut, in the
// canvas's twelve cases and the same twelve with Bigger text on.
//
// Read from the component catalog (`plate-belt`), which draws the game's own
// rail: what is measured is the ink (the letters, the Belt, the ring's circle),
// not the boxes round it.

import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

test("the Belt, the hand count and the pill: nothing overlaps on a plate", async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await signIn(page);
  await page.goto("/dev/catalog?all=1");
  const entry = page.locator('[data-entry="plate-belt"]');
  await entry.scrollIntoViewIfNeeded();
  await expect(entry.locator(".gs-seat-opponent").last()).toBeAttached();
  await page.evaluate(() => document.fonts.ready);
  const cases = await entry.evaluate((root) =>
    [...root.querySelectorAll<HTMLElement>(".gs-seat-opponent")].map((plate) => {
      const box = (el: Element | null) => {
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { l: r.left, t: r.top, r: r.right, b: r.bottom };
      };
      const ink = (el: Element | null) => {
        if (!el) return null;
        const range = document.createRange();
        range.selectNodeContents(el);
        const r = range.getBoundingClientRect();
        return { l: r.left, t: r.top, r: r.right, b: r.bottom };
      };
      type Box = NonNullable<ReturnType<typeof box>>;
      const at = (q: string) => plate.querySelector(q);
      const name = at(".gs-seat-name")!;
      const lines: [string, Box | null][] = [
        ["name", ink(name)],
        ["counts", ink(at(".gs-thisturn"))],
        ["pill", box(at(".gs-seat-away"))],
        ["hand", box(at(".gs-seat-hand"))],
        ["belt", box(at(".pa-belt-mark"))],
      ];
      const there = lines.filter((x): x is [string, Box] => !!x[1]);
      const life = box(at(".gs-life"))!;
      const tiles = box(at(".gs-zones"))!;
      const edge = box(plate)!;
      const ringBox = box(at(".gs-poison"));
      // The badge's ring: radius 17.5 and half its 3.2 stroke on a 40-wide box.
      const ring = ringBox && {
        x: (ringBox.l + ringBox.r) / 2,
        y: (ringBox.t + ringBox.b) / 2,
        r: ((ringBox.r - ringBox.l) * 19.1) / 40,
      };
      const hit = (a: Box, b: Box) =>
        a.l < b.r - 0.5 && b.l < a.r - 0.5 && a.t < b.b - 0.5 && b.t < a.b - 0.5;
      const faults: string[] = [];
      there.forEach(([n, a], i) => {
        for (const [m, b] of there.slice(i + 1)) if (hit(a, b)) faults.push(`${n} over ${m}`);
        if (hit(a, life)) faults.push(`${n} under the life shield`);
        if (hit(a, tiles)) faults.push(`${n} over the tiles`);
        if (a.t < edge.t + 2) faults.push(`${n} over the plate's top edge`);
        if (ring) {
          const dx = ring.x - Math.min(Math.max(ring.x, a.l), a.r);
          const dy = ring.y - Math.min(Math.max(ring.y, a.t), a.b);
          if (Math.hypot(dx, dy) < ring.r) faults.push(`${n} touches the poison ring`);
        }
      });
      for (const q of [".gs-seat-name", ".gs-seat-away"]) {
        const el = at(q);
        if (el && el.scrollWidth > el.clientWidth + 0.5) faults.push(`${q} is cut`);
      }
      const words = `${name.textContent} ${[".gs-thisturn", ".gs-seat-away", ".gs-seat-marks"]
        .map((q) => at(q)?.textContent ?? "")
        .join("|")}`;
      return { words, height: Math.round(edge.b - edge.t), faults };
    }),
  );
  // The plain picture, then the canvas's twelve, then the same with Bigger text.
  expect(cases).toHaveLength(25);
  expect(cases.filter((c) => c.faults.length > 0)).toEqual([]);
  expect(new Set(cases.map((c) => c.height)).size, "the plate never changes size").toBe(1);
  expect(cases.filter((c) => c.words.startsWith("Wandermaster"))).toHaveLength(12);
});
