// A life total going up or down: the ring, the number, the crack.

import type { Box, Layout, Viewport } from "../board/layoutTypes";
import type { LifeChanges } from "../../match/board";
import type { Dispatch, RefObject, SetStateAction } from "react";
import type { Drawn } from "./drawn";
import type { BoardCard, StackView } from "../board/boardTypes";
import { type FightMark, LIFE_CRACK_MS, LIFE_GLOW_MS, LIFE_MARK_MS, type Tab } from "./ghosts";
import { reducedMotion } from "./reducedMotion";
import { anchors } from "./motion";
import { playerPoint } from "./effects";
import { RESOLVE_MS } from "./boardTimes";
import {
  changeSteps,
  endLifeSteps,
  lifeStillPlaying,
  planChanges,
  startLifeSteps,
} from "./lifeTicks";
import { poisonMark, poisonPoint } from "./poison";
import { O } from "../look/lookValues";

/** One change of life. */
export function playLife({
  result,
  life,
  lifeRound,
  previous,
  ref,
  viewerSeat,
  stack,
  holdLeft,
  lifeClock,
  setMarks,
}: {
  result: Layout;
  life: LifeChanges;
  lifeRound: RefObject<string | null>;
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
  viewerSeat: number;
  stack: readonly StackView[] | undefined;
  holdLeft: () => number;
  lifeClock: RefObject<Animation | null>;
  setMarks: Dispatch<SetStateAction<FightMark[]>>;
}) {
  lifeRound.current = life.key;
  if (!previous.current) return; // a refreshed page replays nothing
  const root = ref.current;
  const changes = life.changes.filter((c) => !c.combat);
  if (changes.length === 0 || reducedMotion() || !root || typeof root.animate !== "function")
    return;
  const g = result.geometry;
  const where = anchors(g);
  const lifeOf = (seat: number) => playerPoint(seat, viewerSeat, where, g.around);
  // A stack object that resolved in this update and targeted a player: its
  // spark is travelling to that shield now.
  const stackNow = new Set((stack ?? []).map((s) => s.id));
  const beamed = new Set<number>();
  for (const { s } of previous.current?.stack ?? []) {
    if (stackNow.has(s.id)) continue;
    for (const t of s.targets) if ("player" in t) beamed.add(t.player);
  }
  const first = changes[0]!;
  const start = Math.max(holdLeft(), beamed.has(first.player) ? RESOLVE_MS : 0);
  const played = planChanges(changes, start);
  const carried = lifeStillPlaying("life");
  const steps = [...carried, ...changeSteps(played)];
  const total =
    Math.max(...steps.map((s) => s.at), ...played.map((p) => p.at + p.span)) + LIFE_MARK_MS;
  lifeClock.current?.cancel();
  const clock = root.animate([{ opacity: 1 }, { opacity: 1 }], {
    duration: total,
    id: "life-clock",
  });
  lifeClock.current = clock;
  startLifeSteps(() => Number(clock.currentTime ?? total), steps, "life");
  clock.onfinish = () => {
    if (lifeClock.current === clock) endLifeSteps("life");
  };
  clock.oncancel = () => {
    if (lifeClock.current === clock) endLifeSteps("life");
  };
  const unit = g.height / 900;
  const added: FightMark[] = [];
  played.forEach(({ change, at }, i) => {
    const p = lifeOf(change.player);
    const key = `${life.key}:${i}:${change.player}`;
    const of = `player:${change.player}`;
    const rise = (lift: number): Keyframe[] => [
      { offset: 0, opacity: 0, transform: "translate(-50%, -50%) translateY(-30%)" },
      { offset: 0.12, opacity: 1 },
      { offset: 0.7, opacity: 1 },
      {
        offset: 1,
        opacity: 0,
        transform: `translate(-50%, -50%) translateY(-${lift}%)`,
      },
    ];
    if (change.kind === "poison") {
      added.push(
        poisonMark(
          `${key}:poison`,
          poisonPoint(root, change.player, p),
          change.amount,
          g,
          LIFE_MARK_MS,
          at,
          of,
        ),
      );
      return;
    }
    if (change.kind === "gain") {
      added.push({
        key: `${key}:glow`,
        kind: "glow",
        style: {
          left: p.x - 40 * unit,
          top: p.y - 40 * unit,
          width: 80 * unit,
          height: 80 * unit,
        },
        frames: [
          { offset: 0, opacity: 0 },
          { offset: 0.2, opacity: O[90] },
          { offset: 1, opacity: 0 },
        ],
        duration: LIFE_GLOW_MS,
        delay: at,
        of,
      });
    } else {
      // Damage and loss: one look. The crack, over the shield.
      added.push({
        key: `${key}:crack`,
        kind: "crack",
        style: {
          left: p.x - 23 * unit,
          top: p.y - 27 * unit,
          width: 46 * unit,
          height: 54 * unit,
        },
        frames: [
          { offset: 0, opacity: 0 },
          { offset: 0.15, opacity: 1 },
          { offset: 1, opacity: 0 },
        ],
        duration: LIFE_CRACK_MS,
        delay: at,
        of,
      });
    }
    // The amount rises off the shield, to its left (the canvas's).
    added.push({
      key: `${key}:number`,
      kind: change.kind === "gain" ? "gain" : "number",
      style: { left: p.x - 52 * unit, top: p.y - 4 * unit, fontSize: 34 * unit },
      frames: rise(130),
      duration: LIFE_MARK_MS,
      delay: at,
      text: `${change.kind === "gain" ? "+" : "−"}${change.amount}`,
      of,
    });
  });
  setMarks((list) => [...list, ...added]);
}
