// What the table is drawn from: the board, its openings, moments and moving tiles.

import type { LifeChanges, SurviveHow } from "../../match/board";
import type { SizeChanges } from "../motion/sizeTicks";
import type {
  BoardCard,
  BoardHandCard,
  CombatView,
  DamageWave,
  Merge,
  OpponentHandCard,
  Return,
  StackView,
} from "./boardTypes";
import type { AnchorId, Fate } from "../motion/motion";
import type { FanCard } from "./pileFan";

export interface BoardData {
  battlefield: BoardCard[];
  hand: BoardHandCard[];
  /** Spec 0031 — the opponent's hand: a back per hidden card (its count is
   * the snapshot's), then the cards the server showed this viewer. */
  opponentHand: OpponentHandCard[];
  combat: CombatView | null;
  stack: StackView[];
  /**
   * Spec 0082 -- the copies on their way onto the stack (storm's, Fork's, a
   * Resonator's), grouped as they will be there: each group beside the
   * entry it copies, its "xN" counting up as targets are picked.
   */
  copying: StackView[];
  damage: DamageWave | null;
  /** Spec 0077 -- the round's life and poison changes. */
  life: LifeChanges | null;
  /** Spec 0078 -- each permanent's size and counters that changed this round. */
  sizes: SizeChanges | null;
  arrivals: Map<string, AnchorId>;
  departures: Map<string, AnchorId>;
  /** Phase 10 A-10 -- each permanent that cards merged into this update, and those cards. */
  merges: Map<string, Merge>;
  /** Phase 10 A-14 -- each card that went back to a hand or onto/into a library, from the table or the stack. */
  returns: Map<string, Return>;
  /** Spec 0074 -- the cards discarded, milled, or moved out of a graveyard or exile this update. */
  tileMoves: TileMove[];
  /**
   * Spec 0074 -- the spells countered this update (each spell's own card).
   * Spec 0101, item 2 -- and every stack entry that left without resolving
   * (`left`: countered, or ended by Time Stop), by its stack id: an
   * ability has no card, and must not take the resolved path.
   */
  countered: Set<string>;
  /** Spec 0101, item 2 -- each entry that left without resolving (stack id), and what did it (card id). */
  leftBy: Map<string, string>;
  /** Spec 0079 -- the spells that fizzled this update (each spell's own card): their targets were gone. */
  fizzled: Set<string>;
  /** Spec 0080 -- flickers and survivors this update, as the game says; null for none. */
  survive: Survive | null;
  /** Spec 0084 -- spent cards, library shuffles and crews this update; null for none. */
  moments: Moments | null;
  /** Spec 0087 -- the cards some player may still use from a graveyard or an exile: the fans. */
  fans: FanCard[];
  /** Spec 0089 (Q2 A) -- before the first turn: each hand's deal, mulligan and put-back; null for none. */
  opening?: Opening | null;
  /** Spec 0102, item 1 -- the game restarted: the sweep from game 1's table to the empty one; null for none. */
  restart?: RestartSweep | null;
}

/**
 * Spec 0102, item 1 -- the sweep of a restart (Karn Liberated), from the
 * board drawn (game 1's last) to the empty table between the games: whose
 * library each card on the table goes home to (its owner's, public), the
 * tokens (they cease to exist), how many cards land in each library (the
 * game's counts), and how many leave each graveyard and exile pile for it.
 * A new key is a new restart (a board plays it once).
 */
export interface RestartSweep {
  key: string;
  owners: Map<string, "viewer" | "opponent">;
  tokens: Set<string>;
  landing: Map<"viewer" | "opponent", number>;
  piles: { side: "viewer" | "opponent"; zone: "graveyard" | "exile"; n: number; ids: string[] }[];
}

/**
 * Spec 0089 (Q2 A) -- before the first turn, what moved between each
 * player's library and hand this update, from the game's own record: `out`
 * cards back into the library (a mulligan's seven, "shuffled"; a put-back,
 * "bottom"), `dealt` cards from it into the hand (by id where this viewer may
 * know them: its own; the other player's are backs, counted). A new key is a
 * new update (a board plays it once).
 */
export interface Opening {
  key: string;
  sides: Map<"viewer" | "opponent", OpeningSide>;
}

export interface OpeningSide {
  out: number;
  where: "shuffled" | "bottom" | "top" | null;
  dealt: number;
  /** Its own dealt cards' ids (the viewer's side only). */
  ids: string[];
}

/**
 * Spec 0084 -- what this update says that the board alone cannot: the
 * permanents that were SPENT (sacrificed as a cost, by their own ability, a
 * Saga's end -- fold and go, never the defeated look), the libraries
 * shuffled (whose: the riffle plays on that pile), and each vehicle crewed
 * and the creatures that crewed it (gold motes run from them). A new key is
 * a new update (a board plays it once).
 */
export interface Moments {
  key: string;
  spent: Set<string>;
  shuffles: ("viewer" | "opponent")[];
  crewed: Map<string, string[]>;
  /**
   * Spec 0125, item 1 -- the attackers whose lone block the game refused on
   * this board because they have menace (`blockRefused`): their menace
   * squares pop.
   */
  menaceRefused?: Set<string>;
}

/**
 * Spec 0080 -- this update's flickers (each card exiled and returned in one
 * go, and whose exile it went by), and its survivors: a regeneration shield
 * used, a destroy an indestructible permanent shrugged off, or an umbra or a
 * shield counter used instead (`SurviveHow`). A new key is a new update (a
 * board plays it once).
 */
export interface Survive {
  key: string;
  flickers: Map<string, "viewer" | "opponent">;
  survived: Map<string, SurviveHow>;
  /** Spec 0089 (Q4 B) -- each Aura destroyed instead of its creature (umbra armor): Aura -> creature. */
  umbras?: Map<string, string>;
  /** Each permanent that phased in (false) or out (true). */
  phased: Map<string, boolean>;
}

/** Spec 0074 -- a pile on the plate a card is drawn leaving or reaching. */
export type TileZone = "library" | "graveyard" | "exile";

/** Spec 0074 -- what a card looked like where this viewer could see it. */
export interface TileFace {
  name: string;
  kind: string;
  types: string;
  power: number | null;
  toughness: number | null;
  art: string | null;
  crop: string | null;
  faceDown: boolean;
  known: boolean;
}

/**
 * Spec 0074 -- one card discarded (a hand to a graveyard), milled (a library
 * to a graveyard), or moved out of a graveyard or exile, as the game moved
 * it. `card` is its id where this viewer saw it (the graveyard or exile it
 * went to or came from, the hand it left): a card that went into a place
 * hidden from the viewer (the other player's hand, a library) has no id
 * there, so it is the one gone from the graveyard the page drew (compared,
 * never sent on), and the page draws that public card leaving -- never an
 * id for where it is now.
 */
export interface TileMove {
  card: string;
  from: { zone: TileZone | "hand"; side: "viewer" | "opponent" };
  to: { zone: TileZone | "hand" | "battlefield"; side: "viewer" | "opponent" };
  face: TileFace;
  /** It went where this viewer cannot see it (a library, the other player's hidden hand). */
  hidden: boolean;
  /** Into a library: where, when the game says (A-14). */
  where: "top" | "bottom" | "shuffled" | null;
}

/**
 * Spec 0088 (Q1 A) -- a trigger whose card lies in a graveyard or exile tile
 * (not in its fan): the card as this viewer saw it there, risen out of the
 * tile and shown before the trigger lifts off it. came: how it arrived
 * there this update (its fate off the table, or out of a hand), so the show
 * waits for it to land; null when it was already there.
 */
export interface ShowFrom {
  /** The card ("card:N"), where it lies. */
  card: string;
  face: TileFace;
  side: "viewer" | "opponent";
  zone: "graveyard" | "exile";
  came: Fate | "hand" | null;
}
