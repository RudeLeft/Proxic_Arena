// @vitest-environment jsdom

// Spec 0154 — sign in with an email address; usernames removed. The pages
// as the owner approved them (local/canvases/email-sign-in-v3.html), read
// off the rendered page: the Email box, "Confirm password" wherever a
// password is typed a second time, the sign-in error and the taken-name
// words, the reset page's email above its boxes, the Account page's Email
// line, the confirmation link's page, and on Admin the invitation hint and
// the list of accounts to fix before the switch.

import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthState } from "./auth";
import { EMPTY_LOBBY, type LobbyState } from "./lobby";
import { forgetKept } from "./kept";

const held: { auth: AuthState; lobby: LobbyState; signIn: () => Promise<unknown> } = vi.hoisted(
  () => ({
    auth: { status: "loading" },
    lobby: {} as LobbyState,
    signIn: () => Promise.resolve(null),
  }),
);

vi.mock("./AuthContext", () => ({
  useAuth: () => ({
    state: held.auth,
    signIn: held.signIn,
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

import { AccountPage } from "./AccountPage";
import AdminPage from "./AdminPage";
import { ConfirmEmailPage } from "./ConfirmEmailPage";
import { JoinPage } from "./JoinPage";
import { LoginPage } from "./LoginPage";
import { ResetPage } from "./ResetPage";

const json = (body: unknown, status = 200) =>
  Promise.resolve(
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }),
  );

/** A fetch answering by address; anything else is a 404. */
function serve(routes: Record<string, () => Promise<Response>>) {
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) => (routes[url] ?? (() => json({ detail: "no" }, 404)))()),
  );
}

const page = (element: React.ReactElement, path = "/") =>
  render(<MemoryRouter initialEntries={[path]}>{element}</MemoryRouter>);

const settle = () =>
  act(async () => {
    for (let i = 0; i < 10; i++) await Promise.resolve();
  });

beforeEach(() => {
  forgetKept();
  held.auth = { status: "anonymous" };
  held.lobby = EMPTY_LOBBY;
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

describe("spec 0154: the pages", () => {
  it("Sign In asks for the Email, and a wrong one says the owner's words", async () => {
    held.signIn = () =>
      Promise.resolve({
        errorCode: "INVALID_CREDENTIALS",
        detail: "The email or password you entered is incorrect.",
      });
    serve({});
    page(<LoginPage />);
    expect(screen.queryByLabelText("Username")).toBeNull();
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "pat@example.com" } });
    fireEvent.change(screen.getByLabelText("Password", { exact: true }), {
      target: { value: "wrong" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByText("The email or password you entered is incorrect.")).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>("Email").value).toBe("pat@example.com");
    expect(document.body.textContent).not.toMatch(/username/i);
  });

  it("Create Your Account: the invited Email, not editable; Confirm password; a taken name under its box", async () => {
    window.location.hash = "#a-token";
    serve({
      "/api/auth/join/peek": () => json({ email: "aerri@example.com", invitedBy: "Pat" }),
      "/api/auth/join": () =>
        json(
          {
            errorCode: "DISPLAY_NAME_TAKEN",
            detail: "Someone already uses that name. Try another.",
          },
          409,
        ),
    });
    page(<JoinPage />);
    const email = await screen.findByLabelText<HTMLInputElement>("Email");
    expect(email.value).toBe("aerri@example.com");
    expect(email.readOnly).toBe(true);
    expect(screen.queryByLabelText("Username")).toBeNull();
    expect(screen.getByLabelText("Confirm password")).toBeTruthy();
    expect(screen.queryByLabelText("Password again")).toBeNull();
    // Spec 0154: the button's reminder says "confirm password".
    expect(screen.getByText("confirm password")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Display name"), { target: { value: "Cory" } });
    fireEvent.change(screen.getByLabelText("Password", { exact: true }), {
      target: { value: "a long enough password" },
    });
    fireEvent.change(screen.getByLabelText("Confirm password"), {
      target: { value: "a long enough password" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
    const taken = await screen.findByText("Someone already uses that name. Try another.");
    expect(taken.closest("#join-name-hint")).toBeTruthy();
    // Another name clears it.
    fireEvent.change(screen.getByLabelText("Display name"), { target: { value: "Cory B" } });
    expect(screen.queryByText("Someone already uses that name. Try another.")).toBeNull();
    expect(document.body.textContent).not.toMatch(/username/i);
  });

  it("Choose a New Password shows the account's email above its boxes, and Confirm password", async () => {
    window.location.hash = "#a-token";
    serve({ "/api/auth/reset/peek": () => json({ email: "aerri@example.com" }) });
    page(<ResetPage />);
    expect(await screen.findByText("aerri@example.com")).toBeTruthy();
    expect(screen.getByLabelText("New password")).toBeTruthy();
    expect(screen.getByLabelText("Confirm password")).toBeTruthy();
    expect(screen.queryByText(/New password again/)).toBeNull();
  });

  it("the Account page: Email where the username was; Change sends a link and changes nothing yet", async () => {
    held.auth = {
      status: "authenticated",
      user: { userId: "u-pat", email: "pat@example.com", displayName: "Pat", role: "PLAYER" },
    };
    serve({
      "/api/auth/email": () => json({ email: "pat@example.com" }),
    });
    page(<AccountPage />);
    await settle();
    expect(screen.getByText("Email:", { exact: false }).textContent).toBe("Email: pat@example.com");
    expect(screen.getByLabelText("Confirm password")).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/username/i);

    vi.stubGlobal(
      "fetch",
      vi.fn((url: string, init?: RequestInit) =>
        url === "/api/auth/email" && init?.method === "POST"
          ? json({ email: "pat@example.com", sentTo: "pat.new@example.com" }, 202)
          : json({ email: "pat@example.com" }),
      ),
    );
    const panel = screen.getByRole("region", { name: "Email" });
    fireEvent.change(within(panel).getByLabelText("Email address", { exact: true }), {
      target: { value: "pat.new@example.com" },
    });
    fireEvent.click(within(panel).getByRole("button", { name: "Change email" }));
    expect(
      await within(panel).findByText(
        "We sent a link to pat.new@example.com. Your email changes when you click it.",
      ),
    ).toBeTruthy();
    expect(
      within(panel).getByLabelText<HTMLInputElement>("Email address", { exact: true }).value,
    ).toBe("pat@example.com");
  });

  it("the confirmation link's page says the new email, or that the link no longer works", async () => {
    window.location.hash = "#a-code";
    serve({ "/api/auth/email/confirm": () => json({ email: "pat.new@example.com" }) });
    const done = page(<ConfirmEmailPage />);
    expect(
      await screen.findByText("Your Proxic Arena email is now pat.new@example.com."),
    ).toBeTruthy();
    done.unmount();

    window.location.hash = "#used";
    serve({ "/api/auth/email/confirm": () => json({ errorCode: "CONFIRM_INVALID" }, 410) });
    page(<ConfirmEmailPage />);
    expect(await screen.findByRole("heading", { name: "This link no longer works" })).toBeTruthy();
  });
});

describe("spec 0154: Admin", () => {
  const account = (over: Record<string, unknown>) => ({
    userId: "u-x",
    displayName: "X",
    role: "PLAYER",
    status: "ACTIVE",
    sessions: 0,
    lastSignInAt: null,
    lastAdmin: false,
    email: "x@example.com",
    computers: 0,
    ...over,
  });

  const admin = (beforeEmailSignIn: unknown) => {
    held.auth = {
      status: "authenticated",
      user: { userId: "u-me", displayName: "RudeLeft", role: "ADMIN" },
    };
    serve({
      "/api/admin/accounts": () =>
        json({
          accounts: [
            account({ userId: "u-me", displayName: "RudeLeft", role: "ADMIN", lastAdmin: true }),
            account({ userId: "u-pat", displayName: "Pat", email: null }),
          ],
          beforeEmailSignIn,
        }),
      "/api/admin/invites": () => json({ invites: [], emailReady: true }),
    });
    return render(
      <MemoryRouter initialEntries={["/admin"]}>
        <AdminPage />
      </MemoryRouter>,
    );
  };

  it("lists the accounts to fix before email sign-in, and nothing once switched", async () => {
    admin([
      { userId: "u-pat", displayName: "Pat", status: "ACTIVE", reason: "NO_EMAIL", with: [] },
      {
        userId: "u-sam",
        displayName: "Sam",
        email: "s@example.com",
        status: "DISABLED",
        reason: "SHARED_EMAIL",
        with: ["Kim"],
      },
    ]);
    await settle();
    const list = screen.getByRole("region", { name: "Before Email Sign-In" });
    expect(within(list).getByText("No email", { selector: ".pa-admin-switch-why" })).toBeTruthy();
    expect(within(list).getByText("Shares an email with Kim")).toBeTruthy();
    expect(within(list).getByText("Disabled")).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/username/i);
    document.body.innerHTML = "";
    forgetKept();

    admin(null);
    await settle();
    expect(screen.queryByRole("region", { name: "Before Email Sign-In" })).toBeNull();
  });

  it("the invitation hint is the owner's: They choose a display name and password.", async () => {
    admin(null);
    await settle();
    fireEvent.click(screen.getByRole("button", { name: "+ Invite" }));
    expect(
      await screen.findByText(
        "They get an email with a link that works once, for 48 hours. They choose a display name and password.",
      ),
    ).toBeTruthy();
  });
});
