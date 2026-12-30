// @vitest-environment jsdom

// The owner's choice: decklists in and
// out: a file's text read as the Windows app's read_deck_text reads it (its
// _encodings_check, ported), the downloaded file written in one style
// (the owner's choice), and the From a list window against a stand-in server
// with the canvas's Rakdos Goblins list: the live reading's words, the marks
// on the box's lines, Upload, a dropped file, and Make the deck. The list
// itself is read on the server (CardSearchTest holds the reader's ports).

import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { json, settle } from "../testing/test-page";
import { BuilderFromList } from "./BuilderFromList";
import {
  counts,
  deckLines,
  deckToJson,
  deckToText,
  fileNameOf,
  listFileText,
  type FoundPrinting,
  type ReadList,
} from "./decklists";

const encode = (text: string) => new TextEncoder().encode(text);
const utf16 = (text: string, bigEnd: boolean) => {
  const out = new Uint8Array(2 + text.length * 2);
  out.set(bigEnd ? [0xfe, 0xff] : [0xff, 0xfe]);
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    out[2 + 2 * i + (bigEnd ? 1 : 0)] = code & 0xff;
    out[2 + 2 * i + (bigEnd ? 0 : 1)] = code >> 8;
  }
  return out;
};

describe("a decklist file's text (Windows read_deck_text)", () => {
  const body = "// Burn (modern)\n\n4 Lim-D\u00fbl's Vault\n";

  it("reads UTF-8, a byte-order mark, UTF-16 either way round, and Windows-1252", () => {
    expect(listFileText(encode(body))).toBe(body);
    expect(listFileText(new Uint8Array([0xef, 0xbb, 0xbf, ...encode(body)]))).toBe(body);
    expect(listFileText(utf16(body, false))).toBe(body);
    expect(listFileText(utf16(body, true))).toBe(body);
    // "û" is one byte, 0xFB, in Windows-1252: not UTF-8, so the fallback reads it.
    const latin = [...body].map((c) => (c === "\u00fb" ? 0xfb : c.charCodeAt(0)));
    expect(listFileText(new Uint8Array(latin))).toBe(body);
  });

  it("removes a mark written twice, so the name line is not hidden behind it", () => {
    const doubled = new Uint8Array([0xef, 0xbb, 0xbf, 0xef, 0xbb, 0xbf, ...encode(body)]);
    expect(listFileText(doubled)).toBe(body);
    expect(listFileText(doubled).startsWith("//")).toBe(true);
  });
});

describe("the downloaded file", () => {
  const line = (
    quantity: number,
    cardName: string,
    setCode: string,
    number: string,
    side = false,
  ) => ({
    line: { quantity, cardName, setCode, collectorNumber: number, sideboard: side },
    section: null as string | null,
  });

  it("is the name line, Deck and each line's printing, then Sideboard and the side decks", () => {
    const coaster = { ...line(1, "Kiddie Coaster", "UNF", "219c"), section: "ATTRACTIONS" };
    const text = deckToText("Rakdos Goblins", null, [
      line(4, "Goblin Guide", "ZEN", "126"),
      line(4, "Lightning Bolt", "PLST", "CLB-187"),
      line(2, "Fell the Profane // Fell Mire", "MH3", "244"),
      line(2, "Smash to Smithereens", "MM2", "124", true),
      coaster,
    ]);
    expect(text.split("\r\n")).toEqual([
      "// Rakdos Goblins",
      "",
      "Deck",
      "4 Goblin Guide (ZEN) 126",
      "4 Lightning Bolt (PLST) CLB-187",
      "2 Fell the Profane // Fell Mire (MH3) 244",
      "",
      "Sideboard",
      "2 Smash to Smithereens (MM2) 124",
      "",
      "Attractions",
      "1 Kiddie Coaster (UNF) 219c",
      "",
    ]);
  });

  it("writes no empty heading but Deck, and a line with no printing by its name; the format in brackets", () => {
    const text = deckToText("Lands", "modern", [
      { line: { quantity: 20, cardName: "Mountain" }, section: null },
    ]);
    expect(text).toBe("// Lands (modern)\r\n\r\nDeck\r\n20 Mountain\r\n");
  });

  it("is named after the deck, with the characters Windows refuses replaced", () => {
    expect(fileNameOf("Rakdos Goblins")).toBe("Rakdos Goblins.txt");
    expect(fileNameOf('Burn: "Fast" / Slow?')).toBe("Burn_ _Fast_ _ Slow_.txt");
    expect(fileNameOf("  Dots... ")).toBe("Dots.txt");
    expect(fileNameOf("???")).toBe("_.txt");
    expect(fileNameOf("Rakdos Goblins", "json")).toBe("Rakdos Goblins.json");
  });
});

describe("the .json download, the Windows app's Export JSON", () => {
  it("has each card's facts by the Windows app's names, the counts, and the main deck's stats", () => {
    const guide = {
      id: "p1",
      oracle_id: "o1",
      name: "Goblin Guide",
      mana_cost: "{R}",
      cmc: 1,
      type_line: "Creature — Goblin Scout",
      oracle_text: "Haste",
      keywords: ["Haste"],
      colors: "R",
      color_identity: "R",
      legalities: { modern: "legal" },
      set_code: "zen",
      collector_number: "126",
      lang: "en",
      artist: "Warren Mahy",
    };
    const text = deckToJson(
      "Rakdos Goblins",
      "modern",
      [
        { quantity: 4, cardName: "Goblin Guide", setCode: "ZEN", collectorNumber: "126" },
        { quantity: 2, cardName: "Not In The List", setCode: "XXX", sideboard: true },
      ],
      [guide, null],
    );
    const deck = JSON.parse(text) as Record<string, unknown> & { mainboard: object[] };
    expect(deck).toMatchObject({
      deck_name: "Rakdos Goblins",
      format: "modern",
      summary: {
        mainboard_cards: 4,
        sideboard_cards: 2,
        mainboard_unique_cards: 1,
        sideboard_unique_cards: 1,
      },
      sideboard: [{ quantity: 2, board: "side", name: "Not In The List", card: null }],
    });
    expect(deck.mainboard[0]).toMatchObject({
      quantity: 4,
      board: "main",
      name: "Goblin Guide",
      mana_value: 1,
      rules_text: "Haste",
      abilities: ["Haste"],
      colors: ["R"],
      color_identity: ["R"],
      legalities: { modern: "legal" },
      language: "en",
      scryfall_id: "p1",
      card: { artist: "Warren Mahy" },
    });
    expect(Object.keys(deck)).toEqual([
      "deck_name",
      "format",
      "summary",
      "stats",
      "mainboard",
      "sideboard",
    ]);
  });
});

// -- the canvas's Rakdos Goblins list, and what the server reads it as ----------

const LIST = [
  "Deck",
  "4 Goblin Bushwhacker (ZEN) 125",
  "4 Goblin Guid",
  "4 Mogg Fanatic (EMA) 138",
  "4 Goblin Chieftain (DDT) 41",
  "4 Goblin Warchief (DOM) 130",
  "4 Goblin Ringleader (M20) 143",
  "2 Krenko, Mob Boss (FDN) 204",
  "4 Lightning Bolt (ASTX) 76s",
  "4 Thoughtseize (TSR) 334",
  "2 Terminate (MAR) 40",
  "2 Kolaghan's Command (2X2) 381",
  "2 Fell the Profane // Fell Mire (MH3) 244",
  "4 Blood Crypt (RNA) 245",
  "4 Dragonskull Summit (XLN) 252",
  "10 Mountain (FDN) 279",
  "2 Swamp (FDN) 277",
  "",
  "Sideboard",
  "2 Smash to Smithereens (MM2) 124",
  "1 Goblin Rabblemaster (M15) 145",
  "",
  "Maybeboard",
  "1 Goblin Lackey (USG) 190",
  "1 Goblin Piledriver (ONS) 205",
].join("\n");

const found = (name: string, set: string, number: string, hasPicture = true): FoundPrinting => ({
  id: `${set}-${number}`,
  name,
  set,
  number,
  lang: "en",
  released: null,
  hasPicture,
});

/** What the reader answers for the list as typed: "Goblin Guid" names nothing until fixed. */
function readOf(text: string): ReadList {
  const rows = text.split("\n");
  const lines: ReadList["lines"] = [];
  const notFound: ReadList["notFound"] = [];
  let board: "main" | "side" | null = "main";
  rows.forEach((row, i) => {
    const m = /^(\d+) (.+?)(?: \((\w+)\) (\S+))?$/.exec(row);
    if (row === "Sideboard") board = "side";
    if (row === "Maybeboard") board = null;
    if (!m || !board) return;
    const [, n, name, set, number] = m;
    if (name === "Goblin Guid") notFound.push({ line: i, text: row, quantity: 4, board });
    else if (set === "ASTX")
      lines.push({
        line: i,
        quantity: 4,
        board,
        printing: found("Lightning Bolt", "plst", "CLB-187"),
        swappedFrom: found("Lightning Bolt", "astx", "76s", false),
      });
    else
      lines.push({
        line: i,
        quantity: Number(n),
        board,
        printing: found(name!, (set ?? "zen").toLowerCase(), number ?? "126"),
      });
  });
  return {
    name: null,
    format: text.includes("Format: Modern") ? { key: "modern", name: "Modern" } : null,
    lines,
    notFound,
    skipped: text.includes("Maybeboard") ? [{ line: 22, heading: "Maybeboard", lines: 2 }] : [],
  };
}

describe("what a read list makes", () => {
  it("counts the cards found and asked for, and makes each printing one line", () => {
    const list = readOf(LIST);
    expect(counts(list)).toEqual({ main: 56, mainAsked: 60, side: 3, sideAsked: 3 });
    const doubled = { ...list, lines: [...list.lines, { ...list.lines[0]!, line: 30 }] };
    const made = deckLines(doubled);
    expect(made).toHaveLength(list.lines.length);
    expect(made[0]).toEqual({
      quantity: 8,
      cardName: "Goblin Bushwhacker",
      setCode: "ZEN",
      collectorNumber: "125",
      sideboard: false,
    });
    expect(made.find((l) => l.cardName === "Lightning Bolt")?.setCode).toBe("PLST");
    expect(made.filter((l) => l.sideboard).map((l) => l.cardName)).toEqual([
      "Smash to Smithereens",
      "Goblin Rabblemaster",
    ]);
  });
});

// -- the window ---------------------------------------------------------------------

const wait = async (ms: number) => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
  await settle();
};

let reads: string[];
let calls: { url: string; method: string; body: unknown }[];
let renameAnswer: () => Promise<Response>;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  reads = [];
  calls = [];
  renameAnswer = () => json({ displayName: "Rakdos Goblins" });
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      const body = init?.body ? (JSON.parse(init.body as string) as unknown) : null;
      calls.push({ url, method, body });
      if (url === "/api/cards/lines") {
        const text = (body as { text: string }).text;
        reads.push(text);
        return json(readOf(text));
      }
      if (url === "/api/working-decks" && method === "POST")
        return json({
          workingDeckId: "w9",
          displayName: "New deck",
          revision: 0,
          lines: [],
          origin: null,
          changed: 0,
          waits: [],
        });
      if (url.endsWith("/name")) return renameAnswer();
      if (url.endsWith("/lines")) return json({ revision: 1, changed: 0, waits: [] });
      if (method === "DELETE") return Promise.resolve(new Response(null, { status: 204 }));
      return json({}, 404);
    }),
  );
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const box = () => screen.getByLabelText("The List");
const markedRows = (kind: "red" | "gold") =>
  [...document.querySelectorAll(`.pa-db-list-${kind}`)].map((row) => row.textContent);

async function paste(text: string) {
  fireEvent.change(box(), { target: { value: text } });
  await wait(300);
}

describe("the From a list window", () => {
  it("reads the list as Pat goes and names every slip, swap and skipped section", async () => {
    render(<BuilderFromList onMade={() => {}} onClose={() => {}} />);
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Make the Deck" }).disabled).toBe(
      true,
    );
    expect(screen.getByLabelText<HTMLInputElement>("Deck Name").value).toBe("Pasted Deck");
    fireEvent.change(box(), { target: { value: LIST } });
    await wait(200);
    expect(reads).toEqual([]);
    await wait(100);
    expect(reads).toEqual([LIST]);

    const reading = document.querySelector(".pa-db-list-read")!;
    expect(reading.querySelector(".pa-db-list-counts")?.textContent).toBe(
      "56 of 60 main-deck cards found3 of 3 sideboard cards found",
    );
    expect(screen.getByText("No Card Found · 1 line")).toBeTruthy();
    expect(reading.textContent).toContain("4 Goblin Guid: no card by this name");
    expect(reading.textContent).toContain("Left as it is, these 4 cards stay out of the deck.");
    expect(screen.getByText("Swapped for a Printing with a Picture · 1 line")).toBeTruthy();
    expect(
      screen.getByText(
        "Lightning Bolt (ASTX) 76s has no picture: using Lightning Bolt (PLST) CLB-187",
      ),
    ).toBeTruthy();
    expect(screen.getByText("Maybeboard: 2 lines not read")).toBeTruthy();
    expect(screen.getByText("Every other line found its printing.")).toBeTruthy();
    // Each line is marked on its own row in the box.
    expect(markedRows("red")).toEqual(["4 Goblin Guid"]);
    expect(markedRows("gold")).toEqual(["4 Lightning Bolt (ASTX) 76s"]);
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Make the Deck" }).disabled).toBe(
      false,
    );

    // The typo fixed: read again, the count changes, the red mark goes.
    await paste(LIST.replace("Goblin Guid", "Goblin Guide (ZEN) 126"));
    expect(reading.querySelector(".pa-db-list-counts")?.textContent).toBe(
      "60 of 60 main-deck cards found3 of 3 sideboard cards found",
    );
    expect(screen.queryByText("No Card Found · 1 line")).toBeNull();
    expect(markedRows("red")).toEqual([]);
  });

  it("makes a new deck with the name typed and the lines read, then hands it to the page", async () => {
    const made = vi.fn();
    render(<BuilderFromList onMade={made} onClose={() => {}} />);
    await paste(LIST);
    fireEvent.change(screen.getByLabelText("Deck Name"), { target: { value: "Rakdos Goblins" } });
    fireEvent.click(screen.getByRole("button", { name: "Make the Deck" }));
    await settle();
    expect(
      calls
        .filter((c) => c.method !== "POST" || c.url !== "/api/cards/lines")
        .map((c) => `${c.method} ${c.url}`),
    ).toEqual([
      "POST /api/working-decks",
      "PUT /api/working-decks/w9/name",
      "PUT /api/working-decks/w9/lines",
    ]);
    expect(calls[2]!.body).toEqual({ displayName: "Rakdos Goblins" });
    const saved = calls[3]!.body as { revision: number; lines: { cardName: string }[] };
    expect(saved.revision).toBe(0);
    // Goblin Guid named nothing, so its line is left out; 17 lines found.
    expect(saved.lines.map((l) => l.cardName)).not.toContain("Goblin Guid");
    expect(saved.lines).toHaveLength(17);
    expect(made).toHaveBeenCalledWith("w9");
  });

  it("says a taken name in the window and leaves no deck behind", async () => {
    renameAnswer = () =>
      json(
        { detail: "You already have a deck called Pasted Deck.", suggestion: "Pasted Deck 2" },
        409,
      );
    const made = vi.fn();
    render(<BuilderFromList onMade={made} onClose={() => {}} />);
    await paste(LIST);
    fireEvent.click(screen.getByRole("button", { name: "Make the Deck" }));
    await settle();
    expect(
      screen.getByText('You already have a deck called Pasted Deck. Try "Pasted Deck 2".'),
    ).toBeTruthy();
    expect(calls.at(-1)).toMatchObject({ method: "DELETE", url: "/api/working-decks/w9" });
    expect(made).not.toHaveBeenCalled();
  });

  it("reads an uploaded .txt file at once, and a file dropped on the box the same way", async () => {
    render(<BuilderFromList onMade={() => {}} onClose={() => {}} />);
    const file = new File(
      [new Uint8Array([0xef, 0xbb, 0xbf, ...encode(LIST)])],
      "Rakdos Goblins.txt",
      {
        type: "text/plain",
      },
    );
    const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
    fireEvent.change(input, { target: { files: [file] } });
    await settle();
    await wait(0);
    expect((box() as HTMLInputElement).value).toBe(LIST);
    expect(reads).toEqual([LIST]);

    const area = document.querySelector(".pa-db-list-box")!;
    const dropped = new File([encode("// Two Bolts\n2 Mountain (FDN) 279\n")], "two.txt");
    fireEvent.dragOver(area, { dataTransfer: { types: ["Files"], files: [dropped] } });
    expect(screen.getByText("Drop the .txt file here")).toBeTruthy();
    fireEvent.drop(area, { dataTransfer: { types: ["Files"], files: [dropped] } });
    await settle();
    await wait(0);
    expect((box() as HTMLInputElement).value).toBe("// Two Bolts\n2 Mountain (FDN) 279\n");
    expect(screen.queryByText("Drop the .txt file here")).toBeNull();

    const picture = new File([new Uint8Array([1, 2, 3])], "deck.png", { type: "image/png" });
    fireEvent.drop(area, { dataTransfer: { types: ["Files"], files: [picture] } });
    await settle();
    expect(screen.getByText("That isn't a .txt decklist.")).toBeTruthy();
    expect((box() as HTMLInputElement).value).toBe("// Two Bolts\n2 Mountain (FDN) 279\n");

    const huge = new File([new Uint8Array(1_000_001).fill(65)], "huge.txt", { type: "text/plain" });
    fireEvent.drop(area, { dataTransfer: { types: ["Files"], files: [huge] } });
    await settle();
    expect(
      screen.getByText("That file is too big for a deck list. The most is 1 MB."),
    ).toBeTruthy();
    expect((box() as HTMLInputElement).value).toBe("// Two Bolts\n2 Mountain (FDN) 279\n");
  });

  it("takes the name from a // Name first line until Pat types one", async () => {
    render(<BuilderFromList onMade={() => {}} onClose={() => {}} />);
    const named = vi.mocked(fetch);
    named.mockImplementationOnce(() => json({ ...readOf(LIST), name: "Rakdos Goblins" }));
    await paste(`// Rakdos Goblins\n${LIST}`);
    const name = screen.getByLabelText<HTMLInputElement>("Deck Name");
    expect(name.value).toBe("Rakdos Goblins");

    fireEvent.change(name, { target: { value: "Pat's Goblins" } });
    named.mockImplementationOnce(() => json({ ...readOf(LIST), name: "Jund Goblins" }));
    await paste(`// Jund Goblins\n${LIST}`);
    expect(name.value).toBe("Pat's Goblins");
  });

  const makeButton = () =>
    [...document.querySelectorAll<HTMLButtonElement>(".pa-db-list-foot button")].at(-1)!;

  it("makes the deck only from the text on show", async () => {
    render(<BuilderFromList onMade={() => {}} onClose={() => {}} />);
    await paste("4 Goblin Guide (ZEN) 126");
    expect(makeButton().disabled).toBe(false);
    fireEvent.change(box(), { target: { value: "4 Goblin Guide (ZEN) 126\n4 Mogg Fanatic" } });
    // What was read before still shows, but it is not the list any more.
    expect(makeButton().disabled).toBe(true);
    await wait(300);
    expect(makeButton().disabled).toBe(false);
  });

  it("cannot be closed while it makes the deck", async () => {
    const closed = vi.fn();
    let answer = () => {};
    const named = new Promise<void>((done) => (answer = done));
    renameAnswer = () => named.then(() => json({ displayName: "Pasted Deck" }));
    render(<BuilderFromList onMade={() => {}} onClose={closed} />);
    await paste("4 Goblin Guide (ZEN) 126");
    fireEvent.click(makeButton());
    await settle();
    fireEvent.keyDown(document.body, { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(closed).not.toHaveBeenCalled();
    answer();
    await settle();
  });

  it("a deck whose format could not be kept is not made", async () => {
    const made = vi.fn();
    render(<BuilderFromList onMade={made} onClose={() => {}} />);
    await paste("4 Goblin Guide (ZEN) 126\nFormat: Modern");
    fireEvent.click(makeButton());
    await settle();
    expect(made).not.toHaveBeenCalled();
    expect(screen.getByText("The deck could not be made just now. Try again.")).toBeTruthy();
    expect(calls.at(-1)).toMatchObject({ method: "DELETE", url: "/api/working-decks/w9" });
  });
});
