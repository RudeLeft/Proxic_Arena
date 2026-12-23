// @vitest-environment jsdom

// Spec 0267 (Phase 12 Decision 138, Canvas 68) -- deep dive 8's fixes, the game screen's half.
//
// F-0267-A  item 1: a stack strip -- the part of it that shows (its band), its note level with it and
//           clear of its badges, Tab down the strips in one run.
// The ring round the band (A-04) and the hovered gold (item 2) are browser checks: e2e/button-hover.spec.ts
// and the real game (e2e/match-deep-dive-8.spec.ts).

import { fireEvent, render, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Board, type StackView } from "./Board";
import { CardNote } from "./ControlNote";
import { stackPlaces, STACK_SCALE } from "./effects";
import { combatScript } from "./fixture";
import { useFocusBy } from "./keys";
import { geometry, type Geometry } from "./layout";
import type { Question } from "./interaction";
import { perTargetLine, TableQuestionWindow } from "./QuestionWindows";
import type { Decision, Snapshot, SnapshotCard } from "../match";
import { NOTCH_DEPTH } from "./pointing";
import { useScreenTabOrder } from "./tabOrder";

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
  (HTMLElement.prototype as unknown as { animate: unknown }).animate = () => ({
    finished: new Promise<void>(() => {}),
    onfinish: null,
    cancel() {},
    playState: "running",
    currentTime: 0,
    playbackRate: 1,
    effect: { getComputedTiming: () => ({ endTime: 0 }) },
  });
});
afterEach(() => {
  delete (HTMLElement.prototype as unknown as { animate?: unknown }).animate;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

const spells = (n: number): StackView[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `stack:${200 + n - i}`,
    name: `Spell ${n - i}`,
    by: i % 2 ? "Ash" : "Bree",
    seat: i % 2 ? 1 : 2,
    kind: "spell",
    source: null,
    targets: [],
  }));

describe("F-0267-A · item 1: a stack strip goes by the part of it that shows", () => {
  it("each strip's band is its top to the card in front of it; the front card shows whole", () => {
    const g = geometry(size);
    const places = stackPlaces(g, 12, STACK_SCALE);
    expect(places.band[0]).toBe(1);
    for (let i = 1; i < 12; i += 1) {
      if (places.covered[i]) continue;
      const box = places.boxes[i]!;
      const front = places.boxes.find((_, j) => places.place[j] === places.place[i]! - 1)!;
      expect(places.band[i]! * box.h).toBeCloseTo(front.y - box.y, 3);
      expect(places.band[i]!).toBeLessThan(0.25);
    }
  });

  it("the board's stack slots carry it", () => {
    const script = combatScript(8).board;
    const { container } = render(
      <Board
        battlefield={script.battlefield}
        hand={script.hand}
        viewerSeat={1}
        opponentName="Bree"
        artUrl={(a) => a}
        stack={spells(12)}
      />,
    );
    const slots = [...container.querySelectorAll<HTMLElement>(".bf-stack-slot")];
    expect(slots).toHaveLength(12);
    const bands = slots.map((s) => Number(s.style.getPropertyValue("--stack-band")));
    expect(bands[0]).toBe(1);
    expect(bands.slice(1).every((b) => b > 0 && b < 0.25)).toBe(true);
  });

  /** A rect for jsdom, which lays nothing out. */
  const at = (el: Element, x: number, y: number, w: number, h: number) => {
    el.getBoundingClientRect = () =>
      ({
        left: x,
        top: y,
        right: x + w,
        bottom: y + h,
        width: w,
        height: h,
        x,
        y,
        toJSON() {},
      }) as DOMRect;
    el.getClientRects = () => [el.getBoundingClientRect()] as unknown as DOMRectList;
  };

  /** A stack slot as the board draws it: the card button and its badges left of it. */
  function strip(parent: HTMLElement, name: string, top: number, band: number) {
    const slot = document.createElement("div");
    slot.className = "bf-slot bf-stack-slot";
    slot.style.setProperty("--stack-band", String(band));
    const card = document.createElement("button");
    card.className = "bf-card bf-stack-card";
    card.textContent = name;
    const tag = document.createElement("span");
    tag.className = "bf-stack-tag";
    slot.append(card, tag);
    parent.appendChild(slot);
    at(card, 1340, top, 290, 409);
    at(tag, 1250, top + 4, 84, 40);
    return card;
  }

  it("its note stands level with the strip, its tip 8 px clear of the strip's badges (A-02)", () => {
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(46);
    const holder = document.createElement("div");
    document.body.appendChild(holder);
    at(holder, 0, 0, 1920, 1080);
    // Strip 8 of twelve: 52 px of its 409 show.
    const card = strip(document.body, "Lightning Bolt", 316, 52 / 409);
    const { container } = render(
      <CardNote
        anchor={card}
        text={{ name: "Your Lightning Bolt", seat: 1 }}
        viewerSeat={1}
        holder={holder}
      />,
    );
    void container;
    const note = holder.querySelector<HTMLElement>(".gs-card-note")!;
    const scale = 1080 / 900;
    const top = parseFloat(note.style.top);
    const left = parseFloat(note.style.left);
    // Its middle on the strip's band (316 to 368), not on the whole card's middle (520).
    expect(top + (46 * scale) / 2).toBeCloseTo(316 + 26, 3);
    // Left of the badges (the caster's picture starts at 1250), never over them.
    const tip = left + 250 * scale + NOTCH_DEPTH * scale;
    expect(1250 - tip).toBeCloseTo(8, 3);
  });

  it("Tab goes down the strips in one run, then on to the table (A-05)", () => {
    const board = document.createElement("div");
    document.body.appendChild(board);
    // The page order: the stack (front card first), then the lands.
    const one = strip(board, "Strip 1", 105 + 9 * 52 + 40, 1);
    const strips = Array.from({ length: 9 }, (_, i) =>
      strip(board, `Strip ${i + 4}`, 105 + (8 - i) * 52, 52 / 409),
    );
    const land = (name: string, x: number, y: number) => {
      const b = document.createElement("button");
      b.className = "bf-card";
      b.textContent = name;
      board.appendChild(b);
      at(b, x, y, 100, 140);
      return b;
    };
    land("Their Island", 430, 95);
    land("Your Mountain", 320, 845);
    land("Your Island", 430, 845);
    renderHook(() => {
      useFocusBy();
      useScreenTabOrder({ current: board });
    });
    strips[8]!.focus();
    const seen = [document.activeElement?.textContent];
    for (let i = 0; i < 11; i += 1) {
      fireEvent.keyDown(document.activeElement ?? document.body, { key: "Tab" });
      seen.push(document.activeElement?.textContent);
    }
    void one;
    expect(seen).toEqual([
      "Strip 12",
      "Strip 11",
      "Strip 10",
      "Strip 9",
      "Strip 8",
      "Strip 7",
      "Strip 6",
      "Strip 5",
      "Strip 4",
      "Strip 1",
      "Your Mountain",
      "Your Island",
    ]);
  });
});

describe("F-0267-B · item 5: Fireball's target window", () => {
  const card = (id: string, name: string, seat: number): SnapshotCard =>
    ({
      id,
      art: null,
      seat,
      name,
      kind: "creature",
      types: "Creature — Bear",
      power: 2,
      toughness: 2,
      keywords: [],
      tapped: false,
      sick: false,
    }) as unknown as SnapshotCard;
  const table = {
    seat: 2,
    turn: 3,
    phase: "MAIN1",
    activeSeat: 2,
    prioritySeat: 2,
    battlefield: [card("card:7", "Grizzly Bears", 1), card("card:8", "Benalish Hero", 1)],
    hand: [],
    graveyard: [],
    exile: [],
    stack: [],
    casting: [],
    combat: null,
    players: [
      { seat: 1, name: "RudeLeft", life: 20, mulligans: 0, counters: [] },
      { seat: 2, name: "Pat", life: 20, mulligans: 0, counters: [] },
    ],
  } as unknown as Snapshot;
  const fireball = (perTarget: string | undefined): Decision =>
    ({
      decisionId: 9,
      kind: "chooseTargetsFor",
      prompt: "Fireball deals X damage divided evenly, rounded down, among any number of targets.",
      mandatory: false,
      options: [],
      about: { name: "Fireball", kind: "spell", from: "hand" },
      arrange: {
        targets: {
          chosen: ["card:7", "card:8"],
          enough: true,
          more: 5,
          cancel: "target:cancel",
          least: 0,
          most: 7,
          ...(perTarget ? { perTarget } : {}),
        },
      },
      looking: [],
    }) as unknown as Decision;
  const draw = (d: Decision) =>
    render(
      <TableQuestionWindow
        decision={d}
        question={
          {
            listed: [],
            onBoard: new Map(),
            cancel: null,
            context: "choose",
            canPass: true,
          } as unknown as Question
        }
        board={table}
        geometry={
          { play: { x: 0, y: 0, w: 1600, h: 1000 }, inset: 12, height: 1080 } as unknown as Geometry
        }
        anchor={{ x: 1200, y: 300, w: 120, h: 168, scale: 1, rotation: 0, z: 0 }}
        busy={false}
        notice={null}
        heading="Fireball"
        passWord="Cancel Fireball"
        artUrl={(a) => a}
        onAnswer={() => {}}
      />,
    ).container;

  it("says what each target after the first costs, from the game, and lists whose each chosen one is", () => {
    const c = draw(fireball("{1}"));
    expect(c.querySelector(".gs-cost-each")?.textContent).toBe(
      "Each target after the first costs 1 more mana.",
    );
    const chosen = c.querySelector(".gs-targets-chosen")!;
    expect(chosen.firstChild?.textContent).toBe("Chosen so far:");
    expect(
      [...chosen.querySelectorAll(".gs-targets-chosen-one")].map((l) => l.textContent),
    ).toEqual(["RudeLeft's Grizzly Bears", "RudeLeft's Benalish Hero"]);
  });

  it("a coloured cost is said in mana; a spell whose targets cost nothing more says nothing", () => {
    expect(perTargetLine(fireball("{W}{U}"))).toBe(
      "Each target after the first costs {W}{U} more.",
    );
    expect(draw(fireball(undefined)).querySelector(".gs-cost-each")).toBeNull();
  });
});
