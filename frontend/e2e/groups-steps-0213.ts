// Spec 0213 (Phase 12 Decision 87) -- the shots recipes' own steps in the real game
// (groups-driver.ts loads this by name for PROXIC_GROUP_BATCH=0213; recipes in
// scripts/phase12/recipes/groups-0213.json, deck protocol/fixtures/groups-0213). Local shots
// only: no Lab half (the marks' machine proof is Lasting0213Test and fixes0213.test.tsx).
//
//   point    [seat]'s page points at the first [selector] (a mark) with the mouse, waits
//            for its note, and takes the shot [moment] with the note open.
//   inspect  [seat]'s page right-clicks the table card [name] (its close-up), takes the
//            shot [moment], and closes it with Escape.
//
// And Batch 3's steps (playFirst, expect...), which the recipes share.

import { expect } from "@playwright/test";
import { shoot, type Step, type StepHandler } from "./groups-driver";
import { STEPS as BATCH_3 } from "./groups-steps-3";

type OwnStep = Step & { selector?: string; moment?: string; name?: string };

const point: StepHandler = async (ctx, step) => {
  const s = step as OwnStep;
  const seat = s.seat ?? 1;
  const page = ctx.pages[seat];
  const mark = page.locator(s.selector ?? "").first();
  await expect(mark, `${s.selector} on seat ${seat}'s page`).toBeVisible({ timeout: 30_000 });
  await mark.hover();
  await page
    .locator(".bf-sigil-note, .gs-plate-note, [data-skip-note], [role=tooltip]")
    .first()
    .waitFor({ timeout: 5_000 })
    .catch(() => undefined);
  ctx.shots.push(await shoot(page, ctx.recipe, s.moment ?? "pointed", seat, "live"));
  await page.mouse.move(2, 2);
  return true;
};

const inspect: StepHandler = async (ctx, step) => {
  const s = step as OwnStep;
  const seat = s.seat ?? 1;
  const page = ctx.pages[seat];
  const card = page
    .locator('.bf-cards button.bf-card:not([data-zone$=":hand"]):not([data-zone="stack"])')
    .filter({ hasText: s.name ?? "" })
    .first();
  await expect(card).toBeVisible({ timeout: 30_000 });
  await card.click({ button: "right" });
  await page.locator(".gs-cu-title").first().waitFor({ timeout: 10_000 });
  ctx.shots.push(await shoot(page, ctx.recipe, s.moment ?? "closeup", seat, "live"));
  await page.keyboard.press("Escape");
  return true;
};

export const STEPS: Record<string, StepHandler> = { ...BATCH_3, point, inspect };
