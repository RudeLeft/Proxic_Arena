// Two players, one room: the Lobby through real clicks.
//
// The part of the lobby that cannot be faked from one browser. Two
// contexts are two cookie jars and two sockets, which is the only
// honest way to show that an invitation REACHED somebody: a single
// page can be told what to render, but it cannot be told what the
// server will push to another connection.
//
// What this covers that the server suite cannot: that the page
// actually renders what arrives. The Kotlin tests prove the frames
// are correct; these prove a human would see them.
//
// Both accounts must exist on the stack under test:
//
//   docker compose exec arena-server /app/bin/arena-admin create pat@proxic.test --name Pat

import { test, expect, type Locator, type Page, type WebSocket } from "@playwright/test";
import {
  csrfOf,
  myId,
  noticeCard,
  section,
  secondPassword,
  secondUser,
  signIn,
  signInAs,
  testUser,
} from "./helpers";
import { chooseDeck, invitationCard, inviteIn, openRoom, seatOf, yourRoom } from "./match-helpers";
import { ownDecks } from "./game-kit";
import { BADGES } from "../src/hall/hallBadges";
import { expectOneLine } from "./oneLine";

/**
 * Leave or close whatever room this user is in.
 *
 * A player is in one room at a time, so a run that left a room behind would
 * fail the NEXT run at "Open a room" — and it would fail with
 * ALREADY_IN_A_ROOM, which looks like a bug in the code rather than in the
 * fixture.
 */
async function leaveAnyRoom(page: Page) {
  const csrf = await csrfOf(page);
  if (!csrf) return;
  const current = (await (await page.request.get("/api/rooms/current")).json()) as {
    room: { roomId: string; hostUserId: string } | null;
  };
  if (!current.room) return;
  await page.request.post(`/api/rooms/${current.room.roomId}/leave`, {
    headers: { "X-CSRF-Token": csrf },
  });
}

async function openLobby(page: Page) {
  // Signing in lands in the lobby already. Loading it again opened a
  // second lobby connection while the first was still on the server
  // (up to 45 s) -- a second "tab", in use, so the away test never
  // went away on CI (its socket log showed both).
  if (new URL(page.url()).pathname !== "/play") await page.goto("/play");
  await expect(page.getByRole("heading", { name: "Players" })).toBeVisible();
  // The heading renders before the lobby socket is open; the header's
  // light says when it is. A line sent before the other player is
  // connected reaches them only as kept history, not live.
  await expect(page.locator(".pa-connection").filter({ hasText: "Connected" })).toBeVisible();
}

const players = (page: Page) => section(page, "Players", true);
const playerRow = (page: Page, name: string) =>
  players(page).getByRole("listitem").filter({ hasText: name });
const inviteButton = (page: Page, name: string) =>
  playerRow(page, name).getByRole("button", { name: "Invite", exact: true });
const chat = (page: Page) => section(page, "Chat", true);
const say = (page: Page, text: string) => chat(page).getByPlaceholder("Type a message…").fill(text);

/** A room's card (or your own room), by the name on it. */
const roomCard = (page: Page, name: string) =>
  page.locator("article").filter({ has: page.getByRole("heading", { name }) });

/** Your room's seats: [taken] players, and the open seat until both are taken. */
async function seatsTaken(page: Page, taken: 1 | 2) {
  const seats = yourRoom(page).locator(".pa-seats");
  await expect(seats.locator(".pa-seat:not(.pa-seat-open)")).toHaveCount(taken);
  await expect(seats.locator(".pa-seat-open")).toHaveCount(2 - taken);
}

/** A player's presence badge, by its tip: their name and the state. */
const badge = (where: Locator, state: RegExp) =>
  where.getByTitle(new RegExp(`^${secondUser}, ${state.source}`, "i"));

/** The medal on the season leader's picture, by its tip or hover note. */
const CHAMPION =
  '.pa-medal:is([title="Reigning Proxic Champion"], [data-hover-note="Reigning Proxic Champion"])';

async function twoPlayers(
  browser: import("@playwright/test").Browser,
  body: (host: Page, guest: Page) => Promise<void>,
  /** Before the guest's first page: a fake clock, a socket listener. */
  prepareGuest?: (context: import("@playwright/test").BrowserContext) => Promise<void>,
) {
  const hostContext = await browser.newContext();
  const host = await hostContext.newPage();
  await signIn(host);
  await leaveAnyRoom(host);

  const guestContext = await browser.newContext();
  await prepareGuest?.(guestContext);
  const guest = await guestContext.newPage();
  await signInAs(guest, secondUser, secondPassword);
  await leaveAnyRoom(guest);

  try {
    await openLobby(host);
    await openLobby(guest);
    await body(host, guest);
  } finally {
    await leaveAnyRoom(host);
    await leaveAnyRoom(guest);
    await hostContext.close();
    await guestContext.close();
  }
}

test("a host invites somebody who is online, and they take the empty seat", async ({ browser }) => {
  await twoPlayers(browser, async (host, guest) => {
    // The host can SEE somebody to invite them.
    await expect(playerRow(host, secondUser)).toContainText("In the lobby");

    // A room is opened on demand, and may be named.
    await openRoom(host, "Kitchen Table");
    await seatsTaken(host, 1);

    // No code is typed anywhere. The host clicks a
    // name, and that is the only door into the room.
    await inviteButton(host, secondUser).click();
    await expect(playerRow(host, secondUser)).toContainText("Invited to Kitchen Table");

    // On the Lobby the invitation is only the gold
    // card at the top of Open rooms, with Accept and Decline: no pop-up.
    const kitchen = roomCard(guest, "Kitchen Table");
    await expect(kitchen).toHaveClass(/pa-room-invited/);
    await expect(kitchen).toContainText("Invitation for You");
    await expect(kitchen).toContainText(`${testUser} invited you`);
    await expect(section(guest, "Open Rooms", true).locator("article").first()).toContainText(
      "Kitchen Table",
    );
    await expect(kitchen.getByRole("button", { name: "Decline" })).toBeVisible();
    await expect(noticeCard(guest, "invited you to")).toHaveCount(0);
    await guest.screenshot({ path: "test-results/seen/lobby-invitation.png" });
    await kitchen.getByRole("button", { name: "Accept" }).click();

    // BOTH sides learn, from one message with one source of truth.
    await expect(yourRoom(guest)).toBeVisible();
    await seatsTaken(host, 2);
    await expect(seatOf(host, secondUser)).toBeVisible();
    await expect(playerRow(host, secondUser)).toContainText("In your room");

    // Nobody can be ready without a deck, and the page says
    // so rather than letting a click fail.
    await expect(host.getByRole("button", { name: "I'm Ready" })).toBeDisabled();
    // Start is not a button yet, and says what it waits for.
    await expect(host.getByRole("button", { name: "Start Game" })).toHaveCount(0);
    await expect(yourRoom(host).locator(".pa-start-wait")).toHaveText(
      "Waiting for you to be ready",
    );
    await expect(yourRoom(guest).locator(".pa-start-wait")).toHaveText(
      "Waiting for you to be ready",
    );

    // The host closes, and the guest finds out without
    // touching anything.
    // Pat is in it, so it asks first; "Keep it open" keeps it.
    const ask = yourRoom(host).locator(".pa-ask");
    await host.getByRole("button", { name: "Close Room" }).click();
    await ask.getByRole("button", { name: "Keep It Open" }).click();
    await expect(yourRoom(guest)).toBeVisible();
    await host.getByRole("button", { name: "Close Room" }).click();
    await ask.getByRole("button", { name: "Close Room" }).click();
    await expect(guest.getByText(/host closed the room/i)).toBeVisible();
    await expect(guest.getByRole("button", { name: "Open a Room" })).toBeVisible();
  });
});

test("a chat line reaches the other player", async ({ browser }) => {
  await twoPlayers(browser, async (one, two) => {
    // Distinct per run: the channel is shared and kept, so a
    // fixed string would match a line left by the previous run.
    const line = `shall we play ${Date.now()}`;
    await say(one, line);
    await one.getByRole("button", { name: "Send" }).click();

    // One channel, everybody signed in.
    await expect(two.getByText(line)).toBeVisible();
    await expect(one.getByText(line)).toBeVisible();
  });
});

test("chat: the time by the name, your own lines, emoji, reactions and New, and no lobby news", async ({
  browser,
}) => {
  // Between two real players.
  await twoPlayers(browser, async (one, two) => {
    const stamp = Date.now();
    const message = (page: Page, text: string) =>
      chat(page).locator(".pa-chat-msg", { hasText: text });

    // An emoji from the panel goes into the line at the cursor.
    await say(one, `gl hf ${stamp} `);
    await one.getByRole("button", { name: "Emoji", exact: true }).click();
    await chat(one).locator(".pa-emoji-panel").getByRole("button", { name: "🔥" }).click();
    await one.getByRole("button", { name: "Send" }).click();
    const line = `gl hf ${stamp} 🔥`;
    await expect(message(two, line)).toBeVisible();
    await expect(chat(one).locator(".pa-emoji-panel")).toHaveCount(0);

    // The time beside the name; your own line is marked, theirs is not.
    const run = (page: Page) =>
      chat(page)
        .locator(".pa-chat-line")
        .filter({ has: page.locator(".pa-chat-msg", { hasText: line }) });
    await expect(run(one).locator(".pa-chat-meta .pa-chat-at")).toHaveText(/^\d{1,2}:\d\d [AP]M$/); // "4:07 PM"
    await expect(run(one)).toHaveClass(/pa-chat-mine/);
    await expect(run(two)).not.toHaveClass(/pa-chat-mine/);

    // Pointing at the line brings up its toolbar, and its 😊
    // the six; a reaction reaches both, and comes back off.
    await message(two, line).hover();
    await message(two, line).getByTitle("React", { exact: true }).click();
    await message(two, line).locator(".pa-react-pick", { hasText: "😂" }).click();
    const laugh = (page: Page) => message(page, line).locator(".pa-reaction", { hasText: "😂" });
    await expect(laugh(one)).toBeVisible();
    await expect(laugh(two)).toHaveClass(/pa-reaction-mine/);
    await laugh(two).click();
    await expect(laugh(one)).toHaveCount(0);

    // No lobby news in the chat: opening a room says nothing there.
    await openRoom(one, `C ${stamp}`);
    // The other player's room list has it, so any news would have come by now.
    await expect(two.getByText(`C ${stamp}`).first()).toBeVisible();
    await expect(chat(two)).not.toContainText(`C ${stamp}`);

    // A line that comes in while the tab is in the background is
    // counted in the title, and sits under "New" when you come back.
    const background = (page: Page, hidden: boolean) =>
      page.evaluate((value) => {
        Object.defineProperty(document, "hidden", { configurable: true, get: () => value });
        document.dispatchEvent(new Event("visibilitychange"));
      }, hidden);
    await background(two, true);
    const later = `still there ${stamp}?`;
    await say(one, later);
    await one.getByRole("button", { name: "Send" }).click();
    await expect(two).toHaveTitle("(1) Lobby - Proxic Arena");
    await background(two, false);
    await expect(two).toHaveTitle("Lobby - Proxic Arena");
    await expect(chat(two).locator(".pa-chat-new")).toBeVisible();
    await expect(chat(one).locator(".pa-chat-new")).toHaveCount(0);

    // An emoji is not in the reading font, so it fetches no whole file of it (over 60 KB each).
    const fonts = await two.evaluate(() =>
      (performance.getEntriesByType("resource") as PerformanceResourceTiming[])
        .filter((entry) => entry.name.endsWith(".woff2"))
        .map((entry) => entry.decodedBodySize),
    );
    expect(fonts.length).toBeGreaterThan(0);
    expect(Math.max(...fonts)).toBeLessThan(60_000);
  });
});

test("a player idle for 5 minutes shows away to the other, on the list, the seat and in chat", async ({
  browser,
}) => {
  // Between two real players. The guest's clock runs ahead instead of the test
  // waiting 5 minutes. Below: the guest's lobby socket, and what it said --
  // printed if this fails, so a failure on CI explains itself.
  let socket: WebSocket | null = null;
  const said: string[] = [];
  const prepareGuest = async (context: import("@playwright/test").BrowserContext) => {
    // The fake clock goes in before the guest's page ever loads: put in
    // with a reload, the old page's connection could still be open on
    // the server -- a second tab, in use, so never away (CI).
    await context.clock.install();
    context.on("page", (page) =>
      page.on("websocket", (ws) => {
        if (!ws.url().endsWith("/ws/user")) return;
        socket = ws;
        said.push(`open ${ws.url()}`);
        ws.on("framesent", (frame) => said.push(`> ${String(frame.payload).slice(0, 120)}`));
        ws.on("framereceived", (frame) => {
          const text = String(frame.payload);
          if (!text.includes('"PONG"')) said.push(`< ${text.slice(0, 120)}`);
        });
        ws.on("close", () => said.push("closed"));
      }),
    );
  };
  await twoPlayers(
    browser,
    async (host, guest) => {
      await openRoom(host, `A ${Date.now()}`);
      await inviteIn(host, guest, secondUser);
      const line = `brb ${Date.now()}`;
      await say(guest, line);
      await guest.getByRole("button", { name: "Send" }).click();
      await expect(host.getByText(line)).toBeVisible();

      const seat = seatOf(host, secondUser);
      const row = playerRow(host, secondUser);
      await expect(badge(row, /online/)).toBeVisible();

      await guest.mouse.move(5, 5);
      // Twenty seconds at a time, each waiting for the server's PONG, as a
      // tab in use beats. (One jump of 5 minutes is a tab waking from a
      // freeze: it asks again rather than reconnecting; hidden-tab.spec.ts
      // covers that.)
      try {
        for (let step = 0; step < 17; step++) {
          const pong = socket!.waitForEvent("framereceived", {
            predicate: (frame) => String(frame.payload).includes('"PONG"'),
            timeout: 10_000,
          });
          await guest.clock.fastForward(20_000);
          await pong;
        }
        // "away for five minutes", in words.
        await expect(badge(row, /away for [a-z0-9]+ minutes?/)).toBeVisible({ timeout: 20_000 });
      } catch (error) {
        console.log(`guest socket:\n${said.join("\n")}`);
        throw error;
      }
      await expect(row).toContainText(/Away for [a-z0-9]+ minutes? · in your room/i);
      await expect(badge(seat, /away/)).toBeVisible();
      await expect(badge(chat(host), /away/).first()).toBeVisible();

      // A move: here again, for everybody.
      await guest.mouse.move(40, 40);
      await expect(badge(row, /online/)).toBeVisible();
      await expect(badge(seat, /online/)).toBeVisible();
    },
    prepareGuest,
  );
});

test("an invitation can be declined; the host is told and the seat stays open", async ({
  browser,
}) => {
  await twoPlayers(browser, async (host, guest) => {
    await openRoom(host);
    await inviteButton(host, secondUser).click();

    const card = invitationCard(guest);
    await expect(card).toBeVisible();
    await card.getByRole("button", { name: "Decline" }).click();

    // The card goes, and nothing else does: declining is not
    // joining, and the host's room is untouched.
    await expect(card).toHaveCount(0);
    await expect(guest.getByRole("button", { name: "Open a Room" })).toBeVisible();
    await expect(seatOf(host, "Open seat")).toBeVisible();
    // The host hears it, and the note stays on the row.
    await expect(playerRow(host, secondUser)).toContainText("Declined your invitation");
    // And a card says so, which × closes.
    const told = noticeCard(host, `${secondUser} declined your invitation`);
    await expect(told).toContainText("Your room is still open.");
    await told.locator(".pa-note-close").click();
    await expect(told).toHaveCount(0);
  });
});

test("Ask to join: the host declines, then accepts, and everybody sees the held seat", async ({
  browser,
}) => {
  // The held seat, Ask to join, and the decline pop-up both ways.
  await twoPlayers(browser, async (host, guest) => {
    await openRoom(host, "Knock Knock");
    const card = roomCard(guest, "Knock Knock");
    await card.getByRole("button", { name: "Ask to Join" }).click();

    // The asker's card says so, with a way to take it back.
    await expect(card).toContainText("Asked to join");
    await expect(card).toContainText(`Waiting on ${testUser}'s answer`);
    await expect(card.getByRole("button", { name: "Cancel" })).toBeVisible();

    // The host is asked on a card, and the open seat says who it is.
    const asked = noticeCard(host, `${secondUser} would like to join your room`);
    await expect(asked).toBeVisible();
    await expect(seatOf(host, secondUser)).toContainText("Asked to join");
    await asked.getByRole("button", { name: "Decline" }).click();

    const told = noticeCard(guest, `${testUser} declined your request to join`);
    await expect(told).toContainText("You can ask again");
    await told.locator(".pa-note-close").click();
    await expect(card).toContainText("One seat open");

    // Asked again, and accepted: the guest is seated.
    await card.getByRole("button", { name: "Ask to Join" }).click();
    await noticeCard(host, "would like to join your room")
      .getByRole("button", { name: "Accept" })
      .click();
    await expect(yourRoom(guest)).toBeVisible();
    await seatsTaken(host, 2);
  });
});

test("an invitation reaches you on another page as the pop-up, and Accept seats you in the Lobby", async ({
  browser,
}) => {
  // Off the Lobby the
  // invitation is the pop-up (UI-004: your way in from any page); Accept
  // seats you and takes you to the Lobby.
  await twoPlayers(browser, async (host, guest) => {
    await guest.getByRole("link", { name: "Hall of Champions", exact: true }).click();
    await expect(guest).toHaveURL(/\/hall$/);
    await openRoom(host, "Top Bar Table");
    await inviteButton(host, secondUser).click();

    const notice = noticeCard(guest, `${testUser} invited you to Top Bar Table`);
    await expect(notice).toBeVisible();
    await guest.waitForTimeout(400); // past the slide-in
    await guest.screenshot({ path: "test-results/seen/hall-invitation.png" });
    await notice.getByRole("button", { name: "Accept" }).click();
    await expect(guest).toHaveURL(/\/play$/);
    await expect(yourRoom(guest)).toBeVisible();
    await expect(notice).toHaveCount(0);
  });
});

test("a host withdraws an invitation, and the player is told", async ({ browser }) => {
  await twoPlayers(browser, async (host, guest) => {
    await openRoom(host);
    const invite = inviteButton(host, secondUser);
    await invite.click();
    const card = invitationCard(guest);
    await expect(card).toBeVisible();

    // Straight after Invite the button is a statement, not an undo;
    // it offers Withdraw once it has settled.
    const withdraw = playerRow(host, secondUser).locator(".pa-invite-withdraw");
    await withdraw.click();

    // The invitation's card goes on its own, and
    // the news says why.
    await expect(card).toHaveCount(0);
    const told = noticeCard(guest, `${testUser} withdrew the invitation`);
    await expect(told).toContainText("The seat is no longer held for you.");
    await told.locator(".pa-note-close").click();
    await expect(told).toHaveCount(0);
    // The host may ask again.
    await expect(invite).toBeEnabled();
  });
});

/**
 * Leaving gives you the lobby back, WITHOUT a refresh.
 *
 * Reported by the owner: after leaving, the way to start again did
 * not come back until the page was reloaded. The server answers a
 * leave with the room as it now is — correct for the members who
 * remain — and the page adopted it.
 *
 * No reload anywhere in this test. A reload is exactly what hid
 * the bug.
 */
test("leaving a room gives the lobby back without a refresh", async ({ browser }) => {
  await twoPlayers(browser, async (host, guest) => {
    await openRoom(host);
    await inviteIn(host, guest, secondUser);

    // The GUEST leaves: the case with no socket message to the leaver.
    await guest.getByRole("button", { name: "Leave Seat" }).click();
    await expect(guest.getByRole("button", { name: "Open a Room" })).toBeEnabled();

    // And the host sees the seat free again, also without a reload.
    await seatsTaken(host, 1);

    // The HOST closes: the HTTP answer must not put the dead room back.
    await host.getByRole("button", { name: "Close Room" }).click();
    await expect(host.getByRole("button", { name: "Open a Room" })).toBeEnabled();

    // The real proof that the lobby is usable again.
    await openRoom(host);
  });
});

/**
 * The owner's choice: Remove sits with the host's buttons and asks first --
 * a misclick would otherwise throw a friend out of the room.
 */
test("removing a player asks first; keeping them changes nothing", async ({ browser }) => {
  await twoPlayers(browser, async (host, guest) => {
    await openRoom(host);
    await inviteIn(host, guest, secondUser);
    const remove = yourRoom(host).getByRole("button", {
      name: `Remove ${secondUser}`,
      exact: true,
    });

    await remove.click();
    // Asked in place, in your room, as Close room is.
    const ask = yourRoom(host).locator(".pa-ask");
    await expect(ask).toContainText(`Remove ${secondUser} from the Room?`);
    await ask.getByRole("button", { name: "Keep Them" }).click();
    await expect(ask).toHaveCount(0);
    await seatsTaken(host, 2);

    await remove.click();
    await ask.getByRole("button", { name: "Remove" }).click();
    await seatsTaken(host, 1);
    await expect(guest.getByRole("button", { name: "Open a Room" })).toBeEnabled();
  });
});

test("the lobby survives a refresh, name and all", async ({ browser }) => {
  // The page asks GET /api/rooms/current on load, so this is
  // the one test that proves that path is wired.
  const context = await browser.newContext();
  const page = await context.newPage();
  await signIn(page);
  await leaveAnyRoom(page);

  try {
    await openLobby(page);
    await openRoom(page, "Refresh Proof");

    await page.reload();

    await expect(roomCard(page, "Refresh Proof")).toBeVisible();
    await seatsTaken(page, 1);
  } finally {
    await leaveAnyRoom(page);
    await context.close();
  }
});

test("Open a room sits in the Open Rooms title row, on one line, and Enter opens the room", async ({
  browser,
}) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await signIn(page);
  await leaveAnyRoom(page);

  try {
    await openLobby(page);
    // "Lobby" stands alone in the page's title row.
    const pageHead = page.locator("header.pa-lobby-head");
    await expect(pageHead.getByRole("heading", { level: 1, name: "Lobby" })).toBeVisible();
    await expect(pageHead.locator("form, input, button")).toHaveCount(0);

    const rooms = section(page, "Open Rooms", true);
    const head = rooms.locator(":scope > .pa-panel-head");
    const button = head.getByRole("button", { name: "Open a Room" });
    const name = head.getByPlaceholder("Room name (optional)");
    await expect(name).toHaveAttribute("maxlength", "17");
    // One line, uncut, inside the panel -- and still so 20% wider (CI's Linux fonts).
    await expectOneLine(button);

    // The box and the button sit on the title's row, on the right, inside the
    // panel; the box 40 px tall, the button 32; and the row is no taller than Around the Arena's,
    // which holds the other panel-head button (Open Hall of Champions).
    const around = section(page, "Around the Arena", true);
    await expect(around).toBeVisible();
    const { aroundRowHeight, ...geometry } = await page.evaluate(() => {
      const box = (el: Element | null) => el!.getBoundingClientRect();
      const region = document.querySelector("section.pa-other-rooms")!;
      const headEl = region.querySelector(":scope > .pa-panel-head")!;
      const title = box(headEl.querySelector(".pa-panel-title"));
      const input = box(headEl.querySelector("input"));
      const btn = box(headEl.querySelector("button"));
      const panel = box(region);
      const mid = (r: DOMRect) => r.top + r.height / 2;
      return {
        rowHeight: Math.round(box(headEl).height),
        aroundRowHeight: Math.round(
          box(document.querySelector("section.pa-around > .pa-panel-head")).height,
        ),
        inputHeight: Math.round(input.height),
        buttonHeight: Math.round(btn.height),
        sameRow: Math.abs(mid(input) - mid(title)) <= 2 && Math.abs(mid(btn) - mid(title)) <= 2,
        order: title.right < input.left && input.right < btn.left,
        rightSide: input.left > panel.left + panel.width / 2,
        inside: btn.right <= panel.right && input.left >= panel.left,
        // The input's placeholder fits, with 15% spare (the fallback font draws wider).
        placeholderFits: (() => {
          const el = headEl.querySelector("input")!;
          const style = getComputedStyle(el);
          const ctx = document.createElement("canvas").getContext("2d")!;
          ctx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
          const text = ctx.measureText(el.placeholder).width * 1.15;
          const room =
            el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
          return text <= room;
        })(),
        // The page fits 1920 wide: nothing scrolls sideways.
        sideways: document.documentElement.scrollWidth > window.innerWidth,
      };
    });
    expect(geometry).toEqual({
      rowHeight: aroundRowHeight,
      inputHeight: 40,
      buttonHeight: 32,
      sameRow: true,
      order: true,
      rightSide: true,
      inside: true,
      placeholderFits: true,
      sideways: false,
    });

    // Enter in the box opens the room with its name; in a room the form goes.
    await name.fill("Enter Proof 0159");
    await name.press("Enter");
    await expect(roomCard(page, "Enter Proof 0159")).toBeVisible();
    await expect(page.getByRole("button", { name: "Open a Room" })).toHaveCount(0);
    await expect(page.getByPlaceholder("Room name (optional)")).toHaveCount(0);

    // Leaving gives it back, in the same place, empty.
    await yourRoom(page).getByRole("button", { name: "Close Room" }).click();
    await expect(button).toBeEnabled();
    await expect(name).toHaveValue("");
  } finally {
    await leaveAnyRoom(page);
    await context.close();
  }
});

/**
 * The lobby must be REACHABLE, and navigating by URL is what once hid that it
 * was not, so this clicks.
 */
test("a signed-in player can find the lobby by clicking", async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await signIn(page);

  try {
    // The shared header, on every signed-in page.
    await page.goto("/decks");
    const pages = page.locator(".pa-nav");
    await pages.getByRole("link", { name: "Lobby" }).click();
    await expect(page).toHaveURL(/\/play/);
    await expect(page.getByRole("heading", { name: "Players" })).toBeVisible();

    // And back out again: a page with no way off it is a dead end.
    await pages.getByRole("link", { name: "Deck Depot" }).click();
    await expect(page).toHaveURL(/\/decks/);

    // The logo returns to the Lobby from anywhere.
    await page.locator("a.pa-logo").click();
    await expect(page).toHaveURL(/\/play/);
  } finally {
    await leaveAnyRoom(page);
    await context.close();
  }
});

test("an anonymous visitor is sent to sign in rather than shown a broken lobby", async ({
  browser,
}) => {
  // Every room endpoint requires a session.
  const context = await browser.newContext();
  const page = await context.newPage();
  try {
    await page.goto("/play");
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByRole("button", { name: "Sign In" })).toBeVisible();
  } finally {
    await context.close();
  }
});

test("every room is listed for everybody, with seats, no decks and no way in unasked", async ({
  browser,
}) => {
  // limit: importing a deck on a cold server reads the whole card list first
  test.setTimeout(180_000);
  // The owner's choice: rooms are visible to every signed-in player, and a seat
  // still needs an invitation -- or the host's yes to a request. The room list
  // shows seats, never decks.
  await twoPlayers(browser, async (host, other) => {
    // The host has a deck, and chooses it, so there is a name to leak.
    const deck = (await ownDecks(host))[0]!;
    await host.reload();
    await openLobby(host);
    await openRoom(host, "Seen Not Entered");
    await chooseDeck(host, deck);

    const card = roomCard(other, "Seen Not Entered");
    await expect(card).toBeVisible();
    await expect(card).toContainText(testUser);
    // Where it stands, for everybody.
    await expect(card).toContainText("Open seat");
    await expect(card).toContainText("One seat open");
    // ...and no control that would take a seat without the host: only Ask to join.
    await expect(card.getByRole("button")).toHaveCount(1);
    await expect(card.getByRole("button", { name: "Ask to Join" })).toBeVisible();
    await expect(other.getByRole("button", { name: "Accept" })).toHaveCount(0);
    await expect(card).not.toContainText(deck);
  });
});

type HallAnswer = {
  season: { number: number; places: { place: number; userId: string; rating: number }[] };
  board: { userId: string; badges: { key: string }[] }[];
  badges: { key: string; holders: { userId: string; at: string }[] }[];
  records: unknown[];
  rivalries: unknown[];
  latest: unknown[];
  past: unknown[];
};

/** Serves [page] the server's own Hall with [change] made to it; what it was served last. */
async function serveHall(page: Page, change: (hall: HallAnswer) => void) {
  let served: HallAnswer | null = null;
  await page.route("**/api/hall", async (route) => {
    const response = await route.fetch();
    const hall = (await response.json()) as HallAnswer;
    change(hall);
    served = hall;
    await route.fulfill({ response, json: hall });
  });
  return () => {
    expect(served, "the page asked for the Hall").not.toBeNull();
    return served!;
  };
}

test("the Hall of Champions has its own page, fits one screen, and the season leader's ring follows them", async ({
  page,
}) => {
  // The page shows the server's season by name, the lobby shows no trophies, the
  // desktop page never scrolls, and the season leader's gold ring is on their
  // picture in the Players list. The leader is made up (the other player, in the
  // Hall and in the lobby's STANDINGS), so there is one whatever games were played.
  let leader = "";
  await page.routeWebSocket(/\/ws\/user/, (socket) => {
    const server = socket.connectToServer();
    server.onMessage((message) => {
      const said = JSON.parse(String(message)) as { type: string };
      if (leader === "" || said.type !== "STANDINGS") return socket.send(message);
      socket.send(
        JSON.stringify({ ...said, podium: [{ userId: leader, wins: 4, games: 6 }], last: null }),
      );
    });
  });
  await signIn(page);
  await leaveAnyRoom(page);
  const accounts = (await (await page.request.get("/api/admin/accounts")).json()) as {
    accounts: { userId: string; displayName: string }[];
  };
  leader = accounts.accounts.find((a) => a.displayName === secondUser)!.userId;
  const hallNow = await serveHall(page, (served) => {
    served.season.places = [{ place: 1, userId: leader, rating: 1100 }];
  });
  // Loaded again, so the lobby is told this leader from the start.
  await page.goto("/play");
  await openLobby(page);
  // The lobby's own parts, and no other (Voice Chat only where Discord is set up).
  await expect
    .poll(async () =>
      (await page.locator(".pa-lobby .pa-panel-title").allTextContents())
        .map((title) => title.trim())
        .filter((title) => title !== "Voice Chat"),
    )
    .toEqual(["Players", "Open Rooms", "Games Being Played", "Around the Arena", "Chat"]);
  await expect(players(page).locator(CHAMPION)).toHaveCount(1);
  await expect(playerRow(page, secondUser).locator(CHAMPION)).toBeVisible();

  await page.getByRole("link", { name: "Hall of Champions", exact: true }).click();
  await expect(page).toHaveURL(/\/hall$/);
  // The places in the podium. The season's countdown
  // is the line under the podium (the title row has no sub-line now).
  const podium = page.locator(".pa-hp-places > li");
  await expect(podium).toHaveCount(4);
  await expect(podium.filter({ hasText: "First" })).toContainText(secondUser);
  await expect(podium.filter({ hasText: "Nobody yet" })).toHaveCount(3);
  // The standings title names the season by its number.
  await expect(
    page.getByRole("heading", { name: `Season ${hallNow().season.number} Standings` }),
  ).toBeVisible();
  await expect(page.getByTestId("hall-countdown")).toContainText("Trophies are handed out in");
  await expect(section(page, "Leaderboard", true)).toBeVisible();
  await expect(page.locator(".pa-hp-belt-art")).toBeVisible();
  await page.screenshot({ path: "test-results/seen/hall-of-champions.png" });
  // The window itself has no scroll bar: the page scrolls inside it.
  expect(
    await page.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight),
  ).toBe(true);

  // Leading yourself, the medal is beside your own chat line.
  leader = await myId(page);
  await page.goto("/play");
  await openLobby(page);
  await say(page, `crowned ${Date.now()}`);
  await page.getByRole("button", { name: "Send" }).click();
  await expect(chat(page).locator(CHAMPION).first()).toBeVisible();
});

test("the Hall: Belt hero, podium with First centred and tallest, one screen", async ({ page }) => {
  // The owner's choice. At each size: the two leaderboard buttons stand apart,
  // no place's name is cut off, and the page fits one screen. The podium reads
  // Second, First, Third, Last, with First in the middle and its trophy the
  // tallest; the Belt is the wide gold panel. A loss is red, not pink.
  await signIn(page);
  // AGENTS UI-006: the supported screen, in a browser window and full
  // screen, and a bigger one.
  for (const [width, height] of [
    [1920, 1080],
    [1920, 947],
    [2560, 1440],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.goto("/hall");
    await page.locator(".pa-hp-table, .pa-hp-empty").first().waitFor();
    const seen = await page.evaluate(() => {
      const box = (el: Element | null) => el?.getBoundingClientRect();
      const [season, all] = [...document.querySelectorAll(".pa-hp-seg button")].map((b) =>
        b.getBoundingClientRect(),
      );
      const places = [...document.querySelectorAll(".pa-hp-places > li")].map((li) => {
        const cup = li.querySelector(".pa-hp-cup")!.getBoundingClientRect();
        const at = li.getBoundingClientRect();
        return {
          label: li.querySelector(".pa-hp-place-label")!.textContent,
          cup: cup.height,
          mid: at.left + at.width / 2,
        };
      });
      const lossBox = document.querySelector(".pa-hp-form-L");
      return {
        buttonGap: all!.left - season!.right,
        // A column title never runs into the next ("Won · Lost · Drawn").
        cut: [
          ...document.querySelectorAll(".pa-hp-who b, .pa-hp-rating, .pa-hp-rec, .pa-hp-table th"),
        ]
          .filter((b) => b.scrollWidth > b.clientWidth)
          .map((b) => b.textContent),
        places,
        belt: box(document.querySelector(".pa-hp-belt"))!.width,
        loss: lossBox ? getComputedStyle(lossBox).backgroundColor : null,
        // The Belt, the standings and the leaderboard: the first screen.
        fits: document.querySelector(".pa-hp-board")!.getBoundingClientRect().bottom <= innerHeight,
      };
    });
    const at = `${width}x${height}`;
    expect(seen.buttonGap, at).toBeGreaterThanOrEqual(6);
    expect(seen.cut, at).toEqual([]);
    // A shorter window than the supported one scrolls to the last rows.
    expect(seen.fits || height < 1080, at).toBe(true);
    // The loss red is red56, its near twin #e5594e merged into it.
    if (seen.loss) expect(seen.loss, at).toBe("rgb(224, 90, 74)");
    // A place's name is never cut whatever this database's names are -- the
    // longest a name may be (12), with a space and without, on ONE line, made
    // smaller if need be (all-W names may still be cut: the owner's choice);
    // and a short one in the fallback face shown until the font loads (RudeLeft
    // was once cut at 1366 that way). The place keeps its height.
    const long = await page.evaluate(async () => {
      const frame = () => new Promise((done) => requestAnimationFrame(() => done(null)));
      const place = document.querySelector(".pa-hp-place");
      const before = place?.getBoundingClientRect().height ?? 0;
      const tries: [string, string][] = [
        ["Penelope Mar", ""],
        ["Bartholomewx", ""],
        ["RudeLeft", "sans-serif"],
      ];
      const cut: string[] = [];
      let grew = 0;
      for (const b of document.querySelectorAll<HTMLElement>(".pa-hp-who b")) {
        const [name, face] = [b.textContent, b.style.fontFamily];
        for (const [text, font] of tries) {
          b.textContent = text;
          b.style.fontFamily = font;
          await frame();
          if (b.scrollWidth > b.clientWidth + 0.5) cut.push(`${text} ${font}`);
          grew = Math.max(grew, (place?.getBoundingClientRect().height ?? 0) - before);
        }
        b.textContent = name;
        b.style.fontFamily = face;
      }
      return { cut, grew };
    });
    expect(long.cut, at).toEqual([]);
    expect(long.grew, at).toBeLessThanOrEqual(0);
    expect(
      seen.places.map((p) => p.label),
      at,
    ).toEqual(["Second", "First", "Third", "Last"]);
    const [second, first, third, last] = seen.places;
    expect(first!.mid, at).toBeGreaterThan(second!.mid);
    expect(first!.mid, at).toBeLessThan(third!.mid);
    for (const other of [second!, third!, last!]) expect(first!.cup, at).toBeGreaterThan(other.cup);
    expect(seen.belt, at).toBeGreaterThanOrEqual(500);
  }
  await page.screenshot({ path: "test-results/seen/hall-2560.png" });
});

test("the Hall's badge wall: below the first screen, every medallion drawn in the page, filters and earn dates", async ({
  page,
}) => {
  // Whatever games this database holds (one badge is given two holders, so there
  // is always a face to point at): the first screen is
  // still the window, the wall is under it and the page scrolls to it,
  // every badge is there, in the server's order of what the viewer has, and
  // the only pictures the Hall asks for are the faces and the pictures it
  // already had (trophies, Belt).
  await signIn(page);
  await page.setViewportSize({ width: 1920, height: 1080 });
  const me = await myId(page);
  const HELD = "flawless";
  const hallNow = await serveHall(page, (served) => {
    const at = new Date().toISOString();
    served.badges = [
      ...served.badges.filter((b) => b.key !== HELD),
      {
        key: HELD,
        holders: [
          { userId: me, at },
          { userId: "u-former", at },
        ],
      },
    ];
  });
  // The Lobby is left first: its faces, asked for late, would count as the Hall's.
  await page.goto("about:blank");
  const pictures: string[] = [];
  page.on("request", (r) => {
    if (r.resourceType() === "image") pictures.push(new URL(r.url()).pathname);
  });
  await page.goto("/hall");
  const wall = section(page, "Badges", true);
  await wall.locator(".pa-hp-medal-card").first().waitFor();
  const first = await page.evaluate(() => ({
    fits: document.querySelector(".pa-hp-board")!.getBoundingClientRect().bottom <= innerHeight,
    wallTop: document.querySelector(".pa-hp-wall")!.getBoundingClientRect().top,
  }));
  expect(first.fits).toBe(true);
  expect(first.wallTop).toBeGreaterThanOrEqual(1080 - 30);
  await wall.scrollIntoViewIfNeeded();
  await expect(wall.locator(".pa-hp-medal-card")).toHaveCount(BADGES.length);
  const mine = hallNow().badges.filter((b) => b.holders.some((h) => h.userId === me));
  // No count beside the wall's title; the filters below still count.
  await expect(wall.locator(".pa-panel-note")).toHaveCount(0);
  // Mine: exactly the badges the server says the viewer has; Still to earn: the others.
  await wall.getByRole("button", { name: "Mine" }).click();
  await expect(wall.locator(".pa-hp-medal-card")).toHaveCount(mine.length);
  await wall.getByRole("button", { name: "Still to Earn" }).click();
  await expect(wall.locator(".pa-hp-medal-card")).toHaveCount(BADGES.length - mine.length);
  await expect(wall.locator(".pa-hp-medal-card:not(.pa-hp-locked)")).toHaveCount(0);
  await wall.getByRole("button", { name: "Everyone's" }).click();
  // A face's hover says when that player earned it (the faces
  // overlap, so the last of a row, which nothing covers, is hovered).
  const face = wall
    .locator(".pa-hp-medal-by")
    .filter({ has: page.locator(".pa-hp-face") })
    .first()
    .locator(".pa-hp-face")
    .last();
  await face.hover();
  await expect(face.locator(".pa-hp-face-tip")).toBeVisible();
  await expect(face.locator(".pa-hp-face-tip")).toHaveText(
    /(earned it on|since) [A-Z][a-z]{2} \d+(, \d{4})?$/i,
  );
  // No picture comes from a medallion: they are <use> of the page's symbols.
  expect(await wall.locator(".pa-hp-medal img, .pa-hp-chip img").count()).toBe(0);
  // Every picture fetched is one the page shows outside a medallion (faces,
  // trophies, the Belt, deck icons, the logo): addresses are hashed, so they
  // are matched against the page's own <img>s.
  const shown = await page.evaluate(() =>
    [...document.images]
      .filter((img) => !img.closest(".pa-hp-medal, .pa-hp-chip"))
      .map((img) => new URL(img.currentSrc || img.src).pathname),
  );
  expect(pictures.filter((p) => !shown.includes(p))).toEqual([]);
  await page.screenshot({ path: "test-results/seen/hall-badge-wall.png" });
});

test("the Hall: four tier sections of 12, every badge on the leaderboard, the tabs as cards", async ({
  page,
}) => {
  // On whatever games this database holds, the viewer given a row with three
  // badges, so there is always a badge on the leaderboard to point at.
  await signIn(page);
  const me = await myId(page);
  const hallNow = await serveHall(page, (served) => {
    const row = {
      userId: me,
      rank: 1,
      move: null,
      rating: 1100,
      change: 0,
      wins: 9,
      losses: 3,
      draws: 0,
      form: "WWLWL",
      badges: BADGES.slice(0, 3).map((b) => ({ key: b.key })),
      deck: null,
    };
    served.board = [row, ...served.board.filter((r) => r.userId !== me)];
  });
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto("/hall");
  // Legendary, Epic, Rare, Common; 12 each, each card's ring its section's.
  const wall = section(page, "Badges", true);
  await wall.locator(".pa-hp-medal-card").first().waitFor();
  const hall = hallNow();
  const sections = wall.locator(".pa-hp-tier-sec");
  await expect(sections).toHaveCount(4);
  for (const [i, tier] of ["legendary", "epic", "rare", "common"].entries()) {
    const section = sections.nth(i);
    await expect(section).toHaveAttribute("data-tier", tier);
    await expect(section.locator(".pa-hp-tier-count")).toHaveText("12 badges");
    await expect(section.locator(".pa-hp-medal-card")).toHaveCount(12);
    await expect(section.locator(`.pa-hp-medal-card:not(.pa-tier-${tier})`)).toHaveCount(0);
  }
  // Two rows of six at 1920: the seventh card starts a second row.
  const tops = await sections
    .first()
    .locator(".pa-hp-medal-card")
    .evaluateAll((cards) => cards.map((c) => Math.round(c.getBoundingClientRect().top)));
  expect(new Set(tops.slice(0, 6)).size).toBe(1);
  expect(tops[6]!).toBeGreaterThan(tops[0]!);
  expect(new Set(tops).size).toBe(2);
  // Every holder's face fits its card (overlapped, never cut by the card's edge).
  const overflow = await wall.locator(".pa-hp-medal-by").evaluateAll(
    (rows) =>
      rows.filter((row) => {
        const box = row.getBoundingClientRect();
        return [...row.querySelectorAll(".pa-hp-face")].some((f) => {
          const r = f.getBoundingClientRect();
          return r.left < box.left - 1 || r.right > box.right + 1;
        });
      }).length,
  );
  expect(overflow).toBe(0);
  await expect(wall.getByText(/^\+\d+$/)).toHaveCount(0);
  // Each ranked row shows every badge the server gives it, and no "+N".
  const shownChips = await page.locator('[data-testid="row-badges"] .pa-hp-chip').count();
  expect(shownChips).toBe(hall.board.reduce((n, r) => n + r.badges.length, 0));
  const chip = page.locator('[data-testid="row-badges"] .pa-hp-chip').first();
  await chip.focus();
  await expect(chip.locator(".pa-hp-chip-tip")).toBeVisible();
  // Every record a card in the panel, which scrolls.
  const body = page.getByTestId("hall-tab-body");
  await expect(body.locator(".pa-hp-rec-card")).toHaveCount(hall.records.length);
  const scroll = await body.evaluate((el) => getComputedStyle(el).overflowY);
  expect(scroll).toBe("auto");
  const tabs = page.locator(".pa-hp-tabs");
  await tabs.getByRole("button", { name: "Rivalries" }).click();
  await expect(body.locator(".pa-hp-rv")).toHaveCount(hall.rivalries.length);
  await tabs.getByRole("button", { name: "Latest" }).click();
  await expect(body.locator(".pa-hp-lt")).toHaveCount(hall.latest.length);
  await tabs.getByRole("button", { name: "Past Seasons" }).click();
  await expect(body.locator(".pa-hp-ps")).toHaveCount(hall.past.length);
  await page.screenshot({ path: "test-results/seen/hall-0141.png" });
});

test("the leaderboard the whole width, five rows showing; the Records box below it, then the Badges", async ({
  page,
}) => {
  // At the supported screen. The Hall this database holds,
  // with nine ranked rows (one with every badge, one with a very long deck
  // name), 18 records and a rival served in its place, so every part of the
  // spec has something to show whatever games were played.
  await signIn(page);
  await page.setViewportSize({ width: 1920, height: 1080 });
  const me = await myId(page);
  const WHOLE = "Basic_Mono_Red_65_Card_Deck";
  const LONG = "An_Extremely_Long_Deck_Name_That_Goes_On_And_On_And_On_Forever";
  let season = 0;
  await page.route("**/api/hall", async (route) => {
    const response = await route.fetch();
    const hall = (await response.json()) as {
      season: { number: number };
      board: unknown[];
      qualifying: unknown[];
      records: { key: string; label: string; userId: string; value: number; detail: string }[];
      rival: unknown;
    };
    season = hall.season.number;
    hall.board = Array.from({ length: 9 }, (_, i) => ({
      userId: i === 0 ? me : `u-0149-${i}`,
      rank: i + 1,
      move: null,
      rating: 1100 - i * 17,
      change: 0,
      wins: 9,
      losses: 3,
      draws: 0,
      form: "WWLWL",
      badges: i === 1 ? BADGES.map((b) => ({ key: b.key })) : [],
      deck: { name: i === 2 ? LONG : WHOLE, icon: null, colors: "R" },
    }));
    hall.qualifying = [];
    hall.records = Array.from({ length: 18 }, (_, i) => ({
      key: `games-0149-${i}`,
      label: "Most games played",
      userId: me,
      value: 6 + i,
      detail: "",
    }));
    hall.rival = { a: me, b: "u-0149-1", aWins: 6, bWins: 16, draws: 0 };
    await route.fulfill({ response, json: hall });
  });
  await page.goto("/hall");
  const list = page.getByTestId("hall-board-rows");
  await list.locator("tbody tr").nth(8).waitFor({ state: "attached" });
  // The standings by the season's number, the server's.
  await expect(page.getByRole("heading", { name: `Season ${season} Standings` })).toBeVisible();

  // The order, each the whole width: the leaderboard, the Records box, the Badges.
  const order = await page.evaluate(() => {
    const box = (q: string) => document.querySelector(q)!.getBoundingClientRect();
    const [board, side, wall] = [box(".pa-hp-board"), box(".pa-hp-side"), box(".pa-hp-wall")];
    return { board, side, wall };
  });
  expect(order.side.top).toBeGreaterThan(order.board.bottom);
  expect(order.wall.top).toBeGreaterThan(order.side.bottom);
  expect(order.board.width).toBeGreaterThanOrEqual(1800);
  expect(Math.abs(order.side.width - order.board.width)).toBeLessThanOrEqual(1);

  // Five rows showing, the rest a scroll away; the header stays put.
  const rows = await list.evaluate(async (wrap) => {
    const frame = () => new Promise((done) => requestAnimationFrame(() => done(null)));
    const top = wrap.getBoundingClientRect().top;
    const trs = [...wrap.querySelectorAll("tbody tr")].map((tr) => tr.getBoundingClientRect());
    const pad = parseFloat(getComputedStyle(wrap).paddingBottom);
    const seen = {
      height: wrap.clientHeight,
      fifthFoot: trs[4]!.bottom - top + pad,
      sixthTop: trs[5]!.top - top,
      scrolls: wrap.scrollHeight > wrap.clientHeight + 1,
    };
    wrap.scrollTop = wrap.scrollHeight;
    await frame();
    const head = wrap.querySelector("thead th")!.getBoundingClientRect().top;
    wrap.scrollTop = 0;
    return { ...seen, headMoved: Math.abs(head - top) };
  });
  expect(Math.abs(rows.height - rows.fifthFoot), JSON.stringify(rows)).toBeLessThanOrEqual(2);
  expect(rows.sixthTop).toBeGreaterThanOrEqual(rows.height - 13);
  expect(rows.scrolls).toBe(true);
  expect(rows.headMoved).toBeLessThanOrEqual(1);

  // The columns size to their content: every deck name whole but the very
  // long one, which ends in "..."; the table never wider than its box, even
  // with 12-letter names and the row with every badge.
  const fit = await list.evaluate(async (wrap) => {
    const frame = () => new Promise((done) => requestAnimationFrame(() => done(null)));
    for (const b of wrap.querySelectorAll<HTMLElement>(".pa-hp-player b")) {
      b.textContent = "MightyWombat";
    }
    await frame();
    const names = [...wrap.querySelectorAll<HTMLElement>(".pa-hp-deck .pa-name")];
    return {
      cut: names.filter((n) => n.scrollWidth > n.clientWidth + 0.5).map((n) => n.textContent),
      playerCut: [...wrap.querySelectorAll<HTMLElement>(".pa-hp-player b")].filter(
        (b) => b.scrollWidth > b.clientWidth + 0.5,
      ).length,
      table: wrap.querySelector("table")!.getBoundingClientRect().width,
      room: wrap.clientWidth,
      across: wrap.scrollWidth <= wrap.clientWidth,
    };
  });
  expect(fit.cut).toEqual([LONG]);
  expect(fit.playerCut).toBe(0);
  expect(fit.across, `table ${fit.table} in ${fit.room}`).toBe(true);

  // The Records box: a fixed height, six narrow cards to a row, the rest
  // scrolling inside it.
  const side = page.locator(".pa-hp-side");
  await side.scrollIntoViewIfNeeded();
  const box = await side.evaluate((el) => {
    const body = el.querySelector(".pa-hp-tab-body")!;
    const tops = [...el.querySelectorAll(".pa-hp-rec-card")].map((c) =>
      Math.round(c.getBoundingClientRect().top),
    );
    const width = el.querySelector(".pa-hp-rec-card")!.getBoundingClientRect().width;
    return {
      height: el.getBoundingClientRect().height,
      perRow: tops.filter((t) => t === tops[0]).length,
      width,
      scrolls: body.scrollHeight > body.clientHeight + 1,
    };
  });
  expect(Math.abs(box.height - 470)).toBeLessThanOrEqual(1);
  expect(box.perRow).toBe(6);
  expect(box.width).toBeGreaterThanOrEqual(270);
  expect(box.width).toBeLessThanOrEqual(320);
  expect(box.scrolls).toBe(true);

  // Your rival: one compact pill, centred in the box with its label.
  const rival = await side.evaluate((el) => {
    const strip = el.querySelector(".pa-hp-rival")!.getBoundingClientRect();
    const label = el.querySelector(".pa-hp-rival-label")!.getBoundingClientRect();
    const pill = el.querySelector(".pa-hp-rival .pa-hp-h2h")!.getBoundingClientRect();
    return {
      pill: { width: pill.width, height: pill.height },
      centre: (label.left + pill.right) / 2 - (strip.left + strip.width / 2),
      beside: Math.abs(label.top + label.height / 2 - (pill.top + pill.height / 2)),
    };
  });
  await expect(side.locator(".pa-hp-rival .pa-hp-h2h")).toHaveText(
    /You\s*6 to 16\s*A former player/i,
  );
  expect(rival.pill.width).toBeLessThanOrEqual(420);
  expect(rival.pill.height).toBeLessThanOrEqual(64);
  expect(Math.abs(rival.centre)).toBeLessThanOrEqual(2);
  expect(rival.beside).toBeLessThanOrEqual(2);
  await page.screenshot({ path: "test-results/seen/hall-0149-records.png" });
  // The app scrolls on the Hall (the header with it), not the page.
  await page.locator(".pa-app").evaluate((app) => (app.scrollTop = 0));
  await page.screenshot({ path: "test-results/seen/hall-0149.png" });
});

test("a 12-letter name and its away line fit the players column, which grows with the screen", async ({
  browser,
}) => {
  // The guest takes a 12-letter name (DisplayNames.MAX) for the
  // run, and gets their own back afterwards. Two capitals and wide lower
  // case, like a real name; twelve capital Ms (about 8 px more than the
  // room at 1920) still end in "...", as before.
  const longName = "MightyWombat";
  await twoPlayers(browser, async (host, guest) => {
    const csrf = await csrfOf(guest);
    const me = (await (await guest.request.get("/api/auth/me")).json()) as {
      user: { displayName: string };
    };
    const rename = (displayName: string) =>
      guest.request.post("/api/auth/display-name", {
        headers: { "X-CSRF-Token": csrf },
        data: { displayName },
      });
    expect((await rename(longName)).ok()).toBe(true);
    try {
      const row = playerRow(host, longName);
      await expect(row).toBeVisible();
      const seen: Record<string, number> = {};
      // The players column stays 20vw (300 to 400 px), beside a
      // wider chat; it still grows with the screen.
      for (const [width, height, column] of [
        [1920, 1080, 384],
        [1920, 947, 384],
        [2560, 1440, 400],
      ] as const) {
        await host.setViewportSize({ width, height });
        const at = `${width}x${height}`;
        // The column really is the size this screen should give.
        const box = await players(host).boundingBox();
        expect(Math.abs(box!.width - column), `${at} column ${box!.width}`).toBeLessThanOrEqual(2);
        seen[at] = Math.round(box!.width);
        const fit = await row.evaluate((li) => {
          const name = li.querySelector(".pa-player-name") as HTMLElement;
          const where = li.querySelector(".pa-player-where > span") as HTMLElement;
          const room = (li.querySelector(".pa-player-text") as HTMLElement).clientWidth;
          const ctx = document.createElement("canvas").getContext("2d")!;
          const cs = getComputedStyle(where);
          ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
          return {
            nameCut: name.scrollWidth > name.clientWidth,
            room,
            // The owner's choice: a row with an Invite button keeps the short
            // form; its longest is this.
            away: Math.ceil(ctx.measureText("Away 59 min · in the lobby").width),
            whereCut: where.scrollWidth > where.clientWidth,
          };
        });
        expect(fit.nameCut, `${at}: the name is cut`).toBe(false);
        expect(fit.whereCut, `${at}: the away line is cut`).toBe(false);
        expect(
          fit.away,
          `${at}: the away line needs ${fit.away} of ${fit.room}`,
        ).toBeLessThanOrEqual(fit.room);
      }
      expect(seen["1920x1080"]).not.toBe(seen["2560x1440"]);
      await host.setViewportSize({ width: 1920, height: 1080 });
      await host.screenshot({ path: "test-results/seen/lobby-long-name-1920.png" });
    } finally {
      await rename(me.user.displayName);
    }
  });
});
