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
import { join } from "node:path";
import { expect, type Locator, type Page, type WebSocketRoute } from "@playwright/test";
import { WholeBoards } from "../src/delta";
import {
  answer,
  choices,
  clickNow,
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
export type Recipe = {
  group: string;
  also?: string[];
  card: string;
  seat1?: SeatRecipe;
  seat2?: SeatRecipe;
  screen?: "live" | "replay";
  maxTurn?: number;
  steps: Step[];
  witness: {
    question?: string;
    report?: string;
    field?: string;
    stack?: string;
    player?: string;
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
export type StepHandler = (ctx: Ctx, step: Step) => Promise<boolean>;

/** Where the shots go: PROXIC_GROUP_SHOTS (the owner's local/notes/phase-12/shots/gate-9-groups/), else test-results. */
export const SHOTS =
  process.env.PROXIC_GROUP_SHOTS ?? join(process.cwd(), "test-results", "gate-9-groups");
/** Where the Lab's recorded boards are (the traces folder check-groups.py wrote). */
export const MOMENTS = process.env.PROXIC_GROUP_MOMENTS ?? "";

const RECIPES = join(process.cwd(), "..", "scripts", "phase12", "recipes");
const ROUTINE = new Set([
  "mulliganKeepHand",
  "chooseStartingPlayer",
  "applyManaToCost",
  "confirmPayment",
  "chooseManaAbility",
  "chooseSpellAbilityToPlay",
  "declareAttackers",
  "declareBlockers",
]);
const TARGETS =
  '[data-kind="chooseTargetsFor"], [data-kind="chooseSingleEntityForEffect"], [data-kind="chooseEntitiesForEffect"], [data-kind="chooseCardsForEffect"]';

/** A batch's recipes (none when the batch has no file yet). */
export function recipesOf(batch: string): Recipe[] {
  const file = join(RECIPES, `groups-${batch}.json`);
  if (!existsSync(file)) return [];
  return (JSON.parse(readFileSync(file, "utf8")) as { recipes: Recipe[] }).recipes;
}

/** A batch's own steps, from groups-steps-N.ts (by naming convention), or none. */
export async function loadSteps(batch: string): Promise<Record<string, StepHandler>> {
  const file = join(process.cwd(), "e2e", `groups-steps-${batch}.ts`);
  if (!existsSync(file)) return {};
  const mod = (await import(`./groups-steps-${batch}.ts`)) as {
    STEPS?: Record<string, StepHandler>;
  };
  return mod.STEPS ?? {};
}

/** The deal startAMatch queues: seat 1 is the host. */
export function dealOf(recipe: Recipe): { host: SeatDeal; guest: SeatDeal } {
  // Only the parts a recipe names: the e2e tsconfig has exactOptionalPropertyTypes on.
  const seat = (s?: SeatRecipe): SeatDeal => ({
    ...(s?.hand ? { hand: s.hand } : {}),
    ...(s?.top ? { top: s.top } : {}),
    ...(s?.battlefield ? { battlefield: s.battlefield } : {}),
  });
  return { host: seat(recipe.seat1), guest: seat(recipe.seat2) };
}

/** A card on the table (not in a hand), by name. */
export const tableCard = (page: Page, name: string): Locator =>
  page
    .locator('.bf-cards button.bf-card:not([data-zone$=":hand"])')
    .filter({ hasText: name })
    .first();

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
      () => document.getAnimations().filter((a) => a.playState === "running").length === 0,
      undefined,
      { timeout: 8_000 },
    )
    .catch(() => undefined);
  await page.waitForTimeout(400);
}

const sha = (file: string) => createHash("sha256").update(readFileSync(file)).digest("hex");
const safe = (code: string) => code.replace(/[^A-Za-z0-9-]+/g, "_");

/** The shot, its card crop and its sidecar. */
export async function shoot(
  page: Page,
  recipe: Recipe,
  moment: string,
  seat: 1 | 2,
  kind: "live" | "replay",
): Promise<Shot> {
  mkdirSync(SHOTS, { recursive: true });
  await still(page);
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

/** The kind of the question on this page now, or "" (priority, nothing asked). */
async function askedKind(page: Page): Promise<string> {
  const kinds = await page
    .locator(
      ".gs-question[data-kind], .gs-win[data-kind], .gs-your-move[data-kind], .gs-combat[data-kind]",
    )
    .evaluateAll((els) => els.map((e) => e.getAttribute("data-kind") ?? ""));
  return kinds[0] ?? "";
}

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

/** The step for this seat's page, if the page shows its moment; true when it was done. */
async function act(ctx: Ctx, seat: 1 | 2, step: Step): Promise<boolean> {
  const page = ctx.pages[seat];
  if ((step.seat ?? 1) !== seat) return false;
  const kind = await askedKind(page);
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
    return pickListed(page, step.target, () => true);
  }
  if (step.pay) {
    if ((await page.locator(PAYING).count()) === 0) return false;
    const options = await choices(page);
    return answer(options.first());
  }
  if (step.answer) {
    if (!kind || ROUTINE.has(kind)) return false;
    if (step.answer === "none") return answer(passButton(page).first());
    const options = await choices(page);
    const labels = await options.allTextContents();
    const i =
      step.answer === "first"
        ? 0
        : step.answer === "last"
          ? labels.length - 1
          : labels.findIndex((l) => l.includes(step.answer!));
    if (i < 0 || labels.length === 0) return false;
    return answer(options.nth(i));
  }
  if (step.attack) {
    const combat = matchPanel(page).locator("button.gs-act-combat");
    if ((await combat.count()) === 0) return false;
    for (const name of step.attack) await realClick(page, tableCard(page, name));
    const life = page.locator(".gs-seat-opponent .gs-life.gs-choosable");
    if ((await life.count()) > 0) await realClick(page, life.first());
    await clickNow(combat);
    return true;
  }
  if (step.block) {
    // Blocker then attacker, in pairs: [blocker, attacker, blocker, attacker...].
    const combat = matchPanel(page).locator("button.gs-act-combat");
    if ((await combat.count()) === 0) return false;
    for (const name of step.block) await realClick(page, tableCard(page, name));
    await clickNow(combat);
    return true;
  }
  return false;
}

/** What nobody's step is about: no attack or block, pay the first way, else pass. */
async function routine(page: Page) {
  const panel = matchPanel(page);
  if ((await panel.locator("button.gs-act-combat").count()) > 0) return passCombat(page);
  if ((await page.locator(PAYING).count()) > 0) {
    const options = await choices(page);
    if (await answer(options.first())) return;
  }
  const kind = await askedKind(page);
  if (kind && !ROUTINE.has(kind)) {
    // A question no step is about: the first answer, as the Lab's DEFAULT gives a mandatory one.
    const options = await choices(page);
    if ((await options.count()) > 0 && (await answer(options.first()))) return;
  }
  await answer(passButton(page).first());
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
  const turnOf = async () =>
    (await pages[1]
      .locator(".gs-turn, [data-turn]")
      .first()
      .textContent()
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
      if (step.pass === "resolved" && (seenStack || passed) && stacks.every((n) => n === 0)) {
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
      if (await handler!(ctx, step)) {
        i += 1;
        continue;
      }
    }
    let moved = false;
    for (const seat of [1, 2] as const) {
      const page = pages[seat];
      const asking =
        (await isAsked(page)) ||
        (await matchPanel(page).getByRole("button", { name: "Pass" }).count()) > 0;
      if (!asking) continue;
      if (!step.pass && !step.custom && (await act(ctx, seat, step))) {
        i += 1;
        moved = true;
        break;
      }
      if (step.pass) passed = true;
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
      await routine(page);
      moved = true;
    }
    await pages[1].waitForTimeout(moved ? 60 : 150);
  }
  return ctx.shots;
}

// ------------------------------------------------------------------ replay

/** A page's socket, said again: its own boards held while [holding] (match-given.spec.ts). */
export function relay(page: Page) {
  const r = {
    client: null as WebSocketRoute | null,
    lastSnap: "",
    seat: 0,
    holding: false,
    send: (frame: unknown) => r.client?.send(JSON.stringify(frame)),
  };
  const whole = new WholeBoards();
  return page
    .routeWebSocket("**/ws/matches/**", (ws) => {
      r.client = ws;
      const server = ws.connectToServer();
      server.onMessage((m) => {
        if (typeof m !== "string") return ws.send(m);
        if (/"MATCH_(SNAPSHOT|DELTA)"/.test(m)) {
          r.lastSnap = whole.take(m);
          r.seat = (JSON.parse(r.lastSnap) as { state: { seat: number } }).state.seat;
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
 * The Lab board for one seat, put over that page's real board: the table, stack and piles
 * the Lab recorded, each card wearing the real game's picture of the same name; the real
 * page's own hand, players and names kept, the Lab's life, counters and states on them.
 */
export function replayBoard(real: string, lab: Board, revision: number): unknown {
  const snap = JSON.parse(real) as { state: Board };
  const art = new Map<string, string>();
  for (const z of ZONES)
    for (const c of (snap.state[z] as Card[] | undefined) ?? [])
      if (c.name && c.art) art.set(c.name, c.art);
  const dress = (cards: unknown) =>
    ((cards as Card[] | undefined) ?? []).map((c) =>
      c.art || !c.name ? c : { ...c, art: art.get(c.name) },
    );
  for (const z of ["battlefield", "stack", "graveyard", "exile"] as const)
    snap.state[z] = dress(lab[z]);
  const labPlayers = (lab["players"] as Board[] | undefined) ?? [];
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
    if (key in lab) snap.state[key] = lab[key];
  snap.state["stateRevision"] = revision;
  return snap;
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
  for (const moment of momentsOf(batch, recipe)) {
    for (const seat of [1, 2] as const) {
      const lab = moment.boards[String(seat)];
      if (lab) relays[seat].send(replayBoard(relays[seat].lastSnap, lab, ++revision));
    }
    const name = recipe.witness.card ?? recipe.card;
    await expect(tableCard(pages[1], name)).toBeVisible({ timeout: 10_000 });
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
