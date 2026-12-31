// The battlefield layout: docs/architecture/BATTLEFIELD_LAYOUT_CONTRACT.md
// and docs/architecture/BATTLEFIELD_RENDERING.md.
//
//   layout(input, viewport) -> where every object sits
//
// PURE. No DOM, no clock, no randomness, no stored state: the same
// (state, viewport, viewer) always gives the same boxes. It
// positions what it is handed and decides nothing about the game:
// which line a card is in follows Forge's own `kind`, and the
// order within a line follows Forge's own entry timestamp.
//
// The renderer applies it, the overlays read it, the tests assert it.
// Nothing else positions a card.

import { handCornerKeep, handKeep, handRightKeep, withCompanions } from "./companion";
import { isWing, placeOf, WINGS } from "./around";
import { LAYER } from "../look/layers";
import {
  FIGHT_GAP,
  STEP_FORWARD,
  HAND_DIP,
  HAND_TILT,
  type RowId,
  type Side,
  SLIVER,
  tabRoom,
  TAPPED_TILT,
  type Wing,
} from "./sizes";
import type {
  Box,
  Geometry,
  LandRow,
  Layout,
  LayoutCard,
  LayoutInput,
  Line,
  PilePlace,
  Sharing,
  Slot,
  Viewport,
} from "./layoutTypes";
import { geometry, handFan, withAround } from "./geometry";
import {
  faceBlockers,
  keepOrder,
  kindOf,
  matchRiders,
  PILE_MAX,
  pileKey,
  regionRank,
} from "./membership";
import { landRow, TAPPED_SLIVER } from "./landRow";
import { KIND_ORDER, type LineKind, sizeSide } from "./sides";
import { wingSlots } from "./wings";

export function layout(input: LayoutInput, viewport: Viewport): Layout {
  const g = withCompanions(withAround(geometry(viewport), input.around), input.companions);
  if (input.sideboard) g.sideboard = true;
  const boxes = new Map<string, Box>();
  const rowOf = new Map<string, RowId>();
  const slots: Slot[] = [];
  const overcrowded: string[] = [];

  const byId = new Map(input.battlefield.map((card) => [card.id, card]));
  // Arrival order: Forge's timestamp, else Forge's zone order.
  const arrived = new Map(
    input.battlefield.map((card, index) => [card.id, [card.enteredAt ?? index, index] as const]),
  );
  const arrival = (a: LayoutCard, b: LayoutCard): number => {
    const [ta, ia] = arrived.get(a.id)!;
    const [tb, ib] = arrived.get(b.id)!;
    return ta - tb || ia - ib;
  };

  // Attachments ride with their host when the host is here.
  // A chain (an Aura on an Equipment a creature wears) is all
  // gathered onto the card at its foot: only that card has a place of its own.
  const hostOf = (card: LayoutCard): LayoutCard | undefined =>
    card.attachedTo !== null && card.attachedTo !== card.id ? byId.get(card.attachedTo) : undefined;
  const attachmentsOf = new Map<string, LayoutCard[]>();
  for (const card of input.battlefield) {
    let foot = hostOf(card);
    // Two cards on each other can't be in a game; here they must not hang it.
    for (let up = foot, n = 0; up && n < input.battlefield.length; n++) {
      foot = up;
      up = hostOf(up);
    }
    if (!foot || foot === card) continue;
    const list = attachmentsOf.get(foot.id) ?? [];
    list.push(card);
    attachmentsOf.set(foot.id, list);
  }
  for (const list of attachmentsOf.values()) list.sort(arrival);
  const hosts = new Set(attachmentsOf.keys());
  /** Its tabs: the Auras and Equipment on it, then the cards it holds. */
  const tabsOf = (card: LayoutCard): number =>
    (attachmentsOf.get(card.id)?.length ?? 0) + (card.holding?.length ?? 0);
  const isAttachment = (card: LayoutCard): boolean =>
    card.attachedTo !== null && byId.has(card.attachedTo) && card.attachedTo !== card.id;

  // A blocker stands facing the attacker it blocks, in its own side's front
  // line -- never on it. (An attacker's twins blocked by twins stack.)
  // (Only between you and the player across: at the sides every card keeps its place.)
  const small = (card: LayoutCard): Wing | null => {
    const place = placeOf(card.seat, input.viewerSeat, input.around);
    return isWing(place) ? place : null;
  };
  const ridersOf = new Map<string, LayoutCard[]>();
  for (const card of [...input.battlefield].sort(arrival)) {
    const host = card.blocks ? byId.get(card.blocks) : undefined;
    if (!card.blocking || !host || !host.attacking || isAttachment(card) || isAttachment(host))
      continue;
    if (small(card) || small(host)) continue;
    const list = ridersOf.get(host.id) ?? [];
    list.push(card);
    ridersOf.set(host.id, list);
  }
  const riding = new Set([...ridersOf.values()].flat().map((card) => card.id));

  // Group the free-standing permanents into slots, per side and kind; a
  // side's attackers are its front line.
  type Group = { side: Side; kind: LineKind; slots: LayoutCard[][] };
  const groups = new Map<string, Group>();
  const piles = new Map<string, LayoutCard[]>();
  // Each slot's key in its land row -- "p:" an untapped pile's
  // place, "e:" one in the tapped group (tapped, or picked to pay).
  const slotKey = new Map<LayoutCard[], string>();
  const pileCount = new Map<string, number>();
  const ordered: Record<Side, (PilePlace & { members: LayoutCard[] })[]> = {
    viewer: [],
    opponent: [],
  };
  /** The free-standing permanents of the players at the sides (wings.ts). */
  const atSides: Record<Wing, LayoutCard[]> = { left: [], right: [] };
  for (const card of [...input.battlefield].sort(arrival)) {
    if (isAttachment(card)) continue;
    const wing = small(card);
    if (wing) {
      atSides[wing].push(card);
      continue;
    }
    const side: Side = card.seat === input.viewerSeat ? "viewer" : "opponent";
    if (riding.has(card.id)) {
      // Facing its attacker: placed there, but its own place at home is kept.
      ordered[side].push({ key: `id:${card.id}`, ids: [card.id], members: [card] });
      continue;
    }
    const kind: LineKind =
      card.attacking && !card.stepped && !isAttachment(card) ? "front" : kindOf(card);
    const groupKey = `${side}:${kind}`;
    let group = groups.get(groupKey);
    if (!group) {
      group = { side, kind, slots: [] };
      groups.set(groupKey, group);
    }
    const key = pileKey(card, hosts, ridersOf.get(card.id));
    const pile = key === null ? undefined : piles.get(key);
    // A full stack stays full; the next twin starts another.
    if (pile && pile.length < PILE_MAX) {
      pile.push(card);
      // Its k-th blockers are the pile's: twins of the first card's, in that order.
      const lead = ridersOf.get(pile[0]!.id);
      if (lead) ridersOf.set(card.id, matchRiders(lead, ridersOf.get(card.id)!));
    } else {
      const slot = [card];
      group.slots.push(slot);
      if (key !== null) piles.set(key, slot);
      const base = key ?? `id:${card.id}`;
      const nth = pileCount.get(base) ?? 0;
      pileCount.set(base, nth + 1);
      slotKey.set(slot, `${card.tapped || card.paying ? "e" : "p"}:${base}#${nth}`);
      if (kind !== "land") ordered[side].push({ key: base, ids: [], members: slot });
    }
  }
  // The piles in the order they stood in, not by who is now
  // the oldest of each -- so a card that taps or leaves moves out beside them.
  const order = {} as Record<Side, PilePlace[]>;
  for (const side of ["viewer", "opponent"] as const) {
    const places = ordered[side].map((p) => ({ ...p, ids: p.members.map((c) => c.id) }));
    const kept = keepOrder(places, input.previousOrder?.[side] ?? []);
    order[side] = kept.map(({ key, ids }) => ({ key, ids }));
    const at = new Map(kept.map((p, i) => [p.members, i]));
    for (const kind of ["front", "creature", "other"] as const)
      groups.get(`${side}:${kind}`)?.slots.sort((a, b) => at.get(a)! - at.get(b)!);
  }

  // Each side's lines and size, then every slot's box. The
  // attacking side first: the other side's blockers stand facing its
  // attackers.
  const lines: Line[] = [];
  const scales: Record<Side, number> = { viewer: 1, opponent: 1 };
  const sharing: Record<Side, Sharing | null> = { viewer: null, opponent: null };
  const attackingSide: Side =
    groups.has("viewer:front") && !groups.has("opponent:front") ? "viewer" : "opponent";
  const sides: Side[] =
    attackingSide === "viewer" ? ["viewer", "opponent"] : ["opponent", "viewer"];
  /** Each attacker slot placed: its members and its box, left to right. */
  const attackSlots: { members: LayoutCard[]; box: Box; lead: string }[] = [];
  const lands = {} as Record<Side, LandRow>;
  const overflow: Record<Side, string[]> = { viewer: [], opponent: [] };
  for (const side of sides) {
    const kinds = new Map<LineKind, LayoutCard[][]>();
    for (const kind of KIND_ORDER) {
      const group = groups.get(`${side}:${kind}`);
      if (group) kinds.set(kind, group.slots);
    }
    // The defender's front line: each attacker slot's k-th blockers, a slot
    // each, in the attackers' order (left to right), so each stands facing it.
    const facingOf: string[] = [];
    if (side !== attackingSide && attackSlots.length > 0) {
      const blockSlots: LayoutCard[][] = [];
      for (const a of [...attackSlots].sort((p, q) => p.box.x - q.box.x)) {
        const deepest = Math.max(0, ...a.members.map((m) => ridersOf.get(m.id)?.length ?? 0));
        for (let k = 0; k < deepest; k++) {
          const ids = a.members.flatMap((m) => {
            const rider = ridersOf.get(m.id)?.[k];
            return rider ? [rider] : [];
          });
          if (ids.length === 0) continue;
          blockSlots.push(ids);
          facingOf.push(a.lead);
        }
      }
      if (blockSlots.length > 0) kinds.set("front", blockSlots);
    }
    const tapped = new Map(
      [...kinds].map(([kind, list]) => [kind, list.map((members) => members[0]!.tapped)]),
    );
    // A host's tabs need room beside it. An attacker
    // needs room for the blockers standing side by side facing it, half
    // each side of it, so they stand centred on it.
    const facingRoom = (kind: LineKind, members: readonly LayoutCard[]) => {
      if (kind !== "front" || side !== attackingSide) return 0;
      const facing = Math.max(0, ...members.map((m) => ridersOf.get(m.id)?.length ?? 0));
      return (Math.max(0, facing - 1) * g.referencePitch) / 2;
    };
    const extras = new Map(
      [...kinds].map(([kind, list]) => [
        kind,
        list.map((members) => {
          const tabs = g.cardH * tabRoom(tabsOf(members[0]!));
          return Math.max(tabs, facingRoom(kind, members));
        }),
      ]),
    );
    const pres = new Map(
      [...kinds].map(([kind, list]) => [kind, list.map((members) => facingRoom(kind, members))]),
    );
    // The land row, from the one before: every pile keeps its place among the others. This side's
    // untap step lets go of the places nothing stands in any more (below).
    const landSlots = kinds.get("land") ?? [];
    const turn = input.landTurns?.[side];
    const kept = input.previousLands?.[side];
    const sameTurn = !!kept && (turn === undefined || kept.turn === turn);
    const landKeys = landSlots.map((members) => {
      const own = slotKey.get(members)!;
      // A held spot takes its card's place, when that is empty now.
      const lead = members[0]!;
      const was = lead.held && sameTurn ? kept?.at[lead.id.replace(/^held:/, "")] : undefined;
      return was && !landSlots.some((m) => slotKey.get(m) === was) ? was : own;
    });
    const before =
      kept && !sameTurn
        ? {
            ...kept,
            places: kept.places.filter((key) => landKeys.includes(key)),
            ends: [],
            room: 0,
          }
        : kept;
    const row = landRow(landSlots, landKeys, extras.get("land") ?? [], before, turn ?? kept?.turn);
    lands[side] = row.row;
    // The other permanents' order towards the land row's end
    // (regionRank, then arrival), and which stood on a middle line last time.
    const otherSlots = kinds.get("other") ?? [];
    const fill = otherSlots
      .map((members, i) => ({ i, rank: regionRank(members[0]!) }))
      .sort((a, b) => a.rank - b.rank || a.i - b.i)
      .map((x) => x.i);
    const wasIds = input.previousOverflow?.[side];
    const was = wasIds ? new Set(wasIds) : undefined;
    const wasOverflow = was
      ? new Set(otherSlots.flatMap((members, i) => (members.some((c) => was.has(c.id)) ? [i] : [])))
      : undefined;
    const plan = sizeSide(
      side,
      tapped,
      g,
      input.previousScale?.[side],
      extras,
      pres,
      row.places,
      fill,
      wasOverflow,
      row.row.room,
      row.row.ends.length > row.row.room ? TAPPED_SLIVER : SLIVER,
      input.grown,
    );
    overflow[side] = plan.lines.flatMap((line) =>
      line.kind === "other" && line.index > 0
        ? line.slots.flatMap((i) => otherSlots[i]!.map((c) => c.id))
        : [],
    );
    scales[side] = plan.scale;
    sharing[side] = plan.sharing;
    if (plan.overcrowded) overcrowded.push(side);
    const w = g.cardW * plan.scale;
    const h = g.cardH * plan.scale;

    const hasFront = plan.lines.some((line) => line.kind === "front");
    plan.lines.forEach((line, lineIndex) => {
      const rowId: RowId =
        line.kind === "front"
          ? `${side}:creature-1`
          : `${side}:${line.kind}-${line.index + 1 + (line.kind === "creature" && hasFront ? 1 : 0)}`;
      lines.push({
        id: rowId,
        side,
        kind: line.kind === "front" ? "creature" : line.kind,
        rect: line.rect,
        scale: plan.scale,
        ...(line.shared ? { shared: true } : {}),
      });
      const top = line.rect.y + (line.rect.h - h) / 2;
      // The blockers' places, each group facing its attacker.
      let xs = line.plan.xs;
      if (line.kind === "front" && facingOf.length > 0) {
        const slotsHere = line.slots.map((i) => kinds.get("front")![i]!);
        const widths = slotsHere.map(
          (members) => w + g.cardH * tabRoom(tabsOf(members[0]!)) * plan.scale,
        );
        const groupsHere: { centre: number; widths: number[]; at: number[] }[] = [];
        line.slots.forEach((slotIndex, i) => {
          const lead = facingOf[slotIndex]!;
          const host = attackSlots.find((a) => a.lead === lead)!;
          const last = groupsHere[groupsHere.length - 1];
          const centre = host.box.x + host.box.w / 2;
          if (last && last.centre === centre) {
            last.widths.push(widths[i]!);
            last.at.push(i);
          } else groupsHere.push({ centre, widths: [widths[i]!], at: [i] });
        });
        const placed = faceBlockers(
          groupsHere,
          g.referencePitch * plan.scale - w,
          line.rect.x,
          line.rect.x + line.rect.w,
        );
        if (placed) {
          const out = [...xs];
          groupsHere.forEach((group, j) => group.at.forEach((i, n) => (out[i] = placed[j]![n]!)));
          xs = out;
        }
      }
      line.slots.forEach((slotIndex, i) => {
        const members = kinds.get(line.kind)![slotIndex]!;
        const lead = members[0]!;
        // Attackers are the front line, nearest the middle.
        const box: Box = {
          x: xs[i]!,
          y: lead.stepped ? top + (side === "viewer" ? -1 : 1) * h * STEP_FORWARD : top,
          w,
          h,
          scale: plan.scale,
          // Picked to tap leans as a tapped card does.
          rotation: lead.tapped || lead.paying === "lean" ? TAPPED_TILT : 0,
          // Left to right, so a card overlaps the one before it;
          // each stretch in plan.lines adds 400 (a shared line is two
          // stretches), far under LAYER.hand. A land row
          // is laid right to left, so its order is turned round -- by place,
          // so a land leaving its place changes no other land's z.
          z: LAYER.cards + (lineIndex * 100 + (line.places?.[i] ?? i)) * 4,
        };
        const attachedCards = attachmentsOf.get(lead.id) ?? [];
        for (const member of members) {
          boxes.set(member.id, box);
          rowOf.set(member.id, rowId);
        }
        // An Aura or Equipment is drawn as a side tab on its host, so it is
        // where its host is.
        for (const card of attachedCards) {
          boxes.set(card.id, box);
          rowOf.set(card.id, rowId);
        }
        const faces =
          line.kind === "front" && side !== attackingSide ? facingOf[slotIndex] : undefined;
        slots.push({
          row: rowId,
          ids: members.map((card) => card.id),
          attached: attachedCards.map((card) => card.id),
          box,
          ...(faces ? { faces } : {}),
        });
        if (line.kind === "front" && side === attackingSide) {
          attackSlots.push({ members, box, lead: lead.id });
        }
      });
    });
  }

  spreadFights(g, slots, boxes, rowOf, lines);

  const wings: NonNullable<Layout["wings"]> = {};
  for (const wing of WINGS) {
    const seat = input.around?.[wing];
    if (seat === undefined) continue;
    const leads = Object.keys(input.leads ?? {}).filter((id) => input.leads![id] === seat);
    const out = wingSlots(g, wing, atSides[wing], attachmentsOf, leads);
    wings[wing] = out.laid;
    for (const slot of out.slots) {
      slots.push(slot);
      for (const id of [...slot.ids, ...slot.attached]) {
        boxes.set(id, slot.box);
        rowOf.set(id, slot.row);
      }
    }
  }

  // The viewer's hand: a shallow arc along the baseline, centred in the
  // play area, partly below the edge (from the canvas).
  const reach = input.keepRight?.viewer;
  const fan = handFan(input.hand.length, g, handKeep(g, "viewer", reach), {
    left: g.play.x + handCornerKeep(g, "viewer"),
    right: g.play.x + g.play.w - Math.max(g.edge, handRightKeep(g, "viewer", reach)),
  });
  input.hand.forEach((card, i) => {
    const off = i - fan.mid;
    boxes.set(card.id, {
      x: fan.left + i * fan.pitch,
      y: g.handTop + Math.abs(off) * HAND_DIP * g.height,
      w: g.cardW,
      h: g.cardH,
      scale: 1,
      rotation: off * HAND_TILT,
      z: LAYER.hand + i,
    });
  });

  // The opponent's hand: the viewer's mirrored about the
  // board's middle, fanning down from the top edge into the band above
  // the opponent's back row.
  const theirs = input.opponentHand ?? [];
  const theirFan = handFan(
    theirs.length,
    g,
    handKeep(g, "opponent", input.keepRight?.opponent),
    undefined,
    g.halves.opponent,
  );
  theirs.forEach((card, i) => {
    const off = i - theirFan.mid;
    boxes.set(card.id, {
      x: theirFan.left + i * theirFan.pitch,
      y: g.height - g.handTop - g.cardH - Math.abs(off) * HAND_DIP * g.height,
      w: g.cardW,
      h: g.cardH,
      scale: 1,
      rotation: -off * HAND_TILT,
      z: LAYER.hand + i,
    });
  });

  g.sizes = scales;
  if (input.previousLayout) keepUnchanged(input.previousLayout, slots, boxes, lines);
  return {
    geometry: g,
    boxes,
    slots,
    rowOf,
    lines,
    scales,
    sharing,
    overcrowded,
    lands,
    overflow,
    order,
    ...(input.around ? { wings } : {}),
  };
}

/**
 * The owner's choice: while blocks are set (a blocker
 * stands facing its attacker), each side's creature lines --
 * the fight row nearest the middle and the creature lines behind it -- step
 * out from the middle together, so the fight row's gap across the middle
 * opens to FIGHT_GAP. They take only the spare room before the next line that
 * stays (other permanents, lands) or the band's edge: lands, other
 * permanents, the hands and the rail never move, and no line
 * comes nearer another than lines already stand. Out of combat the lines
 * are where they always were, so the cards glide back.
 */
function spreadFights(
  g: Geometry,
  slots: readonly Slot[],
  boxes: Map<string, Box>,
  rowOf: ReadonlyMap<string, RowId>,
  lines: Line[],
): void {
  if (!slots.some((slot) => slot.faces)) return;
  const front = (side: Side) => lines.find((l) => l.id === `${side}:creature-1`);
  const top = front("opponent");
  const bottom = front("viewer");
  if (!top || !bottom) return;
  const cardTop = (l: Line) => l.rect.y + (l.rect.h - g.cardH * l.scale) / 2;
  const gap = cardTop(bottom) - (cardTop(top) + g.cardH * top.scale);
  const need = Math.max(0, FIGHT_GAP * g.height - gap) / 2;
  if (need <= 0) return;
  for (const side of ["opponent", "viewer"] as const) {
    const out = side === "opponent" ? -1 : 1;
    const own = lines.filter((l) => l.side === side);
    const half = g.halves[side];
    // The creature lines (the fight row first, nearest the middle); the
    // rest -- lands, and other permanents (they never move in
    // combat) -- stay where they are.
    const moving = own.filter((l) => l.kind === "creature");
    if (moving.length === 0) continue;
    const staying = own.filter((l) => l.kind !== "creature");
    // The room: from each creature line out to the nearest line that stays
    // across from it (sharing some of its width), or to the band's edge.
    let room =
      side === "opponent"
        ? Math.min(...moving.map((l) => l.rect.y)) - half.y
        : half.y + half.h - Math.max(...moving.map((l) => l.rect.y + l.rect.h));
    for (const m of moving)
      for (const f of staying) {
        const across =
          Math.min(m.rect.x + m.rect.w, f.rect.x + f.rect.w) - Math.max(m.rect.x, f.rect.x);
        if (across <= 1e-6) continue;
        const ahead =
          side === "opponent" ? m.rect.y - (f.rect.y + f.rect.h) : f.rect.y - (m.rect.y + m.rect.h);
        if (ahead >= -1e-6) room = Math.min(room, ahead);
      }
    const d = Math.min(need, Math.max(0, room));
    if (d <= 0) continue;
    const ids = new Set(moving.map((l) => l.id));
    const moved = new Set<Box>();
    for (const [id, row] of rowOf) {
      if (!ids.has(row)) continue;
      const box = boxes.get(id)!;
      if (moved.has(box)) continue;
      moved.add(box);
      box.y += out * d;
    }
    lines.forEach((l, i) => {
      if (moving.includes(l)) lines[i] = { ...l, rect: { ...l.rect, y: l.rect.y + out * d } };
    });
  }
}

function sameBox(a: Box, b: Box): boolean {
  return (
    a.x === b.x &&
    a.y === b.y &&
    a.w === b.w &&
    a.h === b.h &&
    a.scale === b.scale &&
    a.rotation === b.rotation &&
    a.z === b.z
  );
}

function sameIds(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id, i) => id === b[i]);
}

/**
 * Every place, box and line equal to the layout before keeps
 * that layout's object (in place, in the arrays and map just built), so a
 * card nothing happened to is the same Slot and Box as last time.
 */
function keepUnchanged(
  before: Pick<Layout, "slots" | "boxes" | "lines">,
  slots: Slot[],
  boxes: Map<string, Box>,
  lines: Line[],
): void {
  const wasSlot = new Map(before.slots.map((slot) => [slot.ids[0]!, slot]));
  slots.forEach((slot, i) => {
    const was = wasSlot.get(slot.ids[0]!);
    if (
      !was ||
      was.row !== slot.row ||
      was.faces !== slot.faces ||
      !sameIds(was.ids, slot.ids) ||
      !sameIds(was.attached, slot.attached) ||
      !sameBox(was.box, slot.box)
    )
      return;
    slots[i] = was;
    for (const id of slot.ids) boxes.set(id, was.box);
    for (const id of slot.attached) boxes.set(id, was.box);
  });
  // The hands' boxes, one by one (a slot's are kept above).
  for (const [id, box] of boxes) {
    const was = before.boxes.get(id);
    if (was && was !== box && sameBox(was, box)) boxes.set(id, was);
  }
  const wasLine = new Map(before.lines.map((line) => [line.id, line]));
  lines.forEach((line, i) => {
    const was = wasLine.get(line.id);
    if (
      was &&
      was.side === line.side &&
      was.kind === line.kind &&
      was.scale === line.scale &&
      Boolean(was.shared) === Boolean(line.shared) &&
      was.rect.x === line.rect.x &&
      was.rect.y === line.rect.y &&
      was.rect.w === line.rect.w &&
      was.rect.h === line.rect.h
    )
      lines[i] = was;
  });
}
