// Cards that left the table or a hand: each goes to where it is now.

import type { Item } from "../board/tableCard";
import type { TileMove } from "../board/boardData";
import type { Ghost } from "./ghosts";
import { atRest, type Drawn } from "./drawn";
import type { Box } from "../board/layoutTypes";
import {
  boxAt,
  boxOfPlaced,
  drawnNow,
  type Fate,
  MOVE_MS,
  type Point,
  SPENT_BEAT_MS,
  TETHER_MS,
  inCommandBox,
} from "./motion";
import type { Place } from "../board/sizes";
import {
  DISCARD_BEAT_MS,
  DISCARD_MS,
  discardFrames,
  type Pose,
  poseOf,
  type TileChange,
} from "./graves";
import { countSpan, type PlayedSize, SHRINK_BEAT_MS, sizeOf } from "./sizeTicks";
import { reducedMotion } from "./reducedMotion";
import { signed } from "../../base/words";
import { RESOLVE_MS } from "./boardTimes";
import type { Return } from "../board/boardTypes";
import { ASIDE_MS, castCoverBox, covers } from "../casting/stepAside";
import { peelOffset } from "../board/piles";
import { LEVEL } from "../look/layers";
import type { TableUpdate } from "./tableUpdate";

/** Each card that is gone leaves. */
export function playLeaving(
  update: TableUpdate,
  {
    hold,
    handOver,
    merged,
    leaveAt,
    gap,
    isBack,
    discardGap,
    discardOrder,
    discards,
    closeTime,
    graveGhosts,
    ghostAt,
    tileAt,
    tick,
    landAt,
  }: {
    hold: number;
    handOver: Map<string, Item>;
    merged: Set<string>;
    leaveAt: Map<string, number>;
    gap: number | null;
    isBack: (id: string) => boolean;
    discardGap: number | null;
    discardOrder: Map<string, number>;
    discards: TileMove[];
    closeTime: number;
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
    tileAt: (side: Place, zone: string) => Pose;
    tick: (tile: string, at: number, by: number) => Map<string, TileChange[]>;
    landAt: Map<string, number>;
  },
) {
  const {
    before,
    sizes0078,
    stack,
    items,
    elements,
    leftFrom,
    g,
    where,
    markReturn,
    castCoverRef,
    now,
    returns,
    departures,
    moments,
    fightEnds,
    fightClock,
    struckLeft,
    castingId,
    fightGhosts,
    tabs,
    chains,
    centre,
    arriving,
  } = update;

  // A card that no longer has an element of its own leaves as a ghost:
  // into the spot of the card it joined (a land into its pile), or,
  // gone from the board, toward its zone in the rail.
  const leaving: Ghost[] = [];
  // A creature killed by shrinking (Grasp of
  // Darkness on a 4/4): the game says the size it last stood at, so it
  // visibly shrinks to it (0/0, the red float) and THEN breaks.
  // Not one killed in a fight: the fight shows its own number.
  const shrinks: PlayedSize[] = [];
  const shrinkFirst = (id: string, look: Drawn, delay: number): [Drawn, number] => {
    const was = before.cards.get(id);
    const last = sizes0078?.last.get(id);
    if (!was || !last || was.power === null || was.toughness === null || reducedMotion())
      return [look, delay];
    const from = sizeOf(was);
    const damage = Math.max(0, was.damage ?? 0);
    const to = {
      power: last.power,
      toughness: last.toughness - (was.dies ? 0 : damage),
      loyalty: null,
    };
    const dP = last.power - was.power;
    const dT = last.toughness - was.toughness;
    if (dP === 0 && dT === 0) return [look, delay];
    const change = {
      card: id,
      from,
      to,
      look: dP + dT > 0 ? ("up" as const) : ("down" as const),
      float: `${signed(dP)}/${signed(dT)}`,
      badges: [],
      fromBadge: false,
    };
    // It shrinks when the spell's beam lands on it (Grasp's), as a creature that lives does.
    const stackNow = new Set((stack ?? []).map((s) => s.id));
    const beamed = before.stack.some(
      (e) => !stackNow.has(e.s.id) && e.s.targets.some((t) => "object" in t && t.object === id),
    );
    const from0 = beamed ? Math.max(delay, hold + RESOLVE_MS) : delay;
    shrinks.push({ key: `death:${sizes0078!.key}:${id}`, change, at: from0 });
    return [
      {
        ...look,
        figure: {
          card: id,
          size: to,
          basePower: was.basePower,
          baseToughness: was.baseToughness,
          damage: was.dies ? 0 : damage,
        },
      },
      from0 + countSpan(change) + SHRINK_BEAT_MS,
    ];
  };
  const elementsNow = new Set(items.map((item) => item.id));
  // A card leaves from where it is drawn -- floating, or
  // mid-Glide -- not from its place (a pile's others, from their pile's card).
  const lastAt = (id: string, lead = id) => {
    const at = before.at.get(id);
    const slot = elements.current.get(lead);
    const seen = leftFrom.current.get(lead) ?? (slot && !atRest(slot) ? drawnNow(slot) : null);
    return at && seen
      ? { ...at, box: boxOfPlaced(seen, g.cardW, g.cardH, at.origin, at.box.z) }
      : at;
  };
  // One card going back to a hidden hand or a library, as a ghost.
  const returnGhost = (
    id: string,
    ret: Return,
    d: Drawn,
    at: { box: Box; origin: Point },
    delay: number,
  ) => {
    const back = handOver.get(id);
    const to = back ? back.box : boxAt(where[`${ret.side}:${ret.zone}`], g);
    const toOrigin = back ? back.origin : at.origin;
    leaving.push({
      ...d,
      id,
      ...at,
      to,
      toOrigin,
      fade: false,
      delay,
      returning: { zone: ret.zone, seen: back ? "out" : "sink", back: !back && ret.hidden },
    });
    markReturn(id, ret, delay);
    leaveAt.set(id, delay);
  };
  // (D · Peel off) a card leaving a pile lifts off its top
  // as the number drops, then plays its fate; several from one pile
  // fan off together. When the whole pile goes, its own card stays put
  // (its ghost is the pile until then) and the rest peel off it.
  const peelOf = new Map<string, { dx: number; dy: number }>();
  const waitsOf = new Set<string>();
  // How many spent cards have been sent off so far this update.
  let spentN = 0;
  // The casting card covers it: it waits for the step aside.
  const cover =
    castCoverRef.current !== null && !reducedMotion()
      ? castCoverBox(castCoverRef.current(g))
      : null;
  const asideWait = (box: Box) => (cover && covers(cover, box) ? ASIDE_MS : 0);
  for (const [lead, ids] of before.piles) {
    if (ids.length < 2) continue;
    const left = ids.filter((id) => !now.has(id) && !merged.has(id) && !returns?.has(id));
    const box = before.at.get(lead)?.box;
    if (left.length === 0 || !box) continue;
    const survives = ids.some((id) => now.has(id));
    const peeling = survives ? left : left.slice(1);
    peeling.forEach((id, i) => {
      const o = peelOffset(i, peeling.length);
      peelOf.set(id, { dx: o.x * box.w, dy: o.y * box.h });
    });
    // Until it lifts off, the pile (or its own card's ghost) draws it.
    for (const id of left) if (survives || id !== left[0]) waitsOf.add(id);
  }
  // A pile's other members have no element of their own: each leaving
  // goes as its own ghost from the pile, in the pile's look. Killed in a
  // fight the pile fought, it lifts off as that fight ends.
  for (const [lead, ids] of before.piles) {
    const look = before.drawn.get(lead);
    if (!look?.table) continue;
    ids.forEach((id, n) => {
      if (n === 0 || now.has(id) || merged.has(id) || returns?.has(id)) return;
      const at = lastAt(id, lead);
      if (!at) return;
      const dest = departures?.get(id) ?? `${look.side}:graveyard`;
      const fate: Fate | undefined = dest.endsWith(":graveyard")
        ? moments?.spent.has(id)
          ? "spent"
          : "defeated"
        : dest.endsWith(":exile")
          ? "exiled"
          : undefined;
      const end = fightEnds.current.get(lead);
      const fighting = hold > 0 && end !== undefined;
      const elapsed = Number(fightClock.current?.currentTime ?? 0);
      const struck = struckLeft(id);
      const [shown, delay0] =
        fate === "defeated" && !fighting
          ? shrinkFirst(id, look, Math.max(hold, struck))
          : [look, fighting ? Math.max(0, end - elapsed) : Math.max(hold, struck)];
      // Spent ones go one after another (one per mana).
      // Under the casting card, after it has stepped aside.
      const delay =
        fate === "spent" ? delay0 + SPENT_BEAT_MS * spentN++ + asideWait(at.box) : delay0;
      const peel = peelOf.get(id);
      leaving.push({
        ...shown,
        id,
        ...at,
        to: boxAt(where[dest], g),
        toOrigin: at.origin,
        fade: true,
        delay,
        fate,
        waits: true,
        ...(peel ? { peel } : {}),
        // Above the fights' dimming and fighters, as its pile's own card.
        ...(fighting ? { inFight: true, zIndex: LEVEL.fightGhost } : {}),
      });
      leaveAt.set(id, delay);
    });
  }
  for (const [id, d] of before.drawn) {
    if (elementsNow.has(id) || merged.has(id)) continue;
    // A held spot let go -- its outline is already gone; the gap closes.
    if (id.startsWith("held:")) continue;
    // The back that rose to the middle is the casting card now
    // (the fan closed on it, above): no ghost of it leaves for a pile.
    if (gap !== null && isBack(id)) continue;
    // The table turned: the hand of whoever sat across is off it, and went nowhere.
    if (before.across !== g.around?.across && !d.table && d.side === "opponent") continue;
    // Nor do the backs their discards left (the fan closed on them).
    if (discardGap !== null && isBack(id)) continue;
    // A hand card being cast, or on the stack already (a free
    // spell), is the casting card or the stack's: nothing of it leaves.
    if (!d.table && (id === castingId || stack?.some((s) => s.card === id))) continue;
    const at = lastAt(id);
    if (!at) continue;
    // (A · Lift and drop) a hand card discarded -- yours, or
    // theirs shown to you -- lifts out of the hand and drops, face up,
    // into its owner's graveyard; several, one after another.
    const nth = d.table ? undefined : discardOrder.get(id);
    if (nth !== undefined && !now.has(id)) {
      const m = discards[nth]!;
      const delay = closeTime + nth * DISCARD_BEAT_MS;
      const theirs = d.side !== "viewer";
      const from = poseOf(at.box, at.origin);
      graveGhosts.push(
        ghostAt(
          d,
          id,
          at,
          discardFrames(from, tileAt(m.to.side, m.to.zone), g.cardW, g.cardH, at.origin, theirs),
          DISCARD_MS,
          delay,
          { fade: true, waits: false, zIndex: LEVEL.discard },
        ),
      );
      tick(`${m.to.side}:${m.to.zone}`, delay + DISCARD_MS, 1);
      continue;
    }
    const joined = now.get(id);
    // Killed in a fight -- it fights, then shatters after
    // the beat; anything else leaving waits for the fights to end.
    const fought = fightGhosts.current.get(id);
    fightGhosts.current.delete(id);
    const elapsed = Number(fightClock.current?.currentTime ?? 0);
    const struck = struckLeft(id);
    // Its pile fought on (the next of it drew the fight): it
    // peels off as that fight ends.
    const fightEnd = hold > 0 && !fought ? fightEnds.current.get(id) : undefined;
    const delay = fought
      ? Math.max(0, fought.shatterAt - elapsed)
      : fightEnd !== undefined
        ? Math.max(0, fightEnd - elapsed)
        : Math.max(hold, struck);
    const fight = fought
      ? { frames: fought.frames, duration: fought.duration, delay: fought.delay - elapsed }
      : undefined;
    const dest = departures?.get(id) ?? `${d.side}:graveyard`;
    // Back into the other player's hidden hand, or onto or into a
    // library: it lifts and glides there, turning face down on the way
    // -- handing over to the hand's new card back, or sinking into the
    // library pile.
    const ret = returns?.get(id);
    if (ret && d.table && !joined) {
      returnGhost(id, ret, d, at, delay);
      continue;
    }
    // The owner's choice: a permanent leaving the
    // table for a graveyard was defeated (Shatter); for exile, banished.
    // Spent -- sacrificed as a cost, by its own ability
    // or a Saga's end -- folds and goes; never the defeated look.
    const fate: Fate | undefined =
      joined || !d.table
        ? undefined
        : dest.endsWith(":graveyard")
          ? moments?.spent.has(id)
            ? "spent"
            : "defeated"
          : dest.endsWith(":exile")
            ? "exiled"
            : undefined;
    // Equipped -- chained into its tab on the host.
    const into = tabs.get(id);
    if (into && !before.tabs.has(id)) {
      chains.push({
        key: `chain:${id}:${performance.now()}`,
        from: centre(at.box),
        to: centre(into.box),
      });
      arriving.push(id);
      leaving.push({
        ...d,
        id,
        ...at,
        to: into.box,
        toOrigin: at.origin,
        fade: false,
        delay: TETHER_MS,
        chained: true,
      });
      continue;
    }
    // Shrunk to death -- it shrinks, then breaks.
    const [shown, breaks0] =
      fate === "defeated" && !fought && fightEnd === undefined
        ? shrinkFirst(id, d, delay)
        : [d, delay];
    const breaks =
      fate === "spent" ? breaks0 + SPENT_BEAT_MS * spentN++ + asideWait(at.box) : breaks0;
    // Into a pile, the number ticks as it lands; out of one,
    // as it lifts off (peeling, D, when it was defeated or exiled).
    if (joined) landAt.set(id, delay + MOVE_MS);
    else leaveAt.set(id, breaks);
    const peel = fate ? peelOf.get(id) : undefined;
    const resized = joined && sizes0078?.changes.find((change) => change.card === id);
    leaving.push(
      joined
        ? {
            ...d,
            // The number counts back from the size it has now while a change is still to come.
            ...(d.figure && resized ? { figure: { ...d.figure, size: resized.to } } : {}),
            id,
            ...at,
            to: joined.box,
            toOrigin: joined.origin,
            fade: false,
            delay,
          }
        : {
            ...shown,
            id,
            ...at,
            to: boxAt(where[dest], g, inCommandBox(dest) ? 1 : undefined),
            toOrigin: at.origin,
            fade: !inCommandBox(dest),
            delay: breaks,
            fate,
            ...(fight ? { fight, zIndex: LEVEL.fightGhost } : {}),
            ...(peel ? { peel } : {}),
            // A fighting card shows its fight, over the pile it leaves.
            ...(waitsOf.has(id) && !fight ? { waits: true } : {}),
            ...(fightEnd !== undefined ? { inFight: true, zIndex: LEVEL.fightGhost } : {}),
          },
    );
  }
  // A card going back out of a pile (Hallowed Burial's Bears from
  // a pile of five) has no element of its own -- only the pile's count
  // changed. Each leaves as its own ghost from the pile, in its look.
  for (const [id, ret] of returns ?? []) {
    if (before.drawn.has(id) || now.has(id) || merged.has(id)) continue;
    const lead = before.itemOf.get(id);
    const look = lead ? before.drawn.get(lead) : undefined;
    const at = lastAt(id, lead);
    if (!look?.table || !at) continue;
    const struck = struckLeft(id);
    returnGhost(id, ret, look, at, Math.max(hold, struck));
  }
  return { leaving, shrinks };
}
