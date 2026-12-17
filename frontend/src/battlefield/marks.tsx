// Spec 0178 (Phase 12 Standard 6 step 1; Decisions 49-52) -- which sigils a
// card on the battlefield wears, read from what the game sent (ARCH-002,
// UI-005): its keywords NOW (printed or given alike, after every effect:
// Humility takes them away, an Aura gives one), a given "can't be blocked",
// lost abilities, its soulbond partner, and the worker's state fields --
// never its printed text or its name. The pictures, rims and order are
// sigils.tsx's (the approved sheet).
//
//   - Every combat ability and every can't / must state shows all the time
//     (Decision 49 D1): the 31 glance kinds the game sends as keywords, so a
//     printed deathtouch is there while attackers are chosen (spec 0101 item
//     3's "in combat only" and spec 0085's "given ones only" are replaced).
//   - Haste is not in the column: it stands where the zZz would be, on the
//     turn it matters only (CardBadges' HasteSigil, from the worker's `hasty`).
//   - Abilities that matter at one moment (prowess, exalted, the 37 summary
//     kinds) share the one "more abilities" sigil with their number.
//   - Indestructible, shields, prevention, phasing, the Ring, a copy, a
//     prepared spell, a sector and a sprocket are sigils too
//     (`columnSigils`), from their own fields, as before.
//
// Spec 0085's motion is kept: `cardMarks` are the sigils that rise off the
// card and drop into their place as they arrive, and shrink away as they end
// (the Board compares them by `key` from one board to the next).

import type { ReactNode } from "react";
import {
  isSummaryKeyword,
  sectorLetter,
  sigilRank,
  SigilPicture,
  SIGILS,
  type Holds,
  type SigilId,
} from "./sigils";
import { capital, capitalNumber, someWords } from "../words";
import type { GivenBy } from "../match";
import { stateMarks, type CardStates, type StatePeople } from "./states";

/** One sigil on a card: its key (stable across boards), its kind, and what pointing at it says. */
export interface CardMark {
  key: string;
  /** Its kind (picture, rim, group, place in the order). */
  sigil: SigilId;
  /** Its title in the pointing note ("Protection from red", "Ward {2}"). */
  words: string;
  /** The note's one line under the title. */
  meaning: string;
  /** Protection's or hexproof's colours (W U B R G), or none for "from creatures" and the like. */
  colours?: readonly string[];
  /**
   * Spec 0220 (Decision 95 S1 A) -- what a protection or hexproof sigil names
   * when it is not a colour: a claw for creatures, a gear for artifacts, a
   * star for everything. None for anything else (its note names it).
   */
  holds?: Holds;
  /** A number drawn on the sigil: the "more abilities" count, a sprocket. */
  n?: number;
  /**
   * Spec 0197 -- a name inside [words] that is the other player's, drawn in
   * their words' colour (`theirsText`) in the note and the close-up.
   */
  theirs?: string;
  /** A sector's Greek letter, drawn in place of a picture. */
  letter?: string;
  /** Spec 0101 item 3's in-place pop; no sigil sets it since spec 0178 (they show all the time). */
  combat?: boolean;
  /**
   * Spec 0182 (Decision 50 D3) -- given, not printed: the plain "+" corner.
   * [by]: the cards the game named as giving it (pointing lights each: its
   * tab, or the card itself); [line]: where it came from, in the note.
   */
  given?: { by: readonly string[]; line: string } | undefined;
  /**
   * Spec 0182 (Standard 6 item 10) -- the keyword counter that gives it
   * (its name as sent, "Flying"): shown once, on this sigil, not as a badge
   * as well.
   */
  kwCounter?: string | undefined;
}

/**
 * Spec 0182 (Standard 6 item 10; rule 122.1b) -- the keyword counters, by
 * their keyword (lower case): a counter of one of these kinds is the keyword
 * it gives, so it shows once, on that keyword's sigil.
 */
export const KEYWORD_COUNTERS: readonly string[] = [
  "flying",
  "first strike",
  "double strike",
  "deathtouch",
  "decayed",
  "exalted",
  "haste",
  "hexproof",
  "indestructible",
  "lifelink",
  "menace",
  "reach",
  "shadow",
  "trample",
  "vigilance",
];

/** A counter's kind as a keyword counter's keyword ("FIRST_STRIKE", "First Strike": "first strike"), or null. */
export function keywordCounter(name: string): string | null {
  const k = name.replaceAll("_", " ").toLowerCase().trim();
  if (KEYWORD_COUNTERS.includes(k)) return k;
  // "Hexproof:Card.Black" and "Trample:Planeswalker" are kinds of their keyword.
  const head = k.split(":")[0]!.trim();
  return k.includes(":") && (head === "hexproof" || head === "trample") ? k : null;
}

/** The keyword titles (Forge's, lower case) that are a sigil of their own. */
const KEYWORD_SIGIL: readonly [match: (t: string) => boolean, id: SigilId][] = [
  [(t) => t === "hexproof" || t.startsWith("hexproof from"), "hexproof"],
  [(t) => t === "shroud", "shroud"],
  [(t) => t.startsWith("protection from"), "protection"],
  [(t) => t === "ward" || /^ward[\s:\u2014-]/.test(t), "ward"],
  [(t) => t === "umbra armor" || t === "totem armor", "umbra"],
  [(t) => t === "absorb" || t.startsWith("absorb "), "absorb"],
  [(t) => t === "decayed", "decayed"],
  [(t) => t === "flying", "flying"],
  [(t) => t === "menace", "menace"],
  [(t) => t === "fear", "fear"],
  [(t) => t === "intimidate", "intimidate"],
  [(t) => t === "shadow", "shadow"],
  [(t) => t === "horsemanship", "horsemanship"],
  [(t) => t === "skulk", "skulk"],
  [(t) => t === "mountainwalk", "mountainwalk"],
  [(t) => t === "forestwalk", "forestwalk"],
  [(t) => t === "islandwalk", "islandwalk"],
  [(t) => t === "swampwalk", "swampwalk"],
  [(t) => t === "plainswalk", "plainswalk"],
  // Any other landwalk ("Nonbasic landwalk", "Snow swampwalk", "Desertwalk"):
  // the land with the walking arrow; its note names the land.
  [(t) => t.endsWith("walk"), "mountainwalk"],
  [(t) => t === "first strike", "firststrike"],
  [(t) => t === "double strike", "doublestrike"],
  [(t) => t === "deathtouch", "deathtouch"],
  [(t) => t === "trample" || t.startsWith("trample "), "trample"],
  [(t) => t === "lifelink", "lifelink"],
  [(t) => t === "infect", "infect"],
  [(t) => t === "wither", "wither"],
  [(t) => t === "toxic" || t.startsWith("toxic "), "toxic"],
  [(t) => t === "vigilance", "vigilance"],
  [(t) => t === "reach", "reach"],
  [(t) => t === "defender", "defender"],
  [(t) => t === "banding", "banding"],
  [(t) => t.startsWith("bands with other"), "bandswith"],
  [(t) => t === "flanking", "flanking"],
];

/** The sigil a keyword title is, or null (haste, the summary kinds and the rest are not). */
export function keywordSigil(title: string): SigilId | null {
  const t = title.toLowerCase().trim();
  for (const [match, id] of KEYWORD_SIGIL) if (match(t)) return id;
  return null;
}

/** The kinds whose title carries what tells one from another (a colour, a cost, a number, a land). */
const BY_TITLE: ReadonlySet<SigilId> = new Set<SigilId>([
  "hexproof",
  "protection",
  "ward",
  "absorb",
  "toxic",
  "mountainwalk",
  "bandswith",
]);

const COLOUR_WORDS: Record<string, string> = {
  white: "W",
  blue: "U",
  black: "B",
  red: "R",
  green: "G",
};

/**
 * "Protection from red", "Protection from white and from blue": the colours
 * named, in WUBRG order. Spec 0220: "Hexproof from black" too.
 */
export function protectionColours(title: string): string[] {
  const words = title.toLowerCase().replace(/^(?:protection|hexproof) from /, "");
  if (words === title.toLowerCase()) return [];
  const found = new Set<string>();
  for (const [word, c] of Object.entries(COLOUR_WORDS))
    if (new RegExp(`\\b${word}\\b`).test(words)) found.add(c);
  return ["W", "U", "B", "R", "G"].filter((c) => found.has(c));
}

/**
 * Spec 0220 (Decision 95 S1 A) -- what "Protection from creatures",
 * "Hexproof from artifacts" or "Protection from everything" names, as a
 * picture: null for a colour or anything else ("from Dragons", "from
 * monocolored"), which keep the plain picture and say it in the note.
 */
export function holdsOf(title: string): Holds | null {
  const m = /^(?:protection|hexproof) from (.+?)\.?$/.exec(title.toLowerCase().trim());
  if (!m) return null;
  const what = m[1]!;
  if (what === "everything") return "everything";
  if (what === "creatures" || what === "creature") return "creatures";
  if (what === "artifacts" || what === "artifact") return "artifacts";
  return null;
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

/** A card type, plural as a protection or hexproof names it, to its adjective ("artifacts": "artifact"). */
const TYPE_PLURALS: Record<string, string> = {
  creatures: "creature",
  artifacts: "artifact",
  enchantments: "enchantment",
  planeswalkers: "planeswalker",
  instants: "instant",
  sorceries: "sorcery",
  lands: "land",
  battles: "battle",
};

/**
 * Spec 0221 (Decision 95 S5; CR 702.11d) -- what "hexproof from [quality]"
 * stops, in our words: "Hexproof from black" is "Your opponents can't target
 * it with black spells or with abilities from black sources." Null for no
 * "from" (plain hexproof keeps its own meaning).
 */
export function hexproofFrom(title: string): string | null {
  const m = /^hexproof from (.+?)\.?$/.exec(title.toLowerCase().trim());
  if (!m) return null;
  const what = m[1]!;
  const colours = what.split(/\s*(?:,|\band\b|\bfrom\b)\s*/).filter(Boolean);
  if (colours.length > 0 && colours.every((c) => c in COLOUR_WORDS)) {
    const q =
      colours.length === 1
        ? colours[0]!
        : `${colours.slice(0, -1).join(", ")} or ${colours[colours.length - 1]!}`;
    return `Your opponents can't target it with ${q} spells or with abilities from ${q} sources.`;
  }
  const type = TYPE_PLURALS[what] ?? (Object.values(TYPE_PLURALS).includes(what) ? what : null);
  if (type) {
    return `Your opponents can't target it with ${type} spells or with abilities from ${type === "sorcery" ? "sorceries" : `${type}s`}.`;
  }
  if (what === "everything") return "Your opponents can't target it with spells or abilities.";
  return `Your opponents can't target it with spells or abilities from ${what}.`;
}

/** "Ward {2}": 2; any other ward cost (life, a discard): null. */
export function wardNumber(title: string): number | null {
  const m = /^ward\s*\{(\d+)\}\.?$/i.exec(title.trim());
  return m ? Number(m[1]) : null;
}

/** The facts the sigils are read from (a battlefield card, as the game sent it). */
export interface Marked {
  keywords?: readonly string[];
  gained?: readonly string[] | undefined;
  unblockable?: boolean | undefined;
  lostAbilities?: boolean | undefined;
  /** Spec 0101, item 3 -- in this combat (fromSnapshot's withOutcomes); no longer changes the sigils. */
  inCombat?: boolean | undefined;
  faceDown?: boolean;
  known?: boolean;
  /** Spec 0111 -- soulbond: the partner's id, and its name as the viewer may know it. */
  pairedWith?: string | undefined;
  pairedName?: string | undefined;
  /** Spec 0182 -- which other card gives it what, as the game recorded it. */
  givenBy?: readonly GivenBy[] | undefined;
  /** Spec 0182 -- its counters: a keyword counter is its keyword's sigil, once. */
  counters?: readonly { name: string; count: number }[] | undefined;
}

/** "Rancor", "Rancor and Goblin King", "Rancor, Bonesplitter and Goblin King". */
function andList(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]!}`;
}

/**
 * Spec 0182 (Decision 50 D3) -- the note's line for a given keyword: who gave
 * it, as the game recorded it. "From Rancor, while attached." "From Goblin
 * King." A source the game did not name: "Given by an effect." (never a
 * guess). A face-down source: "a face-down card".
 */
export function givenLine(sources: readonly GivenBy[]): string {
  if (sources.length === 0) return "Given by an effect.";
  const names = sources.map((g) => g.name ?? "a face-down card");
  const attached = sources.every((g) => g.attached);
  return `From ${andList(names)}${attached ? ", while attached" : ""}.`;
}

/** Spec 0182 -- a keyword counter's line: "From a flying counter." "From 2 flying counters." */
export function counterLine(kind: string, count: number): string {
  return count > 1 ? `From ${count} ${kind} counters.` : `From a ${kind} counter.`;
}

/** A keyword's sigil, keyed so the same kind keeps its key from board to board. */
function keywordMark(title: string, id: SigilId): CardMark {
  const t = title.toLowerCase().trim();
  const kind = SIGILS[id];
  const key = BY_TITLE.has(id) ? `kw:${t}` : `kw:${kind.name.toLowerCase()}`;
  // Spec 0221 (Decision 95 S5) -- a protection from a card type in the plural, as a player
  // reads it: Forge's "Protection from creature" is "Protection from creatures".
  const words =
    BY_TITLE.has(id) || id === "trample" ? capital(abilityWords(title.trim())) : kind.name;
  const mark: CardMark = { key, sigil: id, words, meaning: kind.meaning };
  // Spec 0220 (Decision 95 S1 A) -- protection and hexproof hold what they
  // name: a colour's mana symbol, or a claw, a gear or a star.
  if (id === "protection" || id === "hexproof") {
    const colours = protectionColours(title);
    if (colours.length > 0 || id === "protection") mark.colours = colours;
    const holds = colours.length === 0 ? holdsOf(title) : null;
    if (holds) mark.holds = holds;
  }
  // Ward's mana cost, as the number on its sigil (any other cost: in its note).
  const ward = id === "ward" ? wardNumber(title) : null;
  if (ward !== null) mark.n = ward;
  // Spec 0221 -- "hexproof from black" says what it stops, not plain hexproof's meaning.
  if (id === "hexproof" && t !== "hexproof") {
    const from = hexproofFrom(title);
    if (from) mark.meaning = from;
  }
  if (id === "mountainwalk" && t !== "mountainwalk")
    mark.meaning = `Can't be blocked while the defending player controls a ${landOf(title)}.`;
  return mark;
}

/**
 * Spec 0182 -- a keyword sigil with where it came from: a keyword counter's
 * (shown once, here), or given ("+": `gained`, not printed) with the cards
 * the game named as giving it. A printed keyword is left as it is.
 */
function givenMark(card: Marked, title: string, mark: CardMark): CardMark {
  const t = title.toLowerCase().trim();
  const counter = (card.counters ?? []).find((c) => keywordCounter(c.name) === t);
  if (counter) {
    mark.kwCounter = counter.name;
    mark.given = { by: [], line: counterLine(t, counter.count) };
    return mark;
  }
  if (!(card.gained ?? []).some((g) => g.toLowerCase().trim() === t)) return mark;
  const sources = (card.givenBy ?? []).filter((g) =>
    (g.keywords ?? []).some((k) => k.toLowerCase().trim() === t),
  );
  mark.given = { by: sources.map((g) => g.id), line: givenLine(sources) };
  return mark;
}

/** "Snow swampwalk" -> "snow Swamp"; "Nonbasic landwalk" -> "nonbasic land". */
function landOf(title: string): string {
  const base = title.trim().replace(/walk$/i, "");
  const words = base.split(/\s+/);
  const last = words.pop() ?? "land";
  const noun = /^land$/i.test(last) ? "land" : capital(last.toLowerCase());
  return [...words.map((w) => w.toLowerCase()), noun].join(" ");
}

/**
 * The sigils that rise and shrink as they come and go (spec 0085's motion):
 * every keyword sigil, lost abilities, the pair, a given "can't be blocked"
 * and "more abilities". In the column's order.
 */
export function cardMarks(card: Marked): CardMark[] {
  const out: CardMark[] = [];
  const seen = new Set<string>();
  const add = (m: CardMark) => {
    if (seen.has(m.key)) return;
    seen.add(m.key);
    out.push(m);
  };
  const summary: string[] = [];
  // The keywords it has now; `gained` is a part of them, read too in case a
  // board carries it alone.
  for (const title of [...(card.keywords ?? []), ...(card.gained ?? [])]) {
    if (isSummaryKeyword(title)) {
      if (!summary.includes(title)) summary.push(title);
      continue;
    }
    const id = keywordSigil(title);
    if (id) add(givenMark(card, title, keywordMark(title, id)));
  }
  if (card.lostAbilities)
    add({
      key: "lost",
      sigil: "lost",
      words: "Lost all its abilities",
      meaning: SIGILS.lost.meaning,
    });
  // Spec 0111 (owner 2026-11-19b, canvas "1" A) -- a soulbond pair: the same
  // chain-link sigil on both cards, from Forge's current pair (never the
  // card's text, ARCH-006).
  if (card.pairedWith)
    add({
      key: "paired",
      sigil: "paired",
      words: `Paired with ${card.pairedName ?? "another creature"}`,
      meaning: "Each gets the pair's bonus.",
    });
  if (card.unblockable && !seen.has("kw:can't be blocked"))
    add({
      key: "unblockable",
      sigil: "unblockable",
      words: SIGILS.unblockable.name,
      meaning: SIGILS.unblockable.meaning,
    });
  if (summary.length > 0)
    add({
      key: "more",
      sigil: "more",
      words:
        summary.length === 1
          ? "One more ability"
          : `${capitalNumber(summary.length)} more abilities`,
      meaning: summary.join(", "),
      n: summary.length,
    });
  return sortMarks(out);
}

/** In the column's order: group, then the sheet's order; protections and wards in the order sent. */
export function sortMarks(marks: readonly CardMark[]): CardMark[] {
  return marks
    .map((m, i) => ({ m, i }))
    .sort((a, b) => sigilRank(a.m.sigil) - sigilRank(b.m.sigil) || a.i - b.i)
    .map(({ m }) => m);
}

/** The state fields a column sigil is read from, beside the keywords. */
export interface ColumnFacts extends Marked {
  ringBearer?: boolean | undefined;
  copy?: boolean | undefined;
  phasedOut?: boolean | undefined;
  shields?: number | undefined;
  indestructible?: boolean | undefined;
  preventNext?: number | undefined;
  preventUsed?: { from: number; to: number } | undefined;
  prepared?: { name: string } | undefined;
  sector?: string | null | undefined;
  sprocket?: number | null | undefined;
  /** Spec 0186 -- its states, and who is who for their notes. */
  states?: CardStates | undefined;
  statePeople?: StatePeople | undefined;
}

/**
 * Every sigil in the card's left column, in the fixed order: cardMarks and
 * the sigils read from the card's state fields (indestructible, shields,
 * prevention, phased out, the Ring, a copy, a prepared spell, a sector or a
 * sprocket). Haste and the middle strip are not here.
 */
export function columnSigils(card: ColumnFacts): CardMark[] {
  const out = cardMarks(card);
  const state = (sigil: SigilId, key: string, words: string, extra: Partial<CardMark> = {}) =>
    out.push({ key, sigil, words, meaning: SIGILS[sigil].meaning, ...extra });
  if (card.indestructible) state("indestructible", "indestructible", "Indestructible");
  const shields = card.shields ?? 0;
  // Spec 0220 (Decision 95 S2 A) -- two or more shields: one sigil with the
  // count drawn on it, as prevent damage and a sprocket draw theirs.
  if (shields > 0)
    state(
      "regen",
      "shield",
      shields > 1 ? capital(someWords(shields, "regeneration shield")) : "Regeneration shield",
      shields > 1 ? { n: shields } : {},
    );
  if ((card.preventNext ?? 0) > 0 || card.preventUsed)
    state("prevent", "prevent", `Prevent the next ${card.preventNext ?? 0} damage`, {
      meaning: `The next ${card.preventNext ?? 0} damage that would be dealt to it this turn is prevented.`,
    });
  if (card.phasedOut) state("phased", "phased", "Phased out");
  if (card.copy) state("copy", "copy", "A copy");
  if (card.ringBearer) state("ring", "ring", "Ring-bearer");
  if (card.prepared)
    state("prepared", "prepared", `Prepared: ${card.prepared.name}`, {
      meaning: `${card.prepared.name} waits on it.`,
    });
  if (card.sector)
    state("sector", "sector", `Sector ${card.sector}`, {
      letter: sectorLetter(card.sector),
      meaning: `It's in sector ${card.sector}.`,
    });
  if (card.sprocket)
    state("sprocket", "sprocket", `Sprocket ${card.sprocket}`, {
      n: card.sprocket,
      meaning: `The Contraption is on sprocket ${card.sprocket}.`,
    });
  // Spec 0186 -- the states the game sends (can't / must, goaded, borrowed...).
  out.push(...stateMarks(card.states, card.statePeople));
  return sortMarks(out);
}

/** The state sigils (Decision 51 D8a): attacking or blocking, and tapped (the close-up lists all; the card's middle strip is `middleSigils`). */
export function stripSigils(card: {
  attacking?: boolean;
  blocking?: boolean;
  tapped?: boolean;
}): CardMark[] {
  const out: CardMark[] = [];
  const add = (sigil: SigilId) =>
    out.push({
      key: sigil,
      sigil,
      words: SIGILS[sigil].name,
      meaning: SIGILS[sigil].meaning,
    });
  if (card.attacking) add("attacking");
  else if (card.blocking) add("blocking");
  if (card.tapped) add("tapped");
  return out;
}

/**
 * Spec 0211 (Decision 85, Canvas 34 A) -- what the card's middle strip shows:
 * attacking or blocking only. Tapped is the tap mark on the top-left corner
 * (SigilParts' `TapMark`); `stripSigils` still lists all three for the
 * close-up's list of states.
 */
export function middleSigils(card: {
  attacking?: boolean;
  blocking?: boolean;
  tapped?: boolean;
}): CardMark[] {
  return stripSigils(card).filter((m) => m.sigil !== "tapped");
}

/** Indestructible as a mark, for its icon rising and shrinking away (the Board's 0085 motion). */
export const HEX_MARK: CardMark = {
  key: "indestructible",
  sigil: "indestructible",
  words: "Indestructible",
  meaning: SIGILS.indestructible.meaning,
};

/** A sigil's picture, on a 24x24 box (the riser draws it too). */
export function MarkIcon({
  mark,
}: {
  mark: Pick<CardMark, "sigil" | "colours" | "letter" | "holds">;
}) {
  return (
    <SigilPicture id={mark.sigil} colours={mark.colours} letter={mark.letter} holds={mark.holds} />
  );
}

/** The pointing note's body: the sigil big, its title and its line. */
export function noteParts(mark: CardMark): { title: string; line: string; picture: ReactNode } {
  return { title: mark.words, line: mark.meaning, picture: <MarkIcon mark={mark} /> };
}
