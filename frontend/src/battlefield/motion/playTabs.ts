// Cards tucked under another: arriving, moving to another holder, leaving.

import type { Ghost, Tab } from "./ghosts";
import { boxAt, MOVE_MS, type Point, TETHER_MS } from "./motion";
import type { Box } from "../board/layoutTypes";
import type { TileMove } from "../board/boardData";
import type { Drawn } from "./drawn";
import { boxOn, TOKEN_MS } from "../board/piles";
import { SHOW_MS } from "./graves";
import type { TableUpdate } from "./tableUpdate";

/** Cards that joined one already on the table. */
export function playNewTabs(
  update: TableUpdate,
  {
    tokenIndex,
    madeAt,
    glowOriginal,
    joins,
    copySource,
    sparkAt,
    spreadOf,
    spark,
    landAt,
    fromTheirHand,
    leftBack,
    hold,
    backGhost,
    riseOf,
    ghostAt,
    risen,
  }: {
    tokenIndex: Map<string, number>;
    madeAt: (i: number) => number;
    glowOriginal: (id: string, delay: number) => void;
    joins: Ghost[];
    copySource: (id: string) => Point | null;
    sparkAt: Point;
    spreadOf: (id: string) => { x: number; y: number };
    spark: (id: string, delay: number) => void;
    landAt: Map<string, number>;
    fromTheirHand: (id: string) => boolean;
    leftBack: { box: Box; origin: { x: number; y: number } } | undefined;
    hold: number;
    backGhost: (id: string, to: Box, toOrigin: Point) => Ghost;
    riseOf: Map<string, { start: number; move: TileMove }>;
    ghostAt: (
      look: Drawn,
      id: string,
      at: { box: Box; origin: Point },
      frames: Keyframe[],
      duration: number,
      delay: number,
      extra?: Partial<Ghost>,
    ) => Ghost;
    risen: (
      r: { start: number; move: TileMove },
      box: Box,
      origin: Point,
      half: "after" | null,
    ) => Keyframe[];
  },
) {
  const { result, drawn, now, before, flyingOnto, byId, where, arrivals, g } = update;

  // (A · Glide onto the pile) a card joining a pile it was
  // not drawn in before has no element of its own: only the count
  // changed. Each comes as its own card, from where it came from, and
  // lands on the pile. (One drawn before -- your hand card -- leaves as
  // a ghost into the pile, below; your cast card's flight lands on it.)
  for (const slot of result.slots) {
    const lead = slot.ids[0]!;
    const look = drawn.get(lead);
    const at = now.get(lead);
    if (!look?.table || !at) continue;
    slot.ids.forEach((id, n) => {
      if (n === 0 || before.at.has(id) || before.cards.has(id) || id === flyingOnto) return;
      const nth = tokenIndex.get(id);
      if (nth !== undefined) {
        const delay = madeAt(nth);
        if (byId.get(id)?.copy) glowOriginal(id, delay);
        joins.push({
          ...look,
          id,
          box: boxOn(copySource(id) ?? sparkAt, at.box),
          origin: at.origin,
          to: at.box,
          toOrigin: at.origin,
          fade: false,
          delay,
          token: true,
          spread: spreadOf(id),
        });
        spark(id, delay);
        landAt.set(id, delay + TOKEN_MS);
        return;
      }
      if (fromTheirHand(id)) {
        joins.push({
          ...look,
          id,
          box: leftBack!.box,
          origin: leftBack!.origin,
          to: at.box,
          toOrigin: at.origin,
          fade: false,
          delay: hold,
          turn: "face",
        });
        joins.push(backGhost(id, at.box, at.origin));
        landAt.set(id, hold + MOVE_MS);
        return;
      }
      // Out of a graveyard or exile, risen and shown first.
      const rise = riseOf.get(id);
      if (rise) {
        joins.push(
          ghostAt(look, id, at, risen(rise, at.box, at.origin, null), SHOW_MS, rise.start),
        );
        landAt.set(id, rise.start + SHOW_MS);
        return;
      }
      const fromStack = before.stack.find((e) => e.s.card === id);
      joins.push({
        ...look,
        id,
        box: fromStack ? fromStack.box : boxAt(where[arrivals?.get(id) ?? "stack"], g),
        origin: at.origin,
        to: at.box,
        toOrigin: at.origin,
        fade: false,
        delay: hold,
        faint: !fromStack,
      });
      landAt.set(id, hold + MOVE_MS);
    });
  }
}

/** Cards that were tucked under another and are not now. */
export function playLeavingTabs(
  update: TableUpdate,
  { leaving, hold }: { leaving: Ghost[]; hold: number },
) {
  const {
    before,
    tabs,
    chains,
    centre,
    arriving,
    now,
    survive,
    departures,
    where,
    g,
    moments,
    struckLeft,
  } = update;

  // A tab that moved to another host (Equipment re-equipped) is
  // chained across; one whose card left the table (an Aura with its
  // creature) goes as any permanent leaving does, from its tab.
  const umbrasGoing: { id: string; was: Tab; host: string }[] = [];
  for (const [id, was] of before.tabs) {
    const nowTab = tabs.get(id);
    if (nowTab && nowTab.host !== was.host) {
      chains.push({
        key: `chain:${id}:${performance.now()}`,
        from: centre(was.box),
        to: centre(nowTab.box),
      });
      arriving.push(id);
      leaving.push({
        ...was.drawn,
        id,
        box: was.box,
        origin: { x: 0.5, y: 0.5 },
        to: nowTab.box,
        toOrigin: { x: 0.5, y: 0.5 },
        fade: false,
        delay: TETHER_MS,
        chained: true,
      });
      continue;
    }
    if (nowTab || now.has(id)) continue;
    // An umbra destroyed instead of its creature:
    // its tab unfolds into a shield over the creature, which the blow
    // shatters (below, once the wipe's flash is known).
    const saved = survive?.umbras?.get(id);
    if (saved && now.has(saved)) {
      umbrasGoing.push({ id, was, host: saved });
      continue;
    }
    const dest = departures?.get(id) ?? `${was.drawn.side}:graveyard`;
    leaving.push({
      ...was.drawn,
      id,
      box: was.box,
      origin: { x: 0.5, y: 0.5 },
      to: boxAt(where[dest], g),
      toOrigin: { x: 0.5, y: 0.5 },
      fade: true,
      // With the creature it is on: after the fights still playing.
      delay: Math.max(hold, struckLeft(was.host)),
      fate: dest.endsWith(":graveyard")
        ? moments?.spent.has(id)
          ? "spent"
          : "defeated"
        : dest.endsWith(":exile")
          ? "exiled"
          : undefined,
    });
  }
  return { umbrasGoing };
}
