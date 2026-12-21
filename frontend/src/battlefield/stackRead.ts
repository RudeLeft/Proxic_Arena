/**
 * Spec 0181 (Phase 12 Standard 5 items 5 and 6; Decision 46 E3 A, Decision
 * 47 E4 a) -- the stack's words: each strip says whose it is and what it aims
 * at ("Pat's → Hill Giant"). Spec 0256 item 1 -- the Next label under the act
 * button says what resolves next and names every target. Pure: Board draws them.
 */
import type { TargetRef } from "./effects";
import { capital, countWords } from "../words";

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

/** A card this viewer may not know, as the game names it (the worker's `nameFor`). */
const UNKNOWN = "Face-down";

const nameOf = (name: string) => (name === UNKNOWN ? "face-down card" : name);

/** What resolves: a spell by its name, a trigger or ability by its card's ("Hero of Bladehold's trigger"). */
function what(e: StackSaid): string {
  return e.kind === "trigger" || e.kind === "ability"
    ? `${nameOf(e.name)}'s ${e.kind}`
    : nameOf(e.name);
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
  const text = named.onStack
    ? ownedBy(whose(named.seat, null, sp), nameOf(named.name))
    : named.name === UNKNOWN
      ? "a face-down card"
      : named.name;
  return { text, tone: toneOf(named.seat, sp) };
}

/** Each thing it aims at, once, however many of its parts aim there. */
const targetsOf = (e: StackSaid): TargetRef[] => [
  ...new Map(e.targets.map((t) => [JSON.stringify(t), t])).values(),
];

/**
 * Item 5 (E3 A) -- the strip's line: whose it is, and what it aims at:
 * "yours → Raging Goblin", "Pat's → you", "Pat's → 2 targets".
 *
 * Spec 0189 (Phase 12 Decision 58) -- nothing aimed at, no line: "yours
 * trigger" / "Pat's trigger" only said whose it is and its kind, which the
 * card's gold or red outline and the Next label already say. Board draws no
 * strip for an empty line.
 */
export function stripSaid(e: StackSaid, find: (id: string) => Named | null, sp: Speaker): Said[] {
  const targets = targetsOf(e);
  if (targets.length === 0) return [];
  const aimed: Said =
    targets.length === 1
      ? targetSaid(targets[0]!, find, sp)
      : { text: countWords(targets.length, "target"), tone: null };
  const name = e.by ?? (e.seat !== undefined ? sp.nameOf(e.seat) : null);
  const owner = isYou(e.seat, sp) ? "yours" : name ? `${name}'s` : "";
  const tone = toneOf(e.seat, sp);
  return [...(owner ? [{ text: owner, tone }] : []), { text: " → ", tone: null }, aimed];
}

/** Spec 0256 item 1 -- the Next label's words. */
export interface NextSaid {
  /** What resolves next, in its owner's colour: "Your Hero of Bladehold's trigger". */
  name: Said;
  /** Every target by name, the same name said once: "2 Grizzly Bears". */
  targets: string[];
  /** All of them as a number, where their names don't fit: "12 targets". */
  many: string;
}

export function nextSaid(e: StackSaid, find: (id: string) => Named | null, sp: Speaker): NextSaid {
  const names = targetsOf(e).map((ref) => targetSaid(ref, find, sp).text);
  return {
    name: {
      text: capital(ownedBy(whose(e.seat, e.by, sp), what(e))),
      tone: toneOf(e.seat, sp),
    },
    targets: [...new Set(names)].map((text) => {
      const n = names.filter((other) => other === text).length;
      return n === 1 ? text : text.startsWith("a ") ? `${n} ${text.slice(2)}s` : `${n} ${text}`;
    }),
    many: countWords(names.length, "target"),
  };
}

/** Plain text of some said parts (tests, screen readers). */
export const plain = (parts: readonly Said[]): string => parts.map((p) => p.text).join("");
