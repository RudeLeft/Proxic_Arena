// Spec 0178 (Phase 12 Standard 6 step 1; Decisions 49-52, owner 2026-12-11)
// -- the sigils: one original outline picture family for everything a card on
// the battlefield can do or is (the approved sheet,
// local/notes/phase-12/canvases/sigil-catalog.html, style a).
//
//   - Names (Decision 51): ability sigils (flying, deathtouch), state sigils
//     (attacking, tapped, goaded). Counters stay counters; the gold gem and
//     the magenta corners are aim marks, never sigils.
//   - Rims by group (Decision 50 D2), never gold (gold means "you can
//     choose"): ice for protection and survival, orange for combat and
//     evasion, crimson for can't / must and things you'll lose, bone for the
//     rest. Blue only for blocking; the tapped sigil's rim is grey.
//   - A fixed order in six groups, from the bottom of the card's left column
//     up: (1) counters, (2) can't be harmed or targeted, (3) can't / must,
//     (4) combat, evasion first, (5) what it is, (6) more abilities; then
//     "+N" (CardBadges).
//   - Every picture is drawn here once, on a 24-unit box, in the sigil's ink
//     (currentColor): one stroke weight, no fill but a few dots.
//
// Which sigils a card wears is read from what the game sent (ARCH-002,
// UI-005): its keywords now (printed or given alike), and the worker's state
// fields -- never its printed text or its name. The kinds the game does not
// send yet (can't attack, goaded, detained, exerted, borrowed and the like)
// have their pictures here already; spec 0178's later steps send them.

import type { ReactNode } from "react";
import { COLOUR } from "./colours";

/** A sigil's rim (its group's colour), or the middle strip's own. */
export type SigilRim = "ice" | "orange" | "crimson" | "bone" | "block" | "tapped";

/** The column's groups, bottom up (group 1 is the counters, which are not sigils). */
export type SigilGroup = 2 | 3 | 4 | 5 | 6;

export interface SigilKind {
  /** The group it stands in (the middle strip's three have none). */
  group: SigilGroup | null;
  rim: SigilRim;
  /** Its name, as the pointing note's title. */
  name: string;
  /** The one line pointing at it says. */
  meaning: string;
  /** "ability" (printed or given) or "state" (what is happening to it). */
  is: "ability" | "state";
}

// The catalog's shield, which several pictures share.
export const SHIELD = "M12 2.5l7.5 3v5.5c0 5.2-3.3 8.8-7.5 10.5-4.2-1.7-7.5-5.3-7.5-10.5V5.5z";
// A landwalk's walking arrow under its land.
const WALK = "M3.5 20h14M15 17.5l3 2.5-3 2.5";

const dot = (cx: number, cy: number, r: number) => (
  <circle cx={cx} cy={cy} r={r} fill="currentColor" stroke="none" />
);

/** The pictures, from the approved sheet (outline style a), keyed by sigil id. */
const PICTURES: Record<string, ReactNode> = {
  // 2 -- can't be harmed or targeted
  hexproof: (
    <>
      <path d={SHIELD} />
      <circle cx="12" cy="11.5" r="3.2" />
      <path d="M7.5 16.5l9-10" />
    </>
  ),
  shroud: (
    <>
      <path d={SHIELD} />
      <path d="M8 8.5h8M8 12h8M9.2 15.5h5.6" />
    </>
  ),
  ward: (
    <>
      <path d={SHIELD} />
      <path d="M12 7.5l3.2 4-3.2 4-3.2-4z" />
    </>
  ),
  indestructible: (
    <>
      <path d="M7 3.5h10l4 5.5-9 11.5L3 9z" />
      <path d="M3 9h18M9.5 3.5L12 9l2.5-5.5M12 9v11.5" />
    </>
  ),
  umbra: (
    <>
      <ellipse cx="12" cy="4.5" rx="6.5" ry="2.2" />
      <path d="M12 9l5.5 2.2v3.6c0 3.2-2.3 5.4-5.5 6.7-3.2-1.3-5.5-3.5-5.5-6.7v-3.6z" />
    </>
  ),
  absorb: (
    <>
      <path d={SHIELD} />
      <path d="M8.5 11.5h7" />
    </>
  ),
  regen: (
    <>
      <path d={SHIELD} />
      <path d="M8.5 15c0-4 2.5-6.5 7-7-.5 4.5-3 7-7 7zM8.5 15l3.5-3.5" />
    </>
  ),
  prevent: (
    <>
      <path d={SHIELD} />
      <path d="M12 7s-3 3.6-3 5.6a3 3 0 0 0 6 0C15 10.6 12 7 12 7z" />
    </>
  ),
  phased: <rect x="5" y="3.5" width="14" height="17" rx="2" strokeDasharray="3 2.4" />,
  // 3 -- can't / must
  noattack: (
    <>
      <path d="M17 6l-.6 2.8-5.6 5.6-2.2-2.2L14.2 6.6z" />
      <path d="M7.4 11.6l4 4M9 14l-2.4 2.4" />
      <circle cx="12" cy="12" r="9.5" />
      <path d="M5.3 5.3l13.4 13.4" />
    </>
  ),
  noblock: (
    <>
      <path d="M7 7.5h10v9H7zM7 12h10M10.3 7.5V12M13.7 12v4.5" />
      <circle cx="12" cy="12" r="9.5" />
      <path d="M5.3 5.3l13.4 13.4" />
    </>
  ),
  noboth: (
    <>
      <path d="M12.5 5l-.4 2.3-3.6 3.6-1.6-1.6 3.6-3.6zM5.6 8.4l2.6 2.6" />
      <path d="M11.5 13h6v5.5h-6zM11.5 15.7h6M14.5 13v2.7" />
      <circle cx="12" cy="12" r="9.5" />
      <path d="M5.3 5.3l13.4 13.4" />
    </>
  ),
  mustattack: (
    <>
      <path d="M15 4l-.8 3.6-7.4 7.4-2.4-2.4L11.8 5.2z" />
      <path d="M3.4 11.4l5.2 5.2M5.6 14.4L3 17" />
      <path d="M19.5 6v8.5" />
      {dot(19.5, 19, 1.5)}
    </>
  ),
  lure: (
    <>
      <path d="M12 3v10" />
      <path d="M12 13a4 4 0 1 0 4 4" />
      {dot(12, 4, 1.6)}
    </>
  ),
  decayed: (
    <>
      <path d="M8 5.5a2.3 2.3 0 1 0-2.6 2.6l1 1 2.6-2.6zM16 18.5a2.3 2.3 0 1 0 2.6-2.6l-1-1-2.6 2.6z" />
      <path d="M9 7.5l3 3-1 1 3 3M15 16.5l-3-3" />
    </>
  ),
  goaded: (
    <>
      <circle cx="12" cy="12" r="7" />
      <circle cx="12" cy="12" r="2.6" />
      <path d="M12 2v4M12 18v4M2 12h4M18 12h4" />
    </>
  ),
  detained: (
    <path d="M7.5 12.5V6.8a1.4 1.4 0 0 1 2.8 0V11M10.3 10.5V5.2a1.4 1.4 0 0 1 2.8 0v5.6M13.1 10.8V6.2a1.4 1.4 0 0 1 2.8 0v6M15.9 11.5V9.4a1.4 1.4 0 0 1 2.8 0v4.4c0 4-2.8 7-6.8 7h-1c-2.8 0-4.6-1.8-5.6-3.8l-1.8-3.3a1.4 1.4 0 0 1 2.4-1.4l1.6 2.2" />
  ),
  nountap: (
    <>
      <path d="M19 12a7 7 0 1 1-2.1-5" />
      <path d="M17.5 2.5v4.5H13" />
      <path d="M4 20L20 4" />
    </>
  ),
  exerted: (
    <>
      <path d="M12 3c3 4 5 6.5 5 9.5a5 5 0 0 1-10 0C7 9.5 9 7 12 3z" />
      <path d="M12 16v-4M10 14l2 2 2-2" />
    </>
  ),
  lost: (
    <>
      <path d="M12 3v5M12 16v5M3 12h5M16 12h5M6.3 6.3l2.8 2.8M14.9 14.9l2.8 2.8M17.7 6.3l-2.8 2.8M9.1 14.9l-2.8 2.8" />
      <path d="M3.5 20.5l17-17" />
    </>
  ),
  borrowed: <path d="M3 9h13l-3.5-3.5M21 15H8l3.5 3.5" />,
  // 4 -- combat: evasion first (style a: outlines), then combat damage, then the rest
  flying: (
    <path d="M3 19c2-6 6-11 18-15-2 5-5 7-8 8 2 .3 4 0 6-1-2 3-5 5-9 5 1 .6 2.4.8 4 .6C11 19 7 20.5 3 19z" />
  ),
  menace: (
    <>
      <circle cx="7.5" cy="7" r="2.8" />
      <path d="M2.5 20v-3a5 5 0 0 1 10 0v3" />
      <circle cx="16.5" cy="7" r="2.8" />
      <path d="M11.5 20v-3a5 5 0 0 1 10 0v3" />
    </>
  ),
  fear: (
    <>
      <path d="M11 3a8 8 0 1 0 7.5 11A6.5 6.5 0 0 1 11 3z" />
      <circle cx="18" cy="18.5" r="2.3" />
      <path d="M18 14.2v1.5M18 21.3v1.2M13.8 18.5h1.5M20.8 18.5h1.4M15.3 15.8l1 1M20.7 15.8l-1 1" />
    </>
  ),
  intimidate: (
    <>
      <circle cx="8.5" cy="12" r="6" />
      <circle cx="15.5" cy="12" r="6" />
      <path d="M12 7.1a6 6 0 0 1 0 9.8 6 6 0 0 1 0-9.8z" fill="currentColor" stroke="none" />
    </>
  ),
  shadow: (
    <>
      <g strokeDasharray="2.4 2">
        <circle cx="15.5" cy="6.5" r="2.8" />
        <path d="M10.5 20v-3.5a5 5 0 0 1 10 0V20" />
      </g>
      <circle cx="9" cy="8" r="2.8" />
      <path d="M4 21v-3a5 5 0 0 1 10 0v3" />
    </>
  ),
  horsemanship: (
    <>
      <path d="M8 21l1-6.5-3.5-2.5 2-4.5L11 5l1-2.5 1.5 2.5c4 .8 6.5 4.5 6 9.5l-2.5.3-2.5-2.3-1.5 2V21" />
      {dot(13.6, 8.6, 1.1)}
    </>
  ),
  skulk: (
    <>
      <circle cx="15" cy="9.5" r="6.5" />
      {dot(13, 8.5, 1)}
      {dot(17, 8.5, 1)}
      <circle cx="5.5" cy="17.5" r="3" />
      <path d="M9.5 21.5h11" />
    </>
  ),
  mountainwalk: (
    <>
      <path d="M2.5 15.5L9 5l3.5 5.5 2-3 6.5 8z" />
      <path d={WALK} />
    </>
  ),
  forestwalk: (
    <>
      <path d="M12 2.5L7 9.5h3l-4 6h12l-4-6h3z" />
      <path d={WALK} />
    </>
  ),
  islandwalk: (
    <>
      <path d="M2.5 9c2-2 3.5-2 5.5 0s3.5 2 5.5 0 3.5-2 5.5 0M2.5 14c2-2 3.5-2 5.5 0s3.5 2 5.5 0 3.5-2 5.5 0" />
      <path d={WALK} />
    </>
  ),
  swampwalk: (
    <>
      <path d="M5 15.5c0-4 3-8 7-8s7 4 7 8z" />
      <circle cx="9.5" cy="12" r="1" />
      <circle cx="14.5" cy="12" r="1" />
      <path d={WALK} />
    </>
  ),
  plainswalk: (
    <>
      <circle cx="12" cy="10" r="3.5" />
      <path d="M12 2.5v2M12 15.5v1M4.5 10h2M17.5 10h2M6.7 4.7l1.4 1.4M15.9 4.7l-1.4 1.4" />
      <path d={WALK} />
    </>
  ),
  unblockable: (
    <>
      <path d={SHIELD} />
      <path d="M3.5 21L20.5 3" />
    </>
  ),
  firststrike: (
    <>
      <path d="M20 4l-1 4.5-8.5 8.5-3-3L16 5.5z" />
      <path d="M5.5 12.5l6 6M8 16l-4 4" />
    </>
  ),
  doublestrike: (
    <>
      <path d="M20 4l-.8 3.6-7.4 7.4-2.4-2.4L16.4 5z" />
      <path d="M4 4l.8 3.6 3.4 3.4M14.6 13l1 1M7.2 12.4l4.4 4.4M5.6 17.8l2.4-2.4M16.8 12.4l-4.4 4.4M18.4 17.8L16 15.4" />
    </>
  ),
  deathtouch: (
    <>
      <path d="M12 3c-4.4 0-7 2.8-7 6.6 0 2.3 1 3.8 2.4 4.7V18h9.2v-3.7c1.4-.9 2.4-2.4 2.4-4.7C19 5.8 16.4 3 12 3z" />
      {dot(9.3, 10, 1.7)}
      {dot(14.7, 10, 1.7)}
      <path d="M10 18v3M14 18v3" />
    </>
  ),
  trample: (
    <>
      <path d="M2.5 12h14M12.5 7l5 5-5 5" />
      <path d="M20 3v6M20 15v6" />
      <path d="M22 10.5l-1 .8M22 13.5l-1-.8" />
    </>
  ),
  lifelink: (
    <>
      <path d="M12 20.5s-7.5-4.6-7.5-10.3A4.2 4.2 0 0 1 12 7.6a4.2 4.2 0 0 1 7.5 2.6c0 5.7-7.5 10.3-7.5 10.3z" />
      <path d="M12 10.5v5.5M9.3 13.2h5.4" />
    </>
  ),
  infect: (
    <>
      <circle cx="12" cy="12" r="5.5" />
      <path d="M12 2.5v19" />
    </>
  ),
  wither: (
    <>
      <path d="M4 20c0-8 4.5-14 15-15.5C18 13 13 18.5 4 20z" />
      <path d="M4 20l8-8" />
    </>
  ),
  toxic: (
    <>
      <path d="M12 2.5S5.5 10 5.5 14.5a6.5 6.5 0 0 0 13 0C18.5 10 12 2.5 12 2.5z" />
      {dot(12, 15, 2)}
    </>
  ),
  haste: <path d="M13.5 2L5 13.5h6.2L10 22l9-12.5h-6.3L13.5 2z" />,
  vigilance: (
    <>
      <path d="M2 12s4-6.5 10-6.5S22 12 22 12s-4 6.5-10 6.5S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  reach: (
    <>
      <path d="M12 21V7M6.5 12.5L12 7l5.5 5.5" />
      <path d="M3.5 3.5h17" />
    </>
  ),
  defender: (
    <path d="M3 5.5h18v14H3zM3 10.2h18M3 14.8h18M9 5.5v4.7M15 5.5v4.7M6 10.2v4.6M12 10.2v4.6M18 10.2v4.6M9 14.8v4.7M15 14.8v4.7" />
  ),
  banding: <path d="M6 21.5V3M6 4h12l-3 4 3 4H6" />,
  bandswith: <path d="M4.5 21V4M4.5 5h7.5l-2 3 2 3H4.5M13.5 21V9M13.5 10H20l-2 3 2 3h-6.5" />,
  flanking: (
    <>
      <path d="M2.5 12h10M9 8l4 4-4 4" />
      <path d="M16.5 5v14M20.5 5v14" />
    </>
  ),
  // 5 -- what it is
  paired: (
    <>
      <path d="M10 14l4-4" />
      <path d="M8.8 11.2l-2.3 2.3a3.2 3.2 0 0 0 4.5 4.5l2.3-2.3M15.2 12.8l2.3-2.3A3.2 3.2 0 0 0 13 6l-2.3 2.3" />
    </>
  ),
  copy: (
    <>
      <rect x="8.5" y="7.5" width="11" height="13.5" rx="2" />
      <path d="M5 16.5V5a2 2 0 0 1 2-2h8.5" />
    </>
  ),
  ring: (
    <>
      <circle cx="12" cy="14" r="6.5" />
      <circle cx="12" cy="14" r="3.6" />
      <path d="M9 5.5L12 3l3 2.5" />
    </>
  ),
  leaves: (
    <path d="M6 3h12M6 21h12M7.5 3c0 5 4.5 6 4.5 9s-4.5 4-4.5 9M16.5 3c0 5-4.5 6-4.5 9s4.5 4 4.5 9" />
  ),
  classlevel: (
    <>
      <path d="M6 3h12v18l-6-4-6 4z" />
      <path d="M10 8v5M14 8v5" />
    </>
  ),
  chosen: (
    <>
      <path d="M3 12.5l9.5-9.5H21v8.5L11.5 21z" />
      <circle cx="16.5" cy="7.5" r="1.6" />
    </>
  ),
  monstrous: <path d="M6 20C8 13 10 8 15 3M10 21c2-6 4-10 9-14M3.5 15C5 11 6.5 8.5 10 5" />,
  renowned: (
    <>
      <path d="M7 20C3 16 3 9 6 5M17 20c4-4 4-11 1-15" />
      <path d="M5 9l-2-1M4.5 13l-2 0M5.5 17l-2 1M19 9l2-1M19.5 13l2 0M18.5 17l2 1" />
      <path d="M12 7l1.5 3 3.2.4-2.4 2.2.7 3.2L12 14.3l-3 1.5.7-3.2-2.4-2.2 3.2-.4z" />
    </>
  ),
  suspected: (
    <>
      <circle cx="10" cy="10" r="6" />
      <path d="M14.5 14.5L21 21" />
      <path d="M9 8.5a1.6 1.6 0 1 1 2.2 1.6c-.7.3-1.2.8-1.2 1.6M10 13.5v.1" />
    </>
  ),
  saddled: (
    <>
      <path d="M3 10c3 0 4 3 9 3s6-3 9-3c0 5-4 8-9 8s-9-3-9-8z" />
      <path d="M7 16v4M17 16v4" />
    </>
  ),
  sprocket: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" />
    </>
  ),
  // A prepared spell with no picture of its own (spec 0082's sprout, in outline).
  prepared: (
    <path d="M12 21v-9M12 14c-4 0-6-3-6-6.5 4 0 6 2.5 6 6.5M12 12c0-3.5 2-6.5 6-6.5 0 3.5-2.5 6.5-6 6.5" />
  ),
  // A sector with no letter: the three-way split it is one of.
  sector: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 12V3M12 12l7.8 4.5M12 12l-7.8 4.5" />
    </>
  ),
  // 6 -- more abilities
  more: (
    <>
      <path d="M7.5 3.5h10.5a2 2 0 0 1 2 2v1.5h-3.5M7.5 3.5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V5.5" />
      <path d="M9 9h5.5M9 12.5h5.5M9 16h3.5" />
    </>
  ),
  // the middle strip
  attacking: (
    <>
      <path d="M19 3.5l-.8 4-9 9-3.2-3.2 9-9z" />
      <path d="M4.5 12.5l7 7M7.5 16.5L3.5 20.5" />
    </>
  ),
  blocking: <path d={SHIELD} />,
  tapped: (
    <>
      <path d="M5 12a7 7 0 1 0 2-5" />
      <path d="M3.5 3.5V8H8" />
    </>
  ),
};

/**
 * Every card sigil, in the fixed order (the approved sheet's): the order of
 * this list is the order up the column within each group.
 */
export const SIGILS = Object.freeze({
  // 2 -- can't be harmed or targeted (ice): these fold last.
  hexproof: k(
    2,
    "ice",
    "Hexproof",
    "Can't be the target of spells or abilities your opponents control.",
  ),
  shroud: k(2, "ice", "Shroud", "Can't be the target of any spell or ability."),
  protection: k(
    2,
    "ice",
    "Protection",
    "Can't be blocked, targeted, damaged, enchanted or equipped by what it names.",
  ),
  ward: k(
    2,
    "ice",
    "Ward",
    "When an opponent targets it, their spell or ability is countered unless they pay the ward cost.",
  ),
  indestructible: k(2, "ice", "Indestructible", 'Damage and "destroy" effects don\'t destroy it.'),
  umbra: k(
    2,
    "ice",
    "Umbra armor",
    "If it would be destroyed, its Aura is destroyed instead and its damage is removed.",
  ),
  absorb: k(
    2,
    "ice",
    "Absorb",
    "Prevents that much of the damage each time something deals damage to it.",
  ),
  regen: k(
    2,
    "ice",
    "Regeneration shield",
    "The next time it would be destroyed this turn, it taps, leaves combat and loses its damage instead.",
    "state",
  ),
  prevent: k(
    2,
    "ice",
    "Prevent damage",
    "The next damage that would be dealt to it this turn is prevented.",
    "state",
  ),
  phased: k(
    2,
    "ice",
    "Phased out",
    "Treated as though it doesn't exist until its controller's next untap step.",
    "state",
  ),
  // 3 -- can't / must (crimson)
  noattack: k(3, "crimson", "Can't attack", "It can't attack.", "state"),
  noblock: k(3, "crimson", "Can't block", "It can't block.", "state"),
  noboth: k(3, "crimson", "Can't attack or block", "It can't attack or block.", "state"),
  mustattack: k(3, "crimson", "Must attack", "It attacks each combat if able.", "state"),
  lure: k(3, "crimson", "Must be blocked", "All creatures able to block it do so.", "state"),
  decayed: k(
    3,
    "crimson",
    "Decayed",
    "It can't block. When it attacks, it's sacrificed at end of combat.",
  ),
  goaded: k(3, "crimson", "Goaded", "It attacks each combat if able.", "state"),
  detained: k(
    3,
    "crimson",
    "Detained",
    "It can't attack or block, and its abilities can't be activated.",
    "state",
  ),
  nountap: k(
    3,
    "crimson",
    "Doesn't untap",
    "It doesn't untap during its controller's untap step.",
    "state",
  ),
  exerted: k(
    3,
    "crimson",
    "Exerted",
    "It won't untap during its controller's next untap step.",
    "state",
  ),
  lost: k(3, "crimson", "Lost all abilities", "It has no abilities while this lasts.", "state"),
  borrowed: k(3, "crimson", "Borrowed", "It goes back to its owner when this ends.", "state"),
  // 4 -- combat: evasion first (orange), combat damage (orange), the rest (bone)
  flying: k(4, "orange", "Flying", "Only creatures with flying or reach can block it."),
  menace: k(4, "orange", "Menace", "It can't be blocked except by two or more creatures."),
  fear: k(4, "orange", "Fear", "Only black or artifact creatures can block it."),
  intimidate: k(
    4,
    "orange",
    "Intimidate",
    "Only artifact creatures and creatures that share a color with it can block it.",
  ),
  shadow: k(
    4,
    "orange",
    "Shadow",
    "Only creatures with shadow can block it, and it can block only creatures with shadow.",
  ),
  horsemanship: k(4, "orange", "Horsemanship", "Only creatures with horsemanship can block it."),
  skulk: k(4, "orange", "Skulk", "Creatures with greater power can't block it."),
  mountainwalk: k(
    4,
    "orange",
    "Mountainwalk",
    "Can't be blocked while the defending player controls a Mountain.",
  ),
  forestwalk: k(
    4,
    "orange",
    "Forestwalk",
    "Can't be blocked while the defending player controls a Forest.",
  ),
  islandwalk: k(
    4,
    "orange",
    "Islandwalk",
    "Can't be blocked while the defending player controls an Island.",
  ),
  swampwalk: k(
    4,
    "orange",
    "Swampwalk",
    "Can't be blocked while the defending player controls a Swamp.",
  ),
  plainswalk: k(
    4,
    "orange",
    "Plainswalk",
    "Can't be blocked while the defending player controls a Plains.",
  ),
  unblockable: k(4, "orange", "Can't be blocked", "It can't be blocked."),
  firststrike: k(
    4,
    "orange",
    "First strike",
    "Deals combat damage before creatures without first strike.",
  ),
  doublestrike: k(
    4,
    "orange",
    "Double strike",
    "Deals both first-strike and regular combat damage.",
  ),
  deathtouch: k(4, "orange", "Deathtouch", "Any damage it deals to a creature destroys it."),
  trample: k(
    4,
    "orange",
    "Trample",
    "Combat damage beyond what kills its blockers goes on to the player or planeswalker it attacks.",
  ),
  lifelink: k(4, "orange", "Lifelink", "Damage it deals also gains its controller that much life."),
  infect: k(
    4,
    "orange",
    "Infect",
    "Deals damage to creatures as -1/-1 counters and to players as poison counters.",
  ),
  wither: k(4, "orange", "Wither", "Deals damage to creatures as -1/-1 counters."),
  toxic: k(
    4,
    "orange",
    "Toxic",
    "When it deals combat damage to a player, that player also gets that many poison counters.",
  ),
  haste: k(4, "bone", "Haste", "It can attack and tap this turn even though it just arrived."),
  vigilance: k(4, "bone", "Vigilance", "Attacking doesn't tap it."),
  reach: k(4, "bone", "Reach", "It can block creatures with flying."),
  defender: k(4, "bone", "Defender", "It can't attack."),
  banding: k(
    4,
    "bone",
    "Banding",
    "It can attack in a band with other creatures; you divide the damage dealt to its band.",
  ),
  bandswith: k(
    4,
    "bone",
    "Bands with other",
    "It can form a band only with the named kind of creature.",
  ),
  flanking: k(
    4,
    "bone",
    "Flanking",
    "A creature without flanking that blocks it gets -1/-1 until end of turn.",
  ),
  // 5 -- what it is (bone)
  paired: k(
    5,
    "bone",
    "Paired",
    "Paired with another creature; each gets the pair's bonus.",
    "state",
  ),
  copy: k(5, "bone", "Copy", "It's a copy of another card.", "state"),
  ring: k(
    5,
    "bone",
    "Ring-bearer",
    "Your Ring-bearer: legendary, and creatures with greater power can't block it (more as the Ring grows).",
    "state",
  ),
  prepared: k(5, "bone", "Prepared", "A spell waits on it.", "state"),
  leaves: k(
    5,
    "bone",
    "Leaves at end of turn",
    "It will be sacrificed or exiled at end of turn.",
    "state",
  ),
  classlevel: k(5, "bone", "Class level", "The Class is at the named level.", "state"),
  chosen: k(5, "bone", "Chosen", "The choice made for it.", "state"),
  monstrous: k(
    5,
    "bone",
    "Monstrous",
    "It has become monstrous; it can't become monstrous again.",
    "state",
  ),
  renowned: k(
    5,
    "bone",
    "Renowned",
    "It has become renowned; it can't become renowned again.",
    "state",
  ),
  suspected: k(5, "bone", "Suspected", "While suspected it has menace and can't block.", "state"),
  saddled: k(
    5,
    "bone",
    "Saddled",
    'Saddled this turn: its "while saddled" abilities work until end of turn.',
    "state",
  ),
  sector: k(5, "bone", "Sector", "The sector it's in.", "state"),
  sprocket: k(5, "bone", "Sprocket", "The sprocket the Contraption is on.", "state"),
  // 6 -- more abilities (bone)
  more: k(6, "bone", "More abilities", "Abilities that matter at one moment."),
  // the middle strip: what it's doing now
  attacking: k(null, "orange", "Attacking", "It's attacking this combat.", "state"),
  blocking: k(
    null,
    "block",
    "Blocking",
    "It's blocking the attacker it stands in line with.",
    "state",
  ),
  tapped: k(null, "tapped", "Tapped", "It's tapped.", "state"),
} satisfies Record<string, SigilKind>);

export type SigilId = keyof typeof SIGILS;

function k(
  group: SigilGroup | null,
  rim: SigilRim,
  name: string,
  meaning: string,
  is: "ability" | "state" = "ability",
): SigilKind {
  return { group, rim, name, meaning, is };
}

/** The column's order: group, then the sheet's order inside the group. */
export const SIGIL_ORDER: readonly SigilId[] = Object.freeze(
  (Object.keys(SIGILS) as SigilId[]).filter((id) => SIGILS[id].group !== null),
);

/** Where [id] stands among the column's sigils (lower is lower on the card). */
export function sigilRank(id: SigilId): number {
  const group = SIGILS[id].group ?? 9;
  return group * 1000 + SIGIL_ORDER.indexOf(id);
}

/** The rims' colours (the named list, UI-010): never gold. */
export const RIM_COLOUR: Record<SigilRim, string> = {
  ice: COLOUR.ice,
  orange: COLOUR.attack,
  crimson: COLOUR.lose,
  bone: COLOUR.bone,
  block: COLOUR.block,
  tapped: COLOUR.grey62,
};

/**
 * The 37 "summary" keyword kinds of the Gate 7 count (proposal B4): abilities
 * that matter at one moment, which share the one "more abilities" sigil with
 * their number (Decision 49). Forge's keyword names, lower case.
 */
export const SUMMARY_KEYWORDS: readonly string[] = Object.freeze([
  "afflict",
  "afterlife",
  "annihilator",
  "battle cry",
  "bushido",
  "cumulative upkeep",
  "dethrone",
  "double team",
  "echo",
  "enlist",
  "evolve",
  "exalted",
  "extort",
  "fading",
  "firebending",
  "frenzy",
  "graft",
  "haunt",
  "increment",
  "ingest",
  "melee",
  "mentor",
  "mobilize",
  "modular",
  "myriad",
  "persist",
  "phasing",
  "poisonous",
  "provoke",
  "prowess",
  "rampage",
  "renown",
  "soulshift",
  "training",
  "undying",
  "unleash",
  "vanishing",
]);

/** A keyword title of the summary kinds ("Bushido 2", "Echo {2}{R}"), else false. */
export function isSummaryKeyword(title: string): boolean {
  const t = title.toLowerCase().trim();
  return SUMMARY_KEYWORDS.some((name) => t === name || t.startsWith(`${name} `));
}

/** The Greek letter of a sector (Forge's "Alpha", "Beta", "Gamma"). */
export function sectorLetter(sector: string): string {
  const s = sector.toLowerCase();
  if (s.startsWith("alpha")) return "α";
  if (s.startsWith("beta")) return "β";
  if (s.startsWith("gamma")) return "γ";
  return sector.slice(0, 1).toUpperCase();
}

/**
 * A sigil's picture on its 24-unit box, in its ink. [colours]: protection's
 * dot takes the colour it names (W U B R G); none is a white dot. [letter]: a
 * sector's Greek letter in place of a picture.
 */
export function SigilPicture({
  id,
  colours,
  letter,
}: {
  id: SigilId;
  colours?: readonly string[] | undefined;
  letter?: string | undefined;
}) {
  let body: ReactNode = PICTURES[id] ?? null;
  if (id === "protection") body = protectionPicture(colours ?? []);
  if (letter !== undefined)
    body = (
      <text
        x="12"
        y="17.5"
        textAnchor="middle"
        fill="currentColor"
        stroke="none"
        style={{ fontFamily: "var(--pa-card)", fontWeight: 700, fontSize: 16 }}
      >
        {letter}
      </text>
    );
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {body}
    </svg>
  );
}

/** Protection's mana colours, as its dot takes them. */
const MANA: Record<string, string> = {
  W: COLOUR.gold88d,
  U: COLOUR.blue50,
  B: COLOUR.mauve28,
  R: COLOUR.red49b,
  G: COLOUR.green51,
};

/** The shield with a dot in the colour it names (two or more: the dot split in upright bands). */
function protectionPicture(colours: readonly string[]): ReactNode {
  const ring = { stroke: "currentColor", strokeWidth: 1.2 };
  if (colours.length <= 1)
    return (
      <>
        <path d={SHIELD} />
        <circle
          cx="12"
          cy="11.5"
          r="3.6"
          fill={colours.length === 1 ? MANA[colours[0]!] : COLOUR.white}
          {...ring}
        />
      </>
    );
  const id = (i: number) => `bf-sigil-pro-${colours.join("")}-${i}`;
  const w = 7.2 / colours.length;
  return (
    <>
      <path d={SHIELD} />
      <defs>
        {colours.map((c, i) => (
          <clipPath key={c} id={id(i)}>
            <rect x={8.4 + i * w} y="7" width={w} height="9" />
          </clipPath>
        ))}
      </defs>
      {colours.map((c, i) => (
        <circle
          key={c}
          cx="12"
          cy="11.5"
          r="3.6"
          fill={MANA[c]}
          stroke="none"
          clipPath={`url(#${id(i)})`}
        />
      ))}
      <circle cx="12" cy="11.5" r="3.6" fill="none" {...ring} />
    </>
  );
}
