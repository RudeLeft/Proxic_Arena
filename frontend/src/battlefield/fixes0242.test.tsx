// @vitest-environment jsdom

// Spec 0242 (Phase 12 Decision 105) -- Canvas 44's picks on the game screen.
//
// F-0242-A  the plate's lines: the hand count and the Belt share one; the
//           connection's pill stands where this turn's counts stood (the
//           measured half, nothing overlapping, is e2e/plate-lines.spec.ts).
// F-0242-B  "Concede this game?" and Abandon in the shared window: Escape,
//           Enter and the gold button keep playing; it says who wins.
// F-0242-C  the last old buttons wear the game's button look; the open pile
//           tab is softly tinted.
// (S4's quiet words: look.test.ts.)

import { act, fireEvent, render } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FAMILIES } from "./catalog/entries";
import { CtxContext, ctxOf } from "./catalog/stage";
import { EndAsk } from "./GameScreen";
import { resetKeyOwners, useKeyOwner } from "./keys";
import { ENTER_ORDER } from "./layers";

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

describe("F-0242-A · the Belt shares a line with the hand count", () => {
  it("someone watching: the name, the counts, then the hand and the Belt on one line", () => {
    const who = plate(draw("plate-belt"));
    expect([...who.children].map((e) => e.className)).toEqual([
      "gs-seat-name",
      "gs-thisturn",
      "gs-seat-marks",
    ]);
    const line = who.querySelector(".gs-seat-marks")!;
    expect(line.querySelector(".gs-seat-hand")!.textContent).toBe("5");
    expect(line.querySelector(".gs-seat-hand")!.getAttribute("data-hover-note-line")).toBe(
      "5 cards in hand.",
    );
    expect(line.querySelector(".pa-belt-mark")).not.toBeNull();
  });

  it("while the game is paused the pill stands where the counts stood", () => {
    const full = plate(draw("plate-belt", "someone watching, fullest"));
    expect(full.querySelector(".gs-thisturn")).not.toBeNull();
    const away = plate(draw("plate-belt", "someone watching, fullest, Away 12 min"));
    expect(away.querySelector(".gs-thisturn")).toBeNull();
    expect(away.children).toHaveLength(3);
    expect(away.querySelector(".gs-seat-away")!.textContent).toBe("Away 12 min");
    // Beside the poison ring it has less room.
    expect(away.className).toContain("gs-seat-who-near");
    const plain = plate(draw("plate-belt", "someone watching, plain, Dropped"));
    expect(plain.className).toBe("gs-seat-who");
  });

  it("a player is not told the other hand's count there, and keeps the Belt", () => {
    const who = plate(draw("plate-belt", "the other player's screen, plain"));
    expect(who.querySelector(".gs-seat-hand")).toBeNull();
    expect(who.querySelector(".pa-belt-mark")).not.toBeNull();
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
      const gold = button("Keep playing");
      expect(gold.className).toContain("gs-win-btn-main");
      fireEvent.click(gold);
      expect(log).toEqual(["keep", "keep", "keep"]);
      const end = button(what === "concede" ? "Concede" : "End the match");
      expect(end.className).toContain("gs-win-btn-quiet");
      // Reached by Tab it keeps its own Enter: nothing takes the key from it.
      act(() => end.focus());
      expect(fireEvent.keyDown(end, { key: "Enter" })).toBe(true);
      expect(log).toHaveLength(3);
      fireEvent.click(end);
      expect(log.at(-1)).toBe("end");
    });

  it("while the match is being ended nothing in it answers", () => {
    const { log, button } = open("abandon", true);
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect((button("End the match") as HTMLButtonElement).disabled).toBe(true);
    expect((button("Keep playing") as HTMLButtonElement).disabled).toBe(true);
    expect(log).toEqual([]);
  });
});

describe("F-0242-C · the last old buttons", () => {
  it("the pile tabs: the game's button, the open one tinted and never solid gold", () => {
    const tabs = [...draw("win-zone-viewer").querySelectorAll<HTMLElement>('[role="tab"]')];
    expect(tabs.length).toBeGreaterThan(1);
    for (const t of tabs) expect(t.className).toContain("gs-win-btn");
    const on = tabs.filter((t) => t.getAttribute("aria-selected") === "true");
    expect(on).toHaveLength(1);
    expect(on[0]!.className).toContain("gs-ztray-tab-on");
    expect(on[0]!.className).not.toContain("gs-win-btn-main");
  });

  it("the card pop-up's Look closer and Close are buttons of the same set", () => {
    const c = draw("win-action-popup");
    const foot = [...c.querySelectorAll(".gs-popup-foot button")];
    expect(foot.map((b) => b.textContent)).toEqual(["Look closer", "Close"]);
    for (const b of foot) expect(b.className).toContain("gs-win-btn");
  });
});
