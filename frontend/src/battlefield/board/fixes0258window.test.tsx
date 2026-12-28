// @vitest-environment jsdom

// Spec 0258 (Phase 12 Decision 125) -- where game windows stand.
// F-0258-N  item 11: the name window keeps its place while you type: its
//           top-left corner does not move as its results come and its height
//           grows. (jsdom lays nothing out: each window's height is given.)
// F-0258-R  item 12: the damage window stands clear of the fight.

import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Snapshot } from "../../match/board";
import type { Decision } from "../../match/decision";
import type { Question } from "./interaction";
import type { Geometry } from "./layoutTypes";
import { geometry as tableGeometryOf } from "./geometry";
import { placeWindow, tableFor, windowAsk } from "../casting/pointing";
import { NameWindow } from "../windows/QuestionWindows";

const tableGeometry = (width: number, height: number) => tableGeometryOf({ width, height });

const geometry = {
  play: { x: 0, y: 0, w: 1600, h: 1000 },
  inset: 12,
  height: 1080,
  cardW: 100,
  cardH: 140,
} as unknown as Geometry;
/** Pithing Needle, on your row low on the table. */
const anchor = { x: 700, y: 520, w: 120, h: 168, scale: 1, rotation: 0, z: 0 };
const board = {
  seat: 1,
  battlefield: [],
  hand: [],
  graveyard: [],
  exile: [],
  stack: [],
  casting: [],
  players: [],
} as unknown as Snapshot;

beforeEach(() => {
  vi.useFakeTimers();
  // A window's height: its head, and 40 px a result (the list scrolls past 260 px: game.css).
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(function (
    this: HTMLElement,
  ) {
    return this.classList.contains("gs-win")
      ? 220 + Math.min(260, 40 * this.querySelectorAll(".gs-name-result").length)
      : 0;
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const ask = (results: Decision["results"] = null) =>
  ({
    decisionId: 9,
    kind: "chooseCardName",
    prompt: "",
    mandatory: true,
    options: [],
    about: { name: "Pithing Needle", kind: "spell" },
    arrange: {
      name: {
        title: "Name a card",
        says: "Activated abilities of the named card can't be activated.",
        objects: [],
      },
    },
    results,
    looking: [],
  }) as unknown as Decision;

const props = (d: Decision) => ({
  decision: d,
  question: {
    listed: [],
    onBoard: new Map(),
    cancel: null,
    context: "choose",
    canPass: false,
  } as unknown as Question,
  board,
  geometry,
  anchor,
  busy: false,
  notice: null,
  heading: "Name a card",
  passWord: null,
  artUrl: (a: string) => a,
  onAnswer: vi.fn(),
  onSearch: vi.fn(),
  naming: null,
});

describe("F-0258-N · item 11: the name window stays put while you type", () => {
  it("typing 'Ll' into Pithing Needle's window: results come, its top-left corner does not move", () => {
    const view = render(<NameWindow {...props(ask())} />);
    const win = () => view.container.querySelector<HTMLElement>(".gs-win")!;
    const corner = () => [win().style.left, win().style.top];
    const before = corner();
    fireEvent.change(view.container.querySelector("input")!, { target: { value: "Ll" } });
    act(() => {
      vi.advanceTimersByTime(300);
    });
    const options = Array.from({ length: 8 }, (_, i) => ({
      actionId: `name:${i}`,
      label: `Llanowar ${i}`,
      objectId: null,
      payable: true,
      cost: "{G}",
      types: "Creature",
    }));
    view.rerender(<NameWindow {...props(ask({ query: "Ll", total: 8, options }))} />);
    expect(view.container.querySelectorAll(".gs-name-result")).toHaveLength(8);
    expect(corner()).toEqual(before);
  });
});

// Spec 0258 item 12 -- the damage window stands clear of every card of the
// fight: at 1536x864 at 125% (1229x691) it covered the attacking Serra Angel
// beside Yargle. The boxes are the live game's, scaled to 691 high.
describe("F-0258-R · item 12: the damage window clear of the fight", () => {
  it("Yargle blocked by Craw Wurm and Grizzly Bears, Serra Angel attacking beside it: none under the window", () => {
    const g = tableGeometry(1229, 691);
    const card = (x: number, y: number) => ({ x, y, w: 62, h: 87, scale: 1, rotation: 0, z: 1 });
    const boxes: Record<string, ReturnType<typeof card>> = {
      "card:yargle": card(530, 355),
      "card:wurm": card(495, 250),
      "card:bears": card(560, 250),
      "card:angel": card(462, 355),
      "card:hill": card(600, 455),
    };
    const fight = ["card:yargle", "card:wurm", "card:bears", "card:angel"];
    const ask = windowAsk({
      subject: { id: "card:yargle", box: boxes["card:yargle"]!, inHand: false },
      question: { onBoard: new Map() } as unknown as Question,
      board: {
        seat: 1,
        battlefield: Object.keys(boxes).map((id) => ({ id, seat: 1, kind: "creature" })),
        hand: [],
        stack: [],
      } as never,
      geometry: g,
      at: (id) => boxes[id] ?? null,
      casting: null,
      clear: ["card:wurm", "card:bears", "card:angel"],
    });
    const placed = placeWindow(ask, { w: 380, h: 170 }, tableFor(g));
    const meets = (b: { x: number; y: number; w: number; h: number }) =>
      placed.x < b.x + b.w &&
      b.x < placed.x + placed.w &&
      placed.y < b.y + b.h &&
      b.y < placed.y + placed.h;
    expect(fight.filter((id) => meets(boxes[id]!))).toEqual([]);
  });
});

// Spec 0262 (deep dive 6 B-07) -- a count is written by the game, never in the
// viewer's computer language: a German browser reads "1,234" too.
describe("F-0262-C · the name window's count in the game's words", () => {
  it("Showing 8 of 1,234 on a German browser", () => {
    const spy = vi
      .spyOn(Number.prototype, "toLocaleString")
      // A German browser: the computer's language is the default.
      .mockImplementation(function (this: number, locales?: Intl.LocalesArgument) {
        return Intl.NumberFormat(locales ?? "de-DE").format(this);
      });
    try {
      const options = Array.from({ length: 8 }, (_, i) => ({
        actionId: `name:${i}`,
        label: `Llanowar ${i}`,
        objectId: null,
        payable: true,
        cost: "{G}",
        types: "Creature",
      }));
      const view = render(<NameWindow {...props(ask())} />);
      fireEvent.change(view.container.querySelector("input")!, { target: { value: "Ll" } });
      act(() => {
        vi.advanceTimersByTime(300);
      });
      view.rerender(<NameWindow {...props(ask({ query: "Ll", total: 1234, options }))} />);
      expect(view.container.textContent).toContain("Showing 8 of 1,234.");
    } finally {
      spy.mockRestore();
    }
  });
});
