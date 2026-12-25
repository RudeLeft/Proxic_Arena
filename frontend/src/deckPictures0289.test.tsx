// @vitest-environment jsdom

// Spec 0289 (Canvas 90, Decision 167) -- Admin's Deck Pictures panel as the
// administrator reads and presses it: the report before anything changes,
// the work and what waits, and the old pictures asked about once more.

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { DeckPicturesPanel } from "./AdminDeckPictures";
import type { DeckPicturesState } from "./deckPictures";

const goblins = {
  name: "Rakdos Goblins",
  player: "Pat",
  pictures: 32,
  replaced: 32,
  notes: [
    "Mogg Fanatic (PMEI 1) has no picture. It becomes Mogg Fanatic (DDN 44), the newest English printing that has one.",
  ],
  done: false,
};
const elves = {
  name: "Old Elves",
  player: "RudeLeft",
  pictures: 30,
  replaced: 28,
  notes: [],
  done: false,
};
const base: DeckPicturesState = {
  ready: true,
  state: "NEW",
  at: null,
  depotDecks: 14,
  decks: [],
  swapped: 0,
  now: null,
  waiting: [],
  problem: null,
  oldBytes: null,
};
const checked: DeckPicturesState = {
  ...base,
  state: "CHECKED",
  at: new Date().toISOString(),
  decks: [goblins, elves],
  swapped: 1,
};

/** A server that gives [states] one after another, a press moving to the next. */
function server(...states: DeckPicturesState[]) {
  const presses: string[] = [];
  let at = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn((address: string, init?: RequestInit) => {
      if (init?.method === "POST") {
        presses.push(address.split("/").pop()!);
        at += 1;
      }
      return Promise.resolve(new Response(JSON.stringify(states[at]), { status: 200 }));
    }),
  );
  return presses;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("checks first and lists every deck, then replaces only when told to", async () => {
  const presses = server(base, checked, { ...checked, state: "WORKING", now: "Old Elves" });
  render(<DeckPicturesPanel />);
  expect(await screen.findByText("14 decks are in Deck Depot.")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Check the Decks" }));
  expect(
    await screen.findByText("2 decks checked. 60 of 62 pictures would be replaced."),
  ).toBeTruthy();
  expect(screen.getByText("Nothing has changed yet. 1 card would change printing.")).toBeTruthy();
  expect(screen.getByText("Rakdos Goblins")).toBeTruthy();
  expect(screen.getByText("Old Elves")).toBeTruthy();
  expect(screen.getByText("28 of 30")).toBeTruthy();
  expect(screen.getByText(goblins.notes[0]!)).toBeTruthy();
  expect(presses).toEqual(["check"]);
  fireEvent.click(screen.getByRole("button", { name: "Replace the Pictures" }));
  expect(await screen.findByText("Now: Old Elves.")).toBeTruthy();
  expect(presses).toEqual(["check", "start"]);
});

it("says how far it is, and which deck waits for its game", async () => {
  const one = { ...goblins, done: true };
  server({ ...checked, state: "WORKING", decks: [one, elves], waiting: ["Old Elves"] });
  render(<DeckPicturesPanel />);
  expect(await screen.findByText("1 of 2 decks done")).toBeTruthy();
  expect(screen.getByText("50.0%")).toBeTruthy();
  expect(screen.getByText("Old Elves waits for its game to end.")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Stop" })).toHaveProperty("disabled", false);
});

it("asks once more before the old pictures are put back or deleted", async () => {
  const done: DeckPicturesState = {
    ...checked,
    state: "DONE",
    decks: [goblins, elves].map((d) => ({ ...d, done: true })),
    oldBytes: 96_000_000,
  };
  const presses = server(done, { ...done, oldBytes: null });
  render(<DeckPicturesPanel />);
  expect(await screen.findByText("2 decks have the sharp pictures.")).toBeTruthy();
  expect(
    screen.getByText("The old pictures take 96 MB. They stay until you delete them."),
  ).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Put the Old Pictures Back" }));
  fireEvent.click(screen.getByRole("button", { name: "Keep the Sharp Ones" }));
  fireEvent.click(screen.getByRole("button", { name: "Delete the Old Pictures" }));
  expect(presses).toEqual([]);
  fireEvent.click(screen.getByRole("button", { name: "Delete Them" }));
  expect(await screen.findByText("The old pictures are deleted.")).toBeTruthy();
  expect(presses).toEqual(["delete-old"]);
  expect(screen.queryByRole("button", { name: "Put the Old Pictures Back" })).toBeNull();
});

it("waits until every card picture is copied", async () => {
  server({ ...base, ready: false });
  render(<DeckPicturesPanel />);
  expect(
    await screen.findByText("The decks can be checked when every card picture is copied."),
  ).toBeTruthy();
  expect(screen.getByRole("button", { name: "Check the Decks" })).toHaveProperty("disabled", true);
});
