// @vitest-environment jsdom

// Spec 0266 (Decision 134, Canvas 65) -- the windows' half of the taste notes:
//
// F-0266-12  small pictures in windows show the whole name; the foot only power and toughness.
// F-0266-13  dungeon rooms in full words; the window grows.

import { render } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import type { Snapshot, SnapshotCard } from "../match/board";
import type { Decision, DiceLayout } from "../match/decision";
import { DiceWindow, DungeonWindow } from "./DiceWindows";
import type { Question } from "./interaction";
import type { Geometry } from "./layout";

const geometry = {
  play: { x: 0, y: 0, w: 1600, h: 1000 },
  inset: 12,
  height: 1080,
} as unknown as Geometry;
const anchor = { x: 1200, y: 300, w: 120, h: 168, scale: 1, rotation: 0, z: 0 };

const card = (over: Partial<SnapshotCard>): SnapshotCard =>
  ({
    id: "card:9",
    art: "f0".repeat(32),
    seat: 1,
    name: "Monitor Monitor",
    kind: "creature",
    types: "Creature — Construct",
    power: 1,
    toughness: 1,
    faceDown: false,
    known: true,
    ...over,
  }) as SnapshotCard;
const board = (battlefield: SnapshotCard[]): Snapshot =>
  ({
    seat: 1,
    battlefield,
    hand: [],
    graveyard: [],
    exile: [],
    stack: [],
    casting: [],
    players: [],
  }) as unknown as Snapshot;
const dice: DiceLayout = {
  how: "reroll",
  sides: 6,
  rolls: [4],
  by: [{ id: "card:9", name: "Monitor Monitor" }],
  price: "{1}",
  power: null,
  toughness: null,
};
const reroll = {
  decisionId: 7,
  kind: "chooseDiceToReroll",
  prompt: "You rolled 4. Choose dice to reroll, or pass.",
  mandatory: false,
  options: [{ actionId: "chooseDiceToReroll:0", label: "Roll: 4" }],
  about: null,
  arrange: { dice },
} as unknown as Decision;

/** game.css's rules (comments out). */
const rules = [
  ...readFileSync(join(__dirname, "game.css"), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .matchAll(/([^{}]+)\{([^{}]*)\}/g),
].map((m) => ({ selector: m[1]!.trim(), body: m[2]! }));
/** The last value game.css and battlefield.css give [prop] on [el] (game.css after battlefield.css, as the page loads them). */
function valueOn(el: Element, prop: string, sheets = rules): string | undefined {
  return sheets
    .filter((r) => {
      try {
        return el.matches(r.selector);
      } catch {
        return false;
      }
    })
    .map((r) => new RegExp(`(?:^|[;\\s])${prop}:\\s*([^;]+)`).exec(r.body)?.[1]?.trim())
    .filter(Boolean)
    .at(-1);
}
const BATTLEFIELD = [
  ...readFileSync(join(__dirname, "battlefield.css"), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .matchAll(/([^{}]+)\{([^{}]*)\}/g),
].map((m) => ({ selector: m[1]!.trim(), body: m[2]! }));
const SHEETS = [...BATTLEFIELD, ...rules];

describe("F-0266-12 · small pictures in windows show the whole name", () => {
  it("Monitor Monitor in the reroll window: its whole name, wrapping at the usual size; its foot 1/1", () => {
    const c = render(
      <DiceWindow
        decision={reroll}
        question={{ listed: reroll.options, onBoard: new Map() } as unknown as Question}
        board={board([card({})])}
        geometry={geometry}
        anchor={anchor}
        busy={false}
        notice={null}
        heading=""
        passWord="Pass"
        artUrl={(a) => a}
        onAnswer={vi.fn()}
      />,
    ).container;
    const picture = c.querySelector<HTMLElement>(".gs-win-picture .bf-card")!;
    const bar = picture.querySelector<HTMLElement>(".bf-bar-top")!;
    const name = bar.querySelector<HTMLElement>(".bf-name")!;
    expect(name.textContent).toBe("Monitor Monitor");
    // Not cut: it wraps (no single line, no "…"), the bar growing to hold it, over the picture.
    expect(valueOn(bar, "white-space", SHEETS)).toBe("normal");
    expect(valueOn(name, "text-overflow", SHEETS)).not.toBe("ellipsis");
    expect(valueOn(name, "overflow", SHEETS)).toBe("visible");
    expect(valueOn(bar, "height", SHEETS)).toBe("auto");
    expect(valueOn(bar, "z-index", SHEETS)).toBeDefined();
    // At the usual size: the bar's letters are every card bar's.
    const barRule = BATTLEFIELD.find((r) => r.selector === ".bf-bar")!;
    expect(valueOn(bar, "font-size", SHEETS)).toBe(
      /font-size:\s*([^;]+)/.exec(barRule.body)![1]!.trim(),
    );
    // The foot: power and toughness, no type.
    const foot = picture.querySelector<HTMLElement>(".bf-bar-bottom")!;
    expect(foot.textContent).toBe("1/1");
  });
});

describe("F-0266-13 · dungeon rooms in full words", () => {
  it("Tomb of Annihilation: Cradle of the Death God's words whole, none cut", () => {
    const tomb = {
      name: "Tomb of Annihilation",
      rooms: [
        {
          name: "Trapped Entry",
          says: "Each player loses 1 life.",
          next: ["Cradle of the Death God"],
        },
        {
          name: "Cradle of the Death God",
          says: "Create The Atropal, a legendary 4/4 black God Horror creature token with deathtouch.",
          next: [],
        },
      ],
    };
    const venture = {
      decisionId: 8,
      kind: "chooseSingleCardFace",
      prompt: "Which dungeon do you want to venture into?",
      mandatory: true,
      options: [{ actionId: "face:0", label: "Tomb of Annihilation" }],
      about: { name: "Nadaar, Selfless Paladin" },
      arrange: { dungeons: [tomb] },
    } as unknown as Decision;
    const c = render(
      <DungeonWindow
        decision={venture}
        question={{ listed: venture.options, onBoard: new Map() } as unknown as Question}
        board={board([])}
        geometry={geometry}
        anchor={anchor}
        busy={false}
        notice={null}
        heading=""
        passWord="Pass"
        artUrl={(a) => a}
        onAnswer={vi.fn()}
      />,
    ).container;
    const line = c.querySelector<HTMLElement>(".gs-place span")!;
    expect(line.textContent).toContain(
      "Cradle of the Death God (create The Atropal, a legendary 4/4 black God Horror creature token with deathtouch)",
    );
    expect(line.textContent).not.toContain("…");
    // It wraps (the window grows): nothing holds it to one line.
    expect(valueOn(line, "white-space", SHEETS)).not.toBe("nowrap");
  });
});
