// Spec 0194 -- an idle game screen draws nothing. In a real game on the real
// server, once the first player is asked and nothing is moving any more:
//
//  - the player being asked (nothing on the stack, no attackers picked, no
//    target to choose) runs no looping animation but the breath on the
//    cards they can play now (the one choice they have);
//  - the waiting player runs exactly one: the asked player's plate glow
//    (Phase 9 W-25, spec 0095), its two layers fading into each other;
//  - on either page, no looping animation runs on anything hidden.
//
// A looping animation draws every frame for as long as it runs, so one left
// on a screen nobody is acting on costs paint and GPU memory for nothing
// (Phase 11's repaint measure, P11-C5: an idle table draws 0 layers). The
// approved loops that belong to a moment -- the life shield's glow while
// you choose a player, the target pointer while a stack item has targets,
// the flyers' flight -- are not on this screen, so none may run here.

import { expect, test, type Page } from "@playwright/test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import { clearEverything, settle, sharedDeck, startAMatch, whoseTurn } from "./match-helpers";

const pkg = join(process.cwd(), "..", "Test Deck", "green-deck.zip");

test.describe.configure({ timeout: 300_000 });

type Loop = { name: string; on: string; shown: boolean };

/** Every looping animation running on [page]: its name, what it is on, and whether that shows. */
function loopsOn(page: Page): Promise<Loop[]> {
  return page.evaluate(() =>
    document
      .getAnimations()
      .filter((a) => a.playState === "running" && a.effect?.getTiming().iterations === Infinity)
      .map((a) => {
        const effect = a.effect as KeyframeEffect;
        const el = effect.target;
        const box = el?.getBoundingClientRect();
        const shown =
          !!el &&
          !!box &&
          box.width > 0 &&
          box.height > 0 &&
          el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
        const cls = (el?.getAttribute("class") ?? "").trim().split(/\s+/).join(".");
        return {
          name: (a as CSSAnimation).animationName ?? "script",
          on: `${el?.tagName.toLowerCase() ?? "?"}.${cls}${effect.pseudoElement ?? ""}`,
          shown,
        };
      }),
  );
}

test("an idle game screen runs no looping animation but the waiting glow", async ({ browser }) => {
  test.skip(!existsSync(pkg), "no green deck package (CI builds it)");
  const contexts = [
    await browser.newContext({ viewport: { width: 1920, height: 1080 } }),
    await browser.newContext({ viewport: { width: 1920, height: 1080 } }),
  ];
  const [host, guest] = [await contexts[0]!.newPage(), await contexts[1]!.newPage()];
  try {
    await signIn(host);
    await clearEverything(host);
    await signInAs(guest, secondUser, secondPassword);
    await clearEverything(guest);
    const deck = await sharedDeck(host, guest, pkg);
    // luck: whoseTurn() works for either seat; looping animations, any hand
    await startAMatch(host, guest, deck);
    const { asked, waiting } = await whoseTurn(host, guest);
    await settle([asked, waiting]);
    // The first main phase: nothing on the stack, nobody attacking yet.
    await expect(asked.locator('button[data-zone="stack"]')).toHaveCount(0);

    // Asked: the cards you can play now breathe gold (the choice you have,
    // spec 0090's breath); nothing else loops.
    const mine = await loopsOn(asked);
    expect(
      mine.filter((l) => !l.shown),
      "a looping animation runs on something hidden",
    ).toEqual([]);
    expect(
      mine.filter(
        (l) =>
          !/^(gs-breathe-dim|gs-breathe-bright)$/.test(l.name) || !/^span\.bf-breath/.test(l.on),
      ),
      "the asked player's screen runs a looping animation besides the playable cards' breath",
    ).toEqual([]);

    const theirs = await loopsOn(waiting);
    expect(
      theirs.filter((l) => !l.shown),
      "a looping animation runs on something hidden",
    ).toEqual([]);
    expect(theirs.map((l) => l.name).sort()).toEqual(["gs-deciding-soft", "gs-deciding-strong"]);
    for (const l of theirs)
      expect(l.on).toMatch(/^div\.gs-seat\..*gs-seat-opponent.*gs-seat-deciding::(before|after)$/);
  } finally {
    await clearEverything(host).catch(() => undefined);
    await clearEverything(guest).catch(() => undefined);
    for (const c of contexts) await c.close();
  }
});
