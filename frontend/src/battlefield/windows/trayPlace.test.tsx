// @vitest-environment jsdom

// A window of cards (each is GameWindow's Tray) never covers your hand and never runs off the
// screen however tall its contents, and "Choose a type" lists its types A to Z.
// "Choose a type" sorts its types A to Z, every option kept;
//           every other question keeps the game's order.

import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { DecisionOption } from "../../match/decision";
import { TRAY_EDGE, Tray, WindowFacts, trayStands } from "./GameWindow";
import { geometry as layoutGeometry, landTop } from "../board/geometry";
import { sortedChoices } from "./questionWords";
import { gameText } from "../../testing/gameFiles";

describe("a window of cards stands clear of your hand", () => {
  for (const [width, height] of [
    [1920, 1080],
    [2560, 1440],
  ] as const) {
    const g = layoutGeometry({ width, height });
    const place = (tall: number) => {
      const { bottom, maxHeight } = trayStands(g, tall);
      const h = Math.min(tall, maxHeight);
      return { top: height - bottom - h, foot: height - bottom };
    };
    it(`at ${width}x${height}: above your lands while it fits there, else above your hand`, () => {
      expect(place(400).foot).toBeLessThan(landTop(g));
      for (const tall of [100, 400, 700, 900, 1080, 5000]) {
        const { top, foot } = place(Math.min(tall, trayStands(g, tall).maxHeight));
        expect(foot, `${tall}px`).toBeLessThan(g.handTop);
        expect(top, `${tall}px`).toBeGreaterThanOrEqual(TRAY_EDGE - 1);
      }
    });
  }

  it("the real window takes that place, left of the card that asks", () => {
    const g = layoutGeometry({ width: 1920, height: 1080 });
    const card = { x: 1350, y: 340, w: 280, h: 400 };
    const { container } = render(
      <WindowFacts.Provider value={{ notice: null, actingFor: null, beside: { card, left: 1250 } }}>
        <Tray geometry={g} from="Staggershock" title="Choose a card" actions={null}>
          <p>One</p>
        </Tray>
      </WindowFacts.Provider>,
    );
    const tray = container.querySelector<HTMLElement>(".gs-tray")!;
    expect(tray.className).toContain("gs-tray-beside");
    expect(parseFloat(tray.style.left)).toBeLessThan(1250);
    expect(1080 - parseFloat(tray.style.bottom)).toBeLessThan(g.handTop);
  });
});

describe('"Choose a type" A to Z', () => {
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
    const src = gameText("ChoiceWindow.tsx");
    expect(src).toMatch(
      /const choices = useMemo\(\s*\(\) => sortedChoices\(decision, question\.listed\)/,
    );
  });
});
