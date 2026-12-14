// Phase 12 Gate 9, Batch 3 (family EF) -- the batch's own steps in the real game
// (groups-driver.ts loads this by name; the Lab half is scripts/phase12/steps_batch3.py).
//
//   expect      the Lab holds the game until the effect is on both boards; here the shot
//               that follows shows it. A check naming a "stack" card pays the cost and
//               waits (20 s at most per call) until the stack shows that card "on the
//               stack", not "on its way"; every other check is done.
//   castWith    cast a card by the "List choices" line that holds [contains] (face down),
//               on the seat's own turn in [phase] when one is given (MAIN1 -> "Main 1").
//   controlled  seat 1 is asked a question during seat 2's turn (Mindslaver).
//   playFirst   the Lab's: seat 1 plays first. Here settlePregame has already answered the
//               roll, so a game may begin on seat 2's turn; every step waits for its seat.

import type { Page } from "@playwright/test";
import type { Step, StepHandler } from "./groups-driver";
import { answer, choices, isAsked, PAYING } from "./match-helpers";

type Check = { stack?: string };
type BatchStep = Step & { check?: Check[]; name?: string; contains?: string; phase?: string };

const onStack = (page: Page, name: string) =>
  page.locator(`[data-zone="stack"][aria-label*="${name}, on the stack"]`);

const expect: StepHandler = async (ctx, step) => {
  const names = ((step as BatchStep).check ?? []).flatMap((c) => (c.stack ? [c.stack] : []));
  if (names.length === 0) return true;
  // Pay here rather than leave it to the routine, which would also pass the other seat's
  // priority and let the spell resolve before the shot that follows can see it.
  const until = Date.now() + 20_000;
  while (Date.now() < until) {
    let shown = true;
    for (const name of names) if ((await onStack(ctx.pages[1], name).count()) === 0) shown = false;
    if (shown) return true;
    let paid = false;
    for (const seat of [1, 2] as const) {
      const page = ctx.pages[seat];
      if ((await page.locator(PAYING).count()) === 0) continue;
      const options = await choices(page);
      if ((await options.count()) > 0 && (await answer(options.first()))) paid = true;
    }
    if (!paid) await ctx.pages[1].waitForTimeout(250);
  }
  return false;
};

const castWith: StepHandler = async (ctx, step) => {
  const s = step as BatchStep;
  const page = ctx.pages[s.seat ?? 1];
  if (!(await isAsked(page))) return false;
  if (s.phase) {
    const label = s.phase.replace(/^MAIN(\d)$/, "Main $1");
    const step = await page
      .locator(".gs-steps")
      .getAttribute("data-step")
      .catch(() => null);
    const mine = (await page.locator(".gs-whose-mine").count()) > 0;
    if (!mine || step !== label) return false;
  }
  const options = await choices(page);
  const labels = await options.allTextContents();
  const i = labels.findIndex(
    (l) =>
      l.trim().startsWith(s.name ?? "") &&
      l.toLowerCase().includes((s.contains ?? "").toLowerCase()),
  );
  if (i < 0) return false;
  return answer(options.nth(i));
};

const controlled: StepHandler = async (ctx) => {
  const turn = async () =>
    (await ctx.pages[1]
      .locator(".gs-turn, [data-turn]")
      .first()
      .textContent()
      .catch(() => "")) ?? "";
  if (ctx.mark["controlledFrom"] === undefined) {
    ctx.mark["controlledFrom"] = await turn();
    return false;
  }
  return (await turn()) !== ctx.mark["controlledFrom"] && (await isAsked(ctx.pages[1]));
};

const playFirst: StepHandler = () => Promise.resolve(true);

export const STEPS: Record<string, StepHandler> = { expect, castWith, controlled, playFirst };
