// The owner's choice: the fixes on the game page,
// on the real server (TEST-011, TEST-012), read as a player reads them.
//
//   real clicks  Fireball with X = 2 at the guest's Gray Ogre and Hill Giant: the
//                target window says "Each target after the first costs 1 more mana."
//                (the worker reads it from the card's own rule) and lists
//                "Chosen so far:" one target per line, with whose (item 5).
//   said again   (the guest's board and questions in the shape the worker sends
//                them, its own held; the worker tests prove the words):
//                twelve spells on the stack -- strip 8's note level with it, Tab down
//                the strips in one run, the ring inside the strip (item 1); the gold
//                button kept gold when pointed at (item 2); a discard cost with one
//                count (item 3); a picture-less hand card's whole name when enlarged
//                (item 4); Rift Bolt's suspend row without its reminder (item 18);
//                Brainstorm's put-back with both picked: Done alone (item 19); a
//                pop-up's rows from the left (item 20).
//
// Screenshots go to PROXIC_SHOTS (0267-*.png). The numbers deck is
// protocol/fixtures/numbers-deck; locally:
//
//   node scripts/decks/make-ci-deck.mjs "Test Deck/numbers-deck.zip" protocol/fixtures/numbers-deck

import { expect, test, type Page } from "@playwright/test";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import {
  clearEverything,
  clickNow,
  matchPanel,
  passCombat,
  passOrAct,
  clickUnless,
  relay,
  sharedDeck,
  startAMatch,
  takeOver,
  SOON,
} from "./match-helpers";
import { shooter, still } from "./game-kit";
import { driveGame } from "./game-driver";

type Frame = Record<string, unknown>;
const SHOTS = process.env.PROXIC_SHOTS ?? join(process.cwd(), "test-results", "seen");
const viewport = { width: 1920, height: 1080 };

async function twoPlayers(browser: import("@playwright/test").Browser) {
  const host = await (await browser.newContext({ viewport })).newPage();
  await signIn(host);
  await clearEverything(host);
  const guest = await (await browser.newContext({ viewport })).newPage();
  await signInAs(guest, secondUser, secondPassword);
  await clearEverything(guest);
  return { host, guest };
}

const myTurn = async (page: Page) => (await page.locator(".gs-whose-mine").count()) > 0;

test("Fireball's chosen targets and what each extra one costs, by real clicks", async ({
  browser,
}) => {
  const pkg = join(process.cwd(), "..", "Test Deck", "numbers-deck.zip");
  test.skip(!existsSync(pkg), "no numbers deck package (CI builds it)");
  mkdirSync(SHOTS, { recursive: true });
  const { host, guest } = await twoPlayers(browser);
  try {
    const deck = await sharedDeck(host, guest, pkg);
    const mountains = (n: number) => Array.from({ length: n }, () => "Mountain");
    await startAMatch(host, guest, deck, {
      deal: {
        host: { hand: ["Fireball", ...mountains(6)], battlefield: mountains(5), top: mountains(6) },
        guest: {
          hand: mountains(7),
          battlefield: ["Gray Ogre", "Hill Giant"],
          top: mountains(6),
        },
      },
    });
    const panel = matchPanel(host);
    const targets = panel.locator('.gs-win[data-kind="chooseTargetsFor"]');
    const dial = panel.locator('.gs-win[data-kind="announceRequirements"]:has(.gs-dial)');
    let seen = false;
    let told = 0;
    const watch = driveGame([host, guest], { budgetMs: 240_000, stepMs: 120_000, everyMs: 300 });
    while (!seen && watch.running()) {
      await watch.check();
      await host.mouse.move(0, 0);
      if (Date.now() - told > 20_000) {
        // Where the game stands, should it never get there.
        told = Date.now();
        const line = async (page: Page) =>
          (
            await matchPanel(page)
              .locator(".gs-rail")
              .first()
              .innerText()
              .catch(() => "")
          )
            .replace(/\s+/g, " ")
            .slice(0, 120);
        console.log(`0267 fireball: host [${await line(host)}] guest [${await line(guest)}]`);
      }
      if ((await targets.count()) > 0) {
        const chosen = targets.locator(".gs-targets-chosen-one");
        if ((await chosen.count()) < 2) {
          const fresh = host
            .locator(
              '.bf-cards button.bf-card[data-choosable="true"]:not([data-chosen-target="true"])',
            )
            .filter({ hasText: /^(Gray Ogre|Hill Giant)/ });
          await clickNow(fresh.first());
          continue;
        }
        await expect(targets.locator(".gs-cost-each")).toHaveText([
          /^You have mana for \d+ targets?\.$/,
          "Each target after the first costs 1 more mana.",
        ]);
        await expect(targets.locator(".gs-targets-chosen")).toHaveText(/^Chosen so far:/i);
        const lines = (await chosen.allTextContents()).map((t) => t.trim()).sort();
        expect(lines).toHaveLength(2);
        expect(lines[0]).toMatch(/^\S+'s Gray Ogre$/);
        expect(lines[1]).toMatch(/^\S+'s Hill Giant$/);
        // One per line: the second line stands under the first.
        const [a, b] = await chosen.evaluateAll((els) =>
          els.map((e) => e.getBoundingClientRect().top),
        );
        expect(b!).toBeGreaterThan(a! + 4);
        await still(host);
        await host.screenshot({ path: join(SHOTS, "0267-5-fireball-targets.png") });
        seen = true;
        break;
      }
      if ((await dial.count()) > 0) {
        const n = Number(await dial.locator(".gs-dial-n").textContent());
        if (n < 2) {
          await clickNow(dial.locator("button.gs-dial-step").last());
          continue;
        }
        await clickNow(dial.locator("button.gs-dial-go"));
        continue;
      }
      if (await myTurn(host)) {
        const fireball = host
          .locator('[data-zone="viewer:hand"][data-choosable="true"]')
          .filter({ hasText: /^Fireball/ });
        if ((await fireball.count()) > 0) {
          await clickNow(fireball.first());
          const row = host.locator(".gs-popup-actions button").filter({ hasText: /Fireball/ });
          if ((await row.count()) > 0) await clickNow(row.first());
          continue;
        }
      }
      // Anything else (the guest's turn, steps on the way to the main phase): pass on.
      for (const page of [host, guest]) {
        if ((await matchPanel(page).locator("button.gs-act-combat").count()) > 0) {
          await passCombat(page);
          continue;
        }
        const act = passOrAct(page).first();
        if ((await act.count()) > 0) await clickUnless(act, '[data-kind="chooseTargetsFor"]');
      }
    }
    expect(seen, "Fireball's target window with two targets chosen").toBe(true);
  } finally {
    await clearEverything(host).catch(() => undefined);
    await host.context().close();
    await guest.context().close();
  }
});

test("the stack strips, the gold button, one count, whole names and the rows, said again", async ({
  browser,
}) => {
  mkdirSync(SHOTS, { recursive: true });
  const { host, guest } = await twoPlayers(browser);
  const g = await relay(guest);
  const pic = shooter(SHOTS, { prefix: "0267-" });
  try {
    const deck = await sharedDeck(
      host,
      guest,
      join(process.cwd(), "..", "Test Deck", "ci-deck.zip"),
    );
    // luck: the boards are faked over the socket; a hand card only lends its picture
    await startAMatch(host, guest, deck);
    await takeOver([guest, g]);

    const snap = JSON.parse(g.lastSnap) as { state: Record<string, unknown> };
    const you = g.seat;
    const them = 3 - you;
    const hand = snap.state["hand"] as Frame[];
    const art = hand.map((c) => c["art"] as string | undefined).find(Boolean);
    let revision = Number(snap.state["stateRevision"]) + 1000;
    const board = (over: Frame) =>
      g.send({
        ...snap,
        state: {
          ...snap.state,
          stack: [],
          casting: [],
          battlefield: [],
          ...over,
          stateRevision: ++revision,
        },
      });
    let decision = 900_000;
    const ask = (question: Frame) =>
      g.send({
        type: "DECISION_REQUEST",
        decisionId: ++decision,
        actedForSeat: you,
        authorisedSeat: you,
        stateVersion: revision,
        mandatory: false,
        options: [],
        ...question,
      });
    const clear = () => g.send({ type: "DECISION_CLEARED" });
    const card = (id: string, name: string, over: Frame = {}) => ({
      ...hand[0]!,
      id,
      seat: you,
      owner: you,
      name,
      kind: "instant",
      types: "Instant",
      power: null,
      toughness: null,
      tapped: false,
      faceDown: false,
      known: true,
      counters: [],
      keywords: [],
      art,
      zone: "hand",
      ...over,
    });
    const entry = (n: number) => ({
      id: `stack:${9900 + n}`,
      source: null,
      name: n === 8 ? "Lightning Bolt" : `Shock`,
      description: "",
      kind: "spell",
      controller: n % 2 ? them : you,
      owner: n % 2 ? them : you,
      targets: [],
      art,
      manaCost: "{R}",
    });

    // Item 1 -- twelve spells; strip 8 (your Lightning Bolt) pointed at, then Tab.
    board({ stack: Array.from({ length: 12 }, (_, i) => entry(12 - i)) });
    const strips = guest.locator('button[data-zone="stack"]');
    await expect(strips.first()).toBeVisible({ timeout: 30_000 });
    await still(guest);
    const bolt = guest.locator('button[data-zone="stack"][data-object-id="stack:9908"]');
    const slot = bolt.locator("xpath=ancestor::*[contains(@class,'bf-stack-slot')][1]");
    const band = Number(
      await slot.evaluate(
        (el) => (el as HTMLElement).style.getPropertyValue("--stack-band") || "1",
      ),
    );
    const box = (await bolt.boundingBox())!;
    await guest.mouse.move(box.x + box.width / 2, box.y + (box.height * band) / 2);
    const note = guest.locator(".gs-card-note");
    await expect(note).toBeVisible(SOON);
    await expect(note).toContainText("Lightning Bolt");
    const n = (await note.boundingBox())!;
    const shown = { top: box.y, bottom: box.y + box.height * band };
    expect
      .soft(
        Math.abs(n.y + n.height / 2 - (shown.top + shown.bottom) / 2),
        "the note level with strip 8",
      )
      .toBeLessThan(box.height * band);
    await pic(guest, "1-strip-note");
    await guest.mouse.move(0, 0);
    // The strips in sight (two are rolled out of it, under "2 more"), top to bottom.
    const inSight = guest.locator('.bf-stack-slot:not([data-rolled]) > button[data-zone="stack"]');
    const seen = await inSight.evaluateAll((els) =>
      els
        .map((e) => ({
          id: e.getAttribute("data-object-id") ?? "",
          top: e.getBoundingClientRect().top,
        }))
        .sort((a, b) => a.top - b.top)
        .map((s) => s.id),
    );
    expect(seen.length).toBe(10);
    await guest.locator(`button[data-object-id="${seen[0]}"]`).focus();
    const order: string[] = [];
    for (let i = 0; i < seen.length; i += 1) {
      order.push(
        (await guest.evaluate(() => document.activeElement?.getAttribute("data-object-id"))) ?? "",
      );
      if (i === 4) {
        await still(guest);
        await pic(guest, "1-strip-ring");
      }
      await guest.keyboard.press("Tab");
    }
    expect.soft(order, "Tab walks the strips top to bottom, one run").toEqual(seen);
    await guest.locator("body").focus();

    // Item 2 -- the concede window's gold button, pointed at.
    board({});
    await guest.locator('[data-hover-note="Game menu"]').click();
    await guest.getByRole("button", { name: /^Concede/ }).click();
    const keep = guest.locator(".gs-win button.gs-win-btn-main").first();
    await expect(keep).toBeVisible(SOON);
    await keep.hover();
    await still(guest);
    const look = await keep.evaluate((el) => getComputedStyle(el).backgroundImage);
    expect.soft(look, "still gold when pointed at").toContain("gradient");
    await pic(guest, "2-gold-hover");
    await guest.keyboard.press("Escape");
    await guest.keyboard.press("Escape");

    // Item 3 -- a discard cost: one count.
    const discards = ["Forest", "Plains", "Island"].map((name, i) =>
      card(`card:991${i}`, name, { kind: "land", types: "Basic Land" }),
    );
    board({ hand: discards });
    ask({
      kind: "chooseCardsToDiscardFrom",
      prompt: "Collective Brutality: discard 2 cards to pay its cost.",
      about: { name: "Collective Brutality", kind: "spell", from: "hand" },
      mandatory: true,
      picking: { word: "DISCARD", tone: "discard", lean: false, picked: [], least: 2, most: 2 },
      options: discards.map((c) => ({
        actionId: String(c.id),
        label: String(c.name),
        objectId: c.id,
      })),
    });
    await expect(
      guest.getByText("Collective Brutality: discard 2 cards to pay its cost."),
    ).toBeVisible(SOON);
    await still(guest);
    await pic(guest, "3-discard-count");
    expect.soft(await guest.locator(".gs-screen").textContent()).not.toContain("(1 of 2)");
    clear();

    // Item 4 -- Grizzly Bears in hand with no picture, pointed at: its whole name.
    board({
      hand: [
        card("card:9920", "Grizzly Bears", {
          kind: "creature",
          types: "Creature — Bear",
          power: 2,
          toughness: 2,
          art: undefined,
        }),
      ],
    });
    const bears = guest.locator('[data-zone="viewer:hand"]').filter({ hasText: /Grizzly Bears/ });
    // Dealt from the library first: pointed at on its way, the card flies out from under the pointer.
    await expect(bears).toBeVisible(SOON);
    await still(guest);
    await bears.hover();
    const face = guest.locator(".bf-read-face");
    await expect(face).toBeVisible(SOON);
    await still(guest);
    await pic(guest, "4-whole-name");
    const cut = await face.evaluate(
      (el) =>
        [...el.querySelectorAll("*")].filter(
          (e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== "visible",
        ).length,
    );
    expect.soft(cut, "no words cut off on the enlarged card").toBe(0);
    await expect.soft(face).toContainText("Grizzly Bears");
    await guest.mouse.move(0, 0);

    // Item 18 -- List choices: Rift Bolt's suspend row without its reminder.
    const rift = card("card:9930", "Rift Bolt", { kind: "sorcery", types: "Sorcery" });
    board({ hand: [rift] });
    ask({
      kind: "chooseSpellAbilityToPlay",
      options: [
        {
          actionId: "play:card:9930:1",
          objectId: "card:9930",
          label: "Rift Bolt · {2}{R} · Rift Bolt deals 3 damage to any target.",
        },
        {
          actionId: "play:card:9930:2",
          objectId: "card:9930",
          label:
            "Rift Bolt · {R} · Suspend 1—{R} (If you could begin to cast this card by putting it onto the stack from your hand, you may pay {R} and exile it with a time counter on it. At the beginning of your upkeep, remove a time counter. When the last is removed, you may play it without paying its mana cost.)",
        },
      ],
    });
    await guest.locator(".gs-list-choices").click();
    const list = guest.locator(".gs-win").filter({ hasText: /Suspend 1/ });
    await expect(list).toBeVisible(SOON);
    await expect.soft(list).not.toContainText("time counter");
    await still(guest);
    await pic(guest, "18-list-choices");
    await guest.keyboard.press("Escape");

    // Rift Bolt's pop-up: the same row without its reminder (item 18).
    await guest
      .locator('[data-zone="viewer:hand"]')
      .filter({ hasText: /Rift Bolt/ })
      .click();
    await expect(guest.locator(".gs-popup-actions button").first()).toBeVisible(SOON);
    await expect.soft(guest.locator(".gs-popup-actions")).not.toContainText("time counter");
    await still(guest);
    await pic(guest, "18-popup-row");
    await guest.keyboard.press("Escape");
    clear();

    // Item 20 -- Fire // Ice's pop-up: its halves' rows start at the left.
    board({ hand: [card("card:9935", "Fire // Ice")] });
    ask({
      kind: "chooseSpellAbilityToPlay",
      options: [
        {
          actionId: "play:fire",
          objectId: "card:9935",
          label:
            "Fire // Ice · Fire · {1}{R} · Fire deals 2 damage divided as you choose among one or two targets.",
        },
        {
          actionId: "play:ice",
          objectId: "card:9935",
          label: "Fire // Ice · Ice · {1}{U} · Tap target permanent. Draw a card.",
        },
      ],
    });
    await guest.locator('[data-zone="viewer:hand"]').filter({ hasText: /Fire/ }).click();
    const rows = guest.locator(".gs-popup-actions button");
    await expect(rows).toHaveCount(2, SOON);
    const lefts = await rows.evaluateAll((els) =>
      els.map(
        (b) =>
          (b.firstElementChild as HTMLElement).getBoundingClientRect().left -
          b.getBoundingClientRect().left,
      ),
    );
    for (const l of lefts) expect.soft(l, "the row's words start at its left").toBeLessThan(20);
    await still(guest);
    await pic(guest, "20-popup-rows");
    await guest.keyboard.press("Escape");
    clear();

    // Item 19 -- Brainstorm's put-back with both picked: Done alone.
    const put = ["Forest", "Plains", "Brainstorm"].map((name, i) =>
      card(`card:994${i}`, name, i < 2 ? { kind: "land", types: "Basic Land" } : {}),
    );
    board({ hand: put });
    ask({
      kind: "chooseEntitiesForEffect",
      prompt: "Put 2 cards from your hand on top of your library.",
      about: { name: "Brainstorm", kind: "spell", from: "stack" },
      mandatory: true,
      picking: {
        word: "LIBRARY",
        tone: "library",
        lean: false,
        picked: put
          .slice(0, 2)
          .map((c) => ({ objectId: c.id, actionId: `unpick:${String(c.id)}`, label: c.name })),
        least: 2,
        most: 2,
      },
      options: [{ actionId: "picks:done", label: "Done", objectId: null }],
    });
    await expect(guest.getByRole("button", { name: "Done with 2 Cards" })).toBeVisible(SOON);
    await expect.soft(guest.getByText("Choose them one at a time.")).toHaveCount(0);
    await expect.soft(guest.getByRole("button", { name: /^Pass(?! Until)/ })).toHaveCount(0);
    await still(guest);
    await pic(guest, "19-brainstorm-done");
    clear();
  } finally {
    await clearEverything(host).catch(() => undefined);
    await host.context().close();
    await guest.context().close();
  }
});
