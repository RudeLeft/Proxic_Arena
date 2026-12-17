// Spec 0224 (Phase 12 Decision 95 S8, the second analysis, finding 8) -- every
// window on the game screen has a catalog entry.
//
// A window component is an exported function in frontend/src/battlefield/*.tsx
// whose body draws the one window family's shell (`<Tray` or `<Bubble`,
// GameWindow.tsx). Each must be drawn by an entry in entries.tsx (`<Name`), or
// stand in PENDING: the windows the second analysis found with no entry and
// left for a later catalog pass. PENDING only shrinks: a new window without an
// entry fails, and so does a PENDING name that has gained one (take it out).

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const DIR = join(__dirname, "..");
const ENTRIES = readFileSync(join(__dirname, "entries.tsx"), "utf8");

/** Windows with no catalog entry yet (2026-12-17); never added to. */
export const PENDING: readonly string[] = [
  "OrderCardsTray",
  "RowsTray",
  "SplitTray",
  "PilesTray",
  "DealWindow",
  "SectorWindow",
  "SprocketWindow",
  "CrankWindow",
  "DungeonWindow",
];

/** The window components in a source file's text: exported functions drawing a Tray or a Bubble. */
export function windowComponents(text: string): string[] {
  const starts = [...text.matchAll(/^export (?:default )?function (\w+)/gm)];
  return starts
    .filter((m, i) => {
      const body = text.slice(m.index, starts[i + 1]?.index ?? text.length);
      return /<(?:Tray|Bubble)\b/.test(body);
    })
    .map((m) => m[1]!);
}

/** Whether entries.tsx draws [name] (`<Name` as JSX). */
export function catalogued(name: string, entries = ENTRIES): boolean {
  return new RegExp(`<${name}\\b`).test(entries);
}

function allWindows(): { file: string; name: string }[] {
  return readdirSync(DIR)
    .filter((f) => /\.tsx$/.test(f) && !/\.test\.tsx$|^Dev\w*Page\.tsx$/.test(f))
    .flatMap((file) =>
      windowComponents(readFileSync(join(DIR, file), "utf8")).map((name) => ({ file, name })),
    );
}

describe("F-0224-C · every game window has a catalog entry", () => {
  it("finds the windows (the reader works on the real files)", () => {
    const names = allWindows().map((w) => w.name);
    for (const known of ["ChoiceWindow", "LookingWindow", "HiddenZoneTray", "StickerWindow"])
      expect(names).toContain(known);
    expect(names.length).toBeGreaterThan(15);
  });

  it("each window is drawn in the catalog, or still PENDING", () => {
    const missing = allWindows().filter((w) => !catalogued(w.name) && !PENDING.includes(w.name));
    expect(missing).toEqual([]);
  });

  it("PENDING only shrinks: no name in it has an entry, and each is still a window", () => {
    const names = new Set(allWindows().map((w) => w.name));
    expect(PENDING.filter((name) => catalogued(name))).toEqual([]);
    expect(PENDING.filter((name) => !names.has(name))).toEqual([]);
  });

  it("bites: a planted window with no entry is found", () => {
    const planted =
      "export function NewWindow() {\n  return <Tray title='x' />;\n}\n" +
      "export function helper() {\n  return 1;\n}\n";
    expect(windowComponents(planted)).toEqual(["NewWindow"]);
    expect(catalogued("NewWindow")).toBe(false);
    expect(catalogued("LookingWindow")).toBe(true);
  });
});
