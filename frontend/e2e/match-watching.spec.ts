// Spec 0047 -- watching a game; spec 0067 -- "Spectate", made whole.
//
// F-0047-A: a third account spectates a playing room: a live, read-only
//   game, the table, no hand, never a question.
// F-0067-G (was F-0047-C): every game can be spectated -- no "Let people
//   watch" -- but only once the board is up: a greyed "Starting…" while the
//   players load and choose their hands, then a LIVE badge and Spectate.
// F-0067-H (was F-0047-D): the players see how many are watching, and
//   pointing at it lists who.
// F-0067-E/F: the spectator reads the public play log, read-only, and can
//   switch sides; never a hand card.
// F-0067-C/D: a network hiccup is ridden out; at the end the spectator is
//   told who won (the slim card), the connection closes cleanly (no red
//   "no longer connected"), and a rematch is followed.
// F-0067-A/B: the life on a plate steps down at each hit (slow-motion
//   frames), and a life below zero shows on the shield and in the words.
// (F-0047-B / F-0067-E, no spectator frame or line names a hand card, is
// the Lab's: check-spectator.py and the cross-game check-hidden-hands.py.)

import { expect, test, type Page } from "@playwright/test";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { extraPlayers, secondPassword, secondUser, signIn, signInAs, testUser } from "./helpers";
import {
  attackWithAll,
  chatButton,
  clearEverything,
  clickIf,
  clickNow,
  clickUnlessCombat,
  deltaSwitches,
  discardIfAsked,
  expectReady,
  gameChat,
  lifeSettled,
  markReady,
  matchPanel,
  passButton,
  passCombat,
  PAYING,
  seatOf,
  settlePregame,
  sharedDeck,
  SOON,
  startAMatch,
  watchDeltas,
  gameMenu,
} from "./match-helpers";
import { driveGame } from "./game-driver";
import { motionOver } from "./waits";

const pkg = join(process.cwd(), "..", "Test Deck", "ci-deck.zip");
const goblins = join(process.cwd(), "..", "Test Deck", "goblin-deck.zip");
/** Where the pictures go: SPEC_SHOTS, or the test results. */
const SHOTS = process.env["SPEC_SHOTS"] ?? "test-results/seen/0067";
mkdirSync(SHOTS, { recursive: true });
const picturePath = (name: string) => join(SHOTS, name);

/** The game screen's turn number, as a page shows it. */
const turnOf = async (page: Page) =>
  Number(
    (await page
      .locator(".gs-turn-value")
      .first()
      .textContent({ timeout: 1_000 })
      .catch(() => "0")) ?? 0,
  );

/** Both players pass whatever they are asked until [enough]: the game goes on. [each]: after every pass. */
async function playOn(
  host: Page,
  guest: Page,
  enough: () => Promise<boolean>,
  budgetMs: number,
  each: () => Promise<void> = () => Promise.resolve(),
) {
  const watch = driveGame([host, guest], {
    budgetMs,
    stepMs: 120_000,
    everyMs: 250,
    seen: () => turnOf(host),
  });
  while (!(await enough()) && watch.running()) {
    await watch.check();
    for (const page of [host, guest]) {
      const list = matchPanel(page).locator(
        ".gs-question li button, .gs-win li button, button.gs-win-tile:not(:disabled), .gs-win button.gs-win-btn-main",
      );
      // Discarding down to seven at cleanup: pick a card, then Discard (spec 0061).
      if (await discardIfAsked(page)) continue;
      if ((await passButton(page).count()) > 0) await clickNow(passButton(page));
      else if ((await list.count()) > 0) await clickNow(list.first());
    }
    await each();
  }
}

/** The players' next game in the same room: Back to the room, Ready, Start. */
async function rematch(host: Page, guest: Page) {
  for (const page of [host, guest]) {
    await page.getByRole("button", { name: /^Back to the room/i }).click();
    await expect(page).toHaveURL(/\/play$/, { timeout: 30_000 });
  }
  await markReady(host);
  await expectReady(seatOf(host, testUser));
  await expectReady(seatOf(guest, testUser));
  await markReady(guest);
  await expectReady(seatOf(guest, secondUser));
  await expectReady(seatOf(host, secondUser));
  const start = host.getByRole("button", { name: "Start Game" });
  await expect(start).toBeEnabled();
  await start.click();
  await settlePregame(host, guest);
}

test.describe.configure({ mode: "serial" });

test("a third player spectates: Starting…, Spectate, the log, Switch sides, a hiccup, the result, a rematch", async ({
  browser,
}) => {
  test.skip(!existsSync(pkg) || extraPlayers.length === 0, "no deck package or no third account");
  const viewport = { width: 1920, height: 1080 };
  const host = await (await browser.newContext({ viewport })).newPage();
  await signIn(host);
  await clearEverything(host);
  const guest = await (await browser.newContext({ viewport })).newPage();
  await signInAs(guest, secondUser, secondPassword);
  await clearEverything(guest);
  const viewerContext = await browser.newContext({ viewport });
  const viewer = await viewerContext.newPage();
  // P11-D4 (F-0117-H): the spectator's page is the browser gate too.
  const viewed = watchDeltas(viewer, "spectator");
  const watcher = extraPlayers[0]!;
  await signInAs(viewer, watcher.name, watcher.password);
  await clearEverything(viewer);
  try {
    const deck = await sharedDeck(host, guest, pkg);
    await viewer.goto("/play");
    // F-0067-G: no "Let people watch" when opening a room.
    await expect(host.getByRole("checkbox", { name: /watch/i })).toHaveCount(0);
    // luck: a spectator watches whatever playOn() plays, any hand, either seat first
    await startAMatch(host, guest, deck, { settle: false });

    // F-0067-G: while they load and choose their hands, "Starting…", greyed.
    // Spec 0133 (4): a game being played is a row under "Games Being Played".
    const room = viewer.locator("article.pa-game-row", { hasText: testUser });
    const starting = room.getByRole("button", { name: "Starting…" });
    await expect(starting).toBeVisible({ timeout: 120_000 });
    await expect(starting).toBeDisabled();
    await expect(room.getByRole("link", { name: /Spectate/ })).toHaveCount(0);
    await room.screenshot({ path: picturePath("01-lobby-starting.png") });

    await settlePregame(host, guest);
    const spectate = room.getByRole("link", { name: /Spectate/ });
    await expect(spectate).toBeVisible({ timeout: 60_000 });
    await expect(room.locator(".pa-live")).toHaveText("Live");
    await room.screenshot({ path: picturePath("02-lobby-spectate.png") });
    await spectate.click();
    await expect(viewer).toHaveURL(/\/watch\//);

    // The chip says what is watched; the old "You are watching" pill is gone.
    const chip = viewer.getByTestId("spectating-chip");
    await expect(chip).toContainText("Spectating", { timeout: 60_000 });
    await expect(chip).toContainText(" vs ");
    await expect(viewer.locator(".gs-watching")).toHaveCount(0);
    await expect(viewer.locator(".gs-seat")).toHaveCount(2);

    // F-0067-H: the players see one person watching, and pointing lists who.
    for (const page of [host, guest]) {
      await expect(page.locator(".gs-watching")).toContainText("One watching", { timeout: 30_000 });
    }
    const pill = host.locator(".gs-watching");
    await pill.hover();
    const names = host.getByTestId("watching-list");
    await expect(names).toBeVisible();
    await expect(names).toContainText("Watching");
    await expect(names.locator("li")).toHaveCount(1);
    await expect(names.locator("li")).not.toHaveText("");
    await expect(pill).toHaveText("One watching");
    // Beside the column, over the table's edge: the ladder is not covered.
    const list = (await names.boundingBox())!;
    const ladder = (await host.locator(".gs-ladder-head").boundingBox())!;
    expect(list.x + list.width, "the list stays left of the turn ladder").toBeLessThanOrEqual(
      ladder.x,
    );
    await host.screenshot({ path: picturePath("03-players-see-who-is-watching.png") });
    // The same list with five names (more accounts than the test has: the
    // four extra lines are added to the real list, to look at the size).
    await names.evaluate((el) => {
      const ul = el.querySelector("ul")!;
      for (const name of ["Bob the Builder", "Carol", "Dave", "Eleanor Rigby"]) {
        const li = document.createElement("li");
        li.textContent = name;
        ul.appendChild(li);
      }
    });
    await host.screenshot({ path: picturePath("03b-watching-list-five-names.png") });

    // The game goes on; the spectator's table follows it, and they are
    // never shown a hand or asked anything.
    const before = await turnOf(viewer);
    let asked = 0;
    const onlyBacks = async () => {
      asked += await viewer.locator(".gs-win, .gs-question, button.gs-act").count();
      expect(await viewer.locator('[data-zone="viewer:hand"]').count()).toBe(0);
      // Spec 0260 item 5 (C-19): either seat's hand is backs only -- the card
      // back's picture, no card's face, no name, no words on any of its cards.
      const hands = viewer.locator('.bf-cards [data-zone$=":hand"]');
      const pictures = await hands
        .locator("img")
        .evaluateAll((imgs) => imgs.map((img) => (img as HTMLImageElement).currentSrc));
      // The back, as a player sees the other player's hand.
      const back = await host
        .locator('.bf-cards [data-zone="opponent:hand"] img')
        .first()
        .evaluate((img) => (img as HTMLImageElement).currentSrc);
      expect(pictures.length, "the hands are drawn, as backs").toBeGreaterThan(0);
      expect(
        pictures.filter((src) => src !== back),
        "a hand card's face",
      ).toEqual([]);
      expect((await hands.allInnerTexts()).join("").trim(), "a hand card's words").toBe("");
    };
    const followed = async () => (await turnOf(viewer)) >= before + 2;
    await playOn(host, guest, followed, 120_000, onlyBacks);
    expect(await turnOf(viewer), "the spectator's table followed the game").toBeGreaterThanOrEqual(
      before + 2,
    );
    expect(asked, "a spectator is never asked anything").toBe(0);
    // F-0117-H: with spectator deltas on, the public view came as deltas (and
    // each rebuilt one equalled the server's whole board: watchDeltas); off,
    // whole boards only, as before P11-D4.
    const switches = deltaSwitches();
    if (switches?.spectators)
      expect(viewed.deltas, "the spectator was sent deltas").toBeGreaterThan(0);
    else if (switches) expect(viewed.deltas, "spectator deltas are off: whole boards").toBe(0);
    await viewer.screenshot({ path: picturePath("04-spectator-chip.png") });

    // F-0067-E: the public play log, read-only: no chat, no box to type in.
    await expect(chatButton(viewer)).toHaveText("Play Log");
    await chatButton(viewer).click();
    const log = gameChat(viewer);
    await expect(log.locator(".gs-cw-title")).toHaveText("Play Log (Read Only)");
    await expect(log.locator(".gs-log-lines")).toContainText(/drew/, { timeout: 30_000 });
    await expect(log.getByRole("textbox")).toHaveCount(0);
    await expect(log.locator(".gs-cw-tabs button", { hasText: /^Chat/ })).toBeHidden();
    await motionOver(viewer); // the drawer has slid in
    await viewer.screenshot({ path: picturePath("05-spectator-play-log.png") });
    await log.locator('[data-hover-note="Close the play log"]').click();

    // F-0067-F: Switch sides turns the table round, plates and all.
    const bottom = async () =>
      viewer.locator(".gs-seat-viewer").getAttribute("data-seat", { timeout: 5_000 });
    const was = await bottom();
    await viewer.screenshot({ path: picturePath("06-switch-sides-before.png") });
    await viewer.getByRole("button", { name: "Switch Sides" }).click();
    await viewer.screenshot({ path: picturePath("07a-switch-sides-fading.png") });
    await expect.poll(bottom).not.toBe(was);
    await viewer.screenshot({ path: picturePath("07b-switch-sides-turned-plates-gliding.png") });
    await motionOver(viewer);
    await viewer.screenshot({ path: picturePath("08-switch-sides-after.png") });
    expect(await viewer.locator('[data-zone="viewer:hand"]').count(), "still no hand").toBe(0);

    // F-0067-D: a hiccup is ridden out -- never "game over".
    // The game goes on a turn without them; back on the line, their table catches up with it.
    await viewerContext.setOffline(true);
    const cutAt = await turnOf(host);
    await playOn(host, guest, async () => (await turnOf(host)) > cutAt, 60_000);
    await viewerContext.setOffline(false);
    const backAt = await turnOf(host);
    await playOn(host, guest, async () => (await turnOf(viewer)) >= backAt, 60_000);
    expect(await turnOf(viewer), "the spectator's table caught up").toBeGreaterThanOrEqual(backAt);
    await expect(viewer.getByTestId("spectator-over")).toHaveCount(0);
    await expect(viewer.getByTestId("spectating-chip")).toBeVisible({ timeout: 60_000 });
    expect(viewer.url()).toMatch(/\/watch\//);

    // F-0067-C: the host concedes; the spectator is told who won and why.
    const menu = matchPanel(host);
    await gameMenu(menu).click();
    await menu.getByRole("button", { name: "Concede" }).click();
    await menu
      .locator(".gs-end-ask")
      .filter({ hasText: "Concede This Game?" })
      .getByRole("button", { name: "Concede", exact: true })
      .click();
    const over = viewer.getByTestId("spectator-over");
    await expect(over).toBeVisible({ timeout: 60_000 });
    await expect(over.getByRole("heading")).toHaveText(/Won$/);
    await expect(over).toContainText("conceded");
    await expect(over.getByRole("button", { name: "Back to the Lobby" })).toBeVisible();
    await viewer.screenshot({ path: picturePath("09-spectator-game-over.png") });
    // F-0067-D: closed cleanly -- no red "no longer connected", still.
    // still: the page must not say the line is lost, at once or when it would try to come back
    await viewer.waitForTimeout(6_000);
    await expect(viewer.getByText("You're no longer connected to the game")).toHaveCount(0);
    await expect(viewer.getByText("Reconnecting to the game")).toHaveCount(0);

    // F-0067-D: the players' next game in the room: the spectator follows.
    await rematch(host, guest);
    await expect(viewer.getByTestId("spectator-over")).toHaveCount(0, { timeout: 60_000 });
    await expect(viewer.getByTestId("spectating-chip")).toBeVisible({ timeout: 60_000 });
    await expect(viewer.locator(".gs-turn-value")).toBeVisible();
    // The one loading screen's burst, then the new game's table.
    await expect(viewer.locator(".gs-loading")).toHaveCount(0, { timeout: 30_000 });
    await viewer.screenshot({ path: picturePath("10-spectator-followed-rematch.png") });

    // Leaving: the players are told nobody is watching now.
    await viewer
      .getByTestId("spectating-chip")
      .getByRole("button", { name: "Stop", exact: true })
      .click();
    await expect(viewer).toHaveURL(/\/play$/);
    await expect(host.locator(".gs-watching")).toHaveCount(0, { timeout: 30_000 });
  } finally {
    await clearEverything(host).catch(() => undefined);
    await clearEverything(guest).catch(() => undefined);
    await clearEverything(viewer).catch(() => undefined);
    // Closed, or a page left signed in follows the player into the next
    // test's game and answers for them there (CI 2026-11-03: a paused
    // response window passed by the previous test's page).
    await host.context().close();
    await guest.context().close();
    await viewer.context().close();
  }
});

/** Every animation the page makes runs at this rate (the fights, their marks, the plates' clock). */
const SLOW = 0.2;

test("life steps down at each hit, and a life below zero shows on the shield and in the words", async ({
  browser,
}) => {
  test.skip(
    !existsSync(goblins) || extraPlayers.length === 0,
    "no goblin deck or no third account",
  );
  const viewport = { width: 1920, height: 1080 };
  const host = await (await browser.newContext({ viewport })).newPage();
  await signIn(host);
  await clearEverything(host);
  const guest = await (await browser.newContext({ viewport })).newPage();
  await signInAs(guest, secondUser, secondPassword);
  await clearEverything(guest);
  const viewer = await (await browser.newContext({ viewport })).newPage();
  const watcher = extraPlayers[0]!;
  await signInAs(viewer, watcher.name, watcher.password);
  await clearEverything(viewer);
  // The spectator's page plays every animation slowly while asked to: the
  // fights and the plate's steps share one clock, so they stay together.
  await viewer.addInitScript((rate) => {
    // eslint-disable-next-line @typescript-eslint/unbound-method -- called back with apply(this)
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (this: Element, ...args: Parameters<typeof animate>) {
      const made = animate.apply(this, args);
      if ((window as unknown as { __slow?: boolean }).__slow) made.playbackRate = rate;
      return made;
    };
  }, SLOW);
  try {
    const deck = await sharedDeck(host, guest, goblins);
    // Spec 0271 -- the host begins with four goblins in play, so its first
    // attack is a fight of several blows; it lands and casts one more each turn.
    await startAMatch(host, guest, deck, {
      deal: {
        host: {
          hand: [
            "Mountain",
            "Mountain",
            "Mountain",
            "Goblin Guide",
            "Raging Goblin",
            "Monastery Swiftspear",
            "Jackal Pup",
          ],
          top: [
            "Mountain",
            "Goblin Guide",
            "Mountain",
            "Raging Goblin",
            "Mountain",
            "Monastery Swiftspear",
            "Mountain",
            "Jackal Pup",
          ],
          battlefield: ["Goblin Guide", "Raging Goblin", "Monastery Swiftspear", "Jackal Pup"],
        },
      },
    });
    await viewer.goto("/play");
    const spectate = viewer.locator("article.pa-game-row").getByRole("link", { name: /Spectate/ });
    await expect(spectate).toBeVisible({ timeout: 60_000 });
    await spectate.click();
    await expect(viewer.getByTestId("spectating-chip")).toBeVisible({ timeout: 60_000 });
    await viewer.evaluate(() => {
      (window as unknown as { __slow?: boolean }).__slow = true;
    });

    // The guest's plate, as the spectator sees it (the host's side is at the bottom).
    const guestLife = viewer.locator(".gs-seat-opponent .gs-life-n");
    const frames: { run: number; at: number; life: string; file: string }[] = [];
    let filmed = 0;
    let runs = 0;
    let hits = 0;
    const watch = driveGame([host, guest], {
      budgetMs: 240_000,
      stepMs: 120_000,
      everyMs: 120,
      seen: async () => ({
        filmed,
        hits,
        life: await guestLife.textContent(SOON).catch(() => null),
      }),
      allowEnd: true,
    });
    while (watch.running()) {
      if ((await viewer.getByTestId("spectator-over").count()) > 0) break;
      await watch.check();

      // A fight playing on the spectator's page with several blows at the
      // guest: film it, frame by frame, numbered.
      const fighting = await viewer.evaluate(() =>
        document.getAnimations().some((a) => a.id === "fight-clock" && a.playState === "running"),
      );
      if (fighting && filmed < 2) {
        const start = Date.now();
        const seen = new Set<string>();
        let n = 0;
        runs += 1;
        while (
          Date.now() - start < 40_000 &&
          (await viewer.evaluate(() =>
            document
              .getAnimations()
              .some((a) => a.id === "fight-clock" && a.playState === "running"),
          ))
        ) {
          const life = (await guestLife.textContent(SOON).catch(() => null)) ?? "";
          seen.add(life);
          const file = picturePath(
            `life-fight-${String(runs).padStart(2, "0")}-frame-${String(++n).padStart(3, "0")}-life-${life}.png`,
          );
          await viewer.screenshot({ path: file });
          frames.push({ run: runs, at: Date.now() - start, life, file });
        }
        hits = Math.max(hits, seen.size - 1);
        filmed += seen.size > 2 ? 1 : 0;
        continue;
      }

      for (const page of [host, guest]) {
        await page.mouse.move(0, 0);
        const panel = matchPanel(page);
        if (await discardIfAsked(page)) continue;
        if ((await page.locator(".gs-over").count()) > 0) break;
        const kind =
          (await panel
            .locator(".gs-combat")
            .getAttribute("data-kind", { timeout: 200 })
            .catch(() => null)) ?? "";
        if (kind === "declareAttackers") {
          // The host attacks with everything it can, every turn.
          if (page === host) await attackWithAll(page).catch(() => false);
          await clickNow(panel.locator("button.gs-act-combat"));
          continue;
        }
        if (kind === "declareBlockers") {
          // The guest never blocks: every attacker reaches the guest's plate.
          await passCombat(page);
          continue;
        }
        const priority =
          (await panel
            .locator("button.gs-act:not(.gs-act-combat):not(.gs-act-cancel):not(.gs-act-discard)")
            .count()) > 0;
        if (!priority) {
          const mana = page.locator(
            '.bf-cards button[data-choosable="true"]:not([data-zone="viewer:hand"])',
          );
          const listed = panel.locator(".gs-question li button, .gs-win li button");
          if ((await listed.count()) > 0) await clickUnlessCombat(listed);
          // A board card is mana only while "Pay the mana" is asked: priority
          // can come back between the look above and this click, and a click
          // then activates Mogg Fanatic (CI 45050944578), which no branch answers.
          else if ((await mana.count()) > 0) await clickIf(mana, PAYING);
          else await clickNow(passButton(page));
          continue;
        }
        // The host plays a Mountain, then its goblins; the guest only lands.
        const hand = page.locator(
          '[data-zone="viewer:hand"][data-choosable="true"]:not([data-unpayable="true"])',
        );
        const picks =
          page === host
            ? [hand.filter({ hasText: /^Mountain/ }), hand.filter({ hasNotText: /^Mountain/ })]
            : [hand.filter({ hasText: /^Mountain/ })];
        let acted = false;
        for (const pick of picks) {
          if ((await pick.count()) > 0) {
            await clickNow(pick);
            acted = true;
            break;
          }
        }
        if (!acted) {
          await clickNow(
            panel.locator(
              "button.gs-act:not(.gs-act-combat):not(.gs-act-cancel):not(.gs-act-discard)",
            ),
          );
        }
      }
    }
    // F-0067-A: a fight was filmed in which the plate stepped at least twice.
    expect(
      filmed,
      `slow-motion frames: ${JSON.stringify(frames.map((f) => f.life))}`,
    ).toBeGreaterThan(0);
    expect(hits, "the plate stepped once per blow").toBeGreaterThanOrEqual(2);
    // The steps only ever go down while blows land (no lifelink here).
    const lives = frames.map((f) => Number(f.life));
    for (let i = 1; i < lives.length; i++) {
      if (frames[i]!.run === frames[i - 1]!.run) {
        expect(lives[i]!).toBeLessThanOrEqual(lives[i - 1]!);
      }
    }

    // F-0067-B, F-0067-C: the game ended on the guest's life; the spectator's
    // card says where it fell to, and so does the shield.
    const over = viewer.getByTestId("spectator-over");
    await expect(over).toBeVisible({ timeout: 120_000 });
    await viewer.evaluate(() => {
      (window as unknown as { __slow?: boolean }).__slow = false;
    });
    await expect(over).toContainText(/life fell to -?[0-9]+/);
    // The last blows may still be landing (slowly) under the card. A key
    // hurries whatever moves (Phase 10 A-00), and the plate settles on the
    // board's number at once (F-0067-A: a hurry settles).
    await viewer.keyboard.press("Shift");
    await lifeSettled(viewer);
    // Polled, not read once after 2 s (P11 test sweep, habit 3): the plate can
    // still be stepping on a slow runner.
    await expect
      .poll(async () => Number((await guestLife.textContent()) ?? "1"), { timeout: 15_000 })
      .toBeLessThanOrEqual(0);
    const final = Number((await guestLife.textContent()) ?? "1");
    expect(final).toBeLessThanOrEqual(0);
    await expect(over).toContainText(`life fell to ${final}`);
    if (String(final).length >= 3) {
      await expect(viewer.locator(".gs-seat-opponent .gs-life")).toHaveClass(/gs-life-long/);
    }
    await viewer.screenshot({ path: picturePath("11-spectator-game-over-life.png") });
    await host.screenshot({ path: picturePath("12-host-result-life.png") });
    await viewer
      .locator(".gs-seat-opponent .gs-life")
      .screenshot({ path: picturePath("13-shield-final-life.png") });
    // F-0067-B, item 8 A: three characters shrink to fit. A game rarely ends
    // that low, so the real shield is copied and given "-12" and the class
    // the plate gives a three-character life (lifeIsLong), to look at.
    await viewer.evaluate(() => {
      const real = document.querySelector(".gs-seat-opponent .gs-life")!;
      const copy = real.cloneNode(true) as HTMLElement;
      copy.querySelector(".gs-life-n")!.textContent = "-12";
      copy.classList.add("gs-life-long", "gs-life-preview");
      real.parentElement!.appendChild(copy);
    });
    await viewer
      .locator(".gs-life-preview")
      .screenshot({ path: picturePath("14-shield-three-characters.png") });
  } finally {
    await clearEverything(host).catch(() => undefined);
    await clearEverything(guest).catch(() => undefined);
    await clearEverything(viewer).catch(() => undefined);
    await host.context().close();
    await guest.context().close();
    await viewer.context().close();
  }
});
