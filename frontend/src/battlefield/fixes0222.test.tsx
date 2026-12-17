// @vitest-environment jsdom

// Spec 0222 (Phase 12 Decision 95 S9, Canvas 40 section 9) -- the seven
// behind-the-scenes fixes. The question bar's retirement (F-0222-D) is on the
// real game screen, in fixes0222screen.test.tsx.
//
// F-0222-A  Tab stays inside the open window; a close-up holds it first; the chat keeps its own.
// F-0222-B  the attacker pointed at is let go when it leaves or stops attacking.
// F-0222-C  a mark that plays once goes in its time, whether or not its animation ran.
// F-0222-E  the tray's floating mana opens the status list, as every other tray item does.
// F-0222-F  the window helpers are written once.
// F-0222-G  the developer board loads the game's hiding rule.

import { act, fireEvent, render } from "@testing-library/react";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { useRef, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Snapshot, SnapshotCard } from "../match";
import { AwayWindow } from "./AwayWindow";
import { Board, WASH_MS, liveAimed, type BoardCard } from "./Board";
import { combatScript } from "./fixture";
import { holdingWindow, useHoldsFocus } from "./focusHold";
import { GONE_MARGIN_MS, useGoneAfter } from "./goneAfter";
import { StatusTray } from "./StatusTray";
import { BigCard, NO_LABEL, targetName } from "./windowParts";

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(1920);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(1080);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  (Element.prototype as unknown as { animate: unknown }).animate = function () {
    return {
      onfinish: null,
      oncancel: null,
      cancel() {},
      finish() {},
      playState: "running",
      currentTime: 0,
      playbackRate: 1,
      finished: new Promise(() => {}),
      effect: { getComputedTiming: () => ({ endTime: 0, iterations: 1 }) },
      updatePlaybackRate: () => {},
    } as unknown as Animation;
  };
  (Element.prototype as unknown as { getAnimations: unknown }).getAnimations = () => [];
});
afterEach(() => {
  delete (Element.prototype as unknown as { animate?: unknown }).animate;
  delete (Element.prototype as unknown as { getAnimations?: unknown }).getAnimations;
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const tab = (shift = false) =>
  fireEvent.keyDown(document.activeElement ?? document.body, { key: "Tab", shiftKey: shift });
const focused = () => (document.activeElement as HTMLElement | null)?.textContent?.trim() ?? "";

// --- F-0222-A · Tab stays inside the open window --------------------------------------------

/** A table card behind, a chat box, and a test window that holds the keyboard. */
function Scene({ modal = false, withWindow = true }: { modal?: boolean; withWindow?: boolean }) {
  return (
    <>
      <button type="button" className="table-card">
        Grizzly Bears
      </button>
      <div className="gs-chat">
        <input aria-label="Message the game" />
        <button type="button">Send</button>
      </div>
      {withWindow && <TestWindow modal={modal} name="Window" />}
      <button type="button" className="table-card">
        Llanowar Elves
      </button>
    </>
  );
}
function TestWindow({ modal, name }: { modal: boolean; name: string }) {
  const self = useRef<HTMLDivElement | null>(null);
  useHoldsFocus(self, modal);
  return (
    <div ref={self} role="dialog" aria-label={name}>
      <button type="button">{`${name} one`}</button>
      <button type="button" disabled>
        {`${name} off`}
      </button>
      <button type="button">{`${name} two`}</button>
    </div>
  );
}

describe("F-0222-A · Tab stays inside the open window (F-LAY-12)", () => {
  it("from the table, Tab goes into the window and round it, never back to the cards", () => {
    const c = render(<Scene />).container;
    const bears = c.querySelector<HTMLButtonElement>(".table-card")!;
    act(() => bears.focus());
    tab();
    expect(focused()).toBe("Window one");
    tab();
    expect(focused()).toBe("Window two");
    tab();
    expect(focused()).toBe("Window one");
    tab(true);
    expect(focused()).toBe("Window two");
    // Nothing focused at all: Tab still goes into the window.
    act(() => (document.activeElement as HTMLElement).blur());
    tab();
    expect(focused()).toBe("Window one");
  });

  it("with no window open, Tab is the browser's own", () => {
    const c = render(<Scene withWindow={false} />).container;
    act(() => c.querySelector<HTMLButtonElement>(".table-card")!.focus());
    const event = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
    document.activeElement!.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
    expect(holdingWindow()).toBeNull();
  });

  it("typing in the chat keeps its own Tab", () => {
    const c = render(<Scene />).container;
    const chat = c.querySelector<HTMLInputElement>(".gs-chat input")!;
    act(() => chat.focus());
    const event = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
    chat.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
  });

  it("a close-up holds the keyboard before any other open window; closed, the window has it again", () => {
    const draw = (closeUp: boolean) => (
      <>
        {closeUp && <TestWindow modal name="Close-up" />}
        <TestWindow modal={false} name="Question" />
      </>
    );
    const view = render(draw(true));
    // The question opened after the close-up, and still the close-up holds it.
    view.rerender(draw(true));
    tab();
    expect(focused()).toBe("Close-up one");
    tab();
    tab();
    expect(focused()).toBe("Close-up one");
    view.rerender(draw(false));
    tab();
    expect(focused()).toBe("Question one");
  });

  it("a real window: the away window holds the keyboard (its Peek, Keep waiting, End the game)", () => {
    const c = render(
      <>
        <button type="button" className="table-card">
          Grizzly Bears
        </button>
        <AwayWindow
          name="Bob"
          face={null}
          minutes={5}
          note={null}
          sent={false}
          onWait={() => {}}
          onEnd={() => {}}
        />
      </>,
    ).container;
    act(() => c.querySelector<HTMLButtonElement>(".table-card")!.focus());
    const seen: string[] = [];
    for (let i = 0; i < 4; i++) {
      tab();
      seen.push(focused());
    }
    expect(seen[0]).toBe("Peek");
    expect(seen).toContain("Keep waiting");
    expect(seen).not.toContain("Grizzly Bears");
    expect(seen[3]).toBe("Peek");
  });
});

// --- F-0222-B · the attacker pointed at is let go when it leaves ----------------------------

describe("F-0222-B · the attacker pointed at outlives no card (F-LAY-13)", () => {
  const art = (a: string) => a;
  const tethers = (c: Element) =>
    [...c.querySelectorAll<SVGGElement>("[data-block-tether]")].map((m) => ({
      attacker: m.dataset.attacker!,
      dim: m.classList.contains("bf-block-tether-dim"),
    }));
  const attackLines = (c: Element) =>
    [...c.querySelectorAll('[data-line="attack"]')].map(
      (g) => `${g.getAttribute("data-from")}>${g.getAttribute("data-to")}`,
    );
  function draw(battlefield: BoardCard[], combat: ReturnType<typeof combatScript>["combat"]) {
    const s = combatScript(2);
    return (
      <Board
        battlefield={battlefield}
        hand={s.board.hand}
        viewerSeat={s.board.viewerSeat}
        artUrl={art}
        combat={combat}
        stack={[]}
      />
    );
  }

  it("an attacker that dies under the pointer: no fight stays dimmed, and it is not pointed at next combat", () => {
    const s = combatScript(2);
    const view = render(draw(s.board.battlefield, s.combat));
    const angel = view.container.querySelector('[data-object-id="card:201"]')!;
    fireEvent.pointerEnter(angel);
    expect(angel.getAttribute("data-aimed")).toBe("true");
    expect(tethers(view.container).find((t) => t.attacker === "card:202")!.dim).toBe(true);
    // Serra Angel dies under the pointer (no pointer-leave comes): the
    // Knight's fight is not left dimmed.
    const gone = s.board.battlefield.filter((c) => c.id !== "card:201" && c.id !== "card:211");
    const without = {
      attackers: s.combat!.attackers.filter((a) => a.id !== "card:201"),
      blocks: s.combat!.blocks.filter((b) => b.attacker !== "card:201"),
    };
    view.rerender(draw(gone, without));
    expect(tethers(view.container).map((t) => t.dim)).toEqual([false]);
    // Combat ends; the next one has a card of that id attacking again: it is
    // not pointed at (no line at the player, no lit badge) until pointed at.
    view.rerender(draw(gone, null));
    const next = combatScript(1);
    view.rerender(draw(next.board.battlefield, next.combat));
    const again = view.container.querySelector('[data-object-id="card:201"]')!;
    expect(again.getAttribute("data-aimed")).toBeNull();
    expect(attackLines(view.container).filter((l) => l.startsWith("card:201>"))).toEqual([]);
  });

  it("liveAimed: only one of this combat's attackers", () => {
    const combat = { attackers: [{ id: "card:1", target: { player: 1 } }] };
    expect(liveAimed("card:1", combat)).toBe("card:1");
    expect(liveAimed("card:2", combat)).toBeNull();
    expect(liveAimed("card:1", null)).toBeNull();
    expect(liveAimed(null, combat)).toBeNull();
  });
});

// --- F-0222-C · a mark that plays once goes in its time -------------------------------------

describe("F-0222-C · marks go in their time, not only at their animation's end (F-LAY-14)", () => {
  it("the dusk wash goes with no animation end (a hidden or hurried tab)", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const draw = (dayTime: "day" | "night") => (
      <Board battlefield={[]} hand={[]} viewerSeat={1} artUrl={(a) => a} dayTime={dayTime} />
    );
    const view = render(draw("day"));
    view.rerender(draw("night"));
    expect(view.container.querySelector("[data-wash]")).toBeTruthy();
    act(() => {
      vi.advanceTimersByTime(WASH_MS);
    });
    // Still playing: the animation's own time is not cut short.
    expect(view.container.querySelector("[data-wash]")).toBeTruthy();
    act(() => {
      vi.advanceTimersByTime(GONE_MARGIN_MS + 1);
    });
    expect(view.container.querySelector("[data-wash]")).toBeNull();
  });

  it("useGoneAfter: clears its own mark only, and a newer one keeps its own time", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    let set: (v: number | null) => void = () => {};
    function Mark() {
      const [mark, setMark] = useState<number | null>(null);
      set = setMark;
      useGoneAfter(mark, 1000, setMark);
      return <span data-mark={mark ?? "none"} />;
    }
    const c = render(<Mark />).container;
    const now = () => c.querySelector("span")!.getAttribute("data-mark");
    act(() => {
      set(1);
    });
    act(() => {
      vi.advanceTimersByTime(900);
    });
    act(() => {
      set(2);
    });
    act(() => {
      vi.advanceTimersByTime(900);
    });
    expect(now()).toBe("2");
    act(() => {
      vi.advanceTimersByTime(1000 + GONE_MARGIN_MS - 900);
    });
    expect(now()).toBe("none");
  });

  it("every once-only mark on the table has its lifetime, beside its animation end", () => {
    const board = readFileSync(join(__dirname, "Board.tsx"), "utf-8");
    const screen = readFileSync(join(__dirname, "GameScreen.tsx"), "utf-8");
    expect(board).toContain("useGoneAfter(sweep, SWEEP_MS, setSweep);");
    expect(board).toContain("useGoneAfter(wash, WASH_MS, setWash);");
    expect(screen).toContain("useGoneAfter(thread, CURSE_THREAD_MS, setThread);");
    expect(screen).toContain("useGoneAfter(nothing, NOTHING_NOTE_MS, setNothing);");
  });
});

// --- F-0222-E · floating mana opens the status list -----------------------------------------

describe("F-0222-E · the tray's floating mana is clicked like the rest (F-SCR-07)", () => {
  it("a click on the mana opens the status list; Escape closes it", () => {
    const player = {
      seat: 1,
      name: "Alice",
      life: 20,
      handCount: 7,
      libraryCount: 40,
      graveyardCount: 0,
      counters: [],
      designations: [],
      command: [],
      ringTempted: 0,
      dungeonsCompleted: [],
      manaPool: { R: 2 },
    } as unknown as Snapshot["players"][number];
    const c = render(<StatusTray player={player} side="viewer" />).container;
    const mana = c.querySelector<HTMLElement>(".gs-mana")!;
    expect(mana.tagName).toBe("BUTTON");
    expect(mana.getAttribute("aria-label")).toBe("Alice: floating mana, two red");
    expect(mana.textContent).toBe("2");
    expect(document.querySelector(".gs-status-list")).toBeNull();
    fireEvent.click(mana);
    expect(document.querySelector('.gs-status-list[role="dialog"]')).toBeTruthy();
    expect(mana.getAttribute("aria-expanded")).toBe("true");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(document.querySelector(".gs-status-list")).toBeNull();
  });
});

// --- F-0222-F · the window helpers, written once --------------------------------------------

describe("F-0222-F · one shared piece for the window helpers (F-WIN-23)", () => {
  const sources = readdirSync(__dirname)
    .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f))
    .map((f) => ({ f, text: readFileSync(join(__dirname, f), "utf-8") }));

  it("Picture, BigCard and targetName are defined in windowParts.tsx alone", () => {
    for (const name of ["Picture", "BigCard", "targetName", "cardOfAny"]) {
      const at = sources
        .filter(({ text }) => new RegExp(`\\bfunction ${name}\\b`).test(text))
        .map(({ f }) => f);
      expect(at, name).toEqual(name === "cardOfAny" ? [] : ["windowParts.tsx"]);
    }
  });

  it('"or hold Space" beside Peek is drawn by PeekHint alone', () => {
    const copies = sources.filter(({ text }) => text.includes('"gs-peek-or"')).map(({ f }) => f);
    expect(copies).toEqual(["GameWindow.tsx"]);
  });

  it('"This choice" is typed once', () => {
    const typed = sources.filter(({ text }) => /["`]This choice["`]/.test(text)).map(({ f }) => f);
    expect(typed).toEqual(["windowParts.tsx"]);
    expect(NO_LABEL).toBe("This choice");
  });

  const board = {
    seat: 1,
    players: [
      { seat: 1, name: "Alice" },
      { seat: 2, name: "Bob" },
    ],
    stack: [{ id: "stack:9", name: "Lightning Bolt" }],
    battlefield: [
      { id: "card:5", name: "Hill Giant", faceDown: false, known: true },
      { id: "card:6", name: "Morph", faceDown: true, known: false },
    ],
    hand: [],
    graveyard: [],
    exile: [],
  } as unknown as Snapshot;

  it("targetName: the same words in both windows, 'you' where a window says so", () => {
    expect(targetName(board, "player:2")).toBe("Bob");
    expect(targetName(board, "player:1")).toBe("Alice");
    expect(targetName(board, { player: 1 }, "you")).toBe("you");
    expect(targetName(board, { player: 2 }, "you")).toBe("Bob");
    expect(targetName(board, { object: "card:5" }, "you")).toBe("Hill Giant");
    expect(targetName(board, "stack:9")).toBe("Lightning Bolt");
    // Never the name of a face-down card this player may not know.
    expect(targetName(board, { object: "card:6" }, "you")).toBe("a face-down card");
    expect(targetName(board, "card:404")).toBe("a card");
  });

  it("BigCard: a picture, else the name, type and (a trigger's) words; an unknown face-down card its back", () => {
    const art = (a: string) => `/art/${a}`;
    const giant = {
      id: "card:5",
      name: "Hill Giant",
      types: "Creature — Giant",
      faceDown: false,
      known: true,
      art: null,
    } as unknown as SnapshotCard;
    const words = render(
      <BigCard card={giant} name="Hill Giant (graveyard)" words="Draw a card." artUrl={art} />,
    ).container;
    expect(words.querySelector("b")!.textContent).toBe("Hill Giant (graveyard)");
    expect(words.querySelector("i")!.textContent).toBe("Creature — Giant");
    expect(words.textContent).toContain("Draw a card.");
    const plain = render(<BigCard card={giant} artUrl={art} />).container;
    expect(plain.querySelector("b")!.textContent).toBe("Hill Giant");
    expect(plain.querySelectorAll(".gs-win-bigcard-words > span")).toHaveLength(0);
    const back = render(
      <BigCard card={{ ...giant, faceDown: true, known: false }} artUrl={art} />,
    ).container;
    expect(back.querySelector(".gs-win-bigcard-back")).toBeTruthy();
    expect(back.textContent).toBe("");
  });
});

// --- F-0222-G · the developer board loads the game's hiding rule ----------------------------

describe("F-0222-G · the dev board's fight caption is hidden as in a game (F-SCR-03)", () => {
  it("DevBoardPage loads app.css, where pa-visually-hidden is defined", () => {
    const page = readFileSync(join(__dirname, "DevBoardPage.tsx"), "utf-8");
    expect(page).toMatch(/^import "\.\.\/shell\/app\.css";$/m);
    const css = readFileSync(join(__dirname, "..", "shell", "app.css"), "utf-8");
    expect(css).toMatch(/\.pa-visually-hidden \{[^}]*clip-path: inset\(50%\);/);
    // And the caption is the hidden kind (Board.tsx).
    const board = readFileSync(join(__dirname, "Board.tsx"), "utf-8");
    expect(board).toContain('mark.kind === "caption" ? " pa-visually-hidden" : ""');
  });
});
