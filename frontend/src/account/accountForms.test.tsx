// @vitest-environment jsdom

// The Account page's forms: one press sends once, and a new email address
// shows once its link has been opened. The link's own page shows the address
// of whoever is signed in here, never another player's.

import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider, useAuth } from "./AuthContext";
import { endEarly } from "../early/early";
import { EMPTY_LOBBY } from "../lobby/state";

vi.mock("../shell/LobbyConnection", () => ({
  useLobbyConnection: () => ({ lobby: EMPTY_LOBBY, setLobby: () => {}, send: () => {} }),
}));

import { AccountPage } from "./AccountPage";
import { ConfirmEmailPage } from "./ConfirmEmailPage";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const soon = () => new Date(Date.now() + 3_600_000).toISOString();

let pat = { userId: "u-pat", email: "pat@example.com", displayName: "Pat", role: "PLAYER" };
let emailAnswer: object;
/** Every change sent, and how to answer it. */
let posts: { url: string; answer: (response: Response) => void }[];

const settle = () =>
  act(async () => {
    for (let i = 0; i < 15; i++) await Promise.resolve();
  });
const open = async (element: React.ReactElement) => {
  render(
    <MemoryRouter>
      <AuthProvider>{element}</AuthProvider>
    </MemoryRouter>,
  );
  await settle();
};
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const press = async (name: string) => {
  fireEvent.click(screen.getByRole("button", { name }));
  await settle();
};

beforeEach(() => {
  endEarly();
  posts = [];
  pat = { userId: "u-pat", email: "pat@example.com", displayName: "Pat", role: "PLAYER" };
  emailAnswer = { email: "pat@example.com", waiting: null };
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string, init?: RequestInit) => {
      if ((init?.method ?? "GET") !== "GET")
        return new Promise<Response>((answer) => posts.push({ url, answer }));
      if (url === "/api/auth/me") return Promise.resolve(json({ authenticated: true, user: pat }));
      if (url === "/api/auth/email") return Promise.resolve(json(emailAnswer));
      return Promise.resolve(json({}, 404));
    }),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  window.location.hash = "";
});

const emailPassword = (value: string) =>
  fireEvent.change(document.querySelector("#account-email-password")!, { target: { value } });

describe("a form being sent", () => {
  it("the password is sent once, and its button waits for the answer", async () => {
    await open(<AccountPage />);
    fireEvent.change(document.querySelector("#current")!, {
      target: { value: "a-test-passphrase" },
    });
    type("New Password", "another-passphrase");
    type("Confirm Password", "another-passphrase");
    await press("Change Password");
    await press("Change Password");
    expect(posts.map((p) => p.url)).toEqual(["/api/auth/password"]);
    posts[0]!.answer(json({ detail: "That is not your current password." }, 401));
    await settle();
    expect(screen.getByText("That is not your current password.")).toBeTruthy();
  });

  it("so is a new email address, and it can be sent again after a refusal", async () => {
    await open(<AccountPage />);
    type("Email Address", "pat.new@example.com");
    emailPassword("a-test-passphrase");
    await press("Change");
    await press("Change");
    expect(posts.map((p) => p.url)).toEqual(["/api/auth/email"]);
    posts[0]!.answer(json({ detail: "Not now." }, 409));
    await settle();
    await press("Change");
    expect(posts).toHaveLength(2);
  });

  it("a new email needs the current password, and a wrong one is typed again", async () => {
    await open(<AccountPage />);
    const box = () => document.querySelector<HTMLInputElement>("#account-email-password")!;
    type("Email Address", "pat.new@example.com");
    await press("Change");
    expect(posts).toHaveLength(0);
    emailPassword("not-it");
    await press("Change");
    expect(posts).toHaveLength(1);
    posts[0]!.answer(json({ detail: "That password is not correct." }, 401));
    await settle();
    expect(screen.getByText("That password is not correct.")).toBeTruthy();
    expect(box().value).toBe("");
    expect(screen.getByLabelText<HTMLInputElement>("Email Address").value).toBe(
      "pat.new@example.com",
    );
  });
});

describe("a new email address", () => {
  it("shows on coming back from its link, with the words that said it was sent gone", async () => {
    await open(<AccountPage />);
    type("Email Address", "pat.new@example.com");
    emailPassword("a-test-passphrase");
    await press("Change");
    posts[0]!.answer(json({ email: "pat@example.com", sentTo: "pat.new@example.com" }, 202));
    await settle();
    const sent = /We sent a link to pat\.new@example\.com/;
    expect(screen.getByText(sent)).toBeTruthy();
    // Back with the link not opened yet: still said, once.
    emailAnswer = {
      email: "pat@example.com",
      waiting: { email: "pat.new@example.com", expiresAt: soon() },
    };
    fireEvent.focus(window);
    await settle();
    expect(screen.getByText(sent)).toBeTruthy();
    expect(document.querySelector(".pa-email-waiting")).toBeNull();
    // Opened in another tab, and back.
    emailAnswer = { email: "pat.new@example.com", waiting: null };
    fireEvent.focus(window);
    await settle();
    expect(screen.getByLabelText<HTMLInputElement>("Email Address").value).toBe(
      "pat.new@example.com",
    );
    expect(screen.queryByText(sent)).toBeNull();
  });
});

describe("the email link's page, with a player signed in", () => {
  function Mine() {
    const { state } = useAuth();
    return <p>signed in: {state.status === "authenticated" ? state.user.email : state.status}</p>;
  }
  const visit = async (confirmed: string, meanwhile = () => {}) => {
    window.location.hash = "#a-code";
    await open(
      <>
        <ConfirmEmailPage />
        <Mine />
      </>,
    );
    meanwhile();
    posts[0]!.answer(json({ email: confirmed }));
    await settle();
    expect(screen.getByText(`Your Proxic Arena email is now ${confirmed}.`)).toBeTruthy();
  };

  it("another player's link leaves this player's address alone", async () => {
    await visit("ash@example.com");
    expect(screen.getByText("signed in: pat@example.com")).toBeTruthy();
  });

  it("their own link's new address is theirs at once", async () => {
    await visit("pat.new@example.com", () => {
      pat = { ...pat, email: "pat.new@example.com" };
    });
    expect(screen.getByText("signed in: pat.new@example.com")).toBeTruthy();
  });
});
