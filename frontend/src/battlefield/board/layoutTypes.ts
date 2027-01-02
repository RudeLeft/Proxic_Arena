// What the layout is given and what it answers.

import type { Around } from "./around";
import type { CompanionSides } from "./companion";
import type { GivenBy } from "../../match/board";
import type { CardStates, StatePeople } from "../../cards/cardStates";
import type { Kind, RowId, Side, Wing } from "./sizes";

// --- inputs and outputs ---------------------------------------------------

/** What layout needs to know about a permanent. A subset of the
 * snapshot card (frontend/src/match/board.ts), so any snapshot card fits. */
export interface LayoutCard {
  id: string;
  /** The controller's seat (the snapshot card's `seat`). */
  seat: number;
  name: string;
  /** Forge's precedence already: creature, else land, else other
   * (CardFacts.kindOf). "unknown" falls back to other. */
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
  /** It dies by its power (Zilortha): what is left to deal. */
  dies?: { at: number; left?: number } | undefined;
  keywords: readonly string[];
  counters: readonly { name: string; count: number }[];
  attachedTo: string | null;
  /** An Aura on a player (a Curse): the seat it enchants. */
  attachedToPlayer?: number;
  /** Forge's entry timestamp. Absent until the worker sends
   * it; the snapshot's own order (Forge's zone order) is used instead. */
  enteredAt?: number;
  /** A token. Absent until the worker sends it: then no
   * token piles. */
  token?: boolean;
  /**
   * Picked to pay a cost not yet paid, or chosen as a target: it stands apart from its
   * pile (so it can be marked, and clicked to take it back); "lean" -- picked
   * to tap -- it leans as a tapped card does (TAPPED_TILT), never sideways.
   */
  paying?: "lean" | "mark";
  /**
   * The owner's choice: the place of a permanent that has left while a
   * spell still aims at it, held empty: drawn alone, never in a pile.
   */
  held?: boolean;
  /**
   * What this attacker attacks ("player:2", "card:N"), set
   * only while it is attacking and unblocked: such identical attackers
   * pile together, one card and one fire line.
   */
  attackPile?: string;
  /** Chosen to attack, the attack not sent yet: a step forward from its own place (the owner's choice). */
  stepped?: boolean;
  /** The attacker this blocker blocks (the first, when it
   * blocks several): it stands facing it. */
  blocks?: string;
  /** Facts a stack compares (absent: as if none). */
  damage?: number;
  ringBearer?: boolean;
  commander?: boolean;
  sector?: string | null;
  sprocket?: number | null;
  /** Phased out, or holding regeneration shields: a stack compares these too. */
  phasedOut?: boolean | undefined;
  shields?: number | undefined;
  /** A 'prevent the next N damage' shield: a stack compares it too. */
  preventNext?: number | undefined;
  /** Gained keywords, a given "can't be blocked", lost abilities: a stack compares these too. */
  gained?: readonly string[] | undefined;
  unblockable?: boolean | undefined;
  /** Haste matters this turn: the haste sigil where the zZz would be. */
  hasty?: boolean | undefined;
  /** Which other card gives it what: a stack compares these too. */
  givenBy?: readonly GivenBy[] | undefined;
  /** Its states (state sigils), and who is who for their notes: a stack compares them too. */
  states?: CardStates | undefined;
  statePeople?: StatePeople | undefined;
  /** A copy, of what (when sent), and prepared: a stack compares them. */
  copy?: boolean | undefined;
  copyOf?: string | undefined;
  prepared?: object | undefined;
  lostAbilities?: boolean | undefined;
  /**
   * The exiled cards it holds: each a picture tab on its
   * right edge, after any Aura and Equipment tabs, so its slot is wider by
   * them and it never stacks.
   */
  holding?: readonly { id: string }[] | undefined;
  /**
   * Soulbond: its partner's id. A paired card stands alone (never
   * in a pile): pointing at it lights its own partner, and the link is its own.
   */
  pairedWith?: string | undefined;
}

export interface LayoutInput {
  battlefield: readonly LayoutCard[];
  /** The viewer's own hand, in Forge's order. */
  hand: readonly { id: string }[];
  /** The opponent's hand: a back for each hidden card, the
   * card for one shown to the viewer. */
  opponentHand?: readonly { id: string }[];
  /** Whose view this is (the layout is per viewer). */
  viewerSeat: number;
  /** Who sits where, in a game of 3 or 4; absent, everyone but the viewer is across. */
  around?: Around | undefined;
  /** Each commander's card and whose it is: at the sides it stands first, bigger than the rest. */
  leads?: Readonly<Record<string, number>> | undefined;
  /**
   * Each side's card size in the layout before this one. A side
   * grows back only with room to spare (GROW_SHOW), so one card coming and
   * going never makes it jump between sizes. Passed in, never stored here.
   */
  previousScale?: Partial<Record<Side, number>>;
  /** Both sides' size this turn when it is above Normal (grow.ts). */
  grown?: number | undefined;
  /**
   * How far each side's fan of cards from the piles reaches
   * into the table from the column (pileFan.ts fanReach): that side's hand
   * closes up rather than reach under it. Absent: nothing to keep clear.
   */
  keepRight?: Partial<Record<Side, number>> | undefined;
  /**
   * The owner's choice: the sides with a companion waiting
   * beside their plate (companion.ts): the layout's geometry carries each
   * one's box, that side's lines end left of it and its hand closes up.
   */
  companions?: CompanionSides | undefined;
  /** Your plate has a Sideboard pile: its row holds four, not three. */
  sideboard?: boolean | undefined;
  /**
   * Each side's land row as the layout before this one left it
   * (Layout.lands): its places and its tapped group, so a land that taps
   * leaves every other pile where it was. Passed in, never stored here.
   */
  previousLands?: Partial<Record<Side, LandRow>> | undefined;
  /**
   * The turn of each side's latest untap step, given while it
   * is that side's turn: a row remembered from an earlier turn re-packs (the
   * tidy-up). Absent for a side: its row is kept as it was.
   */
  landTurns?: Partial<Record<Side, number>> | undefined;
  /**
   * The layout before this one: a place whose members, tabs and
   * box are unchanged keeps that layout's Slot and Box objects (and a line
   * its Line), so what the board drew from them can be kept as it is.
   * Passed in, never stored here; it changes no number.
   */
  previousLayout?: Pick<Layout, "slots" | "boxes" | "lines"> | null | undefined;
  /**
   * (stickiness) each side's noncreatures that stood on a middle
   * line in the layout before (Layout.overflow): one of them moves back to
   * the land row only with a card's room to spare. Passed in, never stored
   * here; absent, every noncreature goes where it fits best.
   */
  previousOverflow?: Partial<Record<Side, readonly string[]>> | undefined;
  /**
   * Each side's piles (all but its lands) in the order
   * the layout before this one gave them (Layout.order): a pile keeps its
   * place when one of its cards taps or leaves. Passed in, never stored here;
   * absent, arrival order.
   */
  previousOrder?: Partial<Record<Side, readonly PilePlace[]>> | undefined;
}

/** One pile (or single) in a side's order: what it is, and who is in it. */
export interface PilePlace {
  key: string;
  ids: readonly string[];
}

/**
 * A side's land row, remembered between layouts: `places` are
 * the untapped piles' places, nearest the anchor first (a place whose pile
 * has emptied is held until the tidy-up); `ends` the tapped group's, at the
 * row's far (left) end, in the order they joined. Each is a slot's key.
 */
export interface LandRow {
  turn?: number | undefined;
  places: readonly string[];
  ends: readonly string[];
  /** Each land's slot key, so a held spot takes its card's place. */
  at: Readonly<Record<string, string>>;
  /**
   * How many tapped piles the side's other permanents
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
 * it) or a pile of identical ones. */
export interface Slot {
  row: RowId;
  /** Every object in the slot's pile, oldest first; one for a single. */
  ids: string[];
  /** Its Auras and Equipment, oldest first; drawn as tabs on its side. */
  attached: string[];
  box: Box;
  /** A blocker standing facing its attacker (the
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
  /** Everything left of the rail; the lines stretch across it. */
  play: Rect;
  rail: Rect;
  /** Each side's band of lines. */
  halves: Record<Side, Rect>;
  /** A game of 3 or 4: who sits where, and the strips of the players at the sides. */
  around?: Around;
  wings?: Partial<Record<Wing, Rect>>;
  /** A full-size line's height, and the step between line tops. */
  lineH: number;
  /** How far in from the table's sides everything keeps, clear of its gold edge (EDGE_ROOM). */
  edge: number;
  /** Each side's card size, once laid out: what stands above or below its lands asks (landTop). */
  sizes?: Record<Side, number>;
  linePitch: number;
  handTop: number;
  /**
   * The owner's choice: each companion waiting beside its
   * plate, where it stands (companion.ts): the table keeps it clear. Absent:
   * none waits.
   */
  companions?: Partial<Record<Side, Rect>>;
  /** Each commander's box, a part of the above. */
  commandBoxes?: Partial<Record<Side, Rect>>;
  /** Your plate's row of piles has the Sideboard as its fourth (motion.ts anchors). */
  sideboard?: boolean;
}

/** One line as laid out: one kind, at its side's size. */
export interface Line {
  id: RowId;
  side: Side;
  kind: Kind;
  /** Its stretch of the line: the whole play width, or (shared) one kind's end of it. */
  rect: Rect;
  scale: number;
  /** Two kinds share this line, each from its own end: this is one's stretch. */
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
  /** The lines in use, and each side's card size. */
  lines: Line[];
  scales: Record<Side, number>;
  /** Which line each side's other permanents share, if any. */
  sharing: Record<Side, Sharing | null>;
  /** Sides ("viewer", "opponent") whose cards show less than the minimum
   * sliver even at the smallest size. */
  overcrowded: string[];
  /** Each side's land row, for the next layout's previousLands. */
  lands: Record<Side, LandRow>;
  /**
   * Each side's noncreatures on a middle line (not at the land
   * row's end), every pile member: the next layout's previousOverflow.
   */
  overflow: Record<Side, string[]>;
  /** Each side's piles in order, for the next layout's previousOrder. */
  order: Record<Side, PilePlace[]>;
  /** What stands in each strip at the sides, for the words beside it (Wing.tsx). */
  wings?: Partial<Record<Wing, WingLaid>>;
}

/**
 * Which line a side's other permanents share, if any:
 * "land" when some stand at the land row's right end (planRegionSide),
 * else "creature" when they share the creatures' last row.
 */
export type Sharing = "land" | "creature";

/** A player at the side of the table, as laid out: where their lands' pile is, and its count. */
export interface WingLaid {
  /** Where a commander stands that is not on the battlefield, or stood there: first, then its partner. */
  leads: Rect[];
  /** Where each one's words may start: right of what is attached to it. */
  words: number[];
  lands: { at: Rect; count: number; ready: number } | null;
}
