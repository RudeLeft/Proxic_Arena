// Sets of printings, one bit each -- the card search's arithmetic (spec 0273).

export type Bits = Uint32Array;

function pop32(x: number): number {
  x -= (x >>> 1) & 0x55555555;
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  return Math.imul((x + (x >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24;
}

export function popcount(bits: Bits): number {
  let n = 0;
  for (let w = 0; w < bits.length; w += 1) if (bits[w]) n += pop32(bits[w]!);
  return n;
}

export function and(a: Bits, b: Bits): Bits {
  const out = new Uint32Array(a.length);
  for (let w = 0; w < a.length; w += 1) out[w] = a[w]! & b[w]!;
  return out;
}

export function andInto(a: Bits, b: Bits): void {
  for (let w = 0; w < a.length; w += 1) a[w]! &= b[w]!;
}

export function orInto(a: Bits, b: Bits): void {
  for (let w = 0; w < a.length; w += 1) a[w]! |= b[w]!;
}

/** Call [each] with every printing in [bits], in order. */
export function forEachBit(bits: Bits, each: (p: number) => void): void {
  for (let w = 0; w < bits.length; w += 1) {
    let x = bits[w]!;
    while (x !== 0) {
      const low = x & -x;
      each(w * 32 + 31 - Math.clz32(low));
      x ^= low;
    }
  }
}
