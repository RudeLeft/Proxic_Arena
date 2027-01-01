// @vitest-environment jsdom

// The marks of costs and targets, each the owner's choice:
//
// - a stack strip: the part of it that shows (its band), its note level with it
//   and clear of its badges, Tab down the strips in one run;
// - Fireball's window: what each extra target costs, and whose each chosen one is;
// - a row leaves out a bracketed reminder (List choices, the pop-up);
// - picks all made: Done alone, no "Choose them one at a time.";
// - a pop-up row with no cost of its own keeps no empty cost space.
// The ring round the band and the hovered gold are browser checks:
// e2e/button-hover.spec.ts and the real game (e2e/match-deep-dive-8.spec.ts).

import { geometry as tableSizes } from "./geometry";
import { fireEvent, render, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Board } from "./Board";
import { type StackView } from "./boardTypes";
import { CardNote } from "../sigils/ControlNote";
import { stackPlaces, STACK_SCALE } from "../motion/stackPlaces";
import { combatScript } from "../dev/fixture";
import { useFocusBy } from "../windows/keys";
import { geometry } from "./geometry";
import type { Question } from "./interaction";
import { ChoiceWindow, ListTray } from "../windows/ChoiceWindow";
import { perTargetLine, targetsTitle } from "../windows/questionWords";
import { TableQuestionWindow } from "../windows/TableQuestionWindow";
import { ActionPopup } from "../windows/ActionPopup";
import { NO_TRAY } from "../casting/choosing";
import type { Snapshot, SnapshotCard } from "../../match/board";
import type { Decision, DecisionOption } from "../../match/decision";
import { NOTCH_DEPTH } from "../casting/pointing";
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

describe("a stack strip goes by the part of it that shows", () => {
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
    el.getBoundingClientRect = () => ({
      left: x,
      top: y,
      right: x + w,
      bottom: y + h,
      width: w,
      height: h,
      x,
      y,
      toJSON() {},
    });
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

  it("its note stands level with the strip, its tip 8 px clear of the strip's badges", () => {
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(46);
    const holder = document.createElement("div");
    document.body.appendChild(holder);
    at(holder, 0, 0, 1920, 1080);
    // Strip 8 of twelve: 52 px of its 409 show.
    const card = strip(document.body, "Lightning Bolt", 316, 52 / 409);
    render(
      <CardNote
        anchor={card}
        text={{ name: "Your Lightning Bolt", seat: 1 }}
        viewerSeat={1}
        holder={holder}
      />,
    );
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

  it("Tab goes down the strips in one run, then on to the table", () => {
    const board = document.createElement("div");
    document.body.appendChild(board);
    // The page order: the stack (front card first), then the lands.
    strip(board, "Strip 1", 105 + 9 * 52 + 40, 1);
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

  it("a strip rolled out of sight is no stop: Tab never sticks on it", () => {
    const board = document.createElement("div");
    document.body.appendChild(board);
    const top = strip(board, "Strip 10", 105, 52 / 409);
    const next = strip(board, "Strip 9", 157, 52 / 409);
    // Rolled under "2 more": drawn behind the top strip, hidden (battlefield.css `[data-rolled]`).
    for (const name of ["Strip 11", "Strip 12"]) {
      const rolled = strip(board, name, 120, 52 / 409);
      rolled.parentElement!.style.visibility = "hidden";
    }
    renderHook(() => {
      useFocusBy();
      useScreenTabOrder({ current: board });
    });
    top.focus();
    fireEvent.keyDown(top, { key: "Tab" });
    expect(document.activeElement).toBe(next);
  });
});

describe("Fireball's target window", () => {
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
        geometry={{
          ...tableSizes({ width: 1920, height: 1080 }),
          play: { x: 0, y: 0, w: 1600, h: 1000 },
          inset: 12,
          height: 1080,
        }}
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

  it("once your mana is used up: what each chosen one takes, and how to get more targets", () => {
    const d = fireball("{1}");
    Object.assign(d.arrange!.targets!, { more: 1, usedUp: 6, smallerX: true, evenly: 2 });
    const c = draw(d);
    expect(c.querySelector(".gs-targets-chosen")?.textContent).toBe(
      "2 damage each to RudeLeft's Grizzly Bears and RudeLeft's Benalish Hero.",
    );
    expect([...c.querySelectorAll(".gs-cost-each")].map((l) => l.textContent)).toEqual([
      "Your 6 mana is used up. For more targets, go back and choose a smaller X.",
    ]);
    expect(targetsTitle(d, "Choose a target")).toBe("2 targets chosen");
  });

  it("a coloured cost is said in mana; a spell whose targets cost nothing more says nothing", () => {
    expect(perTargetLine(fireball("{W}{U}"))).toBe(
      "Each target after the first costs {W}{U} more.",
    );
    expect(draw(fireball(undefined)).querySelector(".gs-cost-each")).toBeNull();
  });
});

const RIFT_BOLT =
  "Rift Bolt · {R} · Suspend 1—{R} (If you could begin to cast this card by putting it onto the stack from your " +
  "hand, you may pay {R} and exile it with a time counter on it. At the beginning of your upkeep, remove a time " +
  "counter. When the last is removed, you may play it without paying its mana cost.)";
const option = (actionId: string, over: Partial<DecisionOption> = {}): DecisionOption => ({
  actionId,
  label: null,
  objectId: null,
  payable: true,
  cost: null,
  ...over,
});
const plainBoard = (over: Partial<Snapshot> = {}): Snapshot =>
  ({
    seat: 1,
    turn: 4,
    phase: "MAIN1",
    activeSeat: 1,
    prioritySeat: 1,
    battlefield: [],
    hand: [],
    graveyard: [],
    exile: [],
    stack: [],
    casting: [],
    combat: null,
    players: [
      { seat: 1, name: "Pat", life: 20, mulligans: 0, counters: [] },
      { seat: 2, name: "RudeLeft", life: 20, mulligans: 0, counters: [] },
    ],
    ...over,
  }) as unknown as Snapshot;
const handCard = (id: string, name: string): SnapshotCard =>
  ({
    id,
    art: null,
    seat: 1,
    name,
    kind: "spell",
    types: "Sorcery",
    keywords: [],
    tapped: false,
    sick: false,
  }) as unknown as SnapshotCard;
const windowProps = (d: Decision, b: Snapshot) => ({
  decision: d,
  question: {
    listed: d.options,
    onBoard: new Map(),
    cancel: null,
    context: "choose",
    canPass: true,
  } as unknown as Question,
  board: b,
  geometry: {
    ...tableSizes({ width: 1920, height: 1080 }),
    play: { x: 0, y: 0, w: 1600, h: 1000 },
    inset: 12,
    height: 1080,
  },
  anchor: { x: 1200, y: 300, w: 120, h: 168, scale: 1, rotation: 0, z: 0 },
  busy: false,
  notice: null,
  heading: "Choose",
  passWord: "Pass",
  artUrl: (a: string) => a,
  onAnswer: vi.fn(),
});
const asked = (over: Record<string, unknown>): Decision =>
  ({
    decisionId: 7,
    kind: "chooseSpellAbilityToPlay",
    prompt: "",
    mandatory: false,
    options: [],
    about: null,
    arrange: null,
    looking: [],
    ...over,
  }) as unknown as Decision;

describe("a row leaves out a bracketed reminder", () => {
  it("List choices: Rift Bolt's suspend row is one line; its other row and a reason in brackets stay", () => {
    const bolt = handCard("card:5", "Rift Bolt");
    const d = asked({
      options: [
        option("play:1", {
          objectId: "card:5",
          label: "Rift Bolt · {2}{R} · Rift Bolt deals 3 damage to any target.",
        }),
        option("play:2", { objectId: "card:5", label: RIFT_BOLT }),
      ],
    });
    const c = render(
      <ListTray {...windowProps(d, plainBoard({ hand: [bolt] }))} onClose={vi.fn()} />,
    ).container;
    const rows = [...c.querySelectorAll(".gs-win-option")].map((r) => r.textContent);
    // The costs are mana symbols (pictures): the row's words are what follows them.
    expect(rows).toEqual([" · Rift Bolt deals 3 damage to any target.", " · Suspend 1—"]);
    expect(c.textContent).not.toContain("time counter");
  });

  it("List choices: a row whose only words are brackets keeps them (Willbender cast face down)", () => {
    const d = asked({
      options: [
        option("play:1", {
          objectId: "card:5",
          label: "Willbender · {3} · (You may cast this card face down as a 2/2 creature for {3}.)",
        }),
      ],
    });
    const c = render(
      <ListTray
        {...windowProps(d, plainBoard({ hand: [handCard("card:5", "Willbender")] }))}
        onClose={vi.fn()}
      />,
    ).container;
    expect(c.querySelector(".gs-win-option")?.textContent).toContain(
      "You may cast this card face down as a 2/2 creature for",
    );
  });

  it("the card's pop-up: the same row, its cost first; a source in brackets stays", () => {
    const c = render(
      <ActionPopup
        anchor={{ x: 500, y: 900, w: 100, h: 140, scale: 1, rotation: 0, z: 0 }}
        geometry={geometry(size)}
        name="Rift Bolt"
        card={null}
        artUrl={(a) => a}
        options={[
          option("play:2", { objectId: "card:5", label: RIFT_BOLT }),
          option("play:3", {
            objectId: "card:5",
            label: "Rift Bolt · {1}{R} · Cast it (Primal Amulet)",
          }),
        ]}
        notNow={[]}
        why={null}
        busy={false}
        onChoose={vi.fn()}
        onInspect={vi.fn()}
        onClose={vi.fn()}
      />,
    ).container;
    const words = [...c.querySelectorAll(".gs-ab-said")].map((r) => r.textContent);
    expect(words).toEqual(["Suspend 1—", "Cast it (Primal Amulet)"]);
  });
});

describe("every pick made, Done is the only button", () => {
  const put = [
    handCard("card:1", "Forest"),
    handCard("card:2", "Plains"),
    handCard("card:3", "Brainstorm"),
  ];
  const picking = (n: number) => ({
    word: "LIBRARY",
    tone: "library",
    lean: false,
    picked: put
      .slice(0, n)
      .map((c) => ({ objectId: c.id, actionId: `unpick:${c.id}`, label: c.name })),
    least: 2,
    most: 2,
  });
  const brainstorm = (n: number, options: DecisionOption[]) =>
    asked({
      kind: "chooseEntitiesForEffect",
      prompt: "Put 2 cards from your hand on top of your library.",
      about: { name: "Brainstorm", kind: "spell", from: "stack" },
      options,
      picking: picking(n),
    });
  const buttons = (c: HTMLElement) =>
    [...c.querySelectorAll(".gs-win-actions button")].map((b) => b.textContent);

  it("Brainstorm with both picked: no 'Choose them one at a time.', no Pass, Done alone", () => {
    const d = brainstorm(2, [option("picks:done", { label: "Done" })]);
    const c = render(
      <ChoiceWindow {...windowProps(d, plainBoard({ hand: put }))} tray={NO_TRAY} />,
    ).container;
    expect(c.textContent).not.toContain("Choose them one at a time.");
    // Peek (fade the window) stays; Pass, which sent the same as Done here, goes.
    expect(buttons(c)).toEqual(["Peek", "Done with 2 Cards"]);
  });

  it("while picking, the line stays", () => {
    const d = {
      ...brainstorm(1, [
        option("card:2", { objectId: "card:2", label: "Plains" }),
        option("card:3", { objectId: "card:3", label: "Brainstorm" }),
      ]),
      mandatory: true,
    };
    const c = render(
      <ChoiceWindow {...windowProps(d, plainBoard({ hand: put }))} tray={NO_TRAY} />,
    ).container;
    expect(c.textContent).toContain("Choose them one at a time.");
  });
});

describe("a pop-up row with no cost of its own starts at the left", () => {
  it("Fire // Ice: neither half keeps an empty cost space; a row with a cost keeps it first", () => {
    const c = render(
      <ActionPopup
        anchor={{ x: 500, y: 900, w: 100, h: 140, scale: 1, rotation: 0, z: 0 }}
        geometry={geometry(size)}
        name="Fire // Ice"
        card={null}
        artUrl={(a) => a}
        options={[
          option("play:1", {
            label: "Fire // Ice · Fire · {1}{R} · deals 2 damage divided as you choose.",
          }),
          option("play:2", {
            label: "Fire // Ice · Ice · {1}{U} · Tap target permanent. Draw a card.",
          }),
          option("play:3", { label: "Fire // Ice · {3}{U}{U} · Counter target spell." }),
        ]}
        notNow={[]}
        why={null}
        busy={false}
        onChoose={vi.fn()}
        onInspect={vi.fn()}
        onClose={vi.fn()}
      />,
    ).container;
    const rows = [...c.querySelectorAll(".gs-popup-actions button")];
    expect(rows.map((r) => r.firstElementChild?.className.includes("gs-ab-cost"))).toEqual([
      false,
      false,
      true,
    ]);
  });
});
