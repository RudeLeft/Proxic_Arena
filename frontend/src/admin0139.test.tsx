// @vitest-environment jsdom

// Spec 0139 -- Admin: the sections down the side, Status folded in, accepted
// invitations gone, games and sign-ins in plainer words. The page is drawn
// from what the Admin API answers (as wording0115pages.test.tsx does); the
// plain functions are tested beside it.

import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthState } from "./auth";
import { EMPTY_LOBBY, type LobbyState } from "./lobby";
import { forgetKept } from "./kept";
import {
  SAFE_TO_UPDATE,
  gameResult,
  lastedText,
  signInsByPerson,
  upText,
  type AdminMatch,
  type Invite,
} from "./admin";
import { shownInvites } from "./AdminInvites";
import { adminOpening } from "./earlyPages";

const held: { auth: AuthState; lobby: LobbyState } = vi.hoisted(() => ({
  auth: { status: "loading" },
  lobby: {} as LobbyState,
}));

vi.mock("./AuthContext", () => ({
  useAuth: () => ({
    state: held.auth,
    signIn: () => Promise.resolve(null),
    signOut: () => Promise.resolve(),
    signOutEverywhere: () => Promise.resolve(0),
    sessionExpired: () => {},
    setUser: () => {},
  }),
  RequireAuth: ({ children }: { children: unknown }) => children,
}));
vi.mock("./shell/LobbyConnection", () => ({
  useLobbyConnection: () => ({ lobby: held.lobby, setLobby: () => {}, send: () => {} }),
}));

import AdminPage from "./AdminPage";

/** A panel, found by its title. */
const panel = (title: string) =>
  screen.getByRole("heading", { name: title }).closest("section") as HTMLElement;
/** An account's Manage button, on that account's line. */
const manage = (who: string) =>
  within(screen.getByText(who).closest(".pa-admin-account-line") as HTMLElement).getByRole(
    "button",
    { name: "Manage ▾" },
  );
/** A Manage menu item, by its words. */
const menuItem = (words: string) => screen.getByText(words).closest("button")!;

const NOW = Date.now();
const ago = (ms: number) => new Date(NOW - ms).toISOString();
const me = { userId: "u-me", displayName: "RudeLeft", role: "ADMIN" };

const json = (body: unknown, status = 200) =>
  Promise.resolve(
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }),
  );

const match = (over: Partial<AdminMatch>): AdminMatch => ({
  matchId: "m",
  status: "ENDED",
  createdAt: ago(20 * 60_000),
  endedAt: ago(2 * 60_000),
  players: "Ash vs Cole",
  recordBytes: 1200,
  ending: null,
  ...over,
});

const invite = (over: Partial<Invite>): Invite => ({
  inviteId: "i",
  email: "finn@example.com",
  role: "PLAYER",
  invitedBy: "RudeLeft",
  createdAt: ago(60_000),
  expiresAt: new Date(NOW + 46 * 3_600_000).toISOString(),
  state: "WAITING",
  ...over,
});

const account = (over: Record<string, unknown>) => ({
  userId: "u-x",
  displayName: "X",
  role: "PLAYER",
  status: "ACTIVE",
  sessions: 2,
  lastSignInAt: null,
  lastAdmin: false,
  email: "someone@example.com",
  computers: 0,
  ...over,
});

const OVERVIEW = {
  accounts: 2,
  disabled: 1,
  rooms: 0,
  playing: 0,
  games: 3,
  gamesToday: 3,
  didNotStart: 1,
  signInNames: 9,
  signedInToday: 4,
  failedToday: 1,
  reports: 0,
  newReports: 0,
  computers: 0,
  keepDays: 30,
  gamesStarted: 2,
  invitesWaiting: 1,
  server: {
    version: "1.80.0 (a969f1e5405f)",
    database: "PostgreSQL 18.7",
    forgeWorker: "ok",
    gamesRunning: 0,
    uptimeSeconds: 3 * 86_400 + 60,
    // Spec 0161's line, as a 1.89 server sends it: since spec 0165 not shown.
    pictures: { state: "DONE", done: 0, total: 0 },
  },
};

const asked: string[] = [];
const ROUTES: Record<string, () => Promise<Response>> = {
  "/api/admin/accounts": () =>
    json({
      accounts: [
        account({ userId: "u-me", displayName: "RudeLeft", role: "ADMIN" }),
        account({ userId: "u-pat", displayName: "Pat" }),
        account({
          userId: "u-old",
          displayName: "Old Test",
          status: "DISABLED",
        }),
      ],
    }),
  "/api/admin/invites": () =>
    json({
      emailReady: false,
      invites: [
        invite({ inviteId: "a", email: "finn@example.com" }),
        invite({ inviteId: "b", email: "eli@example.com", state: "EXPIRED" }),
        invite({ inviteId: "c", email: "joined@example.com", state: "JOINED", joinedAs: "Jo" }),
        invite({ inviteId: "d", email: "gone@example.com", state: "CANCELLED" }),
      ],
    }),
  "/api/admin/matches": () =>
    json({
      matches: [
        match({ matchId: "m1", ending: "Ash won on turn 9 · Cole conceded", turns: 9 }),
        match({ matchId: "m2", ending: "Draw on turn 15", turns: 15, players: "Dana vs Bree" }),
        match({
          matchId: "m3",
          status: "FAILED_STARTUP",
          endedAt: null,
          ending: "Did not start: DECK_UNAVAILABLE",
          players: "Never vs Started",
        }),
      ],
      keepDays: 30,
    }),
  "/api/admin/sign-ins": () =>
    json({
      events: [
        {
          at: ago(60_000),
          kind: "SIGNED_IN",
          email: "pat@example.com",
          known: true,
          address: "10.0.0.2",
          displayName: "Pat",
        },
        { at: ago(90_000), kind: "FAILED", email: "patt", known: false, address: "10.0.0.3" },
      ],
    }),
  "/api/version": () =>
    json({
      proxicVersion: "1.80.0",
      protocolVersion: 1,
      buildId: "a969f1e5405f",
      javaVersion: "25.0.5.1",
    }),
  "/api/system/status": () => json({ server: "ok", database: "ok", forgeRuntime: "ok" }),
  "/api/admin/update-waiting": () =>
    json({ on: false, games: [], rooms: [], safe: true, releaseCheck: true }),
};

const page = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AdminPage />
    </MemoryRouter>,
  );

const settle = () =>
  act(async () => {
    for (let i = 0; i < 10; i++) await Promise.resolve();
  });

beforeEach(() => {
  forgetKept();
  asked.length = 0;
  held.auth = { status: "authenticated", user: me };
  held.lobby = EMPTY_LOBBY;
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) => {
      asked.push(url);
      if (url.startsWith("/api/admin/overview")) return json(OVERVIEW);
      return (ROUTES[url] ?? (() => json({ detail: "no" }, 404)))();
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

describe("spec 0139: the words", () => {
  it("an accepted (or cancelled) invitation leaves the list; waiting and expired stay (F-0139-A)", () => {
    const shown = shownInvites([
      invite({ inviteId: "a" }),
      invite({ inviteId: "b", state: "EXPIRED" }),
      invite({ inviteId: "c", state: "JOINED" }),
      invite({ inviteId: "d", state: "CANCELLED" }),
    ]);
    expect(shown.map((i) => i.inviteId)).toEqual(["a", "b"]);
  });

  it("a game's result: who won and a concession, the turn moved to Lasted (F-0139-E)", () => {
    const won = match({ ending: "Ash won on turn 12 · Cole conceded", turns: 12 });
    expect(gameResult(won).text).toBe("Ash won · Cole conceded");
    expect(gameResult(match({ ending: "Draw on turn 15" })).text).toBe("Draw");
    expect(gameResult(match({ ending: null })).text).toBe("Finished");
    expect(
      gameResult(match({ status: "FAILED_RUNTIME", ending: "Stopped: WORKER_STOPPED" })).text,
    ).toBe("Stopped · the rules engine stopped");
    expect(
      lastedText(match({ turns: 12, createdAt: ago(20 * 60_000), endedAt: ago(2 * 60_000) })),
    ).toBe("12 turns · 18 min");
    expect(lastedText(match({ turns: 1, createdAt: ago(30_000), endedAt: ago(0) }))).toBe(
      "1 turn · less than 1 minute",
    );
    // Spec 0262 (B-09): the game's time words, never "1 h 05 min".
    expect(lastedText(match({ turns: null, createdAt: ago(65 * 60_000), endedAt: ago(0) }))).toBe(
      "1 hour 5 min",
    );
    expect(lastedText(match({ turns: 3, createdAt: ago(125 * 60_000), endedAt: ago(0) }))).toBe(
      "3 turns · 2 hours 5 min",
    );
    expect(lastedText(match({ turns: 3, createdAt: ago(120 * 60_000), endedAt: ago(0) }))).toBe(
      "3 turns · 2 hours",
    );
    expect(lastedText(match({ turns: null, endedAt: null }))).toBe("");
  });

  it("the health line's uptime", () => {
    expect(upText(3 * 86_400 + 5)).toBe("up 3 days");
    expect(upText(86_400)).toBe("up 1 day");
    expect(upText(5 * 3_600)).toBe("up 5 hours");
    expect(upText(12 * 60)).toBe("up 12 min");
  });

  it("sign-ins carry the account's own name (review #19)", () => {
    const people = signInsByPerson([
      {
        at: ago(0),
        kind: "SIGNED_IN",
        email: "pat@example.com",
        known: true,
        address: null,
        displayName: "Pat",
      },
      { at: ago(1), kind: "FAILED", email: "patt", known: false, address: null },
    ]);
    expect(people.map((p) => [p.email, p.displayName])).toEqual([
      ["patt", null],
      ["pat@example.com", "Pat"],
    ]);
  });

  it("Hold new games says Safe to update first (review #13)", () => {
    expect(SAFE_TO_UPDATE.startsWith("Safe to update")).toBe(true);
  });
});

describe("spec 0139: the page", () => {
  it("the title row says the health; the sections are down the left in four groups", async () => {
    page("/admin");
    await settle();
    expect(screen.getByRole("heading", { level: 1, name: "Admin" })).toBeTruthy();
    // Spec 0145 (11): three chips, the state (green), the version and the time up.
    const health = document.querySelector(".pa-admin-health")!;
    expect([...health.querySelectorAll(".pa-admin-chip")].map((c) => c.textContent)).toEqual([
      "Healthy",
      "Version 1.80.0",
      "Up 3 days",
    ]);
    expect(screen.getByTestId("health-state").className).toBe("pa-admin-chip pa-admin-chip-ok");
    const nav = screen.getByRole("navigation");
    expect(nav.querySelectorAll(".pa-admin-side-tabs")).toHaveLength(4);
    const tabs = within(nav)
      .getAllByRole("button")
      .map((t) => t.querySelector(".pa-admin-tab-name")?.textContent);
    expect(tabs).toEqual([
      "Accounts",
      "Sign-Ins",
      "Computers",
      "Rooms",
      "Games",
      "Belt and Records",
      "Reports",
      "Server and Checks",
      // Spec 0268 (Canvas 73 q1 A): between Server and Checks and Email Account.
      "Cards and Pictures",
      "Email Account",
    ]);
    expect(within(nav).getByRole("button", { name: /^Accounts/ }).textContent).toContain(
      "1 invite waiting",
    );
    expect(within(nav).getByRole("button", { name: /^Sign-Ins/ }).textContent).toContain("9 names");
    // The tiles in plainer words.
    expect(screen.getByText("and 1 that never started")).toBeTruthy();
  });

  it("accounts: tags and status words; disabled always listed; Find a player filters", async () => {
    page("/admin");
    await settle();
    const accounts = panel("Accounts");
    expect(within(accounts).getByText("Disabled · 1")).toBeTruthy();
    expect(within(accounts).getByText("Old Test")).toBeTruthy();
    expect(accounts.querySelectorAll(".pa-tag").length).toBe(3);
    expect(accounts.querySelectorAll(".pa-status-word").length).toBe(3);
    fireEvent.change(within(accounts).getByPlaceholderText("Find a player…"), {
      target: { value: "pat" },
    });
    expect(within(accounts).queryByText("Old Test")).toBeNull();
    expect(within(accounts).getByText("Pat")).toBeTruthy();
  });

  it("invitations: an accepted one is not shown (F-0139-A)", async () => {
    page("/admin");
    await settle();
    const invites = panel("Invitations");
    expect(within(invites).getByText("finn@example.com")).toBeTruthy();
    expect(within(invites).getByText("eli@example.com")).toBeTruthy();
    expect(within(invites).queryByText("joined@example.com")).toBeNull();
    expect(within(invites).queryByText("gone@example.com")).toBeNull();
  });

  it("games: never-started hidden by default, shown with no second read; Lasted; a concession (F-0139-E)", async () => {
    page("/admin?tab=games");
    await settle();
    const games = panel("Games");
    expect(within(games).getByText("Ash won · Cole conceded")).toBeTruthy();
    expect(within(games).getByText("9 turns · 18 min")).toBeTruthy();
    expect(within(games).queryByText("Never vs Started")).toBeNull();
    const reads = asked.filter((a) => a === "/api/admin/matches").length;
    const toggle = within(games).getByRole("checkbox", { name: "Hide games that never started" });
    expect((toggle as HTMLInputElement).checked).toBe(true);
    fireEvent.click(toggle);
    expect(within(games).getByText("Never vs Started")).toBeTruthy();
    expect(asked.filter((a) => a === "/api/admin/matches").length).toBe(reads);
  });

  it("sign-ins: the account's name; what was typed only when no account matches (F-0139-E)", async () => {
    page("/admin?tab=sign-ins");
    await settle();
    const signIns = panel("Sign-Ins");
    expect(within(signIns).getByText("Pat")).toBeTruthy();
    expect(signIns.textContent).toContain("typed “patt” · no such account");
    expect(signIns.textContent).not.toContain("typed “pat”");
  });

  it("server and checks: Status's rows, read once, and no Board drawing row", async () => {
    page("/admin?tab=server");
    await settle();
    const server = panel("Server and Checks");
    expect(server.textContent).toContain("1.80.0 · build a969f1e");
    expect(server.textContent).toContain("PostgreSQL 18.7");
    expect(server.textContent).toContain("Java 25.0.5.1");
    expect(server.textContent).toContain("Lobby and games");
    // Spec 0165: spec 0161's Card pictures line is gone (its one-time job
    // is), even when the server still sends its field.
    expect(server.textContent).not.toContain("Card pictures");
    expect(server.textContent).not.toContain("WebP");
    expect(asked.filter((a) => a === "/api/version")).toHaveLength(1);
    expect(asked.filter((a) => a === "/api/system/status")).toHaveLength(1);
    expect(server.textContent).not.toContain("Board drawing");
    expect(within(server).queryByRole("button", { name: "Run check" })).toBeNull();
    const hold = panel("Before an Update");
    expect(within(hold).getByText("Hold new games")).toBeTruthy();
    expect(within(hold).getByRole("checkbox")).toBeTruthy();
    expect(hold.textContent).toContain(SAFE_TO_UPDATE);
    expect(hold.textContent).not.toMatch(/Update waiting|Switch on before updating/);
  });

  it("the section's early reads follow the open section only (P11-E7)", () => {
    expect(adminOpening("?tab=server")).toContain("/api/version");
    expect(adminOpening("")).not.toContain("/api/version");
  });
});

describe("spec 0145: Admin's accounts and health", () => {
  const withAccounts = (accounts: unknown[]) => {
    const was = ROUTES["/api/admin/accounts"]!;
    ROUTES["/api/admin/accounts"] = () => json({ accounts });
    return () => (ROUTES["/api/admin/accounts"] = was);
  };

  it("(9) Sessions and Computers are their own columns, a grey 0 when none", async () => {
    const restore = withAccounts([
      account({ userId: "u-me", displayName: "RudeLeft", role: "ADMIN" }),
      account({ userId: "u-pat", displayName: "Pat", sessions: 1, computers: 2 }),
    ]);
    try {
      page("/admin");
      await settle();
      const accounts = panel("Accounts");
      const head = accounts.querySelector(".pa-admin-table-head")!;
      expect([...head.children].map((c) => c.textContent)).toEqual([
        "Player",
        "Role",
        "Status",
        "Last seen",
        "Sessions",
        "Computers",
        "Actions",
      ]);
      const cells = (who: string) => {
        const line = within(accounts).getByText(who).closest(".pa-admin-account-line")!;
        return [...line.querySelectorAll(".pa-admin-account-facts > .pa-admin-account-meta")]
          .slice(1)
          .map((c) => c.querySelector(".pa-number")!);
      };
      const [patSessions, patComputers] = cells("Pat");
      expect(patSessions!.textContent).toBe("1");
      expect(patComputers!.textContent).toBe("2");
      expect(patComputers!.className).not.toContain("pa-admin-zero");
      const [, mine] = cells("RudeLeft");
      expect(mine!.textContent).toBe("0");
      expect(mine!.className).toContain("pa-admin-zero");
      // The words left the Sessions cell.
      expect(within(accounts).queryByText(/^\d+ computers?$/)).toBeNull();
    } finally {
      restore();
    }
  });

  it("(10) the Manage menu: Profile, Sign-in and Role, with icons and no dots", async () => {
    const restore = withAccounts([
      account({ userId: "u-me", displayName: "RudeLeft", role: "ADMIN" }),
      account({ userId: "u-pat", displayName: "Pat", computers: 3 }),
    ]);
    try {
      page("/admin");
      await settle();
      fireEvent.click(manage("Pat"));
      const menu = document.querySelector<HTMLElement>(".pa-admin-menu")!;
      const groups = [...menu.querySelectorAll<HTMLElement>(".pa-admin-menu-set")];
      expect(groups.map((g) => g.querySelector(".pa-admin-menu-group")!.textContent)).toEqual([
        "Profile",
        "Sign-in",
        "Role",
      ]);
      const items = groups.map((g) =>
        within(g)
          .getAllByRole("button")
          .map((b) => b.querySelector(".pa-admin-menu-text")!.textContent),
      );
      expect(items).toEqual([
        ["Change display name", "Change email address"],
        ["Send password reset", "Linked computers", "Sign out everywhere"],
        ["Make admin", "Disable account"],
      ]);
      expect(menu.textContent).not.toContain("…");
      for (const item of within(menu).getAllByRole("button")) {
        expect(item.querySelector("svg.pa-admin-menu-icon")).toBeTruthy();
      }
      const hints = [...menu.querySelectorAll(".pa-admin-menu-hint")].map((h) => h.textContent);
      expect(hints).toEqual(["Email", "3"]);
      // Disable account in red; the same action as before (its name unchanged).
      expect(menuItem("Disable account").className).toBe("pa-admin-menu-item pa-admin-menu-warn");
    } finally {
      restore();
    }
  });

  it("(10) a disabled player is offered Enable", async () => {
    page("/admin");
    await settle();
    fireEvent.click(manage("Old Test"));
    const enable = menuItem("Enable");
    expect(enable.className).toBe("pa-admin-menu-item");
  });

  it("(11) not healthy: the same words, amber while the rules engine is not checked, else red", async () => {
    const health = async (server: Record<string, unknown>) => {
      vi.stubGlobal(
        "fetch",
        vi.fn((url: string) => {
          if (url.startsWith("/api/admin/overview"))
            return json({ ...OVERVIEW, server: { ...OVERVIEW.server, ...server } });
          return (ROUTES[url] ?? (() => json({ detail: "no" }, 404)))();
        }),
      );
      forgetKept();
      const view = page("/admin");
      await settle();
      const state = screen.getByTestId("health-state");
      const found = [state.textContent, state.className];
      view.unmount();
      return found;
    };
    expect(await health({ forgeWorker: "unprobed" })).toEqual([
      "Rules engine: Not checked",
      "pa-admin-chip pa-admin-chip-warn",
    ]);
    expect(await health({ forgeWorker: "missing" })).toEqual([
      "Rules engine: Missing",
      "pa-admin-chip pa-admin-chip-bad",
    ]);
    expect(await health({ database: "unreachable" })).toEqual([
      "Database problem",
      "pa-admin-chip pa-admin-chip-bad",
    ]);
  });
});
