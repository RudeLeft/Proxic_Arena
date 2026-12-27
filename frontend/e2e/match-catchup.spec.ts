// P11-D6 (spec 0119; F-0119-F, F-0119-H) -- catch-up after a stall, in a real
// game on the local stack.
//
// One game of the green deck between the two local accounts, both pages
// played by the redraw measure's bot (speed-kit `drive`). The guest's match
// socket goes through the test's relay (slow-link.ts: Chrome's network
// emulation never reaches WebSocket frames), so its line can be stalled:
// nothing read, the server's bytes held up, as a frozen link does. Each stall
// starts on the host's turn and only the host's page plays meanwhile, so the
// game moves while the guest hears nothing (Bob's game never waits for you);
// for the long stall the guest plays on in a second tab of their own.
//
//  1. A short stall (3 s): the boards arrive late, in a burst; the guest's
//     table replays them at 3x from where it stopped, "Catching up… / Tap to
//     skip" in the act button, then is live on the server's newest board.
//  2. Tap to skip (TEST-012, a real click): another stall; while the replay
//     plays, the act button is clicked: the sign goes at once, the table is
//     at the newest board.
//  3. A long stall (18 s): 5 s of silence shows "Reconnecting to the game…"
//     (after its settle), 10 s closes the line and the page comes back naming
//     the board it holds (`resume`); the server sends the boards missed
//     (MATCH_CATCHUP); past the limit the table goes straight to now and
//     "While you were away" lists the play log's lines, numbered, with the
//     count in its sentence.
//  4. A refresh: never a window (a reload starts fresh; owner answer 5).
// Every time, the board the guest's page DRAWS is the newest it was sent, and
// that is the server's board for its seat, exactly (whole-board equality, the
// play log aside).

import { expect, test, type Page } from "@playwright/test";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { firstDifference } from "../src/match/delta";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import { clearEverything, sharedDeck, startAMatch } from "./match-helpers";
import { newestSent, serverBoard, slowLink, type Link } from "./slow-link";
import { drive } from "./speed-kit";

const pkg = join(process.cwd(), "..", "Test Deck", "green-deck.zip");

type Board = Record<string, unknown>;
type Seen = {
  signs: { on: number; off: number | null; text: string }[];
  windows: { at: number; said: string; rows: string[] }[];
  notices: number[];
};

/** Records, in the page, when the catch-up sign, the away window and the reconnecting notice appear. */
function watchThePage() {
  const seen: Seen = { signs: [], windows: [], notices: [] };
  (window as unknown as { __catchUp: Seen }).__catchUp = seen;
  const look = () => {
    const sign = document.querySelector(".gs-catchup");
    const open = seen.signs[seen.signs.length - 1];
    if (sign && (!open || open.off !== null))
      seen.signs.push({ on: Date.now(), off: null, text: sign.textContent ?? "" });
    if (!sign && open && open.off === null) open.off = Date.now();
    // Spec 0221 (Decision 95 S7) -- the missed moves are in the play log, under its
    // "While you were away" mark (no window any more).
    const w = document.querySelector(".gs-log-away");
    if (w && !w.hasAttribute("data-seen")) {
      w.setAttribute("data-seen", "1");
      seen.windows.push({
        at: Date.now(),
        said: w.querySelector(".gs-log-away-said")?.textContent ?? "",
        rows: [...document.querySelectorAll(".gs-log-ent")]
          .filter((e) => (w.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0)
          .map((r) => r.textContent ?? ""),
      });
    }
    if (document.body.textContent?.includes("Reconnecting to the game") && !seen.notices.length)
      seen.notices.push(Date.now());
  };
  new MutationObserver(look).observe(document, {
    subtree: true,
    childList: true,
    attributes: true,
    characterData: true,
  });
}

const seenOn = (page: Page) =>
  page.evaluate(() => (window as unknown as { __catchUp: Seen }).__catchUp);

/** The board the page draws now ("epoch.revision"), or null. */
const drawn = (page: Page) =>
  page
    .locator(".gs-screen")
    .getAttribute("data-drawn", { timeout: 2_000 })
    .catch(() => null);

const revisionOf = (board: Board | null) =>
  board ? `${String(board["gameEpoch"])}.${String(board["stateRevision"])}` : null;

/** Chrome's screencast of [page] into [folder], a JPEG a frame, until stopped (a clip to look at). */
async function filmed(page: Page, folder: string) {
  mkdirSync(folder, { recursive: true });
  const cdp = await page.context().newCDPSession(page);
  let n = 0;
  cdp.on("Page.screencastFrame", (frame: { data: string; sessionId: number }) => {
    writeFileSync(
      join(folder, `${String(n++).padStart(4, "0")}.jpg`),
      Buffer.from(frame.data, "base64"),
    );
    void cdp.send("Page.screencastFrameAck", { sessionId: frame.sessionId }).catch(() => undefined);
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 80, everyNthFrame: 1 });
  return { stop: () => cdp.send("Page.stopScreencast").catch(() => undefined) };
}

/**
 * Stall [link] for [ms] exactly: it reads on at the time even if the drive
 * meanwhile is still in a slow step (at 4x CPU one step can take seconds).
 * Over the server's 5 s pong wait (spec 0120) the stall would be a drop:
 * the server closes the line, the game pauses, the page comes back (CI run
 * 46102439643: a "3 s" stall that ran on with the drive did exactly that).
 */
function stallFor(link: Link, ms: number) {
  link.stall();
  const timer = setTimeout(() => link.resume(), ms);
  return {
    resume() {
      clearTimeout(timer);
      link.resume();
    },
  };
}

/** Wait until it is [seat]'s turn on the boards the guest was sent (the host's, from the guest's own view). */
async function turnOf(pages: Page[], links: Link[], seat: number) {
  await expect
    .poll(
      async () => {
        const b = newestSent(links);
        if (b && b["activeSeat"] === seat && String(b["phase"]).startsWith("MAIN")) return true;
        await drive(pages, 300);
        return false;
      },
      { timeout: 240_000, intervals: [100] },
    )
    .toBe(true);
}

/**
 * The game stands still, then the guest draws the newest board it was sent,
 * and that is the server's. The newest over all its connections
 * (`newestSent`): one that came back holding the newest board is sent none.
 */
async function exact(name: string, page: Page, links: Link[], serverUrl: string) {
  await expect
    .poll(async () => (await drawn(page)) === revisionOf(newestSent(links)), {
      timeout: 15_000,
      message: `${name}: the page draws the newest board it was sent`,
    })
    .toBe(true);
  const server = await serverBoard(page.context(), serverUrl);
  const mine = newestSent(links)!;
  expect
    .soft(mine["stateRevision"], `${name}: the server's revision`)
    .toBe(server["stateRevision"]);
  const strip = (b: Board) => ({ ...b, playLog: undefined });
  expect
    .soft(firstDifference(strip(mine), strip(server)), `${name}: the server's board, exactly`)
    .toBeNull();
}

test("a stalled page catches up: replay, skip, jump with the window, a refresh starts fresh", async ({
  browser,
}) => {
  test.skip(!existsSync(pkg), "no deck package");
  const viewport = { width: 1920, height: 1080 };
  const hostContext = await browser.newContext({ viewport });
  const guestContext = await browser.newContext({ viewport });
  const host = await hostContext.newPage();
  const guest = await guestContext.newPage();
  await guest.addInitScript(watchThePage);
  const links = await slowLink(guest, {});
  const link = () => links[links.length - 1]!;
  try {
    await signIn(host);
    await clearEverything(host);
    await signInAs(guest, secondUser, secondPassword);
    await clearEverything(guest);
    const deck = await sharedDeck(host, guest, pkg);
    // luck: drive() plays anything; turnOf() waits for the host's turn either way
    await startAMatch(host, guest, deck);
    await drive([host, guest], 10_000);
    // The host's seat, from the guest's own boards.
    const theirs = () => 3 - Number(newestSent(links)?.["seat"] ?? 2);

    // 1. A short stall on the host's turn: late boards, replayed at 3x with the sign.
    await turnOf([host, guest], links, theirs());
    let before = link().boards;
    const connectionsBefore = links.length;
    let stall = stallFor(link(), 3_000);
    await drive([host], 3_000);
    const sentMeanwhile = link().toPage;
    // CATCHUP_CLIP=<folder> (by hand, not CI): the guest's screen filmed through the replay.
    const film = process.env["CATCHUP_CLIP"]
      ? await filmed(guest, process.env["CATCHUP_CLIP"])
      : null;
    stall.resume();
    expect(links.length, "a 3 s stall is no drop: the same connection").toBe(connectionsBefore);
    await expect.poll(() => link().boards > before, { timeout: 10_000 }).toBe(true);
    await expect
      .poll(async () => (await seenOn(guest)).signs.length, {
        timeout: 10_000,
        message: "the catch-up sign showed",
      })
      .toBeGreaterThan(0);
    const first = (await seenOn(guest)).signs[0]!;
    expect(first.text).toContain("Catching up…");
    expect(first.text).toContain("Tap to Skip");
    await expect
      .poll(async () => (await seenOn(guest)).signs[0]!.off !== null, { timeout: 10_000 })
      .toBe(true);
    const replayMs = (await seenOn(guest)).signs[0]!.off! - first.on;
    // still: only while filming, so the film shows the sign gone
    if (film) await guest.waitForTimeout(800);
    await film?.stop();
    console.log(
      `[catch-up] short stall: ${link().boards - before} boards late; the sign showed ${replayMs} ms ` +
        `(messages before the stall ${sentMeanwhile})`,
    );
    expect.soft((await seenOn(guest)).windows, "no window under the limit").toHaveLength(0);
    await exact("after the replay", guest, links, link().url);

    // 2. Tap to skip, a real click on the act button during the replay. A
    // replay of a few boards lasts about half a second, less than a locator's
    // click may take on a busy machine: the mouse waits at the sign's place (the
    // act button's, which never moves) and presses as the sign shows. A round
    // whose replay ended before the press is played again (at most four).
    const sign = guest.locator(".gs-catchup");
    let skippedIn: number | null = null;
    for (let round = 0; round < 4 && skippedIn === null; round += 1) {
      await turnOf([host, guest], links, theirs());
      const at = guest.locator(".gs-act, .gs-waiting").first();
      await expect.poll(() => at.boundingBox()).not.toBeNull();
      const place = (await at.boundingBox())!;
      await guest.mouse.move(place.x + place.width / 2, place.y + place.height / 2);
      await guest.evaluate(() => {
        // What the press, and the click it ends as, were on. The page skips on the press itself, and
        // the sign is gone by the release.
        const w = window as unknown as { __hits: string[][] };
        w.__hits = [];
        for (const kind of ["pointerdown", "mousedown", "click"])
          window.addEventListener(
            kind,
            (e) => w.__hits.push([kind, (e.target as Element).closest("button")?.className ?? ""]),
            { capture: true, once: true },
          );
      });
      before = link().boards;
      // Spec 0120: under 5 s of silence (a longer stall is a drop: the game pauses).
      stall = stallFor(link(), 3_000);
      // The stall may end during the drive: the press waits for the sign from here on, and its
      // down and up go out together.
      let clicked = 0;
      const pressed = sign.waitFor({ state: "visible", timeout: 15_000 }).then(
        async () => {
          clicked = Date.now();
          await Promise.all([guest.mouse.down(), guest.mouse.up()]);
          return true;
        },
        () => false,
      );
      await drive([host], 3_000);
      stall.resume();
      if (!(await pressed)) continue;
      const hits = await guest.evaluate(() => (window as unknown as { __hits: string[][] }).__hits);
      console.log(`[catch-up] press: ${JSON.stringify(hits)}`);
      if (!hits.some(([kind, on]) => kind === "pointerdown" && /gs-catchup/.test(on!))) continue;
      expect(
        hits.filter(([, on]) => /gs-act/.test(on!)),
        "the press that skips presses nothing else",
      ).toEqual([]);
      await expect(sign).toHaveCount(0, { timeout: 1_000 });
      skippedIn = Date.now() - clicked;
      console.log(
        `[catch-up] skip (round ${round + 1}): ${link().boards - before} boards late; ` +
          `the sign gone ${skippedIn} ms after the click`,
      );
    }
    expect(skippedIn, "a click on the sign skipped the replay").not.toBeNull();
    await exact("after the skip", guest, links, link().url);

    // 3. A long stall: silence, the notice, the line closed and resumed; past the limit, the window.
    // The guest plays on in a second tab of their own meanwhile (the game asks
    // every tab of a player), so the game goes on for many updates while the
    // first tab hears nothing.
    const tab = await guestContext.newPage();
    await tab.goto(guest.url());
    await tab.locator(".gs-screen[data-drawn]").waitFor({ timeout: 60_000 });
    const stalled = link();
    const linksBefore = links.length;
    stalled.stall();
    await drive([host, tab], 18_000);
    await tab.close();
    const seen = await seenOn(guest);
    expect.soft(seen.notices.length, "Reconnecting to the game… showed").toBeGreaterThan(0);
    expect
      .soft(links.length, "the page closed the silent line and came back")
      .toBeGreaterThan(linksBefore);
    await expect
      .poll(async () => (await seenOn(guest)).windows.length, {
        timeout: 20_000,
        message: "past the limit: the play log's While you were away mark",
      })
      .toBeGreaterThan(0);
    const w = (await seenOn(guest)).windows[0]!;
    console.log(
      `[catch-up] long stall: back on ${link().url.split("?")[1]}; window: "${w.said}", ${w.rows.length} rows: ` +
        w.rows.slice(0, 4).join(" / "),
    );
    expect(w.said).toMatch(/^You missed \S+ moves?\. The battlefield is up to date\.$/);
    expect(w.rows.length).toBeGreaterThan(0);
    // Spec 0221 -- the log is opened AT the mark: it is in view, not above the top.
    await expect(guest.locator(".gs-log-away")).toBeInViewport();
    expect.soft(link().url).toContain("resume=");
    await guest.screenshot({ path: test.info().outputPath("away-window.png") });
    await exact("after the jump", guest, links, link().url);

    // 4. A refresh: a fresh page, never a window.
    await drive([host, guest], 3_000);
    const windowsBefore = 0;
    await guest.reload();
    await drive([host, guest], 6_000);
    expect
      .soft((await seenOn(guest)).windows.length, "no window after a refresh")
      .toBe(windowsBefore);
    expect.soft(link().url, "a fresh page names no board").not.toContain("resume=");
  } finally {
    // The game ended here, not left running for the next spec (P11 test sweep, habit 5).
    await clearEverything(host).catch(() => undefined);
    await clearEverything(guest).catch(() => undefined);
    await hostContext.close();
    await guestContext.close();
  }
});
