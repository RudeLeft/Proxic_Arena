// Spec 0086 (owner 2026-11-13, canvas gaps-players-1113), redrawn as rows by
// spec 0250 (PlateRows.tsx) -- the pictures of a player's marks: what they
// count (energy, experience, rad, tickets, the Ring, the city's blessing), the
// crown and the initiative, and the dungeon's small map, whose gold marker
// steps to the next room as the map lifts toward the table and settles.
//
// Everything moving is a Web Animation on the element, so a click hurries
// it (A-00); with reduce motion nothing moves, it simply changes.

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { CommandWords } from "../match";
import { paced, hurry } from "./motion";
import { PopOut } from "./PopOut";
import { COLOUR } from "./colours";
import { EASE, T } from "./lookValues";
import { reducedMotion } from "./reducedMotion";

/** A click or a key hurries [ref]'s movements to their end, as the board does (A-00). */
export function useHurry(ref: { current: Element | null }, active: boolean) {
  useEffect(() => {
    const el = ref.current;
    if (!el || !active) return undefined;
    const now = () => hurry(el);
    document.addEventListener("pointerdown", now, true);
    document.addEventListener("keydown", now, true);
    return () => {
      document.removeEventListener("pointerdown", now, true);
      document.removeEventListener("keydown", now, true);
    };
  }, [ref, active]);
}

// --- the counts -------------------------------------------------------------------------

/** One count's look: its picture (on a 24 x 24 box, centred), and its +N pill's colours. */
export interface CountLook {
  col: string;
  face: string;
  pic: ReactNode;
}

/** The canvas's pictures and colours (spec 0038's dots, now pictures). */
export const COUNT_LOOK: Record<string, CountLook> = {
  energy: {
    col: COLOUR.gold80c,
    face: COLOUR.sand10,
    pic: <path d="M2.5 -11 L-6 1.5 L-0.5 1.5 L-2.5 11 L6 -2 L0.5 -2 Z" />,
  },
  experience: {
    col: COLOUR.blue72,
    face: COLOUR.slate7b,
    pic: <path d="M0 -11 L3 -3 L11 0 L3 3 L0 11 L-3 3 L-11 0 L-3 -3Z" />,
  },
  rad: {
    col: COLOUR.green83b,
    face: COLOUR.moss8,
    pic: (
      <>
        <circle r="2.2" />
        <path d="M0 -3.5 L-4.3 -10.5 A11 11 0 0 1 4.3 -10.5 Z" />
        <path d="M0 -3.5 L-4.3 -10.5 A11 11 0 0 1 4.3 -10.5 Z" transform="rotate(120)" />
        <path d="M0 -3.5 L-4.3 -10.5 A11 11 0 0 1 4.3 -10.5 Z" transform="rotate(240)" />
      </>
    ),
  },
  ticket: {
    col: COLOUR.orange67,
    face: COLOUR.gold6,
    pic: (
      <path d="M-10 -6 H10 V-2.4 A2.4 2.4 0 0 0 10 2.4 V6 H-10 V2.4 A2.4 2.4 0 0 0 -10 -2.4 Z M-3 -6 V6" />
    ),
  },
  // Amendment 1 -- the Ring's temptations: a gold ring.
  ring: {
    col: COLOUR.gold83,
    face: COLOUR.gold6,
    pic: (
      <path
        fillRule="evenodd"
        d="M0 -9 A9 9 0 1 1 0 9 A9 9 0 1 1 0 -9 Z M0 -5.6 A5.6 5.6 0 1 0 0 5.6 A5.6 5.6 0 1 0 0 -5.6 Z"
      />
    ),
  },
  // Amendment 1 -- the city's blessing: a gold city.
  blessing: {
    col: COLOUR.gold83,
    face: COLOUR.gold6,
    pic: (
      <path d="M-10 9 V-1 L-7 -4 L-4 -1 V-6 L0 -10 L4 -6 V-1 L7 -4 L10 -1 V9 Z M-1.6 9 V4 A1.6 1.6 0 0 1 1.6 4 V9 Z" />
    ),
  },
  other: {
    col: COLOUR.slate66,
    face: COLOUR.slate7,
    pic: <circle r="5" />,
  },
};

/** A counter's name as the game sends it ("ENERGY", "TICKET"), to its mark: one of its own, else "other". */
export function countKind(name: string): string {
  const n = name.toLowerCase();
  if (n === "tickets") return "ticket";
  return ["poison", "rad", "energy", "experience", "ticket"].includes(n) ? n : "other";
}

/** Spec 0077's pace: a point every 90 ms, never more than 0.9 s for the whole change. */
export const COUNT_POINT_MS = T[90]; // not paced: a wait (spec 0106)
export const COUNT_CHANGE_MAX_MS = 900; // not paced: a limit (spec 0106)
/** The +N/-N pill's rise (the canvas's 1.1 s). */
export const COUNT_PILL_MS = T[1100]; // not paced: a wait (spec 0106)
/** The ms between two points of a change of [amount]. */
export function countStepMs(amount: number): number {
  const a = Math.abs(amount);
  return a <= 1 ? 0 : Math.min(COUNT_POINT_MS, COUNT_CHANGE_MAX_MS / a);
}

/** The number shown [t] ms into a change from [from] to [to], point by point. */
export function steppedCount(from: number, to: number, t: number): number {
  const d = to - from;
  if (d === 0) return to;
  const step = countStepMs(d);
  const done = step === 0 ? Math.abs(d) : Math.min(Math.abs(d), Math.floor(t / step) + 1);
  return from + Math.sign(d) * done;
}

/** The pill rising off a number (in by 12 %, out after 70 %); down off the other player's. */
export function pillFrames(down: boolean): Keyframe[] {
  const y = (px: number) => `translate(-50%, calc(-50% + ${down ? px : -px}px))`;
  return [
    { offset: 0, opacity: 0, transform: `${y(14)} scale(0.7)` },
    { offset: 0.12, opacity: 1, transform: `${y(20)} scale(1)` },
    { offset: 0.7, opacity: 1, transform: `${y(38)} scale(1)` },
    { offset: 1, opacity: 0, transform: `${y(44)} scale(1)` },
  ];
}

/** A count's picture, as an SVG of its own (its pill, a sticker's tickets). */
export function CountPicture({ kind, className }: { kind: string; className?: string }) {
  const look = COUNT_LOOK[kind] ?? COUNT_LOOK["other"]!;
  return (
    <svg viewBox="-12 -12 24 24" className={className} aria-hidden="true">
      <g fill={look.col}>{look.pic}</g>
    </svg>
  );
}

// --- the dungeon's map --------------------------------------------------------------------

type Room = NonNullable<CommandWords["rooms"]>[number];

/** The map's box, its rooms as dots by level and the paths between them, in a cut-corner card. */
export const MAP_W = 66;
export const MAP_H = 30;
const CARD_H = 38;
const CARD_TOP = (CARD_H - MAP_H) / 2;
export interface MapLayout {
  rooms: { name: string; x: number; y: number; here: boolean }[];
  paths: [number, number][];
}

/**
 * Where each room sits on the little map: the first room (the one no room
 * leads to) at the left, every other a level further than the furthest room
 * leading to it, the rooms of a level spread top to bottom. From the game's
 * own rooms and where each leads -- nothing about any one dungeon here.
 */
export function mapLayout(rooms: readonly Room[]): MapLayout {
  const index = new Map(rooms.map((r, i) => [r.name, i] as const));
  const into = new Set(rooms.flatMap((r) => r.next));
  const level: number[] = rooms.map((r) => (into.has(r.name) ? -1 : 0));
  if (!level.includes(0) && level.length > 0) level[0] = 0;
  for (let pass = 0; pass < rooms.length; pass++)
    rooms.forEach((r, i) => {
      if (level[i]! < 0) return;
      for (const n of r.next) {
        const j = index.get(n);
        if (j !== undefined && level[j]! < level[i]! + 1) level[j] = level[i]! + 1;
      }
    });
  rooms.forEach((_, i) => {
    if (level[i]! < 0) level[i] = 0;
  });
  const deepest = Math.max(1, ...level);
  const byLevel = new Map<number, number[]>();
  level.forEach((l, i) => byLevel.set(l, [...(byLevel.get(l) ?? []), i]));
  const out: MapLayout["rooms"] = rooms.map((r) => ({ name: r.name, x: 0, y: 0, here: r.here }));
  for (const [l, members] of byLevel) {
    const gap = members.length > 1 ? Math.min(10, 20 / (members.length - 1)) : 0;
    members.forEach((i, k) => {
      out[i] = {
        ...out[i]!,
        x: 7 + (l / deepest) * (MAP_W - 14),
        y: MAP_H / 2 + (k - (members.length - 1) / 2) * gap,
      };
    });
  }
  const paths: [number, number][] = [];
  rooms.forEach((r, i) => {
    for (const n of r.next) {
      const j = index.get(n);
      if (j !== undefined) paths.push([i, j]);
    }
  });
  return { rooms: out, paths };
}

/** The venture (the canvas): the map lifts toward the table, the marker steps, it settles. */
export const MAP_LIFT_MS = paced(T[1600]);
export const MAP_STEP_AT = paced(T[400]);
export const MAP_STEP_MS = paced(T[450]);
/** How far it lifts, in the rail's units, and how big it grows (the canvas's 150 left, 1 + 1.6). */
export const MAP_LIFT_X = -150;
export const MAP_LIFT_Y = 50;
export const MAP_LIFT_SCALE = 2.6;

export function mapLiftFrames(down: boolean): Keyframe[] {
  const up = `translate(${MAP_LIFT_X}px, ${down ? MAP_LIFT_Y : -MAP_LIFT_Y}px) scale(${MAP_LIFT_SCALE})`;
  return [
    { offset: 0, transform: "none" },
    { offset: 0.19, transform: up },
    { offset: 0.81, transform: up },
    { offset: 1, transform: "none" },
  ];
}

const pct = (v: number, of: number) => `${(v / of) * 100}%`;

/** The map of a dungeon nobody is in now (the ones completed), and of the report window's: every room lit. */
const FINISHED: MapLayout = {
  rooms: [
    [7, 15],
    [20, 9],
    [20, 21],
    [33, 15],
    [46, 9],
    [46, 21],
    [59, 15],
  ].map(([x, y], i) => ({ name: String(i), x: x!, y: y!, here: true })),
  paths: [
    [0, 1],
    [0, 2],
    [1, 3],
    [2, 3],
    [3, 4],
    [3, 5],
    [4, 6],
    [5, 6],
  ],
};

function MapDrawing({ plan }: { plan: MapLayout }) {
  return (
    <>
      {plan.paths.map(([i, j]) => (
        <line
          key={`${i}-${j}`}
          x1={plan.rooms[i]!.x}
          y1={plan.rooms[i]!.y}
          x2={plan.rooms[j]!.x}
          y2={plan.rooms[j]!.y}
          className="gs-map-path"
        />
      ))}
      {plan.rooms.map((r) => (
        <circle
          key={r.name}
          cx={r.x}
          cy={r.y}
          r={2.6}
          className={`gs-map-room${r.here ? " gs-map-here" : ""}`}
        />
      ))}
    </>
  );
}

/**
 * Spec 0086 (8) -- the dungeon's tile: a small map card, its rooms as dots by
 * level, the venture marker gold. When the marker's room changes, the map lifts
 * toward the table, the marker steps along to the new room and the map settles
 * back. [rooms] empty: the ones completed, every room lit.
 */
export function DungeonMap({
  rooms,
  side,
}: {
  rooms: readonly Room[];
  side: "opponent" | "viewer";
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const plan = rooms.length > 0 ? mapLayout(rooms) : FINISHED;
  const here = rooms.findIndex((r) => r.here);
  const was = useRef(here);
  const [stepping, setStepping] = useState(false);
  // Spec 0170 (Standard 1, move 2) -- while it steps, the map is drawn in the
  // pop-out layer (PopOut.tsx) over the cards and the stack, where a span of
  // its size holds its place in the row. The step's animations start once it
  // is there (the move re-mounts it).
  const [hold, setHold] = useState<HTMLElement | null>(null);
  const step = useRef<{ from: number } | null>(null);
  useLayoutEffect(() => {
    const from = was.current;
    was.current = here;
    const el = ref.current;
    if (from === here || here < 0 || !el || typeof el.animate !== "function" || reducedMotion())
      return;
    step.current = { from };
    setStepping(true);
  }, [here]);
  useLayoutEffect(() => {
    const el = ref.current;
    const pending = step.current;
    // Back once its holder is measured (PopOut draws nothing before): until then, wait.
    if (!stepping || !pending || !el) return;
    step.current = null;
    const { from } = pending;
    const lift = el.animate(mapLiftFrames(side === "opponent"), {
      duration: MAP_LIFT_MS,
      easing: EASE.spark,
    });
    const done = () => setStepping(false);
    lift.onfinish = done;
    lift.oncancel = done;
    const a = plan.rooms[from >= 0 ? from : here]!;
    const b = plan.rooms[here]!;
    el.querySelector(".gs-map-marker")?.animate(
      [
        { offset: 0, left: pct(a.x, MAP_W), top: pct(a.y + CARD_TOP, CARD_H) },
        {
          offset: 0.5,
          left: pct((a.x + b.x) / 2, MAP_W),
          top: pct((a.y + b.y) / 2 + CARD_TOP - 4, CARD_H),
        },
        { offset: 1, left: pct(b.x, MAP_W), top: pct(b.y + CARD_TOP, CARD_H) },
      ],
      {
        duration: MAP_STEP_MS,
        delay: MAP_STEP_AT,
        easing: EASE.cubicInOut,
        fill: "backwards",
      },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per step
  }, [stepping, hold]);
  useHurry(ref, stepping);
  const at = here >= 0 ? plan.rooms[here] : undefined;
  const map = (
    <span ref={ref} className="gs-map" data-room={at?.name}>
      <svg viewBox={`0 0 ${MAP_W} ${CARD_H}`} aria-hidden="true">
        <path d="M9 1.5H57L64.5 9V29L57 36.5H9L1.5 29V9Z" className="gs-map-frame" />
        <g transform={`translate(0 ${CARD_TOP})`}>
          <MapDrawing plan={plan} />
        </g>
      </svg>
      {at && (
        <span
          className="gs-map-marker"
          style={{ left: pct(at.x, MAP_W), top: pct(at.y + CARD_TOP, CARD_H) }}
        />
      )}
    </span>
  );
  if (!stepping) return map;
  return (
    <>
      <span ref={setHold} className="gs-map" />
      <PopOut anchor={hold} corner="top-left">
        {map}
      </PopOut>
    </>
  );
}

/** Spec 0086 (8) -- a completed dungeon's picture in the report window: a map, every room lit. */
export function DungeonPicture() {
  return (
    <svg viewBox={`0 0 ${MAP_W} ${MAP_H}`} aria-hidden="true" className="gs-map-picture">
      <rect x="0.5" y="0.5" width={MAP_W - 1} height={MAP_H - 1} rx="3" className="gs-map-card" />
      <MapDrawing plan={FINISHED} />
    </svg>
  );
}

// --- the crown and the initiative -------------------------------------------

export const CROWN = (
  <svg viewBox="0 0 28 22" aria-hidden="true">
    <path
      d="M2 18 L3.5 6 L9 11 L14 3 L19 11 L24.5 6 L26 18 Z"
      fill={COLOUR.gold83}
      stroke={COLOUR.gold28}
      strokeWidth="1"
    />
    <path d="M5 15 L23 15" stroke={COLOUR.gold96b} strokeWidth="0.8" opacity="0.7" />
    <rect
      x="2"
      y="17"
      width="24"
      height="4"
      rx="1"
      fill={COLOUR.gold66c}
      stroke={COLOUR.gold28}
      strokeWidth="0.8"
    />
    <circle cx="14" cy="12.5" r="2" fill={COLOUR.red46b} />
    <circle cx="3.5" cy="6" r="1.4" fill={COLOUR.gold96b} />
    <circle cx="14" cy="3" r="1.4" fill={COLOUR.gold96b} />
    <circle cx="24.5" cy="6" r="1.4" fill={COLOUR.gold96b} />
  </svg>
);

export const INITIATIVE = (
  <svg viewBox="0 0 24 28" aria-hidden="true">
    <path
      d="M12 1 L23 5 V14 C23 21 18 25 12 27 C6 25 1 21 1 14 V5 Z"
      fill={COLOUR.mauve16}
      stroke={COLOUR.gold77b}
      strokeWidth="1.6"
    />
    <path
      d="M8 22 V13 A4 4 0 0 1 16 13 V22 Z"
      fill={COLOUR.slate4}
      stroke={COLOUR.violet72}
      strokeWidth="1.2"
    />
  </svg>
);
