// What this board moves between the piles: discards, mills, cards out of a grave.

import type { TileMove, TileZone } from "../board/boardData";
import type { Side } from "../board/sizes";
import {
  DISCARD_BEAT_MS,
  DISCARD_MS,
  discardFrames,
  MILL_BEAT_MS,
  MILL_MS,
  MILL_SCALE,
  MILL_SHOWN,
  millFrames,
  millOut,
  type Pose,
  poseOf,
  SHOW_BEAT_MS,
  SHOW_HOLD_MS,
  SHOW_MS,
  SHOW_RISE_MS,
  showAt,
  showFrames,
  type ShowTo,
  SWEPT_MS,
  sweptAt,
  sweptFrames,
  type TileChange,
} from "./graves";
import type { Ghost } from "./ghosts";
import type { Drawn } from "./drawn";
import type { Box } from "../board/layoutTypes";
import type { Point } from "./motion";
import type { TableUpdate } from "./tableUpdate";
import type { Item } from "../board/tableCard";
import { FREED_WAIT_MS, TILE_GLOW_LEAD_MS, TILE_GLOW_MS, tileGlowFrames } from "./markMotion";
import { LEVEL } from "../look/layers";

/** Discards leave the hand one after another. */
export function playDiscards(
  update: TableUpdate,
  {
    tm,
    backsBefore,
    backsNow,
    closeTime,
    gap,
    tileAt,
    graveGhosts,
    ghostAt,
    backLook,
    tick,
    faceLook,
  }: {
    tm: readonly TileMove[];
    backsBefore: string[];
    backsNow: number;
    closeTime: number;
    gap: number | null;
    tileAt: (side: Side, zone: string) => Pose;
    graveGhosts: Ghost[];
    ghostAt: (
      look: Drawn,
      id: string,
      at: { box: Box; origin: Point },
      frames: Keyframe[],
      duration: number,
      delay: number,
      extra?: Partial<Ghost>,
    ) => Ghost;
    backLook: Drawn;
    tick: (tile: string, at: number, by: number) => Map<string, TileChange[]>;
    faceLook: (m: TileMove) => Drawn;
  },
) {
  const { before, g } = update;

  // A · Lift and drop: discarded, one after another. Spec 0081 -- a card
  // exiled straight from a hand (Force of Will's cost, Karn) lifts and
  // drops the same way, into its owner's exile pile.
  const discards = tm.filter(
    (m) => m.from.zone === "hand" && (m.to.zone === "graveyard" || m.to.zone === "exile"),
  );
  /** Your hand's cards (and theirs shown to you) leaving for a graveyard: their order. */
  const discardOrder = new Map<string, number>();
  discards.forEach((m, i) => discardOrder.set(m.card, i));
  // Their hidden cards: which back is which is never known -- they leave
  // the middle of the fan (spec 0072), the fan closing on the gap.
  const hiddenDiscards = discards.filter(
    (m) => m.from.side === "opponent" && !before.drawn.has(m.card),
  );
  const lostBacks = backsBefore.length - backsNow;
  /** Each hand that lost cards to a graveyard closes when they lift. */
  const closeAt = new Map<Side, number>();
  for (const m of discards) closeAt.set(m.from.side, closeTime);
  const discardGap =
    gap === null && hiddenDiscards.length > 0 && lostBacks === hiddenDiscards.length
      ? Math.floor((backsBefore.length - 1) / 2) - Math.floor((hiddenDiscards.length - 1) / 2)
      : null;
  if (discardGap !== null) {
    const seat = backsBefore[0]!.split(":")[1];
    hiddenDiscards.forEach((m, j) => {
      const at = before.at.get(`hidden-hand:${seat}:${discardGap + j}`);
      if (!at) return;
      const delay = closeTime + (discardOrder.get(m.card) ?? j) * DISCARD_BEAT_MS;
      const from = poseOf(at.box, at.origin);
      const pile = m.to.zone as TileZone;
      const to = tileAt(m.to.side, pile);
      const frames = (half?: "before" | "after") =>
        discardFrames(from, to, g.cardW, g.cardH, at.origin, true, half);
      // Spec 0081 -- exiled face down: a back the whole way, never turned.
      if (m.face.faceDown && !m.face.known) {
        graveGhosts.push(
          ghostAt(backLook, m.card, at, frames(), DISCARD_MS, delay, {
            turn: "back",
            waits: false,
          }),
        );
        tick(`${m.to.side}:${pile}`, delay + DISCARD_MS, 1);
        return;
      }
      graveGhosts.push(
        // Held in the fan until each lifts (no gap in it before then).
        ghostAt(backLook, m.card, at, frames("before"), DISCARD_MS, delay, {
          turn: "back",
          waits: false,
        }),
        ghostAt(faceLook(m), m.card, at, frames("after"), DISCARD_MS, delay, {
          fade: true,
          waits: false,
        }),
      );
      tick(`${m.to.side}:${pile}`, delay + DISCARD_MS, 1);
    });
  }
  return { discards, discardOrder, hiddenDiscards, closeAt, discardGap };
}

/** Cards seen going into a graveyard or exile. */
export function playIntoPiles(
  update: TableUpdate,
  {
    tm,
    tileAt,
    tileBox,
    closeTime,
    centred,
    graveGhosts,
    ghostAt,
    backLook,
    faceLook,
    tick,
  }: {
    tm: readonly TileMove[];
    tileAt: (side: Side, zone: string) => Pose;
    tileBox: (side: Side, zone: string) => { box: Box; origin: { x: number; y: number } };
    closeTime: number;
    centred: { x: number; y: number };
    graveGhosts: Ghost[];
    ghostAt: (
      look: Drawn,
      id: string,
      at: { box: Box; origin: Point },
      frames: Keyframe[],
      duration: number,
      delay: number,
      extra?: Partial<Ghost>,
    ) => Ghost;
    backLook: Drawn;
    faceLook: (m: TileMove) => Drawn;
    tick: (tile: string, at: number, by: number) => Map<string, TileChange[]>;
  },
) {
  const { g } = update;

  // C · Stream: milled, one after another; past ten, the rest as one bundle.
  // Spec 0081 -- cards exiled straight from a library (cascade, Karn)
  // stream the same way, to the exile pile.
  for (const side of ["viewer", "opponent"] as const) {
    for (const pileZone of ["graveyard", "exile"] as const) {
      const milled = tm.filter(
        (m) => m.from.zone === "library" && m.to.zone === pileZone && m.to.side === side,
      );
      if (milled.length === 0) continue;
      const library = tileAt(side, "library");
      const graveyard = tileAt(side, pileZone);
      const lib = tileBox(side, "library");
      const shown = milled.slice(0, MILL_SHOWN);
      const rest = milled.slice(MILL_SHOWN);
      const one = (m: TileMove, i: number, n: number, top: boolean) => {
        const o = millOut(i, g.rail.x, g.height, side === "opponent");
        const out: Pose = { ...o, r: 0, s: MILL_SCALE, o: 1 };
        const delay = closeTime + i * MILL_BEAT_MS;
        const frames = (half: "before" | "after" | null) =>
          millFrames(library, out, graveyard, g.cardW, g.cardH, centred, half);
        // Spec 0081 -- exiled face down: a back the whole way, never turned.
        const down = m.face.faceDown && !m.face.known;
        if (top && !down)
          graveGhosts.push(
            ghostAt(backLook, m.card, lib, frames("before"), MILL_MS, delay, { turn: "back" }),
          );
        graveGhosts.push(
          ghostAt(
            down ? backLook : faceLook(m),
            m.card,
            lib,
            frames(down ? null : "after"),
            MILL_MS,
            delay,
            {
              ...(down ? { turn: "back" as const } : {}),
              ...(n > 1 && top ? { badge: n } : {}),
              ...(n > 1 && !top ? { bundled: true } : {}),
            },
          ),
        );
        return delay;
      };
      shown.forEach((m, i) => {
        const delay = one(m, i, 1, true);
        tick(`${side}:library`, delay, -1);
        tick(`${side}:${pileZone}`, delay + MILL_MS, 1);
      });
      if (rest.length > 0) {
        // Every card of the bundle is drawn going, on one path; the top shows how many.
        let delay = 0;
        rest.forEach((m, j) => {
          delay = one(m, MILL_SHOWN, rest.length, j === rest.length - 1);
        });
        tick(`${side}:library`, delay, -rest.length);
        tick(`${side}:${pileZone}`, delay + MILL_MS, rest.length);
      }
    }
  }
}

/** Cards seen coming out of a graveyard or exile. */
export function playOutOfPiles(
  update: TableUpdate,
  {
    tm,
    tileAt,
    graveGhosts,
    ghostAt,
    faceLook,
    tileBox,
    centred,
    closeTime,
    tick,
    closeAt,
    newBacks,
    backLook,
  }: {
    tm: readonly TileMove[];
    tileAt: (side: Side, zone: string) => Pose;
    graveGhosts: Ghost[];
    ghostAt: (
      look: Drawn,
      id: string,
      at: { box: Box; origin: Point },
      frames: Keyframe[],
      duration: number,
      delay: number,
      extra?: Partial<Ghost>,
    ) => Ghost;
    faceLook: (m: TileMove) => Drawn;
    tileBox: (side: Side, zone: string) => { box: Box; origin: { x: number; y: number } };
    centred: { x: number; y: number };
    closeTime: number;
    tick: (tile: string, at: number, by: number) => Map<string, TileChange[]>;
    closeAt: Map<Side, number>;
    newBacks: Item[];
    backLook: Drawn;
  },
) {
  const { before, now, battlefield, freed, ref, g, fanWas, where, markReturn } = update;

  // Spec 0085 (4 A) -- the cards held by a permanent that has left the
  // table: its tab flies to their exile pile (below), and a card that
  // comes out of exile now rises FREED_WAIT_MS later, once the tab has
  // got there, the pile glowing, the card glowing gold. One that comes
  // out later (Oblivion Ring's trigger) glows the same then.
  const freedNow = new Set<string>();
  for (const [id, card] of before.cards)
    if (!now.has(id) && !battlefield.some((c) => c.id === id))
      for (const h of card.holding ?? []) freedNow.add(h.id);
  for (const id of freedNow) freed.current.add(id);
  const freedGlow = (m: TileMove, start: number) => {
    if (m.from.zone !== "exile" || !freed.current.has(m.card)) return;
    freed.current.delete(m.card);
    const tile = ref.current?.querySelector<HTMLElement>(`[data-zone-tile="${m.from.side}:exile"]`);
    if (tile && typeof tile.animate === "function")
      tile.animate(tileGlowFrames(), {
        duration: TILE_GLOW_MS,
        delay: Math.max(0, start - TILE_GLOW_LEAD_MS),
        easing: "linear",
      });
    freedRise.set(m.card, start);
  };
  /** Freed cards rising now: when each starts (its own element glows gold). */
  const freedRise = new Map<string, number>();

  // H · Rise and show: out of a graveyard or exile -- risen, shown, then
  // where it goes. A whole graveyard exiled at once is swept as one.
  const outOf = tm.filter((m) => m.from.zone === "graveyard" || m.from.zone === "exile");
  const sweeps = new Map<string, TileMove[]>();
  for (const m of outOf) {
    if (m.from.zone !== "graveyard" || m.to.zone !== "exile") continue;
    const key = m.from.side;
    sweeps.set(key, [...(sweeps.get(key) ?? []), m]);
  }
  for (const [key, list] of sweeps) if (list.length < 2) sweeps.delete(key);
  for (const [side, list] of sweeps) {
    const from = tileAt(side as Side, "graveyard");
    const to = tileAt(side as Side, "exile");
    list.forEach((m, i) => {
      const held = sweptAt(i, list.length, g.rail.x, g.height, side === "opponent");
      graveGhosts.push(
        ghostAt(
          faceLook(m),
          m.card,
          tileBox(side as Side, "graveyard"),
          sweptFrames(from, held, to, g.cardW, g.cardH, centred),
          SWEPT_MS,
          closeTime,
          { motes: true, zIndex: LEVEL.pileFlight + i },
        ),
      );
    });
    tick(`${side}:graveyard`, closeTime, -list.length);
    tick(`${side}:exile`, closeTime + SWEPT_MS, list.length);
  }
  /** A card risen out of a tile onto the table or into a hand: when it starts, from where. */
  // Spec 0087 -- a card that stood in a fan leaves from there (Unearth's
  // creature, a land Light Up the Stage let her play), not from its tile.
  const fanStood = (m: TileMove) => (m.card ? fanWas.current.boxes.get(m.card) : undefined);
  const outPose = (m: TileMove): Pose => {
    const stood = fanStood(m);
    return stood ? poseOf(stood, centred) : tileAt(m.from.side, m.from.zone);
  };
  const riseOf = new Map<string, { start: number; move: TileMove }>();
  /** The other player's new back taking over a card risen into his hidden hand. */
  const riseInto = new Map<string, { start: number; move: TileMove }>();
  const shows = outOf.filter((m) => !sweeps.get(m.from.side)?.includes(m));
  shows.forEach((m, i) => {
    const start =
      closeTime +
      i * SHOW_BEAT_MS +
      (m.from.zone === "exile" && freedNow.has(m.card) ? FREED_WAIT_MS : 0);
    freedGlow(m, start);
    const fromPose = outPose(m);
    const show = showAt(g.rail.x, g.height, m.from.side === "opponent");
    const stood = fanStood(m);
    const fromTile = stood ? { box: stood, origin: centred } : tileBox(m.from.side, m.from.zone);
    tick(`${m.from.side}:${m.from.zone}`, start, -1);
    // A hand makes room for it as it sets off from being shown.
    if (m.to.zone === "hand")
      closeAt.set(
        m.to.side,
        Math.max(closeAt.get(m.to.side) ?? 0, start + SHOW_RISE_MS + SHOW_HOLD_MS),
      );
    if (m.to.zone === "battlefield" || (m.to.zone === "hand" && !m.hidden)) {
      riseOf.set(m.card, { start, move: m });
      return;
    }
    if (m.to.zone === "hand") {
      // Into the other player's hidden hand: it turns face down near his
      // fan, his newest back taking over on the same path.
      const back = newBacks.shift();
      const to = back
        ? poseOf(back.box, back.origin)
        : { ...where[`${m.to.side}:hand`], r: 0, s: 1, o: 1 };
      if (back) riseInto.set(back.id, { start, move: m });
      graveGhosts.push(
        ghostAt(
          faceLook(m),
          m.card,
          fromTile,
          showFrames(fromPose, show, to, g.cardW, g.cardH, centred, "theirHand", "before"),
          SHOW_MS,
          start,
        ),
      );
      if (back)
        markReturn(
          m.card,
          { zone: "hand", side: m.to.side, where: null, hidden: true },
          start,
          SHOW_MS,
        );
      return;
    }
    const where_ = m.to.zone as ShowTo;
    const to = tileAt(m.to.side, m.to.zone);
    const hidden = m.to.zone === "library";
    graveGhosts.push(
      ghostAt(
        faceLook(m),
        m.card,
        fromTile,
        showFrames(fromPose, show, to, g.cardW, g.cardH, centred, where_, hidden ? "before" : null),
        SHOW_MS,
        start,
        m.to.zone === "exile" ? { motes: true } : {},
      ),
    );
    if (hidden) {
      graveGhosts.push(
        ghostAt(
          backLook,
          m.card,
          fromTile,
          showFrames(fromPose, show, to, g.cardW, g.cardH, centred, "library", "after"),
          SHOW_MS,
          start,
          { turn: "back" },
        ),
      );
      markReturn(
        m.card,
        { zone: "library", side: m.to.side, where: m.where, hidden: true },
        start,
        SHOW_MS,
      );
    }
    tick(`${m.to.side}:${m.to.zone}`, start + SHOW_MS, 1);
  });
  return { freedRise, outPose, riseOf, riseInto };
}
