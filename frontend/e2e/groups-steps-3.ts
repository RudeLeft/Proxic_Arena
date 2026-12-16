// Phase 12 Gate 9, Batch 3 (family EF) -- the batch's own steps in the real game
// (groups-driver.ts loads this by name; the Lab half is scripts/phase12/steps_batch3.py).
//
//   expect      the Lab holds the game until the effect is on both boards; here the shot
//               that follows shows it. A check naming a "stack" card pays the cost and
//               waits (20 s at most per call) until the stack shows that card "on the
//               stack", not "on its way"; one with "turnAtLeast" (a trigger on a later
//               turn, which the real client passes by itself) waits for that turn; one
//               naming only a card (a meld, a transform) waits, the game playing on, until
//               that card is on the table; one reading "gameEpoch" (a restart) waits until the
//               turn shown starts again from a lower number; every other check is done.
//   castWith    cast a card by the "List choices" line that holds [contains] (face down),
//               on the seat's own turn in [phase] when one is given (MAIN1 -> "Main 1").
//   controlled  seat 1 is asked a question during seat 2's turn (Mindslaver).
//   answerButton  a yes/no question answered by its button (Ponder's "shuffle the library?"),
//               which the List choices route of the routine leaves open; one marked
//               "browser" is a window only the real client opens (the order of two triggers,
//               a "Pay 2 life?" offer), which the Lab passes by.
//   answerPlayer  a question answered by a player's name, [who] "opponent" or "you" (the Lab's
//               seats are Alice and Bob, the real ones the test accounts).
//   playFirst   the Lab's: seat 1 plays first. Here settlePregame has already answered the
//               roll, so a game may begin on seat 2's turn; every step waits for its seat.
//   pointSigil  point at the seat's own plate sigil [sigil] (Angel's Grace's "cantLose" lock),
//               so the shot that follows shows its note; the Lab has no pointer: done there.

import type { Page } from "@playwright/test";
import { type Step, type StepHandler } from "./groups-driver";
import { answer, choices, isAsked, PAYING, realClick } from "./match-helpers";

type Check = { stack?: string; turnAtLeast?: number; card?: string; top?: string };
type BatchStep = Step & {
  label?: string;
  check?: Check[];
  name?: string;
  contains?: string;
  phase?: string;
  who?: "opponent" | "you";
  sigil?: string;
};

// A spell reads "<name>, on the stack"; a trigger "<name>'s trigger, on
// the stack". "on its way to the stack" (still paying) does not match.
const onStack = (page: Page, name: string) =>
  page.locator(`[data-zone="stack"][aria-label*="${name}"][aria-label*="on the stack"]`);

// A card on the table that is not in a hand nor on the stack.
const permanent = (page: Page, name: string) =>
  page
    .locator('.bf-cards button.bf-card:not([data-zone$=":hand"]):not([data-zone="stack"])')
    .filter({ hasText: name });

const turnNow = async (page: Page) =>
  Number(
    /\d+/.exec(
      (await page
        .locator(".gs-turn, [data-turn]")
        .first()
        .textContent()
        .catch(() => null)) ?? "",
    )?.[0] ?? 0,
  );

// The turn a "later turn" check was first met on (the Lab's turn numbers count from seat 1's
// first turn; here either seat may have begun, so "later" is counted from that call).
const firstSeen = new WeakMap<Step, number>();

const expect: StepHandler = async (ctx, step) => {
  const checks = (step as BatchStep).check ?? [];
  // A trigger on a later turn (Blessed Wine's draw at the next upkeep): the real client passes
  // that upkeep on its own, so the moment cannot be held; wait until the next turn is past its
  // upkeep, and the shot that follows shows what it did.
  if (checks.some((c) => (c.turnAtLeast ?? 0) > 1)) {
    const now = await turnNow(ctx.pages[1]);
    if (!firstSeen.has(step)) firstSeen.set(step, now);
    const phase = await ctx.pages[1]
      .locator(".gs-steps")
      .getAttribute("data-step")
      .catch(() => null);
    return now > firstSeen.get(step)! && !["Untap", "Upkeep"].includes(phase ?? "Untap");
  }
  // A restart (Karn Liberated): the Lab reads game 2 begin; here the new game starts its turns
  // again, so wait until the turn shown drops below the highest one any check of this game saw.
  const now = await turnNow(ctx.pages[1]);
  const highest = Math.max(Number(ctx.mark["highestTurn"] ?? 0), now);
  ctx.mark["highestTurn"] = highest;
  // "Before the game" (the new game's mulligans) shows no turn number: 0.
  if (checks.some((c) => c.top === "gameEpoch")) return now < highest;
  // A check that only names a card (a meld, a transform, a flip) waits for that card on the
  // table; until then the step is not done and the routine plays on (passing the turn).
  const appear = checks.flatMap((c) => (c.card && Object.keys(c).length === 1 ? [c.card] : []));
  // Not on the stack: a meld trigger's own text names the card it makes.
  for (const name of appear) if ((await permanent(ctx.pages[1], name).count()) === 0) return false;
  const names = checks.flatMap((c) => (c.stack ? [c.stack] : []));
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

const answerButton: StepHandler = async (ctx, step) => {
  const s = step as BatchStep;
  const page = ctx.pages[s.seat ?? 1];
  const button = page
    .locator(".gs-win button, .gs-question button")
    .filter({ hasText: new RegExp(`^\\s*${s.label ?? ""}\\s*$`, "i") });
  if ((await button.count()) === 0) return false;
  return realClick(page, button.first());
};

const answerPlayer: StepHandler = async (ctx, step) => {
  const s = step as BatchStep;
  const page = ctx.pages[s.seat ?? 1];
  if (!(await isAsked(page))) return false;
  const side = s.who === "you" ? ".gs-seat-viewer" : ".gs-seat-opponent";
  const name = ((await page.locator(`${side} .gs-seat-name`).first().textContent()) ?? "").trim();
  if (!name) return false;
  const options = await choices(page);
  const labels = (await options.allTextContents()).map((l) => l.trim());
  const i = labels.indexOf(name);
  return i >= 0 && answer(options.nth(i));
};

// Gate 9 (BG-109): the pointer rests on the sigil, and its note opens beside the plate.
const pointSigil: StepHandler = async (ctx, step) => {
  const s = step as BatchStep;
  const page = ctx.pages[s.seat ?? 1];
  const sigil = page
    .locator(`.gs-seat-viewer .gs-plate-sigils [data-player-sigil="${s.sigil ?? ""}"]`)
    .first();
  if ((await sigil.count()) === 0) return false;
  // The mouse itself, as a player's: hover() waits for the sigil to stand still, which a
  // plate that glows on its turn edge may never do.
  const box = await sigil.boundingBox();
  if (!box) return false;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 4 });
  await page.waitForTimeout(600);
  return (await page.locator(".gs-player-note").count()) > 0;
};

export const STEPS: Record<string, StepHandler> = {
  answerButton,
  answerPlayer,
  expect,
  castWith,
  controlled,
  playFirst,
  pointSigil,
};
