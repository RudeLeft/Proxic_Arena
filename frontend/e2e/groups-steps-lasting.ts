// The owner's choice: the shots recipes' own steps in the real game
// (groups-driver.ts loads this by name for PROXIC_GROUP_BATCH=lasting; recipes in
// scripts/card-groups/recipes/groups-lasting.json, deck protocol/fixtures/groups-lasting). Local shots
// only: no Lab half (the marks' machine proof is LastingEffectsTest and lastingEffects.test.tsx).
//
//   point    [seat]'s page points at the first [selector] (a mark) with the mouse, waits
//            for its note, and takes the shot [moment] with the note open.
//   inspect  [seat]'s page right-clicks the table card [name] (its close-up), takes the
//            shot [moment], and closes it with Escape.
//
// And groups-steps-3.ts's steps (playFirst, expect...), which the recipes share.

import { expect } from "@playwright/test";
import { shoot, type Step, type StepHandler } from "./groups-driver";
import { tableCards } from "./match-helpers";
import { STEPS as BATCH_3 } from "./groups-steps-3";

type OwnStep = Step & { selector?: string; moment?: string; name?: string };

const point: StepHandler = async (ctx, step) => {
  const s = step as OwnStep;
  const seat = s.seat ?? 1;
  const page = ctx.pages[seat];
  const mark = page.locator(s.selector ?? "").first();
  await expect(mark, `${s.selector} on seat ${seat}'s page`).toBeVisible({ timeout: 30_000 });
  await mark.hover();
  const opened = await page
    .locator(".bf-sigil-note")
    .first()
    .waitFor({ timeout: 5_000 })
    .then(
      () => true,
      () => false,
    );
  if (!opened) return `the note of ${s.selector} never opened`;
  ctx.shots.push(await shoot(page, ctx.recipe, s.moment ?? "pointed", seat, "live"));
  await page.mouse.move(2, 2);
  return true;
};

const inspect: StepHandler = async (ctx, step) => {
  const s = step as OwnStep;
  const seat = s.seat ?? 1;
  const page = ctx.pages[seat];
  const card = tableCards(page, s.name ?? "").first();
  await expect(card).toBeVisible({ timeout: 30_000 });
  await card.click({ button: "right" });
  await page.locator(".gs-cu-title").first().waitFor({ timeout: 10_000 });
  ctx.shots.push(await shoot(page, ctx.recipe, s.moment ?? "closeup", seat, "live"));
  await page.keyboard.press("Escape");
  return true;
};

export const STEPS: Record<string, StepHandler> = { ...BATCH_3, point, inspect };
