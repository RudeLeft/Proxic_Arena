// The server's cards as the table draws them: doors, holders, partners and outcomes.

import type { Snapshot, SnapshotCard } from "../../match/board";
import type { StatePeople } from "../../cards/cardStates";
import { stateCards } from "../sigils/stateCards";
import type { BoardCard, HeldCard } from "./boardTypes";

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

export function sameRefs<T>(a: readonly T[], b: readonly T[]): boolean {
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
export function withPartners<C extends BoardCard>(cards: C[]): C[] {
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
export function preparedSpells(snapshot: Snapshot): Map<string, SnapshotCard> {
  const out = new Map<string, SnapshotCard>();
  const casting = new Set(snapshot.casting.map((c) => c.id));
  for (const card of snapshot.battlefield) {
    if (!card.prepared || casting.has(card.prepared)) continue;
    const spell = snapshot.exile.find((c) => c.id === card.prepared);
    if (spell) out.set(card.id, spell);
  }
  return out;
}
