// @vitest-environment jsdom

// Spec 0115 (F-0115-A) -- the Admin page's words as the owner reads them on
// the page (docs/features/wording/0115-wording-table.md): the page is
// rendered from what the Admin API answers and the words are read off it.
// The plain functions are in wording0115.test.ts.

import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthState } from "../account/auth";
import { EMPTY_LOBBY, type LobbyState } from "../lobby/state";
import { forgetKept } from "../early/kept";

const held: { auth: AuthState; lobby: LobbyState; setLobby: () => void; send: () => void } =
  vi.hoisted(() => ({
    auth: { status: "loading" },
    lobby: {} as LobbyState,
    setLobby: () => {},
    send: () => {},
  }));

vi.mock("../account/AuthContext", () => ({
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
vi.mock("../shell/LobbyConnection", () => ({
  useLobbyConnection: () => ({ lobby: held.lobby, setLobby: held.setLobby, send: held.send }),
}));

import AdminPage from "../admin/AdminPage";

const NOW = Date.now();
const me = { userId: "u-me", displayName: "RudeLeft", role: "ADMIN" };

const json = (body: unknown, status = 200) =>
  Promise.resolve(
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }),
  );

const account = (over: Record<string, unknown>) => ({
  userId: "u-x",
  displayName: "X",
  role: "PLAYER",
  status: "ACTIVE",
  sessions: 2,
  lastSignInAt: null,
  lastAdmin: false,
  email: "x@example.com",
  ...over,
});

const ROUTES: Record<string, () => Promise<Response>> = {
  "/api/admin/accounts": () =>
    json({
      accounts: [
        account({
          userId: "u-me",
          displayName: "RudeLeft",
          role: "ADMIN",
          lastAdmin: true,
        }),
        account({ userId: "u-pat", displayName: "Pat" }),
      ],
    }),
  "/api/admin/rooms": () =>
    json({
      rooms: [
        {
          room: {
            roomId: "r1",
            name: "Pat's room",
            hostUserId: "u-pat",
            status: "IN_MATCH",
            desiredPlayerCount: 2,
            seats: [
              { userId: "u-pat", displayName: "Pat", ready: true },
              { userId: "u-ash", displayName: "Ash", ready: true },
            ],
            clearsAt: new Date(NOW - 5_000).toISOString(),
            held: null,
          },
          lastActivityAt: new Date(NOW - 3 * 3_600_000).toISOString(),
        },
      ],
    }),
  "/api/admin/server": () =>
    json({
      version: "1.75.0 (abc)",
      database: "PostgreSQL 16",
      forgeWorker: "ok",
      gamesRunning: 0,
      uptimeSeconds: 60,
    }),
  "/api/admin/sign-ins": () =>
    json({
      events: [
        {
          at: new Date(NOW - 60_000).toISOString(),
          kind: "THROTTLED",
          email: "guess",
          known: false,
          address: "10.0.0.9",
        },
        {
          at: new Date(NOW - 70_000).toISOString(),
          kind: "THROTTLED",
          email: "guess",
          known: false,
          address: "10.0.0.9",
        },
      ],
    }),
  "/api/admin/matches": () =>
    json({
      matches: [
        {
          matchId: "m1",
          status: "FAILED_RUNTIME",
          createdAt: new Date(NOW - 60_000).toISOString(),
          endedAt: null,
          players: "",
          recordBytes: null,
          ending: "Stopped: WORKER_STOPPED",
        },
      ],
      keepDays: 30,
    }),
  "/api/admin/accounts/u-pat/password-reset": () =>
    json({ name: "pat", detail: "Reset email sent to p•••@example.com." }),
  "/api/admin/rooms/r1/close": () =>
    json({ name: "Pat's room", detail: "Closed. The game in it ended with no winner." }),
};

const page = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AdminPage />
    </MemoryRouter>,
  );

const settle = () =>
  act(async () => {
    for (let i = 0; i < 8; i++) await Promise.resolve();
  });

beforeEach(() => {
  forgetKept();
  held.auth = { status: "authenticated", user: me };
  held.lobby = EMPTY_LOBBY;
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) => (ROUTES[url] ?? (() => json({ detail: "no" }, 404)))()),
  );
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
});

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

const row = (name: string) =>
  screen
    .getAllByRole("listitem")
    .find((li) => li.classList.contains("pa-admin-account") && li.textContent?.includes(name))!;
/** A row's Manage button. */
const manage = (name: string) => within(row(name)).getByRole("button", { name: "Manage" });
/** A Manage menu item on a row, by its words. */
const menuItem = (name: string, words: string) =>
  within(row(name)).getByText(words).closest("button")!;
/** What the page says after an action. */
const said = () => document.querySelector(".pa-admin-message")!.textContent;

describe("spec 0115: the Admin page", () => {
  it("W3-011, W3-012: the Manage menu's words", async () => {
    page("/admin");
    await settle();
    fireEvent.click(manage("RudeLeft"));
    const last = menuItem(
      "RudeLeft",
      "The last administrator can't be made a player or switched off",
    );
    expect(last.disabled).toBe(true);
    expect(screen.queryByText(/Last Administrator: Cannot Remove/)).toBeNull();
    fireEvent.click(manage("Pat"));
    expect(menuItem("Pat", "Sign Out Everywhere")).toBeTruthy();
    expect(screen.queryByText(/Revoke/)).toBeNull();
  });

  it("W3-010: a reset's own sentence, never the server's detail glued in", async () => {
    page("/admin");
    await settle();
    fireEvent.click(manage("Pat"));
    fireEvent.click(menuItem("Pat", "Send Password Reset"));
    await settle();
    expect(said()).toContain(
      "A reset link was sent to Pat. Pat chooses a new password from the link.",
    );
    expect(said()).not.toContain("Reset email sent");
  });

  it("W3-009, W3-035: Force close's sentence, and closes now", async () => {
    page("/admin?tab=rooms");
    await settle();
    const rooms = screen.getByRole("heading", { name: "Rooms" }).closest("section")!;
    expect(rooms.textContent).toContain("3 hours · closes now");
    expect(rooms.textContent).not.toContain("closes in now");
    const patsRoom = within(rooms).getByText("Pat's room").closest("li")!;
    fireEvent.click(within(patsRoom).getByRole("button", { name: "Force Close" }));
    fireEvent.click(within(rooms).getByRole("button", { name: "Close Room" }));
    await settle();
    expect(said()).toContain(
      "Pat's room is closed. The game in it ended with no winner. Both players were told an administrator closed it.",
    );
    expect(said()).not.toContain("..");
    expect(said()).not.toContain("Closed.");
  });

  it("W3-013, W3-022: a game with no players is Nobody, its stop in words", async () => {
    page("/admin?tab=games");
    await settle();
    const records = screen.getByRole("heading", { name: "Games" }).closest("section")!; // spec 0139: the section's name
    expect(within(records).getByText("Nobody")).toBeTruthy();
    expect(within(records).queryByText("none")).toBeNull();
    const outcome = within(records).getByText("Stopped · the rules engine stopped");
    expect(outcome.getAttribute("title")).toBe("WORKER_STOPPED");
  });

  it("W3-014: made to wait, never throttled", async () => {
    page("/admin?tab=sign-ins");
    await settle();
    const signIns = screen.getByRole("heading", { name: "Sign-Ins" }).closest("section")!; // spec 0139
    expect(within(signIns).getByText("Made to wait")).toBeTruthy();
    expect(signIns.textContent).toContain("2 made to wait (too many tries)");
    expect(signIns.textContent?.toLowerCase()).not.toContain("throttled");
  });
});
