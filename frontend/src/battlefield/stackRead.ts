/**
 * Spec 0181 (Phase 12 Standard 5 items 5 and 6; Decision 46 E3 A, Decision
 * 47 E4 a) -- the stack's words: each strip says whose it is and what it aims
 * at ("Pat's → Hill Giant"), and the framed plaque under the stack says what
 * resolves next, at what, and whose move it is ("Next: Pat's Counterspell, at
 * your Shock" / "Your turn to respond · 4"). Pure: Board draws them.
 */
import type { TargetRef } from "./effects";
import { numberWord } from "../words";
import { RESTING_WORDS } from "./stops";

/** Whose a part of the words is: it takes its owner's colour (yours gold, theirs red). */
export type Tone = "mine" | "theirs" | null;

export interface Said {
  text: string;
  tone: Tone;
}

/** What a target is, for the words: its name and, when known, whose it is. */
export interface Named {
  name: string;
  seat?: number | undefined;
  /** It is on the stack: said with whose it is ("your Shock"). */
  onStack?: boolean;
}

export interface Speaker {
  viewerSeat: number;
  /** Set for a spectator: the watched player is called by name, never "you". */
  viewerName: string | null;
  /** A seat's player name. */
  nameOf: (seat: number) => string | null;
}

/** An entry as these words need it. */
export interface StackSaid {
  name: string;
  kind?: string | undefined;
  by?: string | null | undefined;
  seat?: number | undefined;
  targets: readonly TargetRef[];
}

const toneOf = (seat: number | undefined, sp: Speaker): Tone =>
  seat === undefined ? null : seat === sp.viewerSeat ? "mine" : "theirs";

const isYou = (seat: number | undefined, sp: Speaker) =>
  seat !== undefined && seat === sp.viewerSeat && !sp.viewerName;

/** "your " / "Pat's " (its own trailing space), or "" when nobody is known. */
function whose(seat: number | undefined, by: string | null | undefined, sp: Speaker): string {
  if (isYou(seat, sp)) return "your ";
  const name = by ?? (seat !== undefined ? sp.nameOf(seat) : null);
  return name ? `${name}'s ` : "";
}

/** "your Shock", but "The Monarch" (stops.ts `owned`): a "The" name takes no whose. */
const ownedBy = (owner: string, name: string) => (/^The\s/.test(name) ? name : `${owner}${name}`);

/** What resolves: a spell by its name, a trigger or ability called one. */
function what(e: StackSaid): string {
  return e.kind === "trigger" ? "trigger" : e.kind === "ability" ? "ability" : e.name;
}

/** One target, in words: "you", "Pat", "Hill Giant", "your Shock". */
export function targetSaid(ref: TargetRef, find: (id: string) => Named | null, sp: Speaker): Said {
  if ("player" in ref) {
    return {
      text: isYou(ref.player, sp) ? "you" : (sp.nameOf(ref.player) ?? "a player"),
      tone: toneOf(ref.player, sp),
    };
  }
  const named = find(ref.object);
  if (!named) return { text: "a card", tone: null };
  const text = named.onStack ? ownedBy(whose(named.seat, null, sp), named.name) : named.name;
  return { text, tone: toneOf(named.seat, sp) };
}

/** Its targets: the first, and "(and one more)" for the rest (spec 0113 W1-034). */
function targetsSaid(e: StackSaid, find: (id: string) => Named | null, sp: Speaker): Said[] {
  const first = e.targets[0];
  if (!first) return [];
  const rest = e.targets.length - 1;
  return [
    targetSaid(first, find, sp),
    ...(rest > 0 ? [{ text: ` (and ${numberWord(rest)} more)`, tone: null }] : []),
  ];
}

/**
 * Item 5 (E3 A) -- the strip's line: whose it is, and what it aims at:
 * "yours → Raging Goblin", "Pat's → you".
 *
 * Spec 0189 (Phase 12 Decision 58) -- nothing aimed at, no line: "yours
 * trigger" / "Pat's trigger" only said whose it is and its kind, which the
 * card's gold or red outline and the plaque already say. Board draws no
 * strip for an empty line.
 */
export function stripSaid(e: StackSaid, find: (id: string) => Named | null, sp: Speaker): Said[] {
  const aimed = targetsSaid(e, find, sp);
  if (aimed.length === 0) return [];
  const name = e.by ?? (e.seat !== undefined ? sp.nameOf(e.seat) : null);
  const owner = isYou(e.seat, sp) ? "yours" : name ? `${name}'s` : "";
  const tone = toneOf(e.seat, sp);
  return [...(owner ? [{ text: owner, tone }] : []), { text: " → ", tone: null }, ...aimed];
}

/**
 * Item 6 (E4 a) -- the plaque's first line: "Next: Pat's Counterspell, at
 * your Shock". The names in their owner's colour.
 */
export function nextSaid(e: StackSaid, find: (id: string) => Named | null, sp: Speaker): Said[] {
  const aimed = targetsSaid(e, find, sp);
  const owner = whose(e.seat, e.by, sp);
  return [
    { text: "Next: ", tone: null },
    { text: ownedBy(owner, what(e)), tone: toneOf(e.seat, sp) },
    ...(aimed.length > 0 ? [{ text: ", at ", tone: null }, ...aimed] : []),
  ];
}

/** Whose move it is, as Board is told it (GameScreen). */
export interface StackMove {
  /** The viewer has the move (a priority question on this screen). */
  mine: boolean;
  /** Whoever has it otherwise, by name; null when nobody is known. */
  name: string | null;
  /** The viewer's own spell's countdown, in whole seconds, while it runs. */
  countdown: number | null;
  /**
   * Spec 0181b -- the top of the stack rests before it resolves, nobody
   * asked about it: the same fact the act button's "One moment / Resolving.
   * Nobody can respond." comes from (GameScreen `restingNow`).
   */
  resting?: boolean;
  /**
   * Spec 0202 (Decision 70) -- the top of the stack is resolving and asks a
   * player its question (scry, search, discard...): "You are choosing" on
   * their screen (`mine`), "<name> is choosing" on the other. Null when
   * nobody is asked a resolve-time question.
   */
  choosing?: Choosing | null;
}

/** Spec 0202 -- who is answering the resolving stack card's question. */
export interface Choosing {
  /** The viewer is the one choosing. */
  mine: boolean;
  /** The chooser's name, when it is someone else. */
  name: string | null;
}

/** Spec 0202 -- the plaque's words for a choosing player. */
export const choosingSaid = (choosing: Choosing): string | null =>
  choosing.mine ? "You are choosing" : choosing.name ? `${choosing.name} is choosing` : null;

/**
 * Spec 0202 (Decision 70) -- who is choosing for the resolving stack card,
 * from the facts the side panel reads: the server's "who is being asked"
 * (`MATCH_ASKING`: a seat, its `doing`, null only for a priority question,
 * and its `subject`, "stack:N" only for a question asked while that entry
 * resolves) and, on the asked player's own screen, the question itself
 * (its `resolving` entry, and not a priority question). Never the board's
 * priority seat: Forge leaves that on whoever passed last for the whole
 * resolution. Null when nobody is choosing for a resolving entry.
 */
export function whoIsChoosing(
  viewerSeat: number | null,
  asking: { seat: number | null; doing?: string | null; subject?: string | null } | null,
  own: { resolving?: string | null | undefined; priority: boolean } | null,
  nameOf: (seat: number) => string | null,
): Choosing | null {
  if (viewerSeat !== null && own && !own.priority && own.resolving?.startsWith("stack:")) {
    return { mine: true, name: null };
  }
  const seat = asking?.seat ?? null;
  if (seat === null || !asking?.doing || !asking.subject?.startsWith("stack:")) return null;
  if (seat === viewerSeat) return { mine: true, name: null };
  const name = nameOf(seat);
  return name ? { mine: false, name } : null;
}

/**
 * Item 6 (E4 a) -- the plaque's second line: "Your turn to respond" (with
 * " · 4" while the countdown runs) or "Pat may respond"; nothing when no
 * one is known to have the move. Spec 0202 -- "You are choosing" / "Pat is
 * choosing" while the resolving entry's question is out.
 */
export function moveSaid(move: StackMove | null | undefined): string | null {
  if (!move) return null;
  // Spec 0181b -- never "Pat may respond" while the button says nobody can.
  if (move.resting) return RESTING_WORDS;
  if (move.choosing) return choosingSaid(move.choosing);
  if (move.mine) {
    return move.countdown !== null
      ? `Your turn to respond · ${move.countdown}`
      : "Your turn to respond";
  }
  return move.name ? `${move.name} may respond` : null;
}

/** Plain text of some said parts (tests, screen readers). */
export const plain = (parts: readonly Said[]): string => parts.map((p) => p.text).join("");
