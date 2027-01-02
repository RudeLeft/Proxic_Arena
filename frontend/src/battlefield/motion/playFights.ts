// Combat, one fight at a time.

import type { Dispatch, RefObject, SetStateAction } from "react";
import {
  FIGHT_DIM,
  FIGHT_FOCUS_MS,
  fighterFrames,
  type FightPlan,
  FIGHTS_FADE_MS,
  HURT_EDGE_MS,
  SLASH_GAP_MS,
  SLASH_MS,
  SLASH_NUMBER_MS,
  type Stand,
} from "./fights";
import type { LifeChanges } from "../../match/board";
import type { Item } from "../board/tableCard";
import type { Box, Geometry, Viewport } from "../board/layoutTypes";
import { type Drawn, SLOT_CARD } from "./drawn";
import type { BoardCard, DamageWave, StackView } from "../board/boardTypes";
import { asMarks, type FightMark, type Tab } from "./ghosts";
import type { Survive } from "../board/boardData";
import { LIFE_R, paced, type Point } from "./motion";
import { endLifeSteps, lifeSteps, lifeStillPlaying, startLifeSteps } from "./lifeTicks";
import { LEVEL } from "../look/layers";
import { O, T } from "../look/lookValues";
import {
  domeMarks,
  greyNumber,
  numberPoint,
  regenShieldMarks,
  shieldBreakMarks,
  silverShieldMarks,
  wardMarks,
} from "./survive";
import { BADGE_FLOOR, MARK_H } from "../card/CardBadges";
import { centreOf } from "./arcs";
import { POISON_R, poisonMark } from "./poison";

/** A combat damage step's fights, one after another. */
export function playFightsOf({
  ref,
  hold,
  plan,
  strikeAt,
  combatStep,
  fightGhosts,
  fightEnds,
  fightClock,
  spellFight,
  life,
  setReleased,
  onShown,
  items,
  standOf,
  previous,
  positions,
  elements,
  g,
  damage,
  pulseSquare,
  survive,
  fightSurvivors,
  viewerName,
  viewerSeat,
  lifeOf,
  setMarks,
  stage,
}: {
  ref: RefObject<HTMLDivElement | null>;
  hold: number;
  plan: FightPlan;
  strikeAt: RefObject<Map<string, number>>;
  combatStep: boolean;
  fightGhosts: RefObject<
    Map<string, { frames: Keyframe[]; duration: number; delay: number; shatterAt: number }>
  >;
  fightEnds: RefObject<Map<string, number>>;
  fightClock: RefObject<Animation | null>;
  spellFight: RefObject<Animation | null>;
  life: LifeChanges | null | undefined;
  setReleased: Dispatch<SetStateAction<string | null>>;
  /** They ended, a click hurried them to their end, or something else took their place. */
  onShown: () => void;
  items: Item[];
  standOf: (id: string) => Stand | null;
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
  elements: RefObject<Map<string, HTMLDivElement>>;
  g: Geometry;
  damage: DamageWave | null | undefined;
  pulseSquare: (
    item: string,
    selector: string,
    delay: number,
    frames?: Keyframe[],
    duration?: number,
  ) => void;
  survive: Survive | null;
  fightSurvivors: RefObject<Set<string>>;
  viewerName: string | null;
  viewerSeat: number;
  lifeOf: (seat: number) => Point;
  setMarks: Dispatch<SetStateAction<FightMark[]>>;
  /** Two others' combat: the cards and faces that stand in the middle. */
  stage: FightMark[] | null;
}) {
  const root = ref.current!;
  const total = hold + plan.total;
  strikeAt.current.clear();
  if (!combatStep)
    for (const fight of plan.fights)
      for (const strike of fight.strikes)
        if (strike.box) strikeAt.current.set(strike.target, hold + strike.at);
  // Any dead from an older wave have long been handed to their ghosts.
  fightGhosts.current.clear();
  // A pile's member that dies peels off it as its fight ends.
  fightEnds.current.clear();
  for (const [item, n] of plan.fighters) {
    fightEnds.current.set(item, hold + plan.fights[n]!.shatterAt);
  }
  // What the older fights have still to land on a plate,
  // read before their clock goes.
  const carried = lifeStillPlaying();
  fightClock.current?.cancel();
  const clock = root.animate([{ opacity: 1 }, { opacity: 1 }], {
    duration: total,
    id: "fight-clock",
  });
  fightClock.current = clock;
  spellFight.current = combatStep ? null : clock;
  // The plates step at each blow on this clock (a
  // hurry or a slowed clock keeps them with the slashes), and settle on
  // the board's life when it ends.
  startLifeSteps(
    () => Number(clock.currentTime ?? total),
    [...carried, ...lifeSteps(plan, hold, life?.changes ?? [])],
  );
  // The fights over (or hurried to their end): everyone goes home.
  clock.onfinish = () => {
    onShown();
    if (fightClock.current === clock) {
      endLifeSteps("fights");
      setReleased(plan.key);
    }
  };
  clock.oncancel = () => {
    onShown();
    if (fightClock.current === clock) endLifeSteps("fights");
  };
  const alive = new Set(items.map((item) => item.id));
  for (const [item] of plan.fighters) {
    const stand = standOf(item);
    if (!stand) continue;
    // A pile whose own card died but whose others live on
    // fights as the pile it was -- drawn now by the next of them -- and
    // the dead peel off it as the fight ends.
    const heir = alive.has(item)
      ? undefined
      : previous.current?.piles
          .get(item)
          ?.map((id) => positions.get(id)?.item)
          .find((x) => x !== undefined && alive.has(x));
    const frames = fighterFrames(plan, item, stand.box, !alive.has(item) && !heir);
    if (!alive.has(item) && !heir) {
      // It died: its ghost fights, then shatters after the beat.
      const fight = plan.fights[plan.fighters.get(item)!]!;
      fightGhosts.current.set(item, {
        frames,
        duration: plan.total,
        delay: hold,
        shatterAt: hold + fight.shatterAt,
      });
      continue;
    }
    const slot = elements.current.get(heir ?? item);
    const card = slot?.querySelector<HTMLElement>(SLOT_CARD);
    if (!slot || !card || typeof card.animate !== "function") continue;
    card.animate(frames, {
      duration: plan.total,
      delay: hold,
      easing: "linear",
      id: "fight",
    });
    // Above the dimming while the fights play.
    slot.animate([{ zIndex: LEVEL.fight }, { zIndex: LEVEL.fight }], {
      duration: plan.total,
      delay: hold,
      id: "fight",
    });
  }
  const k = plan.speed;
  const added: FightMark[] = [];
  const key = (what: string) => `${plan.key}:${what}`;
  const dimIn = (FIGHT_FOCUS_MS * k) / plan.total;
  const dimOut = 1 - (FIGHTS_FADE_MS * k) / plan.total;
  added.push({
    key: key("dim"),
    kind: "dim",
    style: { zIndex: LEVEL.dim },
    frames: [
      { offset: 0, opacity: 0 },
      { offset: Math.min(dimIn, 0.5), opacity: FIGHT_DIM },
      { offset: Math.max(dimOut, 0.5), opacity: FIGHT_DIM },
      { offset: 1, opacity: 0 },
    ],
    duration: plan.total,
    delay: hold,
  });
  const slashMs = SLASH_MS * k;
  const numberMs = SLASH_NUMBER_MS * k;
  plan.fights.forEach((fight, n) => {
    // Sparks where they meet.
    const spark = g.cardW * 0.8;
    added.push({
      key: key(`hit:${n}`),
      kind: "hit",
      style: {
        left: fight.contact.x - spark / 2,
        top: fight.contact.y - spark / 2,
        width: spark,
        height: spark,
      },
      frames: [
        { offset: 0, opacity: 0, transform: "scale(0.3)" },
        { offset: 0.3, opacity: 1, transform: "scale(1.1)" },
        { offset: 1, opacity: 0, transform: "scale(1.6)" },
      ],
      duration: paced(T[420]) * k,
      delay: hold + fight.impact,
      of: fight.attacker,
    });
    // And where the carry-on lands, at the shield.
    if (fight.carry)
      added.push({
        key: key(`hit:${n}:carry`),
        kind: "hit",
        style: {
          left: fight.carry.contact.x - spark / 2,
          top: fight.carry.contact.y - spark / 2,
          width: spark,
          height: spark,
        },
        frames: [
          { offset: 0, opacity: 0, transform: "scale(0.3)" },
          { offset: 0.3, opacity: 1, transform: "scale(1.1)" },
          { offset: 1, opacity: 0, transform: "scale(1.6)" },
        ],
        duration: paced(T[420]) * k,
        delay: hold + fight.carry.at,
        of: fight.attacker,
      });
    for (const strike of fight.strikes) {
      const box = strike.box;
      // All of it prevented (Holy Day, protection): the
      // blow lands on a pale shield in front of what it hit, which soaks
      // it up, and a grey "0" rises. No slash, no red, no hurt.
      if (strike.prevented && strike.amount === 0) {
        // What stopped it: a shield counter is the silver
        // shield (row 3); a plain prevention pulses protection (row 5).
        const stoppedBy = damage?.hits.find(
          (h) => "object" in h.target && h.target.object === strike.target && h.by,
        )?.by;
        const item = standOf(strike.target)?.item ?? strike.target;
        if (box && stoppedBy === "shield") {
          added.push(
            ...asMarks(
              silverShieldMarks(key(`silver:${n}:${strike.target}`), box, hold + strike.at, item),
            ),
            ...asMarks([
              greyNumber(
                key(`silver:${n}:${strike.target}`),
                numberPoint(box),
                "0",
                hold + strike.at + paced(T[50]),
                g.cardH * 0.3,
                strike.target,
              ),
            ]),
          );
          pulseSquare(item, '.bf-badge[data-counter="SHIELD"]', hold + strike.at + paced(T[100]));
          continue;
        }
        if (box && !stoppedBy) pulseSquare(item, ".bf-mark-kw:not([data-folds])", hold + strike.at);
        const at = box ? centreOf(box, { x: 0.5, y: 0.5 }) : strike.point!;
        const r = box ? box.h * 0.5 : LIFE_R * g.height * 1.9;
        added.push(
          ...asMarks(
            wardMarks(
              key(`ward:${n}:${strike.target}`),
              at,
              r,
              hold + strike.at,
              strike.target,
              true,
              box ? g.cardH * 0.3 : (34 * g.height) / 900,
              // The "0" never over the life total: to the shield's left, as the other numbers.
              box
                ? { x: at.x, y: box.y + box.h * 0.12 }
                : { x: at.x - (52 * g.height) / 900, y: at.y - (4 * g.height) / 900 },
            ),
          ),
        );
        continue;
      }
      // A lethal blow on an indestructible card: the
      // gold hex dome flickers up as it lands; the number is grey.
      const held = box && survive?.survived.get(strike.target) === "indestructible";
      const lives = held || survive?.survived.get(strike.target) === "regenerated";
      if (held)
        pulseSquare(
          standOf(strike.target)?.item ?? strike.target,
          '.bf-mark[data-mark="indestructible"]',
          hold + strike.at,
        );
      if (held && box) {
        fightSurvivors.current.add(strike.target);
        added.push(
          ...asMarks(
            domeMarks(key(`dome:${n}:${strike.target}`), box, hold + strike.at, strike.target),
          ),
        );
      }
      // Regenerated: its green shield takes the blow that would have
      // killed it, the last one to land on it, and its badge bursts.
      if (
        box &&
        survive?.survived.get(strike.target) === "regenerated" &&
        !plan.fights.slice(n + 1).some((f) => f.strikes.some((s) => s.target === strike.target))
      ) {
        fightSurvivors.current.add(strike.target);
        const at = hold + strike.at;
        const regen = key(`regen:${n}:${strike.target}`);
        added.push(
          ...asMarks([
            ...regenShieldMarks(regen, box, at, strike.target),
            ...shieldBreakMarks(regen, box, MARK_H, BADGE_FLOOR, at, strike.target),
          ]),
        );
      }
      if (box) {
        // Three glowing slash marks across the card it strikes.
        for (let i = 0; i < 3; i++) {
          added.push({
            key: key(`slash:${n}:${strike.target}:${i}`),
            kind: "slash",
            style: {
              left: box.x + (0.083 + i * 0.146) * box.w,
              top: box.y + (0.164 + i * 0.194) * box.h,
              width: box.w * 1.17,
              height: Math.max(3, box.h * 0.037),
            },
            frames: [
              { offset: 0, opacity: 1, transform: "rotate(32deg) scaleX(0)" },
              { offset: 0.35, opacity: 1, transform: "rotate(32deg) scaleX(1)" },
              { offset: 1, opacity: 0, transform: "rotate(32deg) scaleX(1)" },
            ],
            duration: slashMs,
            delay: hold + strike.at + i * SLASH_GAP_MS * k,
            of: strike.target,
            deathtouch: strike.deathtouch,
          });
        }
      }
      // In the middle the number stands on the picture, or beside the face.
      const at = box
        ? { x: box.x + box.w / 2, y: box.y + box.h * (plan.stage ? 0.36 : 0.12) }
        : strike.point!;
      if (!box && strike.point && strike.poison) {
        // Poison is not life -- the blow lands on the Poison
        // row (strike.point is its tile): a short green slash across it,
        // and no hurt on the shield or the screen's edge.
        const p = strike.point;
        const w = (POISON_R * 2.6 * g.height) / 900;
        added.push({
          key: key(`slash:${n}:${strike.target}`),
          kind: "slash",
          style: {
            left: p.x - w / 2,
            top: p.y,
            width: w,
            height: Math.max(3, g.cardH * 0.03),
          },
          frames: [
            { offset: 0, opacity: 1, transform: "rotate(20deg) scaleX(0)" },
            { offset: 0.35, opacity: 1, transform: "rotate(20deg) scaleX(1)" },
            { offset: 1, opacity: 0, transform: "rotate(20deg) scaleX(1)" },
          ],
          duration: slashMs,
          delay: hold + strike.at,
          of: strike.target,
          poison: true,
        });
      } else if (!box && strike.point) {
        // At the player: a slash across the plate, and their hurt shown --
        // the screen's red edge for you, a red glow on their plate for them.
        const p = strike.point;
        added.push({
          key: key(`slash:${n}:${strike.target}`),
          kind: "slash",
          style: {
            left: p.x - g.cardW * 0.55,
            top: p.y - g.cardH * 0.12,
            width: g.cardW * 1.1,
            height: Math.max(3, g.cardH * 0.037),
          },
          frames: [
            { offset: 0, opacity: 1, transform: "rotate(20deg) scaleX(0)" },
            { offset: 0.35, opacity: 1, transform: "rotate(20deg) scaleX(1)" },
            { offset: 1, opacity: 0, transform: "rotate(20deg) scaleX(1)" },
          ],
          duration: slashMs,
          delay: hold + strike.at,
          of: strike.target,
        });
        // A spectator is nobody: every hurt player's plate glows.
        const you = !viewerName && strike.target === `player:${viewerSeat}`;
        const ring = LIFE_R * g.height * 3.2;
        added.push({
          key: key(`hurt:${n}:${strike.target}`),
          kind: you ? "edge" : "plate",
          style: you
            ? {}
            : { left: p.x - ring / 2, top: p.y - ring / 2, width: ring, height: ring },
          frames: [
            { offset: 0, opacity: 0 },
            { offset: 0.2, opacity: O[90] },
            { offset: 1, opacity: 0 },
          ],
          duration: HURT_EDGE_MS * k,
          delay: hold + strike.at,
          of: strike.target,
        });
      }
      // An infect hit gives poison -- the poison mark at the badge.
      if (strike.poison && strike.point) {
        added.push(
          poisonMark(
            key(`number:${n}:${strike.target}`),
            strike.point,
            strike.amount,
            g,
            numberMs,
            hold + strike.at,
            strike.target,
          ),
        );
        continue;
      }
      added.push({
        key: key(`number:${n}:${strike.target}`),
        kind: "number",
        style: {
          left: (strike.numberAt ?? at).x,
          top: (strike.numberAt ?? at).y,
          fontSize: plan.stage ? (box ? box.h * 0.24 : g.height * 0.07) : g.cardH * 0.3,
        },
        frames: [
          {
            offset: 0,
            opacity: 0,
            transform: "translate(-50%, -50%) translateY(-30%) scale(2.2)",
          },
          { offset: 0.18, opacity: 1, transform: "translate(-50%, -50%) scale(1)" },
          {
            offset: 0.8,
            opacity: 1,
            transform: "translate(-50%, -50%) translateY(-6%) scale(1)",
          },
          { offset: 1, opacity: 0, transform: "translate(-50%, -50%) translateY(-14%) scale(1)" },
        ],
        duration: numberMs,
        delay: hold + strike.at,
        // (rows 1-2) lived through it: a grey number (was gold).
        text: lives ? `${strike.amount}` : `−${strike.amount}`,
        of: strike.target,
        ...(lives ? { tone: "grey" as const } : {}),
      });
    }
    // Lifelink: the life rises as the slash lands.
    [...fight.gains, ...(n === plan.fights.length - 1 ? plan.unsourced : [])].forEach((gain, i) => {
      const p = lifeOf(gain.player);
      added.push({
        key: key(`gain:${n}:${gain.player}:${i}`),
        kind: "gain",
        style: { left: p.x, top: p.y, fontSize: g.cardH * 0.24 },
        frames: [
          { offset: 0, opacity: 0, transform: "translate(-50%, -20%) scale(0.8)" },
          { offset: 0.2, opacity: 1, transform: "translate(-50%, -50%) scale(1.1)" },
          { offset: 0.8, opacity: 1, transform: "translate(-50%, -90%) scale(1)" },
          { offset: 1, opacity: 0, transform: "translate(-50%, -120%) scale(1)" },
        ],
        duration: numberMs,
        delay: hold + gain.at,
        text: `+${gain.amount}`,
        of: `player:${gain.player}`,
      });
    });
  });
  setMarks((list) => [...list, ...(stage ?? []), ...added]);
}
