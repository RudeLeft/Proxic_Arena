// @vitest-environment jsdom

// Spec 0227 (Phase 12 Decision 98 S4 A, S5 A, S6 A and S7 B; Canvas 41) --
// F-0227-A the pile fan's foretold, plotted and usable-from-there marks on the
// mark tile; F-0227-B a picture-less card's rules text ending in "…" when cut;
// F-0227-C the companion window asking "Use <card> as your companion?";
// F-0227-D a card's question too long for a title given a short one from its
// own words. The real games are e2e match-card-words (A, B), match-sideboard
// (C) and match-loyalty (D).

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Snapshot, SnapshotCard } from "../match/board";
import type { Decision } from "../match/decision";
import { askedTitle, headingOf, promptOf, shortQuestion } from "../match/questionWords";
import { HiddenZoneTray } from "./CardTrays";
import { FanCardView } from "./FanCards";
import { symbolUrl } from "./ManaCost";
import type { Box, Geometry } from "./layout";
import type { FanCard } from "./pileFan";
import { CardFace } from "./Board";
import { CUT_MARK, RulesWords, cutLines } from "./RulesWords";
import { SeenMark, sigilH } from "./SigilParts";
import { SIGILS } from "./sigils";

const here = (name: string) => resolve(__dirname, name);

// --- F-0227-A: the pile fan's marks on the mark tile (S4 A) ---------------------------------

describe("F-0227-A · the pile fan's marks are the mark tile, never gold (S4 A)", () => {
  const box: Box = { x: 0, y: 0, w: 64, h: 90, scale: 1, rotation: 0, z: 1 };
  const fan = (over: Partial<FanCard>): FanCard => ({
    id: "card:14",
    side: "viewer",
    zone: "exile",
    how: "cast",
    mine: true,
    name: "Saw It Coming",
    kind: "spell",
    types: "Instant",
    power: null,
    toughness: null,
    manaCost: "{1}{U}{U}",
    art: null,
    crop: null,
    faceDown: false,
    known: true,
    time: null,
    square: null,
    at: 1,
    ...over,
  });
  const draw = (card: FanCard) =>
    render(
      <FanCardView card={card} box={box} face={<span />} className="" data={{}} handlers={{}} />,
    ).container;

  it("foretold an eye, plotted a clock, an ability a bolt: each a bone-rimmed sigil tile", () => {
    const cases: [Partial<FanCard>, string, string][] = [
      [{ square: "foretold" }, "foretold", "foretold"],
      [{ square: "plotted" }, "plotted", "plotted"],
      [{ how: "ability", zone: "graveyard", name: "Dregscape Zombie" }, "ability", "usable"],
    ];
    for (const [over, square, sigil] of cases) {
      const c = draw(fan(over));
      const mark = c.querySelector<HTMLElement>(`.bf-fan-mark[data-square="${square}"]`);
      expect(mark, square).toBeTruthy();
      const tile = mark!.querySelector<HTMLElement>(".bf-mark.bf-sigil")!;
      expect(tile.dataset["sigil"]).toBe(sigil);
      expect(tile.dataset["rim"]).toBe("bone");
      expect(tile.className).toContain("bf-rim-bone");
      // The real tile (SigilTile), not a hand-drawn square.
      expect(tile.querySelector("svg")).toBeTruthy();
    }
  });

  it("the size of the seen eye: sigilH of the card it stands on", () => {
    const c = draw(fan({ square: "foretold" }));
    const fanH = c.querySelector<HTMLElement>(".bf-fan-mark")!.style.getPropertyValue("--sigil-h");
    expect(fanH).toBe(sigilH(box.h).toFixed(4));
    const seen = render(<SeenMark h={sigilH(box.h)} corner="top-left" />).container;
    expect(seen.querySelector<HTMLElement>(".bf-seen")!.style.getPropertyValue("--sigil-h")).toBe(
      fanH,
    );
  });

  it("the three are bone state sigils; no gold in the fan or its mark's rule", () => {
    for (const id of ["foretold", "plotted", "usable"] as const) {
      expect(SIGILS[id].rim).toBe("bone");
      expect(SIGILS[id].group).toBeNull();
    }
    expect(readFileSync(here("FanCards.tsx"), "utf8")).not.toMatch(/COLOUR\.gold/);
    const css = readFileSync(here("battlefield.css"), "utf8");
    const rule = /\.bf-fan-mark \{[^}]*\}/.exec(css)![0];
    expect(rule).not.toMatch(/gold|border/);
  });

  it("a suspended card keeps its round teal count, and no mark", () => {
    const c = draw(fan({ how: "suspended", time: 3, name: "Ancestral Vision" }));
    expect(c.querySelector(".bf-fan-time")!.getAttribute("data-time")).toBe("3");
    expect(c.querySelector(".bf-fan-mark")).toBeNull();
  });
});

// --- F-0227-B: "…" on cut rules text (S5 A) --------------------------------------------------------

const MOVER = [
  "Flying, haste",
  "Whenever Mountain Mover enters or attacks, put a Mountain card from outside the game underneath it.",
  "When Mountain Mover leaves the battlefield, put all cards underneath it onto the battlefield.",
  "Crew 3",
].join("\n");

describe("F-0227-B · a picture-less card's words end in … when cut (S5 A)", () => {
  afterEach(() => vi.restoreAllMocks());

  it("cutLines keeps whole words, the last kept line ending in the mark", () => {
    const lines = MOVER.split("\n");
    expect(cutLines(lines, null)).toEqual(lines);
    expect(cutLines(lines, 4)).toEqual(["Flying, haste", `Whenever Mountain${CUT_MARK}`]);
    // A cut between two lines: the line before says so.
    expect(cutLines(lines, 2)).toEqual([`Flying, haste${CUT_MARK}`]);
    expect(CUT_MARK.trim()).toBe("…");
  });

  /** The words drawn, line by line. */
  const said = (el: Element) =>
    [...el.querySelectorAll(".bf-rules-line")].map((l) => l.textContent).join(" ");
  // A window ten words tall: each word drawn is one tenth of it.
  const tall = (words: number) => {
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(100);
    vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockImplementation(function (
      this: HTMLElement,
    ) {
      const n = said(this)
        .split(/\s+/)
        .filter((w) => w && w !== "…").length;
      return Math.max(100, Math.round((n / words) * 100));
    });
  };

  it("Mountain Mover on the table: as many whole words as fit, then …", () => {
    tall(10);
    const c = render(<RulesWords text={MOVER} className="bf-window-words" fit />).container;
    const words = c.querySelector<HTMLElement>(".bf-window-words")!;
    const shown = said(words);
    expect(shown.endsWith("…")).toBe(true);
    expect(words.dataset["cut"]).toBe("true");
    // Ten words fit and are all there: not one more, not one fewer.
    expect(shown.split(/\s+/).filter((w) => w && w !== "…")).toHaveLength(10);
    // Nothing invented: the shown words are the card's own, in order.
    expect(MOVER.replace(/\n/g, " ")).toContain(shown.replace(/ …$/, "").replace(/\s+/g, " "));
  });

  it("Llanowar Elves fits: no …, every word", () => {
    tall(10);
    const c = render(<RulesWords text="{T}: Add {G}." className="bf-window-words" fit />).container;
    expect(c.textContent).not.toContain("…");
    expect(c.querySelector<HTMLElement>(".bf-window-words")!.dataset["cut"]).toBeUndefined();
  });

  it("the close-up (no fit) shows every word", () => {
    tall(10);
    const c = render(<RulesWords text={MOVER} />).container;
    expect(c.textContent).not.toContain("…");
    expect(c.textContent).toContain("Crew 3");
  });

  it("a table card with no picture shows the fitted words, cut with …", () => {
    tall(10);
    const c = render(
      <span className="bf-card">
        <CardFace
          name="Mountain Mover"
          look="creature"
          type="Creature"
          pt="3/3"
          art={null}
          text={MOVER}
          faceDown={false}
        />
      </span>,
    ).container;
    expect(said(c.querySelector<HTMLElement>(".bf-window-words")!).endsWith("…")).toBe(true);
  });
});

// --- the trays ---------------------------------------------------------------------------------------

const geometry = {
  play: { x: 0, y: 0, w: 1600, h: 1000 },
  inset: 12,
  height: 1080,
} as unknown as Geometry;

const board = {
  seat: 1,
  players: [
    { seat: 1, name: "Alice", life: 20, mulligans: 0, counters: [] },
    { seat: 2, name: "Bob", life: 20, mulligans: 0, counters: [] },
  ],
  battlefield: [],
  hand: [],
  graveyard: [],
  exile: [],
  stack: [],
} as unknown as Snapshot;

const card = (id: string, name: string): SnapshotCard =>
  ({
    id,
    art: null,
    seat: 1,
    name,
    kind: "creature",
    types: "Creature",
    keywords: [],
    tapped: false,
    sick: false,
  }) as unknown as SnapshotCard;

function asking(prompt: string, arrange: Record<string, unknown>, cards: SnapshotCard[]): Decision {
  return {
    decisionId: 7,
    kind: "chooseEntitiesForEffect",
    prompt,
    mandatory: false,
    options: cards.map((c) => ({
      actionId: `pick:${c.id}`,
      label: c.name,
      objectId: c.id,
      payable: true,
      cost: null,
    })),
    about: null,
    arrange,
    looking: cards,
  } as unknown as Decision;
}

const tray = (d: Decision) =>
  render(
    <HiddenZoneTray
      decision={d}
      board={board}
      geometry={geometry}
      busy={false}
      artUrl={(a) => a}
      onAnswer={vi.fn()}
      onPlan={vi.fn()}
    />,
  ).container;
const text = (c: Element, sel: string) => c.querySelector(sel)?.textContent ?? null;

// --- F-0227-C: the companion asks (S6 A) -------------------------------------------------------------

describe("F-0227-C · the companion window asks, from the card's name (S6 A)", () => {
  it("Use <card> as your companion?", () => {
    for (const name of ["Lurrus of the Dream-Den", "Kaheera, the Orphanguard"]) {
      const c = tray(
        asking("Choose a companion", { zone: "sideboard", companion: true }, [
          card("card:61", name),
        ]),
      );
      expect(text(c, ".gs-win-title")).toBe(`Use ${name} As Your Companion?`);
    }
  });
});

// --- F-0227-D: a short title from a long question (S7 B) --------------------------------------------

const ELSPETH =
  "You may choose a permanent card with mana value 3 or less to put on the battlefield (up to one, or pass)";

/**
 * Real long questions from the Mechanics Lab's traces (spec 0227's survey), as
 * the page has them, with the short title each gets (null: none can be made).
 */
const REAL: [string, string | null][] = [
  [ELSPETH, "Choose a permanent card"],
  [
    "Imprint — When Chrome Mox enters, you may exile a nonartifact, nonland card from your hand.",
    "Exile a nonartifact, nonland card",
  ],
  [
    "Search your library for a basic land card, put it onto the battlefield tapped, then shuffle.",
    "Search your library for a basic land card",
  ],
  [
    "You may search your library for a Goblin card, reveal that card, put it into your hand, then shuffle.",
    "Search your library for a Goblin card",
  ],
  [
    "Search your library for an instant or sorcery card, reveal it, then shuffle and put that card on top.",
    "Search your library for an instant or sorcery card",
  ],
  [
    "Mill four cards, then return a creature card and a land card from your graveyard to your hand.",
    "Return a creature card",
  ],
  [
    "You gain 3 life and draw a card, then you may put a land card from your hand onto the battlefield.",
    "Put a land card",
  ],
  [
    "Mutate {3}{G} (If you cast this spell for its mutate cost, put it over or under target non-Human creature you own. They mutate into the creature on top plus all abilities from under it.)",
    null,
  ],
  [
    "If you both own and control Graf Rats and a creature named Midnight Scavengers, exile them, then meld them into Chittering Host.",
    null,
  ],
  [
    "The next 2 damage that a source of your choice would deal to you and/or permanents you control this turn is dealt to any target instead.",
    null,
  ],
];

describe("F-0227-D · a long question gets a short title from its own words (S7 B)", () => {
  it("Elspeth Resplendent: 'Choose a permanent card', the rest below", () => {
    expect(shortQuestion(ELSPETH)).toEqual({
      title: "Choose a permanent card",
      rest: "You may choose one with mana value 3 or less to put on the battlefield (up to one, or pass).",
    });
    const d = { kind: "chooseEntitiesForEffect", prompt: ELSPETH, options: [] };
    expect(headingOf(d)).toBe("Choose a permanent card");
    expect(promptOf(d)).toBe(
      "You may choose one with mana value 3 or less to put on the battlefield (up to one, or pass).",
    );
  });

  it("the choosing tray: the short title, the rest as its line", () => {
    const c = tray(
      asking(ELSPETH, { zone: "library" }, [
        card("card:1", "Wall of Omens"),
        card("card:2", "Steel Wall"),
      ]),
    );
    expect(text(c, ".gs-win-title")).toBe("Choose a Permanent Card");
    expect(text(c, ".gs-win-prompt")).toBe(
      "You may choose one with mana value 3 or less to put on the battlefield (up to one, or pass).",
    );
  });

  it("no short title can be made: 'Choose from these', the question whole below", () => {
    const [mutate] = REAL.find(([, t]) => t === null)!;
    const c = tray(asking(mutate, { zone: "library" }, [card("card:1", "Wall of Omens")]));
    expect(text(c, ".gs-win-title")).toBe("Choose from These");
    expect(c.textContent).toContain("for its mutate cost");
    expect(
      [...c.querySelectorAll(".bf-mana-inline .bf-pip")].map((p) => p.getAttribute("src")),
    ).toEqual([symbolUrl("3"), symbolUrl("G")]);
  });

  it("over the survey's real questions: the title it gets, never a word the question doesn't say", () => {
    for (const [prompt, title] of REAL) {
      const got = shortQuestion(prompt);
      expect(got?.title ?? null, prompt).toBe(title);
      if (!got) continue;
      const said = new Set(prompt.toLowerCase().match(/[\w'-]+/g));
      for (const w of got.title.toLowerCase().match(/[\w'-]+/g)!) expect(said, w).toContain(w);
      for (const w of got.rest.toLowerCase().match(/[\w'-]+/g)!)
        if (w !== "one") expect(said, `${w} in "${got.rest}"`).toContain(w);
      expect(got.title.length).toBeLessThan(90);
    }
  });

  it("the verb a 'you may' asks comes first; reminder text in brackets is never the title", () => {
    expect(
      shortQuestion(
        "Exile a card from your graveyard with mana value 2 or less, then you may return a creature card from it to your hand.",
      )?.title,
    ).toBe("Return a creature card");
    expect(
      shortQuestion(
        "Mutate {2}{G} (If you cast this spell for its mutate cost, put a creature card you own under it. They mutate into the creature on top.)",
      ),
    ).toBeNull();
  });

  it("a short question keeps its own title; a kind outside the vague ones is left alone", () => {
    expect(
      askedTitle({
        kind: "chooseSingleEntityForEffect",
        prompt: "Choose a creature to sacrifice.",
      }),
    ).toEqual({
      title: "Choose a creature to sacrifice",
      rest: null,
    });
    expect(askedTitle({ kind: "chooseNumber", prompt: ELSPETH })).toBeNull();
  });
});
