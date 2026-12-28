// Spec 0255 (Phase 12 Decision 122, AGENTS UI-020) -- the act button is ONE box,
// always there, in a real game played by real clicks on two pages.
//
// Each page records, every animation frame from the deal to leaving the game, the
// act buttons on its plate column: exactly one in every frame, always the same box
// (place and size), and no line of its words cut (a player's name aside). The game
// goes through the moments the box used to change or go away in:
//
//   - the opening hand: its window holds the choice, so the button says "Your move";
//   - Lightning Bolt cast and backed out of with the act button's Cancel;
//   - combat: List choices opened over the attack button (it stays, greyed), closed,
//     then an attack and the other player's blocks;
//   - a concession: game over on both pages, then the result put away and the
//     button that leaves.
//
// PROXIC_SHOTS=<dir> also keeps a 1920 x 1080 picture of each kind, and two with
// the hover note showing.
//
// The deck is protocol/fixtures/interaction-deck, dealt (spec 0098). CI builds it;
// locally:
//
//   node scripts/decks/make-ci-deck.mjs "Test Deck/interaction-deck.zip" protocol/fixtures/interaction-deck

import { expect, test, type Locator, type Page } from "@playwright/test";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import {
  attackWithAll,
  clearEverything,
  clickNow,
  clickUnless,
  gameRunning,
  matchPanel,
  passCombat,
  realClick,
  type SeatDeal,
  settlePregame,
  sharedDeck,
  startAMatch,
  gameMenu,
} from "./match-helpers";

test.describe.configure({ timeout: 900_000 });

const pkg = join(process.cwd(), "..", "Test Deck", "interaction-deck.zip");
const SHOTS = process.env.PROXIC_SHOTS;

/** What one page saw, frame by frame. */
type Record = {
  frames: number;
  /** Frames that had no act button, or more than one. */
  counts: { n: number; at: number }[];
  /** Each box drawn ("left,top,width,height") and how many frames it was drawn. */
  boxes: { [box: string]: number };
  /** Each kind of act button seen, and how many frames. */
  kinds: { [kind: string]: number };
  /** Lines of the game's own words drawn cut ("…" by the sheet). */
  cut: string[];
};

/** Installed before the game page loads: every frame the plate column is drawn, measured. */
function recorder() {
  const w = window as unknown as { __act: Record };
  w.__act = { frames: 0, counts: [], boxes: {}, kinds: {}, cut: [] };
  const actKind = (el: Element) =>
    el.getAttribute("data-act") === "your-move"
      ? "your move"
      : el.matches(".gs-act-cancel")
        ? "cancel"
        : el.matches(".gs-act-combat")
          ? el.closest(".gs-act-held")
            ? "combat, held"
            : "combat"
          : el.matches(".gs-act-leave")
            ? "leave"
            : el.matches("[data-passing]")
              ? "passing"
              : el.matches(".gs-waiting")
                ? `quiet: ${el.querySelector(".gs-waiting-word, .gs-waiting-name")?.textContent ?? ""}`
                : "act";
  const tick = () => {
    const rail = document.querySelector(".gs-rail");
    if (rail) {
      const r = w.__act;
      r.frames += 1;
      const acts = rail.querySelectorAll(".gs-act, .gs-waiting");
      if (acts.length !== 1) r.counts.push({ n: acts.length, at: r.frames });
      for (const el of acts) {
        const b = el.getBoundingClientRect();
        const key = [b.left, b.top, b.width, b.height].map((v) => v.toFixed(1)).join(",");
        r.boxes[key] = (r.boxes[key] ?? 0) + 1;
        const kind = actKind(el);
        r.kinds[kind] = (r.kinds[kind] ?? 0) + 1;
        // The game's own words are never cut; a player's name ("Bob's move") may be.
        for (const line of el.querySelectorAll<HTMLElement>(
          ".gs-act-word, .gs-act-sub, .gs-waiting-word, .gs-waiting-sub",
        )) {
          if (line.scrollWidth > line.clientWidth + 1 && !r.cut.includes(line.textContent ?? "")) {
            r.cut.push(line.textContent ?? "");
          }
        }
      }
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

const recordOf = (page: Page) =>
  page.evaluate(() => (window as unknown as { __act: Record }).__act);

const actOf = (page: Page) => page.locator(".gs-rail").locator(".gs-act, .gs-waiting");

async function shootAct(page: Page, name: string, hover = false) {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  // A window coming in beside the plate settles first.
  await page.waitForTimeout(800);
  if (hover) {
    const box = await actOf(page).boundingBox();
    if (box) await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 4 });
    await page.locator(".gs-control-note").waitFor({ timeout: 5_000 });
  }
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
  if (hover) await page.mouse.move(0, 0);
}

// Both seats alike: Raging Goblins (haste) on the battlefield, Lightning Bolt in hand.
const seat: SeatDeal = {
  hand: ["Lightning Bolt", "Mountain", "Mountain", "Mountain", "Shock", "Gray Ogre", "Hill Giant"],
  battlefield: ["Mountain", "Mountain", "Mountain", "Raging Goblin", "Raging Goblin"],
};

test("the act button: one box, always there, from the deal to leaving the game", async ({
  browser,
}) => {
  test.skip(!existsSync(pkg), "no interaction deck package (CI builds it)");
  const viewport = { width: 1920, height: 1080 };
  const contexts = [await browser.newContext({ viewport }), await browser.newContext({ viewport })];
  for (const c of contexts) await c.addInitScript(recorder);
  const host = await contexts[0]!.newPage();
  const guest = await contexts[1]!.newPage();
  try {
    await signIn(host);
    await clearEverything(host);
    await signInAs(guest, secondUser, secondPassword);
    await clearEverything(guest);
    const deckName = await sharedDeck(host, guest, pkg);
    await startAMatch(host, guest, deckName, { settle: false, deal: { host: seat, guest: seat } });

    // The opening hand's window holds the choice: "Your move", under it what it asks.
    const yourMove = (page: Page) => actOf(page).and(page.locator('[data-act="your-move"]'));
    await expect
      .poll(async () => (await yourMove(host).count()) + (await yourMove(guest).count()), {
        timeout: 120_000,
      })
      .toBeGreaterThan(0);
    const first = (await yourMove(host).count()) > 0 ? host : guest;
    await expect(yourMove(first)).toContainText("Your move");
    await shootAct(first, "your-move");
    await shootAct(first, "your-move-hover", true);
    await settlePregame(host, guest);
    await expect(gameRunning(host)).toBeVisible({
      timeout: 300_000,
    });

    // Whose turn it is: their act button says Next.
    const next = (page: Page) => matchPanel(page).locator("button.gs-act:not(.gs-act-combat)");
    await expect
      .poll(
        async () =>
          (await next(host).count()) > 0 ? "host" : (await next(guest).count()) > 0 ? "guest" : "",
        {
          timeout: 120_000,
        },
      )
      .not.toBe("");
    const active = (await next(host).count()) > 0 ? host : guest;
    const other = active === host ? guest : host;
    await expect(next(active)).toContainText("Next");
    await shootAct(active, "pass");
    await shootAct(active, "pass-hover", true);
    await shootAct(other, "their-move");

    // Lightning Bolt, then backed out of with the act button's Cancel.
    const bolt = active
      .locator('.bf-cards [data-zone="viewer:hand"][data-choosable="true"]')
      .filter({ hasText: "Lightning Bolt" });
    expect(await realClick(active, bolt.first())).toBe(true);
    const cancel = matchPanel(active).locator("button.gs-act-cancel");
    await expect(cancel).toContainText("Cancel", { timeout: 30_000 });
    await shootAct(active, "cancel");
    await shootAct(active, "cancel-hover", true);
    expect(await realClick(active, cancel)).toBe(true);
    await expect(cancel).toHaveCount(0, { timeout: 30_000 });

    // Each player passes when it is their move, until [target] is asked. The look and
    // the click are one step in the page: React turns the same element into the combat
    // button, and a click landing then would say "No attacks".
    const passUntil = async (target: Locator) => {
      for (let i = 0; i < 30 && (await target.count()) === 0; i++) {
        await clickUnless(next(active), "button.gs-act-combat");
        await clickUnless(next(other), "button.gs-act-combat");
        await active.waitForTimeout(1_000);
      }
      await expect(target).toBeVisible({ timeout: 30_000 });
    };

    // On to the attack.
    const combat = matchPanel(active).locator("button.gs-act-combat");
    await passUntil(combat);
    await shootAct(active, "attack");

    // List choices over it: the button stays where it is, greyed, until the list closes.
    const list = matchPanel(active).locator(".gs-list-choices");
    await clickNow(list);
    await expect(active.locator("fieldset.gs-act-held button.gs-act-combat")).toBeDisabled();
    await shootAct(active, "attack-list-open");
    expect(await realClick(active, active.locator(".gs-tray > .gs-ztray-close"))).toBe(true);
    await expect(active.locator("fieldset.gs-act-held")).toHaveCount(0);
    expect(await attackWithAll(active)).toBe(true);
    await shootAct(active, "attack-with");
    await clickNow(combat);

    // The other player blocks with nothing: their own combat button.
    const blocks = matchPanel(other).locator("button.gs-act-combat");
    await passUntil(blocks);
    await shootAct(other, "block");
    await passCombat(other);

    // The other player concedes: game over on both pages, then the button that leaves.
    const menu = matchPanel(other);
    await gameMenu(menu).click();
    await menu.locator(".gs-dock-menu").getByRole("button", { name: "Concede" }).click();
    await menu
      .locator(".gs-end-ask")
      .filter({ hasText: "Concede This Game?" })
      .getByRole("button", { name: "Concede", exact: true })
      .click();
    const banner = active.locator(".gs-over");
    await expect(banner.getByRole("heading", { name: "You Won" })).toBeVisible({
      timeout: 60_000,
    });
    await shootAct(active, "game-over");
    await banner.getByRole("button", { name: "Look at the Battlefield" }).click();
    await expect(active.locator("button.gs-act-leave")).toBeVisible();
    await shootAct(active, "leave");
    await active.waitForTimeout(500);

    // Every frame on each page: one act button, the same box, nothing cut.
    for (const [who, page] of [
      ["host", host],
      ["guest", guest],
    ] as const) {
      const seen = await recordOf(page);
      console.log(`0255 ${who}: ${seen.frames} frames; ${JSON.stringify(seen.kinds)}`);
      expect(seen.frames, `${who}: frames recorded`).toBeGreaterThan(300);
      expect(seen.counts, `${who}: frames without exactly one act button`).toEqual([]);
      expect(Object.keys(seen.boxes), `${who}: the act button's boxes`).toHaveLength(1);
      expect(seen.cut, `${who}: lines cut`).toEqual([]);
    }
    const kinds = { ...(await recordOf(host)).kinds, ...(await recordOf(guest)).kinds };
    for (const kind of ["your move", "act", "cancel", "combat", "combat, held", "leave"]) {
      expect(kinds[kind], `${kind} was seen`).toBeGreaterThan(0);
    }
    expect(
      Object.keys(kinds).some((k) => /^quiet: .+'s move$/.test(k)),
      "their move",
    ).toBe(true);
    // The box is the standard one: 216 x 58 at the column's scale.
    const [box] = Object.keys((await recordOf(host)).boxes);
    const [, , width, height] = box!.split(",").map(Number);
    expect(width! / height!).toBeCloseTo(216 / 58, 2);
  } finally {
    await clearEverything(host).catch(() => undefined);
    for (const c of contexts) await c.close();
  }
});
