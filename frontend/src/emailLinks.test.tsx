// @vitest-environment jsdom

// The pages an emailed link opens (an invitation, a password reset): an
// answer the page cannot read says the link was not checked, and offers to
// try again.

import { act, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, expect, it, vi } from "vitest";

vi.mock("./AuthContext", () => ({
  useAuth: () => ({ state: { status: "anonymous" }, signedIn: () => {} }),
}));

import { JoinPage } from "./JoinPage";
import { ResetPage } from "./ResetPage";

afterEach(() => {
  vi.unstubAllGlobals();
  window.location.hash = "";
});

it.each([
  ["an invitation", JoinPage, "Create Your Account"],
  ["a password reset", ResetPage, "Choose a New Password"],
])("%s with a broken answer can be tried again", async (_, Page, form) => {
  window.location.hash = "#a-code";
  vi.stubGlobal(
    "fetch",
    vi.fn(() => Promise.resolve(new Response("<html>", { status: 200 }))),
  );
  render(
    <MemoryRouter>
      <Page />
    </MemoryRouter>,
  );
  await act(async () => {
    for (let i = 0; i < 12; i++) await Promise.resolve();
  });
  expect(screen.queryByRole("heading", { name: form })).toBeNull();
  expect(screen.getByRole("heading", { name: "That Did Not Work" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Try Again" })).toBeTruthy();
});
