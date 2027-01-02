// A spell's or a fight's damage: the numbers, the strikes and the shakes.

import type { Box, Geometry, Layout, Viewport } from "../board/layoutTypes";
import type { BoardCard, DamageWave, StackView } from "../board/boardTypes";
import type { Dispatch, RefObject, SetStateAction } from "react";
import { type Drawn, SLOT_CARD } from "./drawn";
import { asMarks, type Effect, type FightMark, hitMarks, LIFE_MARK_MS, type Tab } from "./ghosts";
import type { Survive } from "../board/boardData";
import { type FightPlan, planFights, type Stand } from "./fights";
import { anchors, LIFE_R, paced, type Point } from "./motion";
import type { LifeChanges } from "../../match/board";
import { reducedMotion } from "./reducedMotion";
import { NUMBER_MS, playerPoint } from "./effects";
import { POISON_R, poisonPoint } from "./poison";
import { RESOLVE_MS, SPELL_HIT_MS } from "./boardTimes";
import { centreOf, type TargetRef } from "./arcs";
import { refKey } from "../casting/stackBeam";
import { greyNumber, numberPoint, silverShieldMarks, wardMarks } from "./survive";
import { T } from "../look/lookValues";
import { shakeFrames } from "../card/SizeFigure";
import { SHAKE_MS } from "./sizeTicks";

/** One wave of damage, on the table and on the plates. */
export function playDamage({
  result,
  damage,
  wave,
  previous,
  positions,
  byId,
  viewerSeat,
  ref,
  holdLeft,
  survive,
  playFights,
  popCombatSquares,
  pins,
  setReleased,
  life,
  stack,
  pulseSquare,
  setMarks,
  elements,
  setEffects,
  timers,
  spellHits,
  others,
}: {
  result: Layout;
  damage: DamageWave;
  wave: RefObject<{ key: string } | null>;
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
  positions: Map<string, { box: Box; origin: { x: number; y: number }; item: string }>;
  byId: Map<string, BoardCard>;
  viewerSeat: number;
  ref: RefObject<HTMLDivElement | null>;
  holdLeft: () => number;
  survive: Survive | null;
  playFights: (
    plan: FightPlan,
    hold: number,
    standOf: (id: string) => Stand | null,
    lifeOf: (seat: number) => Point,
    g: Geometry,
    combatStep?: boolean,
  ) => void;
  popCombatSquares: (plan: FightPlan, hold: number, standOf: (id: string) => Stand | null) => void;
  pins: RefObject<{ key: string; boxes: Map<string, Box> } | null>;
  setReleased: Dispatch<SetStateAction<string | null>>;
  life: LifeChanges | null | undefined;
  stack: readonly StackView[] | undefined;
  pulseSquare: (
    item: string,
    selector: string,
    delay: number,
    frames?: Keyframe[],
    duration?: number,
  ) => void;
  setMarks: Dispatch<SetStateAction<FightMark[]>>;
  elements: RefObject<Map<string, HTMLDivElement>>;
  setEffects: Dispatch<SetStateAction<Effect[]>>;
  timers: RefObject<number[]>;
  spellHits: RefObject<{
    ids: Set<string>;
    delay: number;
    landed: Map<string, number>;
    at: number;
  } | null>;
  /** A combat of two others in a game of 3 or 4, planned in the middle; null: any other. */
  others: ((wave: DamageWave, item: (id: string) => string) => FightPlan | null) | null;
}) {
  wave.current = { key: damage.key };
  // The first board drawn (a refresh, a spectator joining)
  // carries moments already seen: noted as played, never played again. So the
  // life changes, sizes, survivors and refused block below.
  if (!previous.current) return;
  const g = result.geometry;
  const where = anchors(g);
  const still = reducedMotion();
  const before = previous.current;
  // Where an object stood: as drawn before this update (so the dead too),
  // else as drawn now.
  const standOf = (id: string): Stand | null => {
    const was = before?.at.get(id);
    const item = before?.itemOf.get(id) ?? positions.get(id)?.item;
    const box = was?.box ?? positions.get(id)?.box;
    const card = before?.cards.get(id) ?? byId.get(id);
    if (!box || !item || !card) return null;
    return { box, item };
  };
  const lifeOf = (seat: number) => playerPoint(seat, viewerSeat, where, g.around);
  const plan =
    still || !(damage.combat || damage.fight)
      ? null
      : (others?.(damage, (id) => before.itemOf.get(id) ?? positions.get(id)?.item ?? id) ??
        planFights({
          wave: damage,
          at: standOf,
          life: lifeOf,
          lifeR: LIFE_R * g.height,
          // An infect hit lands on the Poison row.
          poison: (seat) => poisonPoint(ref.current, seat, lifeOf(seat)),
          poisonR: (POISON_R * g.height) / 900,
          viewerSeat,
        }));
  // A fight or bite spell's fight starts once the spell's
  // spark has reached the fighters (it resolved on this board).
  const hold = damage.fight ? Math.max(holdLeft(), RESOLVE_MS) : holdLeft();
  if (plan && ref.current && typeof ref.current.animate === "function") {
    // The blow bounces off an indestructible card's
    // dome -- it is knocked, but never flashes red as if it were hurt.
    for (const [id, how] of survive?.survived ?? [])
      if (how === "indestructible")
        for (const fight of plan.fights) {
          const poses = fight.moves.get(standOf(id)?.item ?? id);
          if (poses) for (const pose of poses) pose.red = 0;
        }
    playFights(plan, hold, standOf, lifeOf, g, !damage.fight);
    if (damage.combat) popCombatSquares(plan, hold, standOf);
    return;
  }
  // No fights to play after all: nothing is held.
  if (pins.current?.key === damage.key) setReleased(damage.key);
  // A spell's damage (or an older worker's combat): a burst and the
  // amount on everything hit, after any fights still playing.
  const pointOf = (ref: TargetRef): Point | null => {
    if ("player" in ref) return lifeOf(ref.player);
    const p = positions.get(ref.object) ?? before?.at.get(ref.object);
    return p ? centreOf(p.box, p.origin) : null;
  };
  // A player's damage is shown on their shield by the life
  // changes (the Impact look, on its own clock), not as a burst.
  const told = new Set(
    (life?.changes ?? [])
      .filter((c) => !c.combat && (c.kind === "damage" || c.kind === "poison"))
      .map((c) => c.player),
  );
  const totals = new Map<string, { ref: TargetRef; amount: number }>();
  for (const hit of damage.hits) {
    if (hit.prevented && hit.amount === 0) continue;
    if ("player" in hit.target && told.has(hit.target.player)) continue;
    const k = refKey(hit.target);
    totals.set(k, { ref: hit.target, amount: (totals.get(k)?.amount ?? 0) + hit.amount });
  }
  const added: Effect[] = [];
  const cracks: FightMark[] = [];
  // The timing: a hit lands when the resolving
  // spell's spark reaches it (RESOLVE_MS after it starts), as the life
  // shield's crack does; at once with no spark, and after any fights.
  const stackNow = new Set((stack ?? []).map((s) => s.id));
  const sparked = new Set<string>();
  for (const { s } of before?.stack ?? []) {
    if (stackNow.has(s.id)) continue;
    for (const t of s.targets) sparked.add(refKey(t));
  }
  const landsAt = (k: string) => Math.max(hold, sparked.has(k) ? RESOLVE_MS : 0);
  // Damage a prevention stopped (Pyroclasm on a
  // creature with protection from red): the pale shield, a grey "0".
  // Fully up 0.15 s before the blow, which is when the
  // spell's spark lands; a shield counter's hit is the silver shield
  // (row 3); protection's squares pulse (row 5); "prevent the next N"
  // ticks its square down (row 7, CardBadges).
  const wards: FightMark[] = [];
  for (const hit of damage.hits) {
    if (!hit.prevented || hit.amount > 0) continue;
    const k = refKey(hit.target);
    // (one look, owner) part of a hit stopped (Lava
    // Axe's 5 into "prevent the next 3", on a player or a creature): the
    // rest's red −N and the badge's tick say it; no pale shield. All of it
    // stopped keeps the pale shield and the grey 0.
    if (damage.hits.some((h) => h.amount > 0 && h.source === hit.source && refKey(h.target) === k))
      continue;
    const point = pointOf(hit.target);
    if (!point || still) continue;
    const blow = landsAt(k);
    const at = "object" in hit.target ? positions.get(hit.target.object) : undefined;
    const box = at?.box;
    if (box && at && hit.by === "shield") {
      wards.push(...asMarks(silverShieldMarks(`${damage.key}:${k}:shield`, box, blow, k)));
      wards.push(
        ...asMarks([
          greyNumber(
            `${damage.key}:${k}:shield`,
            numberPoint(box),
            "0",
            blow + paced(T[50]),
            g.cardH * 0.3,
            k,
          ),
        ]),
      );
      pulseSquare(at.item, '.bf-badge[data-counter="SHIELD"]', blow + paced(T[100]));
      continue;
    }
    if (at && !hit.by) pulseSquare(at.item, ".bf-mark-kw:not([data-folds])", blow);
    wards.push(
      ...asMarks(
        wardMarks(
          `${damage.key}:${k}:prevented`,
          point,
          box ? box.h * 0.5 : LIFE_R * g.height * 1.9,
          blow,
          k,
          true,
          g.cardH * 0.3,
          box
            ? numberPoint(box)
            : { x: point.x - (52 * g.height) / 900, y: point.y - (4 * g.height) / 900 },
        ),
      ),
    );
  }
  if (wards.length > 0) setMarks((list) => [...list, ...wards]);
  // A card that lived through the hit
  // (regenerated, indestructible) shows its shield and a grey number (the
  // survive effect), never the red "−N" and crack of a wound.
  const lived = (k: string) => {
    const how = survive?.survived.get(k);
    return how === "regenerated" || how === "indestructible";
  };
  let lastLanding = hold;
  const landed = new Map<string, number>();
  for (const [k, { ref, amount }] of totals) {
    const point = pointOf(ref);
    if (!point) continue;
    const lands = landsAt(k);
    lastLanding = Math.max(lastLanding, lands);
    landed.set(k, lands);
    if (lived(k)) continue;
    // The owner's choice: one hit look: a spell or ability hitting
    // anything cracks it -- on a creature exactly as on a life shield
    // (the same crack, red flash, shake and timing). Combat
    // slashes instead (above).
    if (!still) {
      const box =
        "object" in ref
          ? (positions.get(ref.object)?.box ?? before?.at.get(ref.object)?.box)
          : undefined;
      const unit = g.height / 900;
      cracks.push(
        ...hitMarks(
          `${damage.key}:${k}`,
          point,
          box ? box.w : 46 * unit,
          box ? box.h : 54 * unit,
          lands,
          k,
        ),
      );
      if (box && "object" in ref) {
        const item = positions.get(ref.object)?.item;
        const card = item
          ? elements.current.get(item)?.querySelector<HTMLElement>(SLOT_CARD)
          : null;
        if (card && typeof card.animate === "function")
          card.animate(shakeFrames(box.h), {
            duration: SHAKE_MS,
            delay: lands,
            easing: "linear",
            composite: "add",
          });
      }
      // The red "−N" rises off what was hit with the crack (off the
      // card's right, as a life shield's rises off its left), on
      // the board's clock, so a slowed or hurried clock keeps it with the
      // crack (a page timer cut it short on a slowed clock).
      const w = box ? box.w : 46 * unit;
      const h = box ? box.h : 54 * unit;
      cracks.push({
        key: `${damage.key}:${k}:number`,
        kind: "number",
        damageNumber: k,
        style: {
          left: box ? point.x + w * 0.34 : point.x - 52 * unit,
          top: box ? point.y - h * 0.1 : point.y - 4 * unit,
          fontSize: box ? h * 0.24 : 34 * unit,
        },
        frames: [
          { offset: 0, opacity: 0, transform: "translate(-50%, -50%) translateY(-30%)" },
          { offset: 0.12, opacity: 1 },
          { offset: 0.7, opacity: 1 },
          { offset: 1, opacity: 0, transform: "translate(-50%, -50%) translateY(-130%)" },
        ],
        duration: LIFE_MARK_MS,
        delay: lands,
        text: `−${amount}`,
        of: k,
      });
      continue;
    }
    // Reduce motion: the number alone, still (bf-number-still).
    added.push({
      key: `${damage.key}:${k}:number`,
      kind: "number",
      target: k,
      at: point,
      amount,
      delay: lands,
    });
  }
  setEffects((list) => [...list.filter((e) => !e.key.startsWith(`${damage.key}:`)), ...added]);
  if (cracks.length > 0) setMarks((list) => [...list, ...cracks]);
  timers.current.push(
    window.setTimeout(
      () => setEffects((list) => list.filter((e) => !added.includes(e))),
      lastLanding + NUMBER_MS + paced(T[50]),
    ),
  );
  spellHits.current = {
    ids: new Set(totals.keys()),
    delay: lastLanding + SPELL_HIT_MS,
    landed,
    at: performance.now(),
  };
}
