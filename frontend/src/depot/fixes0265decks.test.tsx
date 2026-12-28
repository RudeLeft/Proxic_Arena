// @vitest-environment jsdom

// Spec 0265 item 5d (Decision 132 Q3 A, Canvas 63) -- "Not playable yet"
// leaves the card's picture in Deck Depot: the words end the card's name line,
// in red, and the picture is greyed a little. Read off the real page, with its
// own style sheets, as a player sees it (TEST-014).
//
// F-0265-5d  the picture holds no words; the name line ends in red "Not
//            playable yet"; the picture is greyed.

import { act, render } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_LOBBY } from "../lobby/state";
import { forgetKept } from "../early/kept";
import { appCss } from "../testing/test-css";
import { wordsOf } from "../testing/test-screen";

vi.mock("../shell/LobbyConnection", () => ({
  useLobbyConnection: () => ({ lobby: EMPTY_LOBBY, setLobby: () => {}, send: () => {} }),
}));
vi.mock("../account/AuthContext", () => ({
  useAuth: () => ({
    state: { status: "authenticated", user: { userId: "u-me", displayName: "Me" } },
    signOut: () => Promise.resolve(),
    setUser: () => {},
  }),
}));

import DecksPage from "./DecksPage";

const json = (body: unknown) =>
  Promise.resolve(
    new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } }),
  );
const settle = () =>
  act(async () => {
    for (let i = 0; i < 8; i++) await Promise.resolve();
  });

/** The page's own colours and sheet, as the browser has them. */
const sheet = (file: string) => readFileSync(join(__dirname, "..", file), "utf8");

beforeEach(() => {
  forgetKept();
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  const style = document.createElement("style");
  style.textContent = sheet("battlefield/look/colours.css") + appCss();
  document.head.append(style);
});
afterEach(() => {
  vi.unstubAllGlobals();
  document.head.innerHTML = "";
  document.body.innerHTML = "";
});

const entry = (lineNumber: number, cardName: string, notPlayable: boolean) => ({
  lineNumber,
  quantity: 4,
  cardName,
  resolutionStatus: "RESOLVED",
  category: "CREATURE" as const,
  artUrl: `/art/${lineNumber}.webp`,
  notPlayable,
});

describe("F-0265-5d · Deck Depot: 'Not playable yet' under the picture, not on it", () => {
  it("the picture holds no words; the name line ends in red; the picture is greyed", async () => {
    vi.stubGlobal("fetch", (url: string) =>
      url === "/api/decks"
        ? json({ mine: [], sharedWithMe: [] })
        : /\/api\/decks\/d-oracle$/.test(url)
          ? json({
              access: "OWNER",
              ownerDisplayName: "Me",
              deckId: "d-oracle",
              displayName: "interaction-deck",
              totalCards: 8,
              distinctCards: 2,
              importedAt: "2026-12-18T00:00:00Z",
              entries: [entry(1, "Raging Goblin", false), entry(2, "Oracle of the Alpha", true)],
            })
          : json({ shares: [], candidates: [] }),
    );
    render(
      <MemoryRouter initialEntries={["/decks?deck=d-oracle"]}>
        <DecksPage />
      </MemoryRouter>,
    );
    await settle();
    const [goblin, oracle] = [...document.querySelectorAll<HTMLElement>(".pa-card-grid figure")];
    const nameLine = (card: HTMLElement) => card.querySelector("figcaption")!;
    const picture = (card: HTMLElement) => card.querySelector<HTMLElement>(".pa-card-art img")!;

    // Over the picture: only the copies coin. The name line: the name, then the words.
    expect(wordsOf(oracle!)).toBe("4 Oracle of the Alpha Not playable yet");
    expect(wordsOf(nameLine(oracle!))).toBe("Oracle of the Alpha Not playable yet");
    const words = nameLine(oracle!).lastElementChild!;
    expect(wordsOf(words)).toBe("Not playable yet");
    // Red: the game's red, as the red line under the deck's name.
    expect(getComputedStyle(words).color).toBe("rgb(224, 90, 74)");
    const deckLine = [...document.querySelectorAll("span")].find((s) =>
      wordsOf(s).startsWith("Can't be played yet:"),
    )!;
    expect(getComputedStyle(words).color).toBe(getComputedStyle(deckLine).color);
    expect(getComputedStyle(picture(oracle!)).filter).toMatch(/saturate\(/);

    // A playable card: its name alone, its picture as it is.
    expect(wordsOf(nameLine(goblin!))).toBe("Raging Goblin");
    expect(getComputedStyle(picture(goblin!)).filter).not.toMatch(/saturate\(/);
  });
});
