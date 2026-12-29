// @vitest-environment jsdom

// Sign in says why you were signed out.

import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider, useAuth } from "./AuthContext";
import { apiFetch, type AuthState } from "./auth";
import { endEarly } from "../early/early";
import { SEARCH_KEY } from "../base/keptSearchKey";
import { useSignOutSoon } from "./signOutSoon";

let seen: AuthState;
let signOut: ReturnType<typeof useAuth>["signOut"];
function See() {
  const auth = useAuth();
  seen = auth.state;
  signOut = auth.signOut;
  return null;
}

const user = { userId: "u", displayName: "Pat", role: "PLAYER" };
let who: () => Response;
const signedIn = () =>
  new Response(JSON.stringify({ authenticated: true, user }), {
    headers: { "Content-Type": "application/json" },
  });
const nobody = () => new Response(null, { status: 204 });
const cookie = (there: boolean) => {
  document.cookie = `proxicarena_csrf=${there ? "t" : "; max-age=0"}`;
};
const settle = () =>
  act(async () => {
    for (let i = 0; i < 12; i++) await Promise.resolve();
  });

beforeEach(async () => {
  endEarly();
  cookie(true);
  who = signedIn;
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) =>
      Promise.resolve(
        url === "/api/auth/me" ? who() : new Response("{}", { status: url === "/ok" ? 200 : 401 }),
      ),
    ),
  );
  render(
    <AuthProvider>
      <See />
    </AuthProvider>,
  );
  await settle();
  expect(seen.status).toBe("authenticated");
});
afterEach(() => {
  cookie(false);
  window.localStorage.clear();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

describe("a session ended from elsewhere", () => {
  it("the next refused request signs out, and says it expired", async () => {
    who = nobody;
    await act(async () => void (await apiFetch("/api/decks")));
    await settle();
    expect(seen).toEqual({ status: "anonymous", reason: "expired" });
  });

  it("signed out in another tab: signed out here too, with nothing said to have expired", async () => {
    cookie(false);
    who = nobody;
    await act(async () => void (await apiFetch("/api/decks")));
    await settle();
    expect(seen).toEqual({ status: "anonymous" });
  });

  it("a server that can't say who you are signs nobody out", async () => {
    who = () => new Response("{}", { status: 503 });
    await act(async () => void (await apiFetch("/api/decks")));
    await settle();
    expect(seen.status).toBe("authenticated");
  });

  it("somebody else signed in from another tab: this one is theirs, without the first one's search", async () => {
    window.localStorage.setItem(SEARCH_KEY, '{"searched":"Pat\'s"}');
    who = () =>
      new Response(
        JSON.stringify({
          authenticated: true,
          user: { ...user, userId: "u2", displayName: "Sam" },
        }),
        { headers: { "Content-Type": "application/json" } },
      );
    await act(async () => void (await apiFetch("/api/decks")));
    await settle();
    expect(seen.status === "authenticated" && seen.user.displayName).toBe("Sam");
    expect(window.localStorage.getItem(SEARCH_KEY)).toBeNull();
  });

  it("leaving the page while it says it is signing you out signs you out at once", async () => {
    function Leaving() {
      const signOutSoon = useSignOutSoon();
      return <button onClick={signOutSoon}>Everywhere</button>;
    }
    const page = (there: boolean) => (
      <AuthProvider>
        <See />
        {there && <Leaving />}
      </AuthProvider>
    );
    const view = render(page(true));
    await settle();
    fireEvent.click(view.getByText("Everywhere"));
    expect(seen.status).toBe("authenticated");
    view.rerender(page(false));
    await settle();
    expect(seen).toEqual({ status: "anonymous" });
  });

  it("a wrong current password is a 401 too, and changes nothing", async () => {
    await act(async () => void (await apiFetch("/api/auth/password")));
    await settle();
    expect(seen.status).toBe("authenticated");
  });

  it("signing out yourself says nothing of the kind; the notice's button does", async () => {
    await act(async () => void (await signOut()));
    expect(seen).toEqual({ status: "anonymous" });
    await act(async () => void (await signOut("expired")));
    expect(seen).toEqual({ status: "anonymous", reason: "expired" });
  });
});

describe("opening the page after it ended", () => {
  it.each([
    ["the cookie left behind: expired", true, "expired"],
    ["no cookie: never signed in, or signed out", false, undefined],
  ])("%s", async (_, there, reason) => {
    document.body.innerHTML = "";
    endEarly();
    cookie(there);
    who = nobody;
    render(
      <AuthProvider>
        <See />
      </AuthProvider>,
    );
    await settle();
    expect(seen.status === "anonymous" && seen.reason).toBe(reason ?? undefined);
  });
});

// The owner's choice: Admin isn't an option for a player, also when
// the role is taken away while the page is open.
describe("a refusal from the administrators' pages", () => {
  const as = (role: "PLAYER" | "ADMIN") => () =>
    new Response(JSON.stringify({ authenticated: true, user: { ...user, role } }), {
      headers: { "Content-Type": "application/json" },
    });
  const role = () => (seen.status === "authenticated" ? seen.user.role : seen.status);

  it("asks again who you are: no longer an administrator, the page knows at once", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) =>
        Promise.resolve(url === "/api/auth/me" ? who() : new Response("{}", { status: 403 })),
      ),
    );
    who = as("ADMIN");
    document.body.innerHTML = "";
    endEarly();
    render(
      <AuthProvider>
        <See />
      </AuthProvider>,
    );
    await settle();
    expect(role()).toBe("ADMIN");
    // Refused for another reason: still an administrator, and nothing changes.
    await act(async () => void (await apiFetch("/api/admin/accounts")));
    await settle();
    expect(role()).toBe("ADMIN");
    who = as("PLAYER");
    await act(async () => void (await apiFetch("/api/admin/accounts")));
    await settle();
    expect(role()).toBe("PLAYER");
  });
});
