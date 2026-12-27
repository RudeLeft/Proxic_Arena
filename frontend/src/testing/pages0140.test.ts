// Spec 0140 -- page fixes after 1.81.0.
//
// F-0140-A: no page outside the game draws a page sub-line (`.pa-page-sub`)
// or a panel note (`.pa-panel-note`), other than the chat's unread count.
// Every page file (everything but battlefield/, the game screen) is read, so
// a line cannot come back in a new place unseen. The browser half is in
// e2e/pages0140.spec.ts.
//
// The other acceptance tests are with their pages: F-0140-B hall0134,
// F-0140-C lobby0133 and account0138, F-0140-D and E depot0137.

import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const here = fileURLToPath(new URL("..", import.meta.url));
const read = (path: string) => readFileSync(`${here}${path}`, "utf8");

/** Every page file: .tsx in any folder under src/, tests and search/ left out (battlefield/ is the game). */
const PAGE_FILES = readdirSync(here, { recursive: true, encoding: "utf8" })
  .map((f) => f.replace(/\\/g, "/"))
  .filter((f) => f.endsWith(".tsx") && !/^(battlefield|search)\//.test(f))
  .filter((f) => !/\.test\.tsx$/.test(f));

/** The one panel note allowed, and why: a notice, not explanation. */
const ALLOWED_NOTE = `<span className="pa-panel-note pa-chat-unread">`;

describe("F-0140-A: titles stand alone on every page outside the game", () => {
  it("reads the pages it should (the Lobby, Hall, Deck Depot, Account, Admin, /status)", () => {
    for (const page of [
      "lobby/LobbyPage.tsx",
      "lobby/LobbyChat.tsx",
      "hall/HallPage.tsx",
      "depot/DecksPage.tsx",
      "account/AccountPage.tsx",
      "account/AccountEmail.tsx",
      "admin/AdminPage.tsx",
      "admin/AdminEmail.tsx",
      "admin/AdminInvites.tsx",
      "admin/AdminRecords.tsx",
      "admin/AdminReports.tsx",
    ]) {
      expect(PAGE_FILES).toContain(page);
    }
  });

  it("no page file draws a sub-line", () => {
    const drawn = PAGE_FILES.filter((f) => read(f).includes("pa-page-sub"));
    expect(drawn).toEqual([]);
  });

  it("no page file draws a panel note, but the chat's unread count", () => {
    const notes: string[] = [];
    for (const f of PAGE_FILES) {
      const source = read(f);
      let at = source.indexOf("pa-panel-note");
      while (at >= 0) {
        const line = source.slice(source.lastIndexOf("\n", at) + 1, source.indexOf("\n", at));
        if (!(f === "lobby/LobbyChat.tsx" && line.trim().startsWith(ALLOWED_NOTE))) {
          notes.push(`${f}: ${line.trim()}`);
        }
        at = source.indexOf("pa-panel-note", at + 1);
      }
    }
    expect(notes).toEqual([]);
    // And the allowed one is still there: the unread count stays (owner 2026-12-03).
    expect(read("lobby/LobbyChat.tsx")).toContain(ALLOWED_NOTE);
  });
});
