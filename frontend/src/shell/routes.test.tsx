// @vitest-environment jsdom

import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { AppRoutes } from "./routes";
import { AuthProvider } from "../account/AuthContext";

/**
 * Client-side routing — PHASE_01 §1.109, and the client half of
 * §1.27's SPA fallback.
 *
 * The server serves index.html for every unmatched path, so an
 * unknown route reaches React. If React then rendered one of its
 * pages for it, a typo'd URL would look like a working page.
 */
describe("routes", () => {
  beforeEach(() => {
    // App polls on mount; routing tests must not depend on a server.
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.reject(new Error("no server in this test"))),
    );
    vi.stubGlobal(
      "WebSocket",
      class {
        addEventListener() {}
        send() {}
        close() {}
      },
    );
  });

  function at(path: string) {
    // AuthProvider, because every route may ask who you are. main.tsx wraps the app
    // the same way; rendering routes without it was only ever
    // possible while no page cared about identity.
    return render(
      <AuthProvider>
        <MemoryRouter initialEntries={[path]}>
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>,
    );
  }

  /** PHASE_07 §7.62, the canvas's note f1: the address everyone types
   * lands on Sign in when signed out (and the Lobby when signed in). */
  it("sends an anonymous visitor from / to sign in", async () => {
    at("/");
    expect(await screen.findByRole("button", { name: "Sign In" })).toBeDefined();
  });

  // Spec 0244: the Server check page (/status) is gone, so its address is one of these.
  it.each(["/no/such/page", "/status"])("sends the unknown address %s home", async (path) => {
    // Owner 2026-10-24: no "Not found" placeholder for a stranger to read.
    at(path);
    expect(await screen.findByRole("button", { name: "Sign In" })).toBeDefined();
    expect(
      screen.queryByText(/Not found|Not implemented|Foundation Build|Rules engine/i),
    ).toBeNull();
  });

  /**
   * PHASE_05 AMENDMENT 4 — /play is the lobby now.
   *
   * This test used to assert the §1.105 placeholder ("no fake
   * gameplay"). That rule has not gone away: the 404 test above
   * is about where an unknown address goes, and the lobby is not a
   * mock — it renders what the server says and nothing else.
   *
   * What is worth asserting here instead is the gate. Every room
   * endpoint requires a session, so an anonymous visitor must meet
   * a login form rather than a page of 401s.
   */
  it("sends an anonymous visitor from /play to sign in", async () => {
    at("/play");
    // The form, not the heading: both say "Sign In".
    expect(await screen.findByRole("button", { name: "Sign In" })).toBeDefined();
  });

  function signedInAs(role: "PLAYER" | "ADMIN") {
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) =>
        url === "/api/auth/me"
          ? Promise.resolve(
              new Response(
                JSON.stringify({
                  authenticated: true,
                  user: { userId: "u-1", displayName: "Pat", role },
                }),
                { status: 200, headers: { "Content-Type": "application/json" } },
              ),
            )
          : Promise.reject(new Error("no server in this test")),
      ),
    );
  }

  // Decision 107 S3: Admin isn't an option for a player, whatever tab they type.
  it.each(["/admin", "/admin?tab=server", "/admin?tab=reports&report=3", "/status"])(
    "a player at %s lands in the Lobby, with no notice and nothing of Admin",
    async (path) => {
      signedInAs("PLAYER");
      const { container } = at(path);
      expect(
        await screen.findByRole("heading", { name: "Lobby" }, { timeout: 15_000 }),
      ).toBeDefined();
      expect(container.querySelector(".pa-admin")).toBeNull();
      expect(screen.queryByText(/administrators|Rules engine|Server and Checks|Forge/)).toBeNull();
    },
    20_000,
  );

  // Admin is a page loaded on demand, as the Lobby above: the same 15 s wait in a 20 s test
  // (the 1 s default ran out with every core busy, 2026-12-23).
  it("shows an administrator Server and Checks, with 'Rules engine' in plain words", async () => {
    signedInAs("ADMIN");
    at("/admin?tab=server");
    expect(
      (await screen.findAllByText("Rules engine", {}, { timeout: 15_000 })).length,
    ).toBeGreaterThan(0);
    expect(screen.queryByText(/Forge/)).toBeNull();
  }, 20_000);
});
