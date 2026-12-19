// The Admin page, through real clicks — PHASE_07 §7.67, §7.68,
// Amendment 9.
//
// §7.68 asks for two things in particular: a player cannot reach any
// admin route (proved against the API here as well as by the page),
// and the last-admin rule holds. The server suite proves both at the
// API; these prove a person sees and can use the page.
//
// RudeLeft is an administrator on the local and CI stacks; Pat is a
// player. Accounts this file creates are named per run and disabled
// again at the end, so a stack that keeps its data is not cluttered
// with live accounts.

import { test, expect, type Browser, type Page } from "@playwright/test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import {
  emailOf,
  noticeCard,
  secondPassword,
  secondUser,
  signIn,
  signInAs,
  testUser,
} from "./helpers";
import {
  clearEverything,
  csrfOf,
  matchPanel,
  openRoom,
  sharedDeck,
  startAMatch,
  whoseTurn,
} from "./match-helpers";

async function asAdmin(browser: Browser): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await signIn(page);
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Accounts" })).toBeVisible();
  return page;
}

const accountRow = (page: Page, name: string) =>
  page.getByRole("region", { name: "Accounts" }).getByRole("listitem").filter({ hasText: name });

/** Spec 0010: each account's actions sit behind one Manage button. */
const manage = (row: ReturnType<typeof accountRow>) =>
  row.getByRole("button", { name: /^Manage/ }).click();

/** Spec 0010: one list at a time; spec 0139: the sections down the left (still tabs). */
const openTab = (page: Page, name: string) =>
  page.getByRole("tab", { name: new RegExp(`^${name}`) }).click();

test("a player sees no Admin, and the API refuses them whatever they try", async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await signInAs(page, secondUser, secondPassword);
  try {
    await page.goto("/play");
    const pages = page.getByRole("navigation", { name: "Pages" });
    await expect(pages.getByRole("link", { name: "Lobby" })).toBeVisible();
    await expect(pages.getByRole("link", { name: "Admin" })).toHaveCount(0);

    // Typing the address: the Lobby, and nothing of Admin (spec 0244).
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/play$/);
    await expect(page.getByRole("heading", { name: "Accounts" })).toHaveCount(0);

    // Hiding is the courtesy; this is the protection (§7.62).
    const csrf = await csrfOf(page);
    const headers = { "X-CSRF-Token": csrf, "Content-Type": "application/json" };
    expect((await page.request.get("/api/admin/accounts")).status()).toBe(403);
    expect((await page.request.get("/api/admin/sign-ins")).status()).toBe(403);
    const create = await page.request.post("/api/admin/accounts", {
      headers,
      data: {
        email: "sneaky@proxic.test",
        displayName: "Sneaky",
        password: "a long enough password",
        role: "ADMIN",
      },
    });
    expect(create.status()).toBe(403);
  } finally {
    await context.close();
  }
});

test("an administrator invites someone, who makes their own account; then sends a reset and disables it", async ({
  browser,
}) => {
  const admin = await asAdmin(browser);
  const id = `e2e${Date.now() % 1_000_000_000}`;
  const shown = `T${id.slice(3)}`;
  // Spec 0154: the invited address is what they sign in with.
  const invited = `${id}@example.com`;
  const first = "a first password for the test";
  const player = await browser.newContext();
  const playerPage = await player.newPage();
  try {
    await expect(admin.getByRole("link", { name: "Admin" })).toBeVisible();

    // Spec 0014 — by invitation. No email account on this stack, so the
    // dialog hands over the link to send by hand.
    await admin.getByRole("button", { name: "+ Invite" }).click();
    const form = admin.getByRole("region", { name: "Invite someone" });
    await form.getByLabel("Their email address").fill(invited);
    // Spec 0154: the note never speaks of a username. (Its "They choose a
    // display name and password." shows only with an email account set up,
    // which this stack has not: email0154pages.test.tsx and the real-click
    // run read it.)
    await expect(form.locator(".pa-admin-invite-note")).toContainText("48 hours");
    await expect(form.locator(".pa-admin-invite-note")).not.toContainText(/username/i);
    await form.getByRole("button", { name: /Make the link|Send invitation/ }).click();
    const link = await admin.getByRole("textbox", { name: "The link to send" }).inputValue();
    expect(link).toMatch(/\/join#.{40,}$/);
    await admin.getByRole("button", { name: "Done" }).click();
    await expect(
      admin.getByRole("region", { name: "Invitations" }).getByText(invited),
    ).toBeVisible();

    // The person: the link, a display name and password, then the lobby.
    await playerPage.goto(link.replace(/^https?:\/\/[^/]+/, ""));
    await expect(playerPage.getByRole("heading", { name: "Create your account" })).toBeVisible();
    // Spec 0154: no Username box; the invited email, shown and not editable.
    await expect(playerPage.getByLabel("Username")).toHaveCount(0);
    await expect(playerPage.getByLabel("Email")).toHaveValue(invited);
    await expect(playerPage.getByLabel("Email")).not.toBeEditable();
    // Spec 0041: a display name is at most 12 characters.
    await playerPage.getByLabel("Display name").fill(shown);
    await playerPage.getByLabel("Password", { exact: true }).fill(first);
    await playerPage.getByLabel("Confirm password").fill(first);
    await playerPage.getByRole("button", { name: "Create account" }).click();
    await expect(playerPage).toHaveURL(/\/play$/);

    // Used once: the same link is dead now.
    const again = await browser.newContext();
    const stranger = await again.newPage();
    await stranger.goto(link.replace(/^https?:\/\/[^/]+/, ""));
    await expect(
      stranger.getByRole("heading", { name: "This invitation is no longer valid" }),
    ).toBeVisible();
    await again.close();

    await admin.reload();
    await expect(accountRow(admin, invited)).toContainText("Active");
    // Spec 0139 (F-0139-A, owner 2026-12-03): the accepted invitation has left
    // the list -- the person is in Accounts now; waiting and expired ones stay.
    await expect(admin.getByRole("region", { name: "Invitations" }).getByText(invited)).toHaveCount(
      0,
    );

    // Spec 0026: the invitation's address is the account's, and nobody
    // here can set a password -- Arena emails the player a link instead.
    const row = accountRow(admin, shown);
    await expect(row).toContainText(invited);
    await manage(row);
    await expect(row.getByRole("menuitem", { name: /Set a new password/ })).toHaveCount(0);
    await row.getByRole("menuitem", { name: `Send ${shown} a password reset` }).click();
    // No email account on this stack (or, while the Email tab test runs,
    // one nothing listens on): refused in words, and no link shown.
    await expect(
      admin
        .getByRole("alert")
        .filter({ hasText: /No email account is set up|The email didn't go/ }),
    ).toBeVisible({ timeout: 30_000 });
    expect(await admin.content()).not.toContain("/reset#");

    await manage(row);
    await row.getByRole("menuitem", { name: /Change .*'s email address/ }).click();
    await row.getByLabel(/Email address for/).fill(`${id}.new@example.com`);
    await row.getByRole("button", { name: "Save" }).click();
    await expect(
      admin.getByRole("status").filter({ hasText: "email address is saved" }),
    ).toBeVisible();
    await expect(row).toContainText(`${id}.new@example.com`);

    // The player sees it on the Account page and asks to change it there,
    // with no password asked (owner 2026-10-28). Spec 0154 decision 3: a
    // link goes to the new address first; with no email account on this
    // stack it cannot, so it is refused in words and nothing changes. (The
    // link itself: server tests, and the real-click run with test mail.)
    await playerPage.goto("/account");
    await expect(playerPage.getByText(`Email: ${id}.new@example.com`)).toBeVisible();
    const email = playerPage.getByRole("region", { name: "Email", exact: true });
    await expect(email.getByLabel("Email address", { exact: true })).toHaveValue(
      `${id}.new@example.com`,
    );
    await expect(email.getByLabel("Current password")).toHaveCount(0);
    await email.getByLabel("Email address", { exact: true }).fill(`${id}.mine@example.com`);
    await email.getByRole("button", { name: "Change email" }).click();
    await expect(email.getByRole("alert")).toContainText(/can't send email yet|didn't go/);
    await admin.reload();
    await expect(row).toContainText(`${id}.new@example.com`);
    await expect(row).not.toContainText(`${id}.mine@example.com`);

    // A reset link that doesn't work says so, the same for every bad link.
    await playerPage.goto("/reset#not-a-real-link");
    await expect(
      playerPage.getByRole("heading", { name: "This reset link no longer works" }),
    ).toBeVisible();

    // Disable: refused at sign-in from then on. A disabled account is
    // always listed, greyed, under its own "Disabled · N" label (spec 0139).
    await manage(row);
    await row.getByRole("menuitem", { name: /^Disable/ }).click();
    // Spec 0244: it asks first; the keyboard starts on "Keep active".
    await expect(row.getByRole("button", { name: "Keep active" })).toBeFocused();
    await row.getByRole("button", { name: "Disable account" }).click();
    await expect(admin.getByText(/^Disabled · \d+$/)).toBeVisible();
    await expect(row).toContainText("Disabled");
    expect((await playerPage.request.get("/api/rooms/current")).status()).toBe(401);
  } finally {
    await player.close();
    await admin.context().close();
  }
});

/**
 * Spec 0041 Amendment 3 (owner 2026-11-04, canvas A/A) — an administrator
 * renames a player from the Manage menu, in the email's small form; the
 * player, signed in elsewhere, is told once and their own name follows.
 */
test("an administrator renames a player, who is told once", async ({ browser }) => {
  const admin = await asAdmin(browser);
  const playerContext = await browser.newContext();
  const player = await playerContext.newPage();
  await signInAs(player, secondUser, secondPassword);
  const me = (await (await player.request.get("/api/auth/me")).json()) as {
    user: { userId: string; displayName: string };
  };
  const was = me.user.displayName;
  const to = `${was.slice(0, 8)} Two`.slice(0, 12);
  await player.goto("/play");
  try {
    const row = admin
      .getByRole("region", { name: "Accounts" })
      .getByRole("listitem")
      .filter({ has: admin.getByRole("button", { name: `Manage ${was}`, exact: true }) });
    await manage(row);
    await admin.screenshot({ path: "test-results/rename-manage-menu.png" });
    await row.getByRole("menuitem", { name: `Change ${was}'s display name` }).click();
    const field = row.getByLabel(`Display name for ${was}`);
    await expect(field).toHaveValue(was);
    // Required: blank cannot be saved (the box stops at 12 characters).
    await field.fill("   ");
    await expect(row.getByRole("button", { name: "Save" })).toBeDisabled();
    await field.fill(to);
    await expect(row.getByText("No one else may have it.", { exact: false })).toBeVisible();
    await admin.screenshot({ path: "test-results/rename-form.png" });
    await row.getByRole("button", { name: "Save" }).click();
    await expect(
      admin.getByRole("status").filter({ hasText: `${was} is now ${to}.` }),
    ).toBeVisible();
    await expect(admin.getByRole("button", { name: `Manage ${to}`, exact: true })).toBeVisible();

    // The player is told, once, and keeps signing in with their email.
    await expect(
      noticeCard(player, `An administrator changed your display name to ${to}.`),
    ).toBeVisible();
    await player.screenshot({ path: "test-results/rename-notice.png" });
    const after = (await (await player.request.get("/api/auth/me")).json()) as {
      user: { email: string; displayName: string };
    };
    expect(after.user.displayName).toBe(to);
    expect(after.user.email).toBe(emailOf(secondUser));
  } finally {
    // Put the name back, through the same route.
    const csrf = await csrfOf(admin);
    await admin.request.put(`/api/admin/accounts/${me.user.userId}/display-name`, {
      headers: { "X-CSRF-Token": csrf },
      data: { displayName: was },
    });
    await playerContext.close();
    await admin.context().close();
  }
});

test("the last administrator is not offered Disable or Make player", async ({ browser }) => {
  const admin = await asAdmin(browser);
  try {
    const accounts = (await (await admin.request.get("/api/admin/accounts")).json()) as {
      accounts: { email: string | null; role: string; status: string }[];
    };
    const activeAdmins = accounts.accounts.filter(
      (a) => a.role === "ADMIN" && a.status === "ACTIVE",
    );
    test.skip(activeAdmins.length !== 1, "this stack has more than one administrator");

    const row = accountRow(admin, testUser);
    await manage(row);
    await expect(
      // Spec 0115 (W3-011).
      row.getByRole("menuitem", {
        name: "The last administrator can't be made a player or switched off",
      }),
    ).toBeDisabled();
    await expect(row.getByRole("menuitem", { name: /^Disable/ })).toHaveCount(0);
    await expect(row.getByRole("menuitem", { name: /a player$/ })).toHaveCount(0);
  } finally {
    await admin.context().close();
  }
});

test("the server's health is on the title row, seen from every section", async ({ browser }) => {
  // Spec 0139: the health on the right of the title row (it was a pill on the
  // Server tab, spec 0020); a problem would also put a red dot on Server and
  // checks. Spec 0145 (11): three chips, Healthy, Version and Up.
  const admin = await asAdmin(browser);
  try {
    const head = admin.locator(".pa-page-head");
    const chips = head.locator(".pa-admin-health .pa-admin-chip");
    await expect(chips).toHaveText([
      "Healthy",
      /^Version \d+\.\d+\.\d+/,
      /^Up (\d+ |less than 1 minute$)/,
    ]);
    await expect(head.getByTestId("health-state")).toHaveClass(/pa-admin-chip-ok/);
    await expect(admin.getByRole("img", { name: "Server problem" })).toHaveCount(0);
    await openTab(admin, "Rooms");
    await expect(head.getByTestId("health-state")).toHaveText("Healthy");
  } finally {
    await admin.context().close();
  }
});

/**
 * Spec 0139 (F-0139-C, F-0139-D): the board-drawing check's code -- PixiJS --
 * is fetched only on "Run check". Every script fetched on opening Admin and
 * visiting each section is recorded; Run check then fetches scripts none of
 * those were, and reports Ready. Status's rows are in the section.
 */
test("Server and Checks: Status's rows, and Run check loads the board check only when pressed", async ({
  browser,
}) => {
  const context = await browser.newContext();
  const admin = await context.newPage();
  const scripts: string[] = [];
  admin.on("request", (request) => {
    if (request.resourceType() === "script") scripts.push(request.url());
  });
  try {
    await signIn(admin);
    await admin.goto("/admin");
    await expect(admin.getByRole("heading", { name: "Accounts" })).toBeVisible();
    for (const name of [
      "Sign-Ins",
      "Computers",
      "Rooms",
      "Games",
      "Belt and Records",
      "Reports",
      "Email Account",
      "Server and Checks",
    ]) {
      await openTab(admin, name);
      await expect(admin.getByRole("tabpanel")).not.toHaveAttribute("aria-busy", "true");
    }
    const server = admin.getByRole("region", { name: "Server and Checks" });
    for (const row of ["Version", "Server", "Database", "Live connection", "Rules engine"])
      await expect(
        server.locator(".pa-admin-check").filter({ hasText: row }).first(),
      ).toBeVisible();
    await expect(
      server.locator(".pa-admin-check").filter({ hasText: "Live connection" }),
    ).toContainText("Ready");
    const before = new Set(scripts);
    await server.getByRole("button", { name: "Run check" }).click();
    await expect(
      server.locator(".pa-admin-check").filter({ hasText: "Board drawing" }),
    ).toContainText("Ready", { timeout: 30_000 });
    const fetchedByTheCheck = scripts.filter((url) => !before.has(url));
    expect(fetchedByTheCheck.length, "Run check fetched its own code").toBeGreaterThan(0);
    // Hold new games, worded as review #13 asks.
    const hold = admin.getByRole("region", { name: "Before an Update" });
    await expect(hold.getByRole("switch", { name: "Hold new games" })).toBeVisible();
    await expect(hold).toContainText(
      "Running games finish; nobody can open a room or start a game",
    );
  } finally {
    await context.close();
  }
});

/**
 * Each column title against the first row under it: where the title's
 * words start and where the cell's content starts (its button or pill
 * when it has one, else its words). Returns the columns more than 2px
 * apart, and any title that wrapped onto a second line.
 */
async function misaligned(page: Page, head: string, row: string): Promise<string[]> {
  return page.evaluate(
    ([h, r]: [string, string]) => {
      const headEl = document.querySelector(h);
      const rowEl = document.querySelector(r);
      if (!headEl || !rowEl) return [];
      // A display:contents wrapper's children are the grid's cells.
      const cells = (el: Element): Element[] =>
        [...el.children].flatMap((c) =>
          getComputedStyle(c).display === "contents" ? cells(c) : [c],
        );
      // Spec 0139: a status word starts at its dot, a tag at its edge.
      const boxed = (el: Element) =>
        parseFloat(getComputedStyle(el).borderLeftWidth) > 0 ||
        el.matches("button, a, .pa-btn, .pa-status-word, .pa-tag");
      const start = (el: Element): number => {
        if (boxed(el)) return el.getBoundingClientRect().left;
        const box = [...el.querySelectorAll("*")].find(
          (d) => boxed(d) && d.getBoundingClientRect().width > 0,
        );
        const range = document.createRange();
        range.selectNodeContents(el);
        const lefts = [...range.getClientRects()].filter((x) => x.width > 0).map((x) => x.left);
        if (box) lefts.push(box.getBoundingClientRect().left);
        return lefts.length ? Math.min(...lefts) : NaN;
      };
      const titles = cells(headEl);
      const data = cells(rowEl);
      if (!titles[0]) return [];
      const lineHeight = parseFloat(getComputedStyle(titles[0]).lineHeight) || 20;
      return titles.flatMap((title, i) => {
        const name = (title.textContent ?? "").trim();
        const out: string[] = [];
        if (title.getBoundingClientRect().height > lineHeight * 1.5) out.push(`${name} wraps`);
        const cell = data[i];
        if (!cell || !cell.textContent?.trim()) return out;
        const gap = Math.round(start(cell) - start(title));
        if (Math.abs(gap) > 2) out.push(`${name} ${gap}px`);
        return out;
      });
    },
    [head, row] as [string, string],
  );
}

test("every Admin column title sits over its data", async ({ browser }) => {
  // Owner 2026-10-27: titles drifted from their data (Manage and
  // Download record sat right of theirs; "Last attempt" wrapped). A list
  // with no rows on this stack is skipped.
  const admin = await asAdmin(browser);
  try {
    const lists: [string, string, string][] = [
      ["Accounts", ".pa-admin-table-head", ".pa-admin-account-line"],
      [
        "Accounts",
        ".pa-admin-list-head.pa-admin-invite",
        ".pa-admin-invite:not(.pa-admin-list-head)",
      ],
      ["Rooms", ".pa-admin-list-head.pa-admin-room", ".pa-admin-room:not(.pa-admin-list-head)"],
      ["Games", ".pa-admin-list-head.pa-admin-record", ".pa-admin-record:not(.pa-admin-list-head)"],
      [
        "Sign-Ins",
        ".pa-admin-list-head.pa-admin-signin-line",
        ".pa-admin-signin-line:not(.pa-admin-list-head)",
      ],
    ];
    for (const [tab, head, row] of lists) {
      await openTab(admin, tab);
      // An empty list shows no titles (Rooms, when nobody has one open).
      const shown = await admin
        .locator(row)
        .first()
        .waitFor({ timeout: 5_000 })
        .then(
          () => true,
          () => false,
        );
      if (!shown) continue;
      expect(await misaligned(admin, head, row), `${tab} ${head}`).toEqual([]);
    }
  } finally {
    await admin.context().close();
  }
});

test("sign-in activity shows a failed attempt on a name that does not exist", async ({
  browser,
}) => {
  const stranger = await browser.newContext();
  const name = `nobody${Date.now() % 1_000_000}`;
  await stranger.request.post("/api/auth/login", {
    data: { email: `${name}@proxic.test`, password: "not a real password" },
  });
  await stranger.close();

  const admin = await asAdmin(browser);
  try {
    await openTab(admin, "Sign-Ins");
    const line = admin
      .getByRole("region", { name: "Sign-Ins" })
      .getByRole("listitem")
      .filter({ hasText: name });
    await expect(line).toContainText("Failed");
    // Spec 0139 (review #19): what was typed, in grey, only when no account matches.
    await expect(line).toContainText(`typed “${name}@proxic.test” · no such account`);
    // The password tried is never anywhere on the page.
    await expect(admin.getByText("not a real password")).toHaveCount(0);
  } finally {
    await admin.context().close();
  }
});

test("force close asks first, and the player in the room is told", async ({ browser }) => {
  const playerContext = await browser.newContext();
  const player = await playerContext.newPage();
  await signInAs(player, secondUser, secondPassword);
  await clearEverything(player);
  const admin = await asAdmin(browser);
  try {
    await player.goto("/play");
    await openRoom(player, "Admin Closes This");

    await admin.reload();
    await openTab(admin, "Rooms");
    const rooms = admin.getByRole("region", { name: "Rooms" });

    // Spec 0020 F-0020-B: every status fits its box, the longest included.
    const state = rooms
      .getByRole("listitem")
      .filter({ hasText: "Admin Closes This" })
      .locator(".pa-admin-room-state");
    await expect(state).toHaveText("Waiting for a player");
    const spills = await state.evaluate((box) => {
      const statuses = [
        "Waiting for a player",
        "Choosing decks",
        "Ready to start",
        "Starting…",
        "In a game",
      ];
      const original = box.textContent;
      const out = statuses.filter((text) => {
        box.textContent = text;
        return box.scrollWidth > box.clientWidth;
      });
      box.textContent = original;
      return out;
    });
    expect(spills).toEqual([]);

    await rooms.getByRole("button", { name: "Force close Admin Closes This" }).click();
    await expect(rooms.getByRole("alert")).toContainText("Close Admin Closes This?");
    await rooms.getByRole("button", { name: "Keep it open" }).click();
    await rooms.getByRole("button", { name: "Force close Admin Closes This" }).click();
    await rooms.getByRole("button", { name: "Close room" }).click();
    // Spec 0115 (F-0115-C, W3-009): the page's own sentence, really clicked.
    await expect(admin.getByRole("status").and(admin.locator(".pa-admin-message"))).toContainText(
      "Admin Closes This is closed. Both players were told an administrator closed it.",
    );
    await expect(admin.locator(".pa-admin-message")).not.toContainText("Done.");
    await admin.screenshot({ path: "test-results/seen/0115-force-closed.png" });

    await expect(noticeCard(player, "An administrator closed this room")).toBeVisible();
    await expect(player.getByRole("button", { name: "Open a room" })).toBeVisible();
  } finally {
    await clearEverything(player);
    await playerContext.close();
    await admin.context().close();
  }
});

const realExport = join(process.cwd(), "..", "Test Deck", "Basic_Mono_Red_65_Card_Deck.zip");
const ciFixture = join(process.cwd(), "..", "Test Deck", "ci-deck.zip");

test("force closing a room mid-game ends the game with no winner, for both players", async ({
  browser,
}) => {
  // The riskiest path: the worker is stopped, the match recorded
  // TERMINATED (§6.153: nobody wins), the room given back and then
  // closed, and both players told -- in that order.
  test.setTimeout(900_000);
  const pkg = existsSync(realExport) ? realExport : existsSync(ciFixture) ? ciFixture : null;
  test.skip(!pkg, "no deck package available");

  const hostContext = await browser.newContext();
  const host = await hostContext.newPage();
  await signIn(host);
  await clearEverything(host);
  const guestContext = await browser.newContext();
  const guest = await guestContext.newPage();
  await signInAs(guest, secondUser, secondPassword);
  await clearEverything(guest);
  const admin = await asAdmin(browser);

  try {
    const deckName = await sharedDeck(host, guest, pkg!);
    await startAMatch(host, guest, deckName);
    const matchId = (
      (await (await host.request.get("/api/matches/current")).json()) as {
        match: { matchId: string };
      }
    ).match.matchId;

    await admin.reload();
    await openTab(admin, "Rooms");
    const rooms = admin.getByRole("region", { name: "Rooms" });
    const row = rooms.getByRole("listitem").filter({ hasText: "In a game" });
    await row.getByRole("button", { name: /^Force close/ }).click();
    await expect(row.getByRole("alert")).toContainText(
      "The game ends with no winner, and both players are sent back to the lobby.",
    );
    await row.getByRole("button", { name: "Close room" }).click();
    // Spec 0115 (W3-009, W3-017): the page's sentence, the game said.
    await expect(admin.getByRole("status").and(admin.locator(".pa-admin-message"))).toContainText(
      "is closed. The game in it ended with no winner. Both players were told an administrator closed it.",
    );

    for (const page of [host, guest]) {
      await expect(noticeCard(page, "An administrator closed this room")).toBeVisible();
      await expect(matchPanel(page)).toHaveCount(0);
      const current = (await (await page.request.get("/api/matches/current")).json()) as {
        match: unknown;
      };
      expect(current.match).toBeNull();
    }
    // Recorded as ended, and with no winner.
    const ended = (await (await host.request.get(`/api/matches/${matchId}`)).json()) as {
      match?: { status: string; outcome?: { winningSeat?: number } | null };
    };
    if (ended.match) {
      expect(ended.match.status).toBe("TERMINATED");
      expect(ended.match.outcome?.winningSeat ?? null).toBeNull();
    }
  } finally {
    await clearEverything(host);
    await clearEverything(guest);
    await hostContext.close();
    await guestContext.close();
    await admin.context().close();
  }
});

/**
 * Spec 0115 (F-0115-C, TEST-012) -- a real game, really conceded, then the
 * Games tab really opened: the result reads "won on turn" by name, and the
 * line holds no code word ("Seat 2", an enum).
 */
test("spec 0115: a finished game reads who won on which turn on the Games tab", async ({
  browser,
}) => {
  test.setTimeout(900_000);
  const pkg = existsSync(realExport) ? realExport : existsSync(ciFixture) ? ciFixture : null;
  test.skip(!pkg, "no deck package available");

  const hostContext = await browser.newContext();
  const host = await hostContext.newPage();
  await signIn(host);
  await clearEverything(host);
  const guestContext = await browser.newContext();
  const guest = await guestContext.newPage();
  await signInAs(guest, secondUser, secondPassword);
  await clearEverything(guest);
  const admin = await asAdmin(browser);
  try {
    const deckName = await sharedDeck(host, guest, pkg!);
    await startAMatch(host, guest, deckName);
    await whoseTurn(host, guest);
    const matchId = (
      (await (await host.request.get("/api/matches/current")).json()) as {
        match: { matchId: string };
      }
    ).match.matchId;

    // The host concedes: a real finish, by Forge.
    const menu = matchPanel(host);
    await menu.getByRole("button", { name: "Game menu" }).click();
    await menu.getByRole("button", { name: "Concede" }).click();
    await menu
      .getByRole("dialog", { name: "Concede this game?" })
      .getByRole("button", { name: "Concede", exact: true })
      .click();
    await expect(matchPanel(guest).getByText(/You won\.$/)).toBeVisible({ timeout: 60_000 });

    await admin.reload();
    await openTab(admin, "Games");
    const records = admin.getByRole("region", { name: "Games" });
    // Newest first: this game's row, found by its record's address.
    const line = records
      .locator(".pa-admin-record")
      .filter({ has: admin.locator(`a[href*="${matchId}"]`) });
    // Spec 0139 (F-0139-E, review #14): the concession in the result, the
    // turns in the Lasted column.
    await expect(line.locator(".pa-admin-outcome")).toHaveText(
      new RegExp(`^${secondUser} won · ${testUser} conceded$`),
      { timeout: 30_000 },
    );
    await expect(line).toContainText(/\d+ turns? · (\d+ min|less than 1 minute)/);
    await expect(line).not.toContainText(/Seat \d|[A-Z]{3,}_[A-Z]+/);
    await admin.screenshot({ path: "test-results/seen/0115-game-records.png" });
  } finally {
    await clearEverything(host);
    await clearEverything(guest);
    await hostContext.close();
    await guestContext.close();
    await admin.context().close();
  }
});

test("the Email account tab saves the account, never shows the password, and a test says why it failed", async ({
  browser,
}) => {
  // Spec 0014 amendment 1. An address nothing listens on, so the test
  // email fails at once, in words.
  const admin = await asAdmin(browser);
  const secret = `e2e-app-password-${Date.now()}`;
  try {
    await admin.goto("/admin?tab=email");
    const tab = admin.getByRole("region", { name: "Email Account" });
    await tab.getByLabel("Email server").fill("127.0.0.1");
    await tab.getByLabel("Port").fill("1");
    await tab.getByLabel("Username").fill("me@example.com");
    await tab.getByLabel("Password").fill(secret);
    await tab.getByLabel("From").fill("Proxic Arena <me@example.com>");
    await tab.getByRole("button", { name: "Save" }).click();
    await expect(tab.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
    await expect(tab.getByLabel("Password")).toHaveValue("");
    await expect(tab.getByLabel("Password")).toHaveAttribute("placeholder", /A password is saved/);
    expect(await admin.content()).not.toContain(secret);

    await tab.getByLabel("Send a test email to").fill("me@example.com");
    await tab.getByRole("button", { name: "Send test" }).click();
    const refused = tab.getByRole("alert").filter({ hasText: "Couldn't reach the email server" });
    await expect(refused).toBeVisible({
      timeout: 30_000,
    });
    // Spec 0115 (F-0115-C, W3-024): words only, never an exception's class name.
    await expect(refused).not.toContainText(/Exception|\(\w+\)/);
    await admin.screenshot({ path: "test-results/seen/0115-email-refused.png" });

    // Spec 0244: it asks first.
    await tab.getByRole("button", { name: "Remove these settings" }).click();
    await tab.getByRole("button", { name: "Keep settings" }).click();
    await expect(tab.getByLabel("Email server")).toHaveValue("127.0.0.1");
    await tab.getByRole("button", { name: "Remove these settings" }).click();
    await tab.getByRole("button", { name: "Remove settings", exact: true }).click();
    await expect(tab).toContainText("Not set up");
  } finally {
    await admin.context().close();
  }
});
