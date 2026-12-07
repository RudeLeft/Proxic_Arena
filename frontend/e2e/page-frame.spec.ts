// Spec 0160 -- one page frame (owner, 2026-12-07, by prompt), with its
// Amendment 1 (owner, 2026-12-07), against the real stack.
//
// F-0160-A: at 1920x1080 the Lobby, the Hall of Champions and the Deck Depot
// put their page title and their first box at exactly the same left and top
// (not even 1 px apart), 24 px below the header and 20 px from the window's
// left (Amendment 1: 20, the margin they had before 0160); the title row is
// the same height on all five pages, and Account's and Admin's title and
// first box are at the same height as theirs.
// F-0160-B: the Lobby, the Hall and the Deck Depot are the same width, the
// full width inside the 20 px margins, at any window size (Amendment 1: no
// 1,856 px stop). Admin keeps its 1,800 px and Account its 1,400 px (nothing
// stretches), each centred: the space on its left and on its right equal.
// F-0160-C: the scrollbar never moves things -- a page that scrolls (the
// Hall, Admin) is as wide as one that does not (the Lobby).
// F-0160-D: at 2560x1440 the same: the Lobby, the Hall and the Depot share
// one left edge, 20 px in, and fill the window inside it; Account and Admin
// centred; all five share one title top.
// F-0160-E (Amendment 1): the sign-in page and the test board (the game
// screen's board) keep no place for a scrollbar: the frame is not theirs.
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
  /** The space between the page's inside edges and the title row: left, right. */
  leftGap: number;
  rightGap: number;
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
    const page = main.getBoundingClientRect();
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
      leftGap: head.left - page.left,
      rightGap: page.left + main.clientWidth - head.right,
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

/** The Lobby, the Hall and the Deck Depot: they fill the window inside the margins. */
const WIDE = ["Lobby", "Hall of Champions", "Deck Depot"] as const;
/** Account and Admin: their own widths, centred. */
const CENTRED = { Account: 1400, Admin: 1800 } as const;
/** Only the pages in [names]. */
const only = (seen: Record<string, Frame>, names: readonly string[]) =>
  Object.fromEntries(names.map((name) => [name, seen[name]!]));

/** F-0160-B: Account and Admin keep their widths and sit centred (left gap = right gap, 1 px). */
function expectCentred(seen: Record<string, Frame>) {
  for (const [name, width] of Object.entries(CENTRED)) {
    const f = seen[name]!;
    expect(f.headWidth, name).toBe(width);
    expect(
      Math.abs(f.leftGap - f.rightGap),
      `${name}: left ${f.leftGap}, right ${f.rightGap}`,
    ).toBeLessThanOrEqual(1);
    // Centred, not starting at the shared 20 px edge.
    expect(f.leftGap, name).toBeGreaterThan(20);
    expect(f.titleLeft, name).toBe(f.headLeft);
  }
}

test("F-0160-A/B/C: one page frame at 1920x1080", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await signIn(page); // the administrator, so Admin is there
  const seen = await measureAll(page);
  const lobby = seen["Lobby"]!;
  const wide = only(seen, WIDE);
  // TEST-007: the window really is 1920 wide.
  expect(await page.evaluate(() => window.innerWidth)).toBe(1920);

  // A: the Lobby, the Hall and the Depot share one left edge, 20 px in; all
  // five share one title top, 24 px below the header, one first-box top and
  // one title row height.
  expect(each(wide, "titleLeft")).toEqual(same(wide, 20));
  expect(each(wide, "headLeft")).toEqual(same(wide, 20));
  expect(each(wide, "boxLeft")).toEqual(same(wide, 20));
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
  // less the two 20 px margins.
  expect(each(wide, "headWidth")).toEqual(same(wide, lobby.inside - 40));
  expect(each(wide, "rightGap")).toEqual(same(wide, 20));
  // Nothing stretches, and Account and Admin are centred.
  expectCentred(seen);
});

test("F-0160-D: the same frame at 2560x1440", async ({ page }) => {
  await page.setViewportSize({ width: 2560, height: 1440 });
  await signIn(page);
  const seen = await measureAll(page);
  const lobby = seen["Lobby"]!;
  const wide = only(seen, WIDE);
  // TEST-007: the window really changed size.
  expect(await page.evaluate(() => window.innerWidth)).toBe(2560);
  // No stop past 1,920: the three still fill the window inside 20 px.
  expect(each(wide, "titleLeft")).toEqual(same(wide, 20));
  expect(each(wide, "boxLeft")).toEqual(same(wide, 20));
  expect(each(wide, "headWidth")).toEqual(same(wide, lobby.inside - 40));
  expect(lobby.headWidth).toBeGreaterThan(2400);
  expect(each(seen, "titleTop")).toEqual(same(seen, lobby.titleTop));
  expect(each(seen, "boxTop")).toEqual(same(seen, lobby.boxTop));
  expect(each(seen, "sideways")).toEqual(same(seen, false));
  expectCentred(seen);
});

test("F-0160-E: the sign-in page and the game's board keep no scrollbar place", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  const gutter = () =>
    page.evaluate(() => ({
      gutter: getComputedStyle(document.documentElement).scrollbarGutter,
      inside: document.documentElement.clientWidth,
      frame: document.querySelectorAll(".pa-frame").length,
    }));
  await page.goto("/login");
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  expect(await gutter()).toEqual({ gutter: "auto", inside: 1920, frame: 0 });
  await signIn(page);
  await page.goto("/dev/board?permanents=40&faces=30&seed=1");
  await page.locator(".bf-slot").first().waitFor();
  expect(await gutter()).toEqual({ gutter: "auto", inside: 1920, frame: 0 });
});
