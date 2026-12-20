// Spec 0242 (Phase 12 Decision 105 S1 A): and spec 0250: on a plate,
// the name and the line under it never cover another thing, leave the plate or
// are cut, for a plain and the fullest player, each connection word, and the
// same with Bigger text on.
//
// Read from the component catalog (`plate-name`), which draws the game's own
// rail: what is measured is the ink (the letters),
// not the boxes round it.

import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

test("the name, the counts and the connection words: nothing overlaps on a plate", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await signIn(page);
  await page.goto("/dev/catalog?all=1");
  const entry = page.locator('[data-entry="plate-name"]');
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
        ["picture", box(at(".gs-life-face"))],
      ];
      const there = lines.filter((x): x is [string, Box] => !!x[1]);
      const life = box(at(".gs-life"))!;
      const tiles = box(at(".gs-zones"))!;
      const edge = box(plate)!;
      const hit = (a: Box, b: Box) =>
        a.l < b.r - 0.5 && b.l < a.r - 0.5 && a.t < b.b - 0.5 && b.t < a.b - 0.5;
      const faults: string[] = [];
      there.forEach(([n, a], i) => {
        for (const [m, b] of there.slice(i + 1)) if (hit(a, b)) faults.push(`${n} over ${m}`);
        if (hit(a, life)) faults.push(`${n} under the life shield`);
        if (hit(a, tiles)) faults.push(`${n} over the tiles`);
        if (a.t < edge.t + 2) faults.push(`${n} over the plate's top edge`);
      });
      for (const q of [".gs-seat-name", ".gs-seat-away"]) {
        const el = at(q);
        if (el && el.scrollWidth > el.clientWidth + 0.5) faults.push(`${q} is cut`);
      }
      const words = `${name.textContent} ${[".gs-thisturn", ".gs-seat-away"]
        .map((q) => at(q)?.textContent ?? "")
        .join("|")}`;
      return { words, faults };
    }),
  );
  // The plain picture, then plain and fullest with no word, "Dropped" and "Away", then the
  // same with Bigger text.
  expect(cases).toHaveLength(13);
  expect(cases.filter((c) => c.faults.length > 0)).toEqual([]);
  expect(cases.filter((c) => c.words.startsWith("Wandermaster"))).toHaveLength(6);
});
