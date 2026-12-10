// @vitest-environment jsdom

// Spec 0170 -- Phase 12 Standard 1: the battlefield's one layer list, the
// one arrow drawing, the pop-out portal, the input rule and "one key, one
// owner" (F-0170-A to F-0170-G).

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Snapshot } from "../match";
import { AimLayerContext, AimPointer } from "./AimPointer";
import { Board } from "./Board";
import { combatScript } from "./fixture";
import { keyOwners, resetKeyOwners, typing, useKeyOwner } from "./keys";
import { KnownTop } from "./knownTop";
import {
  ESCAPE_ORDER,
  INSIDE,
  LAYER,
  LAYER_ORDER,
  LEVEL,
  layerStyleText,
  SPACE_ORDER,
} from "./layers";
import { geometry } from "./layout";
import { popOutPlace } from "./PopOut";
import { StatusTray } from "./StatusTray";
import { ThisTurnCounts } from "./thisTurn";

const src = (name: string) =>
  readFileSync(join(process.cwd(), "src", "battlefield", name), "utf8").replace(/\r\n/g, "\n");
const size = { width: 1920, height: 1080 };

beforeEach(() => {
  // jsdom has no layout: the board's measuring and the pop-outs' watching are stubbed.
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(size.width);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(size.height);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
});
afterEach(() => {
  resetKeyOwners();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("F-0170-A · the one list (Standard 1, items 1 and 2)", () => {
  it("names the standard's twenty-four layers, bottom to top, and never goes down", () => {
    expect(LAYER_ORDER).toEqual([
      "table",
      "rail",
      "cards",
      "light",
      "raised",
      "stack",
      "fans",
      "hand",
      "arrows",
      "effects",
      "marks",
      "popouts",
      "casting",
      "notices",
      "prompts",
      "replay",
      "reports",
      "decision",
      "state",
      "gear",
      "chat",
      "closeups",
      "loading",
      "dev",
    ]);
    for (let i = 1; i < LAYER_ORDER.length; i++) {
      const below = LAYER[LAYER_ORDER[i - 1]!];
      const here = LAYER[LAYER_ORDER[i]!];
      expect(here, `${LAYER_ORDER[i]} over ${LAYER_ORDER[i - 1]}`).toBeGreaterThanOrEqual(below);
      // Two families share a number only where the standard interleaves them
      // (the table light's dims sit under the raised fighters they frame).
      if (here === below) expect([LAYER_ORDER[i - 1], LAYER_ORDER[i]]).toEqual(["light", "raised"]);
    }
    expect(Object.isFrozen(LAYER)).toBe(true);
  });

  it("the arrows (place 2) are over every card and under the casting card, pop-outs, notices and windows", () => {
    const highestCard = Math.max(LEVEL.handRead + 60, LEVEL.fanFloat, LEVEL.stackSplit);
    expect(LAYER.arrows).toBeGreaterThan(highestCard);
    for (const over of [
      "casting",
      "popouts",
      "notices",
      "prompts",
      "reports",
      "decision",
      "state",
    ] as const)
      expect(LAYER[over], over).toBeGreaterThan(LAYER.arrows);
    // Decision 21's answer to the owner: damage numbers and slashes stay over the arrows.
    expect(LEVEL.effectsBox).toBeGreaterThan(LAYER.arrows);
    expect(LEVEL.effectsBox).toBeLessThan(LAYER.marks);
  });

  it("the chat stays over every game window (Decision 20); only close-ups and loading above it", () => {
    for (const under of ["reports", "decision", "state", "gear"] as const)
      expect(LAYER.chat).toBeGreaterThan(LAYER[under]);
    expect(LAYER.closeups).toBeGreaterThan(LEVEL.chatFloating);
    expect(LAYER.loading).toBeGreaterThan(LAYER.closeups);
  });

  it("the game-state windows are over the decision and report windows, under the gear", () => {
    expect(LAYER.state).toBeGreaterThan(LAYER.decision);
    expect(LAYER.state).toBeGreaterThan(LAYER.reports);
    expect(LAYER.gear).toBeGreaterThan(LAYER.state);
  });

  it("writes every layer and inside name as a CSS custom property", () => {
    const text = layerStyleText();
    for (const name of LAYER_ORDER) expect(text).toContain(`--layer-${name}: ${LAYER[name]};`);
    expect(text).toContain("--inside-behind2: -2;");
    expect(text).toContain(`--inside-hover: ${INSIDE.hover};`);
    expect(text).toContain("--screen-over-page: 20;");
  });

  it("every layer name the two sheets use exists, and no z-index is a bare number (ci/check-layers.mjs)", () => {
    const names = new Set(LAYER_ORDER.map((n) => `--layer-${n}`));
    for (const sheet of ["game.css", "battlefield.css"]) {
      const used = [...src(sheet).matchAll(/var\((--layer-[a-z]+)\)/g)].map((m) => m[1]!);
      expect(used.length, `${sheet} uses the list`).toBeGreaterThan(0);
      for (const name of used) expect(names.has(name), `${sheet}: ${name}`).toBe(true);
      expect(src(sheet)).not.toMatch(/z-index:\s*-?\d/);
    }
    const out = execFileSync("node", [join(process.cwd(), "..", "ci", "check-layers.mjs")], {
      encoding: "utf8",
    });
    expect(out).toContain("every z-index under frontend/src/battlefield is a layer name");
  });
});

describe("F-0170-B · one arrow drawing (move 1; Decision 21)", () => {
  const s8 = combatScript(8);
  const geo = geometry(size);
  const from = { x: 838, y: 365, w: 244, h: 350, scale: 2.5, rotation: 0, z: 0 };

  it("the aiming beam draws inside the board's arrow SVG, at the arrows' level; no second SVG", () => {
    const c = render(
      <Board
        battlefield={s8.board.battlefield}
        hand={s8.board.hand}
        viewerSeat={s8.board.viewerSeat}
        artUrl={(a) => a}
        combat={s8.combat}
        stack={s8.stack}
        overlay={() => <AimPointer geometry={geo} from={from} attach={null} />}
      />,
    ).container;
    const lines = c.querySelector<HTMLElement>("svg.bf-lines")!;
    expect(Number(lines.style.zIndex)).toBe(LAYER.arrows);
    const pointer = c.querySelector(".bf-pointer")!;
    expect(pointer.tagName.toLowerCase()).toBe("g");
    expect(lines.contains(pointer)).toBe(true);
    expect(pointer.querySelector(".bf-pointer-beam")).not.toBeNull();
    expect(c.querySelectorAll("svg.bf-pointer")).toHaveLength(0);
    // The settled lines come first: the beam you aim is drawn over them.
    const aim = lines.querySelector(".bf-lines-aim")!;
    expect(aim.contains(pointer)).toBe(true);
    expect(aim.previousElementSibling?.classList.contains("bf-lines-leaving")).toBe(true);
    // Every stack card and every table card is under the one drawing.
    for (const slot of c.querySelectorAll<HTMLElement>(".bf-slot"))
      expect(Number(slot.style.zIndex)).toBeLessThan(LAYER.arrows);
  });

  it("the tab preview sits at the same layer; without a board to draw into, the beam has its own SVG there", () => {
    const c = render(
      <AimLayerContext.Provider value={null}>
        <AimPointer geometry={geo} from={from} attach="Bonesplitter" />
        <AimPointer geometry={geo} from={from} attach={null} />
      </AimLayerContext.Provider>,
    ).container;
    expect(Number(c.querySelector<HTMLElement>(".bf-tab-preview")!.style.zIndex)).toBe(
      LAYER.arrows,
    );
    expect(Number(c.querySelector<HTMLElement>("svg.bf-pointer")!.style.zIndex)).toBe(LAYER.arrows);
  });
});

type Player = Snapshot["players"][number];
const player = (over: Partial<Player> = {}): Player => ({
  seat: 1,
  name: "RudeLeft",
  life: 20,
  handCount: 7,
  libraryCount: 40,
  graveyardCount: 0,
  counters: [],
  designations: [],
  command: [],
  ringTempted: 0,
  dungeonsCompleted: [],
  manaPool: {},
  ...over,
});

/** A game screen's shell: the rail's piece inside, the pop-out layer beside it. */
function screen(inside: React.ReactNode) {
  return (
    <section className="gs-screen">
      <div className="bf-board">
        <aside className="bf-rail">
          <div className="gs-rail">{inside}</div>
        </aside>
      </div>
      <div className="gs-popouts" />
    </section>
  );
}

describe("F-0170-C · the plate pop-outs leave the rail through the portal (move 2)", () => {
  it("a status list opens in the pop-out layer, not in the rail; a click inside it is not a click away; Escape closes it", () => {
    const c = render(
      screen(<StatusTray player={player({ command: ["Chandra emblem"] })} side="viewer" />),
    ).container;
    fireEvent.click(c.querySelector(".gs-chip-zone")!);
    const list = c.querySelector(".gs-status-list")!;
    expect(list.closest(".gs-popouts")).not.toBeNull();
    expect(list.closest(".gs-rail")).toBeNull();
    expect(list.classList.contains("gs-status-list-viewer")).toBe(true);
    expect(list.closest(".gs-popout")!.classList.contains("gs-popout-bottom-right")).toBe(true);
    act(() => {
      fireEvent.pointerDown(list.querySelector(".gs-status-from")!);
    });
    expect(c.querySelector(".gs-status-list")).not.toBeNull();
    act(() => {
      fireEvent.keyDown(document.body, { key: "Escape" });
    });
    expect(c.querySelector(".gs-status-list")).toBeNull();
  });

  it("the opponent's list hangs from its tray's top; yours stands on its bottom", () => {
    const c = render(
      screen(
        <StatusTray player={player({ seat: 2, command: ["Chandra emblem"] })} side="opponent" />,
      ),
    ).container;
    fireEvent.click(c.querySelector(".gs-chip-zone")!);
    expect(c.querySelector(".gs-popout")!.classList.contains("gs-popout-top-right")).toBe(true);
  });

  it("the this-turn list and the known cards open in the pop-out layer too", () => {
    const counts = { spells: 2, lifeGained: 0, leftBattlefield: false };
    const c = render(
      screen(
        <>
          <ThisTurnCounts counts={counts} name="RudeLeft" mine side="viewer" />
          <div className="gs-zones">
            <KnownTop
              cards={[{ id: "card:1", name: "Lightning Bolt", kind: "instant" } as never]}
            />
          </div>
        </>,
      ),
    ).container;
    fireEvent.mouseEnter(c.querySelector(".gs-thisturn")!);
    expect(c.querySelector(".gs-thisturn-list")!.closest(".gs-popouts")).not.toBeNull();
    expect(c.querySelector(".gs-known")!.closest(".gs-popouts")).not.toBeNull();
    expect(c.querySelector(".gs-zones .gs-known")).toBeNull();
    expect(c.querySelector(".gs-zones [data-known-at]")).not.toBeNull();
  });

  it("without a game screen round it (a bare tray), the list draws in place", () => {
    const c = render(
      <StatusTray player={player({ command: ["Chandra emblem"] })} side="viewer" />,
    ).container;
    fireEvent.click(c.querySelector(".gs-chip-zone")!);
    expect(c.querySelector(".gs-status .gs-status-list")).not.toBeNull();
  });

  it("places a pop-out's corner at the anchor's corner moved by rail units, scaled as the rail is", () => {
    const rect = (x: number, y: number, w: number, h: number) =>
      ({ left: x, top: y, right: x + w, bottom: y + h, width: w, height: h, x, y }) as DOMRect;
    const layer = rect(0, 0, 1920, 1080);
    // A tray 216 wide drawn at 1.2: 7.4 + 14 units left of it is 25.68 px.
    const tray = rect(1700, 300, 216 * 1.2, 34 * 1.2);
    const top = popOutPlace(tray, 1.2, layer, "top-right", -(7.4 + 14), -4);
    expect(top.right).toBeCloseTo(1920 - (1700 - 21.4 * 1.2), 5);
    expect(top.top).toBeCloseTo(300 - 4 * 1.2, 5);
    expect(top.transform).toBe("scale(1.2000)");
    expect(top.transformOrigin).toBe("top right");
    const bottom = popOutPlace(tray, 1.2, layer, "bottom-right", -(7.4 + 14), 4);
    expect(bottom.bottom).toBeCloseTo(1080 - (300 + 34 * 1.2 + 4 * 1.2), 5);
    expect(bottom.transformOrigin).toBe("bottom right");
    const hold = popOutPlace(rect(1750, 640, 53, 24), 1, layer, "top-left", 0, 0);
    expect(hold).toMatchObject({ left: 1750, top: 640, transformOrigin: "top left" });
  });

  it("the rail no longer lifts for a stepping map, and the lists carry no number of their own", () => {
    const css = src("game.css");
    expect(css).not.toMatch(/\.bf-rail:has\(\.gs-map-stepping\)\s*\{/);
    expect(css).not.toMatch(/\.gs-map-stepping\s*\{\s*z-index/);
    for (const list of [".gs-status-list", ".gs-watching-list", ".gs-thisturn-list", ".gs-known"]) {
      const at = css.indexOf(`\n${list} {`);
      expect(at, list).toBeGreaterThanOrEqual(0);
      const rule = css.slice(at, css.indexOf("}", at));
      expect(rule, `${list} has no z-index`).not.toMatch(/z-index/);
      expect(rule, `${list} is placed by its holder`).toMatch(/position: relative;/);
    }
    expect(css).toMatch(/\.gs-popouts \{[^}]*z-index: var\(--layer-popouts\);/);
  });
});

describe("F-0170-D · moves 3 to 5: game-state windows, notices, the Report dialog", () => {
  it("the pause and result windows' holder is at the game-state layer with the away window; 0169's lift is gone", () => {
    const css = src("game.css");
    expect(css).toMatch(/\.bf-gamestate \{[^}]*z-index: var\(--layer-state\);/);
    expect(css).toMatch(/\.gs-away-front \{[^}]*z-index: var\(--layer-state\);/);
    expect(css).not.toMatch(/\.bf-top\.bf-top-over\s*\{/);
    expect(src("Board.tsx")).not.toMatch(/topRaised|bf-top-over/);
    expect(src("GameScreen.tsx")).toMatch(/state=\{/);
  });

  it("the turn sweep and the nothing-to-do note are notices; the casting card is under them", () => {
    const css = src("game.css");
    expect(css).toMatch(/\.gs-turn-sweep \{[^}]*z-index: var\(--layer-notices\);/);
    expect(css).toMatch(/\.gs-nothing-note \{[^}]*z-index: var\(--layer-notices\);/);
    expect(css).toMatch(/\.bf-top \{[^}]*z-index: var\(--layer-notices\);/);
    expect(css).toMatch(/\.gs-cast \{[^}]*z-index: var\(--layer-casting\);/);
    expect(LAYER.notices).toBeGreaterThan(LAYER.casting);
  });

  it("the Report dialog opened from the game sits with the close-ups", () => {
    const css = src("game.css");
    expect(css).toMatch(
      /\.gs-screen > \.pa-report-backdrop \{[^}]*z-index: var\(--layer-closeups\);/,
    );
    const dialog = readFileSync(join(process.cwd(), "src", "ReportDialog.tsx"), "utf8");
    expect(dialog).toMatch(/createPortal\(dialog, screen\)/);
  });
});

describe("F-0170-E · the input rule (Standard 1, item 6)", () => {
  it("a window faded by Peek takes no clicks; its Peek button still does", () => {
    const css = src("game.css");
    expect(css).toMatch(/\.gs-win-peek \{[^}]*pointer-events: none;/);
    expect(css).toMatch(/\.gs-win-peek \.gs-peek-btn \{[^}]*pointer-events: auto;/);
  });

  it("a stack card hidden under its own flight takes no clicks until it lands", () => {
    const s8 = combatScript(8);
    const shock = s8.stack[0]!;
    const draw = (hidden: string | null) => (
      <Board
        battlefield={s8.board.battlefield}
        hand={s8.board.hand}
        viewerSeat={s8.board.viewerSeat}
        artUrl={(a) => a}
        combat={s8.combat}
        stack={s8.stack}
        hiddenStack={hidden}
        quietStack={new Set([shock.id])}
      />
    );
    const view = render(draw(shock.id));
    const slot = () =>
      view.container
        .querySelector<HTMLElement>(`[data-object-id="${shock.id}"]`)!
        .closest<HTMLElement>(".bf-stack-slot")!;
    expect(slot().style.opacity).toBe("0");
    expect(slot().style.pointerEvents).toBe("none");
    view.rerender(draw(null));
    expect(slot().style.pointerEvents).toBe("");
  });

  it("the reading card takes the pointer only to hand its click to its own hand card", () => {
    expect(src("battlefield.css")).toMatch(/\.bf-read \{[^}]*pointer-events: auto;/);
    expect(src("battlefield.css")).toMatch(/\.bf-read \* \{\s*pointer-events: none;/);
    // The real click is checked in fixes0094.test.tsx ("hands its click to its own card").
  });

  it("the arrows, the table light, effects, marks, notices and the replay never take the pointer", () => {
    const bf = src("battlefield.css");
    const game = src("game.css");
    for (const sel of [
      ".bf-lines",
      ".bf-pointer",
      ".bf-tab-preview",
      ".bf-effects",
      ".bf-fight-dim",
      ".bf-tethers",
      ".bf-sweep",
      ".bf-wash",
    ])
      expect(bf, sel).toMatch(
        new RegExp(`\\n${sel.replace(".", "\\.")} \\{[^}]*pointer-events: none;`),
      );
    for (const sel of [
      ".gs-balls",
      ".gs-flights",
      ".gs-turn-sweep",
      ".gs-nothing-note",
      ".bf-top",
      ".bf-gamestate",
      ".gs-popouts",
      ".gs-replay",
      ".gs-cast",
    ])
      expect(game, sel).toMatch(
        new RegExp(`\\n${sel.replace(".", "\\.")} \\{[^}]*pointer-events: none;`),
      );
  });
});

describe("F-0170-F · one key, one owner (Standard 1, item 7; Decision 22)", () => {
  beforeEach(() => resetKeyOwners());

  function Owner({
    which,
    rank,
    on,
    log,
  }: {
    which: "Escape" | "Space";
    rank: number;
    on: boolean;
    log: string[];
  }) {
    useKeyOwner(which, rank, on, () => log.push(`${which}:${rank}`));
    return null;
  }

  it("Escape goes to the top-most open thing only, in the standard's order", () => {
    const log: string[] = [];
    const view = render(
      <>
        <Owner which="Escape" rank={ESCAPE_ORDER.unselect} on log={log} />
        <Owner which="Escape" rank={ESCAPE_ORDER.cancel} on log={log} />
        <Owner which="Escape" rank={ESCAPE_ORDER.popOut} on log={log} />
      </>,
    );
    expect(keyOwners("Escape")).toEqual([
      ESCAPE_ORDER.popOut,
      ESCAPE_ORDER.cancel,
      ESCAPE_ORDER.unselect,
    ]);
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(log).toEqual([`Escape:${ESCAPE_ORDER.popOut}`]);
    // The pop-out closed: the next press cancels; attackers stay selected.
    view.rerender(
      <>
        <Owner which="Escape" rank={ESCAPE_ORDER.unselect} on log={log} />
        <Owner which="Escape" rank={ESCAPE_ORDER.cancel} on log={log} />
        <Owner which="Escape" rank={ESCAPE_ORDER.popOut} on={false} log={log} />
      </>,
    );
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(log).toEqual([`Escape:${ESCAPE_ORDER.popOut}`, `Escape:${ESCAPE_ORDER.cancel}`]);
    expect(ESCAPE_ORDER.closeUp).toBeLessThan(ESCAPE_ORDER.gameMenu);
    expect(ESCAPE_ORDER.gameMenu).toBeLessThan(ESCAPE_ORDER.popOut);
    expect(ESCAPE_ORDER.popOut).toBeLessThan(ESCAPE_ORDER.actionPopup);
    expect(ESCAPE_ORDER.actionPopup).toBeLessThan(ESCAPE_ORDER.cancel);
    expect(ESCAPE_ORDER.cancel).toBeLessThan(ESCAPE_ORDER.unselect);
  });

  it("a press that an owner took is marked, so nothing else acts on it; one nobody owns is left alone", () => {
    const log: string[] = [];
    render(<Owner which="Escape" rank={ESCAPE_ORDER.gameMenu} on log={log} />);
    const taken = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    document.body.dispatchEvent(taken);
    expect(taken.defaultPrevented).toBe(true);
    const free = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
    document.body.dispatchEvent(free);
    expect(free.defaultPrevented).toBe(false);
    expect(log).toEqual([`Escape:${ESCAPE_ORDER.gameMenu}`]);
  });

  it("Space: typing in the chat keeps it; then 'resolve now'; then Peek", () => {
    const log: string[] = [];
    const Resolve = ({ counting }: { counting: boolean }) => {
      useKeyOwner("Space", SPACE_ORDER.resolveNow, counting, () => log.push("resolve"));
      return null;
    };
    const Peek = () => {
      useKeyOwner("Space", SPACE_ORDER.peek, true, () => log.push("peek"));
      return null;
    };
    const c = render(
      <>
        <textarea aria-label="chat" />
        <Resolve counting />
        <Peek />
      </>,
    ).container;
    fireEvent.keyDown(c.querySelector("textarea")!, { key: " ", code: "Space" });
    expect(log).toEqual([]);
    expect(typing(c.querySelector("textarea"))).toBe(true);
    fireEvent.keyDown(document.body, { key: " ", code: "Space" });
    expect(log).toEqual(["resolve"]);
    expect(SPACE_ORDER.resolveNow).toBeLessThan(SPACE_ORDER.peek);
  });

  it("an owner may let a press go (a focused button keeps its own Space), and the next owner takes it", () => {
    const log: string[] = [];
    const Resolve = () => {
      useKeyOwner(
        "Space",
        SPACE_ORDER.resolveNow,
        true,
        () => log.push("resolve"),
        (event) => !(event.target instanceof HTMLButtonElement),
      );
      return null;
    };
    const Peek = () => {
      useKeyOwner("Space", SPACE_ORDER.peek, true, () => log.push("peek"));
      return null;
    };
    const c = render(
      <>
        <button type="button">a picture</button>
        <Resolve />
        <Peek />
      </>,
    ).container;
    fireEvent.keyDown(c.querySelector("button")!, { key: " ", code: "Space" });
    expect(log).toEqual(["peek"]);
  });

  it("no piece listens for Escape or Space on its own any more", () => {
    const screen = src("GameScreen.tsx");
    expect(screen).not.toMatch(/event\.key === "Escape"/);
    expect(screen).not.toMatch(/event\.key !== "Escape"/);
    expect(screen).not.toMatch(/event\.key !== " "/);
    expect(src("StatusTray.tsx")).not.toMatch(/event\.key === "Escape"/);
    expect(src("GameWindow.tsx")).not.toMatch(/event\.code !== "Space"/);
  });
});
