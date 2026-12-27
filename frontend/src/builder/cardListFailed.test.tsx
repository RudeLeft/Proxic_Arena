// @vitest-environment jsdom
// Spec 0302 A2 -- the Deck Builder says when its card search cannot start, and
// Try Again starts it again.

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, expect, it, vi } from "vitest";
import DeckBuilderPage from "./DeckBuilderPage";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("says the card list could not be loaded when the search's file does not arrive", async () => {
  let started = 0;
  vi.stubGlobal(
    "Worker",
    class {
      onerror: (() => void) | null = null;
      constructor() {
        started += 1;
        if (started === 1) setTimeout(() => this.onerror?.(), 0);
      }
      postMessage() {}
      terminate() {}
    },
  );
  vi.stubGlobal("fetch", () => Promise.resolve(new Response(JSON.stringify({ decks: [] }))));
  render(
    <MemoryRouter>
      <DeckBuilderPage />
    </MemoryRouter>,
  );
  expect(screen.getByText(/^Loading the card list\./)).toBeDefined();
  await screen.findByText("The card list could not be loaded.");
  expect(screen.queryByText(/^Loading the card list\./)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Try Again" }));
  await screen.findByText(/^Loading the card list\./);
  expect(started).toBe(2);
});
