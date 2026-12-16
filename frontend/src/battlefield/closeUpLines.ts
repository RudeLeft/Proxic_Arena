// Spec 0187 (Phase 12 Standard 6 item 6, Decision 50 D5, Decision 49 D7/D8)
// -- what the close-up says, one item per line, read from the board as the
// game sent it (never inferred, UI-005): the power and toughness, line by
// line with a total; printed and given abilities; counters; each attached
// card and the pair; the sigils on the card; the owner. Pure: the close-up
// (CloseUpSections) draws these, and fixes0187 tests them.

import type { GivenBy, Snapshot, SnapshotCard } from "../match";
import { counterWords } from "./Board";
import { partnerName } from "./fromSnapshot";
import {
  type CardMark,
  type ColumnFacts,
  columnSigils,
  keywordCounter,
  stripSigils,
} from "./marks";
import { HASTE_MARK } from "./SigilParts";
import { stateCards } from "./stateCards";
import { capital, someWords } from "../words";

/** One line of the "Power and toughness" table. */
export interface PtRow {
  label: string;
  value: string;
  /** The total, the damage (orange) and what is left after it are drawn apart. */
  kind?: "total" | "damage" | "left";
}

/** "+2/+0", "−1/−1": a change, signed, with a true minus. */
export function signed(p: number, t: number): string {
  const one = (n: number) => (n < 0 ? `−${-n}` : `+${n}`);
  return `${one(p)}/${one(t)}`;
}

/** A card as this viewer may know it: a face-down one is "a face-down card". */
function shownName(card: { name: string; faceDown: boolean; known: boolean } | undefined): string {
  return card && !(card.faceDown && !card.known) ? card.name : "a face-down card";
}

/** The counters' line label: "Two +1/+1 counters" when there is one kind that counts, else "Counters". */
function countersLabel(card: SnapshotCard): string {
  const kinds = card.counters.filter((c) => /^[PM]\d+[PM]\d+$/.test(c.name));
  if (kinds.length !== 1) return "Counters";
  return capital(counterWords({ counters: kinds })[0]!);
}

/**
 * Decision 50 D5 -- the "Power and toughness" table: what it was printed
 * (or set to), one line per source, then the total; if damaged, an orange
 * damage line and the toughness left. A part the game did not name is
 * "Other effects" (what makes the table add up), never a guess. Null for a
 * card with no power and toughness.
 */
export function ptRows(card: SnapshotCard, board: Pick<Snapshot, "battlefield">): PtRow[] | null {
  if (card.power === null || card.toughness === null) return null;
  const parts = card.pt ?? {};
  const rows: PtRow[] = [];
  const set = parts.set;
  const baseP = card.basePower ?? card.power;
  const baseT = card.baseToughness ?? card.toughness;
  let sumP = set?.power ?? baseP;
  let sumT = set?.toughness ?? baseT;
  if (set?.power === undefined || set?.toughness === undefined)
    rows.push({ label: "Printed", value: `${baseP}/${baseT}` });
  if (set) {
    const by = set.own ? "its own ability" : (set.from ?? "an effect");
    rows.push({ label: `Set by ${by}`, value: `${set.power ?? baseP}/${set.toughness ?? baseT}` });
  }
  const add = (label: string, p: number, t: number) => {
    if (p === 0 && t === 0) return;
    rows.push({ label, value: signed(p, t) });
    sumP += p;
    sumT += t;
  };
  if (parts.counters) add(countersLabel(card), parts.counters[0], parts.counters[1]);
  if (parts.own) add("Its own ability", parts.own[0], parts.own[1]);
  for (const g of card.givenBy ?? []) {
    const giver = board.battlefield.find((c) => c.id === g.id);
    const name = g.name ?? shownName(giver);
    const label = g.id === card.pairedWith ? `Paired with ${name}` : capital(name);
    add(label, g.power ?? 0, g.toughness ?? 0);
  }
  for (const pump of parts.pumps ?? []) {
    const who = pump.from ? capital(pump.from) : "An effect";
    add(pump.until ? `${who}, ${pump.until}` : who, pump.power ?? 0, pump.toughness ?? 0);
  }
  if (parts.switched) {
    rows.push({ label: "Power and toughness switched", value: "" });
  } else {
    add("Other effects", card.power - sumP, card.toughness - sumT);
  }
  rows.push({ label: "Total", value: `${card.power}/${card.toughness}`, kind: "total" });
  if (card.damage > 0) {
    rows.push({ label: "Damage (removed at cleanup)", value: `−${card.damage}`, kind: "damage" });
    rows.push({
      label: "Toughness left",
      value: String(card.toughness - card.damage),
      kind: "left",
    });
  }
  return rows;
}

/** The plural of a card type a protection names: "Protection from creature" -> "creatures". */
const TYPES =
  /^(Protection from )(creature|artifact|enchantment|planeswalker|instant|sorcery|land|battle)$/i;

/**
 * Standard 6 item 10 (Gate 7 P-05) -- an ability's words as a player reads
 * them: Forge titles a protection from a card type in the singular
 * ("Protection from creature"); it is "Protection from creatures".
 */
export function abilityWords(title: string): string {
  const m = TYPES.exec(title.trim());
  if (!m) return title.trim();
  const type = m[2]!.toLowerCase();
  return `${m[1]}${type === "sorcery" ? "sorceries" : `${type}s`}`;
}

const same = (a: string, b: string) => a.toLowerCase().trim() === b.toLowerCase().trim();

/** The keywords it prints (has now, not given), as words. */
export function printedAbilities(card: Pick<SnapshotCard, "keywords" | "gained">): string[] {
  return card.keywords
    .filter((k) => !(card.gained ?? []).some((g) => same(g, k)))
    .map(abilityWords);
}

/** A given ability and where it came from: "Trample", "from Rancor, while attached". */
export interface GivenLine {
  words: string;
  from: string;
}

/** "Rancor", "Rancor and Goblin King", "A, B and C". */
function andList(parts: readonly string[]): string {
  if (parts.length <= 1) return parts[0] ?? "";
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]!}`;
}

/** Where a giving card's ability lasts: "while attached", "while paired", or nothing known. */
function givenWhile(g: GivenBy, card: Pick<SnapshotCard, "pairedWith">): string {
  if (g.attached) return ", while attached";
  if (g.id === card.pairedWith) return ", while paired";
  return "";
}

/**
 * Decision 50 D3/D5 -- each given ability with its source and how long, as
 * the game recorded them: a keyword counter's; each card's that gives it
 * (givenBy); a resolved effect's (pt.pumps: "from Seasoned Dungeoneer's
 * trigger, until end of turn"); otherwise "from an effect".
 */
export function givenAbilities(
  card: Pick<SnapshotCard, "gained" | "counters" | "givenBy" | "pt" | "pairedWith">,
  board: Pick<Snapshot, "battlefield">,
): GivenLine[] {
  return (card.gained ?? []).map((title) => {
    const words = abilityWords(title);
    const counter = card.counters.find(
      (c) => keywordCounter(c.name) === title.toLowerCase().trim(),
    );
    if (counter)
      return {
        words,
        from: `from ${counter.count > 1 ? someWords(counter.count, `${title.toLowerCase().trim()} counter`) : `a ${title.toLowerCase().trim()} counter`}`,
      };
    const sources: string[] = [];
    for (const g of card.givenBy ?? []) {
      if (!(g.keywords ?? []).some((k) => same(k, title))) continue;
      const name = g.name ?? shownName(board.battlefield.find((c) => c.id === g.id));
      sources.push(`${name}${givenWhile(g, card)}`);
    }
    for (const pump of card.pt?.pumps ?? []) {
      if (!(pump.keywords ?? []).some((k) => same(k, title))) continue;
      const who = pump.from ?? "an effect";
      sources.push(pump.until ? `${who}, ${pump.until}` : who);
    }
    return { words, from: `from ${sources.length ? andList(sources) : "an effect"}` };
  });
}

/** Spec 0187 -- its counters, one line each, with the rewritten source sentence. */
const COLOUR_WORDS = new Set(["white", "blue", "black", "red", "green"]);
/** A changed word as the card says it: colour words in lower case, land types as they are. */
const said = (word: string) => (COLOUR_WORDS.has(word.toLowerCase()) ? word.toLowerCase() : word);

/**
 * Spec 0213 (Decision 87, Canvas 36 Q4 3 A) -- the close-up's "Changed"
 * lines: for each word a text change replaced, the ability that now says it
 * ("Protection from green (was white)"), else the word itself; then the card
 * that did it and how long, when the game named them ("From Mind Bend, for
 * the rest of the game."). Read from the game's own current words (the
 * card's keywords now, UI-005), never its printed text.
 */
export function changedLines(card: Pick<SnapshotCard, "keywords" | "states">): string[] {
  const changed = card.states?.changed;
  if (!changed) return [];
  const long =
    changed.how === "game"
      ? "for the rest of the game"
      : changed.how === "eot"
        ? "until end of turn"
        : changed.how === "while"
          ? "while its source stays"
          : null;
  const source = changed.from ? ` From ${changed.from}${long ? `, ${long}` : ""}.` : "";
  return changed.words.map(({ was, now }) => {
    const word = new RegExp(`\\b${now.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
    const abilities = card.keywords.filter((k) => word.test(k)).map(abilityWords);
    const what =
      abilities.length > 0
        ? `${abilities.join(", ")} (was ${said(was)})`
        : `${capital(said(now))} (was ${said(was)}) in its text`;
    return `${what}.${source}`;
  });
}

export function counterLines(card: SnapshotCard): string[] {
  return counterWords(card).map(capital);
}

/** One attached card, the card it is attached to, or its partner: a line with a small picture. */
export interface LinkLine {
  key: string;
  /** "Rancor", "Attached to Grizzly Bears", "Paired with Wolfir Silverheart". */
  name: string;
  art: string | null;
  /** What it gives this card: "+2/+0 and trample"; empty when the game named nothing. */
  gives: string;
}

/** What a giving card gives, from its givenBy entry: "+2/+0 and trample". */
function givesWords(g: GivenBy | undefined): string {
  if (!g) return "";
  const parts: string[] = [];
  if (g.power || g.toughness) parts.push(signed(g.power ?? 0, g.toughness ?? 0));
  for (const k of g.keywords ?? []) parts.push(abilityWords(k).toLowerCase());
  return andList(parts);
}

/**
 * Decision 50 D5 -- each attached card on its own line, with its picture and
 * what it gives; the card this one is attached to; the pair.
 */
export function linkLines(
  card: SnapshotCard,
  board: Pick<Snapshot, "battlefield" | "players">,
): { attached: LinkLine[]; on: LinkLine | null; paired: LinkLine | null } {
  const given = (id: string) => (card.givenBy ?? []).find((g) => g.id === id);
  const pic = (c: SnapshotCard) => (c.faceDown && !c.known ? null : c.art);
  const attached = board.battlefield
    .filter((c) => c.attachedTo === card.id)
    .map((c) => ({
      key: c.id,
      name: capital(shownName(c)),
      art: pic(c),
      gives: givesWords(given(c.id)),
    }));
  const host = card.attachedTo
    ? board.battlefield.find((c) => c.id === card.attachedTo)
    : undefined;
  const player =
    typeof card.attachedToPlayer === "number"
      ? board.players.find((p) => p.seat === card.attachedToPlayer)
      : undefined;
  const on: LinkLine | null = host
    ? { key: host.id, name: `Attached to ${shownName(host)}`, art: pic(host), gives: "" }
    : player
      ? { key: `player:${player.seat}`, name: `Attached to ${player.name}`, art: null, gives: "" }
      : null;
  const partner = card.pairedWith
    ? board.battlefield.find((c) => c.id === card.pairedWith)
    : undefined;
  const pairGives = partner ? givesWords(given(partner.id)) : "";
  const paired: LinkLine | null = partner
    ? {
        key: partner.id,
        name: `Paired with ${partnerName(partner)}`,
        art: pic(partner),
        gives: pairGives ? `${pairGives} while paired` : "",
      }
    : null;
  return { attached, on, paired };
}

/**
 * Decision 49 D7 (Reading 1) -- the mark key: every sigil on the card, in the
 * column's order, then haste and the middle strip, as the board draws them.
 * Spec 0196: the game's states too (spec 0186's state sigils: a chosen
 * colour, type or name, goaded, borrowed...), with who is who for their
 * words, as the board's column has them; [mySeat] is the viewer ("you").
 */
export function cardSigils(
  card: SnapshotCard,
  board: Pick<Snapshot, "battlefield" | "exile"> & Partial<Pick<Snapshot, "players">>,
  mySeat?: number,
): CardMark[] {
  const partner = card.pairedWith
    ? board.battlefield.find((c) => c.id === card.pairedWith)
    : undefined;
  const prepared = card.prepared ? board.exile.find((c) => c.id === card.prepared) : undefined;
  const facts: ColumnFacts = {
    keywords: card.keywords,
    gained: card.gained,
    unblockable: card.unblockable,
    lostAbilities: card.lostAbilities,
    faceDown: card.faceDown,
    known: card.known,
    pairedWith: card.pairedWith,
    pairedName: partner ? partnerName(partner) : undefined,
    givenBy: card.givenBy,
    counters: card.counters,
    ringBearer: card.ringBearer,
    copy: card.copy,
    phasedOut: card.phasedOut,
    shields: card.shields,
    indestructible: card.indestructible,
    preventNext: card.preventNext,
    prepared: card.prepared ? { name: prepared?.name ?? "a spell" } : undefined,
    sector: card.sector,
    sprocket: card.sprocket,
    states: card.states,
    statePeople: card.states
      ? {
          viewer: mySeat ?? -1,
          owner: card.owner ?? card.seat,
          controller: card.seat,
          names: Object.fromEntries((board.players ?? []).map((p) => [p.seat, p.name])),
          // Spec 0213 -- the attackers it must block, by name.
          ...(stateCards(card, board.battlefield)
            ? { cards: stateCards(card, board.battlefield) }
            : {}),
        }
      : undefined,
  };
  const out = columnSigils(facts);
  if (card.hasty) out.push(HASTE_MARK);
  return [...out, ...stripSigils(card)];
}

/** Decision 49 D8 -- whose it is: "Owned by Pat, controlled by you", "Yours", "Pat's". */
export function ownerLine(
  card: Pick<SnapshotCard, "seat" | "owner">,
  board: Pick<Snapshot, "players">,
  mySeat: number,
): string {
  const who = (seat: number) =>
    seat === mySeat
      ? "you"
      : (board.players.find((p) => p.seat === seat)?.name ?? "another player");
  const owner = card.owner ?? card.seat;
  if (owner === card.seat) return owner === mySeat ? "Yours" : `${who(owner)}'s`;
  return `Owned by ${who(owner)}, controlled by ${who(card.seat)}`;
}
