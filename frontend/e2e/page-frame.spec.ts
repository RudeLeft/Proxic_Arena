// Spec 0160 -- one page frame (owner, 2026-12-07, by prompt), against the
// real stack.
//
// F-0160-A: at 1920x1080 the Lobby, the Hall of Champions, the Deck Depot,
// Account and Admin put their page title and their first box at exactly the
// same left and top (not even 1 px apart), 24 px below the header and 32 px
// from the window's left; the title row is the same height on every page.
// F-0160-B: the Lobby, the Hall and the Deck Depot are the same width, the
// full width inside the margins; Admin keeps its 1,800 px and Account its
// 1,400 px (nothing stretches), from the same left edge.
// F-0160-C: the scrollbar never moves things -- a page that scrolls (the
// Deck Depot, Admin) is as wide as one that does not (the Lobby).
// F-0160-D: at 2560x1440 every page centres the same 1,856 px frame, so all
// five still share one left edge and one title top.
//
// Positions only, never text widths: CI's Linux has no Segoe UI.

import { test, expect, type Page } from "@playwright/test";
import { signIn } from "./helpers";

// Playwright's headless Chromium hides scrollbars (--hide-scrollbars), which
// would hide F-0160-C: here they are drawn, as in a real browser window.
test.use({ launchOptions: { ignoreDefaultArgs: ["--hide-scrollbars"] } });

const PAGES = [
  { name: "Lobby", path: "/play" },
  { name: "Hall of Champions", path: "/hall" },
  { name: "Deck Depot", path: "/decks" },
  { name: "Account", path: "/account" },
  { name: "Admin", path: "/admin" },
] as const;

interface Frame {
  /** The header's bottom edge: the frame's top is measured from it. */
  header: number;
  titleLeft: number;
  titleTop: number;
  /** The title row (.pa-page-head): its left, height and width. */
  headLeft: number;
  headHeight: number;
  headWidth: number;
  /** The first box under the title row: its left and top. */
  boxLeft: number;
  boxTop: number;
  /** The page's inside width: its own, less the scrollbar's place. */
  inside: number;
  /** The page scrolls (the window, or on the Hall the app under the window). */
  scrolls: boolean;
  /** The header's right edge (its last button sits against it). */
  headerRight: number;
  /** The window scrolls sideways (it never should). */
  sideways: boolean;
}

/** Waits for [name]'s title and first box, then measures them. */
async function measure(page: Page, name: string, path: string): Promise<Frame> {
  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1, name, exact: true })).toBeVisible();
  // The first box: the first thing in the row after the title row (the
  // Lobby's Players panel, the Hall's Belt panel, the Depot's library
  // column, Account's left column, Admin's first tile). Wait until it is
  // drawn: the Hall and Admin fill in after their data arrives.
  const box = page.locator("main.pa-main .pa-page-head + * > :first-child").first();
  await expect(box).toBeVisible();
  // Let late layout (fonts, pictures) settle: two frames.
  await page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
  );
  return box.evaluate((first) => {
    const head = document.querySelector("main.pa-main .pa-page-head")!.getBoundingClientRect();
    const title = document.querySelector("main.pa-main .pa-page-title")!.getBoundingClientRect();
    const header = document.querySelector(".pa-header")!.getBoundingClientRect();
    const b = first.getBoundingClientRect();
    const root = document.documentElement;
    const main = document.querySelector("main.pa-main") as HTMLElement;
    return {
      header: header.bottom,
      titleLeft: title.left,
      titleTop: title.top,
      headLeft: head.left,
      headHeight: head.height,
      headWidth: head.width,
      boxLeft: b.left,
      boxTop: b.top,
      inside: main.clientWidth,
      scrolls: [root, document.querySelector(".pa-app")!].some(
        (box) => box.scrollHeight > box.clientHeight,
      ),
      headerRight: header.right,
      sideways: root.scrollWidth > root.clientWidth,
    };
  });
}

async function measureAll(page: Page): Promise<Record<string, Frame>> {
  const seen: Record<string, Frame> = {};
  for (const { name, path } of PAGES) seen[name] = await measure(page, name, path);
  return seen;
}

/** Every page's [key], so a failure shows all five side by side. */
const each = (seen: Record<string, Frame>, key: keyof Frame) =>
  Object.fromEntries(Object.entries(seen).map(([name, f]) => [name, f[key]]));
/** The same value for every page in [seen]. */
const same = (seen: Record<string, Frame>, value: number | boolean) =>
  Object.fromEntries(Object.keys(seen).map((name) => [name, value]));

test("F-0160-A/B/C: one page frame at 1920x1080", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await signIn(page); // the administrator, so Admin is there
  const seen = await measureAll(page);
  const lobby = seen["Lobby"]!;
  // TEST-007: the window really is 1920 wide.
  expect(await page.evaluate(() => window.innerWidth)).toBe(1920);

  // A: one left edge, 32 px in; one title top, 24 px below the header; one
  // first-box top; one title row height.
  expect(each(seen, "titleLeft")).toEqual(same(seen, 32));
  expect(each(seen, "headLeft")).toEqual(same(seen, 32));
  expect(each(seen, "boxLeft")).toEqual(same(seen, 32));
  expect(each(seen, "titleTop")).toEqual(same(seen, lobby.titleTop));
  expect(lobby.titleTop).toBeGreaterThanOrEqual(lobby.header + 24);
  expect(each(seen, "headHeight")).toEqual(same(seen, lobby.headHeight));
  expect(each(seen, "boxTop")).toEqual(same(seen, lobby.boxTop));
  expect(each(seen, "sideways")).toEqual(same(seen, false));

  // C: the scrollbar's place is kept on every page, so each page's inside is
  // the same width, the window less that place -- a page that scrolls (the
  // Hall always does at this size; Admin does when it holds enough rows, which
  // depends on the data, so it is not asserted: CI's Admin fits, run
  // 47843431307) as wide as one that does not (the Lobby), and the header's
  // last button in the same place on all five. The scrollbars really are drawn
  // here: the place is not 0.
  expect({
    Lobby: lobby.scrolls,
    Hall: seen["Hall of Champions"]!.scrolls,
  }).toEqual({ Lobby: false, Hall: true });
  expect(lobby.inside).toBeLessThan(1920);
  expect(each(seen, "inside")).toEqual(same(seen, lobby.inside));
  expect(each(seen, "headerRight")).toEqual(same(seen, lobby.headerRight));
  // B: the Lobby, the Hall and the Depot the same width, the full inside
  // less the two 32 px margins.
  const full = lobby.inside - 64;
  expect({
    Lobby: lobby.headWidth,
    Hall: seen["Hall of Champions"]!.headWidth,
    Depot: seen["Deck Depot"]!.headWidth,
  }).toEqual({ Lobby: full, Hall: full, Depot: full });
  // Nothing stretches: Admin its 1,800 px, Account its 1,400 px.
  expect({ Admin: seen["Admin"]!.headWidth, Account: seen["Account"]!.headWidth }).toEqual({
    Admin: 1800,
    Account: 1400,
  });
});

test("F-0160-D: one left edge and one title top at 2560x1440", async ({ page }) => {
  await page.setViewportSize({ width: 2560, height: 1440 });
  await signIn(page);
  const seen = await measureAll(page);
  const lobby = seen["Lobby"]!;
  // TEST-007: the window really changed size.
  expect(await page.evaluate(() => window.innerWidth)).toBe(2560);
  // The frame is 1,856 px, centred: the edge is well right of 32 px.
  expect(lobby.headWidth).toBe(1856);
  expect(lobby.titleLeft).toBeGreaterThan(300);
  expect(each(seen, "titleLeft")).toEqual(same(seen, lobby.titleLeft));
  expect(each(seen, "boxLeft")).toEqual(same(seen, lobby.titleLeft));
  expect(each(seen, "titleTop")).toEqual(same(seen, lobby.titleTop));
  expect(each(seen, "boxTop")).toEqual(same(seen, lobby.boxTop));
  expect({
    Lobby: lobby.headWidth,
    Hall: seen["Hall of Champions"]!.headWidth,
    Depot: seen["Deck Depot"]!.headWidth,
  }).toEqual({ Lobby: 1856, Hall: 1856, Depot: 1856 });
  expect(each(seen, "sideways")).toEqual(same(seen, false));
});
