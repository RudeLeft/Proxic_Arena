// Phase 12 Gate 9 (Decisions 8, 66, 67) -- the browser half of a behaviour-group recipe.
//
// A recipe (scripts/phase12/recipes/recipe.schema.json) is played in a REAL game on the
// local stack, with real clicks through the existing helpers (TEST-003, TEST-012): the
// seats are dealt the recipe's hand, top and -- spec 0195 -- battlefield, then each step
// is done the way a player does it (the card's line in "List choices", a board card
// clicked as a target, the question's own buttons). Routine questions are answered the
// plain way (no attack, pay with the first source, pass). A "shoot" step takes the shot:
//
//   <SHOTS>/<group>--<moment>--seat<N>.png        the whole 1920x1080 page
//   <SHOTS>/<group>--<moment>--seat<N>.crop.png   the card's DOM rectangle (with a margin)
//   <SHOTS>/<group>--<moment>--seat<N>.json       the sidecar: groups, card id and name, rect, sha256
//
// A "replay" recipe (no question, target, cost or click -- Decision 67) is not clicked:
// its Lab game's recorded boards (scripts/lab_groups.py "shoot" -> <trace>.moments.json)
// are pushed into the real game page through routeWebSocket (match-given.spec.ts's
// pattern), each card given the real game's picture of the same name, and shot the same
// way, the sidecar saying `kind: "replay"`.
//
// A batch's own steps: frontend/e2e/groups-steps-N.ts exporting STEPS, by name, each
// `(ctx, step) => Promise<boolean>` (true when the step is over).

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, extname, join } from "node:path";
import { expect, type Locator, type Page, type WebSocketRoute } from "@playwright/test";
import { WholeBoards } from "../src/delta";
import {
  answer,
  answerCardTray,
  choices,
  clearEverything,
  clickNow,
  csrfOf,
  discardIfAsked,
  isAsked,
  matchPanel,
  PAYING,
  passButton,
  passCombat,
  realClick,
  type SeatDeal,
} from "./match-helpers";

export type SeatRecipe = {
  deck?: [string, number][];
  fill?: string;
  hand?: string[];
  top?: string[];
  battlefield?: string[];
  contraptions?: string[];
  attractions?: string[];
  dice?: string[];
};
export type Step = {
  seat?: 1 | 2;
  cast?: string;
  activate?: string;
  contains?: string;
  play?: string;
  target?: string;
  answer?: string;
  pay?: true;
  attack?: string[];
  block?: string[];
  pass?: "resolved" | "turn";
  shoot?: string;
  custom?: string;
};
/**
 * One check, in the Lab's words (scripts/phase12/steps_batch3.py): {"player": 1,
 * "handCount": 0}, {"player": 2, "life": 17}, {"player": 1, "graveyardCount": 3},
 * {"card": "Hill Giant", "zone": "battlefield", "power": 5}, {"absent": "Hill Giant"},
 * any of them with "op": "ge" | "le". Other keys are the batch's own (stack, turnAtLeast...).
 */
export type LiveCheck = { [key: string]: string | number | boolean | undefined };
export type Recipe = {
  group: string;
  also?: string[];
  card: string;
  seat1?: SeatRecipe;
  seat2?: SeatRecipe;
  screen?: "live" | "replay";
  maxTurn?: number;
  /** The deck fixture both seats bring when the batch's cards do not fit one deck. */
  fixture?: string;
  /** The seat that plays first (default 1). */
  first?: 1 | 2;
  steps: Step[];
  witness: {
    question?: string;
    report?: string;
    field?: string;
    stack?: string;
    player?: string;
    move?: string;
    moved?: string;
    card?: string;
    hidden?: "seat1" | "seat2";
  };
  notes?: string;
};
export type Shot = {
  groups: string[];
  card: string;
  cardId: string | null;
  rect: { x: number; y: number; width: number; height: number } | null;
  seat: 1 | 2;
  moment: string;
  kind: "live" | "replay";
  file: string;
  crop: string | null;
  sha256: string;
  at: string;
};
export type Pages = { 1: Page; 2: Page };
export type Ctx = {
  pages: Pages;
  recipe: Recipe;
  batch: string;
  shots: Shot[];
  mark: Record<string, unknown>;
};
/**
 * A custom step: true when done, false when its moment has not come yet (the game goes
 * on), or the reason it failed (spec 0260 item 7: the game ends at once, with it).
 */
export type StepHandler = (ctx: Ctx, step: Step) => Promise<boolean | string>;

/** Where the shots go: PROXIC_GROUP_SHOTS (the owner's local/notes/phase-12/shots/gate-9-groups/), else test-results. */
export const SHOTS =
  process.env.PROXIC_GROUP_SHOTS ?? join(process.cwd(), "test-results", "gate-9-groups");
/** Where the Lab's recorded boards are (the traces folder check-groups.py wrote). */
export const MOMENTS = process.env.PROXIC_GROUP_MOMENTS ?? "";

const RECIPES = join(process.cwd(), "..", "scripts", "phase12", "recipes");
export const ROUTINE = new Set([
  "mulliganKeepHand",
  "chooseStartingPlayer",
  "applyManaToCost",
  "confirmPayment",
  "chooseManaAbility",
  "chooseSpellAbilityToPlay",
  "declareAttackers",
  "declareBlockers",
  "chooseCardsToDiscardToMaximumHandSize",
]);
/** A window the page draws with no data-kind ("weren't blocked", optional costs): never routine. */
export const UNKINDED = "window";
/** Discarding to hand size (spec 0061): the act button, its group carrying the kind. */
const DISCARDING = "chooseCardsToDiscardToMaximumHandSize";
const TARGETS =
  '[data-kind="chooseTargetsFor"], [data-kind="chooseSingleEntityForEffect"], [data-kind="chooseEntitiesForEffect"], [data-kind="chooseCardsForEffect"]';

/** A batch's recipes (none when the batch has no file yet). */
export function recipesOf(batch: string): Recipe[] {
  const file = join(RECIPES, `groups-${batch}.json`);
  if (!existsSync(file)) return [];
  return (JSON.parse(readFileSync(file, "utf8")) as { recipes: Recipe[] }).recipes;
}

/** The standard steps, and a batch's own from groups-steps-N.ts (by naming convention). */
export async function loadSteps(batch: string): Promise<Record<string, StepHandler>> {
  const file = join(process.cwd(), "e2e", `groups-steps-${batch}.ts`);
  if (!existsSync(file)) return { ...BUILTIN };
  const mod = (await import(`./groups-steps-${batch}.ts`)) as {
    STEPS?: Record<string, StepHandler>;
  };
  return { ...BUILTIN, ...(mod.STEPS ?? {}) };
}

/**
 * {"custom": "answerButton", "label": "No"}: a yes/no question answered by its button's
 * word -- a confirm the routine would answer the first way, or a window only the real
 * client opens ("browser": true, the order of two triggers, a "Pay 2 life?" offer, which
 * the Lab's worker answers by itself). Made standard from Batch 3's own step; the Lab half
 * is scripts/lab_groups.py's answer_button.
 */
const answerButton: StepHandler = async (ctx, step) => {
  const label = (step as Step & { label?: string }).label ?? "";
  const page = ctx.pages[step.seat ?? 1];
  const button = page
    .locator(".gs-win button, .gs-question button")
    .filter({ hasText: new RegExp(`^\\s*${label}\\s*$`, "i") });
  if ((await button.count()) === 0) return false;
  return realClick(page, button.first());
};

const BUILTIN: Record<string, StepHandler> = { answerButton };

const same = (have: number, want: number, op: unknown) =>
  op === "ge" ? have >= want : op === "le" ? have <= want : have === want;

const numberIn = async (where: Locator): Promise<number | null> => {
  if ((await where.count()) === 0) return null;
  const n = /-?\d+/.exec((await where.first().textContent()) ?? "");
  return n ? Number(n[0]) : null;
};

/**
 * What the page shows against one check: null when it holds, else what it shows instead;
 * "unread" for a check this driver does not read on screen (the batch's own step does).
 * A player's own numbers are read from that player's page (the viewer's side).
 */
async function liveCheck(pages: Pages, c: LiveCheck): Promise<string | null> {
  const op = c["op"];
  if (typeof c["player"] === "number") {
    const page = pages[c["player"] === 2 ? 2 : 1];
    const fields: [string, () => Promise<number | null>][] = [
      ["handCount", async () => page.locator('[data-zone="viewer:hand"]').count()],
      ["life", () => numberIn(page.locator(".gs-seat-viewer .gs-life-n"))],
      ...(["library", "graveyard", "exile"] as const).map(
        (z): [string, () => Promise<number | null>] => [
          `${z}Count`,
          () =>
            numberIn(page.locator(`[data-zone-tile="viewer:${z}"] .gs-zone-n:not(.gs-zone-was)`)),
        ],
      ),
    ];
    const read = fields.filter(([key]) => typeof c[key] === "number");
    if (read.length === 0) return "unread";
    for (const [key, get] of read) {
      const have = await get();
      if (have === null || !same(have, c[key] as number, op))
        return `seat ${c["player"]}'s ${key} is ${have ?? "not shown"}, wanted ${String(op ?? "")}${String(c[key])}`;
    }
    return null;
  }
  const zone = c["zone"] ?? "battlefield";
  if (typeof c["absent"] === "string" && zone === "battlefield") {
    const n = await tableCards(pages[1], c["absent"]).count();
    return n === 0 ? null : `${c["absent"]} is still on the battlefield`;
  }
  if (typeof c["card"] === "string" && zone === "battlefield") {
    const cards = tableCards(pages[1], c["card"]);
    if ((await cards.count()) === 0) return `${c["card"]} is not on the battlefield`;
    const want = (["power", "toughness"] as const).filter((k) => typeof c[k] === "number");
    if (want.length === 0) return null;
    const pts = await cards.locator(".bf-pt").allTextContents();
    for (const pt of pts) {
      const [p, t] = pt.split("/").map((x) => Number(x.trim()));
      if (want.every((k) => same(k === "power" ? p! : t!, c[k] as number, op))) return null;
    }
    return `${c["card"]} shows ${pts.join(", ") || "no power"}, wanted ${want.map((k) => `${k} ${String(op ?? "")}${String(c[k])}`).join(", ")}`;
  }
  return "unread";
}

/**
 * The checks a step names that the page can show, held within [ms]; fails the test saying
 * what the page shows instead (a hand count of 1 where the Lab held 0 is a finding, not a
 * flake). The unread ones are left to the batch's own step.
 */
export async function liveChecks(pages: Pages, checks: LiveCheck[], ms = 15_000) {
  const until = Date.now() + ms;
  let wrong: string[];
  for (;;) {
    wrong = [];
    for (const c of checks) {
      const seen = await liveCheck(pages, c);
      if (seen !== null && seen !== "unread") wrong.push(seen);
    }
    if (wrong.length === 0 || Date.now() > until) break;
    await pages[1].waitForTimeout(250);
  }
  expect(wrong, `the page does not show the step's checks: ${wrong.join("; ")}`).toEqual([]);
}

/** The deal startAMatch queues: seat 1 is the host. */
export function dealOf(recipe: Recipe): { host: SeatDeal; guest: SeatDeal } {
  // Only the parts a recipe names: the e2e tsconfig has exactOptionalPropertyTypes on.
  const seat = (s?: SeatRecipe): SeatDeal => ({
    ...(s?.hand ? { hand: s.hand } : {}),
    ...(s?.top ? { top: s.top } : {}),
    ...(s?.battlefield ? { battlefield: s.battlefield } : {}),
    // Spec 0219 -- the random picks and dice, fixed as in the Lab.
    ...(s?.contraptions ? { contraptions: s.contraptions } : {}),
    ...(s?.attractions ? { attractions: s.attractions } : {}),
    ...(s?.dice ? { dice: s.dice } : {}),
  });
  return { host: seat(recipe.seat1), guest: seat(recipe.seat2) };
}

/** The cards on the table (not in a hand, not on the stack), by name. */
const tableCards = (page: Page, name: string): Locator =>
  page
    .locator('.bf-cards button.bf-card:not([data-zone$=":hand"]):not([data-zone="stack"])')
    .filter({ hasText: name });

/** A card on the table (not in a hand, not on the stack: Batch 3), by name. */
export const tableCard = (page: Page, name: string): Locator => tableCards(page, name).first();

/** The page still: its pictures fetched and drawn, no animation running, then a beat. */
export async function still(page: Page) {
  await page.waitForLoadState("networkidle", { timeout: 8_000 }).catch(() => undefined);
  await page
    .waitForFunction(() => [...document.images].every((i) => i.complete), undefined, {
      timeout: 8_000,
    })
    .catch(() => undefined);
  await page
    .waitForFunction(
      () =>
        document.getAnimations().filter((a) => {
          if (a.playState !== "running") return false;
          // Batches 1-2: the act button's countdown ring (and the stack's move ring) runs
          // for the whole priority clock, and breathing glows never end: neither is motion
          // a shot waits for.
          const name = (a as CSSAnimation).animationName ?? "";
          if (name === "gs-coin-drain") return false;
          return a.effect?.getTiming().iterations !== Infinity;
        }).length === 0,
      undefined,
      { timeout: 8_000 },
    )
    .catch(() => undefined);
  await page.waitForTimeout(400);
}

const sha = (file: string) => createHash("sha256").update(readFileSync(file)).digest("hex");
const safe = (code: string) => code.replace(/[^A-Za-z0-9-]+/g, "_");

/**
 * The shot, its card crop and its sidecar. [settle] false (spec 0206): taken as it stands, for
 * a moment that lasts only while its own animation runs (a wrong click's note fades in about
 * three seconds, and waiting for the page to be still waits it out).
 */
export async function shoot(
  page: Page,
  recipe: Recipe,
  moment: string,
  seat: 1 | 2,
  kind: "live" | "replay",
  settle = true,
): Promise<Shot> {
  mkdirSync(SHOTS, { recursive: true });
  if (settle) await still(page);
  const base = join(SHOTS, `${safe(recipe.group)}--${safe(moment)}--seat${seat}`);
  const file = `${base}.png`;
  await page.screenshot({ path: file });
  const name = recipe.witness.card ?? recipe.card;
  const card = page
    .locator(`button.bf-card, [data-zone="stack"]`)
    .filter({ hasText: name })
    .first();
  let rect: Shot["rect"] = null;
  let cardId: string | null = null;
  let crop: string | null = null;
  if ((await card.count()) > 0) {
    rect = await card.boundingBox();
    cardId = await card.getAttribute("data-object-id");
    if (rect) {
      const m = 24;
      const clip = {
        x: Math.max(0, rect.x - m),
        y: Math.max(0, rect.y - m),
        width: rect.width + 2 * m,
        height: rect.height + 2 * m,
      };
      crop = `${base}.crop.png`;
      await page.screenshot({ path: crop, clip });
    }
  }
  const shot: Shot = {
    groups: [recipe.group, ...(recipe.also ?? [])],
    card: name,
    cardId,
    rect,
    seat,
    moment,
    kind,
    file,
    crop,
    sha256: sha(file),
    at: new Date().toISOString(),
  };
  writeFileSync(`${base}.json`, JSON.stringify(shot, null, 1));
  return shot;
}

/** The seats a moment is shot from: the step's, and the other too when the group hides something. */
function shotSeats(recipe: Recipe, step: Step): (1 | 2)[] {
  const first = step.seat ?? 1;
  return recipe.witness.hidden ? [first, first === 1 ? 2 : 1] : [first];
}

/**
 * The kind of the question on this page now, or "" (priority, nothing asked). A window
 * with no data-kind (a yes/no with no card to know it by: "weren't blocked", optional
 * costs) is [UNKINDED]; the trigger-order tray, which has none either, is answered by
 * answerCardTray and so is not counted here.
 */
export async function askedKind(page: Page): Promise<string> {
  const kinds = await page
    .locator(
      ".gs-question[data-kind], .gs-win[data-kind], .gs-your-move[data-kind], .gs-combat[data-kind]",
    )
    .evaluateAll((els) => els.map((e) => e.getAttribute("data-kind") ?? ""));
  if (kinds[0]) return kinds[0];
  if ((await page.locator("button.gs-act-discard").count()) > 0) return DISCARDING;
  const bare = page.locator(
    '.gs-win:not([data-kind]):not([aria-label="Choose the order your triggers resolve in"])',
  );
  if ((await bare.count()) > 0) return UNKINDED;
  return "";
}

/** Whether a spell or ability is being paid for on either page (pass "resolved" waits it out). */
const paying = async (pages: Pages) =>
  (await pages[1].locator(PAYING).count()) + (await pages[2].locator(PAYING).count()) > 0;

const stackCount = (page: Page) => page.locator('[data-zone="stack"]').count();

/** One option of "List choices" whose label starts with [name] and passes [ok]; clicked. */
async function pickListed(
  page: Page,
  name: string,
  ok: (label: string) => boolean,
): Promise<boolean> {
  const options = await choices(page);
  const labels = await options.allTextContents();
  const i = labels.findIndex((l) => l.trim().startsWith(name) && ok(l));
  if (i < 0) return false;
  return answer(options.nth(i));
}

/**
 * A card picked in a card tray (a target in a graveyard, a card from a hand or a search):
 * the tile whose name holds [name] (any tile when none), then the tray's Done when it has
 * one to press. Real clicks, as every step.
 */
async function pickTile(page: Page, name?: string): Promise<boolean> {
  const tray = matchPanel(page).locator(".gs-win.gs-tray").first();
  if ((await tray.count()) === 0) return false;
  let tile = tray.locator("button.gs-win-tile:not(:disabled)");
  if (name) tile = tile.filter({ has: page.locator(".gs-win-tile-name", { hasText: name }) });
  if ((await tile.count()) === 0) return false;
  if (!(await answer(tile.first()))) return false;
  await page.waitForTimeout(300);
  const done = tray.locator("button.gs-win-btn-main:not(:disabled)");
  if ((await done.count()) > 0) await answer(done.first());
  return true;
}

/**
 * A tray that takes several cards (Intuition's "up to three ... two more needed"): once one
 * is picked, Done when it can be pressed, else the next card not picked yet. (The helpers'
 * answerCardTray clicks the first tile each time, which takes the picked one back.)
 */
async function trayMore(page: Page): Promise<boolean> {
  const tray = matchPanel(page).locator(".gs-win.gs-tray:has(.gs-win-tile-picked)").first();
  if ((await tray.count()) === 0) return false;
  const done = tray.locator("button.gs-win-btn-main:not(:disabled)");
  if ((await done.count()) > 0) return answer(done.first());
  const next = tray.locator('button.gs-win-tile:not(:disabled):not([aria-pressed="true"])');
  return (await next.count()) > 0 && answer(next.first());
}

/**
 * Batches 1-2: the combat button was clicked before the page had counted the attackers
 * ("No attacks" still on it), and the attack went through empty. It is clicked once it
 * says "Attack with one" / "Block with one" and is not waiting for a target (W-14).
 */
async function counted(combat: Locator, words: RegExp) {
  await expect(combat.first()).toHaveText(words, { timeout: 10_000 });
  await expect(combat.first()).toBeEnabled({ timeout: 10_000 });
}

/**
 * The words of each listed choice: its text, else its accessible name -- a colour choice is a
 * mana symbol with no text, named by its aria-label ("white"), spec 0199's Specialize colour.
 */
export async function labelsOf(options: Locator): Promise<string[]> {
  return options.evaluateAll((els) =>
    els.map((e) => (e.textContent ?? "").trim() || (e.getAttribute("aria-label") ?? "")),
  );
}

/** The step for this seat's page, if the page shows its moment; true when it was done. */
async function act(ctx: Ctx, seat: 1 | 2, step: Step): Promise<boolean> {
  const page = ctx.pages[seat];
  if ((step.seat ?? 1) !== seat) return false;
  const kind = await askedKind(page);
  // Spec 0199: a combat declaration is no moment to cast or use a card, and opening "List
  // choices" over it hid the routine's "No attacks", so a card used again in the second main
  // phase (Specialize, taken back in the first) waited at combat for ever.
  if ((step.cast || step.activate || step.play) && /^declare(Attackers|Blockers)$/.test(kind))
    return false;
  if (step.cast) return pickListed(page, step.cast, (l) => !/Play land/.test(l));
  if (step.activate)
    return pickListed(page, step.activate, (l) => !step.contains || l.includes(step.contains));
  if (step.play) return pickListed(page, step.play, (l) => /Play land/.test(l));
  if (step.target) {
    if ((await page.locator(TARGETS).count()) === 0) return false;
    if (step.target === "opponent" || step.target === "you") {
      const side = step.target === "opponent" ? ".gs-seat-opponent" : ".gs-seat-viewer";
      const life = page.locator(`${side} .gs-life.gs-choosable`);
      if ((await life.count()) === 0) return false;
      return realClick(page, life.first());
    }
    const card = page
      .locator('.bf-cards button.bf-card[data-choosable="true"]')
      .filter({ hasText: step.target })
      .first();
    if ((await card.count()) > 0 && (await realClick(page, card))) return true;
    if (await pickListed(page, step.target, () => true)) return true;
    return pickTile(page, step.target);
  }
  if (step.pay) {
    if ((await page.locator(PAYING).count()) === 0) return false;
    const options = await choices(page);
    return answer(options.first());
  }
  if (step.answer) {
    if (!kind || ROUTINE.has(kind)) return false;
    if (step.answer === "none") {
      // The window's own Pass (Mox Diamond's "up to one, or pass"), else the act button's.
      const own = page
        .locator(".gs-win button, .gs-question button")
        .filter({ hasText: /^\s*(Pass|No)\s*$/i });
      return answer(((await own.count()) > 0 ? own : passButton(page)).first());
    }
    const options = await choices(page);
    const labels = await labelsOf(options);
    const i =
      step.answer === "first"
        ? 0
        : step.answer === "last"
          ? labels.length - 1
          : labels.findIndex((l) => l.includes(step.answer!));
    if (i < 0 || labels.length === 0) {
      // No line in the choices list: a card tray asks (a card from a hand, a search).
      const named = step.answer === "first" || step.answer === "last" ? undefined : step.answer;
      return pickTile(page, named);
    }
    return answer(options.nth(i));
  }
  if (step.attack) {
    const combat = matchPanel(page).locator("button.gs-act-combat");
    if ((await combat.count()) === 0) return false;
    for (const name of step.attack) await realClick(page, tableCard(page, name));
    const life = page.locator(".gs-seat-opponent .gs-life.gs-choosable");
    if ((await life.count()) > 0) await realClick(page, life.first());
    await counted(combat, /Attack with/);
    await clickNow(combat);
    return true;
  }
  if (step.block) {
    // Blocker then attacker, in pairs: [blocker, attacker, blocker, attacker...].
    const combat = matchPanel(page).locator("button.gs-act-combat");
    if ((await combat.count()) === 0) return false;
    for (const name of step.block) await realClick(page, tableCard(page, name));
    await counted(combat, /Block with/);
    await clickNow(combat);
    return true;
  }
  return false;
}

/**
 * What nobody's step is about: no attack or block, discard to hand size (the first cards),
 * pay the first way and say yes to a payment's confirmation, the first answer to any other
 * question (as the Lab's DEFAULT gives a mandatory one), else pass.
 */
/**
 * An optional cost (buyback, kicker, bargain) no step is about is not paid, as the
 * Lab's DEFAULT does: its window's "No" casts the spell without it (spec 0042). Paying the
 * first one instead can make the spell unaffordable (Capsize's buyback with three Islands).
 */
async function declineOptionalCost(page: Page, kinded = false): Promise<boolean> {
  // Its window carries data-kind "chooseOptionalCosts" (the rerun's Capsize: the routine
  // took that for any question and paid the buyback); a kind-less one is known by being
  // asked while the spell is cast (spec 0044's casting card is up), which the other
  // kind-less yes/no ("weren't blocked") never is.
  if (!kinded && (await page.locator(".gs-cast:not(.gs-cast-leaving)").count()) === 0) return false;
  const no = page.locator(".gs-win").getByRole("button", { name: "No", exact: true });
  if ((await no.count()) > 0) return answer(no.first());
  // Spec 0042: the window's pass word is "No"; it may be the act button's.
  return kinded && answer(passButton(page).first());
}

export async function routine(page: Page, mayPass = true): Promise<"answered" | "passed" | ""> {
  const panel = matchPanel(page);
  if ((await panel.locator("button.gs-act-combat").count()) > 0) {
    await passCombat(page);
    return "passed";
  }
  if (await discardIfAsked(page)) return "answered";
  if ((await page.locator(PAYING).count()) > 0) {
    const options = await choices(page);
    if (await answer(options.first())) return "answered";
  }
  const kind = await askedKind(page);
  if (
    (kind === UNKINDED || kind === "chooseOptionalCosts") &&
    (await declineOptionalCost(page, kind === "chooseOptionalCosts"))
  )
    return "answered";
  if (kind === "confirmPayment" || kind === UNKINDED || (kind && !ROUTINE.has(kind))) {
    if ((await trayMore(page)) || (await answerCardTray(page))) return "answered";
    const options = await choices(page);
    if ((await options.count()) > 0 && (await answer(options.first()))) return "answered";
    const main = page.locator(".gs-win button.gs-win-btn-main:not(:disabled)");
    if ((await main.count()) > 0 && (await answer(main.first()))) return "answered";
  }
  if (!mayPass) return "";
  await answer(passButton(page).first());
  return "passed";
}

/**
 * Batches 1-2: after the last mana is paid or a trigger's target answered, the page still
 * shows the Pass of a moment ago, and the next round passed it -- the spell or trigger not
 * yet on the stack, the seat's priority gone with it. A seat that has just answered is not
 * passed until its page has had [SETTLE_MS] to catch up.
 */
const SETTLE_MS = 900;
const ORDER_TRAY = '.gs-win.gs-tray[aria-label="Choose the order your triggers resolve in"]';
const settled = (ctx: Ctx, seat: 1 | 2) =>
  Date.now() >= ((ctx.mark[`settle${seat}`] as number | undefined) ?? 0);
const answered = (ctx: Ctx, seat: 1 | 2) => {
  ctx.mark[`settle${seat}`] = Date.now() + SETTLE_MS;
};

/**
 * Batches 1-2: a match that fails at startup (LAB_DEAL_REFUSED, GAME_START_FAILED) shows
 * no pregame at all, and the test sat until the 15-minute kill. The host's current match
 * is read every few seconds: gone (a failed match is no longer current) for [goneMs], or
 * FAILED_*, and it is thrown at once, saying so ("startup:" -- not worth a retry).
 */
async function failedAtStartup(host: Page, since: { gone: number | null }, goneMs = 20_000) {
  const res = await host.request.get("/api/matches/current").catch(() => null);
  if (!res?.ok()) return;
  const body = (await res.json().catch(() => null)) as {
    match: { status: string; failureCode?: string | null } | null;
  } | null;
  if (!body) return;
  const m = body.match;
  if (m && (m.status.startsWith("FAILED") || m.failureCode))
    throw new Error(`startup: the match failed (${m.status} ${m.failureCode ?? ""})`);
  if (m) {
    since.gone = null;
    return;
  }
  since.gone ??= Date.now();
  if (Date.now() - since.gone > goneMs)
    throw new Error("startup: no match is running (it failed at startup: see the server log)");
}

/** Batches 1-2: a call that flakes under load (clearEverything's JSON, rooms/current), again with backoff. */
export async function withRetry<T>(what: string, fn: () => Promise<T>, tries = 4): Promise<T> {
  let last: unknown = null;
  for (let n = 0; n < tries; n++) {
    try {
      return await fn();
    } catch (e) {
      last = e;
      console.log(`gate 9: ${what} failed (try ${n + 1}): ${String(e).slice(0, 200)}`);
      await new Promise((r) => setTimeout(r, 1000 * 2 ** n));
    }
  }
  throw last;
}

/** clearEverything, retried with backoff. */
export const clearAll = (page: Page) => withRetry("clearEverything", () => clearEverything(page));

/**
 * Batches 1-2: sharedDeck reuses the host's deck of the package's name, so a fixture that
 * changed was never imported again. The package's sha256 is kept per stack in
 * test-results/gate-9-decks/; when it differs (or on a run's first use, test-results being
 * cleared), the host's decks of that name are deleted first, and sharedDeck imports anew.
 */
export async function freshDeck(host: Page, pkg: string) {
  const name = basename(pkg, extname(pkg));
  const dir = join(process.cwd(), "test-results", "gate-9-decks");
  const stack = new URL(host.url() || "http://x").port || "default";
  const mark = join(dir, `${stack}-${name}.sha256`);
  const now = sha(pkg);
  if (existsSync(mark) && readFileSync(mark, "utf8") === now) return;
  const headers = { "X-CSRF-Token": await csrfOf(host) };
  const library = (await (await host.request.get("/api/decks")).json()) as {
    mine: { deckId: string; displayName: string }[];
  };
  for (const deck of library.mine.filter((d) => d.displayName === name))
    await host.request.delete(`/api/decks/${deck.deckId}`, { headers });
  mkdirSync(dir, { recursive: true });
  writeFileSync(mark, now);
}

/**
 * The pregame, with the recipe's seat 1 (the host) playing first, as in the Lab: whoever
 * wins the roll is asked "Play first or draw first" -- the host answers "Play first", the guest
 * "Draw first". Every hand is kept; the other pregame questions take their first answer.
 */
export async function groupPregame(host: Page, guest: Page, first: 1 | 2 = 1, ms = 300_000) {
  const pregame =
    /Keep this hand|Play first or draw first|Put a card back|Begin with it on the battlefield/;
  const deadline = Date.now() + ms;
  const since = { gone: null as number | null };
  let asked = 0;
  while (Date.now() < deadline) {
    if (
      (await matchPanel(host)
        .getByText(/The game is running/)
        .count()) > 0
    )
      return;
    if (Date.now() - asked > 3_000) {
      asked = Date.now();
      await failedAtStartup(host, since);
    }
    let acted = false;
    for (const page of [host, guest]) {
      const heading = matchPanel(page).getByRole("heading", { name: pregame });
      if ((await heading.count()) === 0) continue;
      const options = await choices(page);
      const labels = (await options.allTextContents()).map((l) => l.trim());
      if (labels.length === 0) continue;
      // The recipe's "first" seat plays first, whoever won the roll (seat 1 is the host).
      const want = (page === host) === (first === 1) ? "Play first" : "Draw first";
      const i = labels.findIndex((l) => l.startsWith(want));
      acted = await answer(options.nth(i >= 0 ? i : 0));
      break;
    }
    await host.waitForTimeout(acted ? 60 : 100);
  }
  throw new Error("the pregame did not end within its time");
}

/**
 * Play a live recipe: every step by real clicks, the routine answered plainly, the shots
 * taken at each "shoot". Fails (with the step it stopped at) when the deadline passes.
 */
export async function playLive(
  pages: Pages,
  recipe: Recipe,
  batch: string,
  custom: Record<string, StepHandler>,
  deadlineMs = 300_000,
): Promise<Shot[]> {
  const ctx: Ctx = { pages, recipe, batch, shots: [], mark: {} };
  const deadline = Date.now() + deadlineMs;
  let i = 0;
  let seenStack = false;
  let passed = false;
  let turnAt: string | null = null;
  // Batches 1-2: the rolling number's text holds the old digits while it rolls, and a
  // [data-turn] elsewhere can be stale; the header's own data-turn is the turn now.
  const turnOf = async () =>
    (await pages[1]
      .locator(".gs-turn[data-turn]")
      .first()
      .getAttribute("data-turn")
      .catch(() => null)) ?? "";
  while (i < recipe.steps.length) {
    expect(
      Date.now() < deadline,
      `${recipe.group}: stuck at step ${i + 1} ${JSON.stringify(recipe.steps[i])}`,
    ).toBe(true);
    const step = recipe.steps[i]!;
    // A shot just before an "answer" is the question's own moment: it waits, the routine
    // (paying, passing) going on, until the answering seat is asked a question that is not.
    const next = recipe.steps[i + 1];
    const waitsForQuestion =
      step.shoot !== undefined &&
      next?.answer !== undefined &&
      !(await askedKind(pages[next.seat ?? 1]).then((k) => k !== "" && !ROUTINE.has(k)));
    if (step.shoot && !waitsForQuestion) {
      for (const seat of shotSeats(recipe, step))
        ctx.shots.push(await shoot(pages[seat], recipe, step.shoot, seat, "live"));
      i += 1;
      continue;
    }
    if (step.pass) {
      const stacks = [await stackCount(pages[1]), await stackCount(pages[2])];
      if (stacks.some((n) => n > 0)) seenStack = true;
      // Never while a spell is still being paid for: it is not on the stack yet.
      if (
        step.pass === "resolved" &&
        (seenStack || passed) &&
        stacks.every((n) => n === 0) &&
        !(await paying(pages))
      ) {
        i += 1;
        seenStack = passed = false;
        continue;
      }
      if (step.pass === "turn") {
        const now = await turnOf();
        if (turnAt === null) turnAt = now;
        else if (now !== turnAt) {
          i += 1;
          turnAt = null;
          continue;
        }
      }
    }
    if (step.custom) {
      const handler = custom[step.custom];
      expect(handler, `custom step ${step.custom} is in no groups-steps-${batch}.ts`).toBeTruthy();
      const done = await handler!(ctx, step);
      if (typeof done === "string")
        throw new Error(`${recipe.group}: step ${i + 1} (${step.custom}) failed: ${done}`);
      if (done) {
        // The numbers the batch's step does not read (Batch 3: hand count, life, power).
        // (Not on Step: a batch's own step types its "check" its own way, Batch 3's Check.)
        const checks = (step as { check?: LiveCheck[] }).check;
        if (checks) await liveChecks(pages, checks);
        i += 1;
        continue;
      }
    }
    let moved = false;
    for (const seat of [1, 2] as const) {
      const page = pages[seat];
      // The trigger-order tray ("Which resolves first?") is neither a question nor has a
      // Pass: it was never answered (Palace Jailer, Batches 1-2). It counts as asked, and the
      // routine's answerCardTray takes the suggested order.
      const asking =
        (await isAsked(page)) ||
        (await matchPanel(page).getByRole("button", { name: "Pass" }).count()) > 0 ||
        (await page.locator(ORDER_TRAY).count()) > 0;
      if (!asking) continue;
      if (!step.pass && !step.custom && (await act(ctx, seat, step))) {
        answered(ctx, seat);
        i += 1;
        moved = true;
        break;
      }
      // Gate 9 closure (MECH:Assimilate): "resolved" stops once the stack it saw is resolved.
      // The page's stack card is still leaving while Forge has already given the active seat
      // priority again on an empty stack; passing that priority went on into combat and the
      // next turn, so "this turn" was over (Assimilate the Wounded then had no legal target and
      // its target step waited for ever). This page's stack drawn empty, or its act button
      // saying anything but "Resolve" (stops.ts: that word only while the board's stack holds
      // something), with only priority asked (chooseSpellAbilityToPlay), is the empty stack: the seat is left alone for the
      // check at the top to move on. (The button's word can lag the board by a moment, so
      // the stack drawn on the page is read first.)
      if (step.pass === "resolved" && seenStack && !(await paying(pages))) {
        const word = (
          (await passButton(page)
            .first()
            .textContent({ timeout: 1_000 })
            .catch(() => null)) ?? ""
        ).trim();
        const empty = (await stackCount(page)) === 0 || (word !== "" && !/^Resolve/i.test(word));
        const now = await askedKind(page);
        if (empty && (now === "" || now === "chooseSpellAbilityToPlay")) continue;
      }
      if (step.pass && !(await paying(pages))) passed = true;
      // Never answer the very question the next step is about (nor the one being waited for).
      const kind = await askedKind(page);
      const theirs = recipe.steps[i + 1]?.answer !== undefined || step.answer !== undefined;
      if (
        theirs &&
        kind !== "" &&
        !ROUTINE.has(kind) &&
        seat === (recipe.steps[i + 1]?.seat ?? step.seat ?? 1)
      )
        break;
      // Nor the question a custom step waiting on this seat names by its kind (spec 0201:
      // CH-BID's "Top the bid?" was answered Yes -- the window's gold button -- in the moment
      // between the "asked" step looking and Pat's window arriving, so Pat topped the bid).
      // A yes/no without a kind counts when it shows the button the step names -- the same
      // test as the step's own (groups-steps-2.ts asked/confirm), so this only covers the race.
      const held = step.custom ? (step as { kind?: string; label?: string }) : null;
      if (held?.kind && seat === (step.seat ?? 1)) {
        const label = (held.label ?? "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const named =
          held.label !== undefined &&
          kind === UNKINDED &&
          (await page.getByRole("button", { name: new RegExp(`^${label}$`, "i") }).count()) > 0;
        if (kind === held.kind || named) continue;
      }
      if (await holdsAttackPriority(ctx, i, seat)) continue;
      const did = await routine(page, settled(ctx, seat));
      if (did === "answered") answered(ctx, seat);
      moved = did !== "";
    }
    await pages[1].waitForTimeout(moved ? 60 : 150);
  }
  return ctx.shots;
}

/**
 * Batch 3 (EF-COMBAT-CHANGE): a step that acts right after its seat's attack (Reconnaissance
 * on an attacker) is done in the declare-attackers step, where that seat gets priority once
 * the attackers are declared. The routine would pass that priority at once, before the
 * action's line is in "List choices"; so the seat is not passed for up to 10 s while it is
 * its turn's combat, and the step's act is tried again.
 */
async function holdsAttackPriority(ctx: Ctx, i: number, seat: 1 | 2): Promise<boolean> {
  const step = ctx.recipe.steps[i]!;
  const before = ctx.recipe.steps[i - 1];
  const acts = step.cast ?? step.activate ?? (step.custom === "castWith" ? "castWith" : undefined);
  if (!acts || !before?.attack || (step.seat ?? 1) !== seat || (before.seat ?? 1) !== seat)
    return false;
  const page = ctx.pages[seat];
  const combat =
    (await page.locator('.gs-steps[data-step="Combat"]').count()) > 0 &&
    (await page.locator(".gs-whose-mine").count()) > 0;
  if (!combat) return false;
  const key = `hold${i}`;
  if (ctx.mark[key] === undefined) ctx.mark[key] = Date.now() + 10_000;
  return Date.now() < (ctx.mark[key] as number);
}

// ------------------------------------------------------------------ replay

/**
 * A page's socket, said again: its own boards held while [holding] (match-given.spec.ts).
 * Every picture the server put on a card this page was shown is kept by the card's name
 * ([art]), so a replayed card wears its own picture even when the real board holds it no
 * longer (a spell resolved, a card drawn and played).
 */
export function relay(page: Page) {
  const r = {
    client: null as WebSocketRoute | null,
    lastSnap: "",
    seat: 0,
    holding: false,
    art: new Map<string, Card>(),
    send: (frame: unknown) => r.client?.send(JSON.stringify(frame)),
  };
  const whole = new WholeBoards();
  const learn = (snap: string) => {
    const state = (JSON.parse(snap) as { state: Board }).state;
    for (const z of ZONES)
      for (const c of (state[z] as Card[] | undefined) ?? [])
        if (c.name && c.art && !c["token"]) r.art.set(c.name, pictureOf(c));
  };
  return page
    .routeWebSocket("**/ws/matches/**", (ws) => {
      r.client = ws;
      const server = ws.connectToServer();
      server.onMessage((m) => {
        if (typeof m !== "string") return ws.send(m);
        if (/"MATCH_(SNAPSHOT|DELTA)"/.test(m)) {
          r.lastSnap = whole.take(m);
          r.seat = (JSON.parse(r.lastSnap) as { state: { seat: number } }).state.seat;
          learn(r.lastSnap);
          if (!r.holding) ws.send(r.lastSnap);
          return;
        }
        if (r.holding && /"(DECISION_|MATCH_ASKING)/.test(m)) return;
        ws.send(m);
      });
      ws.onMessage((m) => server.send(m));
    })
    .then(() => r);
}
export type Relay = Awaited<ReturnType<typeof relay>>;

type Card = Record<string, unknown> & { name?: string; art?: string };
type Board = Record<string, unknown>;
const ZONES = ["battlefield", "stack", "graveyard", "exile", "hand"] as const;
/** The picture fields the server puts on a card (MatchArt.wearing). */
const PICTURE = ["art", "crop", "backArt"] as const;
const pictureOf = (c: Card): Card => {
  const out: Card = {};
  for (const k of PICTURE) if (c[k]) (out as Record<string, unknown>)[k] = c[k];
  return out;
};

/** The recorded Lab boards of a replay recipe (scripts/lab_groups.py's moments file). */
export function momentsOf(
  batch: string,
  recipe: Recipe,
): { name: string; boards: Record<string, Board> }[] {
  const file = join(MOMENTS, `groups-${batch}-${safe(recipe.group)}.moments.json`);
  expect(
    existsSync(file),
    `no recorded Lab boards for ${recipe.group}: ${file} (run check-groups.py ${batch})`,
  ).toBe(true);
  return (
    JSON.parse(readFileSync(file, "utf8")) as {
      moments: { name: string; boards: Record<string, Board> }[];
    }
  ).moments;
}

/**
 * The Lab's card ids moved out of the real game's way ("card:58" -> "card:900058"): the
 * page keeps what it knows of a card by its id, so a Lab card that shared an id with a
 * real one was drawn with the real card's picture (Blood Moon as Raise the Alarm).
 */
export const LAB_ID_OFFSET = 900_000;
export function labIds<T>(lab: T): T {
  return JSON.parse(
    JSON.stringify(lab).replace(
      /"card:(\d+)"/g,
      (_, n: string) => `"card:${Number(n) + LAB_ID_OFFSET}"`,
    ),
  ) as T;
}

/**
 * The Lab board for one seat, put over that page's real board: the table, stack and piles
 * the Lab recorded, each card wearing the real game's picture of the same name (every
 * picture this page was shown, [art]; none when it never saw one -- never another card's);
 * the real page's own hand, players and names kept, the Lab's life, counters and states on them.
 */
export function replayBoard(
  real: string,
  lab: Board,
  revision: number,
  art: Map<string, Card> = new Map(),
): unknown {
  const snap = JSON.parse(real) as { state: Board };
  const seen = new Map(art);
  for (const z of ZONES)
    for (const c of (snap.state[z] as Card[] | undefined) ?? [])
      if (c.name && c.art && !c["token"]) seen.set(c.name, pictureOf(c));
  const ours = labIds(lab);
  const dress = (cards: unknown) =>
    ((cards as Card[] | undefined) ?? []).map((c) => {
      const bare: Card = { ...c };
      for (const k of PICTURE) delete bare[k];
      return c.name && seen.has(c.name) ? { ...bare, ...seen.get(c.name) } : bare;
    });
  for (const z of ["battlefield", "stack", "graveyard", "exile"] as const)
    snap.state[z] = dress(ours[z]);
  const labPlayers = (ours["players"] as Board[] | undefined) ?? [];
  snap.state["players"] = ((snap.state["players"] as Board[] | undefined) ?? []).map((p) => {
    const l = labPlayers.find((x) => x["seat"] === p["seat"]) ?? {};
    return {
      ...p,
      life: l["life"] ?? p["life"],
      counters: l["counters"] ?? [],
      states: l["states"] ?? [],
    };
  });
  for (const key of ["phase", "turn", "activeSeat", "action"])
    if (key in ours) snap.state[key] = ours[key];
  // Nobody holds priority on a replayed board: the real game's "Your move" is not drawn over it.
  snap.state["prioritySeat"] = null;
  snap.state["stateRevision"] = revision;
  return snap;
}

/** The frames that take the real game's question off a page (MatchHub's clearedMessage, MATCH_ASKING nobody). */
const quiet = (r: Relay) => {
  r.send({ protocolVersion: 1, type: "DECISION_CLEARED", messageId: `replay-${Date.now()}` });
  r.send({
    protocolVersion: 1,
    type: "MATCH_ASKING",
    seat: null,
    messageId: `replay-a-${Date.now()}`,
  });
};

/** Where a recorded board holds the card: a zone the page draws ("battlefield", "stack"), or null. */
function zoneOf(lab: Board | undefined, name: string): string | null {
  for (const z of ["battlefield", "stack"] as const)
    if (((lab?.[z] as Card[] | undefined) ?? []).some((c) => c.name === name)) return z;
  return null;
}

/** Push each recorded moment into both real pages and shoot it, labelled replay. */
export async function playReplay(
  pages: Pages,
  relays: { 1: Relay; 2: Relay },
  recipe: Recipe,
  batch: string,
) {
  const shots: Shot[] = [];
  expect(relays[1].seat, "replay: the host must be seat 1, as in the Lab").toBe(1);
  relays[1].holding = relays[2].holding = true;
  let revision = 4_000_000;
  const name = recipe.witness.card ?? recipe.card;
  for (const moment of momentsOf(batch, recipe)) {
    for (const seat of [1, 2] as const) {
      const lab = moment.boards[String(seat)];
      quiet(relays[seat]);
      if (lab)
        relays[seat].send(replayBoard(relays[seat].lastSnap, lab, ++revision, relays[seat].art));
    }
    // The card is waited for only where this moment's board holds it: a spell that has
    // resolved by the moment is in no drawn zone, and the shot is of the board as it is.
    const where = zoneOf(moment.boards["1"], name);
    if (where === "battlefield")
      await expect(tableCard(pages[1], name)).toBeVisible({ timeout: 10_000 });
    else if (where === "stack")
      await expect(
        pages[1].locator('[data-zone="stack"]').filter({ hasText: name }).first(),
      ).toBeVisible({ timeout: 10_000 });
    else await pages[1].waitForTimeout(1_500);
    const seats: (1 | 2)[] = recipe.witness.hidden ? [1, 2] : [1];
    for (const seat of seats)
      shots.push(await shoot(pages[seat], recipe, moment.name, seat, "replay"));
  }
  return shots;
}

// ------------------------------------------------------------------ contact sheets

/** About twelve crops to an image, drawn by the browser from static HTML; the sheet's path. */
export async function contactSheet(page: Page, shots: Shot[], file: string, title: string) {
  const tiles = shots
    .filter((s) => s.crop && existsSync(s.crop))
    .map((s) => {
      const data = readFileSync(s.crop!).toString("base64");
      const words = `${s.groups.join(", ")} · ${s.card} · ${s.moment} · seat ${s.seat}${s.kind === "replay" ? " · replay" : ""}`;
      return `<figure><img src="data:image/png;base64,${data}"><figcaption>${words.replace(/</g, "&lt;")}</figcaption></figure>`;
    });
  const html = `<!doctype html><meta charset="utf-8"><style>
    body{margin:0;padding:16px;background:#11151a;color:#e8e2d0;font:14px system-ui}
    h1{font-size:18px;margin:0 0 12px} main{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}
    figure{margin:0;background:#1c232b;padding:8px;border-radius:6px} img{max-width:100%;max-height:300px;display:block;margin:auto}
    figcaption{margin-top:6px;font-size:12px}</style><h1>${title.replace(/</g, "&lt;")}</h1><main>${tiles.join("")}</main>`;
  await page.setViewportSize({ width: 1600, height: 1200 });
  await page.setContent(html);
  await page.screenshot({ path: file, fullPage: true });
  return file;
}
