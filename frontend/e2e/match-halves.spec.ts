// Spec 0230 (Phase 12 Decision 100), in a real game on the real server
// (TEST-003, TEST-012). The deck carries its pictures as Deck Builder sends
// them: Bonecrusher Giant, Fire // Ice (one picture, under "Fire"), Akki
// Lavarunner and Blazing Firesinger -- none for Stomp, Ice, Tok-Tok or Seething
// Song. Spec 0195's test deal gives the host Akki Lavarunner, ten Mountains and
// two Islands on the battlefield, Bonecrusher Giant, Fire // Ice and Blazing
// Firesinger in hand; the guest a Hill Giant. With real clicks the host:
//
// 1. casts Stomp (Bonecrusher Giant's adventure) at the Hill Giant: the casting
//    card while it is paid, and Stomp on the stack on both pages, wear
//    Bonecrusher Giant's picture (the server sent it as `art`);
// 2. casts Ice (Fire // Ice's right half) at the Hill Giant, tapping it: on the
//    stack it wears Fire // Ice's picture on both pages;
// 3. casts Blazing Firesinger, which enters prepared: its prepared spell,
//    Seething Song, wears the Firesinger's picture (the mark on the creature);
//    cast from there, Seething Song on the stack wears it too;
// 4. attacks with Akki Lavarunner; it deals damage, flips into Tok-Tok,
//    Volcano Born, and wears Akki Lavarunner's picture upside down on the
//    table on both pages, and in the close-up (a real right-click).
// 5. On the guest's page, Akki Lavarunner's picture is blocked (Playwright
//    route, abort) and the page reloaded: Tok-Tok shows its words where the
//    picture failed; the other cards keep theirs.
//
// Throughout: no frame the server sends carries `whole` (read by the server,
// never sent on), and each pictured spell on the stack carries its `rulesText`.
//
// Payload: every match frame the server sends each page, in bytes (as
// production sends it: a delta without the test switch's `whole` board), up to
// step 5, and of those the bytes of every `rulesText`, printed as
// "[0230 bytes]". PROXIC_0230_MEASURE=1 plays the same game with none of the
// checks (for an image from before this spec).
//
// The deck: CI builds it; locally (PROXIC_HALVES_DECK may name another path):
//
//   node scripts/make-ci-deck.mjs "Test Deck/halves-deck.zip" protocol/fixtures/halves-deck "--no-picture=Ice"

import { expect, test, type Locator, type Page, type WebSocketRoute } from "@playwright/test";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import {
  answerCardTray,
  boardCards,
  clearEverything,
  clickNow,
  clickUnlessCombat,
  discardIfAsked,
  matchPanel,
  passButton,
  passCombat,
  PAYING,
  realClick,
  realClickIf,
  settle,
  sharedDeck,
  startAMatch,
  watchGame,
} from "./match-helpers";
import { WholeBoards } from "../src/delta";

test.describe.configure({ timeout: 1_200_000 });

type Frame = Record<string, unknown>;
const pkg =
  process.env.PROXIC_HALVES_DECK ?? join(process.cwd(), "..", "Test Deck", "halves-deck.zip");
const SHOTS = process.env.PROXIC_SHOTS ?? join("test-results", "seen", "0230");
const MEASURE = process.env.PROXIC_0230_MEASURE === "1";
const SCREEN = { width: 1920, height: 1080 };

/** The boards as the server sends them (whole, for reading), and the bytes it sent. */
function relay(page: Page) {
  const r = {
    client: null as WebSocketRoute | null,
    lastSnap: "",
    bytes: 0,
    frames: 0,
    /** Of [bytes], those of every `"rulesText":"..."` field sent. */
    wordBytes: 0,
    counting: true,
    wholeSent: 0,
  };
  const whole = new WholeBoards();
  return page
    .routeWebSocket("**/ws/matches/**", (ws) => {
      r.client = ws;
      const server = ws.connectToServer();
      server.onMessage((m) => {
        if (typeof m !== "string") return ws.send(m);
        if (r.counting) {
          // As production sends it: without the test switch's `whole` board on a
          // delta (PROXIC_TEST_DELTA_CHECK, local and CI stacks only).
          let sent = m;
          if (m.includes('"MATCH_DELTA"')) {
            const frame = JSON.parse(m) as Frame;
            if (typeof frame["whole"] === "object") {
              delete frame["whole"];
              sent = JSON.stringify(frame);
            }
          }
          r.bytes += Buffer.byteLength(sent, "utf8");
          r.frames += 1;
          for (const w of sent.match(/,?"rulesText":"(?:[^"\\]|\\.)*"/g) ?? [])
            r.wordBytes += Buffer.byteLength(w, "utf8");
        }
        // A card's `whole` (a name: a string). The test switch's delta check adds an
        // object `whole` (the full board) to every delta: that is not it.
        if (/"whole":"/.test(m)) r.wholeSent += 1;
        if (/"MATCH_(SNAPSHOT|DELTA)"/.test(m)) {
          r.lastSnap = whole.take(m);
          ws.send(r.lastSnap);
          return;
        }
        ws.send(m);
      });
      ws.onMessage((m) => server.send(m));
    })
    .then(() => r);
}
type Relay = Awaited<ReturnType<typeof relay>>;

const stateOf = (r: Relay) =>
  r.lastSnap ? (JSON.parse(r.lastSnap) as { state: Record<string, unknown> }).state : {};
const listOf = (r: Relay, key: string) => (stateOf(r)[key] ?? []) as Frame[];
const named = (r: Relay, key: string, name: string) =>
  listOf(r, key).find((c) => c["name"] === name);
/** A string field of a frame's object, "" when absent. */
const text = (frame: Frame | undefined, key: string) => {
  const v = frame?.[key];
  return typeof v === "string" ? v : "";
};

const lit = (page: Page, name: RegExp) =>
  page
    .locator('[data-zone="viewer:hand"][data-choosable="true"]:not([data-unpayable="true"])')
    .filter({ hasText: name });
const onBoard = (page: Page, side: "viewer" | "opponent", name: RegExp) =>
  boardCards(page, side).filter({ hasText: name });
const choosableOn = (page: Page, side: "viewer" | "opponent", name: RegExp) =>
  onBoard(page, side, name).and(page.locator('[data-choosable="true"]'));
const onStack = (page: Page, name: RegExp) =>
  page.locator('button[data-zone="stack"]').filter({ hasText: name });
const stackCount = (page: Page) => page.locator('button[data-zone="stack"]').count();
const stepOf = async (page: Page) =>
  (
    (await page
      .locator(".gs-steps")
      .getAttribute("data-step")
      .catch(() => "")) ?? ""
  ).trim();
const priorityHere = async (page: Page) =>
  (await matchPanel(page)
    .locator("button.gs-act:not(.gs-act-combat):not(.gs-act-cancel):not(.gs-act-discard)")
    .count()) > 0;
const paying = (page: Page) => matchPanel(page).locator('[data-kind="applyManaToCost"]');
const listed = (page: Page, name: RegExp): Locator =>
  matchPanel(page)
    .locator(
      ".gs-question li button:not(:disabled), .gs-win li button:not(:disabled), button.gs-option:not(:disabled):not(.gs-option-unpayable), .gs-win button.gs-win-btn:not(:disabled)",
    )
    .filter({ hasText: name });
/** The pictures an element draws (every <img> src inside it). */
const picturesIn = (l: Locator) =>
  l.evaluateAll((els) =>
    els.flatMap((el) => [...el.querySelectorAll("img")].map((i) => i.getAttribute("src") ?? "")),
  );

async function payWith(page: Page, names: RegExp[]): Promise<boolean> {
  for (const name of names) {
    const source = page
      .locator(
        '.bf-cards button[data-choosable="true"][data-controller="viewer"]:not([data-zone$=":hand"])',
      )
      .filter({ hasText: name });
    if ((await source.count()) > 0 && (await realClickIf(page, source.first(), PAYING)))
      return true;
  }
  return false;
}

test("0230: a card half wears its whole card's picture, a flipped card is upside down, words when a picture fails", async ({
  browser,
}) => {
  test.skip(!existsSync(pkg), "no halves deck package (CI builds it)");
  mkdirSync(SHOTS, { recursive: true });
  const host = await (await browser.newContext({ viewport: SCREEN })).newPage();
  await signIn(host);
  await clearEverything(host);
  const guest = await (await browser.newContext({ viewport: SCREEN })).newPage();
  await signInAs(guest, secondUser, secondPassword);
  await clearEverything(guest);

  const shoot = async (name: string, pages: Page[] = [host, guest]) => {
    if (MEASURE) return;
    await settle(pages, { timeout: 20_000 });
    for (const page of pages)
      await page.screenshot({
        path: join(SHOTS, `${name}-${page === host ? "host" : "guest"}.png`),
      });
  };

  try {
    const h = await relay(host);
    const g = await relay(guest);
    const deck = await sharedDeck(host, guest, pkg);
    const of = (name: string, n: number) => Array.from({ length: n }, () => name);
    await startAMatch(host, guest, deck, {
      deal: {
        host: {
          hand: ["Bonecrusher Giant", "Fire // Ice", "Blazing Firesinger", ...of("Mountain", 4)],
          // Each seat's deck has 24 Mountains and 12 Islands: 24 dealt here.
          top: of("Mountain", 10),
          battlefield: ["Akki Lavarunner", ...of("Mountain", 10), "Island", "Island"],
        },
        guest: {
          hand: of("Island", 7),
          top: [...of("Island", 5), ...of("Mountain", 7)],
          battlefield: ["Hill Giant"],
        },
      },
    });
    await expect
      .poll(
        () => !!named(h, "battlefield", "Akki Lavarunner") && !!named(h, "hand", "Fire // Ice"),
        {
          timeout: 120_000,
        },
      )
      .toBe(true);
    // The pictures the deck brought, as the server named them to the host.
    const giantArt = text(named(h, "hand", "Bonecrusher Giant"), "art");
    const fireIceArt = text(named(h, "hand", "Fire // Ice"), "art");
    const singerArt = text(named(h, "hand", "Blazing Firesinger"), "art");
    const akkiArt = text(named(h, "battlefield", "Akki Lavarunner"), "art");
    for (const [what, art] of Object.entries({ giantArt, fireIceArt, singerArt, akkiArt }))
      expect(art, `${what}: the deck's picture`).toMatch(/^[0-9a-f]{64}$/);

    const st = {
      stompClicked: false,
      stompPaid: false,
      stompOnStack: { host: false, guest: false },
      iceClicked: false,
      iceOnStack: { host: false, guest: false },
      singerClicked: false,
      prepared: false,
      songClicked: false,
      songTries: 0,
      songOnStack: { host: false, guest: false },
      attacked: false,
      flipped: { host: false, guest: false },
      closeUp: false,
    };
    let castFor = "";
    const done = () =>
      st.flipped.host && st.flipped.guest && st.songOnStack.host && st.songOnStack.guest;
    const deadline = Date.now() + 900_000;
    const watch = watchGame([host, guest], () => st);

    type Seat = "host" | "guest";
    const seats = [
      [host, h, "host"],
      [guest, g, "guest"],
    ] as const;
    /**
     * A spell named [name] on the stack, read off both pages as soon as either
     * relay has it (the game lets an unanswered spell resolve after a few
     * seconds, spec 0105): each page's entry from the server wears [art] and
     * its words, and the card drawn on the stack shows that picture, no words.
     */
    const seeStack = async (
      name: string,
      art: string,
      seen: Record<Seat, boolean>,
      shot: string,
    ) => {
      if (seen.host && seen.guest) return;
      if (!named(h, "stack", name) && !named(g, "stack", name)) return;
      const until = Date.now() + 8_000;
      const now: Seat[] = [];
      while (Date.now() < until && now.length + Number(seen.host) + Number(seen.guest) < 2) {
        for (const [page, r, who] of seats) {
          if (seen[who] || now.includes(who)) continue;
          const entry = named(r, "stack", name);
          const card = onStack(page, new RegExp(name));
          if (!entry || (await card.count()) === 0) continue;
          if (!MEASURE) {
            const drawn = (await picturesIn(card)).some((src) => src.includes(art));
            if (!drawn) continue;
            expect(entry["art"], `${name}: the server's picture is the whole card's (${who})`).toBe(
              art,
            );
            expect(text(entry, "rulesText"), `${name}: its words travel too (${who})`).not.toBe("");
            expect(await card.locator(".bf-window-words").count(), `${name}: no words`).toBe(0);
          }
          now.push(who);
        }
        if (now.length + Number(seen.host) + Number(seen.guest) < 2) await host.waitForTimeout(150);
      }
      // The guest's first: its view of the host's cast turns over and glides on
      // (spec 0179); each shot once that card has landed on the stack.
      for (const who of (["guest", "host"] as const).filter((w) => now.includes(w))) {
        seen[who] = true;
        if (MEASURE) continue;
        const page = who === "host" ? host : guest;
        await expect
          .poll(() => page.locator(".gs-cast").count(), { timeout: 4_000 })
          .toBe(0)
          .catch(() => undefined);
        await page.waitForTimeout(300);
        await page.screenshot({ path: join(SHOTS, `${shot}-${who}.png`) });
      }
    };

    while (!done() && Date.now() < deadline) {
      await watch.check();

      // --- what has happened, read off both pages.
      if (st.stompClicked) await seeStack("Stomp", giantArt, st.stompOnStack, "1-stomp-on-stack");
      if (st.iceClicked) await seeStack("Ice", fireIceArt, st.iceOnStack, "2-ice-on-stack");
      if (st.songClicked)
        await seeStack("Seething Song", singerArt, st.songOnStack, "3-prepared-song-on-stack");
      for (const [page, r, who] of [
        [host, h, "host"],
        [guest, g, "guest"],
      ] as const) {
        const tok = named(r, "battlefield", "Tok-Tok, Volcano Born");
        if (tok && !st.flipped[who]) {
          const id = String(tok["id"]);
          const card = page.locator(`button.bf-card[data-object-id="${id}"]`);
          if ((await card.count()) > 0) {
            if (!MEASURE) {
              expect(tok["art"], "Tok-Tok wears Akki Lavarunner's picture").toBe(akkiArt);
              expect(tok["flipped"], "the server says it is flipped").toBe(true);
              const turned = await card
                .locator(".bf-window.bf-flipped > img")
                .first()
                .evaluate((img) => getComputedStyle(img).transform);
              // rotate(180deg) is matrix(-1, 0, 0, -1, ...): the picture upside down.
              expect(turned, "the picture upside down").toMatch(/^matrix\(-1, 0, 0, -1/);
              const akki = (await picturesIn(card)).some((src) => src.includes(akkiArt));
              expect(akki, "the art window draws Akki Lavarunner's picture").toBe(true);
            }
            st.flipped[who] = true;
            await shoot(`4-tok-tok-flipped-${who}`, [page]);
          }
        }
      }
      if (st.singerClicked && !st.prepared) {
        const song = named(h, "exile", "Seething Song");
        const singer = named(h, "battlefield", "Blazing Firesinger");
        if (song && singer?.["prepared"]) {
          if (!MEASURE) {
            expect(song["art"], "the prepared spell wears the Firesinger's picture").toBe(
              singerArt,
            );
            const mark = host.locator(
              `button.bf-card[data-object-id="${String(singer["id"])}"] .bf-mark-prepared img`,
            );
            await expect
              .poll(async () => (await mark.getAttribute("src").catch(() => "")) ?? "", {
                timeout: 10_000,
              })
              .toContain(singerArt);
          }
          st.prepared = true;
          await shoot("3-prepared-mark", [host]);
        }
      }

      for (const page of [host, guest]) {
        const isHost = page === host;
        const panel = matchPanel(page);
        if ((await page.locator(".gs-over").count()) > 0) break;
        if (await discardIfAsked(page)) continue;

        // --- which half: Stomp, Ice; the prepared spell.
        if (isHost && castFor) {
          const want =
            castFor === "stomp" ? /Stomp/ : castFor === "ice" ? /^\s*(Cast )?Ice\b|Ice/ : null;
          if (want && !(await paying(page).count())) {
            const half = listed(host, want);
            if ((await half.count()) > 0) {
              await realClick(host, half.first());
              continue;
            }
          }
        }
        if (isHost && st.prepared && !st.songClicked) {
          const song = listed(host, /Seething Song/);
          if ((await song.count()) > 0) {
            if (await realClick(host, song.first())) st.songClicked = true;
            continue;
          }
        }

        // --- targets: the guest's Hill Giant.
        const targeting = panel.locator('.gs-win[data-kind="chooseTargetsFor"]');
        if (isHost && (await targeting.count()) > 0) {
          const giant = choosableOn(host, "opponent", /^Hill Giant/);
          if ((await giant.count()) > 0) {
            await realClick(host, giant.first());
            continue;
          }
        }

        // --- paying: Mountains first, the Island for Ice's blue.
        if ((await paying(page).count()) > 0) {
          if (isHost) {
            if (castFor === "stomp" && !st.stompPaid) {
              st.stompPaid = true;
              if (!MEASURE) {
                // The casting card while it is paid wears Bonecrusher Giant's picture.
                const cast = host.locator(".gs-cast:not(.gs-cast-leaving)");
                await expect
                  .poll(async () => (await picturesIn(cast)).some((s) => s.includes(giantArt)), {
                    timeout: 10_000,
                    message: "the casting Stomp draws Bonecrusher Giant's picture",
                  })
                  .toBe(true);
              }
              await shoot("1-stomp-casting");
            }
            if (await payWith(host, [/^Mountain/, /^Island/])) continue;
          } else {
            const land = page.locator(
              '.bf-cards button[data-choosable="true"][data-controller="viewer"]:not([data-zone$=":hand"])',
            );
            if ((await land.count()) > 0) {
              await realClickIf(page, land.first(), PAYING);
              continue;
            }
          }
        }

        if (await answerCardTray(page)) continue;

        // --- combat: the host attacks with Akki Lavarunner once; nobody blocks.
        const combat = panel.locator("button.gs-act-combat");
        if ((await combat.count()) > 0) {
          if (isHost && !st.attacked && st.iceOnStack.host) {
            const akki = choosableOn(host, "viewer", /^Akki Lavarunner/);
            if ((await akki.count()) > 0 && (await realClick(host, akki.first()))) {
              const life = host.locator('.gs-seat-opponent .gs-life[data-choosable="true"]');
              if ((await life.count()) > 0) await realClick(host, life);
              await expect(panel.locator("button.gs-act-combat:not([disabled])")).toContainText(
                "Attack with",
                { timeout: 30_000 },
              );
              st.attacked = true;
              await clickNow(panel.locator("button.gs-act-combat"));
              continue;
            }
          }
          await passCombat(page);
          continue;
        }
        if (!(await priorityHere(page))) {
          const list = panel.locator(".gs-question li button, .gs-win li button");
          const main = panel.locator(".gs-win button.gs-win-btn-main:not(:disabled)");
          if ((await list.count()) > 0) await clickUnlessCombat(list);
          else if ((await main.count()) > 0) await clickUnlessCombat(main);
          else if ((await passButton(page).count()) > 0) await clickNow(passButton(page));
          continue;
        }

        // --- the host's casts, in order, each on an empty stack in a main phase.
        const main = /Main/.test(await stepOf(page));
        const empty = (await stackCount(page)) === 0;
        if (isHost && main && empty) {
          const cast = async (target: Locator, what: string, flag: keyof typeof st) => {
            if ((await target.count()) === 0) return false;
            castFor = what;
            if (await realClick(host, target.first())) (st[flag] as boolean) = true;
            return true;
          };
          if (
            !st.stompClicked &&
            (await cast(lit(host, /^Bonecrusher Giant/), "stomp", "stompClicked"))
          )
            continue;
          if (
            st.stompOnStack.host &&
            !st.iceClicked &&
            (await cast(lit(host, /^Fire/), "ice", "iceClicked"))
          )
            continue;
          if (
            st.iceOnStack.host &&
            !st.singerClicked &&
            (await cast(lit(host, /^Blazing Firesinger/), "singer", "singerClicked"))
          )
            continue;
          if (st.prepared && !st.songClicked) {
            // The prepared spell: wherever the page offers it -- its mark on
            // the creature, the exile fan, or the creature itself.
            castFor = "song";
            const song = named(h, "exile", "Seething Song");
            const where = [
              host.locator(`[data-mark-of="${text(song, "id")}"]`),
              host
                .locator(
                  '.bf-fan-card[data-fan-side="viewer"] button[data-zone="viewer:exile"][data-choosable="true"]',
                )
                .filter({ hasText: /Seething Song/ }),
              choosableOn(host, "viewer", /^Blazing Firesinger/),
            ];
            let clicked = false;
            for (const at of where) {
              if ((await at.count()) === 0) continue;
              if (await realClick(host, at.first())) {
                clicked = true;
                st.songTries += 1;
                break;
              }
            }
            if (clicked) {
              await host.waitForTimeout(800);
              if ((await stackCount(host)) > 0 || (await paying(host).count()) > 0)
                st.songClicked = true;
              else if ((await listed(host, /Seething Song/).count()) === 0) {
                console.log(
                  `0230: Seething Song not offered: ${(await matchPanel(host).innerText()).slice(0, 300)}`,
                );
                await host.keyboard.press("Escape");
              }
              if (st.songTries < 6) continue;
            }
          }
        }
        await clickNow(passButton(page));
      }
    }

    console.log(`0230 game: ${JSON.stringify(st)}`);
    // Payload: every match frame the server sent each page, until now.
    h.counting = false;
    g.counting = false;
    const bytes = {
      host: h.bytes,
      guest: g.bytes,
      hostFrames: h.frames,
      guestFrames: g.frames,
      hostWords: h.wordBytes,
      guestWords: g.wordBytes,
    };
    console.log(`[0230 bytes] ${JSON.stringify(bytes)}`);
    writeFileSync(
      join(SHOTS, MEASURE ? "bytes-measure.json" : "bytes.json"),
      JSON.stringify({ ...bytes, state: st }, null, 2),
    );
    if (MEASURE) return;

    expect(
      st.stompOnStack,
      "Stomp on the stack with Bonecrusher Giant's picture, both pages",
    ).toEqual({ host: true, guest: true });
    expect(st.iceOnStack, "Ice on the stack with Fire // Ice's picture, both pages").toEqual({
      host: true,
      guest: true,
    });
    expect(st.prepared, "Seething Song prepared, wearing the Firesinger's picture").toBe(true);
    expect(
      st.songOnStack,
      "the prepared Seething Song on the stack in the Firesinger's picture",
    ).toEqual({
      host: true,
      guest: true,
    });
    expect(st.flipped, "Tok-Tok upside down, both pages").toEqual({ host: true, guest: true });
    expect(h.wholeSent + g.wholeSent, "`whole` is read by the server, never sent on").toBe(0);

    // The close-up, by a real right-click: the whole scan upside down.
    const tokId = String(named(g, "battlefield", "Tok-Tok, Volcano Born")!["id"]);
    const tokOn = (page: Page) => page.locator(`button.bf-card[data-object-id="${tokId}"]`);
    expect(await realClick(guest, tokOn(guest), { button: "right" })).toBe(true);
    await expect(guest.locator(".gs-inspect-art.bf-scan-flipped")).toBeVisible({ timeout: 10_000 });
    st.closeUp = true;
    await shoot("4-tok-tok-close-up", [guest]);
    await guest.keyboard.press("Escape");

    // --- 5. A picture that fails: Akki Lavarunner's, on the guest's page, reloaded.
    await guest.route(`**/api/pictures/${akkiArt}*`, (route) => route.abort());
    await guest.reload();
    await expect(tokOn(guest)).toBeVisible({ timeout: 60_000 });
    const words = tokOn(guest).locator(".bf-window .bf-window-words");
    await expect(words, "Tok-Tok's words where its picture failed").toBeVisible({
      timeout: 20_000,
    });
    await expect(words).toContainText("Protection from red");
    // The other cards keep their pictures (the Hill Giant on the guest's side).
    const hill = onBoard(guest, "viewer", /^Hill Giant/).first();
    await expect(hill.locator(".bf-art, .bf-crop")).toHaveCount(1);
    await shoot("5-picture-failed-words", [guest]);
  } finally {
    await host.screenshot({ path: join(SHOTS, "last-host.png") }).catch(() => undefined);
    await guest.screenshot({ path: join(SHOTS, "last-guest.png") }).catch(() => undefined);
    await clearEverything(host).catch(() => undefined);
    await host.context().close();
    await guest.context().close();
  }
});
