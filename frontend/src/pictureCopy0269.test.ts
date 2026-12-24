// Spec 0269 (Canvas 73 q3 A, Canvas 75 q4 A, Decision 146) -- the words of
// the Admin page's Card pictures panel in each state, spelled out, and the
// red dot's words when the copy stopped on the disk floor.

import { describe, expect, it } from "vitest";
import {
  alertWords,
  asPictureCopy,
  extraLines,
  gigabytes,
  pictureAlert,
  pictureLines,
} from "./pictureCopy";

const now = new Date(2026, 11, 23, 14, 5);
const at = (day: number, hour: number, minute = 0) =>
  new Date(2026, 11, day, hour, minute).toISOString();
const GB = 1e9;
const base = {
  on: true,
  listReady: true,
  done: 61204,
  total: 118305,
  usedBytes: 18.2 * GB,
  freeBytes: 231 * GB,
  floorBytes: 50 * GB,
  noPicture: 162,
  noPictureArtSeries: 162,
};

describe("the Card pictures panel", () => {
  it("first fill: how far, space used and free, and the time left on one line", () => {
    const lines = pictureLines(asPictureCopy({ ...base, running: true, secondsLeft: 7400 }), now);
    expect([lines.word, lines.tone, lines.button]).toEqual(["First fill running", "warn", "Stop"]);
    expect(lines.line).toBe(
      "61,204 of 118,305 printings · 18.2 GB used · 231 GB free · about 2 h left",
    );
    expect(lines.bar).toEqual({ percent: (100 * 61204) / 118305, tone: "gold" });
    expect(lines.quiet).toBe("Games get the processor first. Stops by itself below 50 GB free.");
    // Before the fill is done there is no top-up line.
    expect(lines.extras).toEqual([
      "Copied today because someone opened a card before it was copied: 0",
      "Printings Scryfall has no picture for: 162 (all Art Series cards)",
    ]);
  });

  it("stopped by the admin: when, and what Resume does", () => {
    const lines = pictureLines(
      asPictureCopy({ ...base, stoppedBy: "ADMIN", stoppedAt: at(23, 14, 5) }),
      now,
    );
    expect([lines.word, lines.button, lines.bar?.tone]).toEqual(["Stopped", "Resume", "grey"]);
    expect(lines.quiet).toBe(
      "You stopped it at 2:05 PM. Resume carries on with the next printing. A card someone opens meanwhile is still copied on the spot.",
    );
  });

  it("stopped on the floor: the red notice, and the dot's words", () => {
    const state = asPictureCopy({
      ...base,
      stoppedBy: "DISK_FLOOR",
      stoppedAt: at(23, 2),
      freeAtStop: 49.6 * GB,
      freeBytes: 49.6 * GB,
    });
    const lines = pictureLines(state, now);
    expect([lines.word, lines.tone, lines.button]).toEqual([
      "Stopped: disk nearly full",
      "bad",
      "Resume",
    ]);
    expect(lines.notice).toBe(
      "Stopped by itself at 2:00 AM: only 49.6 GB free on the server's data disk (it stops below 50 GB). Free some space, then press Resume.",
    );
    expect(lines.line).toBe("61,204 of 118,305 printings · 18.2 GB used");
    expect(pictureAlert(state)).toBe(
      "Card pictures stopped: the disk is nearly full (49.6 GB free). Open Admin to see and resume.",
    );
    expect(pictureAlert(asPictureCopy({ ...base, stoppedBy: "ADMIN" }))).toBeNull();
    expect(alertWords(null, pictureAlert(state))).toBe(pictureAlert(state));
    expect(alertWords(null, null)).toBeNull();
  });

  it("complete, with Decision 146's three lines in full words", () => {
    const state = asPictureCopy({
      ...base,
      done: 118305,
      usedBytes: 35.4 * GB,
      freeBytes: 196 * GB,
      fillDone: true,
      topUpListDate: at(21, 9),
      topUpNew: 412,
      topUpReplaced: 3,
      copiedOnLook: 6,
    });
    const lines = pictureLines(state, now);
    expect([lines.word, lines.tone, lines.button]).toEqual(["Complete", "ok", null]);
    expect(lines.line).toBe("All 118,305 printings · 35.4 GB used · 196 GB free");
    expect(lines.bar).toEqual({ percent: 100, tone: "green" });
    expect(lines.extras).toEqual([
      "Copied after the Dec 21 card list update: 412 new printings, 3 pictures Scryfall replaced",
      "Copied today because someone opened a card before it was copied: 6",
      "Printings Scryfall has no picture for: 162 (all Art Series cards)",
    ]);
  });

  it("a top-up running: how far through the new list's printings", () => {
    const lines = pictureLines(
      asPictureCopy({
        ...base,
        running: true,
        topUp: true,
        done: 117890,
        runDone: 212,
        runTotal: 415,
        runListDate: at(21, 9),
        usedBytes: 35.4 * GB,
        freeBytes: 196 * GB,
        fillDone: true,
        // The top-up before it, of an earlier list.
        topUpListDate: at(20, 9),
      }),
      now,
    );
    expect(lines.word).toBe("Top-up running");
    expect(lines.line).toBe(
      "Copying 212 of 415 after the Dec 21 card list update · 35.4 GB used · 196 GB free",
    );
  });

  it("singular, none, a part of Art Series, and a top-up that brought nothing", () => {
    const one = {
      ...base,
      fillDone: true,
      topUpListDate: at(22, 9),
      topUpNew: 1,
      topUpReplaced: 1,
    };
    expect(extraLines(asPictureCopy({ ...one, copiedOnLook: 1 }), now)).toEqual([
      "Copied after the Dec 22 card list update: 1 new printing, 1 picture Scryfall replaced",
      "Copied today because someone opened a card before it was copied: 1",
      "Printings Scryfall has no picture for: 162 (all Art Series cards)",
    ]);
    const lines = extraLines(
      asPictureCopy({
        ...one,
        topUpNew: 0,
        topUpReplaced: 0,
        noPicture: 170,
        noPictureArtSeries: 162,
      }),
      now,
    );
    expect(lines[0]).toBe("Nothing new to copy after the Dec 22 card list update");
    expect(lines[2]).toBe(
      "Printings Scryfall has no picture for: 170 (162 of them Art Series cards)",
    );
    expect(extraLines(asPictureCopy({ ...base, noPicture: 0 }), now)[1]).toBe(
      "Printings Scryfall has no picture for: none",
    );
  });

  it("off, and waiting for the card list", () => {
    expect(pictureLines(asPictureCopy({ on: false }), now).line).toBe(
      "This server doesn't copy Scryfall's pictures. That's switched off in its settings.",
    );
    const waiting = pictureLines(asPictureCopy({ on: true, listReady: false }), now);
    expect([waiting.word, waiting.line]).toEqual([
      "Waiting",
      "The copy starts once Arena has Scryfall's card list.",
    ]);
  });

  it("a run that hit failures says so and when it tries again", () => {
    const lines = pictureLines(
      asPictureCopy({
        ...base,
        failed: 2,
        problem: "Scryfall answered with an error (HTTP 404)",
        retryAt: at(23, 15, 5),
      }),
      now,
    );
    expect(lines.quiet).toBe(
      "2 printings could not be copied: Scryfall answered with an error (HTTP 404). Trying again at 3:05 PM.",
    );
  });

  it("space early in a fill in MB, then GB with one decimal under 100", () => {
    expect([gigabytes(24.4e6), gigabytes(18.24e9), gigabytes(231.4e9), gigabytes(1234e9)]).toEqual([
      "24 MB",
      "18.2 GB",
      "231 GB",
      "1,234 GB",
    ]);
  });
});
