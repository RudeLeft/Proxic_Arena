// @vitest-environment jsdom

// Spec 0205 (Gate 9 G9-B2-D04) -- a lifted tray never runs off the screen,
// and "Choose a type" lists its types A to Z.
//
// F-0205-F  every tray (each is GameWindow's Tray), lifted above the corner
//           buttons at 1920x1080, keeps its top TRAY_EDGE inside the table
//           however tall its contents: its tallest is cut by the lift.
// F-0205-G  the real Tray, rendered under the corner buttons, takes that
//           place (the measure it runs, not a value handed to it).
// F-0205-H  "Choose a type" sorts its types A to Z, every option kept;
//           every other question keeps the game's order.

import { render } from "@testing-library/react";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { DecisionOption } from "../match";
import { TRAY_EDGE, Tray, liftedStyle, trayLift } from "./GameWindow";
import { geometry as layoutGeometry } from "./layout";
import { sortedChoices } from "./QuestionWindows";

const HEIGHT = 1080;
const frame = { top: 0, bottom: HEIGHT };

/** The tray's top edge in the table, for contents [content] px tall, from its style. */
function topOf(style: { bottom?: number; maxHeight?: string }, content: number): number {
  const bottom = style.bottom ?? TRAY_EDGE;
  // game.css .gs-tray: max-height calc(100% - 24px) unless the style says otherwise.
  const cut = style.maxHeight ? /calc\(100% - (\d+)px\)/.exec(style.maxHeight) : null;
  const max = HEIGHT - (cut ? Number(cut[1]) : 2 * TRAY_EDGE);
  return HEIGHT - bottom - Math.min(content, max);
}

describe("a lifted tray stays on the screen at 1920x1080 (F-0205-F)", () => {
  it("its top stays inside the table for every lift and every height", () => {
    // The corner buttons' top anywhere from the table's middle to its foot.
    for (let dockTop = 540; dockTop <= HEIGHT - 20; dockTop += 10) {
      const lift = trayLift({ left: 600 }, frame, { top: dockTop, right: 1900 });
      expect(lift).not.toBeNull();
      for (const content of [100, 400, 800, 1000, 1080, 5000]) {
        const top = topOf(liftedStyle(lift), content);
        expect(top, `dock at ${dockTop}, contents ${content}px`).toBeGreaterThanOrEqual(TRAY_EDGE);
      }
    }
  });

  it("the old style (raised, full height) did run off it -- the test bites", () => {
    const lift = trayLift({ left: 600 }, frame, { top: 1010, right: 1900 })!;
    expect(topOf({ bottom: lift }, 5000)).toBeLessThan(0);
  });

  it("a tray clear of the corner buttons is not lifted", () => {
    expect(trayLift({ left: 1950 }, frame, { top: 1010, right: 1900 })).toBeNull();
    expect(liftedStyle(null)).toEqual({});
  });

  it("every lifted window is the one Tray: nothing else rises above the corner buttons", () => {
    const dir = join(process.cwd(), "src", "battlefield");
    const lifting = readdirSync(dir)
      .filter((f) => /\.tsx?$/.test(f) && !f.includes(".test."))
      .filter((f) => readFileSync(join(dir, f), "utf8").includes("gs-dock-anchor"))
      .filter((f) => f !== "GameScreen.tsx"); // the corner buttons themselves
    expect(lifting).toEqual(["GameWindow.tsx"]);
  });
});

describe("the real Tray under the corner buttons (F-0205-G)", () => {
  const added: HTMLElement[] = [];
  afterEach(() => {
    added.forEach((el) => el.remove());
    added.length = 0;
  });

  it("is raised by the lift and its tallest cut by the same, measured as it renders", () => {
    const rect = (r: Partial<DOMRect>) => (): DOMRect => ({
      x: 0,
      y: 0,
      width: 0,
      height: 0,
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      toJSON: () => ({}),
      ...r,
    });
    const table = document.createElement("div");
    table.getBoundingClientRect = rect({
      top: 0,
      bottom: HEIGHT,
      height: HEIGHT,
      width: 1920,
      right: 1920,
    });
    const dock = document.createElement("div");
    dock.className = "gs-dock-anchor";
    dock.getBoundingClientRect = rect({
      top: 1010,
      bottom: 1070,
      left: 1700,
      right: 1900,
      width: 200,
      height: 60,
    });
    document.body.append(table, dock);
    added.push(table, dock);
    const geometry = layoutGeometry({ width: 1920, height: HEIGHT });
    const proto = HTMLElement.prototype;
    const before = Object.getOwnPropertyDescriptor(proto, "offsetParent");
    Object.defineProperty(proto, "offsetParent", { configurable: true, get: () => table });
    const box = vi.spyOn(proto, "getBoundingClientRect").mockImplementation(
      rect({
        left: 600,
        right: 1300,
        top: 100,
        bottom: 1060,
        width: 700,
        height: 960,
      }),
    );
    try {
      const { container } = render(
        <Tray
          geometry={geometry}
          label="Choose a type"
          from="Adaptive Automaton"
          title="Choose a type"
          actions={null}
        >
          <ul>
            {Array.from({ length: 382 }, (_, i) => (
              <li key={i}>Type {i}</li>
            ))}
          </ul>
        </Tray>,
        { container: table },
      );
      const tray = container.querySelector<HTMLElement>(".gs-tray")!;
      const lift = HEIGHT - 1010 + 8;
      expect(tray.style.bottom).toBe(`${lift}px`);
      expect(tray.style.maxHeight).toBe(`calc(100% - ${lift + TRAY_EDGE}px)`);
    } finally {
      box.mockRestore();
      if (before) Object.defineProperty(proto, "offsetParent", before);
      else delete (proto as { offsetParent?: unknown }).offsetParent;
    }
  });
});

describe('"Choose a type" A to Z (F-0205-H)', () => {
  const opts = (...labels: string[]): DecisionOption[] =>
    labels.map((label, i) => ({ actionId: `type:${i}`, label }) as DecisionOption);

  it("sorts the types, keeping every option and its answer", () => {
    const listed = opts("Zombie", "Elf", "angel", "Goblin", "Advisor");
    const sorted = sortedChoices({ kind: "chooseSomeType" }, listed);
    expect(sorted.map((o) => o.label)).toEqual(["Advisor", "angel", "Elf", "Goblin", "Zombie"]);
    expect(new Set(sorted.map((o) => o.actionId))).toEqual(new Set(listed.map((o) => o.actionId)));
    expect(listed.map((o) => o.label)[0]).toBe("Zombie"); // the game's list is not changed
  });

  it("any other question keeps the game's order", () => {
    const listed = opts("Zombie", "Elf");
    expect(sortedChoices({ kind: "chooseSingleEntityForEffect" }, listed)).toBe(listed);
  });

  it("the choice window lists them through sortedChoices", () => {
    const src = readFileSync(
      join(process.cwd(), "src", "battlefield", "QuestionWindows.tsx"),
      "utf8",
    );
    expect(src).toMatch(
      /const choices = useMemo\(\s*\(\) => sortedChoices\(decision, question\.listed\)/,
    );
  });
});
