// Phase 12 Gate 9, batch 1's own recipe steps: the browser half of
// scripts/card-groups/steps_batch1.py (same names, same meaning), played by real clicks.
//
//   {"custom": "cast-from", "what": <card>, "contains": <label part>}
//     The card's line in "List choices" whose words hold `contains` (else that start
//     with the card's name): a dash, a vengeance half from the graveyard, a renew, a
//     cycling, a face-down cast.
//   {"custom": "answer-kind", "kind": <question kind>, "pick": "first" | "none", "moment": <shot>}
//     Waits for that question on the step's seat (also one the driver's routine would
//     answer by itself, a ward's or fabricate's payment), shoots `moment` with it open,
//     then takes its first choice or declines it.
//   {"custom": "answer-any", "pick": "first" | "last" | "none" | <label part>, "seat": n}
//     The standard "answer" step, also for a yes/no window (a "may" trigger, a confirm),
//     whose two buttons are no listed choices: "first" (or a part of its title) is yes,
//     "last" and "none" no.
//   {"custom": "settle"}
//     Nothing in progress on either page: no spell being cast or paid for, the stack
//     empty, and still so a moment later. Before a shot after a "pass": "resolved",
//     which can count a cast still being paid for as resolved. Both pay a cost seat 1 is
//     asked to confirm ("Return Attunement to its owner's hand?").
//   {"custom": "stacked"}
//     The cast (or trigger) is on the stack and paid for: no cast or payment under way,
//     a card on the stack. Before a shot of the stack.
//   {"custom": "turn-over"}
//     As "pass": "turn" (the routine answering) until the turn number changes, and a
//     player discarding to hand size at cleanup picks cards and discards, and a
//     "pay this?" window is declined, which the routine does not do.
//   {"custom": "attack-with", "cards": [<name>...]}  /  {"custom": "block-with", "cards": [...]}
//     The step's seat declares those attackers, each pointed at the other player (or those
//     blockers, each then its attacker: [blocker, attacker, ...]), waiting for the page to
//     take each click before the next, then confirms.
//   {"custom": "refunded", "what": <card>, "lands": n}
//     Spec 0199: an activation that could not be finished was taken back whole -- nothing
//     cast or paid for, the stack empty, `what` on the table, none of the step's seat's
//     lands tapped (the mana came back; the Lab counts `n` untapped, the page piles them).
//   {"custom": "became", "what": <new name>}
//     Spec 0199: a card named `what` on both seats' tables (Skanos, White Dragon Vassal).
//   {"custom": "reported", "seat": 2, "said": <sentence>, "mark": <color>}
//     Spec 0207 (Phase 12 Decision 76): the step's seat (the other player) shows the
//     standard report saying `said` -- the color's plate when `mark` is given, no
//     "where it went" tag on its card -- and the seat who did it shows no such report.
//   {"custom": "close-up", "what": <card>, "moment": <shot>}
//     Spec 0199: `what`'s close-up opened on each seat's page (a right click on the table
//     card), shot as `moment`, then shut.

import { click } from "./groups-steps-4";
import { expect, type Page } from "@playwright/test";
import {
  answer,
  choices,
  clickNow,
  matchPanel,
  PAYING,
  passButton,
  PRIORITY,
  PRIORITY_KIND,
  realClick,
} from "./match-helpers";
import { until } from "./waits";
import { labelsOf, shoot, tableCard, type Ctx, type Step, type StepHandler } from "./groups-driver";

type Custom = Step & {
  what?: string;
  kind?: string;
  pick?: string;
  moment?: string;
  cards?: string[];
  said?: string;
  mark?: string;
};

const castFrom: StepHandler = async (ctx: Ctx, step: Step) => {
  const s = step as Custom;
  const page = ctx.pages[s.seat ?? 1];
  const options = await choices(page);
  const labels = await labelsOf(options);
  const i = labels.findIndex((l) =>
    s.contains ? l.includes(s.contains) : l.startsWith(s.what ?? ""),
  );
  if (i < 0) return false;
  return answer(options.nth(i));
};

const answerKind: StepHandler = async (ctx: Ctx, step: Step) => {
  const s = step as Custom;
  const seat = s.seat ?? 1;
  const page = ctx.pages[seat];
  const asked = (await steady(page)).split(",");
  if (!asked.includes(s.kind ?? "") && !asked.includes(YES_NO)) return false;
  if (s.moment && ctx.mark[`shot:${s.moment}`] === undefined) {
    ctx.shots.push(await shoot(page, ctx.recipe, s.moment, seat, "live"));
    ctx.mark[`shot:${s.moment}`] = true;
  }
  return pickAnswer(page, s.kind ?? "", s.pick ?? "first");
};

/**
 * A yes/no window drawn with no data-kind (the confirm bubble: "Do you want to play Lightning
 * Bolt?", "Put two +1/+1 counters on ...?", "Pay 7 life? You have 20."), named so here.
 */
const YES_NO = "yes/no";

/**
 * The question kinds open on this page now ("" when none); a kindless yes/no as YES_NO;
 * your move (its act button) as chooseSpellAbilityToPlay.
 */
const kindsOn = (page: Page) =>
  page
    .locator(
      `:is(.gs-question, .gs-win, .gs-combat)[data-kind], .gs-win.gs-bubble:not(.gs-away-win), ${PRIORITY}`,
    )
    .evaluateAll(
      (els, [yesNo, move]) =>
        els
          .map(
            (e) =>
              e.getAttribute("data-kind") ??
              (e.matches(".gs-act")
                ? move
                : e.querySelector('button[data-key="esc"]')
                  ? yesNo
                  : ""),
          )
          .filter((k) => k !== "")
          .join(","),
      [YES_NO, PRIORITY_KIND] as const,
    );

/**
 * What the page asks once it has stopped changing: the same two reads 300 ms apart.
 * The driver answers the routine right after a step says "not yet", so a step that
 * read a page still showing the last question would let the routine answer its own.
 */
async function steady(page: Page): Promise<string> {
  let last = await kindsOn(page);
  let looks = 0;
  await until(
    async () => {
      if (looks++ === 0) return false;
      const before = last;
      last = await kindsOn(page);
      return last === before;
    },
    3_000,
    300,
  );
  return last;
}

/** The kinds the driver's routine answers by itself (groups-driver.ts ROUTINE). */
const ROUTINE_KINDS = new Set([
  "mulliganKeepHand",
  "chooseStartingPlayer",
  "applyManaToCost",
  "confirmPayment",
  "chooseManaAbility",
  "chooseSpellAbilityToPlay",
  "declareAttackers",
  "declareBlockers",
]);

/**
 * Answer the [kind] question open on [page]. A yes/no window (a bubble with a main button
 * and a Cancel, "Pay 7 life? You have 20.") by its own buttons: "first" or a part of its
 * title is yes, "last" and "none" no -- its one listed choice is no way to say no, and
 * picking it from the list did not answer it. Else a listed choice ("first", "last", or
 * the first whose words hold [pick]; "none" passes).
 */
async function pickAnswer(page: Page, kind: string, pick: string): Promise<boolean> {
  const win = page.locator(
    `.gs-win.gs-bubble:not(.gs-away-win):is([data-kind="${kind}"], :not([data-kind]))`,
  );
  const yes = win.locator("button.gs-win-btn-main:not(:disabled)");
  const no = win.locator('button[data-key="esc"]:not(:disabled)');
  const yesNo =
    (await yes.count()) > 0 &&
    (await no.count()) > 0 &&
    (await win.getByRole("listitem").count()) === 0;
  if (yesNo) {
    const title = (await win.first().textContent()) ?? "";
    const takeYes =
      pick === "first" || (pick !== "last" && pick !== "none" && title.includes(pick));
    return answer((takeYes ? yes : no).first());
  }
  const options = await choices(page);
  const labels = await labelsOf(options);
  if (labels.length === 0) return false;
  if (pick === "none") return answer(passButton(page).first());
  const i =
    pick === "first"
      ? 0
      : pick === "last"
        ? labels.length - 1
        : labels.findIndex((l) => l.includes(pick));
  return i >= 0 && answer(options.nth(i));
}

const answerAny: StepHandler = async (ctx: Ctx, step: Step) => {
  const s = step as Custom;
  const page = ctx.pages[s.seat ?? 1];
  const kind = (await steady(page)).split(",").find((k) => k !== "" && !ROUTINE_KINDS.has(k));
  // [what]: the answer's card already on the table means the question came and went before
  // the steps began (a Leyline's opening-hand question is asked as the game starts).
  if (!kind) return s.what !== undefined && (await tableCard(page, s.what).count()) > 0;
  return pickAnswer(page, kind, s.pick ?? "first");
};

/** Something under way on this page: a cast or its payment, or a card on the stack. */
async function busy(page: Page): Promise<boolean> {
  return (
    (await page.locator(".gs-cast:not(.gs-cast-leaving)").count()) > 0 ||
    (await page.locator(PAYING).count()) > 0 ||
    (await page.locator('[data-zone="stack"]').count()) > 0
  );
}

/**
 * A cost the step's player chose to pay, asked as a "pay this?" window (confirmPayment:
 * "Return Attunement to its owner's hand?"): paid, which the routine cannot do (its pass
 * button is the window's own Cancel). Seat 1 only: the recipes' activations are seat 1's.
 */
async function payAsked(ctx: Ctx): Promise<void> {
  // An energy cost is asked as a yes/no window too ("Pay 1 energy? You have 1."), maybe
  // under another kind: a window asking to pay energy is the step's own cost as well.
  const page = ctx.pages[1];
  const pay = page
    .locator('.gs-win[data-kind="confirmPayment"]')
    .or(page.locator(".gs-win").filter({ hasText: /Pay \w+ energy\?/i }))
    // A cost's window drawn with no kind ("Return Attunement to its owner's hand?"): its
    // no is "Cancel" (a "may" trigger's is "No" or "Don't ...").
    .or(
      page
        .locator(".gs-win.gs-bubble:not(.gs-away-win):not([data-kind])")
        .filter({ has: page.locator('button[data-key="esc"]', { hasText: /^Cancel$/ }) }),
    )
    .locator("button.gs-win-btn-main:not(:disabled)");
  if ((await pay.count()) > 0) await answer(pay.first());
}

/**
 * Panglacial Wurm, in a library being searched, asks "Do you want to play Panglacial Wurm?" at
 * every search (the second deck holds one): no, unless a step asked for it (KW-ONE-OFF answers
 * it itself, before any wait).
 */
async function wurmDeclined(ctx: Ctx): Promise<void> {
  const page = ctx.pages[1];
  const no = page
    .locator(".gs-win.gs-bubble:not([data-kind])")
    .filter({ hasText: "Do You Want to Play Panglacial Wurm?" })
    .locator('button[data-key="esc"]:not(:disabled)');
  if ((await no.count()) > 0) await answer(no.first());
}

const settle: StepHandler = async (ctx: Ctx) => {
  await payAsked(ctx);
  await wurmDeclined(ctx);
  for (const seat of [1, 2] as const) if (await busy(ctx.pages[seat])) return false;
  await ctx.pages[1].waitForTimeout(500); // still: nothing more is asked half a second later
  for (const seat of [1, 2] as const) if (await busy(ctx.pages[seat])) return false;
  return true;
};

/**
 * A cost asked as a yes/no window before the next step's target ("Exile Agent of Kotis?"):
 * paid. Done once it is paid, or once the target is asked first (nothing to pay before it).
 */
const payAskedStep: StepHandler = async (ctx: Ctx, step: Step) => {
  const page = ctx.pages[step.seat ?? 1];
  const asked = (await steady(page)).split(",");
  if (asked.includes("chooseTargetsFor")) return true;
  if (asked.includes("confirmPayment") || asked.includes(YES_NO)) {
    return pickAnswer(page, asked.includes("confirmPayment") ? "confirmPayment" : YES_NO, "first");
  }
  return false;
};

const stacked: StepHandler = async (ctx: Ctx) => {
  await payAsked(ctx);
  for (const seat of [1, 2] as const) {
    const page = ctx.pages[seat];
    if ((await page.locator(".gs-cast:not(.gs-cast-leaving)").count()) > 0) return false;
    if ((await page.locator(PAYING).count()) > 0) return false;
  }
  return (await ctx.pages[1].locator('[data-zone="stack"]').count()) > 0;
};

/** Discard to hand size on this page, when asked: the first cards, picked, then the act button. */
async function discardDown(page: Page): Promise<void> {
  if ((await page.locator(".gs-discard").count()) === 0) return;
  const ready = page.locator("button.gs-act-discard:not(.gs-act-discard-idle):not([disabled])");
  const card = page
    .locator('[data-zone="viewer:hand"][data-choosable="true"]:not([data-picked="true"])')
    .first();
  const picked = page.locator('[data-zone="viewer:hand"][data-picked="true"]');
  for (let i = 0; i < 10 && (await ready.count()) === 0; i++) {
    const before = await picked.count();
    if ((await card.count()) > 0) await realClick(page, card);
    await until(async () => (await picked.count()) > before || (await ready.count()) > 0, 1_000);
  }
  await clickNow(ready);
  await expect(page.locator(".gs-discard"), "the discard was taken").toHaveCount(0, {
    timeout: 30_000,
  });
}

const turnOver: StepHandler = async (ctx: Ctx) => {
  for (const seat of [1, 2] as const) {
    await discardDown(ctx.pages[seat]);
    // A "pay this?" window (confirmPayment) the routine cannot close: its pass button is
    // the window's own "Cancel"/"Don't pay". Declined, so the turn can pass.
    const decline = ctx.pages[seat].locator(
      '.gs-win[data-kind="confirmPayment"] button[data-key="esc"]:not(:disabled)',
    );
    if ((await decline.count()) > 0) await answer(decline.first());
  }
  // The rail's "Turn N": not any "[data-turn]", which a card leaving the
  // table carries too, so it reads as a new turn at every ghost.
  const now =
    (await ctx.pages[1]
      .locator(".gs-turn[data-turn]")
      .first()
      .getAttribute("data-turn")
      .catch(() => null)) ?? "";
  const key = "turn-over";
  if (ctx.mark[key] === undefined) {
    ctx.mark[key] = now;
    return false;
  }
  if (now === ctx.mark[key]) return false;
  delete ctx.mark[key];
  return true;
};

/** Declare attackers (each pointed at the other player) or blockers, then confirm. */
const declare =
  (kind: "declareAttackers" | "declareBlockers"): StepHandler =>
  async (ctx: Ctx, step: Step) => {
    const s = step as Custom;
    const page = ctx.pages[s.seat ?? 1];
    if (!(await steady(page)).split(",").includes(kind)) return false;
    const panel = matchPanel(page);
    const waiting = panel.locator("button.gs-act-combat.gs-act-waiting");
    const cards = s.cards ?? [];
    if (kind === "declareAttackers") {
      for (const name of cards) {
        await realClick(page, tableCard(page, name));
        await expect(waiting, `${name} is selected`).toHaveCount(1, { timeout: 10_000 });
        const life = page.locator(".gs-seat-opponent .gs-life.gs-choosable");
        await expect(life, "the other player can be pointed at").toHaveCount(1, {
          timeout: 10_000,
        });
        await realClick(page, life.first());
        await expect(waiting, `${name} is pointed`).toHaveCount(0, { timeout: 10_000 });
      }
    } else {
      for (let i = 0; i + 1 < cards.length; i += 2) {
        await realClick(page, tableCard(page, cards[i]!));
        await expect(waiting, `${cards[i]} is selected`).toHaveCount(1, { timeout: 10_000 });
        await realClick(page, tableCard(page, cards[i + 1]!));
        await expect(waiting, `${cards[i]} blocks`).toHaveCount(0, { timeout: 10_000 });
      }
    }
    // The button counts them ("Attack with one") once the page holds them all; "No attacks"
    // pressed a moment early declares none.
    const go = panel.locator("button.gs-act-combat:not([disabled])");
    const word = kind === "declareAttackers" ? "Attack with" : "Block with";
    await expect(go, "the declaration is counted").toContainText(word, { timeout: 30_000 });
    await clickNow(go);
    await expect(page.locator(`.gs-combat[data-kind="${kind}"]`), "the game took it").toHaveCount(
      0,
      {
        timeout: 30_000,
      },
    );
    // Declared. The flag is not waited on: with nothing left to choose, the game can finish
    // the combat (damage, a dead blocker) before it is read, and the shot after shows that.
    return true;
  };

/**
 * Spec 0199: the cancelled activation left nothing behind (the mana back, the card unchanged).
 * The page piles like lands into one card ("+5"), so the browser reads "none of the seat's
 * lands tapped" where the Lab counts `lands` untapped cards.
 */
const refunded: StepHandler = async (ctx: Ctx, step: Step) => {
  const s = step as Custom;
  const page = ctx.pages[s.seat ?? 1];
  if (await busy(page)) return false;
  if ((await tableCard(page, s.what ?? "").count()) === 0) return false;
  const lands = (tapped: boolean) =>
    page
      .locator(
        `.bf-cards button[data-object-id][data-zone^="viewer:land"][data-tapped="${tapped}"]`,
      )
      .count();
  return (await lands(true)) === 0 && (await lands(false)) > 0;
};

/** Spec 0199: the new face on both seats' tables. */
const became: StepHandler = async (ctx: Ctx, step: Step) => {
  const s = step as Custom;
  for (const seat of [1, 2] as const)
    if ((await tableCard(ctx.pages[seat], s.what ?? "").count()) === 0) return false;
  return true;
};

/** Spec 0207: the other player's report of a card that changed in place; none for the one who did it. */
const reported: StepHandler = async (ctx: Ctx, step: Step) => {
  const s = step as Custom;
  const seat = s.seat ?? 2;
  const report = ctx.pages[seat]
    .locator(".gs-reveal")
    .filter({ has: ctx.pages[seat].locator(".gs-reveal-said", { hasText: s.said ?? "" }) });
  if ((await report.count()) === 0) return false;
  await expect(
    report.locator("[data-revealed-id] .gs-reveal-to"),
    "no place tag on the card: nothing moved",
  ).toHaveCount(0);
  if (s.mark)
    await expect(report.locator(`.gs-reveal-mark-${s.mark}`), "the color's plate").toHaveCount(1);
  const other = ctx.pages[seat === 1 ? 2 : 1].locator(".gs-reveal-said", { hasText: s.said ?? "" });
  await expect(other, "the player who did it gets no window").toHaveCount(0);
  return true;
};

/** Spec 0199: the card's close-up, from both seats, shot, then shut. */
const closeUp: StepHandler = async (ctx: Ctx, step: Step) => {
  const s = step as Custom;
  for (const seat of [1, 2] as const) {
    const page = ctx.pages[seat];
    const card = tableCard(page, s.what ?? "");
    if ((await card.count()) === 0) return false;
    const inspect = page.locator(".gs-inspect");
    await card.click({ button: "right" });
    await expect(inspect, `${s.what}'s close-up opens`).toBeVisible({ timeout: 10_000 });
    ctx.shots.push(await shoot(page, ctx.recipe, s.moment ?? "close-up", seat, "live"));
    await page.keyboard.press("Escape");
    await expect(inspect, "the close-up shuts").toHaveCount(0, { timeout: 10_000 });
  }
  return true;
};

export const STEPS: Record<string, StepHandler> = {
  click,
  "pay-asked": payAskedStep,
  "cast-from": castFrom,
  "answer-kind": answerKind,
  "answer-any": answerAny,
  settle,
  stacked,
  "turn-over": turnOver,
  "attack-with": declare("declareAttackers"),
  "block-with": declare("declareBlockers"),
  refunded,
  became,
  "close-up": closeUp,
  reported,
};
