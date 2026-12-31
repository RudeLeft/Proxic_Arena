// Tokens and copies made by what just resolved: when each comes, and from where.

import { paced, type Point } from "./motion";
import { centreOf } from "./arcs";
import {
  SPARK_LEAD_MS,
  SPARK_MS,
  sparkFrames,
  sparks as sparksFor,
  TOKEN_AFTER_MS,
  TOKEN_BEAT_ABILITY_MS,
  TOKEN_BEAT_MS,
  tokenStart,
  WAVE_SPARK,
  waveSpread,
} from "../board/piles";
import { SLOT_CARD } from "./drawn";
import { glowFrames, MARK_GROW_MS, markFrames, ORIGINAL_GLOW_MS } from "../board/copies";
import { T } from "../look/lookValues";
import type { TableUpdate } from "./tableUpdate";

/** The tokens this board made. */
export function readTokensMade(update: TableUpdate, { hold }: { hold: number }) {
  const { stack, before, now, where, battlefield, g, byId, items, elements, returning } = update;

  // Tokens made this update spark out of what made them:
  // the stack object that resolved (the permanent whose ability it was,
  // for an ability: Krenko), one after another. Still resolving (amass asks which Army): the front
  // of the stack. Two resolving at once, or none seen: the stack.
  const stackAfter = new Set((stack ?? []).map((s) => s.id));
  const resolved = before.stack.filter((e) => !stackAfter.has(e.s.id));
  const maker = resolved.length === 1 ? resolved[0]! : undefined;
  const making = maker?.s ?? (resolved.length === 0 ? stack?.[0] : undefined);
  const makerCard =
    making && making.kind !== "spell" && making.source ? now.get(making.source) : undefined;
  const sparkAt: Point = makerCard
    ? centreOf(makerCard.box, makerCard.origin)
    : maker
      ? centreOf(maker.box, { x: 0, y: 0 })
      : where.stack;
  const made = battlefield
    .filter((c) => c.token === true && !before.cards.has(c.id) && now.has(c.id))
    .map((c) => c.id)
    .sort((a, b) => Number(a.replace(/\D/g, "")) - Number(b.replace(/\D/g, "")));
  const tokenIndex = new Map(made.map((id, i) => [id, i]));
  // More than 8 at once (Krenko, Avenger): waves of 8.
  const madeAt = (i: number) =>
    (maker ? hold + TOKEN_AFTER_MS : hold) +
    tokenStart(i, made.length, makerCard ? TOKEN_BEAT_ABILITY_MS : TOKEN_BEAT_MS);
  const spreadOf = (id: string) => waveSpread(tokenIndex.get(id) ?? 0, made.length, g.cardH);
  // A token copy sparks out of the creature it
  // copies (the game names it, while this viewer may see it), which glows.
  const copySource = (id: string): Point | null => {
    const of = byId.get(id)?.copyOf;
    const at = of ? (now.get(of) ?? before.at.get(of)) : undefined;
    return at ? centreOf(at.box, at.origin) : null;
  };
  const glowing = new Set<string>();
  const glowOriginal = (id: string, delay: number) => {
    const of = byId.get(id)?.copyOf;
    const item = of ? items.find((one) => one.ids.includes(of))?.id : undefined;
    if (!item || glowing.has(item)) return;
    glowing.add(item);
    elements.current
      .get(item)
      ?.querySelector<HTMLElement>(SLOT_CARD)
      ?.animate(glowFrames(), {
        duration: ORIGINAL_GLOW_MS,
        delay: Math.max(0, delay - paced(T[80])),
        easing: "linear",
      });
  };
  /** A copy's gold mark grows in, on its card, at `delay`. */
  const markIn = (element: HTMLElement | undefined, delay: number) => {
    const mark = element?.querySelector<HTMLElement>(".bf-mark-copy");
    if (mark && typeof mark.animate === "function")
      mark.animate(markFrames(), {
        duration: MARK_GROW_MS,
        delay,
        easing: "linear",
        fill: "backwards",
      });
  };
  const spark = (id: string, delay: number) => {
    // In waves, one bigger spark a wave.
    const nth = tokenIndex.get(id) ?? 0;
    if (!sparksFor(nth, made.length)) return;
    const at = copySource(id) ?? sparkAt;
    returning.push({
      key: `spark:${id}:${performance.now()}`,
      kind: "spark",
      style: { left: at.x, top: at.y },
      frames: sparkFrames(made.length > 8 ? WAVE_SPARK : 1),
      duration: SPARK_MS,
      delay: Math.max(0, delay - SPARK_LEAD_MS),
      of: id,
    });
  };
  return { sparkAt, made, tokenIndex, madeAt, spreadOf, copySource, glowOriginal, markIn, spark };
}
