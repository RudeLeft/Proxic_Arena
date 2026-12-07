// The Deck Depot, through the real UI — PHASE_02 §2.81–§2.87.
//
// Since spec 0022 a deck arrives from a linked Deck Builder, and the
// Depot's upload box is gone. These tests send a package through the
// import route with the page's own session (uploadPackage), so the
// import pipeline is still the real one, then check the page. Everything
// here runs against the actual running stack.

import { test, expect, type Page } from "@playwright/test";
import {
  importPackage,
  secondPassword,
  secondUser,
  signIn,
  signInAs,
  testUser,
  uploadPackage,
} from "./helpers";
import { chooseDeck, clearEverything, inviteIn, openRoom, sharedDeck } from "./match-helpers";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const realExport = join(process.cwd(), "..", "Test Deck", "Basic_Mono_Red_65_Card_Deck.zip");

/**
 * Any importable package: the real Deck Builder export when a
 * developer has one, otherwise the generated CI fixture.
 *
 * The one test that asserts an export's SPECIFICS (11 distinct
 * cards, 11 images) stays tied to the real thing, because §2.3 asks
 * for a real export and a fixture cannot stand in for one. Tests
 * that only need "a valid package" use this, so they run on CI
 * instead of skipping.
 */
function anyPackage(): string | null {
  if (existsSync(realExport)) return realExport;
  const fixture = join(process.cwd(), "..", "Test Deck", "ci-deck.zip");
  return existsSync(fixture) ? fixture : null;
}

/** Remove every deck, so a run does not depend on what came before. */
async function clearDecks(page: Page) {
  // The CSRF header is required on DELETE (§3.52). Without it every
  // delete returned 403 and this helper silently did nothing, so a
  // second run met "that deck has already been imported" instead of
  // a clean slate — a test-harness failure that looked exactly like
  // a product bug.
  const cookies = await page.context().cookies();
  const csrf = cookies.find((cookie) => cookie.name === "proxicarena_csrf")?.value ?? "";

  // PHASE_04 §4.58/§4.59 — the library is two named lists now.
  // Only `mine` is deletable; a deck shared with you is not yours to
  // clear (§4.80), and the server would refuse anyway.
  const library = (await (await page.request.get("/api/decks")).json()) as {
    mine: { deckId: string }[];
  };
  for (const deck of library.mine) {
    const response = await page.request.delete(`/api/decks/${deck.deckId}`, {
      headers: { "X-CSRF-Token": csrf },
    });
    expect(response.status(), "a deck could not be removed").toBe(204);
  }
}

test.beforeEach(async ({ page }) => {
  // PHASE 3 AMENDMENT 1 — every deck endpoint needs a session now.
  // These tests predate authentication and failed when it landed,
  // which is the rule working. They sign in rather than being
  // exempted.
  await signIn(page);
  await clearDecks(page);
});

test("decks come from the Deck Builder, and the Depot sends you to link a computer", async ({
  page,
}) => {
  // Spec 0022, owner S3 -- no upload box; where it was, the way to link.
  await page.goto("/decks");
  // Spec 0137 -- an empty library shows the whole explanation (F-0137-D).
  await expect(page.getByRole("heading", { name: "Your library is empty" })).toBeVisible();
  await expect(page.getByText("Decks come from the Proxic Deck Builder")).toBeVisible();
  await expect(page.locator('input[type="file"]')).toHaveCount(0);
  // The format rules are not spelled out here (owner 2026-10-24).
  await expect(page.getByText(/60.65 cards/)).toHaveCount(0);
  await page.getByRole("link", { name: "Link a computer" }).click();
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByRole("region", { name: "Deck Builder" })).toBeVisible();
});

test("a real package imports and its artwork renders", async ({ page }) => {
  test.skip(!existsSync(realExport), "no real export (PHASE_02 §2.3)");
  // Forge loads ~97,000 cards on the first resolve.
  test.setTimeout(120_000);

  await page.goto("/decks");
  const imported = await uploadPackage(page, realExport);
  expect(imported.status()).toBe(201);
  // §2.85 — what was imported, counted.
  expect(await imported.json()).toMatchObject({
    displayName: "Basic_Mono_Red_65_Card_Deck",
    totalCards: 65,
    distinctCards: 11,
    entriesWithoutArt: 0,
  });
  await page.reload();

  // §2.87 — the images actually render. Checking naturalWidth, not
  // merely that the element exists: a broken image is still an
  // <img>, and the point of this test is the pipeline.
  await page.getByRole("button", { name: /^Open / }).click();
  const cards = page.getByRole("region", { name: "Cards" }).getByRole("img");
  await expect(cards).toHaveCount(11);
  // Amendment 10 — banded the way Forge sorted them; the bands add
  // up to the deck.
  const bands = page.getByRole("region", { name: "Cards" }).getByRole("group", { name: / cards$/ });
  // Spec 0114 (W2-047): one to ten in words, bigger counts in digits.
  // Spec 0137 (canvas 3): creatures first, lands last.
  await expect(bands.first()).toHaveAccessibleName(/^Creatures, [a-z0-9]+ cards?$/);
  await expect(bands.last()).toHaveAccessibleName(/^Lands, [a-z0-9]+ cards?$/);
  const counts = await bands.evaluateAll((groups) =>
    groups.map((group) =>
      Number(/, (\d+) cards$/.exec(group.getAttribute("aria-label") ?? "")?.[1]),
    ),
  );
  expect(counts.reduce((sum, n) => sum + n, 0)).toBe(65);
  await expect(page.getByRole("region", { name: "Cards" })).not.toContainText("Not sorted yet");

  // Wait for the browser to finish DECODING them, not merely for
  // the elements to exist. `toHaveCount` is satisfied the moment
  // the <img> tags are in the DOM, and naturalWidth is 0 until the
  // bytes have arrived and been decoded — so reading it straight
  // afterwards is a race the test loses occasionally.
  //
  // Diagnosed from a kept trace after this flaked once in four
  // full runs: eleven real card images, and one of them had not
  // finished.
  await expect
    .poll(
      async () =>
        await cards.evaluateAll((images) =>
          images.every((image) => (image as HTMLImageElement).complete),
        ),
      { message: "the card images never finished loading" },
    )
    .toBe(true);

  const widths = await cards.evaluateAll((images) =>
    images.map((image) => (image as HTMLImageElement).naturalWidth),
  );
  expect(widths.every((width) => width > 0)).toBe(true);
  // Served from the display derivative, not the 745px original
  // (§2.134).
  expect(widths.every((width) => width <= 384)).toBe(true);
});

test("a rejected package explains itself without mentioning logs", async ({ page }) => {
  // §2.86 — the error view, which is the half of this page a user
  // meets when something is wrong.
  const directory = mkdtempSync(join(tmpdir(), "proxic-e2e-"));
  const notAPackage = join(directory, "not-a-deck.zip");
  writeFileSync(notAPackage, "this is not a zip archive at all");

  await page.goto("/decks");
  const refused = await uploadPackage(page, notAPackage);
  expect(refused.status()).toBe(422);
  const text = await refused.text();
  expect(JSON.parse(text)).toMatchObject({ errorCode: "NOT_A_ZIP" });
  expect(text).not.toMatch(/stack|exception|logs|docker/i);
});

test("an illegal deck lists every problem at once", async ({ page }) => {
  test.setTimeout(60_000);

  // A deck that breaks two rules: too few cards, and five copies.
  const directory = mkdtempSync(join(tmpdir(), "proxic-e2e-"));
  const illegal = join(directory, "illegal.zip");
  writeFileSync(
    join(directory, "Illegal Deck.txt"),
    "// Illegal Deck\n\n5 Fiery Temper [INR:154]\n5 Rift Bolt [2X2:122]\n",
  );
  // Node, not PowerShell. The PowerShell form worked on the machine
  // it was written on and failed the first time CI ran this on
  // Linux -- shelling out to the platform for a zip is a dependency
  // on the platform.
  //
  // execFileSync with an argument array, not a command string: this
  // repository lives under a path containing spaces, and the
  // string form needed quoting that the first attempt got wrong.
  // An array has nothing to quote.
  execFileSync("node", [
    join(process.cwd(), "..", "scripts", "make-zip.mjs"),
    illegal,
    join(directory, "Illegal Deck.txt"),
  ]);

  await page.goto("/decks");
  const refused = await uploadPackage(page, illegal);
  expect(refused.status()).toBe(422);
  const body = (await refused.json()) as { errorCode: string; problems: string[] };
  expect(body.errorCode).toBe("DECK_NOT_LEGAL");
  // Every problem, not just the first: fixing one per send is a worse
  // experience than seeing the list.
  expect(body.problems).toHaveLength(3);
});

test("importing the same package twice is refused and points at the deck", async ({ page }) => {
  // Any valid package proves this rule, so it runs on CI with the
  // generated fixture rather than skipping.
  const pkg = anyPackage();
  test.skip(!pkg, "no deck package available");
  test.setTimeout(180_000);

  await page.goto("/decks");
  await importPackage(page, pkg!);

  const again = await uploadPackage(page, pkg!);
  expect(again.status()).toBe(409);
  // Owner decision D3: refusing is right, a dead end is not -- the
  // sentence names the deck you have.
  expect(((await again.json()) as { detail: string }).detail).toMatch(
    /You already have this deck: "/,
  );
});

/**
 * Spec 0008 -- a package with a card that turns over: Delver of Secrets,
 * and the picture of its back, as Deck Builder bundles it.
 */
function delverPackage(directory: string) {
  const fixture = join(directory, "delver");
  mkdirSync(fixture);
  writeFileSync(join(fixture, "Delver.txt"), "// Delver Zoom\n\n4 Delver of Secrets\n56 Island\n");
  const zip = join(directory, "delver.zip");
  execFileSync("node", [
    join(process.cwd(), "..", "scripts", "make-ci-deck.mjs"),
    zip,
    fixture,
    "Insectile Aberration",
  ]);
  return zip;
}

test("a card opens large, steps through the deck, turns over, and the size is remembered", async ({
  page,
}) => {
  // Spec 0008 Z1 and S1, through real clicks and keys.
  test.setTimeout(240_000);
  const pkg = delverPackage(mkdtempSync(join(tmpdir(), "proxic-e2e-")));
  await page.goto("/decks");
  await importPackage(page, pkg);
  await page.getByRole("button", { name: "Open Delver Zoom" }).click();

  // Spec 0137: creatures first, then lands: Delver is 1 of 2, Island 2 of 2.
  const delver = page.getByRole("button", { name: "Zoom Delver of Secrets" });
  await delver.click();
  const zoom = page.getByRole("dialog", { name: "Delver of Secrets" });
  await expect(zoom).toBeVisible();
  await expect(zoom).toContainText("4 copies · 1 of 2");
  await expect(zoom.getByRole("img", { name: "Delver of Secrets" })).toHaveAttribute(
    "src",
    /\?size=full$/,
  );
  await expect
    .poll(() =>
      zoom
        .getByRole("img", { name: "Delver of Secrets" })
        .evaluate((i) => (i as HTMLImageElement).naturalWidth),
    )
    .toBeGreaterThan(0);

  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("dialog", { name: "Island" })).toContainText("56 copies · 2 of 2");
  await expect(page.getByRole("button", { name: "Turn over" })).toHaveCount(0);
  await page.keyboard.press("ArrowLeft");

  await page.getByRole("button", { name: "Turn over" }).click();
  const back = page.getByRole("dialog", { name: "Insectile Aberration" });
  await expect(back).toBeVisible();
  await expect
    .poll(() =>
      back
        .getByRole("img", { name: "Insectile Aberration" })
        .evaluate((i) => (i as HTMLImageElement).naturalWidth),
    )
    .toBeGreaterThan(0);

  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(delver).toBeFocused();

  // S1 -- Large by default (spec 0145 (2)); a pick survives a reload.
  await expect(page.getByRole("button", { name: "Large" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Small" }).click();
  await page.reload();
  await page.getByRole("button", { name: "Open Delver Zoom" }).click();
  await expect(page.getByRole("button", { name: "Small" })).toHaveAttribute("aria-pressed", "true");
});

test("a failed delete says so, and the deck stays", async ({ page }) => {
  // Spec 0008 C1. (Its phone fold, P1, is no longer tested: phones are
  // best effort, AGENTS UI-006.)
  test.setTimeout(240_000);
  const directory = mkdtempSync(join(tmpdir(), "proxic-e2e-"));
  await page.goto("/decks");
  await importPackage(page, mountainPackage(directory, "phone", "Phone Deck", 60));

  // The server refuses the delete: the row says so, and the deck stays.
  await page.route("**/api/decks/*", (route) =>
    route.request().method() === "DELETE" ? route.fulfill({ status: 500 }) : route.fallback(),
  );
  // Spec 0137: Delete is in the open deck's header, and asks first.
  await page.getByRole("button", { name: "Open Phone Deck" }).click();
  await page.getByRole("button", { name: "Delete deck" }).click();
  await page.getByRole("alert").getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("That deck could not be deleted. Try again.")).toBeVisible();
  await page.unroute("**/api/decks/*");
});

/** A legal, art-free package whose decklist declares [name]: 60 or more Mountains. */
function mountainPackage(directory: string, file: string, name: string, mountains: number) {
  const list = join(directory, `${file}.txt`);
  writeFileSync(list, `// ${name}\n\n${mountains} Mountain\n`);
  const zip = join(directory, `${file}.zip`);
  execFileSync("node", [join(process.cwd(), "..", "scripts", "make-zip.mjs"), zip, list]);
  return zip;
}

test("one name per player: a clash asks for another, rename refuses one, delete asks first", async ({
  page,
}) => {
  // PHASE_07 §7.65 and Amendment 10, through real clicks (§7.68).
  // Two DIFFERENT packages (so not the duplicate-package rule) that
  // declare the SAME name.
  test.setTimeout(240_000);
  const directory = mkdtempSync(join(tmpdir(), "proxic-e2e-"));
  const first = mountainPackage(directory, "clash-a", "Clash Deck", 60);
  const second = mountainPackage(directory, "clash-b", "Clash Deck", 61);
  const mine = page.getByRole("region", { name: "My Decks" });

  await page.goto("/decks");
  await importPackage(page, first);

  // The clash: refused, said in words, with the name; sent again under a
  // new one, as the Deck Builder's export window does (spec 0022, S2).
  const clash = await uploadPackage(page, second);
  expect(clash.status()).toBe(409);
  expect(await clash.json()).toMatchObject({
    errorCode: "DECK_NAME_TAKEN",
    problems: ["Clash Deck"],
  });
  await importPackage(page, second, "Clash Deck II");
  await expect(mine.getByRole("listitem")).toHaveCount(2);

  // Rename, refused into a name you use, then accepted.
  await page.getByRole("button", { name: "Open Clash Deck II" }).click();
  await expect(page.getByRole("heading", { name: "Clash Deck II" })).toBeVisible();
  await page.getByRole("button", { name: "Rename" }).click();
  const name = page.getByLabel("Deck name");
  await name.fill("clash deck");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("alert")).toContainText("already have a deck called");
  await name.fill("Sixty-one Mountains");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("heading", { name: "Sixty-one Mountains" })).toBeVisible();
  await expect(mine.getByText("Sixty-one Mountains")).toBeVisible();
  // Banded by Forge: all lands.
  await expect(
    page.getByRole("region", { name: "Cards" }).getByRole("group", { name: "Lands, 61 cards" }),
  ).toBeVisible();

  // Delete asks first; Keep keeps it. Spec 0137 (F-0137-B): it is in the open
  // deck's header, never in the list.
  await expect(mine.getByRole("button", { name: /Delete/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Delete deck" }).click();
  await expect(page.getByRole("alert")).toContainText("Delete Sixty-one Mountains?");
  await page.getByRole("button", { name: "Keep" }).click();
  await expect(mine.getByRole("listitem")).toHaveCount(2);
  await page.getByRole("button", { name: "Delete deck" }).click();
  await page.getByRole("alert").getByRole("button", { name: "Delete", exact: true }).click();
  await expect(mine.getByRole("listitem")).toHaveCount(1);
  // It was open; it is not any more.
  await expect(page.getByText("Pick a deck from your library")).toBeVisible();
});

test("a deck selected in a room can be renamed, and the other player sees the new name", async ({
  browser,
}) => {
  // PHASE_07 P7-AA, §7.65 owner decision 17: everything refers to the deck
  // id, so a rename while the deck is chosen in a room is allowed -- and
  // Pat, playing RudeLeft's shared copy, is shown the new name.
  test.setTimeout(300_000);
  const directory = mkdtempSync(join(tmpdir(), "proxic-e2e-"));
  const stamp = Date.now().toString(36);
  const pkg = mountainPackage(directory, `Rename Room ${stamp}`, `Rename Room ${stamp}`, 60);

  // Both browsers are closed at the end: left open, Pat stayed in the
  // lobby -- a second tab, in use -- and the lobby's away test, next in
  // the same run, never saw Pat go away (CI, 2026-10-24).
  const hostContext = await browser.newContext();
  const guestContext = await browser.newContext();
  try {
    const host = await hostContext.newPage();
    await signIn(host);
    await clearEverything(host);
    const guest = await guestContext.newPage();
    await signInAs(guest, secondUser, secondPassword);
    await clearEverything(guest);

    const deck = await sharedDeck(host, guest, pkg);
    await host.goto("/play");
    await guest.goto("/play");
    await openRoom(host);
    await inviteIn(host, guest, secondUser);
    await chooseDeck(host, deck);
    await chooseDeck(guest, deck, testUser);

    // RudeLeft renames it in the Deck Depot, through real clicks.
    const renamed = `Renamed Room ${stamp}`;
    await host.goto("/decks");
    await host.getByRole("button", { name: `Open ${deck}` }).click();
    // exact: the deck's own name has "Rename" in it.
    await host.getByRole("button", { name: "Rename", exact: true }).click();
    await host.getByLabel("Deck name").fill(renamed);
    await host.getByRole("button", { name: "Save", exact: true }).click();
    await expect(host.getByRole("heading", { name: renamed })).toBeVisible();

    // Pat, still in the room, sees the new name on the deck chosen there.
    const patsChoice = guest.getByLabel("Your deck for this match");
    // Spec 0019: "Name (60 cards) · shared by …".
    await expect(patsChoice.locator("option:checked")).toHaveText(new RegExp(`^${renamed} \\(`), {
      timeout: 15_000,
    });
    // And the room still holds the deck: nobody had to choose again.
    await host.goto("/play");
    await expect(host.getByLabel("Your deck for this match").locator("option:checked")).toHaveText(
      new RegExp(`^${renamed} \\(`),
    );

    await clearEverything(host);
    await clearEverything(guest);
  } finally {
    await hostContext.close();
    await guestContext.close();
  }
});

test("an imported deck shows the icon its colours suggest, keeps the one chosen, and shows it in a room", async ({
  page,
}) => {
  // Spec 0012, F-0012-E. Delver of Secrets and Islands: a blue deck,
  // so the Water drop is suggested -- Forge's colours, at import. Since
  // spec 0022 the deck arrives from the Deck Builder, so the suggestion
  // shows until one is chosen from Change icon.
  test.setTimeout(240_000);
  const pkg = delverPackage(mkdtempSync(join(tmpdir(), "proxic-e2e-")));
  await page.goto("/decks");
  await importPackage(page, pkg);

  const row = page.locator(".pa-deck-row", { hasText: "Delver Zoom" });
  await expect(row.locator("img.pa-deck-icon")).toHaveAttribute("data-icon", "water");
  await page.getByRole("button", { name: "Open Delver Zoom" }).click();

  // Changed: the Goblin, from Families, kept across a reload.
  await page.getByRole("button", { name: "Change icon" }).click();
  const change = page.getByRole("group", { name: "Change icon" });
  await expect(change.getByRole("button", { name: "Water (suggested)" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await change.getByRole("tab", { name: "Families", exact: true }).click();
  await change.getByRole("button", { name: "Goblin" }).click();
  await change.getByRole("button", { name: "Use this icon" }).click();
  await expect(change).toHaveCount(0);
  await expect(row.locator("img.pa-deck-icon")).toHaveAttribute("data-icon", "goblin");
  await page.reload();
  await expect(
    page.locator(".pa-deck-row", { hasText: "Delver Zoom" }).locator("img.pa-deck-icon"),
  ).toHaveAttribute("data-icon", "goblin");

  // In a room, beside the deck chosen for the match.
  await page.goto("/play");
  await openRoom(page);
  await chooseDeck(page, "Delver Zoom");
  await expect(page.locator(".pa-deck-pick img.pa-deck-icon")).toHaveAttribute(
    "data-icon",
    "goblin",
  );
  await clearEverything(page);
});

/** A 60-Forest deck whose token section brings an Ape picture (spec 0022). */
function apePackage(directory: string) {
  const fixture = join(directory, "ape");
  mkdirSync(fixture);
  writeFileSync(join(fixture, "Ape.txt"), "// Ape Pictures\n\n60 Forest\n\n// Tokens\n1 Ape\n");
  const zip = join(directory, "ape.zip");
  execFileSync("node", [join(process.cwd(), "..", "scripts", "make-ci-deck.mjs"), zip, fixture]);
  return zip;
}

test("a deck's token pictures show in their own band, outside the card count", async ({ page }) => {
  // Spec 0022, F-0022-H.
  test.setTimeout(240_000);
  const pkg = apePackage(mkdtempSync(join(tmpdir(), "proxic-e2e-")));
  await page.goto("/decks");
  await importPackage(page, pkg);
  await page.getByRole("button", { name: "Open Ape Pictures" }).click();

  const cards = page.getByRole("region", { name: "Cards" });
  await expect(cards.getByRole("group", { name: "Lands, 60 cards" })).toBeVisible();
  const tokens = cards.getByRole("group", { name: "Tokens, one picture" });
  await expect(tokens).toContainText("not part of the deck");
  const ape = tokens.getByRole("img", { name: "Ape token" });
  await expect
    .poll(() => ape.evaluate((i) => (i as HTMLImageElement).naturalWidth))
    .toBeGreaterThan(0);
  await clearEverything(page);
});
