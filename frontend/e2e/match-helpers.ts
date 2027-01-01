// Shared match helpers.
//
// EXTRACTED, not copied. These lived inside match.spec.ts and a
// second match spec re-implemented them from memory: it guessed a
// "Launch" button that is called "Start game", and a deck row that
// is a div rather than a list item. Each guess hung for the whole
// test timeout instead of failing, because a Playwright action
// inherits the test timeout and these specs allow fifteen minutes.
//
// The original file already carried the warning -- "the first
// version inlined it twice and the copies drifted" -- so the fix
// is one definition, not a better copy.
//
// Every locator here was read off the running application.

import {
  errors,
  expect,
  test,
  type BrowserContext,
  type Locator,
  type Page,
  type WebSocketRoute,
} from "@playwright/test";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { basename, extname, join } from "node:path";
import { csrfOf, emailOf, importPackage, secondUser, shareOpenDeckWith, testUser } from "./helpers";
import { motionOver, until } from "./waits";
import { geometry } from "../src/battlefield/board/geometry";
import { castingStackBox } from "../src/battlefield/casting/stepAside";
import { STACK_READ_SCALE } from "../src/battlefield/motion/stackPlaces";
import { WholeBoards } from "../src/testing/test-boards";

// --- the real mouse (one copy, for every spec) ---------------------
//
// A spec that clicks an element uses realClick (or pointAt to point without
// clicking); a raw `page.mouse.click(x, y)` is only for a test that means a
// screen point (an empty spot on the table, the same spot clicked again),
// with a comment saying so. A point read once and clicked later is the
// CI-only failure: on a slow runner the board has moved in between.

/** A point in the window, in CSS pixels. */
export type Point = { x: number; y: number };

/**
 * A point on the element that the mouse would really hit: inside the
 * window, inside every ancestor that clips it (a scrolled list, a tray),
 * and not under another card. A hand card stands partly below the window's
 * edge and under its right-hand neighbour -- CI run 44314547756: with the
 * host on the draw its first Mountain's middle was at y 1080.3 in a 1080
 * window, and 120 s of clicks there hit nothing. Each point tried is inside
 * the visible part and confirmed with elementFromPoint; if the clipped part
 * has none (an ancestor that clips in style but not in fact: a positioned
 * child escapes it), the window-clipped box is tried as before. Null when no
 * point hits it.
 */
export const hitPoint = (l: Locator): Promise<Point | null> =>
  l
    .first()
    .evaluate(
      (el) => {
        const r = el.getBoundingClientRect();
        const inWindow = {
          top: Math.max(r.top, 0),
          bottom: Math.min(r.bottom, window.innerHeight - 2),
          left: Math.max(r.left, 0),
          right: Math.min(r.right, window.innerWidth - 2),
        };
        const visible = { ...inWindow };
        for (let p = el.parentElement; p; p = p.parentElement) {
          const s = getComputedStyle(p);
          if (s.overflowX === "visible" && s.overflowY === "visible") continue;
          const c = p.getBoundingClientRect();
          visible.top = Math.max(visible.top, c.top);
          visible.bottom = Math.min(visible.bottom, c.bottom);
          visible.left = Math.max(visible.left, c.left);
          visible.right = Math.min(visible.right, c.right);
        }
        const tryIn = (b: typeof visible) => {
          if (b.bottom <= b.top || b.right <= b.left) return null;
          for (const fy of [0.5, 0.3, 0.7, 0.15, 0.85])
            for (const fx of [0.5, 0.3, 0.15, 0.7, 0.85]) {
              const x = b.left + (b.right - b.left) * fx;
              const y = b.top + (b.bottom - b.top) * fy;
              const hit = document.elementFromPoint(x, y);
              if (hit && (hit === el || el.contains(hit))) return { x, y };
            }
          return null;
        };
        return tryIn(visible) ?? tryIn(inWindow);
      },
      null,
      { timeout: 2_000 },
    )
    .catch(() => null);

/**
 * The real mouse onto an element, without a click: pointing (a hover, a
 * reading card, a partner's light). Returns where it pointed; null (and the
 * mouse not moved) when no point of it could be hit.
 */
export async function pointAt(page: Page, target: Locator, steps = 6): Promise<Point | null> {
  const at = await hitPoint(target);
  if (!at) return null;
  await page.mouse.move(at.x, at.y, { steps });
  return at;
}

/**
 * The choices list, if open and [target] is outside it, closed by its cross: the
 * first click outside an open list only closes it.
 */
async function listAside(target: Locator): Promise<void> {
  await target
    .first()
    .evaluate(
      (e) => {
        const cross = document.querySelector<HTMLElement>(".gs-tray > .gs-ztray-close");
        if (cross && !cross.parentElement!.contains(e)) cross.click();
      },
      undefined,
      { timeout: 1_000 },
    )
    .catch(() => undefined);
}

/**
 * A real mouse click on an element, at [hitPoint]. Aimed again after the
 * mouse arrives: a hand that fans anew (a card drawn) slides its cards under
 * the pointer. False when no point of it could be hit. `button: "right"`
 * for the close-up.
 */
export async function realClick(
  page: Page,
  target: Locator,
  { button = "left", steps = 6 }: { button?: "left" | "right"; steps?: number } = {},
): Promise<boolean> {
  await listAside(target);
  let first = await hitPoint(target);
  if (!first) {
    // Under the big picture of a hand card the mouse still rests on: off it, as a player would.
    await page.mouse.move(0, 0);
    await until(async () => (first = await hitPoint(target)) !== null, 1_000);
  }
  if (!first) return false;
  await page.mouse.move(first.x, first.y, { steps });
  // What the pointer does to it (a card rises), and its own flight, are over: the same point
  // twice, 150 ms apart. The first look only starts the count: two looks a few ms apart find a card
  // still flying into the hand at one point.
  let at = await hitPoint(target);
  let looks = 0;
  await until(
    async () => {
      const before = at;
      at = await hitPoint(target);
      return ++looks > 1 && at?.x === before?.x && at?.y === before?.y;
    },
    1_000,
    150,
  );
  if (!at) return false;
  await page.mouse.click(at.x, at.y, { button });
  return true;
}

/**
 * [realClick], made only while something matching [planned] is on screen
 * when the click itself arrives: a real mouse click cannot be one step with
 * a look, so a one-off listener on the window, ahead of the page's own,
 * looks at that moment and stops the click if [planned] is gone. The real
 * click (TEST-003) stays; what it may mean does not change under it. For a
 * bot's planned board click -- a land tapped while "Pay the mana" is asked
 * ([PAYING]): the mouse takes ~150 ms to get there, and a payment that ended
 * meanwhile makes the same click tap the land on your move, or activate a
 * creature (CI 45050944578). True only when the page received the click.
 */
export async function realClickIf(
  page: Page,
  target: Locator,
  planned: string,
  options: { button?: "left" | "right"; steps?: number } = {},
): Promise<boolean> {
  return guardedRealClick(page, target, { planned }, options);
}

/**
 * [realClickIf]'s other half: the real click is stopped if something
 * matching [unplanned] is on screen when it arrives (a hand card clicked to
 * put back is a CAST once it is your move again: CI 12872d7).
 */
export async function realClickUnless(
  page: Page,
  target: Locator,
  unplanned: string,
  options: { button?: "left" | "right"; steps?: number } = {},
): Promise<boolean> {
  return guardedRealClick(page, target, { unplanned }, options);
}

type ClickGuard = { off: () => void; seen: boolean; stopped: boolean };

async function guardedRealClick(
  page: Page,
  target: Locator,
  rule: { planned?: string; unplanned?: string },
  options: { button?: "left" | "right"; steps?: number },
): Promise<boolean> {
  const arm = ({ planned, unplanned }: { planned?: string; unplanned?: string }) => {
    const w = window as unknown as { __clickGuard?: ClickGuard };
    w.__clickGuard?.off();
    const guard: ClickGuard = { seen: false, stopped: false, off: () => undefined };
    const listener = (e: Event) => {
      guard.seen = true;
      const wrong =
        (planned !== undefined && !document.querySelector(planned)) ||
        (unplanned !== undefined && !!document.querySelector(unplanned));
      if (wrong) {
        guard.stopped = true;
        e.stopImmediatePropagation();
        e.preventDefault();
      }
      guard.off();
    };
    guard.off = () => window.removeEventListener("click", listener, true);
    window.addEventListener("click", listener, true);
    w.__clickGuard = guard;
  };
  const disarm = () => {
    const w = window as unknown as { __clickGuard?: ClickGuard };
    const guard = w.__clickGuard;
    guard?.off();
    delete w.__clickGuard;
    return { seen: guard?.seen ?? false, stopped: guard?.stopped ?? false };
  };
  await listAside(target);
  const armed = await page.evaluate(arm, rule).then(
    () => true,
    () => false,
  );
  if (!armed) return false;
  const clicked = await realClick(page, target, options).catch(() => false);
  const got = await page.evaluate(disarm).catch(() => ({ seen: false, stopped: true }));
  return clicked && got.seen && !got.stopped;
}

/**
 * A real click at a chosen point, for a test whose subject IS the point
 * (under the see-through casting card, where the reading card was measured):
 * the mouse goes there, and the click is made only if [target] is still what
 * the mouse hits there -- the point was read a moment ago, and on a slow
 * runner the board can move in between. False (no click) when it is not.
 */
export async function clickAt(
  page: Page,
  at: Point,
  target: Locator,
  { steps = 1 }: { steps?: number } = {},
): Promise<boolean> {
  await page.mouse.move(at.x, at.y, { steps });
  const hits = await target
    .first()
    .evaluate(
      (el, p) => {
        const hit = document.elementFromPoint(p.x, p.y);
        return !!hit && (hit === el || el.contains(hit));
      },
      at,
      { timeout: 2_000 },
    )
    .catch(() => false);
  if (!hits) return false;
  await page.mouse.click(at.x, at.y);
  return true;
}

/**
 * Waits (at most [timeout]) until every page has settled: nothing on its
 * stack, no look playing to an end (a looping one may go on: a flyer's sway
 * never ends), and nothing changed for [quietMs] -- longer than any board
 * the game screen holds still (THEIR_SPELL_HOLD_MS,
 * about 2.1 s, is mostly its card's flight, a look playing), so a held board
 * is never read mid-moment. True when they settled, false when time ran out
 * (the caller says what that means; nothing throws).
 *
 * "Changed" is, by default, any change to the page's DOM (a MutationObserver
 * for the length of the wait, then taken away). `clock: "commits"` reads
 * React's commits instead, from a probe that records them in
 * `window.__speed.lastCommit` (match-speed's init script): its idle row must
 * not be measured with an observer running. Moved here from match-speed
 * (CI 9d9b399, run 44489458035: the waiting player's page draws the other
 * player's spell later than the caster's own page does).
 */
export async function settle(
  pages: Page[],
  {
    quietMs = 2_000,
    timeout = 15_000,
    clock = "dom",
    stackEmpty = true,
  }: {
    quietMs?: number;
    timeout?: number;
    clock?: "dom" | "commits";
    /** False: a stack with something on it may settle too. */
    stackEmpty?: boolean;
  } = {},
): Promise<boolean> {
  const quiet = (page: Page) =>
    page
      .evaluate(
        ({ quietMs, clock, stackEmpty }) => {
          type Watch = { last: number; observer: MutationObserver };
          const w = window as unknown as {
            __e2eSettle?: Watch;
            __speed?: { lastCommit?: number };
          };
          let last: number;
          if (clock === "commits") {
            last = w.__speed?.lastCommit ?? 0;
          } else {
            if (!w.__e2eSettle) {
              const watch: Watch = {
                last: performance.now(),
                observer: new MutationObserver(() => {
                  watch.last = performance.now();
                }),
              };
              watch.observer.observe(document.documentElement, {
                subtree: true,
                childList: true,
                attributes: true,
                characterData: true,
              });
              w.__e2eSettle = watch;
            }
            last = w.__e2eSettle.last;
          }
          const stack = stackEmpty
            ? document.querySelectorAll('button[data-zone="stack"]').length
            : 0;
          const playing = document.getAnimations().some((a) => {
            const timing = a.effect?.getComputedTiming();
            return a.playState === "running" && timing?.iterations !== Infinity;
          });
          return performance.now() - last >= quietMs && stack === 0 && !playing;
        },
        { quietMs, clock, stackEmpty },
      )
      .catch(() => false);
  const allQuiet = async () => {
    let all = true;
    for (const page of pages) if (!(await quiet(page))) all = false;
    return all;
  };
  try {
    return await until(allQuiet, timeout, 250);
  } finally {
    for (const page of pages)
      await page
        .evaluate(() => {
          const w = window as unknown as { __e2eSettle?: { observer: MutationObserver } };
          w.__e2eSettle?.observer.disconnect();
          delete w.__e2eSettle;
        })
        .catch(() => undefined);
  }
}

// --- reading what the page shows (the lessons of 2026-11-20) -------
//
// A bot asserts on what the page shows, never on its own count of its clicks
// (CI run 44920299488: two target clicks never took, and the bot waited for
// a "Chosen so far" line with nothing chosen).

/** How many targets the page marks as chosen now (the TARGET tags). */
export const chosenTargets = (page: Page) => page.locator('[data-chosen-target="true"]').count();

/** Abandon Game: one that is being played (202) asks the other player first. */
export async function pressAbandon(page: Page, matchId: string) {
  return page.request.post(`/api/matches/${matchId}/abandon`, {
    headers: { "X-CSRF-Token": await csrfOf(page) },
  });
}

/** End the game both of these players are in: each presses Abandon Game. */
export async function endTogether(one: Page, other: Page) {
  const { match } = (await (await one.request.get("/api/matches/current")).json()) as {
    match: { matchId: string } | null;
  };
  if (!match) return;
  await pressAbandon(one, match.matchId);
  await pressAbandon(other, match.matchId);
}

/** End a game with only one of its players here: abandoned when that is enough, else conceded. */
async function endAlone(page: Page, matchId: string) {
  // Out of a game for 3 or 4 that the others play on: left (refused when the game is over).
  const leaveOthers = async () =>
    page.request.post(`/api/matches/${matchId}/leave`, {
      headers: { "X-CSRF-Token": await csrfOf(page) },
    });
  if ((await pressAbandon(page, matchId)).status() !== 202) {
    await leaveOthers();
    return;
  }
  await page.evaluate(async (id) => {
    const scheme = location.protocol === "https:" ? "wss" : "ws";
    const socket = new WebSocket(`${scheme}://${location.host}/ws/matches/${id}`);
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 15_000); // The room check after this says whether it ended.
      socket.addEventListener("close", () => resolve());
      socket.addEventListener("message", (event) => {
        const type = (JSON.parse(String(event.data)) as { type?: string }).type;
        if (type === "MATCH_HELLO") socket.send(JSON.stringify({ type: "CONCEDE" }));
        if (type === "CONCEDE_ACCEPTED") resolve();
      });
    });
    socket.close();
  }, matchId);
  await leaveOthers();
  await expect
    .poll(
      async () =>
        ((await (await page.request.get("/api/matches/current")).json()) as { match: unknown })
          .match,
      { timeout: 30_000 },
    )
    .toBeNull();
}

/** Leave whatever a previous run left behind. */
export async function clearEverything(page: Page) {
  const csrf = await csrfOf(page);
  const headers = { "X-CSRF-Token": csrf };

  // A match first: while one is running the room cannot be left, which is the
  // whole reason the abandon route exists.
  const match = (await (await page.request.get("/api/matches/current")).json()) as {
    match: { matchId: string } | null;
  };
  if (match.match) {
    await endAlone(page, match.match.matchId);
  }

  // VERIFIED, not assumed. This helper silently did nothing for
  // three runs because it sent the wrong CSRF header name and
  // every call came back 403 -- and the tests then failed far
  // away, in setup, on a room they had not made. A cleanup that
  // cannot prove it worked is worse than none, because it turns
  // a clear failure into a confusing one. Asked again each time: a room
  // refuses to close until the game that just ended has given it back.
  await expect
    .poll(
      async () => {
        const left = (await (await page.request.get("/api/rooms/current")).json()) as {
          room: { roomId: string } | null;
        };
        if (left.room === null) return true;
        await page.request.post(`/api/rooms/${left.room.roomId}/close`, { headers });
        await page.request.post(`/api/rooms/${left.room.roomId}/leave`, { headers });
        return false;
      },
      { timeout: 30_000 },
    )
    .toBe(true);
}

/**
 * A plate's life steps down as each blow of the fights
 * lands, and is the board's number again once the fights' clock ends. A
 * test reading a life total waits for that first.
 */
export async function lifeSettled(page: Page) {
  await page.waitForFunction(
    () =>
      !document.getAnimations().some((a) => a.id === "fight-clock" && a.playState === "running"),
    undefined,
    { timeout: 90_000 },
  );
}

// --- the Lobby -------------------------------------------
//
// The room you are in is the brass-edged card on the room list; each
// seat says "✓ Ready" or "Not ready". Read off the running page.

/** The room card you are in, with your deck, ready and Start game inside it. */
export const yourRoom = (page: Page) => page.locator("article.pa-room-mine");

export const seatOf = (page: Page, name: string) =>
  yourRoom(page).locator(".pa-seat", { hasText: name });

/** Open a room from the Lobby, optionally named. */
export async function openRoom(page: Page, name?: string) {
  if (name) await page.getByPlaceholder("Room name (optional)").fill(name);
  await page.getByRole("button", { name: "Open a Room" }).click();
  await expect(yourRoom(page)).toBeVisible();
}

/** The invitation for you: the gold card at the top of Open rooms in the Lobby. */
export const invitationCard = (page: Page) =>
  page.locator(".pa-other-rooms article.pa-room-invited");

/**
 * The host invites [guestName] from the Players list and the guest accepts
 * on the invitation's card: in the Lobby, the gold room card (the
 * pop-up shows only on other pages). Both seats are then filled.
 */
export async function inviteIn(host: Page, guest: Page, guestName: string) {
  await host
    .locator(".pa-lobby-players .pa-player-row")
    .filter({ has: host.locator(".pa-player-name").getByText(guestName, { exact: true }) })
    .getByRole("button", { name: "Invite", exact: true })
    .click();
  await invitationCard(guest).getByRole("button", { name: "Accept" }).click();
  // Both seats taken: two players' seats, no open one.
  await expect(yourRoom(host).locator(".pa-seat:not(.pa-seat-open)")).toHaveCount(2);
  await expect(yourRoom(host).locator(".pa-seat-open")).toHaveCount(0);
  await expect(yourRoom(guest)).toBeVisible();
}

/**
 * Choose [deckName] for this match: your own copy, or -- with
 * [sharedBy] -- the copy that player shared with you. The same
 * package can reach a player from several people under one name, so
 * "the option that says the name" is not enough on its own.
 */
export async function chooseDeck(page: Page, deckName: string, sharedBy?: string) {
  const select = yourRoom(page).locator(".pa-deck-select select");
  await expect(select.locator("option", { hasText: deckName }).first()).toBeAttached();
  const value = await select.locator("option").evaluateAll(
    (options, [name, owner]) =>
      options
        .map((o) => o as HTMLOptionElement)
        .find(
          // "Name (60 cards)", "Name (60 cards) · shared by Pat".
          (o) =>
            o.text.startsWith(`${name} (`) &&
            (owner ? o.text.includes(`· shared by ${owner}`) : !o.text.includes("shared by")),
        )?.value ?? "",
    [deckName, sharedBy ?? ""] as const,
  );
  expect(value, `no option for ${deckName}${sharedBy ? ` shared by ${sharedBy}` : ""}`).not.toBe(
    "",
  );
  if ((await select.inputValue()) !== value) await select.selectOption(value);
  // Adopted from the server's room, not predicted: this is
  // what makes the Ready that follows land.
  await expect(select).toHaveValue(value);
}

/** Press "I'm ready", and wait until the server says you are. */
export async function markReady(page: Page) {
  await page.getByRole("button", { name: "I'm Ready" }).click();
  await expect(page.getByRole("button", { name: "Ready ✓" })).toBeVisible();
}

/**
 * This seat shows READY -- and not "not ready", which also contains
 * the word. `toContainText("ready")` passed on a seat that was not
 * ready, so a Ready refused for a stale room revision went unseen
 * until "Prepare match" never enabled, two runs in a dozen.
 */
export async function expectReady(seat: Locator) {
  // The seat says "✓ Ready" or "Not ready".
  await expect(seat).toContainText(/ready/i);
  await expect(seat).not.toContainText(/not ready/i);
}

/** The game screen: the whole window during a match. */
export const matchPanel = (page: Page) => page.locator("section.gs-screen");

// --- reading the game screen ----------------------------------------
//
// The board draws cards as buttons with data attributes and the question
// above it; these read them, so each scripted game reads the screen one
// way. Read off the running page.

/** The question on screen: its heading and Forge's own prompt ("" when none). */
export async function question(page: Page): Promise<{ heading: string; prompt: string }> {
  return {
    heading: (await page.locator(".gs-question-title").allTextContents()).join(" "),
    prompt: (await page.locator(".gs-question-prompt").allTextContents()).join(" "),
  };
}

/**
 * What this player is asked, read off the screen, for a scripted game to
 * decide its move: the window's title ("Choose a target", "Pay the mana"),
 * the opening window's ("Keep this hand?", "Put 1 card back", "Your
 * opening hand", "Play first or draw first?"); with no window, the button
 * that asks, by name -- "Pay the mana" (Cancel), "Declare attackers" or "Declare blockers" (the
 * combat button), "Discard a card" (the discard button), "Your move" (the
 * act button on your move). "" when nothing is asked.
 */
export async function askedWords(page: Page): Promise<string> {
  const titles = (await wordsOf(matchPanel(page).locator(".gs-question-title, .gs-opening-title")))
    .join(" ")
    .trim();
  if (titles) return titles;
  return matchPanel(page)
    .evaluate(
      (screen, priority) => {
        const combat = screen.querySelector(".gs-combat")?.getAttribute("data-kind");
        if (combat === "declareAttackers") return "Declare Attackers";
        if (combat === "declareBlockers") return "Declare blockers";
        if (screen.querySelector(".gs-discard")) return "Discard a card";
        if (screen.querySelector('.gs-act-cancel[data-kind="applyManaToCost"]'))
          return "Pay the mana";
        return screen.querySelector(priority) ? "Your move" : "";
      },
      PRIORITY,
      { timeout: 2_000 },
    )
    .catch(() => "");
}

/** The result window's word, once the game is over: "Victory", "Pat Won", "A Draw", "Game Over". */
export const gameResult = (page: Page) => matchPanel(page).locator(".gs-over-title");

/** Whether this player is being asked something now. */
export async function isAsked(page: Page): Promise<boolean> {
  // On your move the question has no bar, only the act button
  // ([PRIORITY]); combat is the act button too.
  // A yes/no, a trigger's target or an order is a window (.gs-win);
  // the start of the game is the opening hand (.gs-opening).
  // Discarding to hand size is the act button (.gs-discard), no
  // window; "List choices" still lists the cards.
  return (
    (await page
      .locator(`${PRIORITY}, ${PAYING}, .gs-combat, .gs-win, .gs-opening, .gs-discard`)
      .count()) > 0
  );
}

/**
 * A short bound for one action inside a game loop (P11 test sweep, habit 4,
 * as afde9d61): the element it names can go between the loop's look and the
 * action (the question answered, the window closed, the card no longer
 * playable), and an unbounded action then waits for the rest of the test.
 */
export const SOON = { timeout: 5_000 };

/**
 * One pass of a game loop's step whose actions are bounded (SOON): an action
 * that timed out because its element went means "look again" -- the step
 * returns false and the loop goes round -- never a hang or a failure. Any
 * other error, an `expect` among them, still fails the test.
 */
export async function orLookAgain(step: () => Promise<unknown>): Promise<boolean> {
  try {
    await step();
    return true;
  } catch (e) {
    if (e instanceof errors.TimeoutError) return false;
    throw e;
  }
}

/**
 * Every option of the question on screen, as list buttons in Forge's
 * order: the game menu's "List choices" opens them all, whether or not
 * the board could have been clicked instead.
 */
/**
 * What a listed choice does, for a step that picks it by its words. A
 * permanent spell's plain cast carries the card's own words after it ("Mardu Scout · {R}{R}
 * Cast Mardu Scout. Dash {1}{R}"), so "Dash" is looked for without them.
 */
export function doing(line: string): string {
  const cast = `Cast ${line.split(" · ")[0]}.`;
  const i = line.indexOf(cast);
  return i < 0 ? line : line.slice(0, i + cast.length);
}

/** "List choices" opened: the tray of every choice, with its cross. */
export const everyChoice = (page: Page) => page.locator(".gs-win.gs-tray:has(> .gs-ztray-close)");

export async function choices(page: Page): Promise<Locator> {
  const list = page.getByRole("button", { name: /^List choices/i });
  // Read and click without waiting: the question can be answered (and
  // the menu item go) between two calls, and a click would then wait for
  // it to come back -- for the rest of the test. The list is open when its
  // tray, with its cross, is on screen.
  const shown = await list.count();
  const open = await everyChoice(page).count();
  if (shown > 0 && open === 0) {
    await list
      .first()
      .click({ timeout: 2_000 })
      .catch(() => undefined);
  }
  // One extra cost to take or leave is the window's gold button.
  const extra = page.locator('.gs-win[data-kind="chooseOptionalCosts"] button.gs-win-btn-main');
  return page.locator(".gs-win").getByRole("listitem").getByRole("button").or(extra);
}

/**
 * What each of [elements] says, as the scripted games read a choice or a
 * title: its words, each mana picture as its symbol ("{T}: Add {G}." -- the
 * picture drawn, matched by its bytes to the symbol pictures it is built from,
 * src/assets/mana/sym_G.png: a built file is named by its hash only); a choice in the list, after
 * the card it is for, pictured beside it -- "Llanowar Elves · {T}: Add {G}."
 * That card's name is read as [cardNameOf] reads it. A card that is itself
 * the button (an opening-hand card, a tile): its name first, the same way --
 * "Leyline of Sanctity · " and any words it shows (the owner's choice). A
 * picture-only button (a colour): its hover note.
 */
export async function wordsOf(elements: Locator): Promise<string[]> {
  const said = await elements.evaluateAll((buttons) => {
    const words = (node: Node): string => {
      if (node instanceof HTMLImageElement && node.classList.contains("bf-pip")) {
        return `⟦${node.src}⟧`;
      }
      if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? "";
      return [...node.childNodes].map(words).join("");
    };
    const groups = [...document.querySelectorAll(".gs-win-group")];
    return buttons.map((button) => {
      const group = button.closest(".gs-win-group");
      const pictured = !!group?.querySelector(".gs-win-group-card");
      return {
        said: words(button).replace(/\s+/g, " ").trim(),
        // Where the card it is for stands: its group's card, or the button itself.
        group: pictured ? groups.indexOf(group!) : -1,
        self: !pictured && button.matches("[data-object-id]"),
        note: button.getAttribute("data-hover-note") ?? "",
      };
    });
  });
  const page = elements.page();
  const names = new Map<number, string>();
  const name = async (i: number): Promise<string> => {
    const { group, self } = said[i]!;
    if (self) return cardNameOf(elements.nth(i));
    if (group < 0) return "";
    if (!names.has(group)) {
      const card = page.locator(".gs-win-group").nth(group).locator(".gs-win-group-card");
      names.set(group, await cardNameOf(card));
    }
    return names.get(group)!;
  };
  const read: string[] = [];
  for (let i = 0; i < said.length; i += 1) {
    const card = await name(i);
    read.push(card ? `${card} · ${said[i]!.said}` : said[i]!.said || said[i]!.note);
  }
  const pictures = new Set(read.flatMap((s) => [...s.matchAll(/⟦([^⟧]*)⟧/g)].map((m) => m[1]!)));
  for (const src of pictures) await symbolOf(page, src);
  return read.map((s) => s.replace(/⟦([^⟧]*)⟧/g, (_m, src: string) => `{${SYMBOL_AT.get(src)!}}`));
}

/** Each mana symbol picture (src/assets/mana/sym_G.png), by a digest of its bytes. */
let symbolByBytes: Map<string, string> | null = null;
/** The symbol a picture address drew, once looked up. */
const SYMBOL_AT = new Map<string, string>();
const digest = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");

/**
 * The mana symbol the picture at [src] is: the symbol picture with the same
 * bytes. A picture that is none of them fails here, not later as a missing word.
 */
async function symbolOf(page: Page, src: string): Promise<void> {
  if (SYMBOL_AT.has(src)) return;
  if (!symbolByBytes) {
    const folder = join(process.cwd(), "src", "assets", "mana");
    symbolByBytes = new Map(
      readdirSync(folder)
        .filter((file) => /^sym_.+\.png$/.test(file))
        .map((file) => [digest(readFileSync(join(folder, file))), file.slice(4, -4)]),
    );
  }
  // A mana picture is always a file (vite.config.ts never inlines one).
  const bytes = await page.request.get(src).then((response) => response.body());
  const symbol = symbolByBytes.get(digest(bytes));
  if (!symbol) throw new Error(`unknown mana picture ${src}`);
  SYMBOL_AT.set(src, symbol);
}

/**
 * The hover note a player sees on [target]: the real mouse
 * onto it, and the note drawn beside it read -- its title, and its line ("" when
 * it has none). Null when no point of [target] can be reached, or no note shows
 * (a note that only repeats the control's own words is not drawn).
 */
export async function noteOf(
  page: Page,
  target: Locator,
): Promise<{ title: string; line: string } | null> {
  const note = page.locator(".gs-notes .gs-control-note").first();
  await target
    .first()
    .scrollIntoViewIfNeeded({ timeout: 2_000 })
    .catch(() => undefined);
  // A window sliding in (the chat opening) carries its controls along: on a busy machine it can
  // stand for a moment on the way, and the button beside [target] then stops under the mouse.
  const underMouse = ({ x, y }: Point) =>
    target
      .first()
      .evaluate((el, at) => el.contains(el.ownerDocument.elementFromPoint(at.x, at.y)), { x, y })
      .catch(() => false);
  let moved = 0;
  for (let tries = 0; tries < 2; tries += 1) {
    // Again from off it: after a press on a control its note waits for the pointer to leave.
    if (tries > 0) await page.mouse.move(1, 1);
    // A window or panel still sliding away (the chat closing) may cover it for a moment.
    let at: Point | null = null;
    await until(async () => (at = await pointAt(page, target)) !== null, 3_000);
    if (!at) return null;
    // Two frames (at most 100 ms: a page in the background draws none): the screen has
    // drawn the note of the control now under the pointer.
    await page.evaluate(
      () =>
        new Promise((done) => {
          requestAnimationFrame(() => requestAnimationFrame(done));
          setTimeout(done, 100);
        }),
    );
    const shown = await note.waitFor({ state: "visible", timeout: 3_000 }).then(
      () => true,
      () => false,
    );
    if (!shown) continue;
    // A note about a card: its name line and its words (one line per mode).
    // Gone again before it was read: another try.
    const said = await note
      .evaluate(
        (el) => ({
          title: el.querySelector("b, .gs-card-note-name")?.textContent ?? "",
          line:
            el.querySelector(".bf-sigil-note-words > span")?.textContent ??
            [...el.querySelectorAll(".gs-card-note-said")].map((w) => w.textContent).join("\n"),
        }),
        undefined,
        SOON,
      )
      .catch(() => null);
    if (!said) continue;
    if ((await underMouse(at)) || moved === 5) return said;
    // It went from under the mouse: that note is another control's. Pointed at again.
    moved += 1;
    tries -= 1;
  }
  return null;
}

/** Card names read from their hover notes, by the picture they are on: each kind is pointed at once. */
const NAME_BY_PICTURE = new Map<string, string>();

/**
 * The name a card shows (the first of [card], "" when none). A card drawn as
 * its picture alone names itself in its hover note (the owner's choice): pointed at
 * and the note read ([noteOf]) the first time its picture is met. Else the
 * name written on it -- its bar, or the words of a card drawn without its
 * picture.
 */
export async function cardNameOf(card: Locator): Promise<string> {
  const seen = await card.evaluateAll((els) => {
    const el = els[0];
    if (!el) return null;
    const noted = el.matches("[data-hover-note]") ? el : el.querySelector("img[data-hover-note]");
    return {
      noted: !!noted,
      self: noted === el,
      picture:
        (noted?.matches("img") ? noted : noted?.querySelector("img"))?.getAttribute("src") ?? "",
      written: el.querySelector(".bf-name, b")?.textContent?.trim() ?? "",
    };
  });
  if (!seen) return "";
  if (!seen.noted) return seen.written;
  const known = NAME_BY_PICTURE.get(seen.picture);
  if (known) return known;
  const target = seen.self ? card.first() : card.first().locator("img[data-hover-note]").first();
  const note = await noteOf(card.page(), target);
  if (!note) {
    if ((await card.count()) === 0) return "";
    throw new Error(`no hover note shows on the card pictured by ${seen.picture}`);
  }
  if (seen.picture) NAME_BY_PICTURE.set(seen.picture, note.title);
  return note.title;
}

/**
 * Answer a card tray (CardTrays.tsx) the plain way, for the scripted game loops
 * that meet one in passing: two rows (scry, surveil) or a split -- Done; the
 * piles -- the first; an order -- each card not yet numbered, then Done; a
 * hidden zone -- the first card that can be chosen, or its pass. True if there
 * was one to answer. A numbered card clicked again is taken back, so a loop
 * clicking "the first card" would never finish an order; this never clicks a
 * numbered one.
 *
 * [except]: a selector for the trays the caller reads and answers itself
 * (e.g. `[data-kind="chooseSingleEntityForEffect"]`). It is part of the
 * tray's own locator, so a tray of that kind opening after the caller
 * looked is never found here ([saying]: the same for a window known only by
 * its words). A separate look before the call is not
 * enough (CI 45044248294: the tray opened between that look and this
 * one, 40 ms apart, and the generic click took Hill Giant).
 */
export async function answerCardTray(
  page: Page,
  { except, saying }: { except?: string; saying?: Saying } = {},
): Promise<boolean> {
  const not = except ? `:not(${except})` : "";
  // [saying]: a window known by its words -- the click is refused, in the
  // page, while one says them (a step answers it itself).
  const clickNow = saying
    ? async (t: Locator) => void (await clickUnless(t, ":not(*)", saying))
    : clickNowOf;
  // The trigger-order tray: no data-kind and no tile ids, so the tray
  // locator below never finds it; its title names it.
  const order = matchPanel(page).locator(`.gs-win.gs-tray${not}`).and(orderTray(page)).first();
  if ((await order.count()) > 0) {
    // The owner's choice: a numbered trigger clicked again is taken
    // back with the ones after it, and Done waits until all are numbered.
    // The suggested order is numbered already: Done. Else the next one not
    // numbered yet. (Clicking the first tile on every pass took it back
    // each time: "Which resolves first?" unanswered for 120 s, CI run
    // 48825328865, match-what-happened.)
    const ready = order.locator("button.gs-win-btn-main:not(:disabled)");
    const next = order.locator("button.gs-win-tile:not(:disabled):not(:has(.bf-gem))");
    if ((await ready.count()) > 0) await clickNow(ready);
    else if ((await next.count()) > 0) await clickNow(next);
    return true;
  }
  const tray = matchPanel(page)
    .locator(
      `.gs-win.gs-tray${not}:has(button.gs-win-tile[data-object-id]), .gs-win.gs-tray${not}:has(.gs-win-piles)`,
    )
    .first();
  if ((await tray.count()) === 0) return false;
  const kind = await tray.evaluateAll((els) => els[0]?.getAttribute("data-kind") ?? "");
  const done = tray.locator("button.gs-win-btn-main:not(:disabled)");
  if (kind === "chooseCardsPile") {
    await clickNow(done);
    return true;
  }
  if ((await tray.locator(".gs-win-rows, .gs-win-piles").count()) > 0) {
    await clickNow(done);
    return true;
  }
  if (kind === "orderMoveToZoneList" || kind.startsWith("arrangeFor")) {
    const open = tray.locator("button.gs-win-tile:not(:disabled):not(.gs-win-tile-pressed)");
    if ((await open.count()) > 0) await clickNow(open);
    else await clickNow(done);
    return true;
  }
  const pick = tray.locator("button.gs-win-tile:not(:disabled)");
  if ((await pick.count()) > 0) await clickNow(pick);
  else await clickNow(tray.locator("button.gs-win-btn-second:not(.gs-peek-btn)"));
  return true;
}

/**
 * Click an answer in a scripted game loop, or report that it could not be
 * clicked now -- never wait for it. The loop reads the screen again on its
 * next pass, which is the right thing whenever the click did not land.
 *
 * Why (CI): after a click the page disables every option until
 * the server replies (`busy`), so a loop can read a question that is
 * already answered. It then clicked a disabled "Island -- still owing {1}";
 * the next question (Declare attackers) has no `.gs-win` list, and the
 * unbounded click waited out the whole 20-minute test. A real pointer click
 * still (TEST-003), only bounded, and nothing disabled.
 */
export async function answer(target: Locator): Promise<boolean> {
  const enabled = await target.evaluateAll(
    (els) => els.length > 0 && !(els[0] as HTMLButtonElement).disabled,
  );
  if (!enabled) return false;
  await listAside(target);
  return target
    .first()
    .click({ timeout: 5_000 })
    .then(
      () => true,
      () => false,
    );
}

/**
 * A DOM click on the first match, for the board-clicking game loops: fanned
 * hand cards overlap, so a pointer click can land on a neighbour.
 *
 * Nothing there is not waited for. The seat that is not being asked has no
 * Pass, and every loop pass used to wait 5 s for one: ~115 such waits were
 * 575 of the sacrifice test's 600 s in CI, a turn every ~90 s,
 * and the game never reached Innocent Blood.
 */
export async function clickNow(target: Locator): Promise<void> {
  if ((await target.count()) === 0) return;
  await listAside(target);
  await target
    .first()
    .evaluate((e) => (e as HTMLElement).click(), undefined, { timeout: 5_000 })
    .catch(() => undefined);
}

/**
 * On screen while it is this player's move (priority): the act button that
 * passes, resolves or leaves -- not combat's, a payment's Cancel or a
 * discard's. The same test the scripted loops make before their "not my
 * move" branches; [clickUnlessCombat] and the payment clicks make it again
 * in the page, at the click.
 */
export const PRIORITY =
  "button.gs-act:not(.gs-act-combat):not(.gs-act-cancel):not(.gs-act-discard)";

/**
 * A payment on screen, the one question a board card is clicked for
 * as mana: the act button's Cancel says it, and a window only where there is
 * something to choose. A bot's payment click goes through `clickIf(card, PAYING)`, so a
 * payment that ended between its look and its click is not followed by a
 * click on the board meaning something else (CI 45050944578: Mogg Fanatic
 * activated, its sacrifice question unanswered for 120 s). The button stays a moment after the
 * payment, greyed: that is no payment (Raging Goblin's cost was paid with a second land).
 */
export const PAYING = ':is(.gs-win, .gs-act-cancel:not(:disabled))[data-kind="applyManaToCost"]';

/** Your move's question kind: no window shows it, the act button ([PRIORITY]) does. */
export const PRIORITY_KIND = "chooseSpellAbilityToPlay";

/**
 * The kinds of the questions on screen, in page order, for the scripted games
 * that read a question by kind: each of [shown] by its data-kind (by default a
 * window or the combat button), and [PRIORITY_KIND] while your move's act
 * button is shown.
 */
export async function askedKinds(
  page: Page,
  shown = `.gs-win[data-kind], .gs-combat[data-kind], ${PAYING}`,
): Promise<string[]> {
  return page
    .locator(`${shown}, ${PRIORITY}`)
    .evaluateAll((els, move) => els.map((e) => e.getAttribute("data-kind") ?? move), PRIORITY_KIND);
}

/** The trigger-order tray, "Which resolves first?" (no data-kind, no tile ids). */
export const orderTray = (page: Page) =>
  page
    .locator(".gs-win.gs-tray")
    .filter({ has: page.locator(".gs-win-title", { hasText: "Which Resolves First?" }) });

/** A target question (a spell's or a trigger's): a step a bot usually aims itself. */
export const TARGETING = '[data-kind="chooseTargetsFor"]';

/** A spell's "Choose one": it opens once the cast card is at its place. */
export const MODES = '[data-kind="chooseModeForAbility"]';

/**
 * A "board choice" click for a bot's catch-all branch -- one that runs only
 * when it is not this player's move: clicks only if neither a combat
 * question nor this player's move ([PRIORITY]) is on screen at that very
 * moment. The branch runs when the page showed neither, but the next one
 * can arrive between that look and the click:
 * - a click on a creature during "Declare attackers" SELECTS it, the combat
 *   button locks until it is pointed somewhere, and a bot that only passes
 *   combat waits forever (match-sacrifice, 2026-11-08: "Declare attackers"
 *   stuck for 120 s with "1 chosen");
 * - a click on a board card on your move ACTIVATES it (CI 45050944578:
 *   Mogg Fanatic, whose "Sacrifice Mogg Fanatic?" no branch answered).
 * The check and the click are one step in the page, so nothing can arrive
 * between them. [except]: windows a step of the caller reads and answers
 * itself (a target question it aims, `[data-kind="chooseTargetsFor"]`) --
 * never answered here either, even one that opened after the caller looked.
 */
export async function clickUnlessCombat(
  target: Locator,
  except?: string,
  saying?: Saying,
): Promise<void> {
  await clickUnless(target, `.gs-combat, ${PRIORITY}${except ? `, ${except}` : ""}`, saying);
}

/**
 * A window known by its words, not its kind: [clickUnless] and
 * [clickUnlessCombat] also refuse while an element matching [css] says
 * [words], in any case (the Wurm's "cast it from your library?" offer, which a step
 * answers itself).
 */
export type Saying = { css: string; words: string };

/**
 * "No" for a bot's catch-all, scoped to the game screen: the question's
 * Pass, or the act button -- never a discard's (picked first) and never a
 * payment's or a target's Cancel. A question can come in between the bot's
 * look and this click, and a Cancel then backs out of it (CI 44884351426
 * and 44905040418, the Raven's bounce). [passButton]'s rule, for the loops
 * that wrote their own `button.gs-act:not(.gs-act-discard)`.
 */
export const passOrAct = (page: Page) =>
  matchPanel(page).locator(
    "button.gs-pass, button.gs-act:not(.gs-act-discard):not(.gs-act-cancel)",
  );

/**
 * A catch-all's click that skips what it does not plan for: clicks [target]
 * only if nothing matching [unplanned] is on screen at that very moment, the
 * check and the click one step in the page. A bot's catch-all runs after it
 * looked and saw nothing it handles, but a question can arrive between that
 * look and the click (CI 44884351426 and 44905040418: a pass that cancelled
 * the Raven's bounce; 44900484054: Fabricate's cost window answered unread).
 * Name the windows the bot reads and answers itself, e.g.
 * `clickUnless(listed, '.gs-win:has(button.gs-cost-act), [data-kind="chooseTargetsFor"]')`;
 * [saying] names one by its words instead.
 * True when it clicked.
 */
export async function clickUnless(
  target: Locator,
  unplanned: string,
  saying?: Saying,
): Promise<boolean> {
  if ((await target.count()) === 0) return false;
  await listAside(target);
  return target
    .first()
    .evaluate(
      (e, [unplanned, saying]) => {
        if (document.querySelector(unplanned)) return false;
        if (
          saying &&
          [...document.querySelectorAll(saying.css)].some((w) =>
            (w.textContent ?? "").toLowerCase().includes(saying.words.toLowerCase()),
          )
        )
          return false;
        (e as HTMLElement).click();
        return true;
      },
      [unplanned, saying ?? null] as const,
      { timeout: 5_000 },
    )
    .catch(() => false);
}

/**
 * The other half of [clickUnless]: clicks [target] only if something
 * matching [planned] is on screen at that very moment, the check and the
 * click one step in the page. For a catch-all whose click means one thing
 * only under one question -- a board card is a mana payment while "Pay the
 * mana" is asked, and an ability to activate the moment priority comes back
 * (CI 45050944578: the bot looked for priority while a creature was still
 * resolving, then clicked Mogg Fanatic as "mana" 126 ms later, after
 * priority had come back, and could not answer "Sacrifice Mogg Fanatic?").
 * True when it clicked.
 */
export async function clickIf(target: Locator, planned: string): Promise<boolean> {
  if ((await target.count()) === 0) return false;
  await listAside(target);
  return target
    .first()
    .evaluate(
      (e, planned) => {
        if (!document.querySelector(planned)) return false;
        (e as HTMLElement).click();
        return true;
      },
      planned,
      { timeout: 5_000 },
    )
    .catch(() => false);
}

/**
 * Declare no attack (or no block): the combat button. If something is
 * selected and not pointed, that button is locked until it is
 * pointed or unselected: Esc unselects first, as a player would. For a
 * bot that only ever passes combat.
 */
export async function passCombat(page: Page): Promise<void> {
  const panel = matchPanel(page);
  if ((await panel.locator("button.gs-act-combat.gs-act-waiting").count()) > 0) {
    await page.keyboard.press("Escape");
  }
  await clickNow(panel.locator("button.gs-act-combat"));
}

/**
 * The creatures just clicked attack the other player. With one thing to attack
 * they already do; with more, a click on that player's life total points them.
 */
export async function aimAtThem(page: Page): Promise<void> {
  const act = matchPanel(page).locator("button.gs-act-combat");
  const unaimed = act.and(page.locator(".gs-act-waiting"));
  const attacking = act.and(page.locator(":not([disabled])")).filter({ hasText: /Attack with/i });
  await expect(unaimed.or(attacking)).toBeVisible({ timeout: 10_000 });
  if ((await unaimed.count()) > 0)
    await realClick(page, page.locator('.gs-seat-opponent .gs-life[data-choosable="true"]'));
  await expect(attacking).toBeVisible({ timeout: 30_000 });
}

/**
 * Attack with everything at the other player: "All attack", then `aimAtThem`.
 */
export async function attackWithAll(page: Page): Promise<boolean> {
  const panel = matchPanel(page);
  const all = panel.locator("button.gs-act-all");
  if ((await all.count()) === 0) return false;
  await clickNow(all);
  await aimAtThem(page);
  return true;
}

/**
 * "No": the act button on your move, else the question's Pass.
 * Never the act button's Cancel: a question can come in between a bot's look
 * and its pass, and a pass that cancels backs out of it (CI runs 44884351426
 * and 44905040418, the Raven's bounce). A test that backs out clicks
 * `button.gs-act-cancel` by name.
 */
export const passButton = (page: Page) =>
  page.locator("button.gs-act:not(.gs-act-discard):not(.gs-act-cancel), button.gs-pass");

/**
 * Every Pass on screen: the act button on your move, in combat or on a
 * countdown -- its words say what passing does ("End turn", "No attacks",
 * "Resolves in 3") -- and a window's own Pass. Never "Pass Until My Turn", which is
 * there all through the other player's turn, asked or not.
 */
export const passes = (page: Page) =>
  matchPanel(page)
    .locator(
      "button.gs-act:not(.gs-act-discard):not(.gs-act-cancel):not(.gs-act-leave):not(.gs-act-waiting)",
    )
    .or(matchPanel(page).getByRole("button", { name: /\bPass\b(?! Until)/i }));

/**
 * Discarding down to hand size is pick, then confirm: a
 * click on a hand card only picks it; the act button ("Discard Elvish
 * Warrior") discards. Picks the first card not yet picked until the button
 * can be pressed, then presses it. False when no discard is asked.
 */
export async function discardIfAsked(page: Page): Promise<boolean> {
  const panel = matchPanel(page);
  if ((await panel.locator("button.gs-act-discard").count()) === 0) return false;
  const ready = panel.locator("button.gs-act-discard:not(:disabled)");
  if ((await ready.count()) === 0) {
    await clickNow(
      page.locator('[data-zone="viewer:hand"][data-choosable="true"]:not([data-picked="true"])'),
    );
  }
  await clickNow(ready);
  return true;
}

/**
 * Cards on the battlefield, by side, as the board draws them (piles are one button).
 * Either hand is left out (the other player's backs too), as
 * groups-driver's `tableCards` does.
 */
export const boardCards = (page: Page, side: "viewer" | "opponent") =>
  page.locator(
    `.bf-cards button[data-object-id][data-controller="${side}"]:not([data-zone$=":hand"])`,
  );

/**
 * The cards on the table, by [name] when given: in neither hand and not on
 * the stack (one copy for the scripted batches).
 */
export const tableCards = (page: Page, name?: string) => {
  const cards = page.locator(
    '.bf-cards button.bf-card:not([data-zone$=":hand"]):not([data-zone="stack"])',
  );
  return name === undefined ? cards : cards.filter({ hasText: name });
};

/**
 * Every word a player can see on [page], wherever
 * it is (board, log, stack, windows, notes), leaving out what is inside [skip]
 * (a CSS selector, e.g. the player's own cards). For "nothing on the page
 * names it" checks.
 */
export async function seenText(page: Page, skip = ""): Promise<string> {
  return page.evaluate((skip) => {
    const out: string[] = [];
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walk.nextNode(); node; node = walk.nextNode()) {
      const el = node.parentElement;
      if (!el || (skip && el.closest(skip))) continue;
      if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      out.push(node.textContent ?? "");
    }
    return out.join(" ");
  }, skip);
}

/**
 * The stack cards that show [name]: on their name bar, or -- a whole card
 * drawn as its picture -- in their hover note (the owner's choice), as a player
 * reads it by pointing. [stack]: the stack cards to look among.
 */
export const stackCard = (page: Page, name: string, stack = 'button[data-zone="stack"]') =>
  page
    .locator(stack)
    .filter({ hasText: name })
    .or(page.locator(`${stack}[data-hover-note*=${JSON.stringify(name)}]`));

/** The viewer's hand. */
export const handCards = (page: Page) => page.locator('.bf-cards [data-zone="viewer:hand"]');

/** How many cards a set of board buttons stands for: a pile counts its members. */
export async function cardCount(cards: Locator): Promise<number> {
  const piles = await cards.evaluateAll((buttons) =>
    buttons.map((b) => Number((b as HTMLElement).dataset["pile"] ?? 1)),
  );
  return piles.reduce((sum, n) => sum + n, 0);
}

/**
 * Whichever page is currently being asked for a decision.
 *
 * Only one player holds priority, so exactly one of these has
 * actions — and which one depends on who Forge chose to go first,
 * which is not ours to decide or predict (the engine owns the game).
 */
export async function whoseTurn(a: Page, b: Page): Promise<{ asked: Page; waiting: Page }> {
  let asked: Page | undefined;
  const found = async () => {
    // On your move: the act button ([PRIORITY]).
    for (const page of [a, b])
      if (!asked && (await matchPanel(page).locator(PRIORITY).count()) > 0) asked = page;
    return asked !== undefined;
  };
  await until(found, 240_000);
  if (!asked) throw new Error("neither player was asked for a decision");
  return { asked, waiting: asked === a ? b : a };
}

// --- Every browser game is the deltas' browser gate ------
//
// The CI and local stacks run with PROXIC_TEST_DELTA_CHECK on: every delta the
// server sends also carries the whole board, and the page compares the board
// it rebuilt with it, logging DELTA_MISMATCH (state.ts) on a difference. For a
// seat, the whole board IS the worker's stripped view, so "rebuilt equals
// whole" means the page held nothing more than the worker allowed. Every page
// in a game this file starts is watched: a DELTA_MISMATCH, or a page asking
// for the whole board again (MATCH_RESYNC: only ever a bug; 0 in every CI
// game), fails the test. The deltas each page was sent are counted (HID-004:
// the gate is seen running) and printed as the page closes.

/** What one page's match sockets carried, for that gate. */
export type DeltaTally = {
  who: string;
  deltas: number;
  boards: number;
  resyncs: number;
  mismatches: string[];
  /** A test that forces a resync on purpose (match-deltas) sets this. */
  allowResync: boolean;
};

const tallies = new WeakMap<Page, DeltaTally>();
const watchedContexts = new WeakSet<BrowserContext>();

/** Soft-fail the running test (an event can arrive after it ended: then only printed). */
function deltaProblem(text: string) {
  try {
    test.info();
    expect.soft(text, "the deltas' browser gate").toBe("");
  } catch {
    console.log(`[deltas] after the test: ${text}`);
  }
}

/** Watch one page (and, with its context, every page opened in it later): see the file note above. */
export function watchDeltas(page: Page, who = "page"): DeltaTally {
  const known = tallies.get(page);
  if (known) return known;
  const tally: DeltaTally = {
    who,
    deltas: 0,
    boards: 0,
    resyncs: 0,
    mismatches: [],
    allowResync: false,
  };
  tallies.set(page, tally);
  page.on("console", (message) => {
    const text = message.text();
    if (!text.includes("DELTA_MISMATCH")) return;
    tally.mismatches.push(text);
    deltaProblem(`${who}: ${text}`);
  });
  page.on("websocket", (socket) => {
    if (!socket.url().includes("/ws/matches/")) return;
    socket.on("framereceived", (event) => {
      const text = String(event.payload);
      const head = text.slice(0, 80);
      if (head.includes('"MATCH_DELTA"')) tally.deltas += 1;
      else if (head.includes('"MATCH_SNAPSHOT"')) tally.boards += 1;
    });
    socket.on("framesent", (event) => {
      if (!String(event.payload).includes('"MATCH_RESYNC"')) return;
      tally.resyncs += 1;
      if (!tally.allowResync)
        deltaProblem(`${who}: asked for the whole table again (MATCH_RESYNC)`);
    });
  });
  page.on("close", () => {
    if (tally.deltas + tally.boards > 0)
      console.log(
        `[deltas] ${who}: ${tally.deltas} deltas, ${tally.boards} whole boards, ` +
          `${tally.resyncs} resyncs, ${tally.mismatches.length} mismatches`,
      );
  });
  const context = page.context();
  if (!watchedContexts.has(context)) {
    watchedContexts.add(context);
    context.on("page", (opened) => watchDeltas(opened, `${who} (another tab)`));
  }
  return tally;
}

/**
 * The Arena Server's log (docker logs of PROXIC_E2E_CONTAINER, as
 * match-concurrency uses), or null without the container.
 */
export function serverLog(): string | null {
  const container = process.env.PROXIC_E2E_CONTAINER;
  if (!container) return null;
  return execFileSync("docker", ["logs", container], {
    encoding: "utf-8",
    maxBuffer: 256 * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
  });
}

/** The server's delta switches, as it logged them at start; null without the container. */
export function deltaSwitches(): { players: boolean; spectators: boolean } | null {
  const log = serverLog();
  if (log === null) return null;
  const all = [...log.matchAll(/match deltas: players (true|false), spectators (true|false)/g)];
  const last = all[all.length - 1];
  return last ? { players: last[1] === "true", spectators: last[2] === "true" } : null;
}

/** The tally of a page watched (startAMatch watches both players'). */
export function deltasOf(page: Page): DeltaTally {
  return tallies.get(page) ?? watchDeltas(page);
}

/**
 * From two signed-in pages to a running Forge game.
 *
 * Shared by both tests because the first version inlined it
 * twice and the copies drifted: one waited for the deck
 * selection to be confirmed before clicking Ready and the other
 * did not, so the second test clicked a button that was still
 * disabled, never readied, and sat on a greyed-out "Prepare
 * match" until the timeout. Every step here asserts the server
 * agreed before the next one depends on it.
 */
export async function startAMatch(
  host: Page,
  guest: Page,
  deckName: string,
  // false stops at the first pregame question instead of answering
  // it -- for tests whose subject IS a question nobody has answered.
  // Who is in the two seats, for the tests that seat somebody
  // other than RudeLeft and Pat.
  {
    settle = true,
    hostName = testUser,
    guestName = secondUser,
    // A different deck for the guest (also shared by the host), for the
    // tests that need the two seats to bring different cards.
    guestDeck = deckName,
    // Each seat's opening hand and the draws after it, by
    // card name (TEST ONLY: the stack must run with PROXIC_TEST_DEALS);
    // and its battlefield before turn 1.
    deal,
  }: {
    settle?: boolean;
    hostName?: string;
    guestName?: string;
    guestDeck?: string;
    deal?: { host?: SeatDeal; guest?: SeatDeal };
  } = {},
) {
  // Both players' pages are watched by the browser gate above (watchDeltas).
  watchDeltas(host, "host");
  watchDeltas(guest, "guest");
  await host.goto("/play");
  await guest.goto("/play");
  await openRoom(host);
  await inviteIn(host, guest, guestName);

  const readied: string[] = [];
  for (const [page, who] of [
    [host, hostName],
    [guest, guestName],
  ] as const) {
    // The host's OWN copy, and the guest's copy shared by THIS host.
    if (page === host) await chooseDeck(page, deckName);
    else await chooseDeck(page, guestDeck, hostName);
    // Click Ready only once THIS page has seen the seats already
    // ready. Its Ready carries the room revision it holds, and one
    // sent before the other seat's update arrived is refused as
    // stale ("The room changed while you were deciding") -- the
    // server being right, the test being early.
    for (const earlier of readied) await expectReady(seatOf(page, earlier));
    await markReady(page);
    await expectReady(seatOf(page, who));
    readied.push(who);
  }

  // One button: the server prepares and launches behind it.
  const start = host.getByRole("button", { name: "Start Game" });
  await expect(start).toBeEnabled();
  if (deal) await queueDeal(host, { [hostName]: deal.host ?? {}, [guestName]: deal.guest ?? {} });
  await start.click();

  // PREGAME COMES FIRST, and nobody else will answer it.
  //
  // Keeping or mulliganing, and playing or drawing, are real
  // questions now — they used to be answered by the adapter
  // returning a default. They are asked BEFORE the first priority
  // window, which is the moment the match row turns RUNNING, so a
  // test that waits for "The game is running" without answering
  // them waits for ever.
  if (!settle) return;
  await settlePregame(host, guest);

  // Both learn Forge is up WITHOUT refreshing.
  await expect(gameRunning(host)).toBeVisible({ timeout: 600_000 });
  await expect(gameRunning(guest)).toBeVisible({ timeout: 600_000 });
}

/**
 * The game is running: the turn bar shows the turn ("Turn 1"); before the
 * first turn it says "Before the game".
 */
export const gameRunning = (page: Page) => matchPanel(page).locator(".gs-turn");

/** The gear: the button that opens the game menu (one copy). */
export const gameMenu = (scope: Page | Locator) => scope.locator('[data-hover-note="Game menu"]');

/** The button that opens the chat and play log: Chat & Log, a spectator's Play Log. */
export const chatButton = (page: Page) => page.locator("button.gs-chat-button");

/** The game's chat and play log (a spectator's: the play log alone). */
export const gameChat = (page: Page) => page.locator("aside.gs-chat");

/**
 * The game's chat and play log, open on [tab]. The button is drawn with the
 * board (after a refresh, wait) and hidden while its window is open.
 */
export async function openChatOn(page: Page, tab: RegExp): Promise<Locator> {
  const chat = gameChat(page);
  const shown = chat.locator(".gs-cw-tabs button", { hasText: tab });
  await expect(chatButton(page).or(shown).first()).toBeAttached({ timeout: 60_000 });
  if (await chatButton(page).isVisible()) await chatButton(page).click({ timeout: 15_000 });
  await shown.click({ timeout: 15_000 });
  return chat;
}

/**
 * One seat's deal: its opening hand, then the draws after it, in order;
 * and (the owner's choice) the cards on its battlefield before turn 1 (taken from
 * its deck, untapped, no summoning sickness, no enters triggers).
 */
export type SeatDeal = {
  hand?: string[];
  top?: string[];
  battlefield?: string[];
  /** The top of the Contraption and Attraction decks, in order, and the next die results ("d6:6"). */
  contraptions?: string[];
  attractions?: string[];
  dice?: string[];
};

/**
 * Queue a deal for the next match between these two players
 * (display name -> deal; sent by its email). TEST ONLY: the server mounts the route only with
 * PROXIC_TEST_DEALS on (docker-compose.local.yml, docker-compose.ci.yml);
 * anywhere else this fails, loudly, rather than playing an undealt game.
 */
export async function queueDeal(page: Page, seats: Record<string, SeatDeal>) {
  const queued = await page.request.post("/api/matches/test-deal", {
    headers: { "X-CSRF-Token": await csrfOf(page) },
    data: {
      players: Object.entries(seats).map(([name, d]) => ({
        email: emailOf(name),
        hand: d.hand ?? [],
        top: d.top ?? [],
        battlefield: d.battlefield ?? [],
        // Only when named, so every earlier deal is sent as before.
        ...(d.contraptions ? { contraptions: d.contraptions } : {}),
        ...(d.attractions ? { attractions: d.attractions } : {}),
        ...(d.dice ? { dice: d.dice } : {}),
      })),
    },
  });
  expect(
    queued.status(),
    `the deal was not queued (is the stack running with PROXIC_TEST_DEALS?): ${await queued.text()}`,
  ).toBe(204);
}

/**
 * Answer the pregame questions, whichever seat is asked.
 *
 * Keeps every hand and plays first — the openings a test wants are
 * the boring ones. Each is mandatory, so there is nothing to pass
 * on; the first option is "Keep this hand" and "Play first".
 *
 * Bounded by the clock rather than a count, because a player may
 * be asked several times: each mulligan asks again.
 */
export async function settlePregame(host: Page, guest: Page) {
  // The pregame questions are the opening window (keep, put back, play
  // first, begin with a card on the battlefield).
  const pregame = ".gs-opening";
  const over = async () => {
    const asked = (await matchPanel(host).locator(pregame).count())
      ? host
      : (await matchPanel(guest).locator(pregame).count())
        ? guest
        : null;

    if (!asked) {
      // Either pregame is over, or the next question has not
      // arrived yet. Running is the signal that it is over.
      return (await gameRunning(host).count()) > 0;
    }

    const options = await choices(asked);
    if ((await options.count()) === 0) return false;

    // AGENTS TEST-011 — leave the pregame question to LOOK AT.
    // It is answered and gone within a second of appearing, so
    // without this nobody ever sees the first question of the
    // game. Overwritten each time; the last one wins.
    await asked.screenshot({ path: "test-results/seen/pregame.png", fullPage: true });

    // A short wait, then look again: the question can be answered or close
    // during the full-page screenshot (4x CPU), and an unbounded click then
    // waited for a button that never came back until the test's own timeout
    // (ROADMAP's flakes: settlePregame, 300/900/600 s).
    await options
      .first()
      .click({ timeout: 5_000 })
      .catch(() => undefined);
    return false;
  };
  await until(over, 300_000);
}

/**
 * A deck the host owns and the guest can select: the starting point for every
 * match test.
 *
 * Checked through the API rather than page wording: what matters is
 * that the guest CAN select it, which is the server's fact.
 */
export async function sharedDeck(
  host: Page,
  guest: Page,
  pkg: string,
  guestName: string = secondUser,
): Promise<string> {
  await host.goto("/decks");
  const mine = async () =>
    (
      (await (await host.request.get("/api/decks")).json()) as {
        mine: { deckId: string; displayName: string }[];
      }
    ).mine;
  // THIS package's deck, by name -- a deck's display name is the name
  // its decklist declares, else its package filename (DeckImporter), so
  // a package used here must declare none or its filename. The first version took the host's first deck,
  // which was right only while each account had one; RudeLeft now
  // owns several, and "first" is whatever the server lists first.
  const wanted = basename(pkg, extname(pkg));
  const ours = async () => (await mine()).find((deck) => deck.displayName === wanted);
  if (!(await ours())) {
    await importPackage(host, pkg);
    await expect.poll(async () => (await ours()) !== undefined, { timeout: 60_000 }).toBe(true);
  }
  const { deckId, displayName: deckName } = (await ours())!;
  // By ID, not by name. With several hosts on one stack the guest
  // may already hold a same-named deck from somebody else, and a
  // name check would then decide THIS deck was shared and skip
  // sharing it.
  const guestCanSee = async () =>
    (
      (await (await guest.request.get("/api/decks")).json()) as {
        sharedWithMe: { deckId: string }[];
      }
    ).sharedWithMe.some((deck) => deck.deckId === deckId);
  if (!(await guestCanSee())) {
    // THIS deck's row under My Decks, the whole of it a button.
    await host
      .locator(".pa-deck-group")
      .filter({ has: host.locator("h3.pa-group", { hasText: "My Decks" }) })
      .locator("button.pa-deck-row")
      .filter({ hasText: deckName })
      .first()
      .click();
    await shareOpenDeckWith(host, guestName);
    await expect.poll(guestCanSee, { timeout: 30_000 }).toBe(true);
  }
  return deckName;
}

/**
 * Fail fast on a game that has ended or stopped moving (Faster CI Plan,
 * step 2). A scripted game loop that misses the moment it
 * waits for used to watch a finished or stuck table until its 10-20
 * minute deadline, then fail with a bare "expected true"; dee3667,
 * 87103a2, 6127e05 and 77119d7 each added this guard to one spec. Call
 * `check()` at the top of every pass of the loop, after the loop's own
 * "done" exits: it throws at once, saying how the game ended (or what the
 * table showed when it stopped moving) and what the test had seen so far.
 * It never clicks anything, so a passing run is unchanged.
 */
export function watchGame(
  pages: Page[],
  seen: () => unknown = () => "",
  options: { allowEnd?: boolean; stuckMs?: number } = {},
): { check: () => Promise<void>; table: () => string } {
  const stuckMs = options.stuckMs ?? 120_000;
  let last = "";
  let since = Date.now();
  const sofar = async () => {
    const value = await seen();
    const text = typeof value === "string" ? value : JSON.stringify(value);
    return text ? `; seen so far: ${text}` : "";
  };
  return {
    /** Each page's table as last read, for a step watch's failure. */
    table: () => last,
    async check() {
      const states: string[] = [];
      const ends: string[] = [];
      for (const page of pages) {
        const state = await page
          .evaluate(() => {
            const count = (selector: string) => document.querySelectorAll(selector).length;
            const text = (selector: string) =>
              (document.querySelector(selector)?.textContent ?? "").trim().slice(0, 160);
            return {
              // The result window: its word and why ("Victory", "Pat conceded on turn 5.").
              over: `${text(".gs-over-title")} ${text(".gs-over-why")}`.trim(),
              table: [
                `turn ${text(".gs-turn-value")}`,
                `step ${document.querySelector(".gs-steps")?.getAttribute("data-step") ?? ""}`,
                `life ${[...document.querySelectorAll(".gs-life-n")].map((el) => el.textContent).join("/")}`,
                `hand ${count('[data-zone="viewer:hand"]')}`,
                `stack ${count('[data-zone="stack"]')}`,
                `mine ${count('.bf-cards [data-zone^="viewer:"]:not([data-zone="viewer:hand"])')}`,
                `theirs ${count('.bf-cards [data-zone^="opponent:"]:not([data-zone="opponent:hand"])')}`,
                `asked ${count("button.gs-act, .gs-combat, .gs-win, .gs-opening, .gs-discard")}`,
                `question "${text(".gs-question-title, .gs-win h2, .gs-opening-title, .gs-act-word")}"`,
              ].join(", "),
            };
          })
          .catch(() => ({ over: "", table: "page closed" }));
        if (state.over) ends.push(state.over);
        states.push(state.table);
      }
      if (ends.length > 0 && !options.allowEnd) {
        throw new Error(`the game ended before the test was done: "${ends[0]}"${await sofar()}`);
      }
      const now = states.join(" || ");
      if (now !== last) {
        last = now;
        since = Date.now();
      } else if (Date.now() - since > stuckMs) {
        throw new Error(
          `the game has not moved for ${Math.round(stuckMs / 1000)} s: ${now}${await sofar()}`,
        );
      }
    },
  };
}

// --- The card being cast, in its place (the stack's next slot); screenshots with the pointer ---

/** Screenshots go here; test-results/seen by default. */
const SHOTS = process.env.PROXIC_SHOTS ?? "test-results/seen";

/**
 * A headless browser draws no mouse pointer in a screenshot: the page's own
 * pointer (its CSS cursor picture) is drawn at [points] for the picture
 * only, its tip on the point, then taken away.
 */
export async function shootWithPointer(page: Page, file: string, points: [number, number][]) {
  await page.evaluate(async (at) => {
    const cursor = getComputedStyle(document.querySelector(".gs-screen")!).cursor;
    const url = /url\("([^"]+)"\)/.exec(cursor)?.[1] ?? "";
    for (const [x, y] of at) {
      const img = document.createElement("img");
      img.src = url;
      img.className = "e2e-pointer";
      Object.assign(img.style, {
        position: "fixed",
        left: `${x - 2}px`,
        top: `${y - 2}px`,
        width: "32px",
        height: "32px",
        zIndex: "2147483647",
        pointerEvents: "none",
      });
      document.body.append(img);
      await img.decode().catch(() => undefined);
    }
  }, points);
  await page.screenshot({ path: join(SHOTS, file) });
  await page.evaluate(() => document.querySelectorAll(".e2e-pointer").forEach((el) => el.remove()));
}

/**
 * The table's cards have stopped moving: no
 * animation that ends (a glide, a tap, a tidy-up) still running on anything
 * under `.bf-cards`; endless ones (a breath, a sway) do not count. Waited for
 * instead of a glide's length, which a slow runner overruns. True when they
 * stopped, false when time ran out (the caller's check then says what is
 * wrong; nothing throws here).
 */
export const cardsAtRest = (page: Page, timeout = 10_000) =>
  page
    .waitForFunction(
      () =>
        !document.getAnimations().some((a) => {
          const target = (a.effect as KeyframeEffect | null)?.target;
          return (
            a.playState === "running" &&
            a.effect?.getComputedTiming().iterations !== Infinity &&
            !!target?.closest(".bf-cards")
          );
        }),
      undefined,
      { timeout, polling: 50 },
    )
    .then(
      () => true,
      () => false,
    );

/**
 * The card being cast is drawn and has stopped moving: none of its own
 * animations (its rise, fade-in or step aside) still running -- the sway is
 * on a child and does not move its box. Poll it instead of waiting the
 * rise's length (a fixed 700 ms read the last frames of the 700 ms paced
 * rise on a slow runner).
 */
export const castRisen = (page: Page) =>
  page.evaluate(() => {
    const el = document.querySelector<HTMLElement>(".gs-cast:not(.gs-cast-leaving)");
    return !!el && el.getAnimations().every((a) => a.playState !== "running" && !a.pending);
  });

/**
 * The big card being cast ([selector]: the one drawn now, by default; the
 * other player's reveal is `.gs-cast-leaving`): how far its centre is from
 * its place (the stack's next slot), and whether it is
 * see-through or moving.
 */
export async function castCentre(page: Page, selector = ".gs-cast:not(.gs-cast-leaving)") {
  const seen = await page.evaluate((selector) => {
    const cast = document.querySelector<HTMLElement>(selector);
    if (!cast) return null;
    // Its place, not the sway's tilt: the element's own box.
    const r = cast.getBoundingClientRect();
    const board = document.querySelector<HTMLElement>(".bf-board")?.getBoundingClientRect();
    return {
      x: r.x + r.width / 2 - (board?.left ?? 0),
      y: r.y + r.height / 2 - (board?.top ?? 0),
      w: board?.width ?? window.innerWidth,
      bh: board?.height ?? window.innerHeight,
      h: r.height,
      // The stack entries it waits over: not its own (not on the stack until
      // it is cast, and drawn unseen under it while it settles there).
      stack: [
        ...document.querySelectorAll<HTMLElement>('.bf-stack-slot:not([data-waiting="true"])'),
      ].filter((slot) => slot.style.opacity !== "0").length,
      seeThrough: cast.dataset.seeThrough === "true",
      // Stepping aside while a card under it is spent or tapped.
      aside: cast.dataset.stepAside ?? null,
      // Moving now (its rise, a step aside, its settle): any of its own
      // running animations that move it.
      moving: cast
        .getAnimations()
        .some(
          (a) =>
            a.playState === "running" &&
            ((a.effect as KeyframeEffect | null)
              ?.getKeyframes()
              .some((k) => String(k["transform"] ?? "").includes("translate")) ??
              false),
        ),
    };
  }, selector);
  if (!seen) return null;
  // Its place is the stack's next slot (castingStackBox), no
  // longer the middle of the window: dx, dy are how far its
  // centre is from there.
  // Every casting card is placed for the readable stack (beside it when it holds any).
  const place = castingStackBox(
    geometry({ width: seen.w, height: seen.bh }),
    seen.stack,
    STACK_READ_SCALE,
  );
  return {
    dx: seen.x - (place.x + place.w / 2),
    dy: seen.y - (place.y + place.h / 2),
    h: seen.h,
    seeThrough: seen.seeThrough,
    aside: seen.aside,
    moving: seen.moving,
  };
}

/** [clickNow] by another name, for [answerCardTray]'s own `clickNow`. */
const clickNowOf = (target: Locator) => clickNow(target);

/**
 * The owner's choice: the damage window: damage is dealt by clicking
 * the blockers, targets or life total on the table (an orange gem each).
 */
export const DEAL_WINDOW = ".gs-win:has(.gs-deal-left)";

/** What the damage window offers: its total, its targets (in order, with what each needs) and the player. */
export async function dealOffer(page: Page): Promise<{
  kind: string;
  left: number;
  total: number;
  targets: { id: string; needs: number }[];
  player: string | null;
} | null> {
  const line = matchPanel(page).locator(`${DEAL_WINDOW} .gs-deal-left`).first();
  return line
    .evaluate(
      (p) => {
        const win = p.closest(".gs-win");
        return {
          kind: win?.getAttribute("data-kind") ?? "",
          left: Number(p.getAttribute("data-left")),
          total: Number(p.getAttribute("data-total")),
          targets: (p.getAttribute("data-targets") ?? "")
            .split(",")
            .filter(Boolean)
            .map((t) => {
              const at = t.lastIndexOf("=");
              return { id: t.slice(0, at), needs: Number(t.slice(at + 1)) };
            }),
          player: p.getAttribute("data-player"),
        };
      },
      undefined,
      { timeout: 1_000 },
    )
    .catch(() => null);
}

/**
 * The usual split, as the old trays filled it in: combat -- enough to
 * destroy each in order, the rest to the player (trample) or the last one;
 * divided -- one each, the rest to the first.
 */
export function usualDeal(offer: NonNullable<Awaited<ReturnType<typeof dealOffer>>>): string[] {
  const out: string[] = [];
  let left = offer.left;
  if (offer.kind === "divideAsYouChoose") {
    for (const t of offer.targets) if (left-- > 0) out.push(t.id);
    while (left-- > 0) out.push(offer.targets[0]!.id);
    return out;
  }
  for (const t of offer.targets) {
    const give = Math.min(t.needs, left);
    for (let i = 0; i < give; i++) out.push(t.id);
    left -= give;
  }
  const rest = offer.player ?? offer.targets[offer.targets.length - 1]!.id;
  while (left-- > 0) out.push(rest);
  return out;
}

/**
 * Deal the damage window's points by REAL clicks on the table (TEST-003),
 * one per id in [ids] (default: the usual split), each waited for, then
 * Done. False when a click did not land or Done stayed dark.
 */
export async function dealByClicking(page: Page, ids?: string[]): Promise<boolean> {
  const offer = await dealOffer(page);
  if (!offer) return false;
  const plan = ids ?? usualDeal(offer);
  const line = matchPanel(page).locator(`${DEAL_WINDOW} .gs-deal-left`).first();
  let left = offer.left;
  for (const id of plan) {
    const target = matchPanel(page)
      .locator(`.bf-card[data-object-id="${id}"], .gs-life[data-object-id="${id}"]`)
      .first();
    if (!(await realClick(page, target))) return false;
    const want = String(left - 1);
    const landed = await expect
      .poll(() => line.getAttribute("data-left").catch(() => null), { timeout: 3_000 })
      .toBe(want)
      .then(
        () => true,
        () => false,
      );
    if (!landed) return false;
    left -= 1;
  }
  const done = matchPanel(page).locator(`${DEAL_WINDOW} [data-deal-done]:not(:disabled)`);
  if ((await done.count()) === 0) return false;
  return realClick(page, done.first());
}

// --- the socket, said again --------------------------------------------------

/**
 * The owner's choice: a page's socket, said again, the one copy
 * the specs share: its boards kept whole ([lastSnap], [seat]), the last question
 * asked ([lastAsk]). While [holding], its own boards and questions are held back.
 * While [catching], they are held too, and the page's answers are kept
 * ([answers]) rather than sent. [onBoard] sees every whole board as it comes.
 */
export function relay(page: Page, onBoard?: (snap: string) => void) {
  const r = {
    client: null as WebSocketRoute | null,
    lastSnap: "",
    lastAsk: "",
    seat: 0,
    holding: false,
    catching: false,
    answers: [] as Record<string, unknown>[],
    send: (frame: unknown) => r.client?.send(JSON.stringify(frame)),
  };
  const whole = new WholeBoards();
  return page
    .routeWebSocket("**/ws/matches/**", (ws) => {
      r.client = ws;
      const server = ws.connectToServer();
      server.onMessage((m) => {
        if (typeof m !== "string") return ws.send(m);
        if (m.includes('"DECISION_REQUEST"')) r.lastAsk = m;
        const held = r.holding || r.catching;
        if (/"MATCH_(SNAPSHOT|DELTA)"/.test(m)) {
          r.lastSnap = whole.take(m);
          r.seat = (JSON.parse(r.lastSnap) as { state: { seat: number } }).state.seat;
          onBoard?.(r.lastSnap);
          if (!held) ws.send(r.lastSnap);
          return;
        }
        if (held && /"(DECISION_|MATCH_ASKING)/.test(m)) return;
        ws.send(m);
      });
      ws.onMessage((m) => {
        if (r.catching && typeof m === "string" && m.includes('"DECISION_RESPONSE"')) {
          r.answers.push(JSON.parse(m) as Record<string, unknown>);
          return;
        }
        server.send(m);
      });
    })
    .then(() => r);
}
export type Relay = Awaited<ReturnType<typeof relay>>;

/**
 * From here on the test sends the boards (`relay.send`) and the server's are held back. Only once the
 * game has opened on every page: a board sent while a page was still closing its opening window was
 * never drawn (match-deep-dive-8, 2026-12-25: sent 20 ms after the last hand was kept, and twelve
 * spells never showed).
 */
export async function takeOver(...seats: [Page, Relay][]) {
  for (const [page, r] of seats) {
    await expect.poll(() => r.seat > 0, { timeout: 120_000 }).toBe(true);
    await expect(matchPanel(page).locator(".gs-opening")).toHaveCount(0, { timeout: 30_000 });
    await motionOver(page, 15_000);
  }
  for (const [, r] of seats) r.holding = true;
}
