// Spec 0020 F-0020-A — every page's pictures use the lobby's two sizes:
// ICON (40) in lists, SEAT_AVATAR (56) for featured players; since spec
// 0158 the chat's own CHAT_FACE (28). The Account page's picture editor is a
// preview, not a list, so it is left out.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CHAT_FACE, ICON, SEAT_AVATAR } from "./lobbyView";

const PAGES = ["LobbyPage.tsx", "LobbyChat.tsx", "HallPage.tsx", "AdminPage.tsx", "DecksPage.tsx"];

describe("picture sizes (F-0020-A)", () => {
  it("are the lobby's two", () => {
    expect([ICON, SEAT_AVATAR]).toEqual([40, 56]);
  });

  it.each(PAGES)("%s uses only ICON or SEAT_AVATAR", (page) => {
    const source = readFileSync(join(__dirname, page), "utf8");
    const sizes = [...source.matchAll(/<Avatar\b[^>]*?\bsize=\{([^}]+)\}/gs)].map((m) => m[1]);
    expect(sizes.length).toBeGreaterThan(0);
    // Spec 0158 (owner 2026-12-06, look A): the chat has its own, smaller pictures.
    const allowed = page === "LobbyChat.tsx" ? ["CHAT_FACE"] : ["ICON", "SEAT_AVATAR"];
    expect(sizes.filter((size) => !allowed.includes(size!))).toEqual([]);
  });

  it("the chat's pictures are 28 px (spec 0158, look A)", () => {
    expect(CHAT_FACE).toBe(28);
  });

  it("the leaderboard's deck icon is the size of the player's picture (owner 2026-10-28)", () => {
    const source = readFileSync(join(__dirname, "HallPage.tsx"), "utf8");
    const sizes = [...source.matchAll(/<DeckIcon\b[^>]*?\bsize=\{([^}]+)\}/gs)].map((m) => m[1]);
    expect(sizes).toEqual(["ICON"]);
  });
});
