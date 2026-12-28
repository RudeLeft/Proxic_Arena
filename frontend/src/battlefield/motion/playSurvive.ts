// A shield, a save or a regeneration: what kept a creature alive.

import type { Box, Geometry, Viewport } from "../board/layoutTypes";
import type { Survive } from "../board/boardData";
import type { Dispatch, RefObject, SetStateAction } from "react";
import { type Drawn, SLOT_CARD } from "./drawn";
import type { BoardCard, DamageWave, StackView } from "../board/boardTypes";
import { asMarks, type FightMark, type Tab } from "./ghosts";
import { reducedMotion } from "./reducedMotion";
import { PHASE_IN_MS, RESOLVE_MS } from "./boardTimes";
import { paced, SWEEP_MS, WIPE_AT } from "./motion";
import {
  domeMarks,
  greyNumber,
  numberPoint,
  regenShieldMarks,
  shieldBreakMarks,
  silverShieldMarks,
} from "./survive";
import { umbraTimes } from "./umbra";
import { O, SHADOW, T } from "../look/lookValues";
import { BADGE_FLOOR, MARK_H } from "../card/CardBadges";

/** One creature kept alive. */
export function playSurvive({
  survive,
  playedSurvive,
  previous,
  fightSurvivors,
  stack,
  battlefield,
  holdLeft,
  damage,
  positions,
  g,
  pulseSquare,
  setMarks,
  elements,
}: {
  survive: Survive;
  playedSurvive: RefObject<string | null>;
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
  fightSurvivors: RefObject<Set<string>>;
  stack: readonly StackView[] | undefined;
  battlefield: readonly BoardCard[];
  holdLeft: () => number;
  damage: DamageWave | null | undefined;
  positions: Map<string, { box: Box; origin: { x: number; y: number }; item: string }>;
  g: Geometry;
  pulseSquare: (
    item: string,
    selector: string,
    delay: number,
    frames?: Keyframe[],
    duration?: number,
  ) => void;
  setMarks: Dispatch<SetStateAction<FightMark[]>>;
  elements: RefObject<Map<string, HTMLDivElement>>;
}) {
  playedSurvive.current = survive.key;
  if (!previous.current) return; // spec 0239 (G11)
  const handled = fightSurvivors.current;
  fightSurvivors.current = new Set();
  if (reducedMotion()) return;
  const before = previous.current;
  const stackNow = new Set((stack ?? []).map((x) => x.id));
  const resolved = (before?.stack ?? []).some((e) => !stackNow.has(e.s.id));
  const onTable = new Set(battlefield.map((c) => c.id));
  const leaving = before ? [...before.cards.keys()].filter((id) => !onTable.has(id)).length : 0;
  const blow = holdLeft() + (resolved ? RESOLVE_MS : 0) + (leaving >= WIPE_AT ? SWEEP_MS : 0);
  const added: FightMark[] = [];
  // Spec 0101 -- the damage each card lived through on this board (a
  // Bolt's 3): its grey number; 0 when nothing was dealt (a Murder).
  const dealt = (id: string) =>
    (damage?.hits ?? [])
      .filter((h) => "object" in h.target && h.target.object === id)
      .reduce((n, h) => n + h.amount, 0);
  for (const [id, how] of survive.survived) {
    const item = positions.get(id)?.item ?? id;
    const box = positions.get(id)?.box ?? before?.at.get(id)?.box;
    if (!box) continue;
    const key = `survive:${survive.key}:${id}`;
    const size = g ? g.cardH * 0.3 : box.h * 0.3;
    // Spec 0089 -- an umbra's save is its shield (the movement effect);
    // spec 0101 -- with a grey 0 rising as it shatters.
    if (how === "umbra") {
      added.push(
        ...asMarks([
          greyNumber(key, numberPoint(box), "0", umbraTimes(blow).blow + paced(T[50]), size, item),
        ]),
      );
      continue;
    }
    if (handled.has(id)) continue;
    if (how === "indestructible") {
      added.push(...asMarks(domeMarks(key, box, blow, item)));
      // Spec 0101, row 2 -- the hexagon pulses and stays; a grey number.
      pulseSquare(item, '.bf-mark[data-mark="indestructible"]', blow);
      added.push(
        ...asMarks([
          greyNumber(key, numberPoint(box), `${dealt(id)}`, blow + paced(T[50]), size, item),
        ]),
      );
    } else if (how === "shield") {
      // Spec 0101, row 3 (missed Q3 A) -- a destroy stopped by a shield
      // counter: the silver shield cracks and shatters; the badge pops as
      // its count ticks (0078's tick). No number on the destroy path.
      added.push(...asMarks(silverShieldMarks(key, box, blow, item)));
      pulseSquare(item, '.bf-badge[data-counter="SHIELD"]', blow + paced(T[100]));
    } else {
      // Spec 0101, row 1 -- regenerated: the green shield over the card
      // takes the hit and bursts; the badge bursts and goes (0080); a grey number.
      added.push(...asMarks(regenShieldMarks(key, box, blow, item)));
      added.push(...asMarks(shieldBreakMarks(key, box, MARK_H, BADGE_FLOOR, blow, item)));
      added.push(
        ...asMarks([
          greyNumber(key, numberPoint(box), `${dealt(id)}`, blow + paced(T[50]), size, item),
        ]),
      );
    }
  }
  if (added.length > 0) setMarks((list) => [...list, ...added]);
  for (const [id, out] of survive.phased) {
    if (out) continue;
    const card = elements.current
      .get(positions.get(id)?.item ?? id)
      ?.querySelector<HTMLElement>(SLOT_CARD);
    if (!card || typeof card.animate !== "function") continue;
    card.animate(
      [
        {
          offset: 0,
          opacity: O[34],
          filter: "grayscale(0.7) brightness(1.15)",
          boxShadow: SHADOW.phaseIn,
        },
        {
          offset: 0.5,
          opacity: O[80],
          filter: "grayscale(0.2) brightness(1.3)",
          boxShadow: SHADOW.phaseInPeak,
        },
        { offset: 1, opacity: 1, filter: "grayscale(0) brightness(1)" },
      ],
      { duration: PHASE_IN_MS, delay: holdLeft(), easing: "ease-in-out", fill: "backwards" },
    );
  }
}
