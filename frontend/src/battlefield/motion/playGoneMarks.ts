// Marks on a card that end, and cards it holds.

import type { Dispatch, RefObject, SetStateAction } from "react";
import { type CardMark, cardMarks, HEX_MARK } from "../sigils/marks";
import type { BoardCard, StackView } from "../board/boardTypes";
import type { Box, Layout, Viewport } from "../board/layoutTypes";
import { type Drawn, SLOT_CARD } from "./drawn";
import type { Tab } from "./ghosts";
import type { GoneMark } from "../card/CardBadges";
import { reducedMotion } from "./reducedMotion";
import { BANISH_MS, MOVE_MS } from "./motion";
import { RESOLVE_MS } from "./boardTimes";
import {
  COMBAT_POP_MS,
  combatPopFrames,
  HELD_IN_MS,
  heldInFrames,
  MARK_BEAT_MS,
} from "./markMotion";
import { glowFrames, ORIGINAL_GLOW_MS } from "../board/copies";

/** The marks that ended on this board shrink away. */
export function playGoneMarks({
  marksThen,
  battlefield,
  ref,
  result,
  stack,
  previous,
  holdLeft,
  positions,
  elements,
  setGoneMarks,
}: {
  marksThen: RefObject<Map<string, { marks: CardMark[]; holding: string[] }> | null>;
  battlefield: readonly BoardCard[];
  ref: RefObject<HTMLDivElement | null>;
  result: Layout | null;
  stack: readonly StackView[] | undefined;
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
  holdLeft: () => number;
  positions: Map<string, { box: Box; origin: { x: number; y: number }; item: string }>;
  elements: RefObject<Map<string, HTMLDivElement>>;
  setGoneMarks: Dispatch<SetStateAction<ReadonlyMap<string, readonly GoneMark[]>>>;
}) {
  const was = marksThen.current;
  const nowMarks = new Map(
    battlefield.map((c) => [
      c.id,
      {
        // 0080's hexagon grows in and shrinks away as the others do.
        marks: [...cardMarks(c), ...(c.indestructible ? [HEX_MARK] : [])],
        holding: (c.holding ?? []).map((h) => h.id),
      },
    ]),
  );
  marksThen.current = nowMarks;
  const root = ref.current;
  if (!was || !result || !root || reducedMotion()) return;
  const stackNow = new Set((stack ?? []).map((s) => s.id));
  const onTable = new Set(battlefield.map((c) => c.id));
  let lead = 0;
  for (const { s } of previous.current?.stack ?? []) {
    if (stackNow.has(s.id)) continue;
    if (s.card && onTable.has(s.card)) lead = Math.max(lead, MOVE_MS);
    else if (s.source && onTable.has(s.source)) lead = Math.max(lead, RESOLVE_MS + MOVE_MS);
    else lead = Math.max(lead, RESOLVE_MS);
  }
  const start = holdLeft() + lead;
  const gone = new Map<string, GoneMark[]>();
  const drawnFor = new Set<string>();
  let beat = 0;
  for (const card of battlefield) {
    const then = was.get(card.id);
    const at = positions.get(card.id);
    if (!then || !at || drawnFor.has(at.item)) continue;
    drawnFor.add(at.item);
    const marksNow = nowMarks.get(card.id)!.marks;
    const added = marksNow.filter((m) => !then.marks.some((b) => b.key === m.key));
    const ended = then.marks.filter((b) => !marksNow.some((m) => m.key === b.key));
    if (ended.length > 0)
      gone.set(
        card.id,
        ended.map((m) => ({
          key: `${m.key}:${card.id}:${performance.now()}`,
          mark: m,
          delay: start,
        })),
      );
    const element = elements.current.get(at.item);
    if (added.length === 0 || !element) continue;
    const delay = start + beat * MARK_BEAT_MS;
    beat++;
    // Spec 0254 item 7 -- a new mark grows in place in its own tile (spec
    // 0101's markIn), as the effect arrives: nothing rises off the card.
    // A printed combat square pops on as the attack is declared.
    for (const m of added) {
      const sq = element.querySelector<HTMLElement>(`.bf-mark[data-mark="${m.key}"]`);
      if (sq && typeof sq.animate === "function")
        sq.animate(combatPopFrames(), {
          duration: COMBAT_POP_MS,
          delay: m.combat ? start : delay,
          easing: "linear",
          fill: "backwards",
        });
    }
  }
  // 4 A -- a newly held card's tab, once the card is in exile.
  const exiled = holdLeft() + lead + BANISH_MS + MOVE_MS;
  for (const card of battlefield) {
    const then = was.get(card.id);
    const fresh = nowMarks.get(card.id)!.holding.filter((id) => !then?.holding.includes(id));
    if (!then || fresh.length === 0) continue;
    const at = positions.get(card.id);
    const element = at ? elements.current.get(at.item) : undefined;
    if (!element) continue;
    for (const id of fresh) {
      const tab = element.querySelector<HTMLElement>(`.bf-tag-held[data-held-card="${id}"]`);
      if (tab && typeof tab.animate === "function")
        tab.animate(heldInFrames(), {
          duration: HELD_IN_MS,
          delay: exiled,
          easing: "linear",
          fill: "backwards",
        });
    }
    element
      .querySelector<HTMLElement>(SLOT_CARD)
      ?.animate(glowFrames(), { duration: ORIGINAL_GLOW_MS, delay: exiled, easing: "linear" });
  }
  if (gone.size > 0)
    setGoneMarks((now) => {
      const next = new Map(now);
      for (const [card, list] of gone) next.set(card, [...(next.get(card) ?? []), ...list]);
      return next;
    });
}
