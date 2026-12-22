// Phase 12 Gate 9, batch 2's own recipe steps (TGT, CH, TR): the browser half of
// scripts/phase12/steps_batch2.py, by the same names. Loaded by groups-driver.ts loadSteps.
//
//   {"custom": "onStack", "name": "<card>"}
//       true once an entry of that name shows on a seat's stack (a trigger waiting to be
//       shot); until then the driver answers the routine plainly (pass, pay the first way).
//   {"custom": "castWith", "name": "<card>", "contains": "<label part>"}
//       the card's line in "List choices" whose label holds the words, clicked: a card's other
//       way to be cast or used from the hand (face down, cycling).
//   {"custom": "nameCard", "name": "<card name>"}
//       "Name a card": the name typed in the search box and the matching result clicked.
//   {"custom": "paid"[, "name": "<card>"]}  (no name: any stack entry, for a face-down spell)
//       the rest of the cost paid here (no routine round in between), then true once the spell
//       shows on the stack: after "pay", which pays one source, so the shot that follows shows
//       the spell cast and still waiting, not half paid for nor passed through.
//   {"custom": "doneTargets"}
//       the target window's "Done with N targets" clicked: an "up to" question ended early.
//   {"custom": "confirm", "label": "<button>"[, "kind": "<question kind>"]}
//       a confirmation the routine leaves alone (a payment's "Pay", "Top the bid?" No) clicked
//       by its whole name, any case.
//   {"custom": "asked", "seat": N, "kind": "<question kind>"[, "label": "<button>"][, "contains": "<words>"]}
//       true once that seat's page shows a question of that kind (a payment the routine would
//       otherwise answer before the shot that follows), or a button of that name (any case);
//       with "contains" (spec 0203), only once its window says those words.
//   {"custom": "bid", "n": N}
//       spec 0201: Pain's Reward's starting bid -- the window reads "Your starting bid", opens
//       at 0 with "Bid 0 life" and has no Pass; "+" clicked N times, then "Bid N life". Not done
//       (the recipe stalls and fails) while any of that is not so.
//   {"custom": "extra", "n": N}
//       spec 0204: an optional extra cost paid N times -- the window reads "Pay the extra cost
//       how many times?", opens at 0 with "Cast <card>" and keeps its Pass; "+" clicked N times,
//       then "Pay it once" / "Pay it twice". Not done while any of that is not so.
//   {"custom": "clash"[, "seat": N]}
//       spec 0204: a clash's tray reads "Clash: top or bottom?" and "both players saw these
//       cards", never "Scry" or "only you can see"; Done (the card stays on top).
//   {"custom": "noHeadings", "kind": "<question kind>", "name": "<card>"}
//       spec 0206: the source chooser's window (Harm's Way) has no button starting "--" (the
//       engine's list headings) and the card is offered (lit on the battlefield, or a button);
//       not done while a heading shows (the recipe stalls and fails). The next step answers it.

import { PAYING, answer, choices, isAsked, matchPanel, realClick } from "./match-helpers";
import type { Ctx, Step, StepHandler } from "./groups-driver";

type Batch2Step = Step & { name?: string; kind?: string; label?: string };

async function onStack(ctx: Ctx, step: Batch2Step): Promise<boolean> {
  const name = step.name ?? ctx.recipe.card;
  // Not the spell that aims at the card (its stack card names the target too): an entry
  // that is no spell (data-rise-from marks a spell) and whose own name leads its label.
  // The name anywhere in the label ("two copies of Mirkwood Bats, on the stack").
  const label = name.replace(/"/g, '\\"');
  const sel = `[data-zone="stack"]:not([data-rise-from])[aria-label*="${label}, "]`;
  // Looked for a while before the routine goes on: a trigger lands with the priority that
  // the routine would pass at once, before the shot (no step can hold the routine back).
  const until = Date.now() + 4_000;
  do {
    for (const seat of [1, 2] as const) {
      if ((await ctx.pages[seat].locator(sel).count()) > 0) return true;
    }
    await ctx.pages[1].waitForTimeout(100);
  } while (Date.now() < until);
  return false;
}

async function paid(ctx: Ctx, step: Batch2Step): Promise<boolean> {
  const page = ctx.pages[step.seat ?? 1];
  // The rest of the cost paid here, one source at a time, all inside this step: were the
  // routine to pay the last source, it would pass the opponent's priority in the same round
  // (the spell resolving before the shot that follows).
  const until = Date.now() + 15_000;
  while ((await page.locator(PAYING).count()) > 0) {
    if (Date.now() > until) return false;
    const options = await choices(page);
    if ((await options.count()) > 0) await answer(options.first());
    await page.waitForTimeout(150);
  }
  // Paid: the caster holds priority now, and nothing may pass it before the shot -- so the
  // step ends here (the routine would pass next), once the spell shows on the stack.
  const entry = page.locator('[data-zone="stack"]');
  const spell = step.name === undefined ? entry : entry.filter({ hasText: step.name });
  await spell
    .first()
    .waitFor({ timeout: 5_000 })
    .catch(() => undefined);
  return true;
}

async function castWith(ctx: Ctx, step: Batch2Step): Promise<boolean> {
  const page = ctx.pages[step.seat ?? 1];
  const asking =
    (await isAsked(page)) ||
    (await matchPanel(page).getByRole("button", { name: "Pass" }).count()) > 0;
  if (!asking) return false;
  const options = await choices(page);
  const labels = await options.allTextContents();
  const name = step.name ?? ctx.recipe.card;
  const i = labels.findIndex(
    (l) => l.trim().startsWith(name) && (!step.contains || l.includes(step.contains)),
  );
  if (i < 0) return false;
  return answer(options.nth(i));
}

async function nameCard(ctx: Ctx, step: Batch2Step): Promise<boolean> {
  const panel = matchPanel(ctx.pages[step.seat ?? 1]);
  const box = panel.getByRole("searchbox", { name: "Card name" });
  if ((await box.count()) === 0) return false;
  const name = step.name ?? "";
  await box.fill(name);
  const results = panel.getByRole("list", { name: "Matching names" }).getByRole("button");
  const exact = results.filter({
    has: panel.page().locator(".gs-name-result-name", { hasText: name }),
  });
  await exact
    .first()
    .waitFor({ timeout: 30_000 })
    .catch(() => undefined);
  if ((await exact.count()) === 0) return false;
  return answer(exact.first());
}

async function doneTargets(ctx: Ctx, step: Batch2Step): Promise<boolean> {
  const done = ctx.pages[step.seat ?? 1].getByRole("button", { name: /^Done with/ });
  if ((await done.count()) === 0) return false;
  return answer(done.first());
}

async function confirm(ctx: Ctx, step: Batch2Step): Promise<boolean> {
  const label = (step.label ?? "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const button = ctx.pages[step.seat ?? 1].getByRole("button", {
    name: new RegExp(`^${label}$`, "i"),
  });
  if ((await button.count()) === 0) return false;
  return answer(button.first());
}

async function asked(ctx: Ctx, step: Batch2Step): Promise<boolean> {
  const page = ctx.pages[step.seat ?? 1];
  const kinds = await page
    .locator(".gs-question[data-kind], .gs-win[data-kind], .gs-your-move[data-kind]")
    .evaluateAll((els) => els.map((e) => e.getAttribute("data-kind") ?? ""));
  if (kinds.includes(step.kind ?? "")) {
    // Spec 0203 -- with "contains", only once a window says those words.
    if (!step.contains) return true;
    const said = new RegExp(step.contains.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    return (await page.locator(".gs-win, .gs-question").filter({ hasText: said }).count()) > 0;
  }
  // A yes/no window may carry no kind: its button, when the step names one.
  if (!step.label) return false;
  return (await page.getByRole("button", { name: new RegExp(`^${step.label}$`, "i") }).count()) > 0;
}

// Spec 0260 item 7: once its window is up, a check that fails says why (the game ends at
// once); false only while the window has not come.
async function bid(ctx: Ctx, step: Batch2Step & { n?: number }): Promise<boolean | string> {
  const page = ctx.pages[step.seat ?? 1];
  const win = page.locator(".gs-win").filter({ has: page.locator(".gs-dial") });
  if ((await win.count()) === 0) return false;
  const n = step.n ?? 0;
  const go = win.locator(".gs-dial-go");
  if (!(await win.textContent())?.includes("Your starting bid")) return 'no "Your starting bid"';
  const shown = (await win.locator(".gs-dial-n").textContent())?.trim();
  if (shown !== "0") return `the dial starts at ${shown}, not 0`;
  const first = (await go.textContent())?.trim();
  if (first !== "Bid 0 life") return `the button says "${first}", not "Bid 0 life"`;
  // No pass on the bid: no Pass or Cancel, in the window or on the act button.
  const pass = matchPanel(page).getByRole("button", { name: /^(Pass|Cancel)\b/ });
  if ((await pass.count()) > 0) return "a Pass or Cancel is offered on the bid";
  const more = win.getByRole("button", { name: "One more" });
  for (let i = 0; i < n; i++) await realClick(page, more);
  const said = (await go.textContent())?.trim();
  if (said !== `Bid ${n} life`) return `the button says "${said}", not "Bid ${n} life"`;
  return answer(go);
}

const EXTRA_WORDS: Record<number, string> = { 1: "Pay it once", 2: "Pay it twice" };

async function extra(ctx: Ctx, step: Batch2Step & { n?: number }): Promise<boolean | string> {
  const page = ctx.pages[step.seat ?? 1];
  const win = page.locator(".gs-win").filter({ has: page.locator(".gs-dial") });
  if ((await win.count()) === 0) return false;
  const n = step.n ?? 0;
  const go = win.locator(".gs-dial-go");
  const title = (await win.locator(".gs-win-title").textContent())?.trim();
  if (title !== "Pay the extra cost how many times?") return `the window is "${title}"`;
  const shown = (await win.locator(".gs-dial-n").textContent())?.trim();
  if (shown !== "0") return `the dial starts at ${shown}, not 0`;
  const first = (await go.textContent())?.trim();
  if (first !== `Cast ${ctx.recipe.card}`)
    return `the button says "${first}", not "Cast ${ctx.recipe.card}"`;
  // The Pass is kept: the spell is still being cast.
  if ((await win.getByRole("button", { name: /^Pass$/ }).count()) === 0)
    return "no Pass in the window";
  const more = win.getByRole("button", { name: "One more" });
  for (let i = 0; i < n; i++) await realClick(page, more);
  const want = EXTRA_WORDS[n];
  const said = (await go.textContent())?.trim();
  if (want && said !== want) return `the button says "${said}", not "${want}"`;
  return answer(go);
}

async function clash(ctx: Ctx, step: Batch2Step): Promise<boolean | string> {
  const page = ctx.pages[step.seat ?? 1];
  const tray = page.locator('.gs-tray[data-kind="willPutCardOnTop"]');
  if ((await tray.count()) === 0) return false;
  const title = (await tray.locator(".gs-win-title").textContent())?.trim();
  if (title !== "Clash: top or bottom?") return `the tray is "${title}"`;
  const words = (await tray.textContent()) ?? "";
  if (!words.includes("both players saw these cards")) return 'no "both players saw these cards"';
  if (/scry|only you can see/i.test(words)) return `the tray says scry or private: ${words}`;
  return answer(tray.getByRole("button", { name: "Done" }));
}

async function noHeadings(ctx: Ctx, step: Batch2Step): Promise<boolean> {
  const page = ctx.pages[step.seat ?? 1];
  const win = page.locator(`.gs-win[data-kind="${step.kind ?? ""}"]`);
  if ((await win.count()) === 0) return false;
  const labels = (await win.first().getByRole("button").allTextContents()).map((l) => l.trim());
  if (labels.some((l) => l.startsWith("--"))) return false;
  // A card on the battlefield is chosen there (lit), the rest in the window.
  const name = step.name ?? ctx.recipe.card;
  const lit = page
    .locator('.bf-cards button.bf-card[data-choosable="true"]')
    .filter({ hasText: name });
  return labels.some((l) => l.includes(name)) || (await lit.count()) > 0;
}

export const STEPS: Record<string, StepHandler> = {
  noHeadings,
  bid,
  extra,
  clash,
  onStack,
  paid,
  castWith,
  nameCard,
  doneTargets,
  confirm,
  asked,
};
