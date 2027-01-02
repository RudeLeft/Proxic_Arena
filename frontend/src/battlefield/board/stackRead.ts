/**
 * The Next label under the act button says what resolves
 * next and names every target. Pure: NextLabel draws it.
 * (the owner's choice: the stack card's own line of words, "Pat's → Hill Giant", is gone.)
 */
import type { TargetRef } from "../motion/arcs";
import { capital } from "../../base/words";
import { chosenModes } from "../card/SpellMarks";

/** Whose a part of the words is: it takes its owner's colour (yours gold, theirs red). */
export type Tone = "mine" | "theirs" | null;

export interface Said {
  text: string;
  tone: Tone;
  /** Whose: in a game of 3 or 4 the words wear that player's colour. */
  seat?: number | undefined;
}

/** What a target is, for the words: its name and, when known, whose it is. */
export interface Named {
  name: string;
  seat?: number | undefined;
  /** A copy on the stack (storm's, Fork's): "a copy of your Grapeshot". */
  copy?: boolean | undefined;
}

export interface Speaker {
  viewerSeat: number;
  /** Set for a spectator: the watched player is called by name, never "you". */
  viewerName: string | null;
  /** A seat's player name. */
  nameOf: (seat: number) => string | null;
}

/** An entry as these words need it. */
interface StackSaid {
  name: string;
  kind?: string | undefined;
  by?: string | null | undefined;
  seat?: number | undefined;
  targets: readonly TargetRef[];
  /** A modal spell's modes, the chosen ones marked. */
  modes?: readonly { text: string; chosen: boolean }[] | undefined;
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

/** One target, in words, in its owner's colour; [lead] goes before it uncoloured ("a copy of "). */
export interface TargetSaid extends Said {
  lead: string;
}

/**
 * One target, in words: "you", "Pat", "your Grizzly Bears", "Pat's Serra
 * Angel", "your Shock", "a copy of your Grapeshot".
 * The owner's choice: a card is named with whose it is, on the table too,
 * and a copy as a copy (CR 707.10: a separate object, not the card).
 */
export function targetSaid(
  ref: TargetRef,
  find: (id: string) => Named | null,
  sp: Speaker,
): TargetSaid {
  if ("player" in ref) {
    return {
      lead: "",
      text: isYou(ref.player, sp) ? "you" : (sp.nameOf(ref.player) ?? "a player"),
      tone: toneOf(ref.player, sp),
      seat: ref.player,
    };
  }
  const named = find(ref.object);
  if (!named) return { lead: "", text: "a card", tone: null };
  const tone = toneOf(named.seat, sp);
  if (named.name === UNKNOWN || named.name === "a face-down card")
    return { lead: "", text: "a face-down card", tone, seat: named.seat };
  return {
    lead: named.copy ? "a copy of " : "",
    text: ownedBy(whose(named.seat, null, sp), named.name),
    tone,
    seat: named.seat,
  };
}

/** Each thing it aims at, once, however many of its parts aim there. */
const targetsOf = (e: StackSaid): TargetRef[] => [
  ...new Map(e.targets.map((t) => [JSON.stringify(t), t])).values(),
];

/** The Next label's words. */
export interface NextSaid {
  /** What resolves next, in its owner's colour: "Your Hero of Bladehold's trigger". */
  name: Said;
  /** The owner's choice: a modal spell's chosen modes, in the card's words. */
  modes: string[];
  /**
   * Every target by name with whose it is, in its owner's colour, the same
   * one said once with its count: "2 of your Grizzly Bears".
   */
  targets: TargetSaid[];
}

export function nextSaid(e: StackSaid, find: (id: string) => Named | null, sp: Speaker): NextSaid {
  const said = targetsOf(e).map((ref) => targetSaid(ref, find, sp));
  const key = (t: TargetSaid) => t.lead + t.text;
  const once = [...new Map(said.map((t) => [key(t), t])).values()];
  return {
    name: {
      text: capital(ownedBy(whose(e.seat, e.by, sp), what(e))),
      tone: toneOf(e.seat, sp),
      seat: e.seat,
    },
    modes: chosenModes(e.modes),
    targets: once.map((t) => {
      const n = said.filter((other) => key(other) === key(t)).length;
      if (n === 1) return t;
      if (t.lead) return { ...t, lead: `${n} copies of ` };
      return t.text.startsWith("a ")
        ? { ...t, text: `${n} ${t.text.slice(2)}s` }
        : { ...t, lead: `${n} of ` };
    }),
  };
}

/** A target's words, whole: "a copy of your Grapeshot". */
export const targetText = (t: TargetSaid): string => t.lead + t.text;

/**
 * The chip for the stack cards out of sight: the nearest by name, and how many when more. Just
 * how many while a card being cast stands beside it ([tight]).
 */
export function outOfSight(
  side: "above" | "below",
  out: readonly { name: string }[],
  tight: boolean,
): string {
  if (tight) return out.length === 1 ? "1 card" : `${out.length} cards`;
  // Above the front card are the ones that resolve after it; rolled past below, before.
  const near = side === "above" ? out[0] : out.at(-1);
  const all = out.length > 1 ? `, ${out.length} in all` : "";
  return `${side === "above" ? "Then" : "First"} ${near?.name ?? "a card"}${all}`;
}
