// @vitest-environment jsdom

// Spec 0240 -- page bugs found by the deep dive: what could not be loaded
// says so and offers Try again; reports show the right log; a room says one
// closing time; windows and tabs answer the keyboard; the Hall counts in
// digits. Failures are made by the page's own requests failing.

import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthState } from "./auth";
import { EMPTY_LOBBY, type LobbyState, type RoomView } from "./lobby";
import { forgetKept } from "./kept";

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
vi.mock("html-to-image", () => ({ toJpeg: () => Promise.resolve("data:image/jpeg;base64,AA") }));

import { AccountPage } from "./AccountPage";
import AdminPage from "./AdminPage";
import { ConfirmEmailPage } from "./ConfirmEmailPage";
import HallPage from "./HallPage";
import { JoinPage } from "./JoinPage";
import LobbyPage from "./LobbyPage";
import { ReportButton } from "./ReportDialog";
import { ResetPage } from "./ResetPage";

const me = { userId: "u-me", displayName: "RudeLeft", role: "ADMIN" };
const NOW = Date.now();
const inMinutes = (n: number) => new Date(NOW + n * 60_000).toISOString();

const json = (body: unknown, status = 200) =>
  Promise.resolve(
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }),
  );
const offline = () => Promise.reject(new TypeError("Failed to fetch"));

type Routes = Record<string, () => Promise<Response>>;
let routes: Routes = {};
let otherwise: () => Promise<Response> = offline;

const settle = () =>
  act(async () => {
    for (let i = 0; i < 12; i++) await Promise.resolve();
  });
const page = async (element: React.ReactElement, path = "/") => {
  const view = render(<MemoryRouter initialEntries={[path]}>{element}</MemoryRouter>);
  await settle();
  return view;
};
const click = async (name: string | RegExp, within_: HTMLElement = document.body) => {
  fireEvent.click(within(within_).getByRole("button", { name }));
  await settle();
};
const has = (text: string | RegExp) => screen.queryAllByText(text).length > 0;

beforeEach(() => {
  forgetKept();
  held.auth = { status: "authenticated", user: me };
  held.lobby = EMPTY_LOBBY;
  routes = {};
  otherwise = offline;
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) => (routes[url] ?? otherwise)()),
  );
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
});
afterEach(() => {
  vi.unstubAllGlobals();
  window.location.hash = "";
  document.body.innerHTML = "";
});

describe("Admin: nothing loaded is never told as none", () => {
  it.each([
    ["rooms", "The rooms could not be loaded.", "No rooms are open."],
    ["games", "The games could not be loaded.", /No (matches|games) yet/],
    ["sign-ins", "The sign-ins could not be loaded.", "Nobody has tried to sign in today."],
    ["computers", "The computers could not be loaded.", /^No computer/],
    ["invitations", "The invitations could not be loaded.", "No invitations waiting."],
    ["reports", "The reports could not be loaded.", "No reports here."],
    ["accounts", "The accounts could not be loaded.", "Nobody here is called that."],
  ])("%s", async (tab, failure, none) => {
    await page(<AdminPage />, `/admin?tab=${tab}`);
    expect(has(failure)).toBe(true);
    expect(has(none)).toBe(false);
  });

  it("Try again asks again, and the list then shows", async () => {
    await page(<AdminPage />, "/admin?tab=rooms");
    expect(has("No rooms are open.")).toBe(false);
    routes["/api/admin/rooms"] = () => json({ rooms: [] });
    const row = screen.getByText("The rooms could not be loaded.").closest(".pa-load-failed")!;
    await click("Try again", row as HTMLElement);
    expect(has("The rooms could not be loaded.")).toBe(false);
    expect(has("No rooms are open.")).toBe(true);
  });

  it("the numbers are dashes, and say they could not be loaded", async () => {
    await page(<AdminPage />, "/admin?tab=accounts");
    const values = [...document.querySelectorAll(".pa-admin-tile-value")].map((v) => v.textContent);
    expect(values.length).toBeGreaterThan(3);
    expect(new Set(values)).toEqual(new Set(["—"]));
    expect(has("The server's state and these numbers could not be loaded.")).toBe(true);
    expect(document.querySelector(".pa-admin-side")!.textContent).not.toMatch(/\d/);
  });
});

describe("Admin: reports", () => {
  const file = (name: string) => ({ name, bytes: 10 });
  const report = {
    number: 7,
    kind: "PROBLEM",
    status: "NEW",
    summary: "It broke",
    displayName: "Pat",
    createdAt: inMinutes(-5),
    attached: [],
    answers: {},
    context: {},
    matchId: null,
    adminNote: "",
    files: [file("browser-log.jsonl"), file("server-log.txt"), file("engine-errors.txt")],
  };
  const open = async () => {
    routes["/api/admin/reports"] = () => json({ reports: [report], emailReports: true });
    await page(<AdminPage />, "/admin?tab=reports");
    const row = screen.getAllByRole("button", { name: /7/ })[0]!;
    fireEvent.click(row);
    await settle();
  };

  it("a report that could not be read is not gone; Try again reads it", async () => {
    const again = () => click("Try again", document.querySelector<HTMLElement>(".pa-report-view")!);
    await open();
    expect(has("The report could not be loaded.")).toBe(true);
    expect(has("That report is gone.")).toBe(false);
    expect(has("Reading the report…")).toBe(false);
    routes["/api/admin/reports/7"] = () => json({ detail: "busy" }, 500);
    await again();
    expect(has("That report is gone.")).toBe(false);
    routes["/api/admin/reports/7"] = () => json({ detail: "no" }, 404);
    await again();
    expect(has("That report is gone.")).toBe(true);
  });

  it("a log that could not be read is not empty, nor the other tab's", async () => {
    routes["/api/admin/reports/7"] = () => json(report);
    routes["/api/admin/reports/7/files/server-log.txt"] = () =>
      Promise.resolve(new Response("server line"));
    await open();
    const tabs = within(document.querySelector<HTMLElement>(".pa-report-logtabs")!).getAllByRole(
      "button",
    );
    const first = tabs.find((t) => /server/i.test(t.textContent))!;
    fireEvent.click(first);
    await settle();
    expect(document.querySelector(".pa-report-log")!.textContent).toBe("server line");
    let land: (r: Response) => void = () => {};
    routes["/api/admin/reports/7/files/engine-errors.txt"] = () =>
      new Promise((resolve) => (land = resolve));
    const second = tabs[tabs.indexOf(first) + 1]!;
    fireEvent.click(second);
    await settle();
    expect(document.querySelector(".pa-report-log")?.textContent).toBe("Reading…");
    land(new Response("", { status: 500 }));
    await settle();
    expect(has("Empty.")).toBe(false);
    expect(has("The log could not be loaded.")).toBe(true);
    // The arrow keys move between the logs.
    second.focus();
    fireEvent.keyDown(second, { key: "ArrowLeft" });
    await settle();
    expect(document.activeElement).toBe(first);
    expect(document.querySelector(".pa-report-log")!.textContent).toBe("server line");
  });
});

describe("Account, with the server out of reach", () => {
  it("email and computers say they could not be loaded", async () => {
    await page(<AccountPage />);
    expect(has("Your email address could not be loaded.")).toBe(true);
    expect(has("You have no email address yet.")).toBe(false);
    expect(has("Your linked computers could not be loaded.")).toBe(true);
  });

  it("a name, a password and a picture that were not saved say so", async () => {
    await page(<AccountPage />);
    fireEvent.change(screen.getByLabelText("Display name"), { target: { value: "Rude" } });
    fireEvent.submit(screen.getByLabelText("Display name").closest("form")!);
    await settle();
    expect(screen.getAllByText("The server could not be reached. Try again.")).toHaveLength(1);
    const current = screen.getByLabelText<HTMLInputElement>("Current password");
    fireEvent.change(current, { target: { value: "a-test-passphrase" } });
    for (const label of ["New password", "Confirm password"])
      fireEvent.change(screen.getByLabelText(label), { target: { value: "another-passphrase" } });
    fireEvent.submit(current.closest("form")!);
    await settle();
    expect(screen.getAllByText("The server could not be reached. Try again.")).toHaveLength(2);
    expect(current.value).toBe("a-test-passphrase");
  });

  it("a computer that was not removed stays, and says so", async () => {
    const device = {
      deviceId: "d1",
      name: "Desk PC",
      linkedAt: inMinutes(-500),
      lastUsedAt: null,
    };
    routes["/api/auth/devices"] = () => json({ devices: [device] });
    await page(<AccountPage />);
    const remove = screen.getByRole("button", { name: /Remove/ });
    routes["/api/auth/devices/d1"] = offline;
    fireEvent.click(remove);
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    await settle();
    expect(has("Desk PC could not be removed. Try again.")).toBe(true);
  });
});

describe("an emailed link the server did not answer for", () => {
  beforeEach(() => {
    held.auth = { status: "anonymous" };
  });

  it.each([
    ["Join", JoinPage, "This invitation is no longer valid"],
    ["Reset", ResetPage, "This reset link no longer works"],
    ["Confirm", ConfirmEmailPage, /no longer works/],
  ])("%s: not a dead link, and Try again asks again", async (_, Page, dead) => {
    window.location.hash = "#token=abc";
    await page(<Page />);
    expect(screen.queryByRole("heading", { name: dead })).toBeNull();
    expect(screen.getByRole("heading", { name: "The server could not be reached" })).toBeTruthy();
    otherwise = () => json({ detail: "gone" }, 410);
    await click("Try again");
    expect(screen.getByRole("heading", { name: dead })).toBeTruthy();
  });

  it("a busy server's own words are kept", async () => {
    window.location.hash = "#token=abc";
    otherwise = () => json({ detail: "Too many attempts. Wait a minute." }, 429);
    await page(<JoinPage />);
    expect(has("Too many attempts. Wait a minute.")).toBe(true);
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
  });
});

describe("the Hall", () => {
  it("that could not be loaded offers Try again", async () => {
    await page(<HallPage />);
    expect(has("The Hall of Champions could not be loaded.")).toBe(true);
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
  });
});

const lobby = (
  over: Record<string, unknown>,
  status = "OPEN",
  waiting: boolean = true,
): LobbyState => {
  const seat = { userId: me.userId, displayName: me.displayName };
  const room = {
    roomId: "r",
    name: "RudeLeft's room",
    hostUserId: me.userId,
    status,
    revision: 1,
    desiredPlayerCount: 2,
    everyoneReady: false,
    members: [{ ...seat, seatNumber: 1, isHost: true, ready: false, selectedDeckId: null }],
  } as unknown as RoomView;
  return {
    ...EMPTY_LOBBY,
    connection: "open",
    players: [me],
    presence: [me],
    room,
    updateWaiting: waiting,
    rooms: [
      {
        roomId: "r",
        name: "RudeLeft's room",
        hostUserId: me.userId,
        status,
        desiredPlayerCount: 2,
        seats: [{ ...seat, seatNumber: 1, ready: false, isHost: true }],
        clearsAt: null,
        held: null,
        ...over,
      },
    ],
  } as unknown as LobbyState;
};

describe("a room's closing time", () => {
  const times = async (state: LobbyState) => {
    held.lobby = state;
    otherwise = () => json({ room: null, mine: [], sharedWithMe: [] });
    await page(<LobbyPage />, "/play");
    const words = document.querySelector(".pa-room-mine")!.textContent;
    return words.match(/closes (now|in (one minute|\d+ minutes|an hour|\d+ hours))/gi) ?? [];
  };

  it("is the update's alone when that comes first", async () => {
    expect(
      await times(lobby({ clearsAt: inMinutes(30.2), updateClosesAt: inMinutes(10.2) })),
    ).toEqual(["closes in 10 minutes"]);
  });

  it("is the room's own when that comes first", async () => {
    expect(await times(lobby({ clearsAt: inMinutes(20), updateClosesAt: inMinutes(28) }))).toEqual([
      "Closes in 20 minutes",
    ]);
  });

  it("never says more than was given: a clock a few seconds slow does not make 30 into 31", async () => {
    expect(await times(lobby({ clearsAt: inMinutes(30.2) }, "OPEN", false))).toEqual([
      "Closes in 30 minutes",
    ]);
  });

  it("is not said while the game is starting", async () => {
    expect(await times(lobby({ clearsAt: inMinutes(30) }, "READY_FOR_MATCH", false))).toEqual([]);
  });
});

describe("your room, when the deck list could not be read", () => {
  it("does not say you have no decks", async () => {
    held.lobby = lobby({ clearsAt: null }, "OPEN", false);
    await page(<LobbyPage />, "/play");
    expect(has("Your decks could not be loaded.")).toBe(true);
    expect(has("No decks yet")).toBe(false);
    expect(has("Go to the Deck Depot to add a deck")).toBe(false);
    routes["/api/decks"] = () => json({ mine: [], sharedWithMe: [] });
    await click("Try again");
    expect(has("Go to the Deck Depot to add a deck")).toBe(true);
  });
});

describe("the keyboard", () => {
  it("Invite someone: focus in, Tab held, arrows choose, Escape from anywhere, focus back", async () => {
    routes["/api/admin/invites"] = () => json({ emailReady: false, invites: [] });
    await page(<AdminPage />, "/admin?tab=invitations");
    const opener = screen.getAllByRole("button", { name: /Invite/ })[0]!;
    opener.focus();
    fireEvent.click(opener);
    await settle();
    // Spec 0267 item 7: asked in place under the Invitations title, no floating box.
    let dialog = document.querySelector<HTMLElement>(".pa-admin-invites .pa-admin-new")!;
    expect(document.querySelector(".pa-dialog-backdrop")).toBeNull();
    expect(dialog.contains(document.activeElement)).toBe(true);
    const [player, admin] = within(
      dialog.querySelector<HTMLElement>(".pa-admin-invite-role")!,
    ).getAllByRole("button");
    player!.focus();
    fireEvent.keyDown(player!, { key: "ArrowRight" });
    await settle();
    expect(document.activeElement).toBe(admin);
    expect(admin!.className).toContain("pa-choice-on");

    const buttons = within(dialog).getAllByRole("button");
    const last = buttons.filter((b) => !(b as HTMLButtonElement).disabled).at(-1)!;
    last.focus();
    fireEvent.keyDown(last, { key: "Tab" });
    expect(dialog.contains(document.activeElement)).toBe(true);
    expect(document.activeElement).not.toBe(last);

    // The link's window takes its place, with the focus; Escape gives it back to the opener.
    routes["/api/admin/invites"] = () =>
      json({
        link: "http://localhost/join#token=x",
        emailed: false,
        emailReady: false,
        invites: [],
      });
    fireEvent.change(within(dialog).getByRole("textbox"), {
      target: { value: "finn@example.com" },
    });
    fireEvent.submit(dialog.querySelector("form")!);
    await settle();
    dialog = screen.getByRole("heading", { name: "Invitation link" }).closest(".pa-admin-new")!;
    expect(dialog.contains(document.activeElement)).toBe(true);
    (document.activeElement as HTMLElement).blur();
    fireEvent.keyDown(document.body, { key: "Escape" });
    await settle();
    expect(document.querySelector(".pa-admin-new")).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it("Report: Tab is held and the arrow keys change its tab", async () => {
    await page(<ReportButton place="header" />);
    const button = screen.getByRole("button", { name: "Report" });
    button.focus();
    fireEvent.click(button);
    await settle();
    const dialog = document.querySelector<HTMLElement>("[data-window]")!;
    const tabs = [...dialog.querySelectorAll<HTMLElement>(".pa-report-tabs button")];
    tabs[0]!.focus();
    fireEvent.keyDown(tabs[0]!, { key: "ArrowRight" });
    expect(document.activeElement).toBe(tabs[1]);
    expect(tabs[1]!.className).toContain("pa-choice-on");
    const stops = [...dialog.querySelectorAll<HTMLElement>("button, input, select, textarea")];
    stops[0]!.focus();
    fireEvent.keyDown(stops[0]!, { key: "Tab", shiftKey: true });
    expect(dialog.contains(document.activeElement)).toBe(true);
    expect(document.activeElement).not.toBe(stops[0]);
  });
});
