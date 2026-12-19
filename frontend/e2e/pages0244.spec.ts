// Spec 0244 — Canvas 45's pages, with real clicks and the keyboard.
//
// S1: each risky button asks first, in one look: "no" first with the
// keyboard on it, "yes" last, red or gold; Escape is "no". (What "yes" does
// is proved where the button is: auth, device-link, admin and lobby specs;
// Make admin here.)
// S3: a tab is named page first, and a role taken away while Admin is open
// lands in the Lobby. S5: the waiting line, after a reload. S6: the chosen
// one is softly gold. S7: the room's orange line keeps the box's margin.
// And at 1366x768, 1920x1080 and 2560x1440 no page is cut off or scrolls
// sideways.
//
// Stills go to PROXIC_E2E_STILLS when it is set. No real email address is in
// any of them: the test accounts' are @proxic.test, the others example.com.

import { test, expect, type Locator, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import { clearEverything, inviteIn, openRoom, yourRoom } from "./match-helpers";

test.describe.configure({ timeout: 240_000 });

const STILLS = process.env.PROXIC_E2E_STILLS;

async function still(target: Page | Locator, name: string): Promise<void> {
  if (!STILLS) return;
  mkdirSync(STILLS, { recursive: true });
  await target.screenshot({ path: join(STILLS, `${name}.png`) });
}

/** The panel under the title [title], as it is written on the page. */
const panelOf = (page: Page, title: string) =>
  page
    .locator("section")
    .filter({ has: page.getByText(title, { exact: true }) })
    .first();

async function csrf(page: Page): Promise<Record<string, string>> {
  const cookies = await page.context().cookies();
  return { "X-CSRF-Token": cookies.find((c) => c.name === "proxicarena_csrf")?.value ?? "" };
}

/**
 * Press [open] and read the question it asks: "no" first and focused, "yes"
 * last in its colour; Escape is "no" and gives the button the keyboard back;
 * asked again by the keyboard, "no" is Enter. Nothing was done.
 */
async function asks(
  page: Page,
  where: Locator,
  open: () => Promise<void>,
  words: { ask: string; no: string; yes: string; risky: boolean },
  name: string,
): Promise<void> {
  const question = where.locator(".pa-ask");
  await open();
  await expect(question.locator("strong")).toHaveText(words.ask);
  await expect(question.getByRole("button")).toHaveText([words.no, words.yes]);
  await expect(question.getByRole("button").first()).toBeFocused();
  await expect(question.getByRole("button").last()).toHaveClass(
    words.risky ? /pa-btn-danger/ : /pa-btn-main/,
  );
  await still(where, name);
  await page.keyboard.press("Tab");
  await expect(question.getByRole("button").last()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(question).toHaveCount(0);
  await open();
  await page.keyboard.press("Enter");
  await expect(question).toHaveCount(0);
}

test("S1: every risky button asks first, and no keeps everything", async ({ browser }) => {
  const pat = await (await browser.newContext()).newPage();
  const admin = await (await browser.newContext()).newPage();
  try {
    // Nothing is to be changed in this test: anything sent is counted.
    const sent: string[] = [];
    for (const page of [pat, admin])
      page.on("request", (r) => {
        if (r.method() !== "GET" && !r.url().includes("/auth/login")) sent.push(r.url());
      });
    await signInAs(pat, secondUser, secondPassword);
    // One linked computer, made up: linking is device-link.spec's.
    await pat.route("**/api/auth/devices", (route) =>
      route.fulfill({
        json: {
          devices: [
            {
              deviceId: "d1",
              name: "Living room PC",
              createdAt: "2026-11-02T18:00:00Z",
              lastUsedAt: "2026-12-16T18:00:00Z",
            },
          ],
        },
      }),
    );
    await pat.goto("/account");
    const devices = panelOf(pat, "Sign Out Everywhere");
    await asks(
      pat,
      devices,
      () => devices.getByRole("button", { name: "Sign out everywhere" }).click(),
      {
        ask: "Sign out everywhere?",
        no: "Stay signed in",
        yes: "Sign out everywhere",
        risky: true,
      },
      "s1-signout",
    );
    const computers = panelOf(pat, "Deck Builder Computers");
    await asks(
      pat,
      computers,
      () => computers.getByText("Remove", { exact: true }).click(),
      { ask: "Remove Living room PC?", no: "Keep it linked", yes: "Remove", risky: true },
      "s1-computer",
    );

    await signIn(admin);
    await admin.goto("/admin?tab=accounts");
    const row = admin
      .locator(".pa-admin-account")
      .filter({ has: admin.getByText("pat@proxic.test", { exact: true }) });
    const choose = (item: string) => async () => {
      await row.getByText("Manage").click();
      await row.locator(".pa-admin-menu").getByText(item, { exact: true }).click();
    };
    await asks(
      admin,
      row,
      choose("Make admin"),
      { ask: "Make Pat an administrator?", no: "Keep as player", yes: "Make admin", risky: true },
      "s1-make-admin",
    );
    await asks(
      admin,
      row,
      choose("Disable account"),
      { ask: "Disable Pat's account?", no: "Keep active", yes: "Disable account", risky: true },
      "s1-disable",
    );
    await asks(
      admin,
      row,
      choose("Sign out everywhere"),
      {
        ask: "Sign Pat out everywhere?",
        no: "Keep signed in",
        yes: "Sign out everywhere",
        risky: true,
      },
      "s1-admin-signout",
    );
    await admin.route("**/api/admin/email", (route) =>
      route.request().method() === "GET"
        ? route.fulfill({
            json: {
              host: "smtp.example.com",
              port: 587,
              security: "starttls",
              username: "arena@example.com",
              from: "Proxic Arena <arena@example.com>",
              passwordSaved: true,
              source: "ADMIN",
            },
          })
        : route.abort(),
    );
    await admin.goto("/admin?tab=email");
    const email = panelOf(admin, "Email Account");
    await asks(
      admin,
      email,
      () => email.getByRole("button", { name: "Remove these settings" }).click(),
      {
        ask: "Remove these email settings?",
        no: "Keep settings",
        yes: "Remove settings",
        risky: true,
      },
      "s1-email",
    );
    expect(sent, "a question answered no sends nothing").toEqual([]);
  } finally {
    await pat.context().close();
    await admin.context().close();
  }
});

test("S1 and S7: Close room asks only with somebody in it, and the orange line keeps the margin", async ({
  browser,
}) => {
  const host = await (await browser.newContext()).newPage();
  const guest = await (await browser.newContext()).newPage();
  let held = false;
  const hold = async (on: boolean) => {
    const answer = await host.request.post("/api/admin/update-waiting", {
      headers: await csrf(host),
      data: { on },
    });
    expect(answer.ok(), `the hold: ${answer.status()}`).toBe(true);
    held = on;
  };
  try {
    await signIn(host);
    await clearEverything(host);
    await signInAs(guest, secondUser, secondPassword);
    await clearEverything(guest);
    await host.goto("/play");
    await guest.goto("/play");

    // Alone in it: it closes at once, nobody loses anything.
    await openRoom(host, "Alone Here");
    await yourRoom(host).getByRole("button", { name: "Close room" }).click();
    await expect(yourRoom(host)).toHaveCount(0);

    await openRoom(host, "Kitchen Table");
    await inviteIn(host, guest, secondUser);
    await asks(
      host,
      yourRoom(host),
      () => yourRoom(host).getByRole("button", { name: "Close room" }).click(),
      { ask: "Close Kitchen Table?", no: "Keep it open", yes: "Close room", risky: true },
      "s1-room",
    );
    await expect(yourRoom(guest)).toBeVisible();
    // The guest's own way out is theirs: it is not asked about.
    await expect(yourRoom(guest).getByRole("button", { name: "Close room" })).toHaveCount(0);

    await hold(true);
    const line = yourRoom(guest).locator(".pa-room-warning");
    await expect(line).toBeVisible();
    await still(yourRoom(guest), "s7-room");
    const gaps = await line.evaluate((e) => {
      const box = e.closest(".pa-room-mine")!.getBoundingClientRect();
      const own = e.getBoundingClientRect();
      const other = e.parentElement!.querySelector(".pa-seat")!.getBoundingClientRect();
      return {
        left: own.left - box.left,
        right: box.right - own.right,
        otherLeft: other.left - box.left,
      };
    });
    expect(gaps.left).toBeGreaterThan(8);
    expect(gaps.right).toBeGreaterThan(8);
    expect(Math.abs(gaps.left - gaps.otherLeft), JSON.stringify(gaps)).toBeLessThanOrEqual(1);
  } finally {
    if (held) await hold(false);
    await clearEverything(host);
    await clearEverything(guest);
    await host.context().close();
    await guest.context().close();
  }
});

test("S3: Make admin asks; a role taken away while Admin is open lands in the Lobby", async ({
  browser,
}) => {
  const admin = await (await browser.newContext()).newPage();
  const pat = await (await browser.newContext()).newPage();
  await signIn(admin);
  const row = admin
    .locator(".pa-admin-account")
    .filter({ has: admin.getByText("pat@proxic.test", { exact: true }) });
  try {
    await admin.goto("/admin?tab=accounts");
    await row.getByText("Manage").click();
    await row.getByText("Make admin", { exact: true }).click();
    await row.locator(".pa-ask").getByRole("button", { name: "Make admin" }).click();
    await expect(row.getByText("Admin", { exact: true })).toBeVisible();

    await signInAs(pat, secondUser, secondPassword);
    await pat.goto("/admin?tab=server");
    await expect(pat.getByRole("heading", { name: "Server and Checks" })).toBeVisible();
    await expect(pat).toHaveTitle(/Admin - Proxic Arena$/);

    await row.getByText("Manage").click();
    await row.getByText("Make player", { exact: true }).click();
    await expect(row.getByText("Admin", { exact: true })).toHaveCount(0);
    // Admin reads the server by itself: its next read is refused, and nothing
    // of Admin stays. Nobody clicks anything on Pat's page.
    await expect(pat.locator(".pa-admin")).toHaveCount(0, { timeout: 60_000 });
    await expect(pat).toHaveURL(/\/(play|login.*)$/);
    await expect(pat.getByText(/for administrators/)).toHaveCount(0);
    await still(pat, "s3-role-taken-away");
  } finally {
    const found = (await (await admin.request.get("/api/admin/accounts")).json()) as {
      accounts: { userId: string; displayName: string; role: string }[];
    };
    const left = found.accounts.find((a) => a.displayName === secondUser);
    if (left?.role === "ADMIN") {
      await admin.request.put(`/api/admin/accounts/${left.userId}/role`, {
        headers: await csrf(admin),
        data: { role: "PLAYER" },
      });
    }
    await admin.context().close();
    await pat.context().close();
  }
});

test("S3: tabs are named page first", async ({ page }) => {
  await page.goto("/login");
  await expect(page).toHaveTitle("Sign In - Proxic Arena");
  await signIn(page);
  for (const [path, name] of [
    ["/play", "Lobby"],
    ["/decks", "Deck Depot"],
    ["/hall", "Hall of Champions"],
    ["/account", "Account"],
    ["/admin", "Admin"],
  ] as const) {
    await page.goto(path);
    await expect(page, path).toHaveTitle(new RegExp(`^(\\(\\d+\\) )?${name} - Proxic Arena$`));
  }
});

test("S5: an email change that waits has one line, after a reload too", async ({ page }) => {
  await signInAs(page, secondUser, secondPassword);
  const reply = (waiting: unknown) => ({ json: { email: "pat@example.com", waiting } });
  let waiting: unknown = {
    email: "pat.new@example.com",
    expiresAt: new Date(Date.now() + 20 * 3_600_000).toISOString(),
  };
  await page.route("**/api/auth/email", (route) => route.fulfill(reply(waiting)));
  await page.goto("/account");
  const panel = panelOf(page, "Email");
  const words =
    "Waiting for you to open the link we sent to pat.new@example.com. Until then, you sign in with your old email.";
  await expect(panel.getByText(words)).toBeVisible();
  await page.reload();
  await expect(panel.getByText(words)).toBeVisible();
  await still(panel, "s5-waiting");
  // The link was opened, or ran out: the server says no more of it.
  waiting = null;
  await page.reload();
  await expect(panel.getByText(/Password resets are sent here/)).toBeVisible();
  await expect(panel.getByText(/Waiting for you/)).toHaveCount(0);
});

test("S6: the chosen one is softly gold, one look on every page", async ({ page }) => {
  await signIn(page);
  const look = (e: Locator) =>
    e.evaluate((b) => {
      const s = getComputedStyle(b);
      return [s.backgroundColor, s.backgroundImage, s.borderTopColor, s.color].join(" | ");
    });
  const seen: Record<string, string> = {};
  await page.goto("/hall");
  const tab = page.locator(".pa-hp-tabs .pa-choice");
  await expect(tab.first()).toBeVisible();
  seen.hall = await look(tab.filter({ hasText: "Records" }));
  const other = await look(tab.filter({ hasText: "Rivalries" }));
  expect(other).not.toBe(seen.hall);
  await still(page.locator(".pa-hp-tabs"), "s6-hall");
  await page.locator(".pa-header").getByText("Report", { exact: true }).click();
  const report = page.locator(".pa-report");
  seen.report = await look(
    report.locator(".pa-report-tabs .pa-choice").filter({ hasText: "Report a problem" }),
  );
  await still(report, "s6-report");
  await page.keyboard.press("Escape");
  await page.goto("/admin?tab=accounts");
  await page.getByRole("button", { name: "+ Invite" }).first().click();
  const role = page.locator(".pa-admin-invite-role");
  await expect(role.locator(".pa-choice")).toHaveText(["Player", "Admin"]);
  seen.role = await look(role.locator(".pa-choice").filter({ hasText: "Player" }));
  await still(role, "s6-role");
  expect(new Set(Object.values(seen)).size, JSON.stringify(seen)).toBe(1);
});

test("every page at 1366x768, 1920x1080 and 2560x1440: nothing cut off, no sideways scroll", async ({
  page,
}) => {
  const PAGES: [string, string][] = [
    ["login", "/login"],
    ["lobby", "/play"],
    ["hall", "/hall"],
    ["decks", "/decks"],
    ["account", "/account"],
    ...[
      "accounts",
      "sign-ins",
      "computers",
      "rooms",
      "games",
      "records",
      "reports",
      "server",
      "email",
    ].map((tab) => [`admin-${tab}`, `/admin?tab=${tab}`] as [string, string]),
  ];
  const wrong: string[] = [];
  for (const [name, path] of PAGES) {
    if (name === "lobby") await signIn(page);
    for (const [width, height] of [
      [1920, 1080],
      [1366, 768],
      [2560, 1440],
    ] as const) {
      await page.setViewportSize({ width, height });
      if (width === 1920) {
        await page.goto(path);
        await expect(page.getByRole("heading").first()).toBeVisible();
        await page.waitForLoadState("networkidle").catch(() => undefined);
      }
      await page.evaluate(() => document.fonts.ready);
      // Words wider than their own button, tab, title or badge, and anything past the window's edge.
      const found = await page.evaluate(() => {
        const out: string[] = [];
        const root = document.documentElement;
        if (root.scrollWidth > root.clientWidth) out.push(`scrolls sideways`);
        for (const e of document.querySelectorAll<HTMLElement>(
          "button, a, h1, h2, h3, label, .pa-choice, [class*=badge], [class*=chip]",
        )) {
          const box = e.getBoundingClientRect();
          if (box.width < 2 || box.height < 2) continue;
          const s = getComputedStyle(e);
          if (s.visibility === "hidden" || s.textOverflow === "ellipsis") continue;
          if (s.display !== "inline" && e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0)
            out.push(`cut: ${e.className} "${e.textContent?.trim().slice(0, 40)}"`);
        }
        return out;
      });
      wrong.push(...found.map((w) => `${name} ${width}x${height}: ${w}`));
      await still(page, `look-${name}-${width}`);
    }
  }
  expect(wrong).toEqual([]);
});
