// The cards and marks still drawn after they are gone, and the marks a hit leaves.

import type { CSSProperties } from "react";
import { COLOUR } from "../look/colours";
import { O, T } from "../look/lookValues";
import type { Box } from "../board/layoutTypes";
import {
  type Fate,
  MERGE_FLASH_MS,
  type MergeKind,
  paced,
  type Placed,
  type Point,
} from "./motion";
import type { FireShape } from "../casting/fireArrow";
import type { LineKind, Route } from "./arcs";
import type { SurviveMark } from "./survive";
import type { Drawn } from "./drawn";

export interface Ghost extends Drawn {
  id: string;
  box: Box;
  origin: { x: number; y: number };
  /** Where it goes: a zone in the rail (fading as it shrinks there), or
   * the spot of the card it joined (a pile, a host). */
  to: Box;
  toOrigin: { x: number; y: number };
  fade: boolean;
  /** Held in place this long first: a creature killed by damage waits for
   * its impact before it leaves. */
  delay: number;
  /**
   * Amendment 13 (item 13) -- a resolved stack object leaves in the look it
   * had on the stack (W-20's whole card; spec 0265: no words on it), never
   * swapped for a different picture; drawn above the stack still there.
   */
  stack?: { low: string; high: string; whose: string } | undefined;
  zIndex?: number;
  /**
   * Spec 0091 Amendment 1 -- not drawn at all for this long: a stack card
   * leaving while the casting card is still flying onto its spot.
   */
  unseen?: number;
  /** Phase 10 A-04/A-05: defeated (to a graveyard) or exiled, shown first. */
  fate?: Fate | undefined;
  /** Phase 10 A-17: pulled on a gold chain into (or out of) a tab. */
  chained?: boolean;
  /** Phase 10 A-09: the old face of a card that changed form, flipping away in place. */
  flip?: boolean;
  /**
   * Phase 10 A-10: part of a merge -- the card merging in ("partner") or
   * the merged card's old face ("old") -- pulled to the merge's spot (`to`)
   * and gone at the slam; `colour` is the merge's, `start` where the card
   * was drawn when it set off.
   */
  merge?: { part: "partner" | "old"; colour: string; start: Placed | null };
  /** Phase 10 A-13: a card that died in a fight -- its moves in the fight, on its card. */
  fight?: { frames: Keyframe[]; duration: number; delay: number };
  /**
   * Phase 10 A-14: going back to a hand or a library (Lift and glide):
   * `seen` as returnFrames takes it; `back` -- a card back turns down over
   * its face on the way (into a library, or a hidden hand with no new card
   * to hand over to).
   */
  returning?: { zone: "hand" | "library"; seen: "sink" | "out"; back: boolean };
  /**
   * Spec 0073 (D · Peel off): it lifts off the top of its pile by this much
   * (pixels) before its fate plays.
   */
  peel?: { dx: number; dy: number };
  /** Spec 0073: unseen until it starts -- its pile draws it until then. */
  waits?: boolean;
  /** Spec 0073: killed in a fight its pile fought (it is not a wipe). */
  inFight?: boolean;
  /** Spec 0073: a token made -- it grows out of its source (`box`), then Glides to its pile. */
  token?: boolean;
  /** Spec 0089 (Q5 B) -- a wave's token: how far it bows out mid-flight (piles.ts waveSpread). */
  spread?: { x: number; y: number };
  /** Spec 0073: joining from a zone tile (graveyard, exile...): it starts faint. */
  faint?: boolean;
  /**
   * Spec 0073: out of the other player's hidden hand, turning face up on the
   * way -- "back", the card back narrowing away; "face", the card widening in.
   */
  turn?: "back" | "face";
  /**
   * Spec 0074 -- its whole movement, worked out already (graves.ts): a
   * discard's lift and drop, a milled card's stream, a countered spell's
   * ash, a card rising out of a graveyard or exile, a graveyard swept.
   */
  own?: { frames: Keyframe[]; duration: number };
  /** Spec 0074 -- the top of a milled bundle: its number ("×9"). */
  badge?: number;
  /** Spec 0074 -- under the top of a milled bundle (one shadow for the bundle). */
  bundled?: boolean;
  /** Spec 0074 -- a countered spell: no resolve glow; grey ash rises off it. */
  ash?: boolean;
  /**
   * Spec 0184 (Decision 46 E5 A) -- a resolved spell's own card: it lifts a
   * little for this long before it sets off (its card inside, while it waits
   * `delay`), then glides solid into its pile.
   */
  lift?: number;
  /** Spec 0074 -- going into exile out of a graveyard: the pale light rises off it. */
  motes?: boolean;
  /**
   * Spec 0079 -- the card inside turns while it goes (`own`): Clone's old
   * face flipping away (A-09's "out") once the ghost of what it copied has
   * landed on it.
   */
  inner?: { frames: Keyframe[]; duration: number; delay: number };
  /** Spec 0079 -- a copy of a spell, done: gold motes rise off it (from `fxAt`) where it is. */
  gold?: boolean;
  /** Spec 0079 -- a spell that fizzled: smoke rises off it (from `fxAt`). */
  smoke?: boolean;
  /** Spec 0079 -- when its gold motes or smoke start, from when it appeared. */
  fxAt?: number;
  /** Spec 0079 -- it is a copy: the gold copy mark is on it. */
  mark?: boolean;
  /**
   * Spec 0099 Amendment 1 -- a stack object's ghost (its id the stack's):
   * the card it is, so its pile's number waits for it as for any card.
   */
  card?: string | undefined;
}

/**
 * Spec 0239 (G18) -- each leaving picture's own key: two of one card (it left,
 * came back and left again at once) are two pictures, and both go.
 */
const ghostKeys = new WeakMap<Ghost, string>();
let ghostCount = 0;
export function ghostKey(ghost: Ghost): string {
  const key = ghostKeys.get(ghost) ?? `ghost:${ghost.id}:${++ghostCount}`;
  ghostKeys.set(ghost, key);
  return key;
}

/**
 * Spec 0074 (F · Struck by the beam) -- the countering spell's beam flaring,
 * the pulse running down it, and the ripple on the countered spell bursting.
 */
export interface Strike {
  key: string;
  /** The countered spell's card, for tests and the jump check. */
  of: string;
  d: string;
  points: Point[];
  ring: { at: Point; r: number };
  w: number;
  delay: number;
  /** Spec 0100 item 7 (owner 2026-11-18): the flare takes the striking beam's colour. */
  tone: "mine" | "theirs";
}

/**
 * Spec 0079 (Q4 A) -- a fizzled spell's beam reaching the place of what it
 * aimed at, and the dashed ring there that finds nothing and breaks up.
 */
export interface Fizzle {
  key: string;
  /** The fizzled spell's card, for tests and the jump check. */
  of: string;
  d: string;
  ring: { x: number; y: number; r: number };
  w: number;
  delay: number;
}

/**
 * Phase 10 A-14 -- one back of a riffling library: gone when its animation
 * ends. (Its word tag at a destination was drawn by nothing since spec 0075
 * and was removed with spec 0124, owner Q4 "Remove both".)
 */
export interface ReturnMark {
  key: string;
  /** Spec 0073 -- "spark": the flare a token grows out of. */
  kind: "riffle" | "spark";
  style: CSSProperties;
  frames: Keyframe[];
  duration: number;
  delay: number;
  /** The card it is about ("card:N"), for tests and the jump check. */
  of: string;
}

// Phase 10 A-14 -- riffles (and spec 0073's token sparks) are LEVEL.returnMark
// (layers.ts, spec 0170): in the flights-and-effects family, over the arrows.

/**
 * Phase 10 A-11, A-12 (owner 2026-11-06, Amendment 15): an attacker steps
 * forward to its side's front line, the next one a beat later; a blocker
 * glides up to stand facing its attacker.
 */
export const ATTACK_MS = paced(T[600]);
export const ATTACK_BEAT_MS = paced(T[120]);
export const BLOCK_MS = paced(T[650]);
export const BLOCK_BEAT_MS = paced(T[160]);

/** Spec 0077 -- how long a life change's number floats, its crack shows, its glow lasts. */
export const LIFE_MARK_MS = T[1000]; // not paced: a wait (spec 0106)
export const LIFE_CRACK_MS = paced(T[360]);
export const LIFE_GLOW_MS = paced(T[600]);

/** Spec 0077 -- the crack across a struck shield (the canvas's), on the shield's 46 x 54. */
export const CRACK = (
  <svg viewBox="0 0 46 54">
    <path
      d="M23 6 L20 16 L26 22 L19 33 L24 41 M26 22 L35 27 M19 33 L10 37"
      fill="none"
      stroke={COLOUR.red57}
      strokeWidth="4"
      opacity=".45"
      strokeLinejoin="round"
    />
    <path
      d="M23 6 L20 16 L26 22 L19 33 L24 41 M26 22 L35 27 M19 33 L10 37"
      fill="none"
      stroke={COLOUR.orange96}
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
  </svg>
);

/** Spec 0083 (13 B) -- the same crack, drawn across a card (stretched to its box). */
export const CRACK_CARD = (
  <svg viewBox="0 0 46 54" preserveAspectRatio="none">
    <path
      d="M23 6 L20 16 L26 22 L19 33 L24 41 M26 22 L35 27 M19 33 L10 37"
      fill="none"
      stroke={COLOUR.red57}
      strokeWidth="4"
      opacity=".45"
      strokeLinejoin="round"
      vectorEffect="non-scaling-stroke"
    />
    <path
      d="M23 6 L20 16 L26 22 L19 33 L24 41 M26 22 L35 27 M19 33 L10 37"
      fill="none"
      stroke={COLOUR.orange96}
      strokeWidth="1.6"
      strokeLinejoin="round"
      vectorEffect="non-scaling-stroke"
    />
  </svg>
);

/** Spec 0083 (13 B) -- the red flash under a crack: the canvas's, 1.6 of what was hit, over its first 60%. */
const HIT_FLASH_SPAN = 1.6;

/**
 * Spec 0083 (13 B, owner) -- a spell's or an ability's hit: 0077's crack
 * across what it hit (a card's box, or a shield's 46 x 54), with its red
 * flash, on 0077's clock (LIFE_CRACK_MS). The shake is the card's own.
 */
export function hitMarks(
  key: string,
  at: Point,
  w: number,
  h: number,
  delay: number,
  of: string,
): FightMark[] {
  const span = w * HIT_FLASH_SPAN;
  return [
    {
      key: `${key}:hitflash`,
      kind: "hitflash",
      style: { left: at.x - span / 2, top: at.y - span / 2, width: span, height: span },
      frames: [
        { offset: 0, opacity: 0 },
        { offset: 0.3, opacity: O[90] },
        { offset: 0.6, opacity: 0 },
        { offset: 1, opacity: 0 },
      ],
      duration: LIFE_CRACK_MS,
      delay,
      of,
    },
    {
      key: `${key}:crack`,
      kind: "crack",
      card: true,
      impact: of,
      style: { left: at.x - w / 2, top: at.y - h / 2, width: w, height: h },
      frames: [
        { offset: 0, opacity: 0 },
        { offset: 0.15, opacity: 1 },
        { offset: 1, opacity: 0 },
      ],
      duration: LIFE_CRACK_MS,
      delay,
      of,
    },
  ];
}

// Phase 10 A-13: the fights' dimming is LEVEL.dim, above the table; the
// fighters LEVEL.fight above it (layers.ts, spec 0170).
/** Spec 0107 -- the "Change split" button's mark (the canvas's): one line forking in two. */
export const SPLIT_ICON = (
  <svg viewBox="0 0 20 20" width="1em" height="1em">
    <path
      d="M3 10 H9 M9 10 L16 4 M9 10 L16 16 M13 4 H16 V7 M13 16 H16 V13"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);
/** Phase 10 A-13 -- one mark of a fight (fights.ts): drawn, then gone when its animation ends. */
export interface FightMark {
  key: string;
  kind:
    | "dim"
    | "hit"
    | "slash"
    | "number"
    | "gain"
    | "edge"
    | "plate"
    // Spec 0077: a life shield's crack, a gain's green glow, poison's "+N".
    | "crack"
    | "glow"
    | "poison"
    // Spec 0080: the hex dome and its sparks, the prevention shield, a shield mark breaking.
    | "dome"
    | "spark"
    | "ward"
    | "shieldbreak"
    // Spec 0083: a spell's hit's red flash; a split-second spell's ring lifting.
    | "hitflash"
    | "splitring"
    // Spec 0084: a Treasure's coin spark; coming alive's ring, motes and rising P/T.
    | "coin"
    | "alivering"
    | "mote"
    | "ptfloat"
    // Spec 0085: a held card's tab flying to its pile.
    | "heldtab"
    // Spec 0089 (Q4 B): an umbra's tab swinging out, its shield, the shield's pieces.
    | "umbratab"
    | "umbrashield"
    | "shard"
    // Spec 0101: regeneration's green shield, a shield counter's silver one, ward's ring.
    | "regenshield"
    | "silvershield"
    | "wardring";
  /** Spec 0083 (13 B) -- a crack drawn across a card's box (stretched), not a shield's. */
  card?: boolean;
  /** Spec 0083 -- what a spell's hit landed on, for the browser checks (as the burst's was). */
  impact?: string;
  /** Spec 0083 -- a spell's rising "−N": what it landed on (as the old number's attribute). */
  damageNumber?: string;
  style: CSSProperties;
  frames: Keyframe[];
  duration: number;
  delay: number;
  text?: string;
  /** What it marks: an object id or "player:N" (for tests and the jump check). */
  of?: string;
  deathtouch?: boolean;
  /** Spec 0077 -- a mark of poison, drawn in the badge's colours. */
  poison?: boolean;
  /**
   * Spec 0080 -- the colour: a number's grey (nothing dealt; every survivor's
   * since spec 0101, which dropped the gold number) or green; a spark's gold or
   * green; a shield counter's shards silver (spec 0101).
   */
  tone?: "grey" | "gold" | "green" | "silver";
  /** Spec 0085 -- a flying held tab: its card as the viewer may know it, and its picture's address. */
  heldTab?: { name: string; known: boolean; src: string | null };
  /** Spec 0089 -- an umbra's shield: the umbra's picture inside it. */
  src?: string | null;
  /** Spec 0089 -- the card this mark draws on its way (the jump check follows it). */
  ghostOf?: string;
}

/**
 * Spec 0084 -- the coin of a spent Treasure (the canvas's coinSet): it fades
 * in over the first 15%, rises a fifth of the card's height, flipping three
 * times, and fades out by the end.
 */
export function coinFrames(h: number): Keyframe[] {
  const steps = 10;
  return Array.from({ length: steps + 1 }, (_, k) => {
    const q = k / steps;
    const up = (1 - (1 - q) ** 3) * h * 0.2;
    const flip = Math.abs(Math.cos(q * Math.PI * 3)) * 0.85 + 0.15;
    return {
      offset: q,
      opacity: q < 0.15 ? q / 0.15 : 1 - (q - 0.15) / 0.85,
      transform: `translateY(${-up}px) scaleX(${flip})`,
    };
  });
}

/** Spec 0080 -- survive.ts's marks, as the board draws its fights' marks. */
export function asMarks(marks: readonly SurviveMark[]): FightMark[] {
  return marks.map((m) => ({ ...m }));
}

/** Phase 10 A-10 -- a merge's dimming, flash, sparks and ring, at the merged card. */
export interface Fusion {
  key: string;
  kind: MergeKind;
  at: Point;
  /** The merged card's width: the burst is sized by it. */
  size: number;
}

// A merge: LEVEL.dim, LEVEL.merge and LEVEL.mergeBurst (layers.ts, spec 0170):
// above every table card (a leaving card's ghost is its z + LEAVING_LIFT) and
// a board wipe's flash; below the arrows and the hand.

/** A-10 -- the burst's sparks: fixed, so a test can count them (the canvas's are random). */
export const MERGE_SPARKS = Array.from({ length: 30 }, (_, i) => {
  const angle = (i / 30) * Math.PI * 2 + ((i * 7) % 5) * 0.08;
  // In card widths, as the canvas's 190 pixels at a 110-pixel card.
  const reach = (190 / 110) * (0.6 + ((i * 13) % 10) * 0.06);
  return {
    dx: Math.cos(angle) * reach,
    dy: Math.sin(angle) * reach + 20 / 110,
    ms: Math.round(MERGE_FLASH_MS * (0.7 + ((i * 11) % 7) * 0.05)),
    white: i % 3 === 0,
  };
});

/** An attached card's tab, and the card as it would be drawn leaving it. */
export interface Tab {
  box: Box;
  host: string;
  drawn: Drawn;
}

/** A burst, a damage number or a resolving spell's spark, on its way out. */
export interface Effect {
  key: string;
  kind: "number" | "spark";
  /** What was hit: an object id, or "player:N". */
  target: string;
  at: Point;
  amount: number;
  delay: number;
  /** A spark's end: where it travels to (spec 0028). */
  to?: Point;
}
/** Spec 0254, item 2 -- how long an attack just declared shows before it fades (about a second, with the fade). */
export const ATTACK_SHOWN_MS = T[850]; // not paced: a wait (held for reading)

/** A line, ready to draw. */
export interface Line {
  key: string;
  kind: LineKind;
  from: string;
  to: string;
  /** Spec 0063 -- its pieces; it starts at the first's start, its tip is the last's end. */
  route: Route;
  /** How many relationships it stands for: a pile's members are one line. */
  count: number;
  /** Spec 0069 -- a target pointer's crosshair: where it locks on, and how big. */
  aim?: { at: Point; r: number };
  /** Spec 0254 -- an attack's fire arrow (its trunk is `route`). */
  fire?: FireShape;
}
