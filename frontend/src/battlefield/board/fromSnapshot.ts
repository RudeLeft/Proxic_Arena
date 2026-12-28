// From what the server sent to what the board draws — PHASE_07 §7.60.
//
// Pure, like layout(): a snapshot (and the one before it, for where
// things came from) in, the Board's props out. Every value is copied
// from the snapshot; nothing here decides a rule, reads a card's text
// or guesses an identity (§7.24, §6.80). What the server did not send
// to this viewer is not here to draw (§7.45).
//
// The one thing that is inferred is ANIMATION: where a card that just
// arrived came from, and where one that left went. That is presentation
// only (§7.34, §7.35) -- a wrong guess costs a glide in the wrong
// direction, never a wrong board, because the board is the snapshot.

import type {
  LifeChanges,
  Snapshot,
  SnapshotCard,
  StackEntry,
  SurviveHow,
} from "../../match/board";
import type { StatePeople } from "../../cards/cardStates";
import { stateCards } from "../sigils/stateCards";
import { sameContent } from "./sameProps";
import { sizeChanges, type SizeChanges } from "../motion/sizeTicks";
import type {
  BoardCard,
  BoardHandCard,
  CombatView,
  DamageWave,
  HeldCard,
  Merge,
  OpponentHandCard,
  Return,
  StackView,
} from "./Board";
import type { AnchorId, Fate } from "../motion/motion";
import { sameTrigger, stackWords } from "../windows/triggers";
import { copyKey, copyThing, joinsAimed, sameCopy } from "./copies";
import { fanCards, onTheirWay, type FanCard } from "./pileFan";
import { isBetweenGames, isRestart } from "../windows/restart";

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

/** Spec 0102, item 1 -- the restart's sweep, from [previous] (game 1's last board) to [snapshot] (the empty table). */
function restartOf(snapshot: Snapshot, previous: Snapshot): RestartSweep {
  const viewer = snapshot.seat;
  const side = (seat: number): "viewer" | "opponent" => (seat === viewer ? "viewer" : "opponent");
  const owners = new Map<string, "viewer" | "opponent">();
  const tokens = new Set<string>();
  for (const card of previous.battlefield) {
    owners.set(card.id, side(card.owner ?? card.seat));
    if (card.token) tokens.add(card.id);
  }
  for (const card of previous.hand) owners.set(card.id, side(card.owner ?? card.seat));
  for (const card of previous.otherHands) owners.set(card.id, side(card.owner ?? card.seat));
  const landing = new Map<"viewer" | "opponent", number>();
  const piles: RestartSweep["piles"] = [];
  for (const now of snapshot.players) {
    const was = previous.players.find((p) => p.seat === now.seat);
    if (!was) continue;
    landing.set(side(now.seat), Math.max(0, now.libraryCount - was.libraryCount));
    const stays = new Set(snapshot.graveyard.map((c) => c.id));
    const gy = was.graveyardCount - now.graveyardCount;
    if (gy > 0)
      piles.push({
        side: side(now.seat),
        zone: "graveyard",
        n: gy,
        ids: previous.graveyard
          .filter((c) => c.seat === now.seat && !stays.has(c.id))
          .map((c) => c.id),
      });
    const kept = new Set(snapshot.exile.map((c) => c.id));
    const leaving = previous.exile.filter((c) => c.seat === now.seat && !kept.has(c.id));
    if (leaving.length > 0)
      piles.push({
        side: side(now.seat),
        zone: "exile",
        n: leaving.length,
        ids: leaving.map((c) => c.id),
      });
  }
  return {
    key: `restart:${previous.gameEpoch}:${previous.stateRevision}:${snapshot.stateRevision}`,
    owners,
    tokens,
    landing,
    piles,
  };
}

/** Spec 0102, item 1 -- both lives back to the starting life, as rising numbers (the game's numbers). */
function restartLife(snapshot: Snapshot, previous: Snapshot): LifeChanges | null {
  const changes: LifeChanges["changes"] = [];
  for (const now of snapshot.players) {
    const was = previous.players.find((p) => p.seat === now.seat);
    if (!was || was.life === now.life) continue;
    changes.push({
      player: now.seat,
      kind: now.life > was.life ? "gain" : "loss",
      amount: Math.abs(now.life - was.life),
    });
  }
  return changes.length > 0 ? { key: `restart-life:${snapshot.stateRevision}`, changes } : null;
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

interface OpeningSide {
  out: number;
  where: "shuffled" | "bottom" | "top" | null;
  dealt: number;
  /** Its own dealt cards' ids (the viewer's side only). */
  ids: string[];
}

/** Spec 0089 (Q2 A) -- the update's opening moves (null after the first turn, or none). */
export function openingOf(snapshot: Snapshot, previous: Snapshot | null): Opening | null {
  if (snapshot.turn !== 0 || !previous) return null;
  // Spec 0102, item 1 -- game 2's deal after a restart: its board follows the
  // sweep's empty table, one epoch before it. Any other change of epoch: none.
  const dealtAfterRestart =
    snapshot.gameEpoch === previous.gameEpoch + 1 && isBetweenGames(previous);
  if (previous.gameEpoch !== snapshot.gameEpoch && !dealtAfterRestart) return null;
  const viewer = snapshot.seat;
  const sides = new Map<"viewer" | "opponent", OpeningSide>();
  const of = (seat: number) => {
    const key = seat === viewer ? "viewer" : "opponent";
    const now = sides.get(key) ?? { out: 0, where: null, dealt: 0, ids: [] };
    sides.set(key, now);
    return now;
  };
  for (const move of snapshot.moves ?? []) {
    const { from, to } = move;
    if (from.seat === null || to.seat === null || from.seat !== to.seat) continue;
    if (from.zone === "hand" && to.zone === "library") {
      const side = of(from.seat);
      side.out += 1;
      side.where = move.where ?? side.where;
    } else if (from.zone === "library" && to.zone === "hand") {
      const side = of(to.seat);
      side.dealt += 1;
      if (move.card && to.seat === viewer) side.ids.push(move.card);
    }
  }
  return sides.size > 0 ? { key: `${snapshot.gameEpoch}:${snapshot.stateRevision}`, sides } : null;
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
interface TileFace {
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

function faceOf(card: SnapshotCard): TileFace {
  return {
    name: card.name,
    kind: card.kind,
    types: card.types,
    power: card.power,
    toughness: card.toughness,
    art: card.art,
    crop: card.crop ?? null,
    faceDown: card.faceDown,
    known: card.known,
  };
}

const TILE_ZONES: readonly string[] = ["library", "graveyard", "exile"];

/**
 * Spec 0074 -- the round's discards, mills, and cards out of a graveyard or
 * exile, in the order the game made them. Each has the face this viewer saw
 * (graveyards are public; face-up exile too). A move into a place this
 * viewer cannot see carries no card: it is paired with the card gone from
 * that graveyard or exile on the board drawn before (the same seat's, the
 * game's order against the board's order), animation only.
 */
function tileMovesOf(
  snapshot: Snapshot,
  previous: Snapshot | null,
  moves: NonNullable<Snapshot["moves"]>,
): TileMove[] {
  // P11-C2 -- no moves, nothing to pair: the table is not read.
  if (!previous || previous.gameEpoch !== snapshot.gameEpoch || moves.length === 0) return [];
  const viewer = snapshot.seat;
  const side = (seat: number) => (seat === viewer ? "viewer" : "opponent");
  const seenNow = new Set(
    [
      ...snapshot.battlefield,
      ...snapshot.hand,
      ...snapshot.otherHands,
      ...snapshot.graveyard,
      ...snapshot.exile,
      ...snapshot.casting,
    ].map((c) => c.id),
  );
  for (const e of snapshot.stack) if (e.source) seenNow.add(e.source);
  const claimed = new Set(moves.flatMap((m) => (m.card ? [m.card] : [])));
  const pile = (s: Snapshot, zone: string) =>
    zone === "graveyard" ? s.graveyard : zone === "exile" ? s.exile : [];
  const out: TileMove[] = [];
  for (const move of moves) {
    const from = move.from;
    const to = move.to;
    if (from.seat === null || to.seat === null) continue;
    const fromTile = TILE_ZONES.includes(from.zone);
    // Discarded (a hand to a graveyard) or milled (a library to a graveyard).
    // Spec 0081 -- or exiled straight from a hand (Force of Will's cost) or
    // a library (cascade, Karn): the same lift and stream, to the exile pile.
    // Its face is the exile's as this viewer is sent it: a card exiled face
    // down stays a back.
    if (
      (from.zone === "hand" || from.zone === "library") &&
      (to.zone === "graveyard" || to.zone === "exile")
    ) {
      const now = move.card ? pile(snapshot, to.zone).find((c) => c.id === move.card) : undefined;
      if (!now) continue;
      out.push({
        card: now.id,
        from: { zone: from.zone, side: side(from.seat) },
        to: { zone: to.zone, side: side(to.seat) },
        face: faceOf(now),
        hidden: false,
        where: null,
      });
      continue;
    }
    if (!fromTile || from.zone === "library") continue;
    if (!["hand", "battlefield", ...TILE_ZONES].includes(to.zone) || to.zone === from.zone)
      continue;
    let card = move.card;
    let was = card ? pile(previous, from.zone).find((c) => c.id === card) : undefined;
    if (!card) {
      // Gone from that graveyard (or exile), seen nowhere now, not named by another move.
      was = pile(previous, from.zone).find(
        (c) => c.seat === from.seat && !seenNow.has(c.id) && !claimed.has(c.id),
      );
      if (!was) continue;
      card = was.id;
      claimed.add(card);
    }
    const there =
      was ??
      [...snapshot.battlefield, ...snapshot.hand, ...snapshot.exile, ...snapshot.graveyard].find(
        (c) => c.id === card,
      );
    if (!there) continue;
    const hidden =
      to.zone === "library" ||
      (to.zone === "hand" && to.seat !== viewer && !snapshot.otherHands.some((c) => c.id === card));
    out.push({
      card,
      from: { zone: from.zone as TileZone, side: side(from.seat) },
      to: { zone: to.zone as TileMove["to"]["zone"], side: side(to.seat) },
      face: faceOf(there),
      hidden,
      where: to.zone === "library" ? (move.where ?? null) : null,
    });
  }
  return out;
}

/**
 * Spec 0083 (15 A) -- a Room on the table is drawn as its two doors, the
 * first (`faces[1]`) the top half, the second (`faces[2]`) the bottom (the
 * canvas's); null for any other card.
 */
export function roomDoors(card: Pick<SnapshotCard, "faces" | "types">): [string, string] | null {
  const faces = card.faces ?? [];
  return faces.length === 3 && /\bRoom\b/.test(card.types) ? [faces[1]!, faces[2]!] : null;
}

/** Spec 0083 (15 A) -- which of a Room's halves are still locked. */
export function lockedHalves(
  card: Pick<SnapshotCard, "locked" | "faces" | "types">,
): ("top" | "bottom")[] {
  const doors = roomDoors(card);
  if (!doors) return [];
  return (card.locked ?? []).flatMap((door) =>
    door === doors[0] ? ["top" as const] : door === doors[1] ? ["bottom" as const] : [],
  );
}

/**
 * Spec 0085 (4 A) -- what a permanent holds: each id in its `holds` (the
 * game's link, never a name) that is in exile, as this viewer may know it
 * (a face-down card the viewer may not see is a back: no name, no picture).
 * [found] is each of its `holds` as found in exile (undefined: not there);
 * P11-C2's `tableCards` looks them up once per board.
 */
function heldOf(found: readonly (SnapshotCard | undefined)[]): HeldCard[] {
  return found.flatMap((c) => {
    if (!c) return [];
    const known = c.known && c.name !== "Face-down";
    return [
      {
        id: c.id,
        name: known ? c.name : "",
        known,
        art: known ? c.art : null,
        crop: known ? (c.crop ?? null) : null,
        seat: c.seat,
      },
    ];
  });
}

/** Spec 0101, item 3 -- the combat steps the printed combat squares show in (declare attackers to end of combat). */
const COMBAT_STEPS = new Set([
  "COMBAT_DECLARE_ATTACKERS",
  "COMBAT_DECLARE_BLOCKERS",
  "COMBAT_FIRST_STRIKE_DAMAGE",
  "COMBAT_DAMAGE",
  "COMBAT_END",
]);

/**
 * P11-C2 -- what each table card was drawn as, by its card object, and what
 * else that drawing read: its prepared spell and held cards (exile's card
 * objects) and whether it was in combat. A card the update did not touch is
 * the same object (readCards.ts `keptCards`), so while those are the same too its
 * drawing is the one made before: derived once, then kept, never compared.
 */
interface Derived {
  prepared: SnapshotCard | undefined;
  held: readonly (SnapshotCard | undefined)[];
  inCombat: boolean;
  out: BoardCard;
}
const derived = new WeakMap<SnapshotCard, Derived>();

function sameRefs<T>(a: readonly T[], b: readonly T[]): boolean {
  return a.length === b.length && a.every((x, i) => x === b[i]);
}

/**
 * The table's cards as the board draws them, each derived once (above), with
 * spec 0101's outcomes: in combat (item 3: an attacker, a blocker, or a
 * creature the game offers as a blocker, `blockerCandidates`, while the step
 * is a combat one), and its "prevent the next N" (row 7) -- used up on this
 * board when a hit on it was stopped by it (`by` "prevent-next"): the count it
 * had, to tick away. A card with a count used up is drawn afresh (it reads the
 * board before), and not kept.
 */
export function tableCards(snapshot: Snapshot, previous: Snapshot | null): BoardCard[] {
  const prepared = preparedSpells(snapshot);
  const fighting = COMBAT_STEPS.has(snapshot.phase ?? "");
  const candidates = new Set(fighting ? (snapshot.blockerCandidates ?? []) : []);
  // Each card's damage stopped by its "prevent the next N" on this board.
  const soaked = new Map<string, number>();
  for (const h of snapshot.damage?.hits ?? [])
    if (h.by === "prevent-next" && "object" in h.target)
      soaked.set(h.target.object, (soaked.get(h.target.object) ?? 0) + (h.prevented ?? 0));
  let exile: Map<string, SnapshotCard> | null = null;
  const inExile = (id: string) => {
    exile ??= new Map(snapshot.exile.map((c) => [c.id, c]));
    return exile.get(id);
  };
  // Spec 0186 -- who is who, for the state sigils' notes (one object per board).
  let names: Record<number, string> | null = null;
  const peopleOf = (card: SnapshotCard): StatePeople | undefined => {
    if (!card.states) return undefined;
    names ??= Object.fromEntries(snapshot.players.map((p) => [p.seat, p.name]));
    const cards = stateCards(card, snapshot.battlefield);
    return {
      viewer: snapshot.seat,
      owner: card.owner ?? card.seat,
      controller: card.seat,
      names,
      ...(cards ? { cards } : {}),
    };
  };
  return snapshot.battlefield.map((card) => {
    const prep = prepared.get(card.id);
    const held = card.holds?.length ? card.holds.map(inExile) : [];
    const inCombat = fighting && (card.attacking || card.blocking || candidates.has(card.id));
    let used: BoardCard["preventUsed"];
    if (soaked.has(card.id)) {
      // Spec 0125 -- from what was left before the hit: the count now plus
      // what it stopped, even when the board that showed it was never drawn.
      const now = card.preventNext ?? 0;
      const had = Math.max(
        previous?.battlefield.find((c) => c.id === card.id)?.preventNext ?? 0,
        now + soaked.get(card.id)!,
      );
      if (had > now) used = { from: had, to: now };
    }
    const was = derived.get(card);
    if (
      !used &&
      was &&
      was.prepared === prep &&
      was.inCombat === inCombat &&
      sameRefs(was.held, held)
    )
      return was.out;
    const out = withOutcomes(
      toBoardCard(card, prep, heldOf(held), peopleOf(card)),
      card,
      inCombat,
      used,
    );
    if (!used) derived.set(card, { prepared: prep, held, inCombat, out });
    return out;
  });
}

/**
 * Spec 0101 -- what a permanent shows of this board's outcomes (worked out by
 * `tableCards`, above), added to [out], its drawing just made: in combat, its
 * "prevent the next N", and that count used up on this board.
 */
function withOutcomes(
  out: BoardCard,
  card: SnapshotCard,
  inCombat: boolean,
  used: BoardCard["preventUsed"],
): BoardCard {
  if (inCombat) out.inCombat = true;
  if (card.preventNext) out.preventNext = card.preventNext;
  if (used) out.preventUsed = used;
  return out;
}

/**
 * Spec 0111 -- each soulbond-paired permanent's partner's name, as this
 * viewer may know it (HID-005: a face-down partner it may not identify is
 * "a face-down creature", never more), for the link mark's words. A partner
 * not on this board (the worker never sends one) leaves no link at all.
 */
function withPartners<C extends BoardCard>(cards: C[]): C[] {
  if (!cards.some((c) => c.pairedWith)) return cards;
  const byId = new Map(cards.map((c) => [c.id, c]));
  return cards.map((c) => {
    if (!c.pairedWith) return c;
    const partner = byId.get(c.pairedWith);
    // P11-C2 -- kept while the card and its partner's name are (one drawing per card).
    const name = partner ? partnerName(partner) : null;
    const was = partnered.get(c);
    if (was && was.name === name) return was.out as C;
    let out: C;
    if (!partner) {
      const { pairedWith, ...rest } = c;
      void pairedWith;
      out = rest as C;
    } else out = { ...c, pairedName: name! };
    partnered.set(c, { name, out });
    return out;
  });
}

/** P11-C2 -- each paired card's drawing with its partner's name (null: no partner here). */
const partnered = new WeakMap<BoardCard, { name: string | null; out: BoardCard }>();

/** Spec 0111 -- a partner's name as the viewer may know it. */
export function partnerName(card: { name: string; faceDown: boolean; known: boolean }): string {
  return card.faceDown && !card.known ? "a face-down creature" : card.name;
}

function toBoardCard(
  card: SnapshotCard,
  prepared?: SnapshotCard,
  holding: readonly HeldCard[] = [],
  people?: StatePeople,
): BoardCard {
  return {
    id: card.id,
    seat: card.seat,
    name: card.name,
    kind: card.kind,
    types: card.types,
    tapped: card.tapped,
    attacking: card.attacking,
    blocking: card.blocking,
    sick: card.sick,
    faceDown: card.faceDown,
    known: card.known,
    power: card.power,
    toughness: card.toughness,
    ...(card.basePower !== undefined ? { basePower: card.basePower } : {}),
    ...(card.baseToughness !== undefined ? { baseToughness: card.baseToughness } : {}),
    ...(card.damage > 0 ? { damage: card.damage } : {}),
    ...(card.dies ? { dies: card.dies } : {}),
    keywords: card.keywords,
    counters: card.counters,
    attachedTo: card.attachedTo,
    // Spec 0100, item 6 -- a Curse: the seat it enchants.
    ...(card.attachedToPlayer ? { attachedToPlayer: card.attachedToPlayer } : {}),
    ...(card.enteredAt !== null ? { enteredAt: card.enteredAt } : {}),
    token: card.token,
    ringBearer: card.ringBearer,
    // Spec 0111 -- soulbond: the partner's id (public).
    ...(card.pairedWith ? { pairedWith: card.pairedWith } : {}),
    ...(card.sector ? { sector: card.sector } : {}),
    ...(card.sprocket ? { sprocket: card.sprocket } : {}),
    ...(card.counterFrom ? { counterFrom: card.counterFrom } : {}),
    ...(card.makes?.length ? { makes: card.makes } : {}),
    // Spec 0079 -- a copy, and what it copied (while this viewer may see it).
    ...(card.copy ? { copy: true } : {}),
    ...(card.copyOf ? { copyOf: card.copyOf } : {}),
    // Spec 0083 (15 A) -- a Room: its two doors, and which are locked.
    ...(roomDoors(card) ? { doors: roomDoors(card)!, lockedHalves: lockedHalves(card) } : {}),
    // Spec 0080 -- phased out, regeneration shields, indestructible (public).
    ...(card.phasedOut ? { phasedOut: true } : {}),
    ...(card.shields ? { shields: card.shields } : {}),
    ...(card.indestructible ? { indestructible: true } : {}),
    // Spec 0085 -- gained keywords, a given "can't be blocked", lost
    // abilities, and the cards it holds in exile.
    ...(card.gained?.length ? { gained: card.gained } : {}),
    ...(card.unblockable ? { unblockable: true } : {}),
    ...(card.hasty ? { hasty: true } : {}),
    // Spec 0182 -- who gives it what (the "+" corner, lighting the source).
    ...(card.givenBy?.length ? { givenBy: card.givenBy } : {}),
    ...(card.lostAbilities ? { lostAbilities: true } : {}),
    // Spec 0186 -- its states (state sigils), and who is who for their notes.
    ...(card.states ? { states: card.states } : {}),
    ...(people ? { statePeople: people } : {}),
    ...(holding.length > 0 ? { holding } : {}),
    // Spec 0082 -- prepared: the gold square with its spell's picture.
    ...(prepared
      ? {
          prepared: {
            id: prepared.id,
            name: prepared.name,
            art: prepared.art,
            crop: prepared.crop ?? null,
          },
        }
      : {}),
    art: card.art,
    crop: card.crop ?? null,
    // Spec 0220 (Decision 95 S4 A) -- its words, for the close-up (and a picture that fails to load).
    ...(card.rulesText ? { rulesText: card.rulesText } : {}),
    // Spec 0266 item 9 -- its printed cost: the colour of its face when it has no picture.
    ...(card.manaCost ? { manaCost: card.manaCost } : {}),
    // Spec 0230 (Decision 100) -- a flipped card wears its picture upside down.
    ...(card.flipped ? { flipped: true } : {}),
  };
}

/**
 * Spec 0082 -- the prepared spells now on their creatures (each creature's
 * `prepared`, the game's link, never a name): drawn as the creature's mark,
 * not in the exile pile. While one is being cast it is no longer on its
 * creature -- it rose out of the mark.
 */
function preparedSpells(snapshot: Snapshot): Map<string, SnapshotCard> {
  const out = new Map<string, SnapshotCard>();
  const casting = new Set(snapshot.casting.map((c) => c.id));
  for (const card of snapshot.battlefield) {
    if (!card.prepared || casting.has(card.prepared)) continue;
    const spell = snapshot.exile.find((c) => c.id === card.prepared);
    if (spell) out.set(card.id, spell);
  }
  return out;
}

/** Spec 0082 -- the exile pile as drawn: without the spells prepared on a creature. */
export function exilePile(snapshot: Snapshot): SnapshotCard[] {
  const on = new Set([...preparedSpells(snapshot).values()].map((c) => c.id));
  return on.size === 0 ? snapshot.exile : snapshot.exile.filter((c) => !on.has(c.id));
}

function toHandCard(card: SnapshotCard): BoardHandCard {
  return {
    id: card.id,
    name: card.name,
    kind: card.kind,
    types: card.types,
    power: card.power,
    toughness: card.toughness,
    art: card.art,
    crop: card.crop ?? null,
    manaCost: card.manaCost,
    ...(card.rulesText ? { rulesText: card.rulesText } : {}),
    ...(card.seen ? { seen: true } : {}),
  };
}

/** P11-C2 -- each hand card's drawing, by its card object (kept from the socket on: readCards.ts `keptCards`). */
const handDrawn = new WeakMap<SnapshotCard, BoardHandCard>();

function keptHandCard(card: SnapshotCard): BoardHandCard {
  let out = handDrawn.get(card);
  if (!out) {
    out = toHandCard(card);
    handDrawn.set(card, out);
  }
  return out;
}

/** Spec 0031 — what the viewer may see of the opponent's hand. */
function opponentHandOf(snapshot: Snapshot): OpponentHandCard[] {
  const them = snapshot.players.find((p) => p.seat !== snapshot.seat);
  if (!them) return [];
  const shown = snapshot.otherHands.filter((card) => card.seat === them.seat);
  const hidden = Math.max(0, them.handCount - shown.length);
  return [
    ...Array.from({ length: hidden }, (_, i) => ({
      id: `hidden-hand:${them.seat}:${i}`,
      shown: null,
    })),
    ...shown.map((card) => ({ id: card.id, shown: keptHandCard(card) })),
  ];
}

/**
 * The round's moves, each one that left the table, the stack or the
 * viewer's own hand for a place this viewer cannot see (the other player's
 * hand, any library) given the card it was on the board drawn before.
 *
 * The game sends no id for a card now in a zone hidden from the viewer
 * (2026-11-08, Krark, the Thumbless returning a Lightning Bolt to its
 * owner's hand: an id is a live handle on a card wherever it goes), only
 * "a card went from Alice's battlefield to her hand". The page still holds
 * the board it drew, so it knows which card is gone from there: animation
 * only (header), never an identity sent on. Known limit: when two cards
 * leave the same place for two different hidden places in one round, they
 * are paired in the order the game moved them and the board listed them,
 * which can swap the two glides.
 */
function withLeavers(
  snapshot: Snapshot,
  previous: Snapshot | null,
): NonNullable<Snapshot["moves"]> {
  const moves = snapshot.moves ?? [];
  if (!previous || previous.gameEpoch !== snapshot.gameEpoch) return moves;
  if (moves.every((m) => m.card)) return moves;
  const here = new Set<string>([
    ...[
      ...snapshot.battlefield,
      ...snapshot.hand,
      ...snapshot.otherHands,
      ...snapshot.graveyard,
      ...snapshot.exile,
      ...snapshot.casting,
    ].map((c) => c.id),
    ...snapshot.stack.flatMap((e) => (e.source ? [e.source] : [])),
  ]);
  const claimed = new Set(moves.flatMap((m) => (m.card ? [m.card] : [])));
  const gone = (id: string) => !here.has(id) && !claimed.has(id);
  const leftFrom = (place: { zone: string; seat: number | null }): string[] => {
    if (place.zone === "battlefield") {
      // The battlefield's seat is its controller's, as the card's is.
      return previous.battlefield
        .filter((c) => gone(c.id) && (place.seat === null || c.seat === place.seat))
        .map((c) => c.id);
    }
    if (place.zone === "stack") {
      return previous.stack
        .filter((e) => e.kind === "spell" && e.source && gone(e.source))
        .filter((e) => place.seat === null || e.controller === place.seat)
        .map((e) => e.source!);
    }
    if (place.zone === "hand" && place.seat === snapshot.seat) {
      return previous.hand.filter((c) => gone(c.id)).map((c) => c.id);
    }
    return [];
  };
  return moves.map((move) => {
    if (move.card || (move.to.zone !== "hand" && move.to.zone !== "library")) return move;
    const card = leftFrom(move.from)[0];
    if (!card) return move;
    claimed.add(card);
    return { ...move, card };
  });
}

/**
 * The board for this snapshot. [previous] is the snapshot drawn before
 * it, or null on the first one (nothing animates in from anywhere).
 */
/**
 * Spec 0043 (owner 2026-10-31) -- the stack as it is drawn: the same trigger
 * many times over (nine Skirk Drill Sergeants' "may pay {2}{R}") is one card,
 * "×9" -- the object that resolves next leads, and the order stays Forge's.
 */
export function stackGroups(
  list: readonly StackEntry[],
): { entry: StackEntry; ids: string[]; things: string[] }[] {
  const groups: { entry: StackEntry; ids: string[]; things: string[] }[] = [];
  for (const entry of list) {
    const last = groups[groups.length - 1];
    // Spec 0079 (Q3 B): a storm's copies aimed at the same thing, the same.
    // Spec 0082: and the one of its batch being aimed now joins them.
    if (
      last &&
      (sameTrigger(last.entry, entry) ||
        sameCopy(last.entry, entry) ||
        joinsAimed(last.entry, entry))
    ) {
      last.ids.push(entry.id);
      last.things.push(copyThing(entry));
    } else groups.push({ entry, ids: [entry.id], things: [copyThing(entry)] });
  }
  return groups;
}

export function boardFromSnapshot(snapshot: Snapshot, previous: Snapshot | null): BoardData {
  // Spec 0102, item 1 -- the restart's sweep: game 1's table to the empty one
  // between the games. Nothing is inferred across it (ids are kept across a
  // restart, so a card's "move" would be game 1's to game 2's): the table is
  // drawn at rest, and the sweep carries every card home.
  if (previous && isRestart(previous, snapshot) && isBetweenGames(snapshot))
    return {
      ...boardFromSnapshot(snapshot, null),
      life: restartLife(snapshot, previous),
      restart: restartOf(snapshot, previous),
    };
  const viewer = snapshot.seat;
  const side = (seat: number) => (seat === viewer ? "viewer" : "opponent");
  const onBoard = new Set(snapshot.battlefield.map((c) => c.id));

  // A stack object's line starts at its source only when that source is
  // a permanent on the board (an activated ability); a spell's starts at
  // the stack itself.
  const grouped = (list: readonly StackEntry[]) => {
    const groups = stackGroups(list);
    // Spec 0082 -- a group of copies keeps one key while it lasts: on its
    // way, on the stack, ticking down (never its first member's id).
    const used = new Map<string, number>();
    return groups.map((g) => {
      const base = copyKey(g.entry);
      if (!base) return { ...g, key: null };
      const n = used.get(base) ?? 0;
      used.set(base, n + 1);
      return { ...g, key: n === 0 ? base : `${base}#${n}` };
    });
  };
  // Spec 0087 -- a trigger or ability of a card in a graveyard or an exile
  // (a suspended card's upkeep, rebound, Unearth): it rises from the
  // card in its fan (data-rise-from is the card's id), else from the tile of
  // the pile it is in -- never sliding in at the stack spot. A trigger of a
  // card anywhere else keeps rising from its own picture (spec 0086).
  //
  // Spec 0088 (owner Q1 A) -- and a TRIGGER of a card lying in a graveyard or
  // exile tile (Solemn Simulacrum's death draw, Gempalm's "when you cycle"):
  // the tile glows, the card rises out of it and is shown (0074's rise and
  // show), and the trigger lifts off it (`showFrom`: the card as this viewer
  // saw it there, and whether it arrived there this update -- off the table,
  // or out of a hand -- so the show waits for it to land). A trigger of the
  // spell being cast (cascade, "when you cast") lifts off that spell on the
  // stack ("spell:card:N"). An ability of a card the other player cycled from
  // their hidden hand lifts off the middle of their fan (`fromTheirHand`),
  // where the card back left from. A source this viewer never saw keeps the
  // stack-spot entrance: nothing is guessed.
  const raw = snapshot.moves ?? [];
  const pileRise = (
    source: string,
    kind: string,
  ): { riseFrom?: string; showFrom?: ShowFrom; fromTheirHand?: number } => {
    const found = (previous ? [snapshot, previous] : [snapshot]).flatMap((board) =>
      (["graveyard", "exile"] as const).flatMap((zone) =>
        board[zone].filter((c) => c.id === source).map((card) => ({ card, zone })),
      ),
    );
    if (found.some((f) => f.card.uses?.length)) return { riseFrom: source };
    const lies = found[0];
    if (lies) {
      const riseFrom = `pile:${lies.card.seat}:${lies.zone}`;
      const came = raw.find((m) => m.card === source && m.to.zone === lies.zone);
      const theirHand =
        came?.from.zone === "hand" &&
        came.from.seat !== null &&
        came.from.seat !== viewer &&
        !(previous?.otherHands ?? []).some((c) => c.id === source)
          ? came.from.seat
          : undefined;
      if (kind === "trigger" && lies.card.known !== false)
        return {
          riseFrom,
          showFrom: {
            card: source,
            face: faceOf(lies.card),
            side: side(lies.card.seat),
            zone: lies.zone,
            came:
              came?.from.zone === "battlefield"
                ? lies.zone === "exile"
                  ? "exiled"
                  : came.spent
                    ? "spent"
                    : "defeated"
                : came?.from.zone === "hand"
                  ? "hand"
                  : null,
          },
        };
      return theirHand !== undefined ? { riseFrom, fromTheirHand: theirHand } : { riseFrom };
    }
    if (kind === "trigger" && snapshot.stack.some((e) => e.kind === "spell" && e.source === source))
      return { riseFrom: `spell:${source}` };
    return kind === "trigger" ? { riseFrom: source } : {};
  };
  const view = (
    { entry, ids, things, key }: ReturnType<typeof grouped>[number],
    waiting: boolean,
  ): StackView => ({
    ...(ids.length > 1 ? { count: ids.length, members: ids } : {}),
    // Spec 0079 -- a copy of a spell, and the entry it copies.
    ...(entry.copy ? { copy: true, copyOf: entry.copyOf ?? null } : {}),
    // Spec 0082 -- its lasting key, the cards it draws (for the jump check),
    // and, on its way, that it is not on the stack yet.
    ...(key ? { key, things } : {}),
    ...(waiting ? { waiting: true } : {}),
    ...(entry.aiming ? { aiming: true } : {}),
    // Spec 0083 (18 B) -- what the spell is: its gold squares.
    ...(entry.splitSecond ? { splitSecond: true } : {}),
    ...(entry.cantBeCountered ? { cantBeCountered: true } : {}),
    // Spec 0105 -- resting before it resolves: the ring on its corner.
    ...(entry.rest ? { rest: entry.rest } : {}),
    // Spec 0101, row 6 -- a ward trigger, and the creature it wards.
    ...(entry.ward && entry.source ? { ward: entry.source } : {}),
    // Spec 0100 -- what its caster chose: X, the modes, the extra costs, an
    // overload's reach, each target's share.
    ...(entry.x !== undefined ? { x: entry.x } : {}),
    ...(entry.modes ? { modes: entry.modes } : {}),
    ...(entry.extra ? { extra: entry.extra } : {}),
    ...(entry.kicks ? { kicks: entry.kicks } : {}),
    ...(entry.hits ? { hits: entry.hits } : {}),
    ...(entry.shares ? { shares: entry.shares } : {}),
    id: entry.id,
    name: entry.name,
    art: entry.art,
    crop: entry.crop ?? null,
    manaCost: entry.manaCost,
    // Spec 0230 (Decision 100) -- a spell's words, for a picture that fails; a flipped source.
    ...(entry.rulesText ? { rulesText: entry.rulesText } : {}),
    ...(entry.flipped ? { flipped: true } : {}),
    kind: entry.kind,
    by: snapshot.players.find((p) => p.seat === entry.controller)?.name ?? null,
    source: entry.source && onBoard.has(entry.source) ? entry.source : null,
    // Spec 0084 -- its card gone from the table as it was played: it lifts off where it was.
    ...(entry.source && !onBoard.has(entry.source) && entry.kind !== "spell"
      ? { leftFrom: entry.source }
      : {}),
    // Spec 0086, Amendment 1 -- a trigger from the rail's pictures rises from there.
    ...(entry.kind === "trigger" && entry.from && entry.controller
      ? { riseFrom: `${entry.from}:${entry.controller}` }
      : (entry.kind === "trigger" || entry.kind === "ability") &&
          entry.source &&
          !onBoard.has(entry.source)
        ? pileRise(entry.source, entry.kind)
        : {}),
    targets: entry.targets,
    // Spec 0045 — what it does, for the label when pointed at.
    ...(entry.kind !== "spell" ? { does: stackWords(entry.description, entry.name) } : {}),
    // Spec 0028 — whose it is, and the card it is (a permanent spell
    // flies onto the table from its place in the stack).
    ...(entry.controller ? { seat: entry.controller } : {}),
    card: entry.kind === "spell" ? (entry.source ?? null) : null,
  });
  const stack: StackView[] = grouped(snapshot.stack).map((g) => view(g, false));
  const copying: StackView[] = grouped(snapshot.copying ?? []).map((g) => view(g, true));

  const arrivals = new Map<string, AnchorId>();
  const departures = new Map<string, AnchorId>();
  // Phase 10 A-00 -- where each card came from and went, as the game moved
  // it. The comparisons below stay only for an older worker, or a move the
  // game did not report: they guessed, and a card put into a library was
  // drawn going to exile.
  const anchorOf = (place: { zone: string; seat: number | null }): AnchorId | null => {
    if (place.zone === "stack") return "stack";
    if (place.seat === null) return null;
    return ["hand", "library", "graveyard", "exile"].includes(place.zone)
      ? (`${side(place.seat)}:${place.zone}` as AnchorId)
      : null;
  };
  const cameFrom = new Map<string, AnchorId>();
  const wentTo = new Map<string, AnchorId>();
  const moves = withLeavers(snapshot, previous);
  for (const move of moves) {
    if (!move.card) continue;
    if (move.to.zone === "battlefield" && !cameFrom.has(move.card)) {
      const from = anchorOf(move.from);
      if (from) cameFrom.set(move.card, from);
    }
    if (move.from.zone === "battlefield") {
      const to = anchorOf(move.to);
      if (to) wentTo.set(move.card, to);
    }
  }
  // Phase 10 A-10 -- what merged into what, as the game says (a meld
  // partner exiled `into` the melded card, a mutating spell `into` its
  // creature): never guessed from a rename and a card gone to exile.
  const merges = new Map<string, Merge>();
  for (const move of moves) {
    if (!move.card || !move.into || !onBoard.has(move.into)) continue;
    const kind = move.to.zone === "merged" ? "mutate" : "meld";
    const merge = merges.get(move.into) ?? { kind, partners: [] };
    if (!merge.partners.includes(move.card)) merge.partners.push(move.card);
    merges.set(move.into, merge);
  }
  // Phase 10 A-14 -- back to a hand, onto or into a library, as the game
  // says: whose, where in the library (top, bottom, shuffled in), and
  // whether this viewer can see it there. Only from the table or the stack,
  // whose cards the board draws; a named card only (the record names a card
  // the viewer saw at one end).
  const returns = new Map<string, Return>();
  const seenInHands = new Set([...snapshot.hand, ...snapshot.otherHands].map((c) => c.id));
  for (const move of moves) {
    if (!move.card || move.to.seat === null) continue;
    if (move.from.zone !== "battlefield" && move.from.zone !== "stack") continue;
    if (move.to.zone !== "hand" && move.to.zone !== "library") continue;
    returns.set(move.card, {
      zone: move.to.zone,
      side: side(move.to.seat),
      where: move.to.zone === "library" ? (move.where ?? null) : null,
      hidden: move.to.zone === "library" || !seenInHands.has(move.card),
    });
  }
  // Spec 0074 -- discards, mills, out of a graveyard or exile; spells countered.
  const tileMoves = tileMovesOf(snapshot, previous, moves);
  const countered = new Set(
    moves.flatMap((m) =>
      m.card && m.why === "countered" && m.from.zone === "stack" ? [m.card] : [],
    ),
  );
  const leftBy = new Map<string, string>();
  for (const l of snapshot.left ?? []) {
    countered.add(l.stack);
    if (l.by) leftBy.set(l.stack, l.by);
  }
  // Spec 0079 -- the spells that did nothing, their targets gone (a copy's too).
  const fizzled = new Set(
    moves.flatMap((m) =>
      m.card && m.why === "fizzled" && m.from.zone === "stack" ? [m.card] : [],
    ),
  );
  if (previous && previous.gameEpoch === snapshot.gameEpoch) {
    const wasOnBoard = new Set(previous.battlefield.map((c) => c.id));
    const wasInHand = new Set([...previous.hand, ...previous.otherHands].map((c) => c.id));
    const wasInGraveyard = new Set(previous.graveyard.map((c) => c.id));
    const wasInExile = new Set(previous.exile.map((c) => c.id));
    for (const card of snapshot.battlefield) {
      if (wasOnBoard.has(card.id)) continue;
      const from = cameFrom.get(card.id);
      if (from) {
        // From the stack is the board's own default (it flies from its
        // place there).
        if (from !== "stack") arrivals.set(card.id, from);
        continue;
      }
      // A land played comes from the hand; reanimation from the
      // graveyard; anything else through the stack (the default).
      if (wasInHand.has(card.id)) arrivals.set(card.id, `${side(card.seat)}:hand`);
      else if (wasInGraveyard.has(card.id)) arrivals.set(card.id, `${side(card.seat)}:graveyard`);
      else if (wasInExile.has(card.id)) arrivals.set(card.id, `${side(card.seat)}:exile`);
    }
    const inGraveyard = new Set(snapshot.graveyard.map((c) => c.id));
    const inExile = new Set(snapshot.exile.map((c) => c.id));
    const inHands = new Set([...snapshot.hand, ...snapshot.otherHands].map((c) => c.id));
    const handGrew = new Map(
      snapshot.players.map((p) => [
        p.seat,
        p.handCount > (previous.players.find((q) => q.seat === p.seat)?.handCount ?? p.handCount),
      ]),
    );
    for (const card of previous.battlefield) {
      if (onBoard.has(card.id)) continue;
      // Into a hand the board can see: it is drawn there and simply moves.
      if (inHands.has(card.id)) continue;
      const to = wentTo.get(card.id);
      if (to) {
        departures.set(card.id, to);
        continue;
      }
      if (inGraveyard.has(card.id)) continue; // the default
      if (inExile.has(card.id)) {
        departures.set(card.id, `${side(card.seat)}:exile`);
        continue;
      }
      // Into a hand the board cannot see (bounced to the opponent): the
      // hand count grew. Otherwise exile (face-down, or a new id) is
      // the likeliest place.
      departures.set(
        card.id,
        handGrew.get(card.seat) ? `${side(card.seat)}:hand` : `${side(card.seat)}:exile`,
      );
    }
    // Spec 0099 Amendment 1 -- a spell card that left the stack for a pile
    // (resolved, countered, did nothing, exiled by flashback or an
    // Adventure): that pile, as the game says, for its ghost to fly to.
    for (const move of moves) {
      if (!move.card || move.from.zone !== "stack" || typeof move.to.seat !== "number") continue;
      const now =
        move.to.zone === "graveyard"
          ? inGraveyard.has(move.card)
          : move.to.zone === "exile" && inExile.has(move.card);
      if (!now) continue;
      departures.set(move.card, `${side(move.to.seat)}:${move.to.zone}` as AnchorId);
    }
    // ... and without the move: a board drawn after a held one (the other
    // player's spell, held on the stack THEIR_SPELL_HOLD_MS) carries a later round's
    // moves. The spell's card gone from the stack and now in a pile: there.
    const onStackNow = new Set(snapshot.stack.flatMap((e) => (e.source ? [e.source] : [])));
    for (const entry of previous.stack) {
      const card = entry.kind === "spell" ? entry.source : null;
      if (!card || departures.has(card) || onStackNow.has(card)) continue;
      const pile = inExile.has(card) ? "exile" : inGraveyard.has(card) ? "graveyard" : null;
      if (!pile) continue;
      const owner = (pile === "exile" ? snapshot.exile : snapshot.graveyard).find(
        (c) => c.id === card,
      )!.seat;
      departures.set(card, `${side(owner)}:${pile}`);
    }
    // Spec 0123 (P11-A2) -- a card drawn (or found by a search) into a hand
    // comes off its owner's Library tile, as the game moved it. Your own is
    // named; the other player's is not (an id is a live handle on a hidden
    // card), so their draws go to their hand's new backs, the last ones, by
    // place only -- as A-14's returns take the first new backs. The opening
    // deal is spec 0089's (openingOf), never played twice.
    if (!openingOf(snapshot, previous)) {
      const hiddenOf = (s: Snapshot, seat: number) =>
        Math.max(
          0,
          (s.players.find((p) => p.seat === seat)?.handCount ?? 0) -
            s.otherHands.filter((c) => c.seat === seat).length,
        );
      const unnamed = new Map<number, number>();
      for (const move of moves) {
        if (move.from.zone !== "library" || move.to.zone !== "hand") continue;
        if (move.from.seat === null || move.to.seat === null) continue;
        const library = `${side(move.from.seat)}:library` as AnchorId;
        if (move.card && inHands.has(move.card) && !wasInHand.has(move.card))
          arrivals.set(move.card, library);
        else if (!move.card && move.to.seat !== viewer)
          unnamed.set(move.to.seat, (unnamed.get(move.to.seat) ?? 0) + 1);
      }
      for (const [seat, n] of unnamed) {
        const was = hiddenOf(previous, seat);
        const now = hiddenOf(snapshot, seat);
        const fresh = Math.min(n, now - was);
        for (let i = now - fresh; i < now; i++)
          arrivals.set(`hidden-hand:${seat}:${i}`, `${side(seat)}:library` as AnchorId);
      }
    }
  }

  // Spec 0080 -- flickers (one move, by way of an exile) and survivors.
  const flickers = new Map<string, "viewer" | "opponent">();
  for (const move of snapshot.moves ?? [])
    if (move.card && move.why === "flickered" && onBoard.has(move.card))
      flickers.set(move.card, side(move.via?.seat ?? move.to.seat ?? viewer));
  const survivedNow = new Map<string, SurviveHow>();
  const umbras = new Map<string, string>();
  for (const s of snapshot.survived ?? []) {
    survivedNow.set(s.card, s.how);
    if (s.how === "umbra" && s.by) umbras.set(s.by, s.card);
  }
  const phased = new Map<string, boolean>();
  for (const p of snapshot.phased ?? []) if (onBoard.has(p.card)) phased.set(p.card, p.out);
  const survive: Survive | null =
    flickers.size > 0 || survivedNow.size > 0 || phased.size > 0
      ? {
          key: `${snapshot.gameEpoch}:${snapshot.stateRevision}`,
          flickers,
          survived: survivedNow,
          umbras,
          phased,
        }
      : null;

  // Spec 0084 -- spent, shuffled, crewed.
  const spent = new Set(
    moves.flatMap((m) => (m.card && m.spent && m.from.zone === "battlefield" ? [m.card] : [])),
  );
  const shuffles = [...new Set(snapshot.shuffles ?? [])].map((seat) => side(seat));
  const crewed = new Map((snapshot.crewed ?? []).map((c) => [c.card, c.by]));
  // Spec 0125, item 1 -- a lone block refused for menace (the attacker on the table).
  const menaceRefused = new Set(
    (snapshot.blockRefused ?? []).flatMap((r) =>
      r.why === "menace" && onBoard.has(r.attacker) ? [r.attacker] : [],
    ),
  );
  const moments: Moments | null =
    spent.size > 0 || shuffles.length > 0 || crewed.size > 0 || menaceRefused.size > 0
      ? {
          key: `${snapshot.gameEpoch}:${snapshot.stateRevision}`,
          spent,
          shuffles,
          crewed,
          ...(menaceRefused.size > 0 ? { menaceRefused } : {}),
        }
      : null;

  return {
    battlefield: withPartners(tableCards(snapshot, previous)),
    hand: snapshot.hand.map(keptHandCard),
    opponentHand: opponentHandOf(snapshot),
    combat: snapshot.combat,
    stack,
    copying,
    damage: snapshot.damage,
    life: snapshot.life ?? null,
    sizes: sizesOf(snapshot, previous),
    arrivals,
    departures,
    merges,
    returns,
    tileMoves,
    countered,
    leftBy,
    fizzled,
    survive,
    moments,
    fans: [...fanCards(snapshot), ...onTheirWay(snapshot, previous)],
    opening: openingOf(snapshot, previous),
  };
}

/**
 * Spec 0078 -- what changed in each permanent's size and counters between
 * the board drawn and this one (sizeTicks.ts), and the last size of each
 * creature that left the battlefield, as its move says. Public facts only:
 * the battlefield, which every seat sees, and the moves this seat is told.
 */
function sizesOf(snapshot: Snapshot, previous: Snapshot | null): SizeChanges | null {
  const last = new Map<string, { power: number; toughness: number }>();
  for (const move of snapshot.moves ?? [])
    if (move.card && move.from.zone === "battlefield" && move.last) last.set(move.card, move.last);
  if (!previous || previous.gameEpoch !== snapshot.gameEpoch) return null;
  const fresh = snapshot.damage && snapshot.damage.key !== previous.damage?.key;
  const struck = new Set(
    fresh
      ? snapshot.damage!.hits.flatMap((h) => ("object" in h.target ? [h.target.object] : []))
      : [],
  );
  const changes = sizeChanges(previous.battlefield, snapshot.battlefield, {
    wornOff: previous.turn !== snapshot.turn || snapshot.phase === "CLEANUP",
    struck,
  });
  if (changes.length === 0 && last.size === 0) return null;
  return { key: `${snapshot.gameEpoch}:${snapshot.stateRevision}`, changes, last };
}

/**
 * Spec 0096 -- the cards nothing happened to keep the objects of the board
 * before: each battlefield card, hand card and card in the other hand equal
 * (by contents) to the one with its id last time is that one, and a list all
 * of whose cards are kept, in the same order, is the list before. So the
 * board's layout and drawings, which look at these objects, can tell at a
 * glance that a card did not change; so is an unchanged combat. Every value
 * is the same as `next`'s.
 */
export function keepCards(next: BoardData, before: BoardData | null): BoardData {
  if (!before) return next;
  const battlefield = keptList(next.battlefield, before.battlefield);
  const hand = keptList(next.hand, before.hand);
  const opponentHand = keptList(next.opponentHand, before.opponentHand);
  // Who attacks and blocks, the same as before: the same object (layout's input).
  const combat =
    next.combat && before.combat && sameContent(next.combat, before.combat)
      ? before.combat
      : next.combat;
  return { ...next, battlefield, hand, opponentHand, combat };
}

function keptList<C extends { id: string }>(next: C[], before: C[]): C[] {
  // P11-C2 -- a card nothing happened to is already the object drawn before
  // (`tableCards`, `keptHandCard`): the same list, in the same order, is the
  // list before, with nothing compared. `sameContent` below starts with the
  // same identity test, so only a card drawn afresh is compared by contents.
  if (sameRefs(next, before)) return before;
  const was = new Map(before.map((card) => [card.id, card]));
  let changed = next.length !== before.length;
  const out = next.map((card, i) => {
    const old = was.get(card.id);
    const kept = old !== undefined && sameContent(old, card) ? old : card;
    if (kept !== before[i]) changed = true;
    return kept;
  });
  return changed ? out : before;
}
