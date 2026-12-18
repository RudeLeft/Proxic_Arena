import { STEPS as FOUR } from "./groups-steps-4";
import { tableCard, type StepHandler } from "./groups-driver";
import { matchPanel, realClick } from "./match-helpers";
const mine = async (page: import("@playwright/test").Page) =>
  (await matchPanel(page).locator("button.gs-act").count()) > 0 &&
  (await matchPanel(page).locator(".gs-act-held").count()) === 0 && (await page.locator(".gs-whose-mine").count()) > 0;
const clickCard: StepHandler = async (ctx, step) => {
  const p = ctx.pages[step.seat ?? 1]; if (!(await mine(p))) return false;
  const ok = await realClick(p, tableCard(p, (step as { name?: string }).name!)); await p.waitForTimeout(700); return ok;
};
const clickHand: StepHandler = async (ctx, step) => {
  const p = ctx.pages[step.seat ?? 1]; if (!(await mine(p))) return false;
  const ok = await realClick(p, p.locator('[data-zone="viewer:hand"]').filter({ hasText: (step as { name?: string }).name! }).first());
  await p.waitForTimeout(700); return ok;
};
const openPile: StepHandler = async (ctx, step) => {
  const p = ctx.pages[step.seat ?? 1];
  const ok = await realClick(p, p.locator(`[data-zone-tile="viewer:${(step as { name?: string }).name}"]`).first());
  await p.waitForTimeout(900); return ok;
};
const dontTake: StepHandler = async (ctx, step) => {
  const p = ctx.pages[step.seat ?? 1];
  const b = p.getByRole("button", { name: /Don't take a card/i });
  return (await b.count()) > 0 && realClick(p, b.first());
};
export const STEPS = { ...FOUR, dontTake, clickCard, clickHand, openPile };
