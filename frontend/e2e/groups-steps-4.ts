// Phase 12 Gate 9, Batch 4 (SA, RP, ST, CNT, DUR, GRANT) -- this batch's own recipe steps
// for the browser half (groups-driver.ts loads STEPS by name). The Lab half has the same
// names in scripts/phase12/steps_batch4.py; there they also hold the machine check (a field
// the witness mapper does not read). Here a step only brings the page to its moment, by
// real clicks, so the next "shoot" takes it. Each returns true when its step is over.

import type { Page } from "@playwright/test";
import { shoot, tableCard, type Ctx, type Step, type StepHandler } from "./groups-driver";
import {
  answer,
  askedKinds,
  choices,
  doing,
  matchPanel,
  passes,
  PAYING,
  realClick,
  stackCard,
  wordsOf,
} from "./match-helpers";

type Batch4Step = Step & {
  name?: string;
  kind?: string;
  on?: string;
  zone?: string;
  path?: string;
};

async function askedKind(page: Page): Promise<string> {
  return (await askedKinds(page))[0] ?? "";
}

/** The labels "List choices" offers this page now (the list opened, as a player opens it). */
async function listed(page: Page): Promise<string[]> {
  return wordsOf(await choices(page));
}

/** Wait up to [ms] for [ok], without acting: the step's moment is not passed by the routine. */
async function waitFor(ok: () => Promise<boolean>, ms: number, page: Page): Promise<boolean> {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    if (await ok()) return true;
    await page.waitForTimeout(150);
  }
  return false;
}

/**
 * The Lab's field checks are the machine half; here "expect" waits for the page to settle
 * on it: a card on the stack (zone "stack") is waited for, without acting; anything else
 * lets the routine run on (payments, passes) for a few seconds until both stacks are empty.
 */
const expectStep: StepHandler = async (ctx: Ctx, step: Step) => {
  const s = step as Batch4Step;
  const page = ctx.pages[1];
  if (s.zone === "stack" && s.on) {
    const seen = await waitFor(
      async () => (await stackCard(page, s.on!, '[data-zone="stack"]').count()) > 0,
      8_000,
      page,
    );
    // Spec 0275 -- "without acting" includes not passing: until the card is seen on the
    // stack, the driver's routine may pay but never pass for either seat (its settle
    // marks). CI 51325885694, SPELL-SERRA: the last mana paid put Serra Angel on the
    // stack, the host's page passed by itself (nothing left to play), the routine passed
    // for the guest 0.3 s later, and Serra resolved before this wait looked again.
    const until = seen ? Date.now() : Date.now() + 60_000;
    ctx.mark["settle1"] = until;
    ctx.mark["settle2"] = until;
    return seen;
  }
  // A combat moment (the board's combat.blocks) is shot as it stands: waiting would let
  // the damage step go by.
  if ((s as Batch4Step & { board?: boolean }).board) return true;
  // So is a mana pool: passing on would empty it.
  if (s.path?.startsWith("manaPool")) return true;
  // And marked damage: the routine passing on lets the turn go by, and damage wears off.
  // The driver's "pass resolved" before it already waits out payments and both stacks.
  if (s.path === "damage") return true;
  return settledStep(ctx, step);
};

/**
 * Before a shot: a few seconds of the routine (payments, passes), then nothing being paid
 * for and both stacks empty. The driver's "pass resolved" can end while a spell is still
 * being paid for, before anything is on the stack.
 */
const settledStep: StepHandler = async (ctx: Ctx, step: Step) => {
  const key = `settled:${ctx.recipe.steps.indexOf(step)}`;
  const since = (ctx.mark[key] as number | undefined) ?? Date.now();
  ctx.mark[key] = since;
  if (Date.now() - since < 3_000) return false;
  for (const p of [ctx.pages[1], ctx.pages[2]]) {
    if ((await p.locator('[data-zone="stack"]').count()) > 0) return false;
    if ((await p.locator(PAYING).count()) > 0) return false;
  }
  return true;
};

/**
 * Cast from hand the way whose "List choices" line holds the words (Dash, an alternative
 * cost), or activate a permanent's ability so named. With "settle", only once the stack is
 * empty: the page can still show a resolved spell for a moment, and the routine would then
 * pass the priority it came back with (the turn going by), so it waits here for the stack.
 */
const castWith: StepHandler = async (ctx: Ctx, step: Step) => {
  const s = step as Batch4Step & { settle?: boolean };
  const page = ctx.pages[s.seat ?? 1];
  const options = await choices(page);
  const labels = await wordsOf(options);
  const i = labels.findIndex((l) => l.startsWith(s.name!) && doing(l).includes(s.contains!));
  if (i < 0) return false;
  if (s.settle) {
    const stack = page.locator('[data-zone="stack"]');
    if (!(await waitFor(async () => (await stack.count()) === 0, 2_500, page))) return false;
  }
  return answer(options.nth(i));
};

/** A cost asked as a yes/no in its window ("Pay 2 life?"): the button holding the words. */
const payWith: StepHandler = async (ctx: Ctx, step: Step) => {
  const s = step as Batch4Step;
  const page = ctx.pages[s.seat ?? 1];
  const button = page
    .locator(".gs-win button, .gs-question button")
    .filter({ hasText: new RegExp(s.contains!.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i") });
  if ((await button.count()) === 0) return false;
  return realClick(page, button.first());
};

const WINDOW = ".gs-win, .gs-question";
const words = (w: string) => new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");

/** Over when a question window holding the words is on that seat's screen (one with no card). */
const askedText: StepHandler = async (ctx: Ctx, step: Step) => {
  const s = step as Batch4Step;
  const page = ctx.pages[s.seat ?? 1];
  return (
    (await page
      .locator(WINDOW)
      .filter({ hasText: words(s.contains!) })
      .count()) > 0
  );
};

/** The question window's button holding the words, clicked. */
const say: StepHandler = async (ctx: Ctx, step: Step) => {
  const s = step as Batch4Step;
  const page = ctx.pages[s.seat ?? 1];
  const button = page
    .locator(WINDOW)
    .locator("button")
    .filter({ hasText: words(s.contains!) });
  if ((await button.count()) === 0) return false;
  return realClick(page, button.first());
};

/** Over when that seat is asked that question: it waits a little, not acting, so the shot follows. */
const asked: StepHandler = async (ctx: Ctx, step: Step) => {
  const s = step as Batch4Step;
  const page = ctx.pages[s.seat ?? 1];
  // Spec 0203 -- with "contains", only a window that says those words.
  const says = async () =>
    !s.contains ||
    (await page
      .locator(WINDOW)
      .filter({ hasText: words(s.contains) })
      .count()) > 0;
  return waitFor(async () => (await askedKind(page)) === s.kind && (await says()), 4_000, page);
};

/** On this page's own move, the act button up (not one held between questions). */
async function onMove(page: Page): Promise<boolean> {
  const panel = matchPanel(page);
  return (
    (await panel
      .locator("button.gs-act:not(.gs-act-combat):not(.gs-act-cancel):not(.gs-act-discard)")
      .count()) > 0 && (await panel.locator(".gs-act-held").count()) === 0
  );
}

/**
 * Over when the card's ability holding the words is offered in "List choices", the list
 * left open for the shot. A permanent's ability line there starts with its cost, not the
 * card's name (the card is the picture beside it), so the words alone are matched for a
 * permanent; a card elsewhere (hand, the library's top) is matched by name too. (Clicking
 * a permanent with one mana ability taps it at once: no menu to shoot.)
 */
const offered: StepHandler = async (ctx: Ctx, step: Step) => {
  const s = step as Batch4Step & { zone?: string | null };
  const page = ctx.pages[s.seat ?? 1];
  const onTable = (s.zone ?? "battlefield") === "battlefield";
  const labels = await listed(page);
  return labels.some((l) => l.includes(s.contains!) && (onTable || l.startsWith(s.name!)));
};

/** The card in hand that can't be cast, clicked as a player would: over when its "why not" shows. */
const whyNot: StepHandler = async (ctx: Ctx, step: Step) => {
  const s = step as Batch4Step;
  const page = ctx.pages[s.seat ?? 1];
  const why = page.locator(".gs-popup .gs-popup-why");
  if ((await why.count()) > 0) return true;
  if (!(await onMove(page)) || (await page.locator('[data-zone="stack"]').count()) > 0)
    return false;
  const card = page
    .locator('[data-zone="viewer:hand"]:not([data-choosable="true"])')
    .filter({ hasText: s.name! })
    .first();
  if ((await card.count()) === 0 || !(await realClick(page, card))) return false;
  return waitFor(async () => (await why.count()) > 0, 2_000, page);
};

/**
 * Cast from hand while the other seat's turn is on (flash given by another card): on the
 * other player's turn, with this seat holding priority, the card in hand is clicked, as a
 * player casts it (it is lit as playable only because something gives it flash).
 */
const castOnTurn: StepHandler = async (ctx: Ctx, step: Step) => {
  const s = step as Batch4Step;
  const page = ctx.pages[s.seat ?? 1];
  if ((await page.locator(".gs-whose-mine").count()) > 0) return false;
  if ((await passes(page).count()) === 0) {
    const listed = await choices(page);
    const labels = await wordsOf(listed);
    const i = labels.findIndex((l) => l.startsWith(s.name!) && !/Play land/.test(l));
    return i >= 0 && answer(listed.nth(i));
  }
  const card = page
    .locator('[data-zone="viewer:hand"][data-choosable="true"]')
    .filter({ hasText: s.name! })
    .first();
  if ((await card.count()) === 0) return false;
  return realClick(page, card);
};

/** A skipped step: nothing to bring about on the page; the Lab watched the phases. */
const neverPhase: StepHandler = () => Promise.resolve(true);

/**
 * Spec 0206 -- Shock's target question with an opponent's Standard Bearer: that card alone is
 * lit (data-choosable), and no life total is. Not done otherwise (the recipe stalls and fails).
 */
const mustTarget: StepHandler = async (ctx: Ctx, step: Step) => {
  const s = step as Batch4Step;
  const page = ctx.pages[s.seat ?? 1];
  if ((await page.locator('[data-kind="chooseTargetsFor"]').count()) === 0) return false;
  const lit = (
    await page.locator('.bf-cards button.bf-card[data-choosable="true"]').allTextContents()
  ).map((l) => l.trim());
  if (lit.length !== 1 || !lit[0]!.includes(s.name!)) return false;
  return (await page.locator(".gs-life.gs-choosable").count()) === 0;
};

/**
 * Spec 0206 -- a real click on a card the rule leaves out (Grizzly Bears) shows the wrong-click
 * note at it with the rule's words (Decision 40's note), shot here as it shows ("wrong"): the
 * note fades in about three seconds, before a "shoot" step's wait for a still page ends.
 */
const wrongClick: StepHandler = async (ctx: Ctx, step: Step) => {
  const s = step as Batch4Step;
  const page = ctx.pages[s.seat ?? 1];
  const note = page.locator(".gs-wrong-note").filter({ hasText: s.contains! });
  const card = page
    .locator('.bf-cards button.bf-card:not([data-choosable="true"])')
    .filter({ hasText: s.name! })
    .first();
  if ((await card.count()) === 0 || !(await realClick(page, card))) return false;
  if (!(await waitFor(async () => (await note.count()) > 0, 2_000, page))) return false;
  // Faded in after the shake (0.32 s, then 8% of 3.2 s): shot while fully shown.
  await page.waitForTimeout(1_000);
  ctx.shots.push(await shoot(page, ctx.recipe, "wrong", s.seat ?? 1, "live", false));
  return true;
};

/** The trampler's own stop at declare blockers: "Change split" under it, clicked; over when its window is up. */
const changeSplit: StepHandler = async (ctx: Ctx, step: Step) => {
  const page = ctx.pages[step.seat ?? 1];
  const open = async () => (await askedKind(page)) === "assignCombatDamage";
  const split = page.locator(".bf-split");
  if (!(await waitFor(async () => (await split.count()) > 0, 1_500, page))) return false;
  if (!(await realClick(page, split.first()))) return false;
  return waitFor(open, 4_000, page);
};

/** In the damage window: that many points clicked onto a card, or the opponent's life ("opponent"); "done" presses Done. */
const giveDamage: StepHandler = async (ctx: Ctx, step: Step) => {
  const s = step as Batch4Step & { points: number; done?: boolean };
  const page = ctx.pages[s.seat ?? 1];
  if ((await askedKind(page)) !== "assignCombatDamage") return false;
  const to =
    s.name === "opponent"
      ? page.locator(".gs-seat-opponent .gs-life.gs-choosable").first()
      : page
          .locator('.bf-cards button.bf-card[data-choosable="true"]')
          .filter({ hasText: s.name! })
          .first();
  for (let n = 0; n < s.points; n++) {
    if (!(await realClick(page, to))) return false;
    await page.waitForTimeout(250);
  }
  if (!s.done) return true;
  const done = page.locator(".gs-win button.gs-win-btn-main:not(:disabled)");
  return (await waitFor(async () => (await done.count()) > 0, 3_000, page)) && answer(done.first());
};

/**
 * Spec 0236 -- {"custom": "click", "name": <card>}: that card on the table clicked, whoever controls
 * it, once this seat may act: what a player does to use an ability another player's card offers them.
 */
export const click: StepHandler = async (ctx, step) => {
  const page = ctx.pages[step.seat ?? 1];
  if ((await askedKind(page)) !== "chooseSpellAbilityToPlay") return false;
  return realClick(page, tableCard(page, (step as Batch4Step).name!));
};

export const STEPS: Record<string, StepHandler> = {
  click,
  changeSplit,
  giveDamage,
  expect: expectStep,
  askedText,
  say,
  mustTarget,
  wrongClick,
  settled: settledStep,
  payWith,
  castWith,
  castOnTurn,
  asked,
  offered,
  whyNot,
  neverPhase,
};
