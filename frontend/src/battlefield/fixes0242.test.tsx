// @vitest-environment jsdom

// Spec 0242 (Phase 12 Decision 105) -- Canvas 44's picks on the game screen.
//
// F-0242-A  the plate's name and the line under it: the connection's pill
//           stands where this turn's counts stood (the measured half, nothing
//           overlapping, is e2e/plate-lines.spec.ts).
// F-0242-B  "Concede this game?" and Abandon in the shared window: Escape,
//           Enter and the gold button keep playing; it says who wins.
// F-0242-C  the last old buttons wear the game's button look; the open pile
//           tab is softly tinted.
// F-0242-D  Rainbow Dash's coolness: "60%" in its row, what it
//           means in the list, on either player's plate; gone at 0.
// F-0242-E  Opposition Agent's two sentences as the window says them.
// (S4's quiet words: look.test.ts. The worker's half: ActionReportsTest,
// scripts/check-worked-cards.py opposition-agent*, rainbow-dash*.)

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FAMILIES } from "./catalog/entries";
import { CtxContext, ctxOf } from "./catalog/stage";
import { EndAsk } from "./GameScreen";
import { resetKeyOwners, useKeyOwner } from "./keys";
import { ENTER_ORDER } from "./layers";
import { saidWithoutWho } from "./reports";
import { TestPlate } from "./testPlate";
import { player } from "./catalog/madeUp";

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(1920);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(1080);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("fetch", () => Promise.resolve({ ok: false }));
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
});
afterEach(() => {
  resetKeyOwners();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const entries = new Map(FAMILIES.flatMap((f) => f.entries).map((e) => [e.id, e]));
function draw(id: string, state?: string): HTMLElement {
  const entry = entries.get(id)!;
  const ctx = ctxOf(1920, false, false);
  const drawn = state ? entry.states!.find((s) => s.label === state)!.draw : entry.draw;
  return render(
    <MemoryRouter>
      <CtxContext.Provider value={ctx}>{drawn(ctx)}</CtxContext.Provider>
    </MemoryRouter>,
  ).container;
}
const plate = (c: HTMLElement) => c.querySelector<HTMLElement>(".gs-seat-opponent .gs-seat-who")!;

describe("F-0242-A · the name and the line under it", () => {
  it("this turn's counts, and while the game is paused the pill in their place", () => {
    const lines = (state?: string) =>
      [...plate(draw("plate-name", state)).children].map((e) => e.classList[0]);
    expect(lines()).toEqual(["gs-seat-name", "gs-thisturn"]);
    expect(lines("fullest, Away 12 min")).toEqual(["gs-seat-name", "gs-seat-away"]);
  });
});

/** The game's own question under it: what Enter would press if this window did not have it. */
function Under({ log }: { log: string[] }) {
  useKeyOwner(
    "Enter",
    ENTER_ORDER.window,
    true,
    () => log.push("the question under it"),
    (event) => !(event.target as HTMLElement).closest("button"),
  );
  return null;
}

describe("F-0242-B · conceding and abandoning ask in the shared window", () => {
  const open = (what: "concede" | "abandon", busy = false, opponent: string | null = "Pat") => {
    const log: string[] = [];
    const c = render(
      <>
        <Under log={log} />
        <EndAsk
          what={what}
          opponent={opponent}
          busy={busy}
          onEnd={() => log.push("end")}
          onKeep={() => log.push("keep")}
        />
      </>,
    ).container;
    const button = (name: string) =>
      [...c.querySelectorAll("button")].find((b) => b.textContent === name)!;
    return { c, log, button };
  };

  it("says who wins by name, nobody for Abandon, 'Your opponent' before a name is known", () => {
    expect(open("concede").c.textContent).toContain("Pat wins, and it can't be undone.");
    expect(open("abandon").c.textContent).toContain("Nobody wins, and it can't be resumed.");
    expect(open("concede", false, null).c.textContent).toContain("Your opponent wins,");
  });

  for (const what of ["concede", "abandon"] as const)
    it(`${what}: Escape, Enter and the gold button keep playing, and only the plain button ends`, () => {
      const { c, log, button } = open(what);
      const win = c.querySelector<HTMLElement>(".gs-end-ask")!;
      expect(win.contains(document.activeElement)).toBe(true);
      fireEvent.keyDown(document.activeElement!, { key: "Escape" });
      fireEvent.keyDown(document.activeElement!, { key: "Enter" });
      const gold = button("Keep Playing");
      expect(gold.className).toContain("gs-win-btn-main");
      fireEvent.click(gold);
      expect(log).toEqual(["keep", "keep", "keep"]);
      const end = button(what === "concede" ? "Concede" : "End the Game");
      expect(end.className).toContain("gs-win-btn-second");
      // Reached by Tab it keeps its own Enter: nothing takes the key from it.
      act(() => end.focus());
      expect(fireEvent.keyDown(end, { key: "Enter" })).toBe(true);
      expect(log).toHaveLength(3);
      fireEvent.click(end);
      expect(log.at(-1)).toBe("end");
    });

  it("while the game is being ended nothing in it answers", () => {
    const { log, button } = open("abandon", true);
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(button("End the Game").disabled).toBe(true);
    expect(button("Keep Playing").disabled).toBe(true);
    expect(log).toEqual([]);
  });
});

describe("F-0242-C · the last old buttons", () => {
  it("the pile tabs: the game's button, the open one tinted and never solid gold", () => {
    const tabs = [...draw("win-zone-viewer").querySelectorAll<HTMLElement>(".gs-ztray-tab")];
    expect(tabs.length).toBeGreaterThan(1);
    for (const t of tabs) expect(t.className).toContain("gs-win-btn");
    const on = tabs.filter((t) => t.classList.contains("gs-btn-on"));
    expect(on).toHaveLength(1);
    expect(on[0]!.className).not.toContain("gs-win-btn-main");
  });

  it("the card pop-up's Look closer and Close are buttons of the same set", () => {
    const c = draw("win-action-popup");
    const foot = [...c.querySelectorAll(".gs-popup-foot button")];
    expect(foot.map((b) => b.textContent)).toEqual(["Look Closer", "Close"]);
    for (const b of foot) expect(b.className).toContain("gs-win-btn");
  });
});

describe("F-0242-D · Rainbow Dash's coolness", () => {
  const plateOf = (coolness: number | undefined, side: "viewer" | "opponent") =>
    render(
      <TestPlate player={player(side === "viewer" ? 1 : 2, { coolness })} side={side} />,
    ).container.querySelector<HTMLElement>(".gs-mark")!;
  const list = () => document.querySelector(".gs-status-list")!.textContent;

  it("a row; a click says what it means, to whoever looks", () => {
    const mine = plateOf(60, "viewer");
    expect(mine.textContent).toBe("Coolness60%");
    fireEvent.click(mine);
    expect(list()).toContain(
      "Each attack by a creature of yours with flying or haste makes you 20% cooler. At 100%, Sonic Rainboom is ready.",
    );
    cleanup();
    fireEvent.click(plateOf(120, "opponent"));
    expect(list()).toContain("Coolness 120%");
    expect(list()).toContain("a creature of theirs with flying or haste makes them 20% cooler");
  });

  it("no row at 0", () => {
    expect(plateOf(undefined, "viewer")).toBeNull();
  });
});

describe("F-0242-E · a search another player controls", () => {
  it("the window's title names the player, so the sentence starts after it", () => {
    expect(
      saidWithoutWho(
        "RudeLeft controls you while you search your library.",
        "RudeLeft",
        "Opposition Agent",
      ),
    ).toBe("Controls you while you search your library.");
    expect(
      saidWithoutWho(
        "RudeLeft searched your library for you and exiled Grizzly Bears.",
        "RudeLeft",
        "Opposition Agent",
      ),
    ).toBe("Searched your library for you and exiled Grizzly Bears.");
  });
});

// Spec 0262 (Decision 128 S1 A; deep dive 6 B-02) -- the six buttons that were
// left out join the one button set: the second button (outlined), the main
// button, and one soft tint for "this one is on".
describe("F-0262-B · six buttons join the one button set", () => {
  const set = (b: Element) => b.classList.contains("gs-win-btn");
  const main = (b: Element) => b.classList.contains("gs-win-btn-main");

  it("the number dial's − and + are second buttons", () => {
    const steps = [...draw("win-number").querySelectorAll(".gs-dial button")].filter(
      (b) => !b.classList.contains("gs-dial-n"),
    );
    expect(steps.map((b) => b.textContent)).toEqual(["−", "+"]);
    for (const b of steps) expect(set(b) && !main(b)).toBe(true);
  });

  it("the opening hand's answers: the main button and the second, from the one rule", () => {
    const answers = [...draw("win-opening-hand").querySelectorAll(".gs-opening-buttons button")];
    const keep = answers.find((b) => b.textContent?.startsWith("Keep"))!;
    const again = answers.find((b) => b.textContent?.startsWith("Mulligan"))!;
    expect(set(keep) && main(keep)).toBe(true);
    expect(set(again) && !main(again)).toBe(true);
  });

  it("the game sheet: none of the six paints its own edge, ground or ink; the filters' on is the soft tint", () => {
    const sheet = readFileSync(
      resolve(dirname(fileURLToPath(import.meta.url)), "game.css"),
      "utf8",
    );
    for (const piece of [
      "gs-cw-ib",
      "gs-icon-button",
      "gs-dial-step",
      "gs-log-jump",
      "gs-opening-button",
    ]) {
      // The button's own rules (one for a part inside it, `.gs-opening-button small`, aside).
      const rules = [
        ...sheet.matchAll(new RegExp(`([^{}]*\\.${piece}(?::[\\w()-]+)*)\\s*\\{([^}]*)\\}`, "g")),
      ];
      expect(rules.length, piece).toBeGreaterThan(0);
      for (const [, selector, body] of rules) {
        expect(selector, piece).toMatch(/\.gs-win-btn\./);
        expect(body, piece).not.toMatch(/(?:^|[\s;])(?:border(?:-color)?|color):/);
        expect(body, piece).not.toMatch(/gradient/);
      }
    }
    expect(sheet).not.toMatch(/gs-win-chip-on|gs-icon-button-on|gs-opening-quiet/);
    expect(sheet).toMatch(
      /\.gs-win-btn\.gs-btn-on \{[^}]*background: rgb\(var\(--c-gold-line-rgb\) \/ 18%\)/,
    );
  });
});
