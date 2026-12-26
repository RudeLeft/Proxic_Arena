// Decklists in and out -- spec 0278 (Phase 13 step 8, Decision 154, Canvas 80).
//
// UI-free. The list is read on the server (POST /api/cards/lines, the one
// reader, ported from the Windows app's mtgdb/deck/io.py deck_from_text); a
// file's text is decoded here as its read_deck_text does; the download is
// written here in the one style the deck sites, MTG Arena and the Windows app
// all read: "4 Goblin Guide (ZEN) 126" under Deck and Sideboard headings.

import { apiFetch } from "./auth";
import { analyzeDeck } from "./deckStats";
import type { CardDetails, DeckFormat, WorkingLine } from "./workingDecks";

export interface FoundPrinting {
  id: string;
  name: string;
  set: string;
  number: string;
  lang: string;
  released: string | null;
  hasPicture: boolean;
}

/** A line that named a card; [line] is its place in the list, from 0. */
export interface ListLine {
  line: number;
  quantity: number;
  board: "main" | "side";
  printing: FoundPrinting;
  /** The printing the line named had no picture: that one ([printing] is the swap). */
  swappedFrom?: FoundPrinting | null;
}

/** A line that named no card, as it was typed. */
export interface MissingLine {
  line: number;
  text: string;
  quantity: number;
  board: "main" | "side";
}

/** A section not read (Maybeboard and the like). */
export interface SkippedSection {
  line: number;
  heading: string;
  lines: number;
}

export interface ReadList {
  /** From a "// Name" first line. */
  name: string | null;
  /** Spec 0292 -- from "// Name (modern)". */
  format: DeckFormat | null;
  lines: ListLine[];
  notFound: MissingLine[];
  skipped: SkippedSection[];
}

export type ReadOutcome =
  { kind: "read"; list: ReadList } | { kind: "too-long"; message: string } | { kind: "failed" };

/** The deck's name when the list does not give one. */
export const PASTED_DECK = "Pasted Deck";

export async function readList(text: string, fetchFn: typeof fetch = fetch): Promise<ReadOutcome> {
  try {
    const response = await apiFetch(
      "/api/cards/lines",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      },
      fetchFn,
    );
    const answer = (await response.json().catch(() => null)) as
      (ReadList & { detail?: string }) | null;
    if (response.status === 413)
      return {
        kind: "too-long",
        message: answer?.detail ?? "That list is too long to read at once.",
      };
    return response.ok && answer ? { kind: "read", list: answer } : { kind: "failed" };
  } catch {
    return { kind: "failed" };
  }
}

/** "Lightning Bolt (PLST) CLB-187". */
export const printingName = (p: FoundPrinting) => `${p.name} (${p.set.toUpperCase()}) ${p.number}`;

/** The cards found and asked for, in the main deck and the sideboard. */
export function counts(list: ReadList) {
  const sum = (items: { quantity: number; board: string }[], board: string) =>
    items.filter((i) => i.board === board).reduce((n, i) => n + i.quantity, 0);
  const main = sum(list.lines, "main");
  const side = sum(list.lines, "side");
  return {
    main,
    mainAsked: main + sum(list.notFound, "main"),
    side,
    sideAsked: side + sum(list.notFound, "side"),
  };
}

/** The new deck's lines: each printing once per part of the deck, its copies added up. */
export function deckLines(list: ReadList): WorkingLine[] {
  const made = new Map<string, WorkingLine>();
  for (const l of list.lines) {
    const line: WorkingLine = {
      quantity: l.quantity,
      cardName: l.printing.name,
      setCode: l.printing.set.toUpperCase(),
      collectorNumber: l.printing.number,
      sideboard: l.board === "side",
    };
    const key = [line.cardName, line.setCode, line.collectorNumber, l.board].join("|");
    const had = made.get(key);
    if (had) had.quantity += line.quantity;
    else made.set(key, line);
  }
  return [...made.values()];
}

const startsWith = (bytes: Uint8Array, ...mark: number[]) => mark.every((b, i) => bytes[i] === b);

/**
 * A decklist file's text (Windows read_deck_text): a byte-order mark says
 * UTF-8 or UTF-16; without one, UTF-8, else Windows-1252, which reads any
 * byte. A mark left over (a file marked twice) is removed too.
 */
export function listFileText(bytes: Uint8Array): string {
  let text: string;
  if (startsWith(bytes, 0xef, 0xbb, 0xbf)) text = new TextDecoder("utf-8").decode(bytes);
  else if (startsWith(bytes, 0xff, 0xfe)) text = new TextDecoder("utf-16le").decode(bytes);
  else if (startsWith(bytes, 0xfe, 0xff)) text = new TextDecoder("utf-16be").decode(bytes);
  else {
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      text = new TextDecoder("windows-1252").decode(bytes);
    }
  }
  return text.replace(/^\uFEFF+/, "");
}

/** A .txt file by its name or kind. */
export const isTextFile = (file: File) =>
  file.name.toLowerCase().endsWith(".txt") || file.type === "text/plain";

/** One deck line as written: "4 Goblin Guide (ZEN) 126". */
function written(line: WorkingLine): string {
  const set = line.setCode ? ` (${line.setCode.toUpperCase()})` : "";
  const number = line.setCode && line.collectorNumber ? ` ${line.collectorNumber}` : "";
  return `${line.quantity} ${line.cardName}${set}${number}`;
}

/** Where a line goes: the sideboard, a side deck by its card's type, else the deck. */
export interface PlacedLine {
  line: WorkingLine;
  /** ATTRACTIONS or CONTRAPTIONS for a side deck's card. */
  section: string | null;
}

/**
 * The downloaded file (Decision 154 Q4 A): a "// Name" line, with the deck's
 * format in brackets as the Windows app wrote it (spec 0292), then Deck and
 * each line's printing, then Sideboard, Attractions and Contraptions when the
 * deck has them. Cards brought with the deck are not lines, so not written.
 */
export function deckToText(name: string, format: string | null, lines: PlacedLine[]): string {
  const parts: [string, PlacedLine[]][] = [
    ["Deck", lines.filter((l) => !l.line.sideboard && !l.section)],
    ["Sideboard", lines.filter((l) => l.line.sideboard)],
    ["Attractions", lines.filter((l) => !l.line.sideboard && l.section === "ATTRACTIONS")],
    ["Contraptions", lines.filter((l) => !l.line.sideboard && l.section === "CONTRAPTIONS")],
  ];
  const out = [`// ${name}${format ? ` (${format})` : ""}`];
  for (const [heading, part] of parts)
    if (heading === "Deck" || part.length > 0)
      out.push("", heading, ...part.map((l) => written(l.line)));
  return out.join("\r\n") + "\r\n";
}

const textOf = (value: unknown) => (typeof value === "string" ? value : "");
const listOf = (joined: unknown) => textOf(joined).split(",").filter(Boolean);

/**
 * Spec 0287 (Decision 164 Q5 A) -- the .json download, for other programs:
 * the Windows app's Export JSON (mtgdb/ui/deck_files.py), name for name. Each
 * card is its printing's facts, then everything the card list keeps of it.
 */
export function deckToJson(
  name: string,
  format: string | null,
  lines: WorkingLine[],
  cards: (CardDetails | null)[],
): string {
  const entry = (line: WorkingLine, card: CardDetails | null) => ({
    quantity: line.quantity,
    board: line.sideboard ? "side" : "main",
    name: card?.name ?? line.cardName,
    mana_cost: card?.mana_cost ?? null,
    mana_value: card?.cmc ?? null,
    power: card?.power ?? null,
    toughness: card?.toughness ?? null,
    type_line: card?.type_line ?? null,
    rules_text: card?.oracle_text ?? null,
    abilities: card?.keywords ?? [],
    colors: listOf(card?.colors),
    color_identity: listOf(card?.color_identity),
    legalities: card?.legalities ?? {},
    rarity: card?.rarity ?? null,
    set_code: card?.set_code ?? line.setCode ?? null,
    set_name: card?.set_name ?? null,
    collector_number: card?.collector_number ?? line.collectorNumber ?? null,
    released_at: card?.released_at ?? null,
    layout: card?.layout ?? null,
    language: card?.lang ?? null,
    oracle_id: card?.oracle_id ?? null,
    scryfall_id: card?.id ?? null,
    card,
  });
  const all = lines.map((line, i) => ({ line, card: cards[i] ?? null }));
  const main = all.filter((l) => !l.line.sideboard);
  const side = all.filter((l) => l.line.sideboard);
  const total = (part: typeof all) => part.reduce((n, l) => n + l.line.quantity, 0);
  const deck = {
    deck_name: name,
    format,
    summary: {
      mainboard_cards: total(main),
      sideboard_cards: total(side),
      mainboard_unique_cards: main.length,
      sideboard_unique_cards: side.length,
    },
    stats: analyzeDeck(
      main.map(({ line, card }) => ({
        name: line.cardName,
        quantity: line.quantity,
        typeLine: textOf(card?.type_line),
        manaCost: textOf(card?.mana_cost),
        cmc: Number(card?.cmc ?? 0),
        identity: listOf(card?.color_identity),
        produced: listOf(card?.produced_mana),
      })),
    ),
    mainboard: main.map((l) => entry(l.line, l.card)),
    sideboard: side.map((l) => entry(l.line, l.card)),
  };
  return JSON.stringify(deck, null, 2) + "\n";
}

/** "Rakdos Goblins.txt", with the characters Windows refuses in a file name replaced (as the Windows app does). */
export function fileNameOf(name: string, kind = "txt"): string {
  const safe = name
    // eslint-disable-next-line no-control-regex
    .replace(/[<>:"/\\|?*\x00-\x1f]+/g, "_")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[. ]+$/, "");
  return `${safe || "Deck"}.${kind}`;
}

/** Save [text] as the file [name], as the browser saves a download. */
export function download(name: string, text: string) {
  const type = name.endsWith(".json") ? "application/json" : "text/plain;charset=utf-8";
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
