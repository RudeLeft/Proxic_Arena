// The cost being paid: its circles, what is still owed, and the embers of a paid one.

import { useEffect, useRef } from "react";
import { manaSymbols } from "../card/ManaCost";
import { COLOUR } from "../look/colours";
import { reducedMotion } from "../motion/reducedMotion";

/** The sparks' colour: the card's one colour, gold for several or none. */
export function emberColour(manaCost: string | null): string {
  const colours: Record<string, string> = {
    W: COLOUR.gold91c,
    U: COLOUR.blue74,
    B: COLOUR.violet67,
    R: COLOUR.orange66,
    G: COLOUR.green80,
  };
  const found = new Set(
    manaSymbols(manaCost)
      .flatMap((s) => s.split(""))
      .filter((c) => c in colours),
  );
  return found.size === 1 ? colours[[...found][0]!]! : COLOUR.gold;
}

/**
 * The cost as it is being paid, one pip per mana, each lit once paid.
 *
 * Spec 0058, item 6: generic mana is one grey pip per point ({2} is two),
 * lit from the left as Forge's "still owing" counts it down -- it was one
 * number that turned from 2 into 1. Item 7: `cost` is the cost actually
 * being paid (the first payment question's "still owing": mutate's
 * {2}{B/G}{B/G}, ninjutsu, evoke, an X announced), not the printed one; a
 * symbol of each kind lights from the left too. `owing` is null when
 * nothing is being paid yet (a target is asked first).
 */
export function costPips(
  cost: string | readonly string[] | null,
  owing: readonly string[] | null,
): { symbol: string; paid: boolean; generic?: true }[] {
  const symbols = typeof cost === "string" || cost === null ? manaSymbols(cost) : [...cost];
  // Generic as single points: "2" -> two pips.
  const pips = symbols.flatMap((symbol): { symbol: string; generic: boolean }[] =>
    /^\d+$/.test(symbol)
      ? Array.from({ length: Number(symbol) }, () => ({ symbol: "1", generic: true }))
      : [{ symbol, generic: false }],
  );
  const shape = (symbol: string, generic: boolean, paid: boolean) =>
    generic ? { symbol, paid, generic: true as const } : { symbol, paid };
  if (owing === null) return pips.map((p) => shape(p.symbol, p.generic, false));
  // How many of each are still owed; the rest of that kind are paid.
  const owed = new Map<string, number>();
  for (const symbol of owing) {
    const key = /^\d+$/.test(symbol) ? "generic" : symbol;
    owed.set(key, (owed.get(key) ?? 0) + (/^\d+$/.test(symbol) ? Number(symbol) : 1));
  }
  const total = new Map<string, number>();
  for (const p of pips) {
    const key = p.generic ? "generic" : p.symbol;
    total.set(key, (total.get(key) ?? 0) + 1);
  }
  const seen = new Map<string, number>();
  return pips.map((p) => {
    const key = p.generic ? "generic" : p.symbol;
    const at = seen.get(key) ?? 0;
    seen.set(key, at + 1);
    const paidOfKind = Math.max(0, (total.get(key) ?? 0) - (owed.get(key) ?? 0));
    return shape(p.symbol, p.generic, at < paidOfKind);
  });
}

/** Spec 0058, items 6-7 -- a cast being paid: the cost being paid, and what is still owed. */
export interface Paying {
  id: string;
  cost: string[];
  owing: string[];
}

/**
 * Spec 0058, items 6-7 -- the next [Paying] for the card being cast
 * ([castingId]): the first payment question's "still owing" is the cost
 * being paid; each later one replaces what is owed; between questions
 * ([owingNow] null) the last is kept, so nothing flashes back to unpaid.
 * Another card, or none, starts again.
 */
export function keepPaying(
  previous: Paying | null,
  castingId: string | null,
  owingNow: readonly string[] | null,
): Paying | null {
  const same = castingId !== null && previous?.id === castingId ? previous : null;
  if (castingId === null || owingNow === null) return same;
  if (same && same.owing.join() === owingNow.join()) return same;
  return { id: castingId, cost: same?.cost ?? [...owingNow], owing: [...owingNow] };
}

/**
 * Phase 9 Amendment 13 -- what is still due on a payment question, as
 * symbols: the game's own field, else (an older server) "still owing" in the
 * buttons' words.
 */
export function owingSymbols(
  owing: string | null | undefined,
  labels: readonly (string | null)[],
): string[] | null {
  return owing ? manaSymbols(owing) : stillOwing(labels);
}

/** Forge's "still owing {2}{W}" on a payment question, as symbols. */
export function stillOwing(labels: readonly (string | null)[]): string[] | null {
  for (const label of labels) {
    const owing = /still owing ((?:\{[^}]+\})+)/.exec(label ?? "");
    if (owing) return manaSymbols(owing[1]);
  }
  return null;
}

export function Embers({ colour }: { colour: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return undefined;
    if (reducedMotion()) return undefined;
    const { width, height } = canvas;
    const spawn = (anywhere: boolean) => ({
      x: width * (0.12 + Math.random() * 0.76),
      y: anywhere ? Math.random() * height : height * (0.9 + Math.random() * 0.1),
      speed: 0.35 + Math.random() * 0.9,
      size: 0.8 + Math.random() * 2.2,
      phase: Math.random() * Math.PI * 2,
    });
    const sparks = Array.from({ length: 60 }, () => spawn(true));
    let frame = 0;
    const tick = () => {
      context.clearRect(0, 0, width, height);
      context.shadowColor = colour;
      context.shadowBlur = 8;
      context.fillStyle = colour;
      for (const spark of sparks) {
        spark.y -= spark.speed;
        spark.phase += 0.04;
        spark.x += Math.sin(spark.phase) * 0.35;
        if (spark.y < 0) Object.assign(spark, spawn(false));
        context.globalAlpha = Math.max(0, spark.y / height) * 0.9;
        context.beginPath();
        context.arc(spark.x, spark.y, spark.size, 0, Math.PI * 2);
        context.fill();
      }
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [colour]);
  return <canvas ref={ref} className="gs-cast-embers" width={360} height={460} />;
}
