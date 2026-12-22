// @vitest-environment jsdom

import { afterEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pageTitleOf, setTitleCount, setTitlePage } from "./tabTitle";

/** Spec 0244 (Decision 107 S3) -- the browser tab says its page first, then the app. */
describe("the tab's name", () => {
  afterEach(() => {
    setTitleCount("chat", 0);
    setTitleCount("questions", 0);
    setTitlePage(null);
  });

  it("is the page, then Proxic Arena, with what waits in front", () => {
    setTitlePage(pageTitleOf("/decks"));
    expect(document.title).toBe("Deck Depot - Proxic Arena");
    setTitleCount("chat", 2);
    expect(document.title).toBe("(2) Deck Depot - Proxic Arena");
    // Unread chat and waiting questions count together.
    setTitleCount("questions", 1);
    expect(document.title).toBe("(3) Deck Depot - Proxic Arena");
    setTitleCount("questions", 0);
    setTitlePage(pageTitleOf("/game"));
    expect(document.title).toBe("(2) Your Game - Proxic Arena");
  });

  it("every page has one, and an address that isn't a page has none", () => {
    const routes = readFileSync(join(__dirname, "routes.tsx"), "utf8");
    const paths = [...routes.matchAll(/path="(\/[^"]*)"/g)].map((m) => m[1]!);
    expect(paths.length).toBeGreaterThan(8);
    for (const path of paths) {
      if (path === "/" || path.startsWith("/dev/")) continue;
      expect(pageTitleOf(path.replace(/:\w+/, "r-1")), path).not.toBeNull();
    }
    expect(pageTitleOf("/hall/")).toBe("Hall of Champions");
    expect(pageTitleOf("/status")).toBeNull();
  });
});
