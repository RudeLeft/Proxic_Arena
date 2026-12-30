// @vitest-environment jsdom

// The setup page of a new install: what a person sees and sends.

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, expect, it, vi } from "vitest";

const signedIn = vi.hoisted(() => vi.fn());
vi.mock("./AuthContext", () => ({ useAuth: () => ({ signedIn }) }));

import { SetupPage } from "./SetupPage";

const sent: unknown[] = [];

function open(status: number, answer: unknown, hash = "") {
  window.location.hash = hash;
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string, init: RequestInit) => {
      sent.push(url, JSON.parse(init.body as string));
      return Promise.resolve(new Response(JSON.stringify(answer), { status }));
    }),
  );
  render(
    <MemoryRouter>
      <SetupPage />
    </MemoryRouter>,
  );
}

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label, { exact: true }), { target: { value } });
const button = () => screen.getByRole<HTMLButtonElement>("button", { name: "Create Account" });

function fill() {
  type("Email", "you@example.com");
  type("Display Name", "RudeLeft");
  type("Password", "a perfectly fine passphrase");
  type("Confirm Password", "a perfectly fine passphrase");
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.location.hash = "";
  sent.length = 0;
  signedIn.mockClear();
});

it("fills in the code the Windows file brings, and makes the account", async () => {
  open(201, { user: { displayName: "RudeLeft" } }, "#K7QM-4XPD-92HT");
  expect(screen.getByRole("heading", { name: "Set Up Proxic Arena" })).toBeTruthy();
  expect(screen.getByLabelText<HTMLInputElement>("Setup Code").value).toBe("K7QM-4XPD-92HT");
  expect(button().disabled).toBe(true);
  fill();
  await act(async () => {
    fireEvent.click(button());
    await Promise.resolve();
  });
  expect(sent).toEqual([
    "/api/setup",
    {
      code: "K7QM-4XPD-92HT",
      email: "you@example.com",
      displayName: "RudeLeft",
      password: "a perfectly fine passphrase",
    },
  ]);
  expect(signedIn).toHaveBeenCalledWith({ displayName: "RudeLeft" });
});

it("says what is missing, and a wrong code in the server's words", async () => {
  open(422, { errorCode: "WRONG_SETUP_CODE", detail: "That setup code isn't right." });
  fill();
  expect(screen.getByText("the setup code")).toBeTruthy();
  type("Setup Code", "AAAA-AAAA-AAAA");
  fireEvent.click(button());
  expect(await screen.findByText("That setup code isn't right.")).toBeTruthy();
  expect(signedIn).not.toHaveBeenCalled();
});
