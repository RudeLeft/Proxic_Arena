// Spec 0184 fix d (Gate 9 live reshoot, 2026-12-17) -- an activated ability's paid pips, in
// a real game, on the payer's own screen. AGENTS TEST-012, UI-013.
//
// The fault: once the ability had landed on the stack, its paid pips stood in a tall column
// over the ability's words (Gemstone Array's charge, The Mind Stone's harness, Fleecemane
// Lion's monstrosity). They now sit under the card, side by side, as a spell's cost row sits
// under its casting card. Each game is a Gate 9 batch-4 recipe (scripts/phase12/recipes/
// groups-4.json, its deck protocol/fixtures/groups-4), played by real clicks through
// groups-driver.ts, with two steps of its own:
//
//   watchPips  before the click: a frame watcher on the payer's page records, every frame,
//              where each cost pip is drawn -- the paying card's, the landed stack card's
//              and a casting card's -- against its card and the card's words plate, and
//              shoots the first moment the landed card's pips (or a spell's) are drawn
//   pipsSeen   the record read: never a column, never over the words or inside the card
//
// A spell cast with a cost (Serra Angel, {3}{W}{W}) is the comparison: its row is unchanged.
//
// The deck is protocol/fixtures/groups-4. CI builds it; locally:
//
//   node scripts/make-ci-deck.mjs "Test Deck/groups-4-deck.zip" protocol/fixtures/groups-4

import { expect, test, type Browser, type BrowserContext } from "@playwright/test";
import { existsSync, mkdirSync } from "node:fs";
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
  recipesOf,
  SHOTS,
  type Pages,
  type Recipe,
  type StepHandler,
} from "./groups-driver";

test.describe.configure({ timeout: 900_000 });

// As match-groups.spec.ts: PROXIC_GROUP_DECKS, a folder holding groups-4-pictures.zip (the
// batch's deck with real pictures, local only); else the CI-built package.
const pkg = process.env.PROXIC_GROUP_DECKS
  ? join(process.env.PROXIC_GROUP_DECKS, "groups-4-pictures.zip")
  : join(process.cwd(), "..", "Test Deck", "groups-4-deck.zip");

/** One frame's pips of one kind: their rows, and where they are against their card. */
type Seen = {
  kind: "paying" | "landed" | "casting";
  pips: number;
  rows: number;
  overWords: boolean;
  insideCard: boolean;
  wider: boolean;
};

/** Installed on the payer's page: every frame, each pip row drawn, measured. */
function watch() {
  const w = window as unknown as { __pipsSeen?: Seen[]; __pipsWatch?: boolean };
  w.__pipsSeen = [];
  if (w.__pipsWatch) return;
  w.__pipsWatch = true;
  type R = DOMRect;
  const hit = (a: R, b: R) =>
    a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
  const measure = (
    kind: Seen["kind"],
    pill: Element,
    pipSel: string,
    cardOf: Element | null,
    wordsOf: Element | null,
  ) => {
    const els = [...pill.querySelectorAll<HTMLElement>(pipSel)];
    if (els.length === 0 || !(cardOf instanceof HTMLElement)) return;
    const pips = els.map((p) => p.getBoundingClientRect());
    const words = wordsOf?.getBoundingClientRect() ?? null;
    // Rows and places from the layout (offsets), not the drawn boxes: a casting card and a
    // paying card sway, and a turned row's boxes stand at different heights.
    const tops: number[] = [];
    for (const p of els)
      if (!tops.some((t) => Math.abs(t - p.offsetTop) < 4)) tops.push(p.offsetTop);
    const below = (pill as HTMLElement).offsetTop >= cardOf.offsetTop + cardOf.offsetHeight - 1;
    w.__pipsSeen!.push({
      kind,
      pips: els.length,
      rows: tops.length,
      overWords: !!words && words.width > 0 && pips.some((p) => hit(p, words)),
      insideCard: !below,
      // Spec 0254 -- as drawn: the row is scaled back inside a scaled card.
      wider: pill.getBoundingClientRect().width > cardOf.getBoundingClientRect().width + 1,
    });
  };
  const tick = () => {
    for (const pill of document.querySelectorAll(
      ".bf-stack-slot:not(.bf-stack-paying) > .bf-owe-pips",
    )) {
      const slot = pill.parentElement;
      const card = slot?.querySelector(":scope > .bf-stack-card") ?? null;
      measure("landed", pill, ".bf-owe-pip", card, card?.querySelector(".bf-stack-words") ?? null);
    }
    for (const pill of document.querySelectorAll(".bf-pay-ability > .bf-owe-pips")) {
      const card = pill.parentElement?.querySelector(".bf-stack-card") ?? null;
      measure("paying", pill, ".bf-owe-pip", card, card?.querySelector(".bf-stack-words") ?? null);
    }
    for (const pill of document.querySelectorAll(".gs-cast-cost")) {
      const card = pill.parentElement;
      measure("casting", pill, ".gs-cast-pip", card, null);
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

/**
 * Before the click: the frame watcher, and a shot taken the first moment the pips are drawn
 * (the landed card's for an ability, a paid pip of the casting card's row for a spell). The
 * shot waits beside the game, not as a step: the landed card holds its pips about a second,
 * and a step waiting for them held the game loop up (a run stuck there).
 */
const watchPips: StepHandler = async (ctx) => {
  const page = ctx.pages[1];
  await page.evaluate(watch);
  const spell = ctx.recipe.group.startsWith("SPELL");
  const sel = spell
    ? ".gs-cast-cost .gs-cast-pip-paid"
    : ".bf-stack-slot:not(.bf-stack-paying) > .bf-owe-pips .bf-owe-pip";
  mkdirSync(SHOTS, { recursive: true });
  ctx.mark["shot"] = page
    .locator(sel)
    .first()
    .waitFor({ state: "attached", timeout: 240_000 })
    .then(() =>
      page.screenshot({ path: join(SHOTS, `0184d-${ctx.recipe.group}--pips--seat1.png`) }),
    )
    .then(
      () => true,
      () => false,
    );
  return true;
};

const pipsSeen: StepHandler = async (ctx) => {
  const seen = await ctx.pages[1].evaluate(
    () => (window as unknown as { __pipsSeen?: Seen[] }).__pipsSeen ?? [],
  );
  const spell = ctx.recipe.group.startsWith("SPELL");
  const mine = seen.filter((s) => s.kind === (spell ? "casting" : "landed"));
  const kinds = [...new Set(seen.map((s) => s.kind))].join(",");
  console.log(
    `0184d ${ctx.recipe.group}: ${seen.length} frames (${kinds}); ${mine.length} ${spell ? "casting" : "landed"};` +
      ` rows ${[...new Set(mine.map((s) => `${s.pips}:${s.rows}`))].join(" ")}`,
  );
  expect(
    await (ctx.mark["shot"] as Promise<boolean>),
    `${ctx.recipe.group}: its pips were shot`,
  ).toBe(true);
  expect(mine.length, `${ctx.recipe.group}: its pips were drawn`).toBeGreaterThan(0);
  for (const s of seen) {
    const what = `${ctx.recipe.group} ${s.kind} ${JSON.stringify(s)}`;
    // Never a column: side by side, wrapping only past the card's own width.
    if (s.pips > 1) expect(s.rows, `${what}: not a column`).toBeLessThan(s.pips);
    if (s.kind === "casting") continue;
    expect(s.overWords, `${what}: never over the ability's words`).toBe(false);
    expect(s.insideCard, `${what}: under the card, not inside it`).toBe(false);
    expect(s.wider, `${what}: never wider than its card`).toBe(false);
  }
  // A spell's row is one row, as before.
  if (spell) for (const s of mine) expect(s.rows, "the spell's cost row").toBe(1);
  return true;
};

const own: Record<string, StepHandler> = { watchPips, pipsSeen };

/** The batch-4 recipe, with this spec's three steps round its click. */
function withPips(recipe: Recipe): Recipe {
  const steps = recipe.steps;
  const at = steps.findIndex((s) => s.activate || s.cast);
  const stackAt = steps.findIndex((s, i) => i > at && s.custom === "expect");
  return {
    ...recipe,
    steps: [
      { custom: "watchPips" },
      ...steps.slice(0, at + 1),
      ...steps.slice(at + 1, stackAt).filter((s) => !s.shoot),
      steps[stackAt]!,
      { shoot: "stack" },
      { custom: "pipsSeen" },
    ],
  };
}

const batch4 = recipesOf("4");
const named = (group: string) => batch4.find((r) => r.group === group)!;
const cases: Recipe[] = [
  withPips(named("CNT-NAMED")),
  withPips(named("ST-MONSTROUS")),
  withPips({
    ...named("CNT-NAMED"),
    group: "SPELL-SERRA",
    card: "Serra Angel",
    seat1: {
      hand: ["Serra Angel"],
      battlefield: ["Plains", "Plains", "Forest", "Forest", "Forest"],
      fill: "Forest",
    },
    steps: [
      { cast: "Serra Angel" },
      { custom: "expect", on: "Serra Angel", zone: "stack", seats: [] } as Recipe["steps"][0],
    ],
  }),
];

async function sitDown(browser: Browser, recipe: Recipe) {
  const contexts: BrowserContext[] = [
    await browser.newContext({ viewport: { width: 1920, height: 1080 } }),
    await browser.newContext({ viewport: { width: 1920, height: 1080 } }),
  ];
  const host = await contexts[0]!.newPage();
  const guest = await contexts[1]!.newPage();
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
  const pages: Pages = { 1: host, 2: guest };
  return { contexts, pages };
}

for (const recipe of cases) {
  test(`0184 fix d: ${recipe.card}'s paid pips under its card, side by side`, async ({
    browser,
  }) => {
    test.skip(!existsSync(pkg), "no groups-4 deck package (CI builds it)");
    const custom = { ...(await loadSteps("4")), ...own };
    const table = await sitDown(browser, recipe);
    try {
      await playLive(table.pages, recipe, "4", custom);
    } finally {
      for (const c of table.contexts) await c.close();
    }
  });
}
