// Phase 12 Gate 9, Batch 3 (family EF) -- the batch's own steps in the real game
// (groups-driver.ts loads this by name; the Lab half is scripts/phase12/steps_batch3.py).
//
//   expect      the Lab holds the game until the effect is on both boards; here the shot
//               that follows shows it. A check naming a "stack" card waits until the
//               stack shows that card (a delayed trigger's moment), every other one is done.
//   castWith    cast a card by the "List choices" line that holds [contains] (face down).
//   controlled  seat 1 is asked a question during seat 2's turn (Mindslaver).
//   playFirst   the Lab's: seat 1 plays first. Here settlePregame has already answered the
//               roll, so a game may begin on seat 2's turn; every step waits for its seat.

import type { Step, StepHandler } from "./groups-driver";
import { answer, choices, isAsked } from "./match-helpers";

type Check = { stack?: string };
type BatchStep = Step & { check?: Check[]; name?: string; contains?: string };

const expect: StepHandler = async (ctx, step) => {
  const checks = (step as BatchStep).check ?? [];
  for (const c of checks) {
    if (!c.stack) continue;
    const onStack = ctx.pages[1].locator('[data-zone="stack"]').filter({ hasText: c.stack });
    if ((await onStack.count()) === 0) return false;
  }
  return true;
};

const castWith: StepHandler = async (ctx, step) => {
  const s = step as BatchStep;
  const page = ctx.pages[s.seat ?? 1];
  if (!(await isAsked(page))) return false;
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
