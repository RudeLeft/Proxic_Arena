// Bug reports and ideas.
//
// A real game: the guest (a player, not an administrator) presses Report
// beside the gear, writes what happened and sends it, with the game going on
// behind. The host sends an idea from the title bar. Then, as the
// administrator: the Reports tab counts the new ones, opens the problem with
// its picture and logs, and its zip holds the README, the answers, the
// picture, the page's log, the game record and the server's lines.

import { test, expect } from "@playwright/test";
import { existsSync } from "node:fs";
import { gunzipSync, inflateRawSync } from "node:zlib";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import { clearEverything, csrfOf, sharedDeck, startAMatch } from "./match-helpers";
import { ciFixture, realExport } from "./game-kit";

const pkg = existsSync(realExport) ? realExport : existsSync(ciFixture) ? ciFixture : null;

/** A zip's files by name, read from its central directory. */
function unzip(zip: Buffer): Map<string, Buffer> {
  const files = new Map<string, Buffer>();
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  let at = zip.readUInt32LE(end + 16);
  const count = zip.readUInt16LE(end + 10);
  for (let i = 0; i < count; i++) {
    const method = zip.readUInt16LE(at + 10);
    const size = zip.readUInt32LE(at + 20);
    const nameLength = zip.readUInt16LE(at + 28);
    const extra = zip.readUInt16LE(at + 30);
    const comment = zip.readUInt16LE(at + 32);
    const local = zip.readUInt32LE(at + 42);
    const name = zip.toString("utf8", at + 46, at + 46 + nameLength);
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    const data = zip.subarray(start, start + size);
    files.set(name, method === 8 ? inflateRawSync(data) : Buffer.from(data));
    at += 46 + nameLength + extra + comment;
  }
  return files;
}

test("a report from a real game reaches the administrator, with everything in its zip", async ({
  browser,
}) => {
  test.skip(!pkg, "no deck package available");
  const host = await (await browser.newContext()).newPage();
  await signIn(host);
  await clearEverything(host);
  const guest = await (await browser.newContext()).newPage();
  // Closed whatever happens: a page left open follows its player into the
  // next spec's game, a second tab there (CI run 46043095260).
  try {
    await signInAs(guest, secondUser, secondPassword);
    await clearEverything(guest);

    const deck = await sharedDeck(host, guest, pkg!);
    // luck: a report sent from the board; no card is played
    await startAMatch(host, guest, deck);
    const matchId = (
      (await (await guest.request.get("/api/matches/current")).json()) as {
        match: { matchId: string };
      }
    ).match.matchId;

    // The guest reports a problem from the board.
    const stamp = `e2e ${Date.now()}`;
    // The board's own button, beside the gear (the title bar's sits under the board).
    await guest.locator("button.pa-report-coin").click();
    const form = guest.locator(".pa-report[data-window]");
    await expect(form.getByText(/^Turn \d+, /)).toBeVisible();
    await expect(form.getByLabel("Add a Picture of My Screen As It Is Now")).toBeChecked();
    await form.getByLabel(/What Happened\?/).fill(`The ${stamp} did nothing`);
    await form.getByRole("button", { name: "Small Thing", exact: true }).click();
    await form.getByRole("button", { name: "Send Report" }).click();
    const sent = guest
      .locator(".pa-report-sent")
      .filter({ hasText: "Thanks. Your report was sent." });
    await expect(sent).toContainText("this game's record");
    const number = Number((await sent.locator("b").innerText()).replace("#", ""));
    await sent.getByRole("button", { name: "Back to the Game" }).click();
    await expect(guest.locator(".bf-cards")).toBeVisible();

    // A player cannot read reports.
    expect((await guest.request.get("/api/admin/reports")).status()).toBe(403);

    // The host sends an idea from the title bar of another page.
    await clearEverything(host);
    await host.goto("/decks");
    await host.getByRole("button", { name: "Report", exact: true }).click();
    const ideaForm = host.locator(".pa-report[data-window]");
    await ideaForm
      .locator(".pa-report-tabs")
      .getByRole("button", { name: "Suggest an Idea" })
      .click();
    await ideaForm.getByLabel(/Your Idea in a Few Words/).fill(`Idea ${stamp}`);
    await ideaForm.getByRole("button", { name: "Send Idea" }).click();
    await expect(
      host.locator(".pa-report-sent").filter({ hasText: "Thanks. Your report was sent." }),
    ).toBeVisible();
    await host.getByRole("button", { name: "Close" }).click();
    // The owner's choice: an idea keeps its words, picture, page
    // and version; no browser, screen or server log rides along.
    const listed = (await (await host.request.get("/api/admin/reports")).json()) as {
      reports: { number: number; summary: string }[];
    };
    const ideaNumber = listed.reports.find((r) => r.summary === `Idea ${stamp}`)!.number;
    const idea = (await (await host.request.get(`/api/admin/reports/${ideaNumber}`)).json()) as {
      context: Record<string, string>;
      files: { name: string }[];
    };
    expect(Object.keys(idea.context).sort()).toEqual(["page", "version"]);
    // The screen comes as a JPEG.
    expect(idea.files.map((f) => f.name)).toEqual(["screen.jpg"]);

    // While the game is played nobody reads its record, which shows both hands: here
    // the administrator is one of its players.
    const record = `/api/admin/reports/${number}/files/game-record.jsonl.gz`;
    expect((await host.request.get(record)).status()).toBe(404);
    expect((await host.request.get(`/api/admin/matches/${matchId}/record`)).status()).toBe(409);
    await host.request.post(`/api/matches/${matchId}/abandon`, {
      headers: { "X-CSRF-Token": await csrfOf(host) },
    });
    await expect.poll(async () => (await host.request.get(record)).status()).toBe(200);
    expect((await host.request.get(`/api/admin/matches/${matchId}/record`)).status()).toBe(200);

    // The administrator's Reports tab: counted, listed, opened.
    await host.goto("/admin?tab=reports");
    await expect(
      host.locator("button.pa-admin-tab", { hasText: /Reports/ }).locator(".pa-admin-tab-new"),
    ).toHaveText(/\d+ new/);
    await host.getByRole("button", { name: new RegExp(`#${number} `) }).click();
    await expect(host.getByRole("heading", { name: `The ${stamp} did nothing` })).toBeVisible();
    await expect(host.locator("img.pa-report-shot")).toBeVisible();
    await expect(
      host.locator(".pa-report-logtabs").getByRole("button", { name: "The Game Record" }),
    ).toBeVisible();
    await expect(host.locator(".pa-report-log")).toContainText("DECISION");
    // Opening it marked it Seen.
    await expect(host.getByLabel("Status")).toHaveValue("SEEN");

    const zipResponse = await host.request.get(`/api/admin/reports/${number}/zip`);
    expect(zipResponse.status()).toBe(200);
    const files = unzip(await zipResponse.body());
    const root = `proxic-report-${number}/`;
    for (const name of [
      "README.md",
      "report.json",
      "screen.jpg",
      "browser-log.jsonl",
      "game-record.jsonl.gz",
      "server-log.txt",
    ]) {
      expect(files.has(root + name), name).toBe(true);
    }
    const report = JSON.parse(files.get(root + "report.json")!.toString()) as {
      kind: string;
      matchId: string;
      answers: Record<string, unknown>;
    };
    expect(report.kind).toBe("PROBLEM");
    expect(report.matchId).toBe(matchId);
    expect(report.answers["happened"]).toBe(`The ${stamp} did nothing`);
    // A JPEG (FF D8 FF), and small: a board full of card art was over 1 MB as a PNG.
    const screen = files.get(root + "screen.jpg")!;
    expect([...screen.subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
    console.log(`report picture: ${screen.length} bytes`);
    expect(screen.length).toBeLessThan(1_000_000);
    expect(files.get(root + "browser-log.jsonl")!.toString()).toContain("Report pressed");
    expect(gunzipSync(files.get(root + "game-record.jsonl.gz")!).toString()).toContain(
      "DECISION_REQUEST",
    );
    expect(files.get(root + "README.md")!.toString()).toContain(`The ${stamp} did nothing`);

    // Delete, after asking, leaves it gone.
    await host.getByRole("button", { name: "Delete", exact: true }).click();
    await host.getByRole("button", { name: "Delete Report" }).click();
    await expect(host.getByRole("heading", { name: "Reports" })).toBeVisible();
    expect((await host.request.get(`/api/admin/reports/${number}`)).status()).toBe(404);

    await clearEverything(guest);
  } finally {
    await host.context().close();
    await guest.context().close();
  }
});
