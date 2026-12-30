// @vitest-environment jsdom

// Admin's Web Address box on a new install: saved only when the server says
// the address reaches it, and then the browser goes there to sign in.

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { WebAddressPanel } from "./AdminWebAddress";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function box(status: number, answer: unknown, saved = false) {
  const fetched = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(() =>
    Promise.resolve(new Response(JSON.stringify(answer), { status })),
  );
  vi.stubGlobal("fetch", fetched);
  const went = vi.fn();
  const origin = saved ? "https://arena.example.com" : "http://192.168.1.20:8765";
  render(<WebAddressPanel address={{ origin, saved }} onSaved={went} />);
  return { fetched, went };
}

const save = () => {
  fireEvent.change(screen.getByLabelText("Web Address"), {
    target: { value: "arena.example.com" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Check and Save" }));
};

it("saves the address and goes to sign in there", async () => {
  const { fetched, went } = box(200, { origin: "https://arena.example.com", saved: true });
  expect(screen.getByText(/You can play at home now/)).toBeTruthy();
  save();
  await waitFor(() => expect(went).toHaveBeenCalledWith("https://arena.example.com/login"));
  expect(fetched.mock.calls[0]?.[0]).toBe("/api/admin/web-address");
  expect(fetched.mock.calls[0]?.[1].body).toBe('{"address":"arena.example.com"}');
});

it("stays, and says why, when the address doesn't reach this Arena", async () => {
  const { went } = box(422, { detail: "https://arena.example.com doesn't reach this Arena yet." });
  save();
  expect(await screen.findByText(/doesn't reach this Arena yet/)).toBeTruthy();
  expect(went).not.toHaveBeenCalled();
});

it("shows the saved address, without the words about playing at home", () => {
  box(200, {}, true);
  expect(screen.getByLabelText<HTMLInputElement>("Web Address").value).toBe(
    "https://arena.example.com",
  );
  expect(screen.queryByText(/You can play at home now/)).toBeNull();
});
