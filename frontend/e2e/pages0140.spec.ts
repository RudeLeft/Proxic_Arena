// Spec 0140 — page fixes after 1.81.0, against the real stack.
//
// F-0140-A (browser half): no page outside the game draws a sub-line or a
// panel note, but the chat's unread count — every page, every Admin section.
// F-0140-C: the Hall button is a link with the button classes, and goes to /hall;
// spec 0157: it says Open Hall of Champions, on one line with 20% to spare.
// F-0140-D (browser half): the deck picture is asked for only by the Deck
// Depot's Pick a deck view, never on another page.
// F-0140-E: the Deck Builder box is first in the library (or the empty
// library has the link), opening a new tab.
// F-0140-F: Account's picture fills its ring's inside, measured.

import { test, expect, type Page } from "@playwright/test";
import { signIn } from "./helpers";
import { expectOneLine } from "./oneLine";

/** The sub-lines and notes a page draws (the chat's unread count is allowed). */
const notes = (page: Page) =>
  page.evaluate(() => ({
    subs: [...document.querySelectorAll(".pa-page-sub")].map((e) => e.textContent),
    notes: [...document.querySelectorAll(".pa-panel-note:not(.pa-chat-unread)")].map(
      (e) => e.textContent,
    ),
  }));

const ADMIN_SECTIONS = [
  "Accounts",
  "Sign-Ins",
  "Computers",
  "Rooms",
  "Games",
  "Belt and Records",
  "Reports",
  "Server and Checks",
  "Email Account",
];

test("F-0140-A/C/D/E/F: titles stand alone, Open Hall of Champions, the deck picture, the Deck Builder box, the face", async ({
  page,
}) => {
  // Every picture asked for, and on which page (built names are hashed, so
  // the deck picture is found by the address the Depot draws it from).
  const asked: { on: string; path: string }[] = [];
  page.on("request", (request) => {
    if (request.resourceType() === "image") {
      asked.push({ on: new URL(page.url()).pathname, path: new URL(request.url()).pathname });
    }
  });

  await signIn(page);
  // The Lobby.
  if (new URL(page.url()).pathname !== "/play") await page.goto("/play");
  await expect(page.getByRole("heading", { level: 1, name: "Lobby" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Around the Arena" })).toBeVisible();
  expect(await notes(page)).toEqual({ subs: [], notes: [] });
  const around = page.getByRole("region", { name: "Around the Arena" });
  const hallLink = around.getByRole("link", { name: "Open Hall of Champions" });
  await expect(hallLink).toHaveAttribute("class", "pa-btn pa-btn-sm pa-btn-second pa-btn-hall");
  await expect(hallLink).toHaveText("Open Hall of Champions");
  await expectOneLine(hallLink);
  await hallLink.click();

  // The Hall.
  await expect(page).toHaveURL(/\/hall$/);
  await expect(page.getByTestId("hall-countdown")).toContainText("Trophies are handed out in");
  expect(await notes(page)).toEqual({ subs: [], notes: [] });
  // F-0140-B: under the podium, centred.
  const line = await page.getByTestId("hall-countdown").evaluate((p) => {
    const panel = p.closest(".pa-hp-podium-panel")!.getBoundingClientRect();
    const places = p.parentElement!.querySelector(".pa-hp-places")!.getBoundingClientRect();
    const box = p.getBoundingClientRect();
    return {
      below: box.top >= places.bottom - 1,
      inside: box.bottom <= panel.bottom + 1,
      align: getComputedStyle(p).textAlign,
    };
  });
  expect(line).toEqual({ below: true, inside: true, align: "center" });

  // Account.
  await page.goto("/account");
  await expect(page.getByRole("heading", { level: 1, name: "Account" })).toBeVisible();
  await expect(page.locator(".pa-season-tiles")).toHaveAttribute("aria-busy", "false");
  expect(await notes(page)).toEqual({ subs: [], notes: [] });
  const seasonLink = page
    .getByRole("region", { name: "Your Season" })
    .getByRole("link", { name: "Open Hall of Champions" });
  await expect(seasonLink).toHaveAttribute("class", "pa-btn pa-btn-sm pa-btn-second pa-btn-hall");
  await expect(seasonLink).toHaveAttribute("href", "/hall");
  await expectOneLine(seasonLink);
  // F-0140-F: the picture's box is the ring's inside box.
  const face = await page.locator(".pa-account-face").evaluate((ring) => {
    const r = ring.getBoundingClientRect();
    const b = parseFloat(getComputedStyle(ring).borderTopWidth);
    const img = ring.querySelector(".pa-avatar")!.getBoundingClientRect();
    return {
      ring: [r.left + b, r.top + b, r.width - 2 * b, r.height - 2 * b].map((n) => Math.round(n)),
      picture: [img.left, img.top, img.width, img.height].map((n) => Math.round(n)),
    };
  });
  expect(face.picture).toEqual(face.ring);
  // F-0168-B: the picture itself is XL 120 (spec 0168 Q4 A), the border outside it.
  expect(face.picture.slice(2)).toEqual([120, 120]);

  // Admin, every section.
  await page.goto("/admin");
  await expect(page.getByRole("heading", { level: 1, name: "Admin" })).toBeVisible();
  for (const section of ADMIN_SECTIONS) {
    await page.getByRole("tab", { name: new RegExp(`^${section}`) }).click();
    await expect(page.getByRole("tab", { name: new RegExp(`^${section}`) })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(page.locator(".pa-admin-panel .pa-panel-title").first()).toBeVisible();
    expect(await notes(page), section).toEqual({ subs: [], notes: [] });
  }

  // /status.
  await page.goto("/status");
  await expect(page.getByRole("heading", { level: 1, name: "Server check" })).toBeVisible();
  await expect(page.getByTestId("status-version")).toContainText("protocol v");
  expect(await notes(page)).toEqual({ subs: [], notes: [] });

  const before = asked.length;

  // The Deck Depot.
  await page.goto("/decks");
  await expect(page.getByRole("heading", { level: 1, name: "Deck Depot" })).toBeVisible();
  const library = page.getByRole("region", { name: "Library", exact: true });
  await expect(library.locator(".pa-deck-group").first()).toBeVisible();
  expect(await notes(page)).toEqual({ subs: [], notes: [] });
  const empty = page.getByRole("heading", { name: "Your library is empty" });
  const get = (await empty.isVisible())
    ? page.getByRole("link", { name: "Get the newest Deck Builder" })
    : page.getByTestId("deck-builder-box").getByRole("link", {
        name: "Get the newest Deck Builder",
      });
  await expect(get).toHaveAttribute(
    "href",
    "https://github.com/RudeLeft/Proxic_Deck_Builder/releases/latest",
  );
  await expect(get).toHaveAttribute("target", "_blank");
  await expect(get).toHaveAttribute("rel", "noopener noreferrer");
  if (!(await empty.isVisible())) {
    // F-0140-E: first in the library, under its title.
    const order = await library.evaluate((panel) =>
      [...panel.children].map((child) => child.className.split(" ")[0]),
    );
    expect(order.slice(0, 2)).toEqual(["pa-panel-head", "pa-depot-add"]);
    // F-0140-D: the picture, at 160 px, once; no deck icon in the view.
    const picture = page.getByTestId("deck-default-picture");
    await expect(picture).toBeVisible();
    expect(
      await picture.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth),
    ).toBe(320);
    const size = await picture.boundingBox();
    expect([Math.round(size!.width), Math.round(size!.height)]).toEqual([160, 160]);
    await expect(page.getByText(/will show here/)).toHaveCount(0);
    // Asked for once, by the Depot, and by no page before it.
    const address = new URL(await picture.evaluate((i: HTMLImageElement) => i.src)).pathname;
    expect(asked.slice(0, before).filter((r) => r.path === address)).toEqual([]);
    expect(asked.filter((r) => r.path === address)).toEqual([{ on: "/decks", path: address }]);
    // A click on a deck: the picture goes.
    await library.locator(".pa-deck-row").first().click();
    await expect(page.locator(".pa-deck-hero")).toBeVisible();
    await expect(picture).toHaveCount(0);
    expect(await notes(page)).toEqual({ subs: [], notes: [] });
  }
});
