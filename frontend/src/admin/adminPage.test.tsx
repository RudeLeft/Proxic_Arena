// @vitest-environment jsdom

// What each section of the Admin page shows after an action, and beside a list.

import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_LOBBY } from "../lobby/state";
import { forgetKept, keptFor } from "../early/kept";

vi.mock("../account/AuthContext", () => ({
  useAuth: () => ({
    state: {
      status: "authenticated",
      user: { userId: "u-me", displayName: "RudeLeft", role: "ADMIN" },
    },
    setUser: () => {},
  }),
}));
vi.mock("../shell/LobbyConnection", () => ({
  useLobbyConnection: () => ({
    lobby: { ...EMPTY_LOBBY, connection: "open" },
    setLobby: () => {},
    send: () => {},
  }),
}));

import AdminPage from "./AdminPage";

const NOW = new Date(2026, 11, 27, 1, 0).getTime();
const ago = (hours: number) => new Date(NOW - hours * 3_600_000).toISOString();

const account = (userId: string, displayName: string, status = "ACTIVE") => ({
  userId,
  displayName,
  role: "PLAYER",
  status,
  sessions: 1,
  lastSignInAt: null,
  lastAdmin: false,
  email: `${displayName.toLowerCase()}@example.com`,
});

const report = (over: Record<string, unknown> = {}) => ({
  number: 4,
  kind: "PROBLEM",
  status: "SEEN",
  summary: "The clock stopped",
  displayName: "Pat",
  createdAt: ago(2),
  answers: {},
  context: {},
  matchId: null,
  adminNote: "",
  files: [{ name: "server-log.txt", bytes: 9 }],
  ...over,
});

const MAIL = {
  host: "smtp.example.com",
  port: 587,
  security: "starttls",
  username: "arena",
  from: "Arena <arena@example.com>",
  passwordSaved: true,
  source: "ADMIN",
};

const server = (over: Record<string, unknown> = {}) => ({
  version: "2.0.0",
  database: "PostgreSQL 16",
  forgeWorker: "ok",
  gamesRunning: 0,
  uptimeSeconds: 7200,
  ...over,
});

/** Each address's answer; a function is asked each time, and may answer later. */
let answers: Record<string, unknown>;
let asked: string[];

const json = (body: unknown) =>
  body instanceof Response
    ? body
    : new Response(typeof body === "string" ? body : JSON.stringify(body), {
        status: body === undefined ? 404 : 200,
      });

const settle = () =>
  act(async () => {
    for (let i = 0; i < 12; i++) await Promise.resolve();
  });

async function open(path: string) {
  const view = render(
    <MemoryRouter initialEntries={[path]}>
      <AdminPage />
    </MemoryRouter>,
  );
  await settle();
  return view;
}

const count = (line: string) => asked.filter((a) => a === line).length;
const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>("button", { name });

beforeEach(() => {
  forgetKept();
  asked = [];
  answers = {
    "GET /api/admin/overview": {
      accounts: 2,
      disabled: 2,
      rooms: 0,
      playing: 0,
      games: 0,
      gamesToday: 0,
      didNotStart: 0,
      signInNames: 1,
      signedInToday: 1,
      failedToday: 0,
      reports: 0,
      newReports: 0,
      keepDays: 30,
      server: server(),
    },
    "GET /api/admin/accounts": {
      accounts: [
        account("u-ash", "Ash"),
        account("u-pat", "Pat"),
        account("u-gone", "Gary", "DISABLED"),
        account("u-gone2", "Oak", "DISABLED"),
      ],
    },
    "GET /api/admin/invites": { invites: [], emailReady: false },
    "GET /api/admin/rooms": { rooms: [] },
    "GET /api/admin/matches": { matches: [], keepDays: 30 },
    "GET /api/admin/reports": { reports: [] },
    "GET /api/admin/sign-ins": { events: [] },
    "GET /api/admin/belt": { holder: "Ash", since: ago(5), defences: 0, defendBy: null },
    "POST /api/admin/purge/preview": { games: 3, accountsKept: 4 },
    "POST /api/admin/purge": { games: 3, accountsKept: 4 },
    "GET /api/admin/reports/4": report(),
    "GET /api/admin/reports/4/files/server-log.txt": "one line",
    "GET /api/admin/email": MAIL,
    "PUT /api/admin/email": MAIL,
    "POST /api/admin/email/test": { sent: true, detail: "The test email went." },
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string, init?: RequestInit) => {
      const line = `${init?.method ?? "GET"} ${input.split("?")[0]}`;
      asked.push(line);
      const reply = answers[line];
      return json(await (typeof reply === "function" ? (reply as () => unknown)() : reply));
    }),
  );
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

describe("Delete Records", () => {
  const purgeOff = () => button("Delete").disabled;
  const typePurge = () =>
    fireEvent.change(screen.getByLabelText("Type PURGE to Delete"), {
      target: { value: "PURGE" },
    });

  it("a PURGE typed for one player is not kept for the next", async () => {
    await open("/admin?tab=records");
    fireEvent.change(screen.getByLabelText("Player"), { target: { value: "u-ash" } });
    await settle();
    typePurge();
    expect(purgeOff()).toBe(false);
    fireEvent.change(screen.getByLabelText("Player"), { target: { value: "u-pat" } });
    await settle();
    expect(screen.getByText(/Pat played them all/)).toBeTruthy();
    expect(purgeOff()).toBe(true);
  });

  it("nor for another date", async () => {
    await open("/admin?tab=records");
    fireEvent.click(button("Games Before a Date"));
    await settle();
    typePurge();
    expect(purgeOff()).toBe(false);
    fireEvent.change(screen.getByLabelText("Games That Ended Before"), {
      target: { value: "2026-12-01" },
    });
    await settle();
    expect(purgeOff()).toBe(true);
  });

  it("after a purge the Belt is read again, and every other section's list", async () => {
    await open("/admin?tab=records");
    expect(screen.getByTestId("admin-belt").textContent).toContain("Ash holds it");
    expect(keptFor("u-me", "admin/matches")).toBeDefined();
    fireEvent.change(screen.getByLabelText("Player"), { target: { value: "u-ash" } });
    await settle();
    typePurge();
    answers["GET /api/admin/belt"] = { holder: null, since: null, defences: 0, defendBy: null };
    // Read ahead again once the open section is in, so what is kept is new.
    answers["GET /api/admin/matches"] = { matches: [], keepDays: 31 };
    fireEvent.click(button("Delete"));
    await settle();
    expect(screen.getByText(/^Done\. Deleted 3 games/)).toBeTruthy();
    expect(screen.getByTestId("admin-belt").textContent).toContain("Nobody holds it");
    expect(keptFor<{ keepDays: number }>("u-me", "admin/matches")?.keepDays).not.toBe(30);
  });
});

describe("invitations", () => {
  const invite = (inviteId: string, email: string) => ({
    inviteId,
    email,
    role: "PLAYER",
    invitedBy: "RudeLeft",
    createdAt: ago(1),
    expiresAt: ago(-40),
    state: "WAITING",
  });
  const sent = (who: string) => ({
    email: `${who}@example.com`,
    link: `https://arena.example/join/${who}`,
    emailed: false,
    expiresAt: ago(-48),
  });
  beforeEach(() => {
    vi.stubGlobal("navigator", {
      ...navigator,
      clipboard: { writeText: () => Promise.resolve() },
    });
    answers["GET /api/admin/invites"] = {
      invites: [invite("i-1", "misty@example.com"), invite("i-2", "brock@example.com")],
      emailReady: false,
    };
    answers["POST /api/admin/invites/i-1/resend"] = sent("misty");
    answers["POST /api/admin/invites/i-2/resend"] = sent("brock");
    // The server answers a cancel with no body.
    answers["POST /api/admin/invites/i-1/cancel"] = () => new Response(null, { status: 204 });
  });
  const row = (email: string) =>
    within(screen.getByText(email).closest<HTMLElement>(".pa-admin-invite")!);

  it("a second link does not say Copied for the first one", async () => {
    await open("/admin");
    fireEvent.click(row("misty@example.com").getByRole("button", { name: "Send Again" }));
    await settle();
    fireEvent.click(button("Copy"));
    await settle();
    expect(button("Copied")).toBeTruthy();
    fireEvent.click(row("brock@example.com").getByRole("button", { name: "Send Again" }));
    await settle();
    expect(screen.getByDisplayValue("https://arena.example/join/brock")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Copied" })).toBeNull();
  });

  it("the count beside Accounts follows a cancelled invitation at once", async () => {
    const overview = answers["GET /api/admin/overview"] as object;
    answers["GET /api/admin/overview"] = { ...overview, invitesWaiting: 2 };
    await open("/admin");
    expect(button(/^Accounts/).textContent).toContain("2 invites waiting");
    answers["GET /api/admin/overview"] = { ...overview, invitesWaiting: 1 };
    fireEvent.click(row("misty@example.com").getByRole("button", { name: "Cancel" }));
    await settle();
    expect(button(/^Accounts/).textContent).toContain("1 invite waiting");
    expect(document.querySelector(".pa-field-problem")).toBeNull();
  });
});

describe("what stands beside each list", () => {
  it("closing a room with one player says one was told", async () => {
    answers["GET /api/admin/rooms"] = {
      rooms: [
        {
          room: {
            roomId: "r1",
            name: "Pat's table",
            hostUserId: "u-pat",
            status: "OPEN",
            desiredPlayerCount: 2,
            seats: [{ userId: "u-pat", displayName: "Pat", ready: false }],
            clearsAt: null,
            held: null,
          },
          lastActivityAt: ago(1),
        },
      ],
    };
    answers["POST /api/admin/rooms/r1/close"] = { detail: "Closed." };
    await open("/admin?tab=rooms");
    fireEvent.click(button("Force Close"));
    fireEvent.click(button("Close Room"));
    await settle();
    expect(
      screen.getByText("Pat's table is closed. Pat was told an administrator closed it."),
    ).toBeTruthy();
  });
});

describe("a report", () => {
  const log = "GET /api/admin/reports/4/files/server-log.txt";
  const saveNote = async (note: string) => {
    fireEvent.change(screen.getByPlaceholderText("Only admins see this"), {
      target: { value: note },
    });
    fireEvent.click(button("Save Note"));
    await settle();
  };

  it("its log is read once, not again for each note", async () => {
    answers["PUT /api/admin/reports/4"] = () => report({ adminNote: "a" });
    await open("/admin?tab=reports&report=4");
    expect(count(log)).toBe(1);
    await saveNote("a");
    expect(screen.getByText("Note saved.")).toBeTruthy();
    expect(count(log)).toBe(1);
  });

  it("a save that works takes the last failure's words away", async () => {
    await open("/admin?tab=reports&report=4");
    await saveNote("a");
    expect(screen.getByText("That could not be saved. Try again.")).toBeTruthy();
    answers["PUT /api/admin/reports/4"] = report({ status: "FIXED" });
    fireEvent.change(screen.getByLabelText("Status"), { target: { value: "FIXED" } });
    await settle();
    expect(screen.queryByText("That could not be saved. Try again.")).toBeNull();
  });

  it("Delete pressed twice is asked for once", async () => {
    answers["DELETE /api/admin/reports/4"] = () => new Promise(() => {});
    await open("/admin?tab=reports&report=4");
    fireEvent.click(button("Delete"));
    const yes = button("Delete Report");
    fireEvent.click(yes);
    fireEvent.click(yes);
    await settle();
    expect(count("DELETE /api/admin/reports/4")).toBe(1);
  });
});

describe("the email account", () => {
  it("new settings take the earlier test's result away", async () => {
    await open("/admin?tab=email");
    fireEvent.change(screen.getByLabelText("Send a Test Email to"), {
      target: { value: "me@example.com" },
    });
    fireEvent.click(button("Send Test"));
    await settle();
    expect(screen.getByText(/The test email went\./)).toBeTruthy();
    fireEvent.click(button("Save"));
    await settle();
    expect(screen.queryByText(/The test email went\./)).toBeNull();
  });

  it("a new server or username asks for the password again, and the old one does not", async () => {
    await open("/admin?tab=email");
    const password = () => screen.getByLabelText<HTMLInputElement>("Password");
    const again = "Type the password again: the server or username changed.";
    const saved = "A password is saved. Type a new one to replace it.";
    for (const [box, other, own] of [
      ["Email Server", "smtp.other.example", "smtp.example.com"],
      ["Username", "pat", "arena"],
    ] as const) {
      expect(password().placeholder).toBe(saved);
      fireEvent.change(screen.getByLabelText(box), { target: { value: other } });
      expect(password().placeholder).toBe(again);
      expect(password().required).toBe(true);
      fireEvent.change(screen.getByLabelText(box), { target: { value: own } });
    }
    expect(password().placeholder).toBe(saved);
    expect(password().required).toBe(false);
  });
});
