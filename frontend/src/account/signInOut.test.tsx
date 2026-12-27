// @vitest-environment jsdom

// Signing in starts the same way however it is done (Sign In, an invitation,
// a password reset): nothing kept for the last person is left. Signing out
// that did not work says so, and can be pressed again.

import { act, fireEvent, render, screen } from "@testing-library/react";
import { Link, MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider, useAuth } from "./AuthContext";
import { endEarly } from "../early/early";
import { JoinPage } from "./JoinPage";
import { keepFor, keptFor } from "../early/kept";
import { LoginPage } from "./LoginPage";
import { clearLog, logLine, recentLines } from "../report/reportLog";
import { ResetPage } from "./ResetPage";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const user = (userId: string, displayName: string) => ({ userId, displayName, role: "PLAYER" });

let answers: Record<string, () => Promise<Response>>;
let auth: ReturnType<typeof useAuth>;
function Seen() {
  auth = useAuth();
  return null;
}

const settle = () =>
  act(async () => {
    for (let i = 0; i < 15; i++) await Promise.resolve();
  });
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label, { exact: true }), { target: { value } });

beforeEach(() => {
  endEarly();
  clearLog();
  answers = { "/api/auth/me": () => Promise.resolve(new Response(null, { status: 204 })) };
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) => (answers[url] ?? (() => Promise.resolve(json({}, 404))))()),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  window.location.hash = "";
  endEarly();
});

describe("every way of signing in", () => {
  const ash =
    (status = 200) =>
    () =>
      Promise.resolve(json({ user: user("u-ash", "Ash") }, status));
  const peek = () => Promise.resolve(json({ email: "ash@example.com", invitedBy: "Pat" }));
  it.each([
    [
      "Sign In",
      LoginPage,
      { "/api/auth/login": ash() },
      () => {
        type("Email", "ash@example.com");
        type("Password", "a-test-passphrase");
        fireEvent.click(screen.getByRole("button", { name: "Sign In" }));
      },
    ],
    [
      "an invitation",
      JoinPage,
      { "/api/auth/join/peek": peek, "/api/auth/join": ash(201) },
      () => {
        type("Display Name", "Ash");
        type("Password", "a-test-passphrase");
        type("Confirm Password", "a-test-passphrase");
        fireEvent.click(screen.getByRole("button", { name: "Create Account" }));
      },
    ],
    [
      "a password reset",
      ResetPage,
      { "/api/auth/reset/peek": peek, "/api/auth/reset": ash() },
      () => {
        type("New Password", "a-test-passphrase");
        type("Confirm Password", "a-test-passphrase");
        fireEvent.click(screen.getByRole("button", { name: "Save Password and Sign In" }));
      },
    ],
  ])("%s opens the Lobby with nothing kept from before", async (_, Page, serve, fill) => {
    Object.assign(answers, serve);
    window.location.hash = "#a-code";
    render(
      <MemoryRouter>
        <AuthProvider>
          <Seen />
          <Routes>
            <Route path="/" element={<Link to="/form">Go on</Link>} />
            <Route path="/form" element={<Page />} />
            <Route path="/play" element={<h1>Lobby</h1>} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>,
    );
    await settle();
    // Pat's session ended here, and his clicks are still in the page's log.
    act(() => auth.setUser(user("u-pat", "Pat")));
    act(() => auth.sessionExpired());
    fireEvent.click(screen.getByText("Go on"));
    await settle();
    keepFor("u-ash", "decks", ["an old list"]);
    logLine("click", "Pat's click");
    fill();
    await settle();
    expect(screen.getByRole("heading", { name: "Lobby" })).toBeTruthy();
    expect(auth.state).toMatchObject({ status: "authenticated", user: { userId: "u-ash" } });
    expect(keptFor("u-ash", "decks")).toBeUndefined();
    expect(JSON.stringify(recentLines())).not.toContain("Pat's click");
  });
});

describe("signing out", () => {
  const start = async () => {
    answers["/api/auth/me"] = () =>
      Promise.resolve(json({ authenticated: true, user: user("u-pat", "Pat") }));
    render(
      <AuthProvider>
        <Seen />
      </AuthProvider>,
    );
    await settle();
    expect(auth.state.status).toBe("authenticated");
    keepFor("u-pat", "decks", ["Pat's list"]);
  };
  const out = async (reason?: "expired" | "ended") => {
    let worked: unknown;
    await act(async () => {
      worked = await auth.signOut(reason);
    });
    return worked;
  };

  it.each([
    ["no answer", () => Promise.reject(new TypeError("Failed to fetch"))],
    ["a refusal", () => Promise.resolve(json({}, 403))],
    ["a fault on the server", () => Promise.resolve(json({}, 500))],
  ])("%s: still signed in, with everything kept, and the next try works", async (_, answer) => {
    await start();
    answers["/api/auth/logout"] = answer;
    expect(await out()).toBe(false);
    expect(auth.state.status).toBe("authenticated");
    expect(keptFor("u-pat", "decks")).toEqual(["Pat's list"]);
    answers["/api/auth/logout"] = () => Promise.resolve(new Response(null, { status: 204 }));
    expect(await out()).toBe(true);
    expect(auth.state).toEqual({ status: "anonymous" });
    expect(keptFor("u-pat", "decks")).toBeUndefined();
  });

  it("a session that has ended already has nothing to end: signed out, whatever the answer", async () => {
    await start();
    answers["/api/auth/logout"] = () => Promise.reject(new TypeError("Failed to fetch"));
    expect(await out("expired")).toBe(true);
    expect(auth.state).toEqual({ status: "anonymous", reason: "expired" });
    act(() => auth.setUser(user("u-pat", "Pat")));
    expect(await out("ended")).toBe(true);
    expect(auth.state).toEqual({ status: "anonymous" });
  });
});
