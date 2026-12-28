// The battlefield layout — PHASE_07 §7.5–§7.12, §7.52a, §7.58;
// docs/architecture/BATTLEFIELD_LAYOUT_CONTRACT.md as amended by spec 0040;
// docs/architecture/BATTLEFIELD_RENDERING.md §3–§4.
//
//   layout(input, viewport) -> where every object sits
//
// PURE. No DOM, no clock, no randomness, no stored state: the same
// (state, viewport, viewer) always gives the same boxes (§7.6). It
// positions what it is handed and decides nothing about the game
// (§6.50): which line a card is in follows Forge's own `kind`, and the
// order within a line follows Forge's own entry timestamp.
//
// The renderer applies it, the overlays read it, the tests assert it.
// Nothing else positions a card.

// --- the lines (spec 0040) ---------------------------------------------------

/**
 * Spec 0040 (owner 2026-10-30, replacing the contract's six fixed boxes a
 * side): each side of the table is a band of LINES running the whole play
 * width, and a line holds one kind only -- creatures nearest the middle,
 * then everything else, then lands at the player's own edge.
 *
 * The opponent's band, as fractions of the board's height; the viewer's is
 * its mirror about y = 0.5. It is what the contract's three rows covered,
 * so a full-size line is one of those rows -- except that since spec 0059
 * it reaches on to the land line's edge, LAND_GAP from the hand (BAND_EDGE),
 * so the land line sits lower; the lines from the middle are where they were.
 *
 * Spec 0059 (owner 2026-11-07): before a side shrinks for want of lines, the
 * other permanents share a line, each kind from its own end (planShared).
 *
 * Spec 0150 (owner 2026-12-04, "D+F", "Tokens by the lands", "Normal +
 * Compact 75%"): the other (noncreature) permanents no longer take a centred
 * line of their own under the creatures. They gather at the RIGHT end of the
 * land row, as many as fit beside the lands without costing the lands any
 * room (planRegionSide); the rest stand right-aligned at the right end of the
 * middle line, sharing it with the creatures' last row with a gap. Creature
 * rows fill one at a time (fillFirst). A side has two sizes, 100% and 75%.
 */
import { UI_BASE_HEIGHT } from "./uiScale";
import {
  handCornerKeep,
  handKeep,
  handRightKeep,
  rightEdge,
  withCompanions,
  type CompanionSides,
} from "./companion";
import { LAYER } from "../look/layers";
import type { GivenBy } from "../../match/board";
import type { CardStates, StatePeople } from "../../cards/cardStates";

const HALF_TOP = 0.0964;
const HALF_BOTTOM = 0.3642 + 0.1333;
const LINE_PITCH = 0.2302 - HALF_TOP; // of board height, between line tops, at full size

export type Side = "viewer" | "opponent";
export type Kind = "creature" | "land" | "other";
/** A line: its side, its kind, and its place among that kind's lines
 * (1 = nearest the middle for creatures, at the edge for lands; spec 0150:
 * the rest's 1 is the land row's end, at the edge, and 2 on are nearer the
 * middle). */
export type RowId = `${Side}:${Kind}-${number}`;

/**
 * Spec 0150 (owner 2026-12-04, "Normal + Compact 75%", replacing spec 0040's
 * 100/90/80/75/70): a side's cards are Normal or Compact, nothing between.
 * 75% is where a fourth line opens, so Compact holds a whole line more.
 */
export const SIZE_STEPS = [1, 0.75] as const;
/** A side goes Compact when a Normal layout would show less than this share of a card. */
export const SHOW_MIN = 0.5;
/**
 * A side returns to Normal only when every card would show this much (spec
 * 0040's hysteresis, kept by spec 0150), so one card coming and going at the
 * boundary never flips the size.
 */
export const GROW_SHOW = 0.6;

const ZONE_H = 0.1333; // of board height (2/15): a line at full size
const CARD_H_OF_ZONE = 0.9479;
const CARD_ASPECT = 0.7143; // w / h, 5:7
const INSET = 0.00347; // of board height: the minimum gap and the line inset
const REFERENCE_PITCH = 0.09375; // of board height; = card width + minimum gap
const SLIVER = 0.33; // of card width (§7.51 decision 1): the least ever showing
const RAIL_X = 0.8529; // the rail starts here on the 16:9 board
const HAND_BASELINE = 0.9167; // of board height: the top of a resting hand card
/**
 * Spec 0059 item 11 (owner 2026-11-07, Option 1 "lands lower"): the land
 * line's bottom edge sits this far above the hand's resting top (4 px at
 * 1920x1080, scaling with the board's height like everything else); the
 * other player's mirrors it. It was 0.0131 (14 px; a land's edge 18 px)
 * when the band ended at the contract's third row. The band reaches this
 * far on the player's edge only: the lines from the middle are unchanged,
 * and a tapped land's corner stays inside its line, so nothing of a land
 * touches the hand fan (layout.test.ts "the land line").
 */
export const LAND_GAP = 4 / UI_BASE_HEIGHT;
/** Where each side's band ends at the player's edge (the opponent's top). */
export const BAND_EDGE = 1 - (HAND_BASELINE - LAND_GAP);
// From the canvas (a 1600x900 board), as fractions of its height:
const HAND_DIP = 5 / 900; // per card from the middle of the hand
const HAND_TILT = 2.4; // degrees per card from the middle of the hand
const HAND_PITCH = 0.78; // of card width
/** Spec 0040: 5 degrees (was 15), so a tapped card fits its line and
 * nothing of it is cut. */
export const TAPPED_TILT = 5;
/**
 * Spec 0188 (owner 2026-12-11, by prompt) -- while blocks are set, the gap
 * between a fight's blockers and its attacker across the middle opens to
 * this (28 px at 1920x1080), so the blue tether's curves and shield show.
 */
export const FIGHT_GAP = 28 / UI_BASE_HEIGHT;
/**
 * Phase 10 A-17 (owner 2026-11-06, Amendment 9): an attached card is a TAB
 * on its host's right edge, the card's full height, this wide (of the card's
 * height: the old name tag's height). The host's slot is wider by its tabs,
 * so the cards beside it make room; past TAB_FAN the tabs fan over each
 * other in the room of TAB_FAN, plus FAN_EXTRA.
 */
export const TAB_W = 0.12;
export const TAB_FAN = 4;
export const FAN_EXTRA = 0.045;

/** The room n tabs take beside their host, as a share of the card's height. */
export function tabRoom(n: number): number {
  if (n <= 0) return 0;
  return n <= TAB_FAN ? n * TAB_W : TAB_FAN * TAB_W + FAN_EXTRA;
}

/** Where the i-th of n tabs starts, from the host's right edge, as a share
 * of the card's height (they fan past TAB_FAN). */
export function tabAt(i: number, n: number): number {
  if (n <= TAB_FAN) return i * TAB_W;
  return (i * (tabRoom(n) - TAB_W)) / (n - 1);
}

/** Where a tapped card and a hand card rotate about, as CSS
 * transform-origin percentages of the card box. */
export const TAPPED_ORIGIN = { x: 0.5, y: 0.92 } as const;
export const HAND_ORIGIN = { x: 0.5, y: 1.2 } as const;
/** Spec 0031 — the opponent's hand turns about a point above its cards. */
export const OPPONENT_HAND_ORIGIN = { x: 0.5, y: -0.2 } as const;

// --- inputs and outputs ---------------------------------------------------

/** What layout needs to know about a permanent. A subset of the Phase 6
 * snapshot card (frontend/src/match/board.ts), so any snapshot card fits. */
export interface LayoutCard {
  id: string;
  /** The controller's seat (Phase 6 `seat`). */
  seat: number;
  name: string;
  /** Forge's precedence already: creature, else land, else other
   * (ViewerSnapshot.kindOf). "unknown" falls back to other (§7.10). */
  kind: string;
  types: string;
  tapped: boolean;
  attacking: boolean;
  blocking: boolean;
  sick: boolean;
  faceDown: boolean;
  known: boolean;
  power: number | null;
  toughness: number | null;
  /** Spec 0243 -- it dies by its power (Zilortha): what is left to deal. */
  dies?: { at: number; left?: number } | undefined;
  keywords: readonly string[];
  counters: readonly { name: string; count: number }[];
  attachedTo: string | null;
  /** Spec 0100, item 6 -- an Aura on a player (a Curse): the seat it enchants. */
  attachedToPlayer?: number;
  /** Forge's entry timestamp (§7.61 B11). Absent until the worker sends
   * it; the snapshot's own order (Forge's zone order) is used instead. */
  enteredAt?: number;
  /** A token (§7.61 B12). Absent until the worker sends it: then no
   * token piles. */
  token?: boolean;
  /**
   * Spec 0070 -- picked to pay a cost not yet paid: it stands apart from its
   * pile (so it can be marked, and clicked to take it back); "lean" -- picked
   * to tap -- it leans as a tapped card does (TAPPED_TILT), never sideways.
   */
  paying?: "lean" | "mark";
  /**
   * Spec 0079 (owner) -- the place of a permanent that has left while a
   * spell still aims at it, held empty: drawn alone, never in a pile.
   */
  held?: boolean;
  /**
   * Spec 0003 — what this attacker attacks ("player:2", "card:N"), set
   * only while it is attacking and unblocked: such identical attackers
   * pile together, one card and one fire line.
   */
  attackPile?: string;
  /** Spec 0037 — the attacker this blocker blocks (the first, when it
   * blocks several): Phase 10 A-12, it stands facing it. */
  blocks?: string;
  /** Spec 0036 — facts a stack compares (absent: as if none). */
  damage?: number;
  ringBearer?: boolean;
  sector?: string | null;
  sprocket?: number | null;
  /** Spec 0080 -- phased out, or holding regeneration shields: a stack compares these too. */
  phasedOut?: boolean | undefined;
  shields?: number | undefined;
  /** Spec 0101 -- a 'prevent the next N damage' shield: a stack compares it too. */
  preventNext?: number | undefined;
  /** Spec 0085 -- gained keywords, a given "can't be blocked", lost abilities: a stack compares these too. */
  gained?: readonly string[] | undefined;
  unblockable?: boolean | undefined;
  /** Spec 0178 -- haste matters this turn: the haste sigil where the zZz would be. */
  hasty?: boolean | undefined;
  /** Spec 0182 -- which other card gives it what: a stack compares these too. */
  givenBy?: readonly GivenBy[] | undefined;
  /** Spec 0186 -- its states (state sigils), and who is who for their notes: a stack compares them too. */
  states?: CardStates | undefined;
  statePeople?: StatePeople | undefined;
  /** Spec 0256 (item 13) -- a copy, of what (when sent), and prepared: a stack compares them. */
  copy?: boolean | undefined;
  copyOf?: string | undefined;
  prepared?: object | undefined;
  lostAbilities?: boolean | undefined;
  /**
   * Spec 0085 (4 A) -- the exiled cards it holds: each a picture tab on its
   * right edge, after any Aura and Equipment tabs, so its slot is wider by
   * them (A-17's room) and it never stacks.
   */
  holding?: readonly { id: string }[] | undefined;
  /**
   * Spec 0111 -- soulbond: its partner's id. A paired card stands alone (never
   * in a pile): pointing at it lights its own partner, and the link is its own.
   */
  pairedWith?: string | undefined;
}

export interface LayoutInput {
  battlefield: readonly LayoutCard[];
  /** The viewer's own hand, in Forge's order. */
  hand: readonly { id: string }[];
  /** Spec 0031 — the opponent's hand: a back for each hidden card, the
   * card for one shown to the viewer. */
  opponentHand?: readonly { id: string }[];
  /** Whose view this is (§7.12: the layout is per viewer). */
  viewerSeat: number;
  /**
   * Spec 0040 — each side's card size in the layout before this one. A side
   * grows back only with room to spare (GROW_SHOW), so one card coming and
   * going never makes it jump between sizes. Passed in, never stored here.
   */
  previousScale?: Partial<Record<Side, number>>;
  /**
   * Spec 0087 -- how far each side's fan of cards from the piles reaches
   * into the table from the column (pileFan.ts fanReach): that side's hand
   * closes up rather than reach under it. Absent: nothing to keep clear.
   */
  keepRight?: Partial<Record<Side, number>> | undefined;
  /**
   * Spec 0215 (Decision 90, S2 B) -- the sides with a companion waiting
   * beside their plate (companion.ts): the layout's geometry carries each
   * one's box, that side's lines end left of it and its hand closes up.
   */
  companions?: CompanionSides | undefined;
  /** Spec 0250 -- your plate has a Sideboard pile: its row holds four, not three. */
  sideboard?: boolean | undefined;
  /**
   * Spec 0093 -- each side's land row as the layout before this one left it
   * (Layout.lands): its places and its tapped group, so a land that taps
   * leaves every other pile where it was. Passed in, never stored here.
   */
  previousLands?: Partial<Record<Side, LandRow>> | undefined;
  /**
   * Spec 0093 -- the turn of each side's latest untap step, given while it
   * is that side's turn: a row remembered from an earlier turn re-packs (the
   * tidy-up). Absent for a side: its row is kept as it was.
   */
  landTurns?: Partial<Record<Side, number>> | undefined;
  /**
   * Spec 0096 -- the layout before this one: a place whose members, tabs and
   * box are unchanged keeps that layout's Slot and Box objects (and a line
   * its Line), so what the board drew from them can be kept as it is.
   * Passed in, never stored here; it changes no number.
   */
  previousLayout?: Pick<Layout, "slots" | "boxes" | "lines"> | null | undefined;
  /**
   * Spec 0150 (stickiness) -- each side's noncreatures that stood on a middle
   * line in the layout before (Layout.overflow): one of them moves back to
   * the land row only with a card's room to spare. Passed in, never stored
   * here; absent, every noncreature goes where it fits best.
   */
  previousOverflow?: Partial<Record<Side, readonly string[]>> | undefined;
  /**
   * Spec 0256 (item 7) -- each side's piles (all but its lands) in the order
   * the layout before this one gave them (Layout.order): a pile keeps its
   * place when one of its cards taps or leaves. Passed in, never stored here;
   * absent, arrival order.
   */
  previousOrder?: Partial<Record<Side, readonly PilePlace[]>> | undefined;
}

/** Spec 0256 -- one pile (or single) in a side's order: what it is, and who is in it. */
interface PilePlace {
  key: string;
  ids: readonly string[];
}

/**
 * Spec 0093 -- a side's land row, remembered between layouts: `places` are
 * the untapped piles' places, nearest the anchor first (a place whose pile
 * has emptied is held until the tidy-up); `ends` the tapped group's, at the
 * row's far (left) end, in the order they joined. Each is a slot's key.
 */
interface LandRow {
  turn?: number | undefined;
  places: readonly string[];
  ends: readonly string[];
  /** Each land's slot key, so a held spot (spec 0079) takes its card's place. */
  at: Readonly<Record<string, string>>;
  /**
   * Spec 0256 (item 2) -- how many tapped piles the side's other permanents
   * leave room for beside the row: set at the tidy-up, more only as lands come.
   */
  room: number;
}

export interface Viewport {
  width: number;
  height: number;
}

/** A card's place, in CSS px for this viewport. `x`, `y`, `w`, `h` are
 * the UNROTATED box; `rotation` (degrees) turns it about its origin
 * (TAPPED_ORIGIN or HAND_ORIGIN). Larger `z` is drawn on top. */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
  scale: number;
  rotation: number;
  z: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** One place in a line: a single permanent (with whatever is attached to
 * it) or a pile of identical ones (§7.58). */
export interface Slot {
  row: RowId;
  /** Every object in the slot's pile, oldest first; one for a single. */
  ids: string[];
  /** Its Auras and Equipment, oldest first; drawn as tabs on its side
   * (Phase 10 A-17; they were AMENDMENT 4's name tags). */
  attached: string[];
  box: Box;
  /** Phase 10 A-12 — a blocker standing facing its attacker (the
   * attacker's slot lead), in its own side's front line, across the middle. */
  faces?: string;
}

export interface Geometry {
  width: number;
  height: number;
  cardW: number;
  cardH: number;
  inset: number;
  referencePitch: number;
  /** Everything left of the rail; the lines stretch across it (§7.52a L1). */
  play: Rect;
  rail: Rect;
  /** Spec 0040 — each side's band of lines. */
  halves: Record<Side, Rect>;
  /** A full-size line's height, and the step between line tops. */
  lineH: number;
  linePitch: number;
  handTop: number;
  /**
   * Spec 0215 (Decision 90, S2 B) -- each companion waiting beside its
   * plate, where it stands (companion.ts): the table keeps it clear. Absent:
   * none waits.
   */
  companions?: Partial<Record<Side, Rect>>;
  /** Spec 0250 -- your plate's row of piles has the Sideboard as its fourth (motion.ts anchors). */
  sideboard?: boolean;
}

/** Spec 0040 — one line as laid out: one kind, at its side's size. */
export interface Line {
  id: RowId;
  side: Side;
  kind: Kind;
  /** Its stretch of the line: the whole play width, or (shared) one kind's end of it. */
  rect: Rect;
  scale: number;
  /** Spec 0059 — two kinds share this line, each from its own end: this is one's stretch. */
  shared?: boolean;
}

export interface Layout {
  geometry: Geometry;
  /** Every placed object: permanents, pile members, attachments and the
   * viewer's hand. Pile members share their pile's box. */
  boxes: Map<string, Box>;
  slots: Slot[];
  /** Which line each battlefield object is in. */
  rowOf: Map<string, RowId>;
  /** Spec 0040 — the lines in use, and each side's card size. */
  lines: Line[];
  scales: Record<Side, number>;
  /** Spec 0059 — which line each side's other permanents share, if any. */
  sharing: Record<Side, Sharing | null>;
  /** Sides ("viewer", "opponent") whose cards show less than the minimum
   * sliver even at the smallest size. */
  overcrowded: string[];
  /** Spec 0093 -- each side's land row, for the next layout's previousLands. */
  lands: Record<Side, LandRow>;
  /**
   * Spec 0150 -- each side's noncreatures on a middle line (not at the land
   * row's end), every pile member: the next layout's previousOverflow.
   */
  overflow: Record<Side, string[]>;
  /** Spec 0256 -- each side's piles in order, for the next layout's previousOrder. */
  order: Record<Side, PilePlace[]>;
}

// --- geometry ---------------------------------------------------------------

/**
 * The fixed geometry for a viewport. Card size follows the HEIGHT; the
 * rail's width follows the height too (§7.52a L2); the lines stretch
 * across whatever width is left (§7.52a L1).
 */
export function geometry(viewport: Viewport): Geometry {
  const { width, height } = viewport;
  const railW = (1 - RAIL_X) * (16 / 9) * height;
  const playW = Math.max(0, width - railW);
  const zoneH = ZONE_H * height;
  // Spec 0059: from the middle out to the land line's edge near the hand.
  const half = (HALF_BOTTOM - BAND_EDGE) * height;
  const cardH = CARD_H_OF_ZONE * zoneH;
  return {
    width,
    height,
    cardH,
    cardW: CARD_ASPECT * cardH,
    inset: INSET * height,
    referencePitch: REFERENCE_PITCH * height,
    play: { x: 0, y: 0, w: playW, h: height },
    rail: { x: playW, y: 0, w: railW, h: height },
    halves: {
      opponent: { x: 0, y: BAND_EDGE * height, w: playW, h: half },
      viewer: { x: 0, y: (1 - HALF_BOTTOM) * height, w: playW, h: half },
    },
    lineH: zoneH,
    linePitch: LINE_PITCH * height,
    handTop: HAND_BASELINE * height,
  };
}

// --- membership -------------------------------------------------------------

export function kindOf(card: LayoutCard): Kind {
  if (card.kind === "creature") return "creature";
  if (card.kind === "land") return "land";
  return "other";
}

/**
 * Spec 0150 (owner 2026-12-04, "Tokens by the lands") -- the order in which a
 * side's other (noncreature) permanents reach the land row's right end, from
 * the lands outward: 0 tokens (Treasure, Food, Clue...), 1 the other
 * noncreature artifacts and enchantments (an uncrewed Vehicle, a face-down
 * card, a Curse...), 2 planeswalkers and battles -- last, so on a crowded side
 * they are the ones at the middle line's right end, nearest the creatures.
 * Oldest first within a rank. Read from the snapshot's own type line (its main
 * types, before the dash) and token flag; no rule is applied here. Which kind
 * a card is (creature, land, other) stays the worker's (kindOf).
 */
export function regionRank(card: LayoutCard): 0 | 1 | 2 {
  const main = card.types.split(/\s[—–-]\s/)[0] ?? "";
  if (/\b(Planeswalker|Battle)\b/.test(main)) return 2;
  return card.token === true ? 0 : 1;
}

/**
 * Combat, as layout needs it (spec 0003, spec 0037, Phase 10 A-12):
 * unblocked attackers say what they attack, so identical ones pile (one
 * card, one fire line); a blocker says the attacker it stands facing (the
 * first, if it blocks several). The board and its tests both lay out
 * through this, so they agree.
 */
export function inCombat<C extends LayoutCard>(
  battlefield: readonly C[],
  combat: {
    attackers: readonly { id: string; target: { player: number } | { object: string } }[];
    blocks: readonly { blocker: string; attacker: string }[];
  },
): C[] {
  const aims = new Map(
    combat.attackers.map((a) => [
      a.id,
      "player" in a.target ? `player:${a.target.player}` : a.target.object,
    ]),
  );
  const blocked = new Set(combat.blocks.map((b) => b.attacker));
  const blocking = new Map<string, string[]>();
  for (const b of combat.blocks) {
    blocking.set(b.blocker, [...(blocking.get(b.blocker) ?? []), b.attacker]);
  }
  return battlefield.map((card) => {
    const blocks = blocking.get(card.id);
    if (blocks?.length) return { ...card, blocks: blocks[0]! };
    return card.attacking && aims.has(card.id) && !blocked.has(card.id)
      ? { ...card, attackPile: aims.get(card.id)! }
      : card;
  });
}

/** Spec 0036 — at most this many cards to a stack; the next starts another. */
const PILE_MAX = 15;

/**
 * Spec 0036 — everything a stack compares: two cards stack only when all
 * of it matches, so a stack never hides a difference that could change a
 * choice. Artwork is not compared (two printings of one card stack).
 */
function identity(card: LayoutCard): string {
  return JSON.stringify([
    card.seat,
    card.name,
    card.token === true,
    // Spec 0256 (item 13) -- a copy piles only with copies of the same card, a
    // prepared creature only with prepared ones: each keeps its mark.
    card.copy === true,
    card.copyOf ?? null,
    card.prepared !== undefined,
    card.types,
    card.power,
    card.toughness,
    [...card.keywords].sort(),
    card.tapped,
    card.sick,
    card.counters.map((c) => `${c.name}:${c.count}`).sort(),
    card.damage ?? 0,
    card.dies?.left ?? null,
    card.ringBearer ?? false,
    card.sector ?? null,
    card.sprocket ?? null,
    card.phasedOut === true,
    card.shields ?? 0,
    card.preventNext ?? 0,
    [...(card.gained ?? [])].sort(),
    card.unblockable === true,
    card.hasty === true,
    JSON.stringify(card.givenBy ?? []),
    card.lostAbilities === true,
    JSON.stringify(card.states ?? null),
    card.statePeople ? `${card.statePeople.owner}:${card.statePeople.controller}` : "",
  ]);
}

/**
 * Which stack a card belongs to, or null for a card that stands alone.
 *
 * Spec 0036 (owner 2026-10-29, replacing §7.58 / §7.52a L5 / L8's "basic
 * lands and tokens only"): any identical cards stack -- `identity` says
 * what identical means. Alone: a face-down card, anything with an
 * attachment or attached, and a blocker that faces no attacker.
 *
 * Attacking (spec 0003): unblocked attackers of the same thing stack, as
 * `attackPile` says. A blocked attacker stacks with the attackers its
 * twins are, blocked by twins of its blockers (spec 0037: identical pairs
 * stack); `riders` are its blockers (Phase 10 A-12: they stand facing it).
 */
function pileKey(
  card: LayoutCard,
  attachedHosts: ReadonlySet<string>,
  riders: readonly LayoutCard[] | undefined,
): string | null {
  if (card.faceDown || !card.known) return null;
  if (card.paying || card.held) return null;
  if ((card.holding?.length ?? 0) > 0) return null;
  if (card.pairedWith) return null;
  if (card.attachedTo !== null || attachedHosts.has(card.id)) return null;
  if (card.blocking) return null;
  if (riders) {
    // A blocker with its own tabs, or attached, stands alone: so its attacker does.
    if (riders.some((r) => r.attachedTo !== null || attachedHosts.has(r.id))) return null;
    return JSON.stringify(["pair", identity(card), riders.map(identity).sort()]);
  }
  if (card.attacking && card.attackPile === undefined) return null;
  return JSON.stringify([card.attacking ? card.attackPile : null, identity(card)]);
}

/** [riders] in the order of the twins they have in [lead] (the same cards, one for one). */
function matchRiders(lead: readonly LayoutCard[], riders: readonly LayoutCard[]): LayoutCard[] {
  const left = [...riders];
  return lead.map((card) => {
    const key = identity(card);
    return left.splice(
      left.findIndex((r) => identity(r) === key),
      1,
    )[0]!;
  });
}

/**
 * Spec 0256 (item 7) -- [now], in the order [before] had them. Each pile of
 * before leaves its place to one pile of now: the one that is still the same
 * (its key), else the one with the most of its cards. The cards that left it
 * stand right after it; a newcomer stands last. Ties go to arrival order.
 */
function keepOrder<P extends PilePlace>(now: readonly P[], before: readonly PilePlace[]): P[] {
  const wasIn = new Map(before.flatMap((p, i) => p.ids.map((id) => [id, i] as const)));
  // Spec 0079: a held spot stands where the card it is held for stood.
  const from = new Map(
    now.map((p) => [
      p,
      p.ids.flatMap((id) => wasIn.get(id) ?? wasIn.get(id.replace(/^held:/, "")) ?? []),
    ]),
  );
  const shared = (p: P, i: number) => from.get(p)!.filter((at) => at === i).length;
  const heirOf = new Map<P, number>();
  const left = new Set(before.keys());
  for (const same of [true, false]) {
    for (const i of left) {
      const heir = now
        .filter((p) => !heirOf.has(p) && shared(p, i) > 0 && (!same || p.key === before[i]!.key))
        .reduce<P | null>((best, p) => (best && shared(best, i) >= shared(p, i) ? best : p), null);
      if (!heir) continue;
      heirOf.set(heir, i);
      left.delete(i);
    }
  }
  const place = (p: P) =>
    heirOf.get(p) ?? (from.get(p)!.length > 0 ? Math.min(...from.get(p)!) + 0.5 : before.length);
  return now
    .map((p, i) => ({ p, i, at: place(p) }))
    .sort((a, b) => a.at - b.at || a.i - b.i)
    .map(({ p }) => p);
}

/**
 * Phase 10 A-12 (owner 2026-11-06, Amendment 15): place each attacker's
 * blockers side by side, centred under (or over) it, in the defender's
 * front line: `groups` are the attackers' centres and, per blocker slot,
 * its width; `step` is the gap between two cards. Left to right, a group
 * that would overlap the one before moves along; past the line's right
 * edge they all move back. Null when they cannot fit side by side at all
 * (the line then squeezes them as any line, §3).
 */
function faceBlockers(
  groups: readonly { centre: number; widths: readonly number[] }[],
  step: number,
  x0: number,
  x1: number,
): number[][] | null {
  const width = (g: { widths: readonly number[] }) =>
    g.widths.reduce((n, w) => n + w, 0) + step * Math.max(0, g.widths.length - 1);
  const lefts = groups.map((g) => g.centre - width(g) / 2);
  for (let i = 0; i < groups.length; i++) {
    const before = i > 0 ? lefts[i - 1]! + width(groups[i - 1]!) + step : x0;
    lefts[i] = Math.max(lefts[i]!, before);
  }
  for (let i = groups.length - 1; i >= 0; i--) {
    const after = i < groups.length - 1 ? lefts[i + 1]! - step : x1;
    lefts[i] = Math.min(lefts[i]!, after - width(groups[i]!));
  }
  if (groups.length > 0 && lefts[0]! < x0 - 0.5) return null;
  return groups.map((g, i) => {
    let x = lefts[i]!;
    return g.widths.map((w) => {
      const at = x;
      x += w + step;
      return at;
    });
  });
}

// --- the overflow ladder (spec 0040) -----------------------------------------

/**
 * How far a tilted card reaches past its upright box, left and right,
 * for a card of size w x h tilted TAPPED_TILT degrees about
 * TAPPED_ORIGIN. Computed from the rotation, not estimated: at 5 degrees
 * it is a few percent of a card each way.
 */
export function tiltOverhang(w: number, h: number): { left: number; right: number } {
  const t = (TAPPED_TILT * Math.PI) / 180;
  const px = TAPPED_ORIGIN.x * w;
  const py = TAPPED_ORIGIN.y * h;
  const xs = [
    [0, 0],
    [w, 0],
    [0, h],
    [w, h],
  ].map(([x, y]) => px + (x! - px) * Math.cos(t) - (y! - py) * Math.sin(t));
  return { left: Math.max(0, -Math.min(...xs)), right: Math.max(0, Math.max(...xs) - w) };
}

/** One line's cards placed: each upright box's left edge, and the least
 * share of any card's width left showing (1 when nothing overlaps). */
interface LinePlan {
  xs: number[];
  showing: number;
  /** How wide the line's cards are drawn, tilt included, from the first's left. */
  used: number;
  /**
   * Spec 0093 -- the share that sizes the side, when not `showing`: a land
   * row's untapped places (its tapped group may close up further).
   */
  fit?: number;
  /**
   * Spec 0256 (item 2) -- the least share its untapped places show, the first
   * tapped one's step among them: how far the tapped group closes up is left out.
   */
  open?: number;
}

/**
 * Lay one line's slots from x0 to x1 at scale s: one reference pitch apart
 * plus the tilt room a tapped card needs (PHASE 7 AMENDMENT 3: while a line
 * has room, a tapped card overlaps nothing); past the line's width every
 * gap squeezes by one factor, so cards overlap evenly -- except the step
 * after a card with tabs, which keeps that card and its tabs whole (spec
 * 0085 4 A), the others squeezing further. Creature and front lines are
 * centred on the table (`centred`); the rest stand right-aligned (spec
 * 0150); lands are laid by planLandLine (spec 0093).
 */
function planLine(
  tapped: readonly boolean[],
  x0: number,
  x1: number,
  s: number,
  g: Geometry,
  centred: boolean,
  /** Phase 10 A-17: each slot's tab room at full size, in pixels. */
  extra: readonly number[] = [],
  /** Phase 10 A-12: room before each slot (half its blockers' row), at full size. */
  pre: readonly number[] = [],
): LinePlan {
  const n = tapped.length;
  if (n === 0) return { xs: [], showing: 1, used: 0 };
  const w = g.cardW * s;
  const { left: L, right: R } = tiltOverhang(w, g.cardH * s);
  const at: number[] = [];
  const reach: number[] = [];
  let offset = (pre[0] ?? 0) * s;
  for (let i = 0; i < n; i++) {
    if (i > 0)
      offset +=
        g.referencePitch * s +
        (extra[i - 1] ?? 0) * s +
        (pre[i] ?? 0) * s +
        (tapped[i - 1] ? R : 0) +
        (tapped[i] ? L : 0);
    at.push(offset);
    reach.push(w + (extra[i] ?? 0) * s + (tapped[i] ? R : 0));
  }
  const lead = tapped[0] ? L : 0;
  const avail = x1 - x0;
  // Spec 0085 (4 A) and A-17 -- a card with tabs is never overlapped by
  // the card after it, squeezed or not: that step keeps the whole card and
  // its tabs (its floor); the other steps squeeze further to make room.
  const floor = at.map((a, i) => {
    if (i === 0 || !((extra[i - 1] ?? 0) > 0)) return 0;
    const whole =
      w +
      (extra[i - 1] ?? 0) * s +
      (pre[i] ?? 0) * s +
      (tapped[i - 1] ? R : 0) +
      (tapped[i] ? L : 0);
    return Math.min(whole, a - at[i - 1]!);
  });
  const placed = (sq: number) => {
    const xs = [at[0]! * sq];
    for (let i = 1; i < n; i++)
      xs.push(xs[i - 1]! + Math.max((at[i]! - at[i - 1]!) * sq, floor[i]!));
    return xs;
  };
  const reachOf = (xs: readonly number[]) => lead + Math.max(...xs.map((a, i) => a + reach[i]!));
  // The largest squeeze <= 1 at which no card's drawn edge leaves the line.
  let squeeze = 1;
  if (floor.some((f) => f > 0)) {
    if (reachOf(placed(1)) > avail) {
      let lo = 0;
      let hi = 1;
      for (let k = 0; k < 40; k++) {
        const mid = (lo + hi) / 2;
        if (reachOf(placed(mid)) <= avail) lo = mid;
        else hi = mid;
      }
      squeeze = lo;
    }
  } else {
    at.forEach((a, i) => {
      if (a > 0) squeeze = Math.min(squeeze, (avail - lead - reach[i]!) / a);
    });
    squeeze = Math.max(0, squeeze);
  }
  const offsets = placed(squeeze);
  const used = reachOf(offsets);
  const left = (centred ? x0 + Math.max(0, (avail - used) / 2) : x0) + lead;
  let showing = 1;
  for (let i = 1; i < n; i++) showing = Math.min(showing, (offsets[i]! - offsets[i - 1]!) / w);
  return { xs: offsets.map((a) => left + a), showing: Math.min(1, showing), used };
}

/**
 * Spec 0059 item 10 -- the gap between the two kinds sharing a line, in
 * reference pitches at the line's size (the canvas's half a card's step).
 */
export const SHARE_GAP = 0.5;
/**
 * Spec 0059 item 10 -- two kinds sharing one line: the line's own kind from
 * its left end, the other permanents from its right end, with SHARE_GAP
 * between (spec 0150: the creatures' last row and the noncreatures' overflow,
 * planRegionSide). Each kind keeps to its
 * own stretch of the line; when the two would meet, both squeeze, each by
 * about the same share, so no card of one ever lies on a card of the other.
 */
function planShared(
  host: { tapped: readonly boolean[]; extra: readonly number[]; pre: readonly number[] },
  others: { tapped: readonly boolean[]; extra: readonly number[]; pre: readonly number[] },
  x0: number,
  x1: number,
  s: number,
  g: Geometry,
): { host: LinePlan & { x0: number; x1: number }; others: LinePlan & { x0: number; x1: number } } {
  const gap = SHARE_GAP * g.referencePitch * s;
  const plan = (part: typeof host, a: number, b: number) =>
    planLine(part.tapped, a, b, s, g, false, part.extra, part.pre);
  // Each kind as wide as it would like (nothing squeezed), and as narrow as
  // it can be (all squeezed onto its first card).
  const wide = (part: typeof host) => plan(part, x0, x0 + 1e9).used;
  const narrow = (part: typeof host) => plan(part, x0, x0).used;
  const [hw, ow] = [wide(host), wide(others)];
  const [hn, on] = [narrow(host), narrow(others)];
  const avail = x1 - x0 - gap;
  let hostW = hw;
  let otherW = ow;
  if (hw + ow > avail) {
    const spare = hw - hn + (ow - on);
    const q = spare > 0 ? Math.max(0, Math.min(1, (avail - hn - on) / spare)) : 0;
    hostW = hn + q * (hw - hn);
    otherW = on + q * (ow - on);
  }
  const hostEnd = x0 + hostW;
  const otherStart = x1 - otherW;
  return {
    host: { ...plan(host, x0, hostEnd), x0, x1: hostEnd },
    others: { ...plan(others, otherStart, x1), x0: otherStart, x1 },
  };
}

/** A run of slots to lay on a line: each one's tapped state, tab room and room before it. */
interface LinePart {
  tapped: readonly boolean[];
  extra: readonly number[];
  pre: readonly number[];
}

/**
 * Specs 0163 and 0164 (owner 2026-12-07) -- a front line shared with what
 * stands at its right end in combat, so no land moves for it: `right`'s parts
 * from left to right (spec 0164's creatures that stay home, then spec 0163's
 * noncreatures), the last ending at the line's right end, SHARE_GAP between
 * each two; the front's cards stand as they would with the line to
 * themselves while they keep SHARE_GAP clear of them, else centred in their
 * stretch. When all of it does not fit side by side, every part squeezes by
 * about the same share, as planShared squeezes two (so no card of one ever
 * lies on a card of another). A defender's blockers then face their attackers
 * within `front.x1` (faceBlockers).
 */
function planFrontShared(
  front: LinePart,
  right: readonly LinePart[],
  x0: number,
  x1: number,
  s: number,
  g: Geometry,
): {
  front: LinePlan & { x1: number };
  right: (LinePlan & { x0: number; x1: number })[];
} {
  const gap = SHARE_GAP * g.referencePitch * s;
  const plan = (part: LinePart, a: number, b: number, centred: boolean) =>
    planLine(part.tapped, a, b, s, g, centred, part.extra, part.pre);
  const parts = [front, ...right];
  const wides = parts.map((part) => plan(part, x0, x0 + 1e9, false).used);
  const avail = x1 - x0 - gap * right.length;
  let widths = wides;
  const crowded = wides.reduce((t, w) => t + w, 0) > avail + 1e-9;
  if (crowded) {
    const narrows = parts.map((part) => plan(part, x0, x0, false).used);
    const spare = wides.reduce((t, w, i) => t + w - narrows[i]!, 0);
    const least = narrows.reduce((t, n) => t + n, 0);
    const q = spare > 0 ? Math.max(0, Math.min(1, (avail - least) / spare)) : 0;
    widths = wides.map((w, i) => narrows[i]! + q * (w - narrows[i]!));
  }
  // From the rail inward: each part, SHARE_GAP before the next.
  const placed: (LinePlan & { x0: number; x1: number })[] = [];
  let end = x1;
  for (let i = right.length - 1; i >= 0; i--) {
    const start = end - widths[i + 1]!;
    placed.unshift({ ...plan(right[i]!, start, end, false), x0: start, x1: end });
    end = start - gap;
  }
  if (crowded) return { front: { ...plan(front, x0, end, false), x1: end }, right: placed };
  const whole = plan(front, x0, x1, true);
  const reachEnd = x0 + Math.max(0, (x1 - x0 - whole.used) / 2) + whole.used;
  const frontPlan =
    whole.showing >= 1 - 1e-9 && reachEnd <= end + 1e-9 ? whole : plan(front, x0, end, true);
  return { front: { ...frontPlan, x1: end }, right: placed };
}

// --- the land row (spec 0093) --------------------------------------------------

/**
 * Spec 0093 (owner 2026-11-16, L-1): each side's land row grows LEFTWARD from
 * a fixed spot -- the left edge of a hand of this many cards at this size --
 * so it never follows the live hand: drawing or playing a card moves no land.
 */
const LAND_ANCHOR_HAND = 7;
/** Spec 0093 (C) -- the gap before the tapped group, in reference pitches (the canvas's). */
const END_GAP = 0.25;

/** Spec 0256 (item 2) -- the other permanents always leave room for this many tapped piles... */
const TAPPED_ROOM = 3;
/** ...and past it the tapped group closes up to this before anything else moves. */
const TAPPED_SLIVER = 0.2;
/**
 * Spec 0258 item 24 (Decision 123, "the tapped lands overlap each other
 * instead") -- where the tapped group would otherwise carry on right of the
 * spot, or move an untapped land, it overlaps itself down to this edge of a
 * card at the row's far left (closeUp's `overlap`).
 */
const TAPPED_EDGE = 0.05;

/** A land stretch's steps, by whose they are: between tapped cards, into the tapped group, the rest. */
type Steps = Record<"ends" | "into" | "rest", number>;

/** Whose step place i's is. */
const partAt = (places: readonly LandPlace[], i: number): keyof Steps =>
  !places[i]!.end ? "rest" : i > 0 && places[i - 1]!.end ? "ends" : "into";

/**
 * Spec 0093 -- how much of each step is left when a land stretch must fit
 * `avail`: the tapped group closes up first, to `SLIVER` of a card, then the
 * untapped places; past that, all alike. Spec 0256 (`tight`, a row beside other
 * permanents) -- the tapped group closes up onto itself, to `tight` of a card,
 * before its first card comes over the last untapped land.
 */
function closeUp(
  avail: number,
  sums: Steps,
  w: number,
  step: number,
  tight?: number,
  overlap = false,
): Steps {
  const q: Steps = { ends: 1, into: 1, rest: 1 };
  const total = sums.ends + sums.into + sums.rest;
  let over = total - avail;
  // Each stage: the parts that close up, and the least share of a card a step of theirs then shows.
  const stages: [(keyof Steps)[], number][] = overlap
    ? // Spec 0258 item 24: the last untapped land keeps half of it showing
      // (SHOW_MIN: the side keeps its size) while the tapped group overlaps itself.
      [
        [["ends"], tight ?? SLIVER],
        [["into"], SHOW_MIN],
        [["ends"], TAPPED_EDGE],
        [["rest"], SLIVER],
      ]
    : tight === undefined
      ? [
          [["ends", "into"], SLIVER],
          [["rest"], SLIVER],
        ]
      : [
          [["ends"], tight],
          [["into"], SLIVER],
          [["rest"], SLIVER],
        ];
  for (const [stage, show] of stages) {
    if (over <= 1e-9) return q;
    // What the stage's parts take now, and the least they may take.
    const now = stage.reduce((n, part) => n + sums[part] * q[part], 0);
    const least = stage.reduce((n, part) => n + sums[part], 0) * Math.min(1, (show * w) / step);
    if (now <= least) continue;
    const take = Math.min(over, now - least);
    for (const part of stage) q[part] *= 1 - take / now;
    over -= take;
  }
  if (over <= 1e-9) return q;
  return { ends: avail / total, into: avail / total, rest: avail / total };
}

/** Spec 0093 -- where the land rows grow from (x, px): the left edge of a 7-card hand. */
export function landAnchor(g: Geometry): number {
  const least = g.play.x + g.inset + g.cardW * 1.2;
  return Math.max(least, handFan(LAND_ANCHOR_HAND, g).left);
}

/** Spec 0093 -- one place in a land row: a slot (by index), or a held place (null). */
interface LandPlace {
  slot: number | null;
  /** In the tapped group at the row's end. */
  end: boolean;
  /** Its tab room at full size, px (Phase 10 A-17). */
  extra: number;
}

/** A land line laid out: its slots (no held places) and their plan. */
interface LandLinePlan {
  slots: number[];
  /**
   * Each slot's drawing order in its line, by place (held places counted):
   * left of the spot 49 down to 0 going left, right of it 50 up going right
   * (Amendment 1) -- so a card further right is on top, and a land leaving
   * its place changes no other land's order.
   */
  places?: number[];
  plan: LinePlan;
}

/**
 * Spec 0093 -- one land line's places, nearest the anchor first, laid right to
 * left from `anchor`, every slot with room for a lean (C: a lean never shifts
 * its neighbours) and END_GAP before the tapped group. Past the room to `x0`
 * the tapped group closes up first (closeUp), then everything squeezes.
 * `fit` is the least share of a card the untapped places show: what sizes a
 * side, so a tapped group closing up never shrinks it.
 */
function planLeft(
  places: readonly LandPlace[],
  x0: number,
  anchor: number,
  s: number,
  g: Geometry,
  tight?: number,
  overlap = false,
): LandLinePlan & { full: boolean } {
  const n = places.length;
  const slots = places.flatMap((p) => (p.slot === null ? [] : [p.slot]));
  if (n === 0) return { slots, plan: { xs: [], showing: 1, used: 0, fit: 1, open: 1 }, full: true };
  const w = g.cardW * s;
  const { left: L, right: R } = tiltOverhang(w, g.cardH * s);
  const step = g.referencePitch * s + L + R;
  // Each place's step from the one before it (to its right).
  const steps = places.map((p, i) =>
    i === 0
      ? 0
      : step + p.extra * s + (p.end && !places[i - 1]!.end ? END_GAP * g.referencePitch * s : 0),
  );
  const first = anchor - g.inset - R - places[0]!.extra * s - w;
  const avail = Math.max(0, first - L - x0);
  const sums = { ends: 0, into: 0, rest: 0 };
  steps.forEach((d, i) => (sums[partAt(places, i)] += d));
  const q = closeUp(avail, sums, w, step, tight, overlap);
  // A tapped group overlapping itself (spec 0258 item 24) is as it should be.
  const least = (part: keyof Steps) => (part === "ends" && overlap ? TAPPED_EDGE : SLIVER);
  const at: number[] = [];
  let x = first;
  let showing = 1;
  let fit = 1;
  let open = 1;
  places.forEach((_, i) => {
    if (i > 0) {
      const part = partAt(places, i);
      const d = steps[i]! * q[part];
      x -= d;
      showing = Math.min(showing, d / w);
      if (part === "rest" || d / w < least(part) - 1e-9) fit = Math.min(fit, d / w);
      if (part !== "ends") open = Math.min(open, d / w);
    }
    at.push(x);
  });
  const xs = places.flatMap((p, i) => (p.slot === null ? [] : [at[i]!]));
  const order = places.flatMap((p, i) => (p.slot === null ? [] : [Math.max(0, 49 - i)]));
  // Places squeezed at all have moved, though they may not overlap yet: say
  // so, and the row asks for a line (planSide) before any place moves.
  if (q.rest < 1) fit = Math.min(fit, 1 - 1e-6);
  if (q.rest < 1 || q.into < 1) open = Math.min(open, 1 - 1e-6);
  const used = anchor - g.inset - (at[n - 1]! - L);
  return {
    slots,
    places: order,
    plan: { xs, showing: Math.min(1, showing), used, fit: Math.min(1, fit), open },
    full: q.ends === 1 && q.into === 1 && q.rest === 1,
  };
}

/**
 * Spec 0093 Amendment 1 (owner 2026-11-16, "let it continue right"): a land
 * line no other permanents share keeps going RIGHT past the spot, over the
 * hand's side of the table, before the row wraps. Its places fill the
 * stretch left of the spot first, side by side (planLeft, nothing closed
 * up); the rest go just right of the spot and then rightwards, each a full
 * step (lean room kept), the tapped group after its gap -- so a newcomer
 * never moves a land before it. Past `x1` the right stretch closes its
 * tapped group up, then squeezes, as the left one does. `x1` null: the line
 * is shared and no land fits right of the spot (the others are there), the
 * left stretch only.
 */
function planLandLine(
  places: readonly LandPlace[],
  x0: number,
  anchor: number,
  x1: number | null,
  s: number,
  g: Geometry,
  tight?: number,
  overlap = false,
): LandLinePlan {
  const whole = planLeft(places, x0, anchor, s, g, tight);
  if ((whole.plan.fit ?? 1) >= 1 - 1e-9) return whole;
  // Spec 0258 item 24 (Decision 123) -- a land row drawn beside other
  // permanents keeps its tapped group at the far left, overlapping itself,
  // while that keeps every untapped land where it is and half of the last
  // one showing (so the side keeps its size).
  if (overlap) {
    const kept = planLeft(places, x0, anchor, s, g, tight, true);
    if ((kept.plan.fit ?? 1) >= 1 - 1e-9 && (kept.plan.open ?? 1) >= SHOW_MIN - 1e-9) return kept;
  }
  if (x1 === null) return whole;
  // The left stretch: as many as stand there side by side.
  let k = 1;
  while (k < places.length && planLeft(places.slice(0, k + 1), x0, anchor, s, g).full) k++;
  const left = planLeft(places.slice(0, k), x0, anchor, s, g);
  const right = places.slice(k);
  const w = g.cardW * s;
  const { left: L, right: R } = tiltOverhang(w, g.cardH * s);
  const step = g.referencePitch * s + L + R;
  const gapBefore = (i: number) =>
    places[i]!.end && !places[i - 1]!.end ? END_GAP * g.referencePitch * s : 0;
  // Each right place's step from the one before it (to its left): that one's tabs.
  const steps = right.map((_, j) =>
    j === 0 ? 0 : step + right[j - 1]!.extra * s + gapBefore(k + j),
  );
  const start = anchor + g.inset + L + gapBefore(k);
  const reach = w + right[right.length - 1]!.extra * s + R;
  const avail = Math.max(0, x1 - reach - start);
  const partOf = (j: number) => (j === 0 ? "rest" : partAt(places, k + j));
  const sums = { ends: 0, into: 0, rest: 0 };
  steps.forEach((d, j) => (sums[partOf(j)] += d));
  const q = closeUp(avail, sums, w, step, tight);
  let x = start;
  let showing = left.plan.showing;
  let fit = left.plan.fit ?? 1;
  let open = left.plan.open ?? 1;
  const at: number[] = [];
  right.forEach((_, j) => {
    if (j > 0) {
      const d = steps[j]! * q[partOf(j)];
      x += d;
      showing = Math.min(showing, d / w);
      if (partOf(j) === "rest" || d / w < SLIVER - 1e-9) fit = Math.min(fit, d / w);
      if (partOf(j) !== "ends") open = Math.min(open, d / w);
    }
    at.push(x);
  });
  if (q.rest < 1) fit = Math.min(fit, 1 - 1e-6);
  if (q.rest < 1 || q.into < 1) open = Math.min(open, 1 - 1e-6);
  return {
    slots: [...left.slots, ...right.flatMap((p) => (p.slot === null ? [] : [p.slot]))],
    places: [
      ...(left.places ?? []),
      ...right.flatMap((p, j) => (p.slot === null ? [] : [Math.min(99, 50 + j)])),
    ],
    plan: {
      xs: [...left.plan.xs, ...right.flatMap((p, j) => (p.slot === null ? [] : [at[j]!]))],
      showing: Math.min(1, showing),
      used: left.plan.used + (x + reach - anchor),
      fit: Math.min(1, fit),
      open,
    },
  };
}

/**
 * Spec 0093 -- a side's land row over n lines: each line from the anchor
 * leftward, the first ones filled as far as they hold side by side, the last
 * taking the rest (closing up, then squeezed, when it must). So a newcomer
 * at the row's end never moves a land before it.
 */
function planLandLines(
  places: readonly LandPlace[],
  lines: number,
  x0: number,
  anchor: number,
  s: number,
  g: Geometry,
  /** Amendment 1 -- each line's right end (null: shared, no land right of the spot). */
  x1Of: (line: number) => number | null = () => null,
  /** Spec 0256 -- beside other permanents: how little a tapped card may show (closeUp). */
  tight?: number,
  /** Spec 0258 item 24 -- the row as drawn: its tapped group may overlap itself (planLandLine). */
  overlap = false,
): LandLinePlan[] {
  const out: LandLinePlan[] = [];
  let from = 0;
  for (let j = 0; j < lines; j++) {
    let to = places.length;
    if (j < lines - 1) {
      to = Math.min(places.length, from + 1);
      const holds = (k: number) =>
        (planLandLine(places.slice(from, k), x0, anchor, x1Of(j), s, g).plan.fit ?? 1) >= 1 - 1e-9;
      while (to < places.length && holds(to + 1)) to++;
    }
    const line: LandLinePlan = planLandLine(
      places.slice(from, to),
      x0,
      anchor,
      x1Of(j),
      s,
      g,
      tight,
      overlap,
    );
    out.push(line);
    from = to;
  }
  return out;
}

/**
 * Spec 0093 -- the land row this time: the places remembered (held when a
 * pile has emptied), then any new untapped pile's, in arrival order; the
 * tapped group remembered, a newcomer filling a held place in it first, else
 * joining at the far end, with held places at its very end let go.
 */
function landRow(
  slots: readonly (readonly LayoutCard[])[],
  keys: readonly string[],
  extras: readonly number[],
  before: LandRow | undefined,
  turn: number | undefined,
): { places: LandPlace[]; row: LandRow } {
  const placeNow = new Map<string, number>();
  const endNow = new Map<string, number>();
  keys.forEach((key, i) => (key.startsWith("e:") ? endNow : placeNow).set(key, i));
  const places = [...(before?.places ?? [])];
  for (const key of placeNow.keys()) if (!places.includes(key)) places.push(key);
  const ends = [...(before?.ends ?? [])];
  const open = ends.flatMap((key, i) => (endNow.has(key) ? [] : [i]));
  for (const key of endNow.keys()) {
    if (ends.includes(key)) continue;
    const hole = open.shift();
    if (hole === undefined) ends.push(key);
    else ends[hole] = key;
  }
  while (ends.length > 0 && !endNow.has(ends[ends.length - 1]!)) ends.pop();
  const at: Record<string, string> = {};
  slots.forEach((members, i) => members.forEach((card) => (at[card.id] = keys[i]!)));
  const place = (slot: number | undefined, end: boolean): LandPlace => ({
    slot: slot ?? null,
    end,
    extra: slot === undefined ? 0 : extras[slot]!,
  });
  return {
    places: [
      ...places.map((key) => place(placeNow.get(key), false)),
      ...ends.map((key) => place(endNow.get(key), true)),
    ],
    row: {
      turn,
      places,
      ends,
      at,
      // (A land that comes makes room for one more tapped pile; tapping never does.)
      room: Math.max(before?.room ?? ends.length, Math.min(TAPPED_ROOM, places.length)),
    },
  };
}

/** Split a kind's slots over n lines, in arrival order, as evenly as can be. */
function share<T>(slots: readonly T[], n: number): T[][] {
  return Array.from({ length: n }, (_, i) =>
    slots.slice(Math.round((i * slots.length) / n), Math.round(((i + 1) * slots.length) / n)),
  );
}

/**
 * Spec 0150 (owner 2026-12-04, "D+F": fill-first) -- a kind's slots over n
 * lines, in arrival order, each of the first n - 1 lines taking as many as
 * stand on it side by side (`holds`), the last the rest. So an arrival only
 * ever joins the last line: no card moves between lines for it. Null when
 * the last line would not hold its share side by side either: the even
 * split (share) is used then, as before spec 0150.
 */
function fillFirst<T>(
  slots: readonly T[],
  n: number,
  holds: (part: readonly T[]) => boolean,
): T[][] | null {
  if (n <= 1) return holds(slots) ? [[...slots]] : null;
  const out: T[][] = [];
  let from = 0;
  for (let line = 0; line < n - 1; line++) {
    // The most that hold from `from` on. A card more never shows the line
    // more, so the parts that hold are a prefix: a binary search finds it.
    let lo = from;
    let hi = slots.length;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (holds(slots.slice(from, mid))) lo = mid;
      else hi = mid - 1;
    }
    out.push(slots.slice(from, lo));
    from = lo;
  }
  const last = slots.slice(from);
  out.push(last);
  return holds(last) ? out : null;
}

/** A side's lines at one size: each line's kind, rectangle and plan. */
interface SidePlan {
  scale: number;
  /** Each line, or each kind's stretch of a shared line (spec 0059). */
  lines: {
    kind: LineKind;
    index: number;
    rect: Rect;
    slots: readonly number[];
    /** Spec 0093 -- a land line's slots' places in the row (LandLinePlan). */
    places?: readonly number[];
    plan: LinePlan;
    shared?: boolean;
  }[];
  showing: number;
  /** Every line the side needs fits inside its band at this size. */
  fits: boolean;
  /** Spec 0059 — which line the other permanents share, if any. */
  sharing: Sharing | null;
}

/**
 * Phase 10 A-11/A-12 -- "front": the line nearest the middle while there is
 * combat, holding a side's attackers (stepped forward of everything else of
 * theirs) or its blockers (standing facing them). Its id is `creature-1`;
 * the side's other creature lines follow it (spec 0164: with no line left for
 * them, `creature-2` is the front line's right end).
 */
type LineKind = Kind | "front";
const KIND_ORDER: readonly LineKind[] = ["front", "creature", "other", "land"];

/**
 * Spec 0059 -- which line a side's other permanents share, if any. Since spec
 * 0150: "land" when some stand at the land row's right end (planRegionSide),
 * else "creature" when they share the creatures' last row.
 */
export type Sharing = "land" | "creature";

/**
 * Spec 0040 — a side's lines at size s, for a side with no other permanents
 * (spec 0150: those are placed by planRegionSide, which lays the rest
 * through this). Every kind present gets a line; a spare line goes, one at a
 * time, to the kind whose cards overlap most; creature lines run from the
 * middle of the table outward, land lines from the player's edge inward.
 * Spec 0150: creature lines fill one at a time (fillFirst). Spec 0164: in
 * combat the lands keep the lines they have out of it, and the creatures
 * that stay home, with no line left for them, stand at the front line's
 * right end.
 */
function planSide(
  side: Side,
  kinds: ReadonlyMap<LineKind, readonly boolean[]>,
  s: number,
  g: Geometry,
  extras: ReadonlyMap<LineKind, readonly number[]> = new Map(),
  pres: ReadonlyMap<LineKind, readonly number[]> = new Map(),
  /** Spec 0093 -- the land row's places (held ones too), nearest the anchor first. */
  lands?: readonly LandPlace[],
): SidePlan {
  const half = g.halves[side];
  const lineH = g.lineH * s;
  const pitch = g.linePitch * s;
  const total = Math.floor((half.h - lineH) / pitch + 1e-9) + 1;
  const x0 = g.play.x + g.inset;
  // Spec 0215 -- left of this side's companion, if one waits.
  const x1 = rightEdge(g, side);
  // Spec 0093: the land rows grow left from here.
  const anchor = landAnchor(g);
  const landPlaces =
    lands ?? (kinds.get("land") ?? []).map((_, i) => ({ slot: i, end: false, extra: 0 }));
  const own = KIND_ORDER.filter((k) => (kinds.get(k)?.length ?? 0) > 0);
  const count = new Map(own.map((k) => [k, 1]));
  const indices = (k: LineKind) => kinds.get(k)!.map((_, i) => i);
  const partOf = (k: LineKind, part: readonly number[]) => ({
    tapped: part.map((i) => kinds.get(k)![i]!),
    extra: part.map((i) => extras.get(k)?.[i] ?? 0),
    pre: part.map((i) => pres.get(k)?.[i] ?? 0),
  });
  const lineOf = (k: LineKind, part: readonly number[]) => {
    const p = partOf(k, part);
    return planLine(p.tapped, x0, x1, s, g, true, p.extra, p.pre);
  };
  // Spec 0150: creature lines fill one at a time while that shows every
  // creature whole; else (and the other kinds) evenly, as before.
  const partsOf = (k: LineKind, n: number) =>
    (k === "creature" && n > 1
      ? fillFirst(indices(k), n, (part) => lineOf(k, part).showing >= 1 - 1e-9)
      : null) ?? share(indices(k), n);
  // Each kind's lines on n lines, worked out once (the spare-line loop asks again).
  const planned = new Map<string, { slots: number[]; places?: number[]; plan: LinePlan }[]>();
  const plansOf = (k: LineKind, n: number) => {
    const key = `${k}:${n}`;
    if (!planned.has(key))
      planned.set(
        key,
        k === "land"
          ? planLandLines(landPlaces, n, x0, anchor, s, g, () => x1)
          : partsOf(k, n).map((part) => ({ slots: part, plan: lineOf(k, part) })),
      );
    return planned.get(key)!;
  };
  // Spec 0093: a land row asks for a line only when its untapped places
  // would squeeze -- its tapped group closes up at the row's far end first.
  const showingOf = (k: LineKind, n: number) =>
    Math.min(...plansOf(k, n).map((p) => (k === "land" ? (p.plan.fit ?? 1) : p.plan.showing)));
  // Spec 0164 (owner 2026-12-07, "B for both sides"): in combat, the lands
  // keep the lines they have out of it -- every creature on the creatures'
  // lines, as before and after the combat -- so no land moves. The creatures
  // that stay home (not attacking, not blocking) take a line of their own
  // only from what is left; with none left they stand at the right end of
  // the front line (planFrontShared).
  let landsHeld = false;
  let besideFront = false;
  if (count.has("front") && count.has("creature") && count.has("land")) {
    const peace = new Map(kinds);
    const merge = <T>(m: ReadonlyMap<LineKind, readonly T[]>, none: T) => {
      const at = (k: LineKind) => m.get(k) ?? kinds.get(k)!.map(() => none);
      return [...at("front"), ...at("creature")];
    };
    peace.delete("front");
    peace.set("creature", merge(kinds, false));
    const peaceExtras = new Map(extras);
    peaceExtras.delete("front");
    peaceExtras.set("creature", merge(extras, 0));
    const peaceLands = planSide(side, peace, s, g, peaceExtras, new Map(), lands).lines.filter(
      (l) => l.kind === "land",
    ).length;
    count.set("land", peaceLands);
    landsHeld = true;
    besideFront = own.length - 1 + peaceLands > total;
  }
  const lineCount = own.length - (besideFront ? 1 : 0);
  for (
    let spare = total - lineCount - (landsHeld ? count.get("land")! - 1 : 0);
    spare > 0;
    spare--
  ) {
    let worst: LineKind | null = null;
    let least = 1 - 1e-9;
    for (const k of own) {
      // The front line is one line: its cards face each other across the middle.
      if (k === "front") continue;
      // Spec 0164: held at the lines they have out of combat.
      if (k === "land" && landsHeld) continue;
      if (k === "creature" && besideFront) continue;
      const showing = showingOf(k, count.get(k)!);
      if (showing < least) {
        least = showing;
        worst = k;
      }
    }
    if (worst === null) break;
    count.set(worst, count.get(worst)! + 1);
  }
  const fromMiddle = (j: number) =>
    side === "opponent" ? half.y + half.h - lineH - j * pitch : half.y + j * pitch;
  const fromEdge = (j: number) =>
    side === "opponent" ? half.y + j * pitch : half.y + half.h - lineH - j * pitch;
  const lines: SidePlan["lines"] = [];
  let j = 0;
  for (const k of own) {
    if (k === "creature" && besideFront) continue;
    if (k === "front" && besideFront) {
      // Spec 0164: the creatures that stay home at the front line's right end.
      const y = fromMiddle(j++);
      const shared = planFrontShared(
        partOf("front", indices("front")),
        [partOf("creature", indices("creature"))],
        x0,
        x1,
        s,
        g,
      );
      const home = shared.right[0]!;
      lines.push(
        {
          kind: "front",
          index: 0,
          rect: { x: x0, y, w: shared.front.x1 - x0, h: lineH },
          slots: indices("front"),
          plan: shared.front,
          shared: true,
        },
        {
          kind: "creature",
          index: 0,
          rect: { x: home.x0, y, w: home.x1 - home.x0, h: lineH },
          slots: indices("creature"),
          plan: home,
          shared: true,
        },
      );
      continue;
    }
    plansOf(k, count.get(k)!).forEach((p, index) => {
      const y = k === "land" ? fromEdge(index) : fromMiddle(j++);
      // Spec 0093 Amendment 1: a land line no others share runs the whole width.
      lines.push({ kind: k, index, rect: { x: x0, y, w: x1 - x0, h: lineH }, ...p });
    });
  }
  return {
    scale: s,
    lines,
    showing: Math.min(1, ...lines.map((l) => l.plan.fit ?? l.plan.showing)),
    // Spec 0164: held land lines count as many lines as they are.
    fits: (landsHeld ? lineCount - 1 + count.get("land")! : lineCount) <= total,
    sharing: null,
  };
}

// --- the noncreature region (spec 0150) -----------------------------------------

/**
 * Spec 0150 (owner 2026-12-04, "D+F") -- a side's lines at size s when it has
 * other (noncreature) permanents. `fill` is their slots in regionRank order.
 *
 * 1. The lands are laid exactly as with no other permanents (planSide without
 *    them): the same lines, the same places, the same tapped group.
 * 2. The others, in `fill` order, take the land row's right end, as many as
 *    stand there side by side while every land keeps its line and its place
 *    (the land guards: so no land closes up further or changes line for
 *    them). The lands' first line then ends SHARE_GAP before them.
 * 3. Stickiness: a noncreature that stood on a middle line last time
 *    (`wasOverflow`) moves back to the land row only while one more card
 *    would still fit there.
 * 4. The rest (the overflow) stand right-aligned on the middle lines the
 *    creatures leave free, the outermost first; when the creatures need that
 *    line too, they share it: creatures from the left, the overflow at the
 *    right end, SHARE_GAP between, both squeezing alike (planShared) only
 *    when it is full -- never centred under the creatures. Spec 0163: a side
 *    in combat with no middle line keeps the overflow at the front line's
 *    right end, the same way (no land moves for it); spec 0164: so do the
 *    creatures that stay home, SHARE_GAP left of the overflow
 *    (planFrontShared).
 * 5. Creatures take as few rows as show every creature whole, each filled
 *    before the next opens (fillFirst; the even split when filling would
 *    overlap), else every middle line there is.
 *
 * Null when the side's kinds need more lines than its band holds at this size.
 */
function planRegionSide(
  side: Side,
  kinds: ReadonlyMap<LineKind, readonly boolean[]>,
  s: number,
  g: Geometry,
  extras: ReadonlyMap<LineKind, readonly number[]>,
  pres: ReadonlyMap<LineKind, readonly number[]>,
  lands: readonly LandPlace[] | undefined,
  fill: readonly number[],
  wasOverflow: ReadonlySet<number> | undefined,
  /** Spec 0256 -- how many tapped piles the others leave room for (LandRow.room)... */
  tappedRoom: number,
  /** ...and how little a tapped card may show (closeUp). */
  tight: number,
): SidePlan | null {
  const half = g.halves[side];
  const lineH = g.lineH * s;
  const pitch = g.linePitch * s;
  const total = Math.floor((half.h - lineH) / pitch + 1e-9) + 1;
  const x0 = g.play.x + g.inset;
  // Spec 0215 -- left of this side's companion, if one waits.
  const x1 = rightEdge(g, side);
  const anchor = landAnchor(g);
  const w = g.cardW * s;
  const tilt = tiltOverhang(w, g.cardH * s);
  const gap = SHARE_GAP * g.referencePitch * s;
  const landPlaces =
    lands ?? (kinds.get("land") ?? []).map((_, i) => ({ slot: i, end: false, extra: 0 }));
  const partOf = (k: LineKind, part: readonly number[]) => ({
    tapped: part.map((i) => kinds.get(k)![i]!),
    extra: part.map((i) => extras.get(k)?.[i] ?? 0),
    pre: part.map((i) => pres.get(k)?.[i] ?? 0),
  });
  type Part = ReturnType<typeof partOf>;
  /** How wide a part stands side by side, tilt included. */
  const wide = (p: Part) => planLine(p.tapped, 0, 1e9, s, g, false, p.extra, p.pre).used;
  /** How wide fill's first k stand (each worked out once). */
  const prefixWide = new Map<number, number>();
  const fillWide = (k: number) => {
    if (!prefixWide.has(k)) prefixWide.set(k, wide(partOf("other", fill.slice(0, k))));
    return prefixWide.get(k)!;
  };

  // 1. The lands as they would stand with no other permanents at all.
  const noOther = new Map(kinds);
  noOther.delete("other");
  const alone = planSide(side, noOther, s, g, extras, pres, lands);
  if (!alone.fits) return null;
  const aloneLands = alone.lines.filter((l) => l.kind === "land");
  const landCount = Math.max(1, aloneLands.length);
  const rowsOf = (places: readonly LandPlace[], first: number | null, drawn = false) => {
    const x1Of = (i: number) => (i === 0 ? first : x1);
    return planLandLines(places, landCount, x0, anchor, s, g, x1Of, tight, drawn);
  };
  /** The lands as drawn: a tapped group closed up tight takes the emptied places next to it. */
  const landRows = (first: number | null) => {
    for (let places = landPlaces; ;) {
      const rows = rowsOf(places, first, true);
      const last = places.filter((p) => !p.end).pop();
      const shown = Math.min(...rows.map((row) => row.plan.showing));
      if (!last || last.slot !== null || shown >= SLIVER - 1e-9) return rows;
      places = places.filter((p) => p !== last);
    }
  };
  // Spec 0256 (item 2) -- the land guards ask of the untapped places alone, with
  // `tappedRoom` tapped piles beside them whatever is tapped now: so a land that
  // taps changes nothing about where the others may stand.
  const guard = [
    ...landPlaces.filter((p) => !p.end),
    ...Array.from({ length: tappedRoom }, () => ({ slot: null, end: true, extra: 0 })),
  ];
  const free = rowsOf(guard, x1);
  /** Every untapped land on the same line, at the same place, as with no others. */
  const landsKept = (rows: readonly LandLinePlan[]) =>
    rows.every((row, i) => {
      const was = free[i]!;
      return (
        row.plan.fit! >= was.plan.fit! - 1e-9 &&
        row.plan.open! >= was.plan.open! - 1e-9 &&
        row.slots.length === was.slots.length &&
        row.slots.every((slot, n) => slot === was.slots[n]) &&
        row.plan.xs.every((x, n) => Math.abs(x - was.plan.xs[n]!) < 1e-6)
      );
    });

  // 2. The land row's end holding fill's first k (and, with `spare`, room for
  // one more untapped card) -- or null when any land would move for it.
  type Region = { start: number; first: number | null; rows: LandLinePlan[] };
  const tried = new Map<string, Region | null>();
  const regionFor = (k: number, spare = false): Region | null => {
    const key = `${k}:${spare}`;
    if (!tried.has(key)) tried.set(key, tryRegion(k, spare));
    return tried.get(key)!;
  };
  const tryRegion = (k: number, spare: boolean): Region | null => {
    if (k === 0 && !spare) return { start: x1, first: x1, rows: landRows(x1) };
    const p = partOf("other", fill.slice(0, k));
    if (spare) {
      p.tapped.push(false);
      p.extra.push(0);
      p.pre.push(0);
    }
    const start = x1 - (spare ? wide(p) : fillWide(k));
    if (start < anchor + g.inset) return null;
    // The lands' first line ends a gap before the others; with no room for a
    // land right of the anchor, it keeps left of it (spec 0093).
    const room = start - gap - (anchor + g.inset);
    const first = room >= tilt.left + w + tilt.right ? start - gap : null;
    return landsKept(rowsOf(guard, first)) ? { start, first, rows: landRows(first) } : null;
  };
  // A cheap bound first (cost only, the same answer): every land the first
  // line has right of the spot must end, a lean's room on, before the
  // others' gap -- a land past it could only keep its place by squeezing.
  const line0 = free[0];
  const landEdge = Math.max(
    anchor + g.inset - gap,
    ...(line0?.plan.xs ?? []).map((x, n) =>
      x > anchor
        ? x + w + (extras.get("land")?.[line0!.slots[n]!] ?? 0) * s + tilt.right
        : -Infinity,
    ),
  );
  const startOf = (k: number) => x1 - fillWide(k);
  let bound = 0;
  for (let top = fill.length; bound < top;) {
    const mid = Math.ceil((bound + top) / 2);
    if (startOf(mid) - gap >= landEdge - 1e-6) bound = mid;
    else top = mid - 1;
  }
  // The most that fit (fewer always fit too, so a binary search finds it;
  // the bound, the usual answer, is tried first).
  let lo = regionFor(bound) ? bound : 0;
  let hi = bound;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (regionFor(mid)) lo = mid;
    else hi = mid - 1;
  }
  // 3. Stickiness: back from a middle line only with a card's room to spare.
  let k = lo;
  while (
    k > 0 &&
    wasOverflow &&
    fill.slice(0, k).some((i) => wasOverflow.has(i)) &&
    !regionFor(k, true)
  )
    k--;
  let region = regionFor(k)!;
  let rest = fill.slice(k);

  const front = (kinds.get("front")?.length ?? 0) > 0;
  const creatures = (kinds.get("creature") ?? []).map((_, i) => i);
  // The lines between the front line and the lands (`alone` fitting gives
  // the creatures at least one; never fewer on a band of three lines or more).
  const middle = total - landCount - (front ? 1 : 0);
  // Spec 0164 (owner 2026-12-07, "B for both sides"): in combat with no middle
  // line (the lands keep the lines they have out of it, planSide), the
  // creatures that stay home stand at the right end of the front line.
  const homeBeside = front && creatures.length > 0 && middle < 1;
  if (creatures.length > 0 && middle < 1 && !front) return null;
  let squeezed = false;
  // Spec 0163 (owner 2026-12-07, option B "Nothing moves"): a side in combat
  // at Normal, its lands on two lines, no creatures behind the front line,
  // has no middle line. Its overflow keeps the right end of the front line --
  // the same line, the same places as on the creatures' line before the
  // combat -- and no land moves (the land guards hold in combat too).
  const besideFront = rest.length > 0 && middle < 1 && front;
  if (rest.length > 0 && middle < 1 && !front) {
    // No middle line and no front line (a side of lands on every line): every
    // other squeezes into the land row's end, as the lands would let them
    // (spec 0059's land sharing).
    k = fill.length;
    rest = [];
    squeezed = true;
    const start = Math.max(anchor + g.inset, x1 - wide(partOf("other", fill)));
    const room = start - gap - (anchor + g.inset);
    const first = room >= tilt.left + w + tilt.right ? start - gap : null;
    region = { start, first, rows: landRows(first) };
  }
  const restWide = rest.length > 0 ? wide(partOf("other", rest)) : 0;
  const fromMiddle = (j: number) =>
    side === "opponent" ? half.y + half.h - lineH - j * pitch : half.y + j * pitch;
  const fromEdge = (j: number) =>
    side === "opponent" ? half.y + j * pitch : half.y + half.h - lineH - j * pitch;
  const creatureLine = (part: readonly number[], a: number, b: number) => {
    const p = partOf("creature", part);
    return planLine(p.tapped, a, b, s, g, true, p.extra, p.pre);
  };
  const holdsWhole = (part: readonly number[]) => creatureLine(part, x0, x1).showing >= 1 - 1e-9;
  const otherLine = (part: readonly number[], a: number, b: number) => {
    const p = partOf("other", part);
    return planLine(p.tapped, a, b, s, g, false, p.extra, p.pre);
  };

  // 4 and 5. The lines with the creatures on c rows.
  type Built = { lines: SidePlan["lines"]; creatureShow: number; sharesCreatures: boolean };
  const build = (c: number, filled: boolean): Built => {
    const lines: SidePlan["lines"] = [];
    let creatureShow = 1;
    let j = 0;
    if (front) {
      const idx = (kinds.get("front") ?? []).map((_, i) => i);
      const p = partOf("front", idx);
      const plan = planLine(p.tapped, x0, x1, s, g, true, p.extra, p.pre);
      const y = fromMiddle(j);
      if (besideFront || homeBeside) {
        // Spec 0163: the overflow at the front line's right end, as it stood
        // at the right end of the creatures' line before the combat; spec
        // 0164: the creatures that stay home SHARE_GAP left of it. The
        // attackers stand as they would with the line to themselves while
        // they keep SHARE_GAP clear of them; else centred in their stretch;
        // else all squeeze alike. A defender's blockers face their attackers
        // within the front line's stretch (faceBlockers).
        const shared = planFrontShared(
          p,
          [
            ...(homeBeside ? [partOf("creature", creatures)] : []),
            ...(besideFront ? [partOf("other", rest)] : []),
          ],
          x0,
          x1,
          s,
          g,
        );
        lines.push({
          kind: "front",
          index: 0,
          rect: { x: x0, y, w: shared.front.x1 - x0, h: lineH },
          slots: idx,
          plan: shared.front,
          shared: true,
        });
        if (homeBeside) {
          const home = shared.right[0]!;
          lines.push({
            kind: "creature",
            index: 0,
            rect: { x: home.x0, y, w: home.x1 - home.x0, h: lineH },
            slots: creatures,
            plan: home,
            shared: true,
          });
          creatureShow = Math.min(creatureShow, home.showing);
        }
        if (besideFront) {
          const others = shared.right[shared.right.length - 1]!;
          lines.push({
            kind: "other",
            index: 1,
            rect: { x: others.x0, y, w: others.x1 - others.x0, h: lineH },
            slots: rest,
            plan: others,
            shared: true,
          });
        }
      } else {
        lines.push({
          kind: "front",
          index: 0,
          rect: { x: x0, y, w: x1 - x0, h: lineH },
          slots: idx,
          plan,
        });
      }
      j++;
    }
    // The overflow's line: the outermost middle one.
    const overflowLine = (front ? 1 : 0) + middle - 1;
    const shareLast = rest.length > 0 && c > 0 && j + c - 1 === overflowLine;
    const ow = restWide;
    const rows = homeBeside
      ? []
      : c <= 1
        ? [creatures]
        : filled
          ? (fillFirst(creatures, c, holdsWhole) ?? share(creatures, c))
          : share(creatures, c);
    rows.forEach((part, index) => {
      const y = fromMiddle(j + index);
      if (shareLast && index === rows.length - 1) {
        const cw = wide(partOf("creature", part));
        if (cw + gap + ow <= x1 - x0 + 1e-9) {
          // Room for both side by side: creatures centred in their stretch.
          const end = x1 - ow - gap;
          const plan = creatureLine(part, x0, end);
          lines.push({
            kind: "creature",
            index,
            rect: { x: x0, y, w: end - x0, h: lineH },
            slots: part,
            plan,
            shared: true,
          });
          lines.push({
            kind: "other",
            index: 1,
            rect: { x: x1 - ow, y, w: ow, h: lineH },
            slots: rest,
            plan: otherLine(rest, x1 - ow, x1),
            shared: true,
          });
          creatureShow = Math.min(creatureShow, plan.showing);
        } else {
          const both = planShared(partOf("creature", part), partOf("other", rest), x0, x1, s, g);
          lines.push({
            kind: "creature",
            index,
            rect: { x: both.host.x0, y, w: both.host.x1 - both.host.x0, h: lineH },
            slots: part,
            plan: both.host,
            shared: true,
          });
          lines.push({
            kind: "other",
            index: 1,
            rect: { x: both.others.x0, y, w: both.others.x1 - both.others.x0, h: lineH },
            slots: rest,
            plan: both.others,
            shared: true,
          });
          creatureShow = Math.min(creatureShow, both.host.showing, both.others.showing);
        }
      } else {
        const plan = creatureLine(part, x0, x1);
        lines.push({
          kind: "creature",
          index,
          rect: { x: x0, y, w: x1 - x0, h: lineH },
          slots: part,
          plan,
        });
        creatureShow = Math.min(creatureShow, plan.showing);
      }
    });
    if (rest.length > 0 && !shareLast && !besideFront) {
      // The overflow on the middle lines the creatures leave, right-aligned:
      // the outermost first, each side by side before the next inward opens.
      const free: number[] = [];
      for (let L = overflowLine; L >= j + c; L--) free.push(L);
      let from = 0;
      free.forEach((L, t) => {
        let to = rest.length;
        if (t < free.length - 1) {
          to = from;
          while (
            to < rest.length &&
            wide(partOf("other", rest.slice(from, to + 1))) <= x1 - x0 + 1e-9
          )
            to++;
        }
        const part = rest.slice(from, to);
        from = to;
        if (part.length === 0) return;
        const start = Math.max(x0, x1 - wide(partOf("other", part)));
        lines.push({
          kind: "other",
          index: 1 + t,
          rect: { x: start, y: fromMiddle(L), w: x1 - start, h: lineH },
          slots: part,
          plan: otherLine(part, start, x1),
        });
      });
    }
    region.rows.forEach((row, index) => {
      const withOthers = index === 0 && k > 0;
      const right = withOthers ? (region.first ?? anchor) : x1;
      lines.push({
        kind: "land",
        index,
        rect: { x: x0, y: fromEdge(index), w: right - x0, h: lineH },
        ...row,
        ...(withOthers ? { shared: true } : {}),
      });
    });
    if (k > 0) {
      // The land row's end: fill's first k, from the lands outward to the rail.
      const part = fill.slice(0, k);
      const start = squeezed ? region.start : x1 - fillWide(k);
      lines.push({
        kind: "other",
        index: 0,
        rect: { x: start, y: fromEdge(0), w: x1 - start, h: lineH },
        slots: part,
        plan: otherLine(part, start, x1),
        shared: true,
      });
    }
    return { lines, creatureShow, sharesCreatures: shareLast || besideFront };
  };
  // Creature rows: as few as show every creature whole, else every middle line.
  let chosen: Built | null = null;
  const most = creatures.length > 0 ? middle : 0;
  for (let c = creatures.length > 0 ? 1 : 0; c <= most; c++) {
    // (Cost only: rows that would not hold them whole on whole lines will
    // not with the overflow beside them either; only the last is ever kept.)
    if (c > 0 && c < most && !fillFirst(creatures, c, holdsWhole)) continue;
    chosen = build(c, true);
    if (c > 1 && chosen.creatureShow < 1 - 1e-9) chosen = build(c, false);
    if (chosen.creatureShow >= 1 - 1e-9) break;
  }
  chosen ??= build(0, false);
  return {
    scale: s,
    lines: chosen.lines,
    showing: Math.min(1, ...chosen.lines.map((l) => l.plan.open ?? l.plan.showing)),
    fits: true,
    sharing: k > 0 ? "land" : chosen.sharesCreatures ? "creature" : null,
  };
}

/**
 * Spec 0040 as amended by spec 0150 — a side's size: Normal (100%) when every
 * card shows at least SHOW_MIN of itself, GROW_SHOW to come back from
 * Compact (75%); at Compact, whatever it takes, overcrowded below the sliver.
 * A side with other permanents is laid by planRegionSide, else by planSide.
 */
function sizeSide(
  side: Side,
  kinds: ReadonlyMap<LineKind, readonly boolean[]>,
  g: Geometry,
  previous: number | undefined,
  extras: ReadonlyMap<LineKind, readonly number[]>,
  pres: ReadonlyMap<LineKind, readonly number[]>,
  lands: readonly LandPlace[],
  fill: readonly number[],
  wasOverflow: ReadonlySet<number> | undefined,
  tappedRoom: number,
  tight: number,
): SidePlan & { overcrowded: boolean } {
  let floor: SidePlan | null = null;
  // Spec 0256: a size that shows enough only with no more room than the lands
  // tapped now take comes before a smaller one.
  const rooms = fill.length > 0 ? [tappedRoom, lands.filter((p) => p.end).length] : [0];
  const tries = SIZE_STEPS.flatMap((s) => rooms.map((room) => ({ s, room })));
  for (const { s, room } of tries) {
    const needed = previous !== undefined && s > previous + 1e-9 ? GROW_SHOW : SHOW_MIN;
    const plan =
      fill.length > 0
        ? planRegionSide(side, kinds, s, g, extras, pres, lands, fill, wasOverflow, room, tight)
        : planSide(side, kinds, s, g, extras, pres, lands);
    // Phase 10 A-11/A-12: a size whose band holds fewer lines than the side
    // needs is never taken (its lines would cover each other).
    if (!plan || !plan.fits) continue;
    floor = plan;
    if (plan.showing >= needed - 1e-9) return { ...plan, overcrowded: false };
  }
  return { ...floor!, overcrowded: floor!.showing < SLIVER - 1e-9 };
}

// --- layout -------------------------------------------------------------------

// Spec 0170 -- the layer numbers are layers.ts's: LAYER.cards (10, plus the
// line and place) and LAYER.hand (10000 + i, above every battlefield z, which
// is a few thousand at most).

/** A hand of [n] cards fanned across the play area: where the first
 * card's left edge is, the step between cards, and the middle index. */
function handFan(
  n: number,
  g: Geometry,
  keep = 0,
  /** Spec 0258 item 15 -- the stretch between your corner buttons and the right side's keep. */
  between?: { left: number; right: number },
): { left: number; pitch: number; mid: number } {
  // Spec 0087 -- centred as ever; a fan beside the plate narrows it on both
  // sides alike, so the hand never moves over, it only closes up.
  const room = g.play.w - 2 * Math.max(g.inset, keep) - g.cardW;
  if (room < 0 && between) {
    // Spec 0258 item 15 -- a table too narrow to keep it centred clear of the
    // corner buttons (1280x720 at 150%): centred in the stretch right of them.
    const span = Math.max(0, between.right - between.left - g.cardW);
    const pitch = n > 1 ? Math.min(HAND_PITCH * g.cardW, span / (n - 1)) : 0;
    const groupW = Math.max(0, n - 1) * pitch + g.cardW;
    return {
      left: between.left + Math.max(0, span + g.cardW - groupW) / 2,
      pitch,
      mid: (n - 1) / 2,
    };
  }
  const pitch = n > 1 ? Math.min(HAND_PITCH * g.cardW, room / (n - 1)) : 0;
  const groupW = Math.max(0, n - 1) * pitch + g.cardW;
  return { left: g.play.x + (g.play.w - groupW) / 2, pitch, mid: (n - 1) / 2 };
}

export function layout(input: LayoutInput, viewport: Viewport): Layout {
  const g = withCompanions(geometry(viewport), input.companions);
  if (input.sideboard) g.sideboard = true;
  const boxes = new Map<string, Box>();
  const rowOf = new Map<string, RowId>();
  const slots: Slot[] = [];
  const overcrowded: string[] = [];

  const byId = new Map(input.battlefield.map((card) => [card.id, card]));
  // Arrival order (§7.52a L6): Forge's timestamp, else Forge's zone order.
  const arrived = new Map(
    input.battlefield.map((card, index) => [card.id, [card.enteredAt ?? index, index] as const]),
  );
  const arrival = (a: LayoutCard, b: LayoutCard): number => {
    const [ta, ia] = arrived.get(a.id)!;
    const [tb, ib] = arrived.get(b.id)!;
    return ta - tb || ia - ib;
  };

  // Attachments ride with their host (§7.52a L7) when the host is here. Spec
  // 0239 (G7) -- a chain (an Aura on an Equipment a creature wears) is all
  // gathered onto the card at its foot: only that card has a place of its own.
  const hostOf = (card: LayoutCard): LayoutCard | undefined =>
    card.attachedTo !== null && card.attachedTo !== card.id ? byId.get(card.attachedTo) : undefined;
  const attachmentsOf = new Map<string, LayoutCard[]>();
  for (const card of input.battlefield) {
    let foot = hostOf(card);
    // Two cards on each other can't be in a game; here they must not hang it.
    for (let up = foot, n = 0; up && n < input.battlefield.length; n++) {
      foot = up;
      up = hostOf(up);
    }
    if (!foot || foot === card) continue;
    const list = attachmentsOf.get(foot.id) ?? [];
    list.push(card);
    attachmentsOf.set(foot.id, list);
  }
  for (const list of attachmentsOf.values()) list.sort(arrival);
  const hosts = new Set(attachmentsOf.keys());
  /** Its tabs: the Auras and Equipment on it, then (spec 0085) the cards it holds. */
  const tabsOf = (card: LayoutCard): number =>
    (attachmentsOf.get(card.id)?.length ?? 0) + (card.holding?.length ?? 0);
  const isAttachment = (card: LayoutCard): boolean =>
    card.attachedTo !== null && byId.has(card.attachedTo) && card.attachedTo !== card.id;

  // Phase 10 A-12 (Amendment 15, replacing spec 0037's riding): a blocker
  // stands facing the attacker it blocks, in its own side's front line --
  // never on it. (Spec 0037: an attacker's twins blocked by twins stack.)
  const ridersOf = new Map<string, LayoutCard[]>();
  for (const card of [...input.battlefield].sort(arrival)) {
    const host = card.blocks ? byId.get(card.blocks) : undefined;
    if (!card.blocking || !host || !host.attacking || isAttachment(card) || isAttachment(host))
      continue;
    const list = ridersOf.get(host.id) ?? [];
    list.push(card);
    ridersOf.set(host.id, list);
  }
  const riding = new Set([...ridersOf.values()].flat().map((card) => card.id));

  // Group the free-standing permanents into slots, per side and kind; a
  // side's attackers are its front line (Phase 10 A-11).
  type Group = { side: Side; kind: LineKind; slots: LayoutCard[][] };
  const groups = new Map<string, Group>();
  const piles = new Map<string, LayoutCard[]>();
  // Spec 0093: each slot's key in its land row -- "p:" an untapped pile's
  // place, "e:" one in the tapped group (tapped, or picked to pay).
  const slotKey = new Map<LayoutCard[], string>();
  const pileCount = new Map<string, number>();
  const ordered: Record<Side, (PilePlace & { members: LayoutCard[] })[]> = {
    viewer: [],
    opponent: [],
  };
  for (const card of [...input.battlefield].sort(arrival)) {
    if (isAttachment(card)) continue;
    const side: Side = card.seat === input.viewerSeat ? "viewer" : "opponent";
    if (riding.has(card.id)) {
      // Facing its attacker: placed there, but its own place at home is kept.
      ordered[side].push({ key: `id:${card.id}`, ids: [card.id], members: [card] });
      continue;
    }
    const kind: LineKind = card.attacking && !isAttachment(card) ? "front" : kindOf(card);
    const groupKey = `${side}:${kind}`;
    let group = groups.get(groupKey);
    if (!group) {
      group = { side, kind, slots: [] };
      groups.set(groupKey, group);
    }
    const key = pileKey(card, hosts, ridersOf.get(card.id));
    const pile = key === null ? undefined : piles.get(key);
    // Spec 0036: a full stack stays full; the next twin starts another.
    if (pile && pile.length < PILE_MAX) {
      pile.push(card);
      // Its k-th blockers are the pile's: twins of the first card's, in that order.
      const lead = ridersOf.get(pile[0]!.id);
      if (lead) ridersOf.set(card.id, matchRiders(lead, ridersOf.get(card.id)!));
    } else {
      const slot = [card];
      group.slots.push(slot);
      if (key !== null) piles.set(key, slot);
      const base = key ?? `id:${card.id}`;
      const nth = pileCount.get(base) ?? 0;
      pileCount.set(base, nth + 1);
      slotKey.set(slot, `${card.tapped || card.paying ? "e" : "p"}:${base}#${nth}`);
      if (kind !== "land") ordered[side].push({ key: base, ids: [], members: slot });
    }
  }
  // Spec 0256 (item 7): the piles in the order they stood in, not by who is now
  // the oldest of each -- so a card that taps or leaves moves out beside them.
  const order = {} as Record<Side, PilePlace[]>;
  for (const side of ["viewer", "opponent"] as const) {
    const places = ordered[side].map((p) => ({ ...p, ids: p.members.map((c) => c.id) }));
    const kept = keepOrder(places, input.previousOrder?.[side] ?? []);
    order[side] = kept.map(({ key, ids }) => ({ key, ids }));
    const at = new Map(kept.map((p, i) => [p.members, i]));
    for (const kind of ["front", "creature", "other"] as const)
      groups.get(`${side}:${kind}`)?.slots.sort((a, b) => at.get(a)! - at.get(b)!);
  }

  // Spec 0040 — each side's lines and size, then every slot's box. The
  // attacking side first: the other side's blockers stand facing its
  // attackers (Phase 10 A-12).
  const lines: Line[] = [];
  const scales: Record<Side, number> = { viewer: 1, opponent: 1 };
  const sharing: Record<Side, Sharing | null> = { viewer: null, opponent: null };
  const attackingSide: Side =
    groups.has("viewer:front") && !groups.has("opponent:front") ? "viewer" : "opponent";
  const sides: Side[] =
    attackingSide === "viewer" ? ["viewer", "opponent"] : ["opponent", "viewer"];
  /** Each attacker slot placed: its members and its box, left to right. */
  const attackSlots: { members: LayoutCard[]; box: Box; lead: string }[] = [];
  const lands = {} as Record<Side, LandRow>;
  const overflow: Record<Side, string[]> = { viewer: [], opponent: [] };
  for (const side of sides) {
    const kinds = new Map<LineKind, LayoutCard[][]>();
    for (const kind of KIND_ORDER) {
      const group = groups.get(`${side}:${kind}`);
      if (group) kinds.set(kind, group.slots);
    }
    // The defender's front line: each attacker slot's k-th blockers, a slot
    // each, in the attackers' order (left to right), so each stands facing it.
    const facingOf: string[] = [];
    if (side !== attackingSide && attackSlots.length > 0) {
      const blockSlots: LayoutCard[][] = [];
      for (const a of [...attackSlots].sort((p, q) => p.box.x - q.box.x)) {
        const deepest = Math.max(0, ...a.members.map((m) => ridersOf.get(m.id)?.length ?? 0));
        for (let k = 0; k < deepest; k++) {
          const ids = a.members.flatMap((m) => {
            const rider = ridersOf.get(m.id)?.[k];
            return rider ? [rider] : [];
          });
          if (ids.length === 0) continue;
          blockSlots.push(ids);
          facingOf.push(a.lead);
        }
      }
      if (blockSlots.length > 0) kinds.set("front", blockSlots);
    }
    const tapped = new Map(
      [...kinds].map(([kind, list]) => [kind, list.map((members) => members[0]!.tapped)]),
    );
    // Phase 10 A-17: a host's tabs need room beside it. A-12: an attacker
    // needs room for the blockers standing side by side facing it, half
    // each side of it, so they stand centred on it.
    const facingRoom = (kind: LineKind, members: readonly LayoutCard[]) => {
      if (kind !== "front" || side !== attackingSide) return 0;
      const facing = Math.max(0, ...members.map((m) => ridersOf.get(m.id)?.length ?? 0));
      return (Math.max(0, facing - 1) * g.referencePitch) / 2;
    };
    const extras = new Map(
      [...kinds].map(([kind, list]) => [
        kind,
        list.map((members) => {
          const tabs = g.cardH * tabRoom(tabsOf(members[0]!));
          return Math.max(tabs, facingRoom(kind, members));
        }),
      ]),
    );
    const pres = new Map(
      [...kinds].map(([kind, list]) => [kind, list.map((members) => facingRoom(kind, members))]),
    );
    // Spec 0093: the land row, from the one before unless this side's untap
    // step has come since (the tidy-up: arrival order again).
    const landSlots = kinds.get("land") ?? [];
    const turn = input.landTurns?.[side];
    const kept = input.previousLands?.[side];
    const before = kept && (turn === undefined || kept.turn === turn) ? kept : undefined;
    const landKeys = landSlots.map((members) => {
      const own = slotKey.get(members)!;
      // Spec 0079: a held spot takes its card's place, when that is empty now.
      const lead = members[0]!;
      const was = lead.held ? before?.at[lead.id.replace(/^held:/, "")] : undefined;
      return was && !landSlots.some((m) => slotKey.get(m) === was) ? was : own;
    });
    const row = landRow(landSlots, landKeys, extras.get("land") ?? [], before, turn ?? kept?.turn);
    lands[side] = row.row;
    // Spec 0150: the other permanents' order towards the land row's end
    // (regionRank, then arrival), and which stood on a middle line last time.
    const otherSlots = kinds.get("other") ?? [];
    const fill = otherSlots
      .map((members, i) => ({ i, rank: regionRank(members[0]!) }))
      .sort((a, b) => a.rank - b.rank || a.i - b.i)
      .map((x) => x.i);
    const wasIds = input.previousOverflow?.[side];
    const was = wasIds ? new Set(wasIds) : undefined;
    const wasOverflow = was
      ? new Set(otherSlots.flatMap((members, i) => (members.some((c) => was.has(c.id)) ? [i] : [])))
      : undefined;
    const plan = sizeSide(
      side,
      tapped,
      g,
      input.previousScale?.[side],
      extras,
      pres,
      row.places,
      fill,
      wasOverflow,
      row.row.room,
      row.row.ends.length > row.row.room ? TAPPED_SLIVER : SLIVER,
    );
    overflow[side] = plan.lines.flatMap((line) =>
      line.kind === "other" && line.index > 0
        ? line.slots.flatMap((i) => otherSlots[i]!.map((c) => c.id))
        : [],
    );
    scales[side] = plan.scale;
    sharing[side] = plan.sharing;
    if (plan.overcrowded) overcrowded.push(side);
    const w = g.cardW * plan.scale;
    const h = g.cardH * plan.scale;

    const hasFront = plan.lines.some((line) => line.kind === "front");
    plan.lines.forEach((line, lineIndex) => {
      const rowId: RowId =
        line.kind === "front"
          ? `${side}:creature-1`
          : `${side}:${line.kind}-${line.index + 1 + (line.kind === "creature" && hasFront ? 1 : 0)}`;
      lines.push({
        id: rowId,
        side,
        kind: line.kind === "front" ? "creature" : line.kind,
        rect: line.rect,
        scale: plan.scale,
        ...(line.shared ? { shared: true } : {}),
      });
      const top = line.rect.y + (line.rect.h - h) / 2;
      // A-12: the blockers' places, each group facing its attacker.
      let xs = line.plan.xs;
      if (line.kind === "front" && facingOf.length > 0) {
        const slotsHere = line.slots.map((i) => kinds.get("front")![i]!);
        const widths = slotsHere.map(
          (members) => w + g.cardH * tabRoom(tabsOf(members[0]!)) * plan.scale,
        );
        const groupsHere: { centre: number; widths: number[]; at: number[] }[] = [];
        line.slots.forEach((slotIndex, i) => {
          const lead = facingOf[slotIndex]!;
          const host = attackSlots.find((a) => a.lead === lead)!;
          const last = groupsHere[groupsHere.length - 1];
          const centre = host.box.x + host.box.w / 2;
          if (last && last.centre === centre) {
            last.widths.push(widths[i]!);
            last.at.push(i);
          } else groupsHere.push({ centre, widths: [widths[i]!], at: [i] });
        });
        const placed = faceBlockers(
          groupsHere,
          g.referencePitch * plan.scale - w,
          line.rect.x,
          line.rect.x + line.rect.w,
        );
        if (placed) {
          const out = [...xs];
          groupsHere.forEach((group, j) => group.at.forEach((i, n) => (out[i] = placed[j]![n]!)));
          xs = out;
        }
      }
      line.slots.forEach((slotIndex, i) => {
        const members = kinds.get(line.kind)![slotIndex]!;
        const lead = members[0]!;
        // Phase 10 A-11 (replacing PHASE 7 AMENDMENT 4's "an attacker keeps
        // its place"): attackers are the front line, nearest the middle.
        const box: Box = {
          x: xs[i]!,
          y: top,
          w,
          h,
          scale: plan.scale,
          // Spec 0070: picked to tap leans as a tapped card does.
          rotation: lead.tapped || lead.paying === "lean" ? TAPPED_TILT : 0,
          // Left to right, so a card overlaps the one before it (§7.9);
          // each stretch in plan.lines adds 400 (a shared line is two
          // stretches), far under LAYER.hand. Spec 0093: a land row
          // is laid right to left, so its order is turned round -- by place,
          // so a land leaving its place changes no other land's z.
          z: LAYER.cards + (lineIndex * 100 + (line.places?.[i] ?? i)) * 4,
        };
        const attachedCards = attachmentsOf.get(lead.id) ?? [];
        for (const member of members) {
          boxes.set(member.id, box);
          rowOf.set(member.id, rowId);
        }
        // An Aura or Equipment is drawn as a tab on its host (PHASE 7
        // AMENDMENT 4; a side tab since Phase 10 A-17), so it is where its
        // host is.
        for (const card of attachedCards) {
          boxes.set(card.id, box);
          rowOf.set(card.id, rowId);
        }
        const faces =
          line.kind === "front" && side !== attackingSide ? facingOf[slotIndex] : undefined;
        slots.push({
          row: rowId,
          ids: members.map((card) => card.id),
          attached: attachedCards.map((card) => card.id),
          box,
          ...(faces ? { faces } : {}),
        });
        if (line.kind === "front" && side === attackingSide) {
          attackSlots.push({ members, box, lead: lead.id });
        }
      });
    });
  }

  spreadFights(g, slots, boxes, rowOf, lines);

  // The viewer's hand: a shallow arc along the baseline, centred in the
  // play area, partly below the edge (§7.52a, from the canvas).
  const reach = input.keepRight?.viewer;
  const fan = handFan(input.hand.length, g, handKeep(g, "viewer", reach), {
    left: g.play.x + handCornerKeep(g, "viewer"),
    right: g.play.x + g.play.w - Math.max(g.inset, handRightKeep(g, "viewer", reach)),
  });
  input.hand.forEach((card, i) => {
    const off = i - fan.mid;
    boxes.set(card.id, {
      x: fan.left + i * fan.pitch,
      y: g.handTop + Math.abs(off) * HAND_DIP * g.height,
      w: g.cardW,
      h: g.cardH,
      scale: 1,
      rotation: off * HAND_TILT,
      z: LAYER.hand + i,
    });
  });

  // Spec 0031 — the opponent's hand: the viewer's mirrored about the
  // board's middle, fanning down from the top edge into the band above
  // the opponent's back row.
  const theirs = input.opponentHand ?? [];
  const theirFan = handFan(theirs.length, g, handKeep(g, "opponent", input.keepRight?.opponent));
  theirs.forEach((card, i) => {
    const off = i - theirFan.mid;
    boxes.set(card.id, {
      x: theirFan.left + i * theirFan.pitch,
      y: g.height - g.handTop - g.cardH - Math.abs(off) * HAND_DIP * g.height,
      w: g.cardW,
      h: g.cardH,
      scale: 1,
      rotation: -off * HAND_TILT,
      z: LAYER.hand + i,
    });
  });

  if (input.previousLayout) keepUnchanged(input.previousLayout, slots, boxes, lines);
  return {
    geometry: g,
    boxes,
    slots,
    rowOf,
    lines,
    scales,
    sharing,
    overcrowded,
    lands,
    overflow,
    order,
  };
}

/**
 * Spec 0188 (owner 2026-12-11, by prompt) -- while blocks are set (a blocker
 * stands facing its attacker, Phase 10 A-12), each side's creature lines --
 * the fight row nearest the middle and the creature lines behind it -- step
 * out from the middle together, so the fight row's gap across the middle
 * opens to FIGHT_GAP. They take only the spare room before the next line that
 * stays (other permanents, lands) or the band's edge: lands, other
 * permanents (spec 0163), the hands and the rail never move, and no line
 * comes nearer another than lines already stand. Out of combat the lines
 * are where they always were, so the cards glide back.
 */
function spreadFights(
  g: Geometry,
  slots: readonly Slot[],
  boxes: Map<string, Box>,
  rowOf: ReadonlyMap<string, RowId>,
  lines: Line[],
): void {
  if (!slots.some((slot) => slot.faces)) return;
  const front = (side: Side) => lines.find((l) => l.id === `${side}:creature-1`);
  const top = front("opponent");
  const bottom = front("viewer");
  if (!top || !bottom) return;
  const cardTop = (l: Line) => l.rect.y + (l.rect.h - g.cardH * l.scale) / 2;
  const gap = cardTop(bottom) - (cardTop(top) + g.cardH * top.scale);
  const need = Math.max(0, FIGHT_GAP * g.height - gap) / 2;
  if (need <= 0) return;
  for (const side of ["opponent", "viewer"] as const) {
    const out = side === "opponent" ? -1 : 1;
    const own = lines.filter((l) => l.side === side);
    const half = g.halves[side];
    // The creature lines (the fight row first, nearest the middle); the
    // rest -- lands, and other permanents (spec 0163: they never move in
    // combat) -- stay where they are.
    const moving = own.filter((l) => l.kind === "creature");
    if (moving.length === 0) continue;
    const staying = own.filter((l) => l.kind !== "creature");
    // The room: from each creature line out to the nearest line that stays
    // across from it (sharing some of its width), or to the band's edge.
    let room =
      side === "opponent"
        ? Math.min(...moving.map((l) => l.rect.y)) - half.y
        : half.y + half.h - Math.max(...moving.map((l) => l.rect.y + l.rect.h));
    for (const m of moving)
      for (const f of staying) {
        const across =
          Math.min(m.rect.x + m.rect.w, f.rect.x + f.rect.w) - Math.max(m.rect.x, f.rect.x);
        if (across <= 1e-6) continue;
        const ahead =
          side === "opponent" ? m.rect.y - (f.rect.y + f.rect.h) : f.rect.y - (m.rect.y + m.rect.h);
        if (ahead >= -1e-6) room = Math.min(room, ahead);
      }
    const d = Math.min(need, Math.max(0, room));
    if (d <= 0) continue;
    const ids = new Set(moving.map((l) => l.id));
    const moved = new Set<Box>();
    for (const [id, row] of rowOf) {
      if (!ids.has(row)) continue;
      const box = boxes.get(id)!;
      if (moved.has(box)) continue;
      moved.add(box);
      box.y += out * d;
    }
    lines.forEach((l, i) => {
      if (moving.includes(l)) lines[i] = { ...l, rect: { ...l.rect, y: l.rect.y + out * d } };
    });
  }
}

function sameBox(a: Box, b: Box): boolean {
  return (
    a.x === b.x &&
    a.y === b.y &&
    a.w === b.w &&
    a.h === b.h &&
    a.scale === b.scale &&
    a.rotation === b.rotation &&
    a.z === b.z
  );
}

function sameIds(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id, i) => id === b[i]);
}

/**
 * Spec 0096 -- every place, box and line equal to the layout before keeps
 * that layout's object (in place, in the arrays and map just built), so a
 * card nothing happened to is the same Slot and Box as last time.
 */
function keepUnchanged(
  before: Pick<Layout, "slots" | "boxes" | "lines">,
  slots: Slot[],
  boxes: Map<string, Box>,
  lines: Line[],
): void {
  const wasSlot = new Map(before.slots.map((slot) => [slot.ids[0]!, slot]));
  slots.forEach((slot, i) => {
    const was = wasSlot.get(slot.ids[0]!);
    if (
      !was ||
      was.row !== slot.row ||
      was.faces !== slot.faces ||
      !sameIds(was.ids, slot.ids) ||
      !sameIds(was.attached, slot.attached) ||
      !sameBox(was.box, slot.box)
    )
      return;
    slots[i] = was;
    for (const id of slot.ids) boxes.set(id, was.box);
    for (const id of slot.attached) boxes.set(id, was.box);
  });
  // The hands' boxes, one by one (a slot's are kept above).
  for (const [id, box] of boxes) {
    const was = before.boxes.get(id);
    if (was && was !== box && sameBox(was, box)) boxes.set(id, was);
  }
  const wasLine = new Map(before.lines.map((line) => [line.id, line]));
  lines.forEach((line, i) => {
    const was = wasLine.get(line.id);
    if (
      was &&
      was.side === line.side &&
      was.kind === line.kind &&
      was.scale === line.scale &&
      Boolean(was.shared) === Boolean(line.shared) &&
      was.rect.x === line.rect.x &&
      was.rect.y === line.rect.y &&
      was.rect.w === line.rect.w &&
      was.rect.h === line.rect.h
    )
      lines[i] = was;
  });
}
