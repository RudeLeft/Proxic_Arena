// The Next label, Chat & Log, an option you can't pay for and a graveyard's
// target window, in a real game -- spec 0256 items 1, 3, 15 and 20
// (Decision 123, Canvas 55), AGENTS TEST-012. Every click is real.
//
// Dealt: four Islands, Minamo and a Sol Ring on the host's table, Okina and
// Shinka on the guest's. In the host's main phase:
//   1. Early Frost at three lands with long names, a mana left floating;
//   2. Early Frost at one land;
//   3. Faerie Macabre: its cast can't be paid for; discarded, it aims at both
//      Early Frosts in the graveyard;
//   4. the guest says something, and Chat & Log counts it.
// Screenshots go to PROXIC_SHOTS (0256b-*.png), at 1920x1080 and 2560x1440.
//
//   node ci/tests/ci-decks.mjs --only next-label-deck.zip
import { test, expect, type Locator, type Page } from "@playwright/test";
import { existsSync, mkdirSync } from "node:fs";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import {
  chatButton,
  clearEverything,
  clickNow,
  discardIfAsked,
  gameChat,
  matchPanel,
  openChatOn,
  passButton,
  passCombat,
  PAYING,
  realClick,
  sharedDeck,
  startAMatch,
} from "./match-helpers";
import {
  deckZip,
  lit,
  onBoard,
  priorityHere,
  shooter,
  stackCount,
  stepOf,
  still,
} from "./game-kit";
import { until } from "./waits";

const pkg = deckZip("next-label-deck.zip");
const SHOTS = process.env.PROXIC_SHOTS ?? "test-results/seen";
const SMALL = { width: 1920, height: 1080 };
const LARGE = { width: 2560, height: 1440 };

/** The label's lines, what it lies over, how it stands under the act button, and the corner row. */
const look = (page: Page) =>
  page.evaluate(() => {
    const seen = (el: Element) => getComputedStyle(el).visibility !== "hidden";
    const label = [...document.querySelectorAll(".gs-next")].find(seen);
    const box = label?.getBoundingClientRect();
    const act = document.querySelector(".gs-act, .gs-waiting")!.getBoundingClientRect();
    const over = [
      ...document.querySelectorAll(
        ".bf-card, .gs-seat-viewer, .gs-seat-viewer .bf-tpointer-arrow, .gs-act, .gs-waiting",
      ),
    ].filter((el) => {
      const r = el.getBoundingClientRect();
      return (
        !!box &&
        r.width > 0 &&
        r.left < box.right - 0.5 &&
        r.right > box.left + 0.5 &&
        r.top < box.bottom - 0.5 &&
        r.bottom > box.top + 0.5
      );
    });
    const chat = document.querySelector(".gs-chat-button")?.getBoundingClientRect();
    return {
      lines: [...(label?.children ?? [])].map((line) => line.textContent.trim()),
      over: over.map((el) => el.className),
      act: { x: act.x, y: act.y, w: act.width, h: act.height },
      box: box && { x: box.x, y: box.y, w: box.width, h: box.height },
      chat: chat && { x: chat.x, y: chat.y, right: chat.right },
      listChoices: [...document.querySelectorAll(".gs-list-room button")].some(seen),
    };
  });
type Look = Awaited<ReturnType<typeof look>>;

/** The least contrast of [l]'s words with what is painted behind them, and that background's lightness. */
const contrast = (l: Locator) =>
  l.evaluate((el) => {
    type Rgb = number[];
    const parse = (text: string): Rgb[] =>
      [...text.matchAll(/rgba?\(([^)]+)\)/g)]
        .map((m) => m[1]!.split(/[ ,/]+/).map(Number))
        .filter((c) => (c[3] ?? 1) > 0);
    const light = (c: Rgb) => {
      const [r, g, b] = c.slice(0, 3).map((v) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    let behind: Rgb[] = [];
    for (let e: Element | null = el; e && behind.length === 0; e = e.parentElement) {
      const style = getComputedStyle(e);
      behind = parse(`${style.backgroundImage} ${style.backgroundColor}`);
    }
    const words = light(parse(getComputedStyle(el).color)[0]!);
    const ratio = (b: number) => (Math.max(words, b) + 0.05) / (Math.min(words, b) + 0.05);
    const lights = behind.map(light);
    return { ratio: Math.min(...lights.map(ratio)), behind: Math.max(...lights) };
  });

/** Until [ready], with every question in between answered: nothing cast, no attack. */
async function playOn(pages: Page[], ready: () => Promise<boolean>) {
  const there = await until(async () => {
    if (await ready()) return true;
    for (const page of pages) {
      if (await discardIfAsked(page)) continue;
      if ((await matchPanel(page).locator("button.gs-act-combat").count()) > 0)
        await passCombat(page);
      else if (await priorityHere(page)) {
        // Asked again once the move is here: it may be the very one waited for.
        if (await ready()) return true;
        await clickNow(passButton(page));
      }
    }
    return false;
  }, 120_000);
  expect(there, "the game went on").toBe(true);
}

/** The label is up: every stack card landed, no casting card in the air. */
const landed = async (page: Page) =>
  (await page.locator(".gs-next").count()) > 0 &&
  (await page.locator(".gs-cast").count()) === 0 &&
  (await page
    .locator(".bf-stack-slot")
    .evaluateAll(
      (els) => els.length > 0 && els.every((e) => Number(getComputedStyle(e).opacity) > 0.99),
    ));

test("the Next label under the act button; Chat & Log; an option you can't pay for; targets in a graveyard", async ({
  browser,
}) => {
  test.skip(!existsSync(pkg), "no next label deck package (CI builds it)");
  mkdirSync(SHOTS, { recursive: true });
  const host = await (await browser.newContext({ viewport: SMALL })).newPage();
  const guest = await (await browser.newContext({ viewport: SMALL })).newPage();
  const snap = shooter(SHOTS, { prefix: "0256b-" });
  const looks: Look[] = [];
  const lookAt = async (page: Page) => {
    const seen = await look(page);
    if (page === host && page.viewportSize()!.width === SMALL.width) looks.push(seen);
    return seen;
  };
  try {
    await signIn(host);
    await clearEverything(host);
    await signInAs(guest, secondUser, secondPassword);
    await clearEverything(guest);
    const deck = await sharedDeck(host, guest, pkg);
    const islands = Array.from({ length: 10 }, () => "Island");
    await startAMatch(host, guest, deck, {
      deal: {
        host: {
          hand: ["Early Frost", "Early Frost", "Faerie Macabre", ...islands.slice(0, 4)],
          top: islands,
          battlefield: [
            ...islands.slice(0, 4),
            "Minamo, School at Water's Edge",
            "Sol Ring",
            "Grizzly Bears",
          ],
        },
        guest: {
          hand: islands.slice(0, 7),
          top: islands,
          battlefield: ["Okina, Temple to the Grandfathers", "Shinka, the Bloodsoaked Keep"],
        },
      },
    });
    const frost = lit(host, /^Early Frost/);
    await playOn(
      [guest, host],
      async () =>
        /Main 1/.test(await stepOf(host)) &&
        (await priorityHere(host)) &&
        (await host.locator(".gs-seat-viewer .gs-life-active").count()) > 0 &&
        (await frost.count()) > 0,
    );
    const before = await lookAt(host);
    // The host's own countdown resolves its spell; only the guest is pressed for. A press for the
    // host, a moment after the spell resolved, would end the host's main phase instead.
    const resolved = () => playOn([guest], async () => (await stackCount(host)) === 0);

    /** Early Frost at [targets], paid with the Sol Ring (one mana too many) while it can be. */
    const castFrost = async (targets: Locator[]) => {
      await expect.poll(() => realClick(host, frost.first())).toBe(true);
      for (const target of targets) {
        await expect(target.and(host.locator('[data-choosable="true"]'))).toHaveCount(1);
        await realClick(host, target);
        await expect(target.and(host.locator('[data-chosen-target="true"]'))).toHaveCount(1);
      }
      const done = matchPanel(host).getByRole("button", { name: /^Done/ });
      await expect
        .poll(async () => {
          if ((await host.locator(PAYING).count()) > 0) return "paying";
          if ((await done.count()) > 0) await clickNow(done.first());
          return "choosing";
        })
        .toBe("paying");
      await expect
        .poll(
          async () => {
            if (await landed(host)) return "landed";
            const mana = onBoard(host, "viewer", /^(Sol Ring|Island)/).and(
              host.locator('[data-choosable="true"]'),
            );
            const ring = mana.filter({ hasText: /^Sol Ring/ });
            if ((await host.locator(PAYING).count()) > 0 && (await mana.count()) > 0)
              await realClick(host, (await ring.count()) > 0 ? ring.first() : mana.first());
            return "paying";
          },
          { timeout: 30_000 },
        )
        .toBe("landed");
    };

    // --- 1: three targets with long names, and a mana left floating.
    await castFrost([
      onBoard(host, "opponent", /^Okina/),
      onBoard(host, "opponent", /^Shinka/),
      onBoard(host, "viewer", /^Minamo/),
    ]);
    // Spec 0261 (Decision 126): the stack card says nothing of its targets; they wear the pointer.
    // First of all: the spell resolves by itself 5 s after it lands, and the pictures take a while.
    const stackWords = await host.locator(".bf-stack-slot").allInnerTexts();
    expect.soft(stackWords.join(" "), "no line of words on the stack card").not.toContain("→");
    await expect.soft(host.locator(".bf-slot:not(.bf-stack-slot) [data-pointer]")).toHaveCount(3);
    await expect(host.locator(".gs-seat-viewer .gs-mana")).toBeVisible();
    await expect.poll(() => landed(guest)).toBe(true);
    const several = { host: await lookAt(host), guest: await lookAt(guest) };
    await snap(host, "several-1920");
    await host.setViewportSize(LARGE);
    await still(host);
    const severalLarge = await look(host);
    await snap(host, "several-2560");
    await host.setViewportSize(SMALL);
    await snap(guest, "theirs-1920");
    for (const [seen, name] of [
      [several.host, "Your Early Frost"],
      [severalLarge, "Your Early Frost"],
      [several.guest, /^.+'s Early Frost$/],
    ] as const) {
      expect.soft(seen.lines[0]).toBe("Next");
      expect.soft(seen.lines[1] ?? "").toMatch(name);
      for (const land of ["Okina, Temple", "Shinka, the", "Minamo, School"])
        expect.soft(seen.lines[2] ?? "", "every target by name").toContain(land);
      expect.soft(seen.over, "what the label lies over").toEqual([]);
      // As wide as the act button and just under it.
      expect.soft(seen.box?.x).toBeCloseTo(seen.act.x, 0);
      expect.soft(seen.box?.w).toBeCloseTo(seen.act.w, 0);
      const gap = (seen.box?.y ?? 0) - seen.act.y - seen.act.h;
      expect.soft(gap, "under the act button").toBeGreaterThan(0);
      expect.soft(gap, "under the act button").toBeLessThan(20);
    }
    expect.soft(several.host.act, "the act button never moves").toEqual(before.act);

    // --- 2: one target.
    await resolved();
    await expect(frost).toHaveCount(1);
    await castFrost([onBoard(host, "opponent", /^Shinka/)]);
    const one = await lookAt(host);
    await snap(host, "one-1920");
    await host.setViewportSize(LARGE);
    await still(host);
    await snap(host, "one-2560");
    await host.setViewportSize(SMALL);
    // Spec 0266 item 10 (Decision 134 Q10): the guest's land, named with whose it is.
    expect
      .soft(one.lines)
      .toEqual([
        "Next",
        "Your Early Frost",
        expect.stringMatching(/^→ \S.*'s Shinka, the Bloodsoaked Keep$/),
      ]);
    expect.soft(one.over).toEqual([]);

    // --- 3: Faerie Macabre's cast can't be paid for: words you can read, not the ready gold.
    await resolved();
    await expect.poll(() => priorityHere(host)).toBe(true);
    await still(host);
    expect.soft((await lookAt(host)).lines, "nothing on the stack, no label").toEqual([]);
    const faerie = host.locator('[data-zone="viewer:hand"]').filter({ hasText: /^Faerie/ });
    await realClick(host, faerie);
    const why = host.getByText("Not enough mana right now");
    await expect(why).toBeVisible();
    await still(host);
    await snap(host, "not-enough-1920");
    await host.setViewportSize(LARGE);
    await still(host);
    await snap(host, "not-enough-2560");
    await host.setViewportSize(SMALL);
    await still(host);
    const words = await contrast(why);
    expect.soft(words.ratio, "Not enough mana right now can be read").toBeGreaterThan(4.5);
    expect.soft(words.behind, "on the dark, not the ready gold").toBeLessThan(0.1);
    const meets = await host.evaluate(() => {
      const box = (s: string) => document.querySelector(s)?.getBoundingClientRect();
      const window = document
        .querySelector(".gs-ab")!
        .closest("[data-window], .gs-question, .gs-win");
      const w = (window ?? document.querySelector(".gs-ab")!).getBoundingClientRect();
      const row = box(".gs-dock-row");
      return !!row && w.left < row.right && w.right > row.left && w.bottom > row.top;
    });
    expect.soft(meets, "the window over the corner buttons").toBe(false);

    // --- its targets in the graveyard keep their places, pick after pick.
    await realClick(host, host.locator(".gs-ab-discard"));
    const tiles = matchPanel(host).locator(".gs-win .gs-win-tile");
    await expect(tiles).toHaveCount(2);
    await still(host);
    const places = () =>
      tiles.evaluateAll((els) =>
        els.map((el) => {
          const r = el.getBoundingClientRect();
          return [Math.round(r.x), Math.round(r.y), Math.round(r.width)];
        }),
      );
    const first = await places();
    const picks = await tiles.evaluateAll((els) =>
      els.map((el) => (el as HTMLElement).dataset["tileOf"]!),
    );
    for (const [i, id] of picks.entries()) {
      await realClick(host, matchPanel(host).locator(`.gs-win [data-tile-of="${id}"]`));
      await still(host);
      expect.soft(await places(), `the cards after pick ${i + 1}`).toEqual(first);
      if (i === 0) await snap(host, "graveyard-one-chosen-1920");
    }
    await snap(host, "graveyard-both-chosen-1920");
    await host.setViewportSize(LARGE);
    await still(host);
    await snap(host, "graveyard-both-chosen-2560");
    await host.setViewportSize(SMALL);
    await clickNow(matchPanel(host).getByRole("button", { name: /^Done/ }));
    await expect.poll(() => landed(host)).toBe(true);
    const ability = await lookAt(host);
    expect
      .soft(ability.lines)
      .toEqual(["Next", "Your Faerie Macabre's ability", "→ 2 of your Early Frost"]);
    // Its countdown would resolve it, and take the label away, while the plates are looked at.
    await clickNow(host.locator("button.gs-act-pause"));
    await expect(host.locator("button.gs-act-pause")).toHaveCount(0);
    // A plate grown by rows of marks, up to the act button. Spec 0258 item 4
    // (Decision 125): the label never gives way and never counts: it shrinks
    // to its smallest words, still naming the first target, and lies clear of
    // the plate wherever that smallest label has room.
    const grow = (h: number) =>
      host.evaluate((rows) => {
        const plate = document.querySelector(".gs-seat-viewer")!;
        plate.querySelector("[data-grown]")?.remove();
        const grown = document.createElement("div");
        grown.dataset["grown"] = "";
        grown.style.height = `${rows}px`;
        plate.prepend(grown);
      }, h);
    /** The label once the page has laid it out: the same on two looks in a row. */
    const settledLook = async () => {
      let seen = await look(host);
      await until(async () => {
        const before = JSON.stringify(seen);
        seen = await look(host);
        return JSON.stringify(seen) === before;
      }, 5_000);
      return seen;
    };
    await grow(180);
    const least = (await settledLook()).box!.h;
    for (const rows of [60, 90, 120, 150, 180]) {
      await grow(rows);
      const seen = await settledLook();
      expect.soft(seen.box, `a plate ${rows} taller: the label drawn`).toBeTruthy();
      expect.soft(seen.lines.join(" "), `a plate ${rows} taller`).toContain("Early Frost");
      expect.soft(seen.lines.join(" "), `a plate ${rows} taller`).not.toMatch(/\d+ targets/);
      const room = await host.evaluate(
        () =>
          document.querySelector(".gs-seat-viewer")!.getBoundingClientRect().top -
          document.querySelector(".gs-next")!.getBoundingClientRect().top,
      );
      if (room >= least) expect.soft(seen.over, `a plate ${rows} taller`).toEqual([]);
    }
    await host.evaluate(() => document.querySelector("[data-grown]")!.remove());

    // --- 4: Chat & Log stays in one place, with List choices beside it or not.
    const spots = new Set(looks.map((seen) => `${seen.chat?.x},${seen.chat?.y}`));
    expect.soft([...spots], "the button's place, all game").toHaveLength(1);
    expect.soft(new Set(looks.map((seen) => seen.listChoices)).size, "with and without").toBe(2);
    // The room the hand and the windows leave it (cornerButtons.ts).
    expect.soft(looks[0]!.chat?.right ?? 999).toBeLessThanOrEqual(408);
    expect.soft(looks[0]!.chat?.y ?? 0).toBeGreaterThanOrEqual(1080 - 60);
    await expect(chatButton(host)).toHaveText("Chat & Log");
    const said = await openChatOn(guest, /^Chat/);
    for (const line of ["good luck", "have fun"]) {
      await said.getByPlaceholder("Type a message…").fill(line);
      await said.getByRole("button", { name: "Send" }).click();
    }
    await expect(chatButton(host)).toHaveText("Chat & Log2");
    await snap(host, "chat-unread-1920");
    await host.setViewportSize(LARGE);
    await still(host);
    await snap(host, "chat-unread-2560");
    await host.setViewportSize(SMALL);
    await chatButton(host).click();
    const chat = gameChat(host);
    await expect(chat).toContainText("have fun");
    await still(host);
    await snap(host, "chat-open-1920");
    await chat.locator('[data-hover-note="Close the chat"]').click();
    await expect(chatButton(host)).toHaveText("Chat & Log");
  } finally {
    await snap(host, "last-host").catch(() => undefined);
    await snap(guest, "last-guest").catch(() => undefined);
    await clearEverything(host).catch(() => undefined);
    await host.context().close();
    await guest.context().close();
  }
});
