// Combat between two other players, in a game of 3 or 4 (the owner's choice): it meets in the
// middle of the table, at a size you can read.
//
// Pure, like fights.ts, and a FightPlan like any other: the same clock, slashes, numbers and
// life steps play it. What differs is where: the cards on the table stay and dim, and copies
// of them fight on a stage in the middle. First each blocked attacker with its blockers (up
// to 5 steps: with more, several fights play side by side), then, for each thing attacked,
// everything that gets through hits it once, together. Equal cards stand as one with a count.

import type { Box, Rect } from "../board/layoutTypes";
import { EASE, T } from "../look/lookValues";
import {
  type CombatWave,
  FIGHT_KNOCK_MS,
  FIGHT_LUNGE_MS,
  FIGHT_REAR_MS,
  FIGHTS_FADE_MS,
  FIGHTS_FASTEST,
  FIGHTS_MAX_MS,
  type FightPlan,
  type PlannedFight,
  type Strike,
} from "./fights";
import { paced, type Point } from "./motion";
import { PICTURE_XL } from "../../ui/pictureSizes";

/** They come up, and stand long enough to be read before they strike. */
const MIDDLE_IN_MS = paced(T[250]);
const MIDDLE_READ_MS = T[500]; // not paced: read
/** The numbers stand, then the next step comes. */
const MIDDLE_HOLD_MS = T[600]; // not paced: read
const MIDDLE_OUT_MS = paced(T[200]);
/** With more blocked attackers than this, several fight side by side. */
const MIDDLE_STEPS = 5;

// At 1080 pixels high.
const CARD_W = 230;
const CARD_RATIO = 1.4;
const GAP = 14;
/** Between an attacker and its blockers, before they meet. */
const APART = 140;
/** A player's face and name, over their cards. */
const TAG_H = 54;
const STAGE = { w: 1160, h: 620 };
/** The attacked player's face in the last step. */
export const MIDDLE_FACE = PICTURE_XL;
const FACE_ROOM = 340;

/** A card as the stage needs it. */
interface MiddleCard {
  seat: number;
  /** Cards that read the same share it: one is drawn, with how many they are. */
  same: string;
  /** It leaves the table with this damage. */
  dies: boolean;
}

/** What stands on the stage for one step. */
export interface Staged {
  key: string;
  box: Rect;
  frames: Keyframe[];
  /** An object's card, the face of who is attacked, or a player's name over their cards. */
  what:
    | { card: string; count: number }
    | { face: number }
    | { tag: number; says: "Attacks" | "Blocks" };
}

export interface MiddlePlan extends FightPlan {
  stage: Staged[];
}

export interface MiddleInput {
  wave: CombatWave;
  card: (id: string) => MiddleCard | null;
  /** The drawn card (a pile's lead) an object is drawn as. */
  item: (id: string) => string;
  play: Rect;
  height: number;
  /** The room between two edges when the stack's place must stay free; else the whole table. */
  between?: { left: number; right: number } | undefined;
}

type Hit = CombatWave["hits"][number];
type Fight = NonNullable<CombatWave["fights"]>[number];

const refKey = (r: Fight["defender"]) => ("player" in r ? `player:${r.player}` : r.object);

/** Each row's cards as big as they can stand in [area]. */
export function standing(n: number, area: Rect, most: number): Box[] {
  let best = { w: 0, cols: 1 };
  for (let rows = 1; rows <= n; rows++) {
    const cols = Math.ceil(n / rows);
    const w = Math.min(
      most,
      (area.w - (cols - 1) * GAP) / cols,
      (area.h - (rows - 1) * GAP) / rows / CARD_RATIO,
    );
    if (w > best.w) best = { w, cols };
  }
  const { w, cols } = best;
  const h = w * CARD_RATIO;
  const rows = Math.ceil(n / cols);
  const top = area.y + (area.h - rows * h - (rows - 1) * GAP) / 2;
  return Array.from({ length: n }, (_, i) => {
    const row = Math.floor(i / cols);
    const inRow = Math.min(cols, n - row * cols);
    const left = area.x + (area.w - inRow * w - (inRow - 1) * GAP) / 2;
    return box(left + (i % cols) * (w + GAP), top + row * (h + GAP), w, h);
  });
}

const box = (x: number, y: number, w: number, h: number): Box => ({
  x,
  y,
  w,
  h,
  scale: 1,
  rotation: 0,
  z: 0,
});

/** Null when the wave is no combat step's, or nothing in it was dealt. */
export function planMiddle(input: MiddleInput): MiddlePlan | null {
  const { wave } = input;
  if (!wave.combat || !wave.fights?.length) return null;
  const u = input.height / 1080;
  const hitsBy = (source: string, target: (t: Hit["target"]) => boolean) =>
    wave.hits.filter((h) => h.source === source && target(h.target));
  const at = (id: string) => (t: Hit["target"]) => "object" in t && t.object === id;
  const sum = (hits: readonly Hit[]) => ({
    amount: hits.reduce((n, h) => n + h.amount, 0),
    prevented: hits.reduce((n, h) => n + (h.prevented ?? 0), 0),
    deathtouch: hits.some((h) => h.deathtouch),
  });
  const dealt = (hits: readonly Hit[]) => hits.length > 0;

  // The blocked, each with who blocks it and deals or takes something there.
  const blocked = wave.fights.filter(
    (f) =>
      f.blockers.length > 0 &&
      input.card(f.attacker) &&
      f.blockers.some((b) => dealt(hitsBy(f.attacker, at(b))) || dealt(hitsBy(b, at(f.attacker)))),
  );
  // What gets through (trample's excess too), by what it hits.
  const through = new Map<string, { ref: Fight["defender"]; hits: Hit[]; ids: string[] }>();
  for (const f of wave.fights) {
    if (!input.card(f.attacker)) continue;
    const blockers = new Set(f.blockers);
    for (const h of hitsBy(f.attacker, (t) => "player" in t || !blockers.has(t.object))) {
      const key = refKey(h.target);
      const was = through.get(key) ?? { ref: h.target, hits: [], ids: [] };
      was.hits.push(h);
      if (!was.ids.includes(f.attacker)) was.ids.push(f.attacker);
      through.set(key, was);
    }
  }
  const together = Math.max(1, Math.ceil(blocked.length / MIDDLE_STEPS));
  const steps = Math.ceil(blocked.length / together) + through.size;
  if (steps === 0) return null;

  const one =
    MIDDLE_IN_MS +
    MIDDLE_READ_MS +
    FIGHT_REAR_MS +
    FIGHT_LUNGE_MS +
    FIGHT_KNOCK_MS +
    MIDDLE_HOLD_MS +
    MIDDLE_OUT_MS;
  const speed = Math.max(FIGHTS_FASTEST, Math.min(1, FIGHTS_MAX_MS / (one * steps)));
  const total = one * steps * speed + FIGHTS_FADE_MS * speed;
  const fights: PlannedFight[] = [];
  const stage: Staged[] = [];
  /** Nothing moves on the table itself. */
  const moves = new Map<string, never[]>();
  const fighters = new Map<string, number>();

  /** A step's moments, from the whole's start. */
  const clock = (step: number) => {
    const start = one * step * speed;
    const up = start + MIDDLE_IN_MS * speed;
    const ready = up + MIDDLE_READ_MS * speed;
    const reared = ready + FIGHT_REAR_MS * speed;
    const impact = reared + FIGHT_LUNGE_MS * speed;
    const knocked = impact + FIGHT_KNOCK_MS * speed;
    const end = start + one * speed;
    return { start, up, ready, reared, impact, knocked, out: end - MIDDLE_OUT_MS * speed, end };
  };
  type Clock = ReturnType<typeof clock>;

  /** One thing's frames: it comes up, strikes by [dx], is knocked when hit, and goes. */
  const frames = (c: Clock, move: { dx?: number; hurt?: boolean; dies?: boolean } = {}) => {
    const { dx = 0, hurt = false, dies = false } = move;
    const f = (
      ms: number,
      opacity: number,
      x = 0,
      more: { red?: boolean; easing?: string; s?: number; r?: number } = {},
    ): Keyframe => ({
      offset: Math.min(1, ms / total),
      opacity,
      transform: `translateX(${x}px) rotate(${more.r ?? 0}deg) scale(${more.s ?? 1})`,
      filter: more.red ? "brightness(1.8) sepia(1) hue-rotate(-50deg) saturate(4)" : "none",
      ...(more.easing ? { easing: more.easing } : {}),
    });
    const way = Math.sign(dx);
    return [
      f(0, 0, 0, { s: 0.9 }),
      f(c.start, 0, 0, { s: 0.9, easing: EASE.cubicOut }),
      f(c.up, 1),
      f(c.ready, 1, 0, { easing: EASE.spark }),
      f(c.reared, 1, -dx * 0.35, { easing: EASE.fightLunge }),
      f(c.impact, 1, dx),
      ...(hurt
        ? [
            f(c.impact + (c.knocked - c.impact) * 0.3, 1, dx - way * 12 * u, {
              red: true,
              r: -3 * way,
              easing: EASE.fightHit,
            }),
          ]
        : []),
      f(c.knocked, 1, dx),
      ...(dies ? [f((c.knocked + c.out) / 2, 1, dx), f(c.out, 0, dx, { s: 0.85 })] : [f(c.out, 1)]),
      f(c.end, 0, dies ? dx : 0, dies ? { s: 0.85 } : {}),
      f(total, 0, 0, { s: 0.9 }),
    ].filter((k, i, all) => i === 0 || k["offset"]! > all[i - 1]!["offset"]!);
  };

  const { left, right } = input.between ?? {
    left: input.play.x,
    right: input.play.x + input.play.w,
  };
  const middle = (left + right) / 2;
  const top = (540 - STAGE.h / 2 - 20) * u;
  const wide = Math.min(STAGE.w * u, (right - left) * (input.between ? 1 : 0.9));
  const area: Rect = { x: middle - wide / 2, y: top, w: wide, h: STAGE.h * u };

  const add = (
    c: Clock,
    attacker: string,
    blockers: string[],
    defender: Fight["defender"],
    contact: Point,
    strikes: Strike[],
  ) => {
    const ids = new Set([attacker, ...blockers]);
    fights.push({
      attacker: input.item(attacker),
      blockers: blockers.map(input.item),
      defender,
      start: c.start,
      impact: c.impact,
      // They fall on the table as its light comes back, every one of them.
      shatterAt: total - FIGHTS_FADE_MS * speed,
      end: c.end,
      contact,
      strikes,
      gains: (wave.gains ?? []).flatMap((g) => {
        if (!g.source || !ids.has(g.source) || gained.has(g)) return [];
        gained.add(g);
        return [{ player: g.player, amount: g.amount, at: c.impact }];
      }),
      moves,
    });
    for (const id of ids) fighters.set(input.item(id), fights.length - 1);
  };
  const gained = new Set<object>();

  // 1. Each blocked attacker, with its blockers in front of it.
  blocked.forEach((fight, i) => {
    const c = clock(Math.floor(i / together));
    const nth = i % together;
    const here = Math.min(together, blocked.length - (i - nth));
    const cols = here > 3 ? 2 : 1;
    const rows = Math.ceil(here / cols);
    const cell: Rect = {
      x: area.x + (nth % cols) * (area.w / cols),
      y: area.y + Math.floor(nth / cols) * (area.h / rows),
      w: area.w / cols,
      h: area.h / rows,
    };
    const blockers = fight.blockers.filter((b) => input.card(b));
    // Up to 3 stand side by side; more overlap, like a hand, in the room of 3.
    const n = blockers.length;
    const natural = CARD_W * (1 + Math.min(n, 3)) + APART + GAP * (Math.min(n, 3) - 1);
    const s = Math.min(
      u,
      (cell.w - 2 * GAP * u) / natural,
      (cell.h - GAP * u) / (CARD_W * CARD_RATIO + TAG_H + GAP),
    );
    const w = CARD_W * s;
    const h = w * CARD_RATIO;
    const pitch = n <= 3 ? w + GAP * s : (3 * w + 2 * GAP * s - w) / (n - 1);
    const left = cell.x + (cell.w - natural * s) / 2;
    const y = cell.y + (cell.h - h - (TAG_H + GAP) * s) / 2 + (TAG_H + GAP) * s;
    const first = left + w + APART * s;
    const lunge = (APART / 2 - 2) * s;
    const A = input.card(fight.attacker)!;
    const taken = sum(blockers.flatMap((b) => hitsBy(b, at(fight.attacker))));
    const strikes: Strike[] = [];
    const strike = (id: string, x: number, got: ReturnType<typeof sum>) => {
      if (got.amount > 0 || got.prevented > 0)
        strikes.push({
          target: input.item(id),
          box: box(x, y, w, h),
          amount: got.amount,
          deathtouch: got.deathtouch,
          ...(got.prevented > 0 ? { prevented: got.prevented } : {}),
          at: c.impact,
        });
    };
    strike(fight.attacker, left + lunge, taken);
    const key = `${wave.key}:${i}`;
    const tag = (seat: number, x: number, says: "Attacks" | "Blocks") =>
      stage.push({
        key: `${key}:${says}`,
        box: { x, y: y - (TAG_H + GAP) * s, w: Math.max(w, CARD_W * s), h: TAG_H * s },
        frames: frames(c),
        what: { tag: seat, says },
      });
    tag(A.seat, left, "Attacks");
    const B = input.card(blockers[0] ?? "");
    if (B) tag(B.seat, first, "Blocks");
    stage.push({
      key: `${key}:attacker`,
      box: { x: left, y, w, h },
      frames: frames(c, { dx: lunge, hurt: taken.amount > 0, dies: A.dies }),
      what: { card: fight.attacker, count: 1 },
    });
    blockers.forEach((b, j) => {
      const x = first + j * pitch;
      const got = sum(hitsBy(fight.attacker, at(b)));
      strike(b, x - lunge, got);
      stage.push({
        key: `${key}:${b}`,
        box: { x, y, w, h },
        frames: frames(c, { dx: -lunge, hurt: got.amount > 0, dies: input.card(b)!.dies }),
        what: { card: b, count: 1 },
      });
    });
    add(
      c,
      fight.attacker,
      blockers,
      fight.defender,
      { x: first - (APART * s) / 2, y: y + h / 2 },
      strikes,
    );
  });

  // 2. Everything that gets through, at once, for each player or card it hits.
  let step = Math.ceil(blocked.length / together);
  for (const [target, { ref, hits, ids }] of through) {
    const c = clock(step++);
    const piles = new Map<string, string[]>();
    for (const id of ids) {
      const same = input.card(id)!.same;
      piles.set(same, [...(piles.get(same) ?? []), id]);
    }
    const key = `${wave.key}:${target}`;
    const face = MIDDLE_FACE;
    const rows: Rect = {
      x: area.x,
      y: area.y + (TAG_H + GAP) * u,
      w: area.w - FACE_ROOM * u,
      h: area.h - (TAG_H + GAP) * u,
    };
    const stood = standing(piles.size, rows, CARD_W * u);
    const right = Math.max(...stood.map((b) => b.x + b.w));
    const leftmost = Math.min(...stood.map((b) => b.x));
    const upper = Math.min(...stood.map((b) => b.y));
    const cy = rows.y + rows.h / 2;
    // Its face close to the cards that strike it, the number at its right.
    const fx = right + 110 * u;
    const card = "object" in ref ? input.card(ref.object) : null;
    const size = card
      ? { w: CARD_W * u * 0.8, h: CARD_W * u * 0.8 * CARD_RATIO }
      : { w: face, h: face };
    const hitBox = { x: fx, y: cy - size.h / 2, ...size };
    const got = sum(hits);
    const poison = hits.filter((h) => h.infect && "player" in h.target);
    const plain = sum(hits.filter((h) => !poison.includes(h)));
    const point = { x: fx + face / 2, y: cy };
    const beside = { x: fx + size.w + 90 * u, y: cy };
    const strikes: Strike[] = card
      ? [
          {
            target: input.item((ref as { object: string }).object),
            box: box(hitBox.x, hitBox.y, hitBox.w, hitBox.h),
            amount: got.amount,
            deathtouch: got.deathtouch,
            ...(got.prevented > 0 ? { prevented: got.prevented } : {}),
            at: c.impact,
          },
        ]
      : [
          ...(plain.amount > 0 || plain.prevented > 0
            ? [
                {
                  target,
                  point,
                  numberAt: beside,
                  amount: plain.amount,
                  deathtouch: false,
                  ...(plain.prevented > 0 ? { prevented: plain.prevented } : {}),
                  at: c.impact,
                },
              ]
            : []),
          ...(poison.length > 0
            ? [
                {
                  target,
                  point: { x: beside.x, y: beside.y + 90 * u },
                  amount: sum(poison).amount,
                  deathtouch: false,
                  poison: true,
                  at: c.impact,
                },
              ]
            : []),
        ];
    stage.push({
      key: `${key}:Attacks`,
      box: { x: leftmost, y: upper - (TAG_H + GAP) * u, w: CARD_W * u, h: TAG_H * u },
      frames: frames(c),
      what: { tag: input.card(ids[0]!)!.seat, says: "Attacks" },
    });
    stage.push({
      key: `${key}:hit`,
      box: hitBox,
      frames: frames(c, { hurt: got.amount > 0, dies: card?.dies ?? false }),
      what: card
        ? { card: (ref as { object: string }).object, count: 1 }
        : { face: (ref as { player: number }).player },
    });
    [...piles.values()].forEach((pile, i) =>
      stage.push({
        key: `${key}:${pile[0]!}`,
        box: { x: stood[i]!.x, y: stood[i]!.y, w: stood[i]!.w, h: stood[i]!.h },
        frames: frames(c, { dx: 60 * u }),
        what: { card: pile[0]!, count: pile.length },
      }),
    );
    add(c, ids[0]!, [], ref, { x: fx, y: cy }, strikes);
    for (const id of ids) fighters.set(input.item(id), fights.length - 1);
    if (card) fighters.set(input.item((ref as { object: string }).object), fights.length - 1);
  }

  const last = fights[fights.length - 1]!;
  return {
    key: wave.key,
    firstStrike: wave.combat === "first-strike",
    fights,
    total,
    speed,
    fighters,
    unsourced: (wave.gains ?? []).flatMap((g) =>
      gained.has(g) ? [] : [{ player: g.player, amount: g.amount, at: last.impact }],
    ),
    stage,
  };
}
