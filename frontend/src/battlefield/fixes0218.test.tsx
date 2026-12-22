// @vitest-environment jsdom

// Spec 0218 (Phase 12 Decision 92, Canvas 39) -- Unfinity's stickers:
//
// F-0218-P  the wire: a card's `stickers`, its `printedName` (known cards
//           only), a player's `stickerSheets`, the sticker window's
//           `arrange.stickers` and the name question's `arrange.stickerName`
//           -- kept to their shapes, anything else dropped.
// F-0218-Q  Q1 A: the three sheets as on paper; a sticker the game offers is
//           one click with its own option id; a used one says "used"; the
//           rest dimmed, saying the game's reason on pointing; "Don't put a
//           sticker" only when the question is not mandatory.
// F-0218-R  Q2 A: where a name sticker's word goes -- each finished name a
//           button, its own option; no pass.
// F-0218-S  Q5 A: one bone sticker sigil with the count, naming each
//           sticker; the name word drawn as a little sticker on the name
//           bar; the close-up's Stickers section and printed name.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fireEvent, render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { asStates } from "../cardStates";
import type { Decision, Snapshot, SnapshotCard, StickerLayout } from "../match";
import { reduceMatch, EMPTY_MATCH } from "../match";
import { NameWords } from "./Board";
import { CloseUpSections } from "./CloseUpSections";
import { EMBLEMS } from "./sigilEmblems";
import { SIGILS } from "./sigils";
import { stateMarks, stickerList } from "./states";
import { StickerNameWindow, StickerWindow, stickerLabel } from "./StickerWindows";
import type { Geometry } from "./layout";
import type { Question } from "./interaction";

const geometry = {
  play: { x: 0, y: 0, w: 1600, h: 1000 },
  inset: 12,
  height: 1080,
} as unknown as Geometry;
const anchor = { x: 1200, y: 300, w: 120, h: 168, scale: 1, rotation: 0, z: 0 };

function board(over: Partial<Snapshot> = {}): Snapshot {
  return {
    seat: 1,
    battlefield: [],
    hand: [],
    graveyard: [],
    exile: [],
    stack: [],
    casting: [],
    players: [],
    ...over,
  } as unknown as Snapshot;
}

function decision(over: Record<string, unknown>): Decision {
  return {
    decisionId: 9,
    kind: "chooseSticker",
    prompt: "",
    mandatory: false,
    options: [],
    about: null,
    arrange: null,
    ...over,
  } as unknown as Decision;
}

function common(d: Decision, b: Snapshot, onAnswer = vi.fn()) {
  return {
    decision: d,
    question: { listed: d.options, onBoard: new Map() } as unknown as Question,
    board: b,
    geometry,
    anchor,
    busy: false,
    notice: null,
    heading: "",
    passWord: "Pass",
    artUrl: (a: string) => a,
    onAnswer,
  };
}

const window: StickerLayout = {
  target: "card:7",
  targetName: "Aerialephant",
  tickets: 3,
  free: false,
  only: null,
  sheets: [
    {
      name: "Ancestral Hot Dog Minotaur",
      stickers: [
        { kind: "name", word: "Ancestral", slot: "N1", option: "chooseSticker:0" },
        { kind: "name", word: "Minotaur", slot: "N3", used: true },
        { kind: "art", slot: "A1", option: "chooseSticker:1" },
        { kind: "ability", text: "Flying", tickets: 3, slot: "B2", option: "chooseSticker:2" },
        {
          kind: "pt",
          power: 8,
          toughness: 6,
          tickets: 5,
          slot: "P2",
          why: "Needs 5 tickets. You have 3.",
        },
      ],
    },
    { name: "Spooky Clown Mox", stickers: [{ kind: "name", word: "Spooky", slot: "N1" }] },
    { name: "Weird Angel Flame", stickers: [{ kind: "name", word: "Weird", slot: "N1" }] },
  ],
};

describe("F-0218-P the wire", () => {
  it("keeps a card's stickers and printed name, a player's sheets, the window's facts", () => {
    const states = asStates({
      stickers: [
        { kind: "name", word: "Minotaur", sheet: "Ancestral Hot Dog Minotaur" },
        { kind: "pt", power: 5, toughness: 4, tickets: 3, sheet: "Spooky Clown Mox" },
        { kind: "nonsense" },
        "junk",
      ],
    });
    expect(states?.stickers).toEqual([
      { kind: "name", word: "Minotaur", sheet: "Ancestral Hot Dog Minotaur" },
      { kind: "pt", power: 5, toughness: 4, tickets: 3, sheet: "Spooky Clown Mox" },
    ]);
    const snap = reduceMatch(EMPTY_MATCH, {
      type: "MATCH_SNAPSHOT",
      state: {
        stateRevision: 1,
        gameEpoch: 1,
        turn: 4,
        phase: "MAIN1",
        activeSeat: 1,
        seat: 1,
        players: [
          {
            seat: 2,
            name: "Pat",
            life: 20,
            handCount: 0,
            libraryCount: 50,
            stickerSheets: [
              { name: "Weird Angel Flame", stickers: [{ kind: "art", slot: "A1", used: true }] },
              { name: 7 },
            ],
          },
        ],
        battlefield: [
          {
            id: "card:7",
            seat: 2,
            name: "Minotaur Goblin",
            printedName: "_____ Goblin",
            known: true,
          },
          { id: "card:8", seat: 2, name: "Face-down", printedName: "_____ Goblin", known: false },
        ],
        hand: [],
        graveyard: [],
        exile: [],
        stack: [],
      },
    }).board!;
    expect(snap.players[0]!.stickerSheets).toEqual([
      { name: "Weird Angel Flame", stickers: [{ kind: "art", slot: "A1", used: true }] },
    ]);
    expect(snap.battlefield[0]!.printedName).toBe("_____ Goblin");
    expect(snap.battlefield[1]!.printedName, "never for a card it may not identify").toBe(
      undefined,
    );
    const d = reduceMatch(EMPTY_MATCH, {
      type: "DECISION_REQUEST",
      decisionId: 4,
      actedForSeat: 1,
      stateVersion: 1,
      kind: "chooseSticker",
      options: [{ actionId: "chooseSticker:0", label: "Ancestral (name)" }],
      arrange: {
        stickers: { ...window, only: "name" },
        stickerName: { word: "Hot Dog", target: "card:7" },
      },
    }).decision;
    expect(d?.arrange?.stickers?.only).toBe("name");
    expect(d?.arrange?.stickers?.sheets[0]?.stickers[0]?.option).toBe("chooseSticker:0");
    expect(d?.arrange?.stickers?.sheets[0]?.stickers[4]?.why).toBe("Needs 5 tickets. You have 3.");
    expect(d?.arrange?.stickerName).toEqual({ word: "Hot Dog", target: "card:7" });
  });
});

describe("F-0218-Q the sticker window (Q1 A)", () => {
  const sticker = (c: HTMLElement, words: string) =>
    [...c.querySelectorAll<HTMLButtonElement>("button[data-sticker]")].find((b) =>
      b.textContent.startsWith(words),
    )!;
  it("lays out the three sheets; a glowing sticker answers with its own option", () => {
    const onAnswer = vi.fn();
    const d = decision({ arrange: { stickers: window } });
    const c = render(<StickerWindow {...common(d, board(), onAnswer)} />).container;
    const sheets = c.querySelectorAll(".gs-sticker-sheet");
    expect([...sheets].map((s) => s.querySelector("h4")?.textContent)).toEqual([
      "Ancestral Hot Dog Minotaur",
      "Spooky Clown Mox",
      "Weird Angel Flame",
    ]);
    expect(c.textContent).toContain("It goes on Aerialephant.");
    expect(c.textContent).toContain("You have 3 tickets.");
    const flying = sticker(c, "Flying");
    expect(flying.dataset["sticker"]).toBe("offered");
    expect(flying.querySelectorAll(".gs-sticker-ticket")).toHaveLength(3);
    fireEvent.click(flying);
    expect(onAnswer).toHaveBeenCalledWith("chooseSticker:2");
  });

  it("a used sticker says so; a dimmed one says the game's reason; neither answers", () => {
    const onAnswer = vi.fn();
    const d = decision({ arrange: { stickers: window } });
    const c = render(<StickerWindow {...common(d, board(), onAnswer)} />).container;
    const used = sticker(c, "Minotaur");
    expect(used.dataset["sticker"]).toBe("used");
    expect(used.textContent).toContain("used");
    expect(used.disabled).toBe(true);
    const dear = sticker(c, "8/6");
    expect(dear.dataset["sticker"]).toBe("dimmed");
    expect(dear.disabled).toBe(true);
    fireEvent.pointerEnter(dear);
    expect(c.querySelector("[data-sticker-why]")?.textContent).toBe("Needs 5 tickets. You have 3.");
    fireEvent.click(dear);
    expect(onAnswer).not.toHaveBeenCalled();
  });

  it('"Don\'t put a sticker" only when the card says "may"', () => {
    const optional = render(
      <StickerWindow {...common(decision({ arrange: { stickers: window } }), board())} />,
    ).container;
    expect(optional.textContent).toContain("Don't put a sticker");
    const must = render(
      <StickerWindow
        {...common(decision({ mandatory: true, arrange: { stickers: window } }), board())}
      />,
    ).container;
    expect(must.textContent).not.toContain("Don't put a sticker");
  });

  it("a card that needs no tickets shows no ticket costs", () => {
    const st = window.sheets[0]!.stickers[3]!;
    expect(stickerLabel(st, false)).toBe("Flying, ability sticker, 3 tickets");
    expect(stickerLabel(st, true)).toBe("Flying, ability sticker");
    const c = render(
      <StickerWindow
        {...common(decision({ arrange: { stickers: { ...window, free: true } } }), board())}
      />,
    ).container;
    expect(c.querySelectorAll(".gs-sticker .gs-sticker-ticket")).toHaveLength(0);
  });
});

describe("F-0218-R where the word goes (Q2 A)", () => {
  it("each finished name is a button with its own option; no pass", () => {
    const onAnswer = vi.fn();
    const d = decision({
      kind: "chooseStickerNamePosition",
      mandatory: true,
      options: [
        { actionId: "chooseStickerNamePosition:0", label: "Hot Dog Aerialephant" },
        { actionId: "chooseStickerNamePosition:1", label: "Aerialephant Hot Dog" },
      ],
      arrange: { stickerName: { word: "Hot Dog", target: "card:7" } },
    });
    const c = render(<StickerNameWindow {...common(d, board(), onAnswer)} />).container;
    expect(c.textContent).toContain('Where does "Hot Dog" go?');
    const names = [...c.querySelectorAll("[data-sticker-name]")];
    expect(names.map((n) => n.textContent)).toEqual([
      "Hot Dog Aerialephant",
      "Aerialephant Hot Dog",
    ]);
    fireEvent.click(names[1]!);
    expect(onAnswer).toHaveBeenCalledWith("chooseStickerNamePosition:1");
    expect(c.querySelector(".gs-win-btn:not(.gs-peek-btn)")).toBeNull();
  });
});

describe("F-0218-S a stickered card (Q5 A)", () => {
  const stickers = [
    { kind: "name" as const, word: "Minotaur", sheet: "Ancestral Hot Dog Minotaur" },
    { kind: "pt" as const, power: 5, toughness: 4, tickets: 3, sheet: "Spooky Clown Mox" },
    { kind: "ability" as const, text: "Flying", tickets: 3, sheet: "Ancestral Hot Dog Minotaur" },
  ];

  it("one bone sticker sigil with the count, naming each sticker", () => {
    expect(SIGILS.sticker.rim).toBe("bone");
    expect(SIGILS.sticker.group).toBe(5);
    expect(EMBLEMS.sticker).toBeTruthy();
    const marks = stateMarks({ stickers });
    const mark = marks.find((m) => m.sigil === "sticker")!;
    expect(mark.words).toBe("3 stickers");
    expect(mark.meaning).toBe("Minotaur (name), 5/4 (size) and Flying (ability).");
    expect(mark.n).toBe(3);
    expect(stickerList([{ kind: "art" }])).toBe("An art sticker.");
    expect(stateMarks({}).some((m) => m.sigil === "sticker")).toBe(false);
  });

  it("the name word is a little sticker on the name bar", () => {
    const c = render(<NameWords name="Minotaur Goblin" stickers={["Minotaur"]} />).container;
    const word = c.querySelector("[data-name-sticker]");
    expect(word?.textContent).toBe("Minotaur");
    expect(c.textContent).toBe("Minotaur Goblin");
    const plain = render(<NameWords name="Minotaur Goblin" />).container;
    expect(plain.querySelector("[data-name-sticker]")).toBeNull();
    const css = readFileSync(join(process.cwd(), "src", "battlefield", "battlefield.css"), "utf-8");
    expect(css).toMatch(/\.bf-name-sticker \{[^}]*background: var\(--c-white\)/);
  });

  it("the close-up has a Stickers section and the printed name", () => {
    const card = {
      id: "card:7",
      seat: 1,
      name: "Minotaur Goblin",
      printedName: "_____ Goblin",
      known: true,
      art: null,
      kind: "creature",
      types: "Creature — Goblin",
      power: 5,
      toughness: 4,
      basePower: 2,
      baseToughness: 2,
      damage: 0,
      counters: [],
      keywords: ["Flying"],
      gained: ["Flying"],
      pt: {
        set: { power: 5, toughness: 4, from: "a sticker (Spooky Clown Mox)", sticker: true },
        pumps: [
          { from: "a sticker (Ancestral Hot Dog Minotaur)", keywords: ["Flying"], sticker: true },
        ],
      },
      states: { stickers },
    } as unknown as SnapshotCard;
    const b = board({ battlefield: [card] });
    const c = render(
      <CloseUpSections card={card} board={b} mySeat={1} artUrl={(a) => a} />,
    ).container;
    expect(c.querySelector("[data-printed-name]")?.textContent).toBe("Printed name: _____ Goblin");
    const lines = [...c.querySelectorAll("[data-sticker-line]")].map((l) => l.textContent);
    expect(lines).toEqual([
      "Minotaur name sticker · Ancestral Hot Dog Minotaur",
      "5/4 size sticker, 3 tickets · Spooky Clown Mox",
      "Flying ability sticker, 3 tickets · Ancestral Hot Dog Minotaur",
    ]);
    expect(c.textContent).toContain("Set by a sticker (Spooky Clown Mox)");
    expect(c.querySelector("[data-given-line]")?.textContent).toBe(
      "Flying from a sticker (Ancestral Hot Dog Minotaur)",
    );
  });
});
