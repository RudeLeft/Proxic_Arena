// Spec 0161 (F-0161-E) — Admin → Server and Checks, the card pictures line:
// where the one-time move of every card picture to WebP is, in plain words.
import { describe, expect, it } from "vitest";
import { picturesLine } from "./admin";

describe("spec 0161: the card pictures line", () => {
  it("says how far the move is, and when every picture is WebP", () => {
    expect(picturesLine({ state: "CONVERTING", done: 340, total: 1200 })).toEqual({
      value: "Converting card pictures to WebP: 340 of 1,200",
      state: ["Converting…", "plain"],
    });
    expect(picturesLine({ state: "DONE", done: 0, total: 0 })?.value).toBe(
      "All card pictures are WebP",
    );
    expect(picturesLine({ state: "DONE", done: 0, total: 0 })?.state).toEqual(["Done", "ok"]);
  });

  it("says what is wrong when the move could not finish", () => {
    expect(picturesLine({ state: "UNFINISHED", done: 1190, total: 1200 })?.value).toBe(
      "1,190 of 1,200 card pictures converted to WebP; the rest are tried again at the next restart",
    );
    expect(picturesLine({ state: "TOOLS_MISSING", done: 0, total: 12 })?.state).toEqual([
      "Problem",
      "bad",
    ]);
    expect(picturesLine({ state: "CHECKING", done: 0, total: 0 })?.value).toBe(
      "Checking the card pictures…",
    );
  });

  it("shows nothing for an older server that does not say", () => {
    expect(picturesLine(undefined)).toBeNull();
    expect(picturesLine(null)).toBeNull();
  });
});
