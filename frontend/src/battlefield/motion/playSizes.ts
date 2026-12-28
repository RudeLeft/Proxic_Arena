// Power and toughness that change: when each number moves on its card.

import type { Box, Layout, Viewport } from "../board/layoutTypes";
import {
  endSizeSteps,
  type PlayedSize,
  type SizeChanges,
  sizesLength,
  sizesStillPlaying,
  startSizeSteps,
} from "./sizeTicks";
import type { RefObject } from "react";
import type { Drawn } from "./drawn";
import type { BoardCard, StackView } from "../board/boardTypes";
import type { Tab } from "./ghosts";
import { reducedMotion } from "./reducedMotion";
import { MOVE_MS, paced } from "./motion";
import { RESOLVE_MS, SPELL_HIT_MS } from "./boardTimes";
import { T } from "../look/lookValues";

/** One round of changed sizes. */
export function playSizes({
  result,
  sizes0078,
  sizeRound,
  previous,
  ref,
  stack,
  battlefield,
  holdLeft,
  fightClock,
  positions,
  fightEnds,
  strikeAt,
  spellHits,
  hitLeft,
  sizeClock,
}: {
  result: Layout | null;
  sizes0078: SizeChanges | null | undefined;
  sizeRound: RefObject<string | null>;
  previous: RefObject<{
    viewport: Viewport;
    at: Map<string, { box: Box; origin: { x: number; y: number } }>;
    drawn: Map<string, Drawn>;
    mounted: Set<string>;
    stack: { s: StackView; box: Box }[];
    pointed: string | null;
    tabs: Map<string, Tab>;
    itemOf: Map<string, string>;
    piles: Map<string, string[]>;
    cards: Map<string, BoardCard>;
    roles: Map<string, "attack" | "block">;
  } | null>;
  ref: RefObject<HTMLDivElement | null>;
  stack: readonly StackView[] | undefined;
  battlefield: readonly BoardCard[];
  holdLeft: () => number;
  fightClock: RefObject<Animation | null>;
  positions: Map<string, { box: Box; origin: { x: number; y: number }; item: string }>;
  fightEnds: RefObject<Map<string, number>>;
  strikeAt: RefObject<Map<string, number>>;
  spellHits: RefObject<{
    ids: Set<string>;
    delay: number;
    landed: Map<string, number>;
    at: number;
  } | null>;
  hitLeft: (ms: number) => number;
  sizeClock: RefObject<Animation | null>;
}) {
  if (!result || !sizes0078 || sizes0078.key === sizeRound.current) return;
  sizeRound.current = sizes0078.key;
  if (!previous.current) return; // spec 0239 (G11)
  const root = ref.current;
  if (
    sizes0078.changes.length === 0 ||
    reducedMotion() ||
    !root ||
    typeof root.animate !== "function"
  )
    return;
  const stackNow = new Set((stack ?? []).map((s) => s.id));
  const onTable = new Set(battlefield.map((c) => c.id));
  let lead = 0;
  for (const { s } of previous.current?.stack ?? []) {
    if (stackNow.has(s.id)) continue;
    if (s.card && onTable.has(s.card)) lead = Math.max(lead, MOVE_MS);
    else if (s.source && onTable.has(s.source)) lead = Math.max(lead, RESOLVE_MS + MOVE_MS);
    else lead = Math.max(lead, RESOLVE_MS);
  }
  const hold = holdLeft();
  const start = hold + lead;
  const fightNow = Number(fightClock.current?.currentTime ?? 0);
  const hitAt = (card: string) => {
    const item = positions.get(card)?.item;
    const end = item !== undefined ? fightEnds.current.get(item) : undefined;
    // Spec 0084: a fight or bite spell's blow -- as it lands.
    const blow = item !== undefined ? strikeAt.current.get(item) : undefined;
    if (blow !== undefined && hold > 0) return Math.max(0, blow - fightNow);
    if (end !== undefined && hold > 0) return Math.max(0, end - fightNow - T[150]);
    // Spec 0083 (13 B): a spell's damage shows on the card's number as its
    // crack and rising "−N" land (the spark arriving), not after.
    if (spellHits.current?.ids.has(card))
      return hitLeft(
        Math.max(0, spellHits.current.landed.get(card) ?? spellHits.current.delay - SPELL_HIT_MS),
      );
    return Math.max(0, hold - T[150]);
  };
  const played: PlayedSize[] = sizes0078.changes.map((change) => ({
    key: `${sizes0078.key}:${change.card}`,
    change,
    at: change.look === "hit" ? hitAt(change.card) : start,
  }));
  const carried = sizesStillPlaying("sizes");
  const total =
    Math.max(sizesLength(played), ...carried.map((s) => s.at + paced(T[200]))) + paced(T[50]);
  sizeClock.current?.cancel();
  const clock = root.animate([{ opacity: 1 }, { opacity: 1 }], {
    duration: total,
    id: "size-clock",
  });
  sizeClock.current = clock;
  startSizeSteps("sizes", () => Number(clock.currentTime ?? total), played, carried);
  clock.onfinish = () => {
    if (sizeClock.current === clock) endSizeSteps("sizes");
  };
  clock.oncancel = () => {
    if (sizeClock.current === clock) endSizeSteps("sizes");
  };
}
