// The players at the sides of the table, in a game of 3 or 4 (the owner's choice: every
// card, small): the commander first and bigger, then the creatures, then the other cards,
// in rows from the middle's side down, and the lands on one pile whose count is told
// beside it (WingView.tsx). Pure, like layout(): called by it.

import { LAYER } from "../look/layers";
import { kindOf, pileKey, PILE_MAX, regionRank } from "./membership";
import { CARD_ASPECT, TAPPED_TILT, tabRoom, type Kind, type RowId, type Wing } from "./sizes";
import { UI_BASE_HEIGHT } from "./uiScale";
import type { Box, Geometry, LayoutCard, Rect, Slot, WingLaid } from "./layoutTypes";

/** All at 1080 high, from the table's top: the pane, the name tag, the commander's card, the rows. */
export const WING = {
  paneTop: 30,
  tagTop: 37,
  tagH: 34,
  leadTop: 78,
  leadW: 62,
  /** Between a commander's card and the words beside it, or its partner's card. */
  leadGap: 8,
  /** With partners the words stand under the two cards: up to 3 lines. */
  partnerWords: 54,
  cardW: 45,
  gap: 3,
  rowGap: 5,
  kindGap: 8,
  /** The lands lie under each other this far apart, 3 of them showing. */
  landStep: 5,
  landShown: 3,
  /** Clear of the strip's inner edge, and of the table's middle. */
  pad: 7,
} as const;

/** The strip's pane as drawn: inside the table's gold edge, and clear of its corner piece. */
export function wingPane(g: Geometry, wing: Wing): Rect {
  const strip = g.wings![wing]!;
  const y = (WING.paneTop * g.height) / UI_BASE_HEIGHT;
  return {
    x: strip.x + (wing === "left" ? g.edge : 0),
    y,
    w: strip.w - g.edge,
    h: strip.h - y,
  };
}

/** The name tag of the player at a side, and of the one across. */
export function wingTag(g: Geometry, wing: Wing): Rect {
  const k = g.height / UI_BASE_HEIGHT;
  const { x, w } = wingInner(g, wing);
  return { x, y: WING.tagTop * k, w, h: WING.tagH * k };
}
export function acrossTag(g: Geometry): Rect {
  const k = g.height / UI_BASE_HEIGHT;
  const outer = g.wings?.left ? 0 : g.edge;
  return {
    x: g.halves.opponent.x + outer + WING.pad * k,
    y: WING.tagTop * k,
    w: 200 * k,
    h: WING.tagH * k,
  };
}

/** A strip's stretch for cards, clear of the table's gold edge on its outer side. */
export function wingInner(g: Geometry, wing: Wing): Rect {
  const strip = g.wings![wing]!;
  const pad = (WING.pad * g.height) / UI_BASE_HEIGHT;
  const outer = g.edge + pad;
  return {
    x: strip.x + (wing === "left" ? outer : pad),
    y: 0,
    w: strip.w - outer - pad,
    h: strip.h - pad,
  };
}

interface Placed {
  slots: Slot[];
  laid: WingLaid;
}

/**
 * One player's strip. [cards] are their permanents that stand alone (oldest first), [tabs]
 * what each wears; [leads] how many commanders lead the deck, so an empty place is kept
 * for one that is not on the battlefield.
 */
export function wingSlots(
  g: Geometry,
  wing: Wing,
  cards: readonly LayoutCard[],
  tabs: ReadonlyMap<string, readonly LayoutCard[]>,
  leads: readonly string[],
): Placed {
  const k = g.height / UI_BASE_HEIGHT;
  const inner = wingInner(g, wing);
  const slots: Slot[] = [];
  const hosts = new Set(tabs.keys());
  const place = (row: RowId, members: readonly LayoutCard[], at: Omit<Rect, "h">, z: number) => {
    const h = at.w / CARD_ASPECT;
    const lead = members[0]!;
    const box: Box = {
      ...at,
      h,
      scale: h / g.cardH,
      rotation: lead.tapped || lead.paying === "lean" ? TAPPED_TILT : 0,
      z: LAYER.cards + z,
    };
    slots.push({
      row,
      ids: members.map((c) => c.id),
      attached: (tabs.get(lead.id) ?? []).map((c) => c.id),
      box,
    });
  };

  const roomOf = (lead: LayoutCard | undefined, w: number) => {
    const n = (tabs.get(lead?.id ?? "")?.length ?? 0) + (lead?.holding?.length ?? 0);
    return w + (w / CARD_ASPECT) * tabRoom(n);
  };

  const leadW = WING.leadW * k;
  // Partners have half the strip each, for the words under them.
  const spots = leads.map((_, i) => ({
    x: inner.x + (i * inner.w) / leads.length,
    y: WING.leadTop * k,
    w: leadW,
    h: leadW / CARD_ASPECT,
  }));
  leads.forEach((id, i) => {
    const card = cards.find((c) => c.id === id);
    if (card) place(`${wing}:creature-1`, [card], spots[i]!, i);
  });
  const top =
    leads.length === 0
      ? WING.leadTop * k
      : spots[0]!.y + spots[0]!.h + (WING.kindGap + (leads.length > 1 ? WING.partnerWords : 0)) * k;

  // The same cards stand on one pile, as in the middle.
  const piles: Record<Kind, LayoutCard[][]> = { creature: [], other: [], land: [] };
  const byKey = new Map<string, LayoutCard[]>();
  for (const card of cards) {
    if (leads.includes(card.id)) continue;
    const key = pileKey(card, hosts, undefined);
    const pile = key === null ? undefined : byKey.get(key);
    if (pile && pile.length < PILE_MAX) {
      pile.push(card);
      continue;
    }
    const slot = [card];
    if (key !== null) byKey.set(key, slot);
    piles[kindOf(card)].push(slot);
  }
  piles.other.sort((a, b) => regionRank(b[0]!) - regionRank(a[0]!));

  /** The rows at this card width: where each pile goes, and where the lands' pile starts. */
  const flow = (w: number) => {
    const at: { members: LayoutCard[]; kind: Kind; x: number; y: number }[] = [];
    const step = w / CARD_ASPECT + WING.rowGap * k;
    let y = top;
    for (const kind of ["creature", "other"] as const) {
      if (piles[kind].length === 0) continue;
      let x = inner.x;
      for (const members of piles[kind]) {
        const room = roomOf(members[0], w);
        if (x > inner.x && x + room > inner.x + inner.w + 1e-6) {
          x = inner.x;
          y += step;
        }
        at.push({ members, kind, x, y });
        x += room + WING.gap * k;
      }
      y += step + (WING.kindGap - WING.rowGap) * k;
    }
    return { at, y, end: piles.land.length > 0 ? y + w / CARD_ASPECT : y };
  };
  // As many small cards as there are, all of them showing: smaller once the strip is full.
  let w = Math.min(WING.cardW * k, inner.w);
  let rows = flow(w);
  while (rows.end > inner.h && w > (WING.cardW * k) / 3) {
    w *= 0.94;
    rows = flow(w);
  }
  rows.at.forEach(({ members, kind, x, y }, i) =>
    place(`${wing}:${kind}-${kind === "creature" ? 2 : 1}`, members, { x, y, w }, 10 + i),
  );
  let lands: WingLaid["lands"] = null;
  if (piles.land.length > 0) {
    const all = piles.land.flat();
    piles.land.forEach((members, i) =>
      place(
        `${wing}:land-1`,
        members,
        {
          x: inner.x + Math.min(i, WING.landShown) * WING.landStep * k,
          y: rows.y,
          w,
        },
        200 + i,
      ),
    );
    lands = {
      at: {
        x: inner.x,
        y: rows.y,
        w: w + WING.landShown * WING.landStep * k,
        h: w / CARD_ASPECT,
      },
      count: all.length,
      ready: all.filter((c) => !c.tapped).length,
    };
  }
  const words = leads.map((id, i) => {
    const lead = cards.find((c) => c.id === id);
    return spots[i]!.x + roomOf(lead, leadW) + WING.leadGap * k;
  });
  return { slots, laid: { leads: spots, words, lands } };
}
