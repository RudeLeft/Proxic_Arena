// Spec 0238 (Phase 12 Decision 103, AGENTS UI-018): with the player's
// reduced-motion setting on, nothing on the game screen moves.
//
// ci/look/check-motion.mjs reads the sheets and the code; this is the same rule in
// a real browser, on the developer board (its changes clicked through) and on
// the catalog with every piece drawn. The same pages with motion on are the
// control: they must move, or the recorder is blind.

import { expect, test, type Page } from "@playwright/test";
import { signIn } from "./helpers";

/** Kept while motion is off, each with its reason. Never grows without one. */
const KEPT: readonly (readonly [RegExp, string])[] = [
  [/^gs-coin-drain \.gs-coin-ring /, "a clock: the seconds left on the button"],
];

/** Every animation and transition that really changes a place, size or turn. */
const recorder = () => {
  const moved: Record<string, number> = {};
  (window as unknown as { __moved: typeof moved }).__moved = moved;
  const seen = new WeakSet<Animation>();
  const MOVES =
    /^(transform|translate|rotate|scale|left|right|top|bottom|inset\w*|width|height|margin\w*|strokeDashoffset|offsetDistance|cx|cy|r|x|y|d|backgroundPosition\w*)$/;
  const look = () => {
    for (const a of document.getAnimations()) {
      if (seen.has(a)) continue;
      seen.add(a);
      const effect = a.effect as KeyframeEffect | null;
      const target = effect?.target;
      const duration = Number(effect?.getComputedTiming().activeDuration ?? 0);
      if (!effect || !target || duration < 1) continue;
      const frames = effect.getKeyframes();
      const props = [...new Set(frames.flatMap((f) => Object.keys(f)))].filter(
        (k) => MOVES.test(k) && new Set(frames.map((f) => String(f[k] ?? ""))).size > 1,
      );
      if (props.length === 0) continue;
      const how =
        (a as CSSAnimation).animationName ?? (a as CSSTransition).transitionProperty ?? "code";
      const name = `${how} .${(target.getAttribute("class") ?? "").split(" ").slice(0, 3).join(".")}${
        effect.pseudoElement ?? ""
      } {${props.join(",")}}`;
      moved[name] = (moved[name] ?? 0) + 1;
    }
    requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
};
const moved = (page: Page) =>
  page.evaluate(() => Object.keys((window as unknown as { __moved: object }).__moved).sort());
const notKept = (names: string[]) => names.filter((n) => !KEPT.some(([re]) => re.test(n)));

test.describe("spec 0238: reduced motion, nothing moves", () => {
  test.setTimeout(240_000);
  test.use({ viewport: { width: 1920, height: 1080 } });

  for (const reducedMotion of ["no-preference", "reduce"] as const) {
    const still = reducedMotion === "reduce";
    const check = (names: string[]) => {
      if (still) expect(notKept(names)).toEqual([]);
      else expect(names.length).toBeGreaterThan(0);
    };

    for (const query of ["script=combat&clock=1", "scenario=tokens&clock=1", "permanents=30"]) {
      test(`the board, ${query}, ${reducedMotion}`, async ({ page }) => {
        await page.emulateMedia({ reducedMotion });
        await signIn(page);
        await page.addInitScript(recorder);
        await page.goto(`/dev/board?${query}`);
        await page.locator(".bf-board").waitFor();
        const next = page.getByRole("button", { name: "Next change" });
        for (let i = 0; i < 10; i++) {
          await next.click();
          await page.waitForTimeout(900); // the change plays
        }
        check(await moved(page));
      });
    }

    test(`the catalog, every piece, ${reducedMotion}`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion });
      await signIn(page);
      await page.addInitScript(recorder);
      await page.goto("/dev/catalog?all=1");
      await expect(page.locator(".ct-label")).toContainText("Not a game");
      await expect(page.locator("[data-family]").last()).toBeAttached();
      await page.waitForTimeout(6_000); // what plays once has played, what loops has begun
      check(await moved(page));
    });
  }
});
