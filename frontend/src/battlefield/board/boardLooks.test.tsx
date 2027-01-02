// @vitest-environment jsdom

// The owner's choice: the board's half of the taste notes:
// the real Board, handed the boards the page makes from the worker's
// snapshots (readBoard.ts, then fromSnapshot).
//
// the X coin stays on the stack card, 8 px clear of the side column.
// a table card with no picture: its name on its colour, its marks, no small words.

import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Snapshot } from "../../match/board";
import { EMPTY_MATCH, reduceMatch } from "../../match/state";
import { Board } from "./Board";
import { boardFromSnapshot } from "./fromSnapshot";
import { geometry } from "./geometry";

const size = { width: 1920, height: 1080 };
beforeEach(() => {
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
  vi.stubGlobal("PointerEvent", class extends MouseEvent {});
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.stubGlobal("cancelAnimationFrame", () => {});
  (Element.prototype as unknown as { animate: unknown }).animate = function (
    _frames: Keyframe[],
    options: KeyframeAnimationOptions,
  ) {
    return {
      onfinish: null,
      oncancel: null,
      cancel() {},
      finish() {},
      playState: "running",
      currentTime: 0,
      playbackRate: 1,
      finished: new Promise<void>(() => {}),
      effect: {
        getComputedTiming: () => ({ endTime: Number(options?.duration ?? 0), iterations: 1 }),
      },
      updatePlaybackRate() {},
    } as unknown as Animation;
  };
});
afterEach(() => {
  delete (Element.prototype as unknown as { animate?: unknown }).animate;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** A snapshot as the worker sends it, through the page's own parser. */
function snap(seat: number, body: Record<string, unknown>, revision = 1): Snapshot {
  const state = reduceMatch(EMPTY_MATCH, {
    type: "MATCH_SNAPSHOT",
    state: {
      stateRevision: revision,
      gameEpoch: 1,
      seat,
      turn: 7,
      phase: "MAIN1",
      players: [
        { seat: 1, name: "Alice", life: 20, handCount: 2, libraryCount: 40 },
        { seat: 2, name: "Bob", life: 20, handCount: 5, libraryCount: 42 },
      ],
      battlefield: [],
      hand: [],
      otherHands: [],
      graveyard: [],
      exile: [],
      stack: [],
      ...body,
    },
  });
  return state.board!;
}
/** A card picture, by its content hash, as the game sends it. */
const ART = "f0".repeat(32);
const spell = (
  id: string,
  name: string,
  controller: number,
  extra: Record<string, unknown> = {},
) => ({
  id,
  kind: "spell",
  source: `card:9${id.slice(6)}`,
  controller,
  name,
  description: name,
  targets: [],
  ...extra,
});

function draw(data: ReturnType<typeof boardFromSnapshot>, seat = 1) {
  return (
    <Board
      battlefield={data.battlefield}
      hand={[]}
      opponentHand={[]}
      opponentName={seat === 1 ? "Bob" : "Alice"}
      viewerSeat={seat}
      artUrl={(art) => `/art/${art}`}
      stack={data.stack}
      combat={null}
    />
  );
}
/** Alice's (seat 1's) board from this snapshot body. */
const boardOf = (body: Record<string, unknown>, seat = 1) => {
  const s = snap(seat, body);
  return boardFromSnapshot(s, s);
};
/** "translate3d(Xpx, Ypx, 0) scale(S)" -> its numbers. */
function placed(slot: HTMLElement) {
  const m = /translate3d\(([-\d.]+)px, ([-\d.]+)px, 0(?:px)?\) scale\(([\d.]+)\)/.exec(
    slot.style.transform,
  )!;
  return { x: Number(m[1]), y: Number(m[2]), scale: Number(m[3]) };
}

describe("the X coin stays on the card, 8 px clear of the side column", () => {
  for (const at of [
    { width: 1920, height: 1080 },
    { width: 2560, height: 1440 },
  ]) {
    it(`Bob's Fireball X=4 at the front of the stack, ${at.width} x ${at.height}`, () => {
      vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(at.width);
      vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(at.height);
      const c = render(
        draw(
          boardOf({ stack: [spell("stack:4", "Fireball", 2, { x: 4, targets: [{ player: 1 }] })] }),
        ),
      ).container;
      const g = geometry(at);
      const slot = c.querySelector<HTMLElement>(".bf-stack-slot")!;
      const coin = slot.querySelector<HTMLElement>(".bf-xmed")!;
      const box = placed(slot);
      // TEST-007: the board really is this size (its side column moved with it).
      expect(g.rail.x).toBeGreaterThan(at.width * 0.6);
      const k = at.height / 1080;
      // The coin's box, in the board's pixels (no inline right: battlefield.css's, 0.06 of the card past it): its right edge and its width (0.164 of the card).
      const right =
        box.x + box.scale * (g.cardW - parseFloat(coin.style.right || String(-0.06 * g.cardH)));
      const width = box.scale * 0.164 * g.cardH;
      // 8 px short of the side column (in 1080 units), its size unchanged.
      expect(Math.abs((g.rail.x - right) / k - 8)).toBeLessThanOrEqual(0.5);
      // Still over the card's top-right corner.
      expect(right - width).toBeLessThan(box.x + box.scale * g.cardW);
      expect(right).toBeGreaterThan(box.x + box.scale * g.cardW - width);
    });
  }
});

describe("a table card with no picture: its name on its colour, its marks, no small words", () => {
  const permanent = (id: string, seat: number, name: string, extra: Record<string, unknown>) => ({
    id,
    seat,
    owner: seat,
    name,
    kind: "creature",
    types: `Creature — ${name}`,
    tapped: false,
    faceDown: false,
    known: true,
    art: null,
    ...extra,
  });
  const bears = permanent("card:31", 1, "Grizzly Bears", {
    power: 2,
    toughness: 2,
    manaCost: "{1}{G}",
  });
  const angel = (art: string | null) =>
    permanent("card:32", 2, "Serra Angel", {
      power: 4,
      toughness: 4,
      manaCost: "{3}{W}{W}",
      keywords: ["Flying", "Vigilance"],
      rulesText: "Flying, vigilance",
      art,
    });
  const faceOf = (c: HTMLElement, id: string) =>
    c.querySelector<HTMLElement>(`button[data-object-id="${id}"]`)!;
  const marksOf = (c: HTMLElement, id: string) =>
    [...faceOf(c, id).closest(".bf-slot")!.querySelectorAll<HTMLElement>("[data-sigil]")].map(
      (m) => m.dataset.sigil,
    );

  it("a token with no picture is an engraved plate of its color, with its kind's emblem or a crest", () => {
    const token = (id: string, name: string, colors: string) => ({
      ...bears,
      id,
      name,
      token: true,
      colors,
      manaCost: null,
    });
    const tokens = [
      token("card:41", "Zombie Army Token", "B"),
      token("card:42", "Kraken", "U"),
      token("card:43", "Clue", ""),
    ];
    const c = render(draw(boardOf({ battlefield: tokens }, 1), 1)).container;
    const plate = (id: string) => {
      const at = faceOf(c, id).querySelector(".bf-token-plate")!;
      return [at.className, at.querySelector("svg")!.getAttribute("data-emblem")];
    };
    expect(plate("card:41")).toEqual(["bf-token-plate bf-plate-black", "Zombie"]);
    expect(plate("card:42")).toEqual(["bf-token-plate bf-plate-blue", "crest"]);
    expect(plate("card:43")).toEqual(["bf-token-plate bf-plate-none", "Clue"]);
  });

  for (const seat of [1, 2]) {
    it(`seen by ${seat === 1 ? "Alice" : "Bob"}: Grizzly Bears on green, Serra Angel on white with its marks`, () => {
      const c = render(draw(boardOf({ battlefield: [bears, angel(null)] }, seat), seat)).container;
      for (const [id, name, hue] of [
        ["card:31", "Grizzly Bears", "green"],
        ["card:32", "Serra Angel", "white"],
      ] as const) {
        const window = faceOf(c, id).querySelector<HTMLElement>(".bf-window")!;
        // The window holds the card's name and no other words, no mark of its look.
        expect(window.textContent).toBe(name);
        expect(window.querySelector(".bf-glyph, .bf-window-words")).toBeNull();
        expect(window.querySelector(`.bf-hue-${hue}`)!.textContent).toBe(name);
      }
      // Serra Angel wears the marks it wears with its picture (flying, vigilance).
      const pictured = render(draw(boardOf({ battlefield: [angel(ART)] }, seat), seat)).container;
      expect(marksOf(c, "card:32")).toEqual(marksOf(pictured, "card:32"));
      expect(marksOf(c, "card:32")).toHaveLength(2);
    });
  }

  it("the same Serra Angel on the stack is a plaque with its name and words", () => {
    const c = render(
      draw(
        boardOf({
          stack: [
            spell("stack:5", "Serra Angel", 2, {
              source: "card:32",
              rulesText: "Flying, vigilance",
              manaCost: "{3}{W}{W}",
            }),
          ],
        }),
      ),
    ).container;
    const plaque = c.querySelector<HTMLElement>('button[data-zone="stack"] .bf-plaque-card')!;
    expect(plaque.querySelector(".bf-plaque-name")!.textContent).toBe("Serra Angel");
    expect(plaque.querySelector(".bf-plaque-words")!.textContent).toBe("Flying, vigilance");
  });
});
