// The hand's cards, the other player's hand, and the cards playable from exile.

import type { Snapshot, SnapshotCard } from "../../match/board";
import type { BoardHandCard, OpponentHandCard } from "./boardTypes";
import { preparedSpells } from "./tableCards";

/** Spec 0082 -- the exile pile as drawn: without the spells prepared on a creature. */
export function exilePile(snapshot: Snapshot): SnapshotCard[] {
  const on = new Set([...preparedSpells(snapshot).values()].map((c) => c.id));
  return on.size === 0 ? snapshot.exile : snapshot.exile.filter((c) => !on.has(c.id));
}

function toHandCard(card: SnapshotCard): BoardHandCard {
  return {
    id: card.id,
    name: card.name,
    kind: card.kind,
    types: card.types,
    power: card.power,
    toughness: card.toughness,
    art: card.art,
    crop: card.crop ?? null,
    manaCost: card.manaCost,
    ...(card.rulesText ? { rulesText: card.rulesText } : {}),
    ...(card.seen ? { seen: true } : {}),
  };
}

/** P11-C2 -- each hand card's drawing, by its card object (kept from the socket on: readCards.ts `keptCards`). */
const handDrawn = new WeakMap<SnapshotCard, BoardHandCard>();

export function keptHandCard(card: SnapshotCard): BoardHandCard {
  let out = handDrawn.get(card);
  if (!out) {
    out = toHandCard(card);
    handDrawn.set(card, out);
  }
  return out;
}

/** Spec 0031 — what the viewer may see of the opponent's hand. */
export function opponentHandOf(snapshot: Snapshot): OpponentHandCard[] {
  const them = snapshot.players.find((p) => p.seat !== snapshot.seat);
  if (!them) return [];
  const shown = snapshot.otherHands.filter((card) => card.seat === them.seat);
  const hidden = Math.max(0, them.handCount - shown.length);
  return [
    ...Array.from({ length: hidden }, (_, i) => ({
      id: `hidden-hand:${them.seat}:${i}`,
      shown: null,
    })),
    ...shown.map((card) => ({ id: card.id, shown: keptHandCard(card) })),
  ];
}
