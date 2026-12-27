// @vitest-environment jsdom

// The header's Sign Out: one that did not work says so and can be pressed again.

import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { endEarly } from "../early/early";
import { EMPTY_LOBBY, type LobbyState } from "../lobby/lobby";

const held = vi.hoisted(() => ({ use: (): unknown => null }));
vi.mock("./LobbyConnection", () => ({
  LobbyConnectionProvider: ({ children }: { children: React.ReactNode }) => children,
  useLobbyConnection: () => held.use(),
}));

import { AuthProvider } from "../account/AuthContext";
import { Shell } from "./Shell";

let signOutWorks = false;

function Page() {
  const [lobby, setLobby] = useState<LobbyState>({ ...EMPTY_LOBBY, connection: "open" });
  held.use = () => ({ lobby, setLobby, send: () => {} });
  return (
    <AuthProvider>
      <MemoryRouter initialEntries={["/account"]}>
        <Routes>
          <Route element={<Shell />}>
            <Route path="/account" element={<h1>Account</h1>} />
          </Route>
          <Route path="/login" element={<h1>Sign In</h1>} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>
  );
}
const settle = () =>
  act(async () => {
    for (let i = 0; i < 15; i++) await Promise.resolve();
  });
const button = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });

beforeEach(async () => {
  endEarly();
  signOutWorks = false;
  const user = { userId: "u-pat", displayName: "Pat", role: "PLAYER" };
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) => {
      if (url === "/api/auth/me")
        return Promise.resolve(new Response(JSON.stringify({ authenticated: true, user })));
      if (url === "/api/auth/logout" && signOutWorks)
        return Promise.resolve(new Response(null, { status: 204 }));
      return Promise.reject(new TypeError("Failed to fetch"));
    }),
  );
  render(<Page />);
  await settle();
});
afterEach(() => vi.unstubAllGlobals());

it("Sign Out that did not work says so, and works when pressed again", async () => {
  fireEvent.click(button("Sign Out"));
  await settle();
  expect(screen.getByRole("heading", { name: "Account" })).toBeTruthy();
  expect(screen.getByText("That Didn't Work")).toBeTruthy();
  expect(screen.getByText("Try again in a moment.")).toBeTruthy();
  signOutWorks = true;
  fireEvent.click(button("Sign Out"));
  await settle();
  expect(screen.getByRole("heading", { name: "Sign In" })).toBeTruthy();
});
