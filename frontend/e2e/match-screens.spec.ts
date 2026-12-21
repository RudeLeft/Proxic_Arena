// Phase 12 Gate 9 closure (master prompt §12 bullet 8; AGENTS UI-006, UI-007) -- the Phase 12
// pieces in real games on the bigger supported screens and in another engine.
//
//   PROXIC_SCREENS=2560x1440,3840x2160 \
//   PROXIC_GROUP_SHOTS=<main checkout>/local/notes/phase-12/shots/gate-9-closure/<folder> \
//   [PROXIC_GROUP_DECKS=<main checkout>/local/group-decks] \
//   PROXIC_E2E_URL=http://127.0.0.1:8081 PROXIC_E2E_CONTAINER=proxic-arena-b-arena-server-1 \
//   npx playwright test e2e/match-screens.spec.ts --project=match
//
// WebKit (Safari's engine): the same with PROXIC_E2E_ENGINES=webkit and --project=webkit
// (playwright.config.ts lists this spec among the engines' specs).
//
// Each size plays three real games with real clicks (groups-driver.ts, as the Gate 9 group
// recipes are played), on the stack's test deals (spec 0195):
//
//   stack   Shock, then your Giant Growth, then Pat's Giant Growth in answer: three stack
//           strips, the target pointer on the front item's target, Pat's "is choosing"
//           Next label, the state and player sigils (flying, hexproof from Leyline of Sanctity,
//           can't lose from Platinum Angel); once resolved, Thought Scour at Pat (a pointer
//           at a player) and the 440 px report windows of its mill; then
//           the close-up of Serra Angel (seat 1) and Craw Wurm (seat 2).
//   tax     Propaganda's attack tax (spec 0203): the tax window, and the Next label for Pat.
//   unless  Make Disappear's "unless its controller pays" (spec 0203), and the Next label.
//
// Every shot is the whole page (with a card crop and a sidecar, as groups-driver's shoot
// writes them), named <engine>-<W>x<H>-<scene>--<moment>--seat<N>.png. This spec takes the
// pictures; each is then looked at (TEST-011) and its finding written by hand. With no
// PROXIC_SCREENS there are no tests here (nothing is skipped): CI does not run it.

import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import { matchPanel, sharedDeck, startAMatch } from "./match-helpers";
import {
  clearAll,
  dealOf,
  freshDeck,
  groupPregame,
  loadSteps,
  playLive,
  shoot,
  tableCard,
  type Ctx,
  type Recipe,
  type Step,
  type StepHandler,
} from "./groups-driver";

const SIZES = (process.env.PROXIC_SCREENS ?? "")
  .split(",")
  .map((s) => /^(\d+)x(\d+)$/.exec(s.trim()))
  .filter((m): m is RegExpExecArray => m !== null)
  .map((m) => ({ width: Number(m[1]), height: Number(m[2]) }));

type Scene = { name: string; batch: string; fixture: string; recipe: Omit<Recipe, "group"> };

const SCENES: Scene[] = [
  {
    name: "stack",
    batch: "4",
    fixture: "groups-4",
    recipe: {
      card: "Craw Wurm",
      seat1: {
        hand: ["Shock", "Giant Growth", "Thought Scour"],
        battlefield: [
          "Serra Angel",
          "Shivan Dragon",
          "Leyline of Sanctity",
          "Platinum Angel",
          "Mountain",
          "Forest",
          "Island",
        ],
      },
      seat2: {
        hand: ["Giant Growth"],
        battlefield: ["Grizzly Bears", "Craw Wurm", "Hill Giant", "Forest", "Forest"],
      },
      steps: [
        { cast: "Shock" },
        { target: "Craw Wurm" },
        { cast: "Giant Growth" },
        { target: "Serra Angel" },
        { pay: true },
        { seat: 2, cast: "Giant Growth" },
        { seat: 1, shoot: "choosing" },
        { seat: 2, target: "Craw Wurm" },
        { seat: 2, pay: true },
        { custom: "stacked", seat: 1, contains: "Pat's Giant Growth" },
        { pass: "resolved" },
        { cast: "Thought Scour" },
        { target: "opponent" },
        { pass: "resolved" },
        { shoot: "reports" },
        { custom: "closeup", seat: 1, target: "Serra Angel" },
        { custom: "closeup", seat: 2, target: "Craw Wurm" },
      ],
      witness: { hidden: "seat2" },
    },
  },
  {
    name: "tax",
    batch: "4",
    fixture: "groups-4",
    recipe: {
      card: "Propaganda",
      seat1: { battlefield: ["Grizzly Bears", "Forest", "Forest"] },
      seat2: { battlefield: ["Propaganda"] },
      steps: [
        { attack: ["Grizzly Bears"] },
        {
          custom: "asked",
          seat: 1,
          kind: "applyManaToCost",
          contains: "Propaganda: pay it, or pass and Grizzly Bears doesn't attack",
        } as Step,
        { shoot: "question" },
        { seat: 2, shoot: "question" },
      ],
      witness: { question: "applyManaToCost" },
    },
  },
  {
    name: "unless",
    batch: "2",
    fixture: "groups-2",
    recipe: {
      card: "Make Disappear",
      seat1: { hand: ["Make Disappear"], battlefield: ["Island", "Island"] },
      seat2: {
        hand: ["Giant Growth"],
        battlefield: ["Grizzly Bears", "Forest", "Forest", "Forest"],
      },
      steps: [
        { seat: 2, cast: "Giant Growth" },
        { seat: 2, target: "Grizzly Bears" },
        { seat: 2, pay: true },
        { cast: "Make Disappear" },
        { answer: "No" },
        { target: "Giant Growth" },
        { pay: true },
        {
          custom: "asked",
          seat: 2,
          kind: "applyManaToCost",
          contains: "Make Disappear: counter Giant Growth unless its controller pays",
        } as Step,
        { seat: 2, shoot: "question" },
        { seat: 1, shoot: "question" },
      ],
      witness: { question: "applyManaToCost" },
    },
  },
];

/** The close-up (spec 0187) of a table card, opened by a real right-click, shot, and shut. */
const closeup: StepHandler = async (ctx: Ctx, step: Step) => {
  const seat = step.seat ?? 1;
  const page = ctx.pages[seat];
  const card = tableCard(page, step.target!);
  if ((await card.count()) === 0) return false;
  // A flyer bobs (spec 0090), so it is never "stable" for Playwright's click: forced.
  await card.click({ button: "right", force: true, timeout: 5_000 });
  const closeUp = page.locator(".gs-inspect");
  await expect(closeUp).toBeVisible({ timeout: 5_000 });
  const name = step.target!.replace(/\W+/g, "-");
  ctx.shots.push(await shoot(page, ctx.recipe, `closeup-${name}`, seat, "live"));
  await page.keyboard.press("Escape");
  await expect(closeUp).toHaveCount(0, { timeout: 5_000 });
  return true;
};

/**
 * Waits, without acting (no seat passes meanwhile), until this seat's page says [contains]
 * (the Next label naming the front item), at most 10 s, and a beat for it to land;
 * then shoots both seats as they stand ("stack"). Not settled: the front item's countdown
 * (spec 0105) resolves it in a few seconds on its own, which a settled shot waited out.
 */
const stacked: StepHandler = async (ctx: Ctx, step: Step) => {
  const page = ctx.pages[step.seat ?? 1];
  const until = Date.now() + 10_000;
  while (Date.now() < until) {
    if (await page.evaluate((w) => document.body.innerText.includes(w), step.contains ?? "")) break;
    await page.waitForTimeout(150);
  }
  await page.waitForTimeout(700);
  for (const seat of [1, 2] as const)
    ctx.shots.push(await shoot(ctx.pages[seat], ctx.recipe, "stack", seat, "live", false));
  return true;
};

const pkgOf = (fixture: string) =>
  process.env.PROXIC_GROUP_DECKS
    ? join(process.env.PROXIC_GROUP_DECKS, `${fixture}-pictures.zip`)
    : join(process.cwd(), "..", "Test Deck", `${fixture}-deck.zip`);

test.describe.configure({ timeout: 600_000 });

/** Two signed-in pages at [size] in a room, the deal queued, the game running (seat 1 first). */
async function sitDown(
  browser: Browser,
  recipe: Recipe,
  pkg: string,
  size: { width: number; height: number },
): Promise<{ contexts: BrowserContext[]; pages: { 1: Page; 2: Page } }> {
  let last: unknown = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    const contexts = [
      await browser.newContext({ viewport: size }),
      await browser.newContext({ viewport: size }),
    ];
    const host = await contexts[0]!.newPage();
    const guest = await contexts[1]!.newPage();
    try {
      await signIn(host);
      await clearAll(host);
      await signInAs(guest, secondUser, secondPassword);
      await clearAll(guest);
      await freshDeck(host, pkg);
      const deckName = await sharedDeck(host, guest, pkg);
      await startAMatch(host, guest, deckName, { deal: dealOf(recipe), settle: false });
      await groupPregame(host, guest, 1);
      await expect(matchPanel(guest).getByText(/The game is running/)).toBeAttached({
        timeout: 120_000,
      });
      return { contexts, pages: { 1: host, 2: guest } };
    } catch (e) {
      last = e;
      console.log(`screens ${recipe.group}: room setup failed (attempt ${attempt}): ${String(e)}`);
      for (const c of contexts) await c.close().catch(() => undefined);
      if (String(e).includes("startup:")) break;
      await new Promise((r) => setTimeout(r, 2_000 * attempt));
    }
  }
  throw last;
}

for (const size of SIZES) {
  for (const scene of SCENES) {
    test(`${size.width}x${size.height}: ${scene.name}`, async ({ browser }, info) => {
      const pkg = pkgOf(scene.fixture);
      if (!existsSync(pkg)) throw new Error(`no deck package ${pkg}`);
      const recipe: Recipe = {
        ...scene.recipe,
        // "match" is the Chromium project (Edge's channel locally); an engine's is its name.
        group: `${info.project.name === "match" ? "chromium" : info.project.name}-${size.width}x${size.height}-${scene.name}`,
      };
      const custom = { ...(await loadSteps(scene.batch)), closeup, stacked };
      const table = await sitDown(browser, recipe, pkg, size);
      try {
        // TEST-007: the page really is that size.
        expect(
          await table.pages[1].evaluate(() => [window.innerWidth, window.innerHeight]),
        ).toEqual([size.width, size.height]);
        const shots = await playLive(table.pages, recipe, scene.batch, custom);
        for (const s of shots) console.log(`screens shot seat ${s.seat} ${s.moment}: ${s.file}`);
      } finally {
        for (const c of table.contexts) await c.close();
      }
    });
  }
}
