// What every movement of one new board reads: the board before, the one now, and
// the table's own memory of what is drawn. Board.tsx fills it once a board.

import type { aliveTimes } from "./alive";
import type { Item } from "../board/tableCard";
import type { Box, Geometry, Layout, Viewport } from "../board/layoutTypes";
import type { Drawn } from "./drawn";
import type { BoardCard, Merge, Return, StackView } from "../board/boardTypes";
import type { FightMark, Fusion, Ghost, ReturnMark, Tab } from "./ghosts";
import type { AnchorId, Placed, Point } from "./motion";
import type { Dispatch, RefObject, SetStateAction } from "react";
import type { FanBefore } from "./playFans";
import type { Moments, Opening, Survive } from "../board/boardData";
import type { SizeChanges } from "./sizeTicks";
import type { HeldMemory } from "../board/copies";
import type { TileChange } from "./graves";

export interface TableUpdate {
  items: Item[];
  before: {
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
  };
  returns: ReadonlyMap<string, Return> | undefined;
  struckLeft: (id: string) => number;
  battlefield: readonly BoardCard[];
  arrivals: ReadonlyMap<string, AnchorId> | undefined;
  now: Map<string, { box: Box; origin: { x: number; y: number } }>;
  handLeft: number | null;
  g: Geometry;
  freed: RefObject<Set<string>>;
  ref: RefObject<HTMLDivElement | null>;
  fanWas: RefObject<FanBefore>;
  where: Record<AnchorId, Point>;
  markReturn: (id: string, ret: Return, delay: number, ms?: number) => void;
  stack: readonly StackView[] | undefined;
  byId: Map<string, BoardCard>;
  elements: RefObject<Map<string, HTMLDivElement>>;
  returning: ReturnMark[];
  flyingOnto: string | null;
  pace: (id: string) => { delay: number; duration: number };
  viewerSeat: number;
  artUrl: (art: string) => string;
  drawn: Map<string, Drawn>;
  result: Layout;
  survive: Survive | null;
  playedFlickers: RefObject<string | null>;
  merges: ReadonlyMap<string, Merge> | undefined;
  playedMerges: RefObject<ReadonlyMap<string, Merge> | undefined>;
  pointed: string | null;
  setGhosts: Dispatch<SetStateAction<Ghost[]>>;
  setFusions: Dispatch<SetStateAction<Fusion[]>>;
  timers: RefObject<number[]>;
  setTethers: Dispatch<SetStateAction<{ key: string; from: Point; to: Point }[]>>;
  sizes0078: SizeChanges | null | undefined;
  leftFrom: RefObject<Map<string, Placed>>;
  castCoverRef: RefObject<number | null>;
  castCoverSeenRef: RefObject<number | undefined>;
  castCoverManyRef: RefObject<number | undefined>;
  departures: ReadonlyMap<string, AnchorId> | undefined;
  moments: Moments | null;
  fightEnds: RefObject<Map<string, number>>;
  fightClock: RefObject<Animation | null>;
  castingId: string | null;
  fightGhosts: RefObject<
    Map<string, { frames: Keyframe[]; duration: number; delay: number; shatterAt: number }>
  >;
  tabs: Map<string, Tab>;
  chains: { key: string; from: Point; to: Point }[];
  centre: (box: Box) => { x: number; y: number };
  arriving: string[];
  setSweep: Dispatch<SetStateAction<number | null>>;
  setMarks: Dispatch<SetStateAction<FightMark[]>>;
  countered: ReadonlySet<string> | undefined;
  leftBy: ReadonlyMap<string, string> | undefined;
  fizzled: ReadonlySet<string> | undefined;
  heldMemory: RefObject<HeldMemory>;
  positions: Map<string, { box: Box; origin: { x: number; y: number }; item: string }>;
  breaking: RefObject<Set<string>>;
  releaseHeld: (card: string) => void;
  opening: Opening | null;
  playedOpening: RefObject<string | null>;
  openingDelay: number;
  tileRuns: RefObject<Map<string, { run: Animation; changes: readonly TileChange[]; end: number }>>;
  living: {
    id: string;
    item: string;
    up: boolean;
    from: Point[];
    times: ReturnType<typeof aliveTimes>;
    pt: string;
  }[];
  aliveSeen: RefObject<unknown>;
  shuffledKey: RefObject<string | null>;
  tagged: Set<string>;
}
