// How many cards, or printings, are in a set (spec 0298: Pictures counts
// cards, the List printings).

import { and, forEachBit, popcount, type Bits } from "./bits";
import type { CardIndex } from "./cardIndex";
import type { FormatStatus } from "./types";

export class Counting {
  private units: { keys: Int32Array; own: Int32Array; apart: Int32Array; together: Bits } | null =
    null;

  private readonly thinned = new WeakMap<Bits, Bits>();

  constructor(private readonly index: CardIndex) {}

  /**
   * What each printing counts as: its card's key, or itself. In the file's order a card's
   * printings stand together, but for the few [apart] (cards of one name), kept by card.
   */
  private unitsOf() {
    if (this.units) return this.units;
    const cardKeys = this.index.keys();
    const keys = this.index.cardOf.map((c) => cardKeys[c]!);
    const runs = new Uint8Array(cardKeys.length);
    for (let p = 0; p < this.index.n; p += 1)
      if (p === 0 || keys[p] !== keys[p - 1]) runs[keys[p]!]! += 1;
    const together = this.index.bitsWhere((p) => runs[keys[p]!] === 1);
    const apart: number[] = [];
    forEachBit(this.index.not(together), (p) => apart.push(p));
    this.units = {
      keys,
      own: Int32Array.from({ length: this.index.n }, (_, p) => p),
      apart: Int32Array.from(apart.sort((a, b) => keys[a]! - keys[b]! || a - b)),
      together,
    };
    return this.units;
  }

  /** Call [each] with every printing in [bits] and what it counts as; one card's come together. */
  visit(bits: Bits, cards: boolean, each: (p: number, unit: number) => void): void {
    const { keys, own, apart, together } = this.unitsOf();
    if (!cards) {
      forEachBit(bits, (p) => each(p, own[p]!));
      return;
    }
    forEachBit(and(bits, together), (p) => each(p, keys[p]!));
    for (const p of apart) if (bits[p >>> 5]! & (1 << (p & 31))) each(p, keys[p]!);
  }

  /** [bits] with one printing of each of the file's cards: enough for what its printings share. */
  onePrinting(bits: Bits): Bits {
    const known = this.thinned.get(bits);
    if (known) return known;
    const seen = new Uint8Array(this.index.file.cards.name.length);
    const one = new Uint32Array(this.index.words);
    const { cardOf } = this.index;
    forEachBit(bits, (p) => {
      const c = cardOf[p]!;
      if (seen[c] === 1) return;
      seen[c] = 1;
      one[p >>> 5]! |= 1 << (p & 31);
    });
    this.thinned.set(bits, one);
    return one;
  }

  /** How many cards, or printings, are in [bits]. */
  size(bits: Bits, cards: boolean): number {
    if (!cards) return popcount(bits);
    let n = 0;
    let last = -1;
    this.visit(this.onePrinting(bits), true, (_, unit) => {
      if (unit !== last) n += 1;
      last = unit;
    });
    return n;
  }

  /** How many have each of a few choices (12 at most): [has] gives a printing's as bits. */
  choiceCounts(bits: Bits, cards: boolean, choices: number, has: (p: number) => number): number[] {
    const sets = new Int32Array(1 << choices);
    let last = -1;
    let held = 0;
    this.visit(bits, cards, (p, unit) => {
      if (unit !== last) {
        sets[held]! += 1;
        last = unit;
        held = 0;
      }
      held |= has(p);
    });
    sets[held]! += 1;
    const counts = new Array<number>(choices).fill(0);
    for (let set = 1; set < sets.length; set += 1)
      if (sets[set])
        for (let i = 0; i < choices; i += 1) if (set & (1 << i)) counts[i]! += sets[set]!;
    return counts;
  }

  /** How many of [bits] have each of these statuses. */
  statusCounts(bits: Bits, cards: boolean, asked: [string, FormatStatus][]): number[] {
    const legality = this.index.file.printings.legality;
    const counts: number[] = [];
    for (let from = 0; from < asked.length; from += 12) {
      const some = asked.slice(from, from + 12);
      const has = new Int32Array(this.index.file.legalities.length);
      some.forEach(([format, status], i) =>
        this.index.legalitiesWith(format, status).forEach((yes, id) => {
          if (yes) has[id]! |= 1 << i;
        }),
      );
      counts.push(...this.choiceCounts(bits, cards, some.length, (p) => has[legality[p]!]!));
    }
    return counts;
  }
}
