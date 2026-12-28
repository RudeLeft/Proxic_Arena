// Every card on the table and in the hands, where it sits and as it is drawn.

import type { Box, Layout } from "./layoutTypes";
import type { Dispatch, ReactNode, RefObject, SetStateAction } from "react";
import {
  type Drawing,
  type Item,
  marksOnly,
  sameIds,
  tableCard,
  type TableCardKey,
} from "./tableCard";
import type { BoardCard, BoardHandCard, CombatView, OpponentHandCard } from "./boardTypes";
import type { PayMark } from "../casting/payPicks";
import type { GoneMark } from "../card/CardBadges";
import type { Drawn } from "../motion/drawn";
import { sameContent } from "./sameProps";
import { shownShare, type TargetRef } from "../motion/arcs";
import { HAND_ORIGIN, OPPONENT_HAND_ORIGIN, TAPPED_ORIGIN } from "./sizes";
import { lookOf } from "../card/CardFace";
import { refKey } from "../casting/stackBeam";
import { handCard, type HandCardKey, theirHandCard, type TheirHandCardKey } from "./handCard";
import { handRiseBox } from "../motion/motion";

/** The cards the table draws, in its order. */
export function tableItems({
  result,
  viewerSeat,
  drawings,
  combat,
  aimed,
  byId,
  act,
  flyingOnto,
  zzStep,
  goneMarks,
  dropGoneMark,
  pinned,
  artUrl,
  onPick,
  pickNow,
  onInspect,
  inspectNow,
  setAimed,
  setPointedPair,
  hand,
  castFromHand,
  pointed,
  liftHand,
  handCosts,
  setPointed,
  opponentHand,
  onOpponentHand,
}: {
  result: Layout | null;
  viewerSeat: number;
  drawings: RefObject<Map<string, Drawing>>;
  combat: CombatView | null | undefined;
  aimed: string | null;
  byId: Map<string, BoardCard>;
  act: (
    ids: readonly string[],
    inHand?: boolean,
  ) => {
    className: string;
    marks: number;
    chosen: boolean;
    gem: number | undefined;
    targeted: boolean;
    theirs: boolean;
    share: number | undefined;
    pay: PayMark | undefined;
    breathing: boolean;
    still: boolean;
    data: {
      "data-choosable": string | undefined;
      "data-selected": string | undefined;
      "data-marked": string | undefined;
      "data-unpayable": string | undefined;
      "data-chosen-target": string | undefined;
      "data-gem": string | undefined;
      "data-lit": string | undefined;
      "data-picked": string | undefined;
      "data-pay-picked": string | undefined;
      "data-lifted": string | undefined;
      "data-lifted-tone": string | undefined;
      "data-pair-pointed": string | undefined;
    };
    pickId: string;
    handlers: {
      onClick: (() => void) | undefined;
      onContextMenu: ((event: { preventDefault: () => void }) => void) | undefined;
    };
  };
  flyingOnto: string | null;
  zzStep: boolean;
  goneMarks: ReadonlyMap<string, readonly GoneMark[]>;
  dropGoneMark: (key: string) => void;
  pinned: Map<string, Box> | null;
  artUrl: (art: string) => string;
  onPick: ((objectId: string, members?: readonly string[]) => void) | undefined;
  pickNow: (objectId: string, members?: readonly string[]) => void | undefined;
  onInspect: ((objectId: string) => void) | undefined;
  inspectNow: (objectId: string) => void | undefined;
  setAimed: Dispatch<SetStateAction<string | null>>;
  setPointedPair: Dispatch<SetStateAction<string | null>>;
  hand: readonly BoardHandCard[];
  castFromHand: string | null;
  pointed: string | null;
  liftHand: string | null;
  handCosts: ReadonlyMap<string, string> | undefined;
  setPointed: Dispatch<SetStateAction<string | null>>;
  opponentHand: readonly OpponentHandCard[];
  onOpponentHand: (() => void) | undefined;
}) {
  if (!result) return [];
  const g = result.geometry;
  const sideOf = (seat: number) => (seat === viewerSeat ? "viewer" : "opponent");
  const out: Item[] = [];
  const was = drawings.current;
  const now = new Map<string, Drawing>();
  drawings.current = now;
  const kept = <K,>(
    name: string,
    key: K,
    make: (key: K) => { drawn: Drawn; content: ReactNode },
    id: string,
    ids: string[],
    box: Box,
    origin: { x: number; y: number },
  ): Item => {
    const before = was.get(name);
    const made: Drawing =
      before && before.make === make && sameContent(before.key, key)
        ? before
        : { key, make, ...make(key), item: null };
    now.set(name, made);
    const item = made.item;
    if (item && item.box === box && item.origin === origin && sameIds(item.ids, ids)) return item;
    made.item = { id, ids, box, origin, drawn: made.drawn, content: made.content };
    return made.item;
  };

  // Owner 2026-11-01 (item 3) -- rows whose cards overlap: a flyer there
  // only bobs (no sway into the next card).
  const crowded = new Set<string>();
  const byRow = new Map<string, Box[]>();
  for (const slot of result.slots) {
    const boxes = byRow.get(slot.row) ?? [];
    boxes.push(slot.box);
    byRow.set(slot.row, boxes);
  }
  for (const [row, boxes] of byRow) {
    const sorted = [...boxes].sort((a, b) => a.x - b.x);
    if (sorted.some((box, i) => i > 0 && box.x - sorted[i - 1]!.x < sorted[i - 1]!.w * 0.98))
      crowded.add(row);
  }

  // Spec 0059 item 9, spec 0063 -- what each unblocked attacker attacks (a
  // blocked one hits its blockers, spec 0037): its words, and its line on
  // pointing. Every attacker answers pointing, blocked ones too.
  const blockedIds = new Set((combat?.blocks ?? []).map((b) => b.attacker));
  const aims = new Map<string, TargetRef>();
  const attacks = new Map<string, TargetRef>();
  for (const a of combat?.attackers ?? []) {
    attacks.set(a.id, a.target);
    if (!blockedIds.has(a.id)) aims.set(a.id, a.target);
  }
  // Spec 0063 (R2) -- what is attacked glows; brighter while an attacker
  // aimed at it is pointed at, and the pointed blocked attacker's
  // blockers light up blue.
  const leadOf = new Map<string, string>();
  for (const slot of result.slots) for (const id of slot.ids) leadOf.set(id, slot.ids[0]!);
  const attacked = new Set<string>();
  const hot = new Set<string>();
  for (const [id, target] of aims) {
    if (!("object" in target)) continue;
    attacked.add(target.object);
    if (aimed !== null && leadOf.get(id) === aimed) hot.add(target.object);
  }
  const litBlockers = new Set<string>();
  for (const b of combat?.blocks ?? []) {
    if (aimed !== null && leadOf.get(b.attacker) === aimed) litBlockers.add(b.blocker);
  }
  for (const slot of result.slots) {
    const lead = byId.get(slot.ids[0]!)!;
    // Spec 0079 (owner) -- a held spot: the place of a permanent gone while
    // a spell still aims at it. A dashed outline with its name faint inside;
    // nothing to click, nothing slides into it.
    if (lead.held) {
      const of = lead.id.slice("held:".length);
      const name = lead.known && !lead.faceDown ? lead.name : "";
      out.push({
        id: lead.id,
        ids: [lead.id],
        box: slot.box,
        origin: TAPPED_ORIGIN,
        drawn: {
          name,
          look: lookOf(lead.kind, lead.types),
          type: "",
          pt: "",
          art: null,
          faceDown: false,
          known: false,
          side: slot.row.startsWith("viewer") ? "viewer" : sideOf(lead.seat),
        },
        content: (
          <div className="bf-held" data-held={of}>
            {name && <span className="bf-held-name">{name}</span>}
          </div>
        ),
      });
      continue;
    }
    const count = slot.ids.length;
    const side = slot.row.startsWith("viewer") ? "viewer" : sideOf(lead.seat);
    const attached = slot.attached.map((id) => byId.get(id)!);
    const attacker = slot.ids.map((id) => attacks.get(id)).find((t) => t !== undefined);
    const glows = slot.ids.some((id) => attacked.has(id));
    const leadAct = act(slot.ids);
    // Spec 0096 -- everything this card's drawing is made from; the same as
    // last update, it is the same drawing (and React skips it).
    const key: TableCardKey = {
      lead,
      attached,
      row: slot.row,
      blocks: slot.faces ?? lead.blocks,
      // Spec 0073 -- a card cast onto its twins counts once its flight has
      // landed on the pile, never before.
      count,
      shownCount:
        flyingOnto !== null && flyingOnto !== lead.id && slot.ids.includes(flyingOnto)
          ? count - 1
          : count,
      side,
      ids: slot.ids,
      act: marksOnly(leadAct),
      tags: attached.map((card) => marksOnly(act([card.id]))),
      crowded: crowded.has(slot.row),
      aims: attacker ? refKey(attacker) : undefined,
      aimedHere: attacker !== undefined && aimed === lead.id,
      attacked: glows ? (slot.ids.some((id) => hot.has(id)) ? "hot" : "true") : undefined,
      pointedBlocker: slot.ids.some((id) => litBlockers.has(id)),
      shown: lead.attacking || lead.blocking ? shownShare(result.slots, lead.id) : 1,
      zzStep,
      gone: goneMarks.get(lead.id),
      onGone: dropGoneMark,
      drawnH: (pinned?.get(lead.id) ?? slot.box).h,
      artUrl,
      onPick: onPick ? pickNow : undefined,
      onInspect: onInspect ? inspectNow : undefined,
      setAimed,
      setPaired: setPointedPair,
      viewerSeat,
    };
    out.push(
      kept(
        `t:${lead.id}`,
        key,
        tableCard,
        lead.id,
        [...slot.ids, ...slot.attached],
        pinned?.get(lead.id) ?? slot.box,
        TAPPED_ORIGIN,
      ),
    );
  }

  for (const card of hand) {
    const rest = result.boxes.get(card.id);
    if (!rest) continue;
    // Spec 0094 -- pointed at, it only rises a little; the reading card
    // above the fan shows the whole card (ReadingCard, below).
    // Spec 0174 (E0 0.4) -- the hand card being shown as the big casting
    // card neither rises nor has a reading card: it is drawn once, there.
    const zoomed = card.id !== castFromHand && (pointed === card.id || liftHand === card.id);
    const key: HandCardKey = {
      card,
      // Owner 2026-10-21: the cost the cast would take right now when
      // Forge has said (you hold priority), the printed cost otherwise.
      now: handCosts?.get(card.id) ?? null,
      zoomed,
      act: marksOnly(act([card.id], true)),
      artUrl,
      onPick: onPick ? pickNow : undefined,
      onInspect: onInspect ? inspectNow : undefined,
      setPointed,
      drawnH: (zoomed ? handRiseBox(rest, g) : rest).h,
    };
    out.push(
      kept(
        `h:${card.id}`,
        key,
        handCard,
        card.id,
        [card.id],
        zoomed ? handRiseBox(rest, g) : rest,
        HAND_ORIGIN,
      ),
    );
  }

  // Spec 0031 — the opponent's hand: backs, and any card shown to you.
  // Clicking it opens the shown cards, as the plate's Hand tile did.
  opponentHand.forEach((card, i) => {
    const rest = result.boxes.get(card.id);
    if (!rest) return;
    // Spec 0071, item 2, as spec 0094 has it -- a card you may see comes
    // down a little while pointed at, and the reading card under their
    // hand shows the whole card; a hidden back never moves.
    const slid = !!card.shown && pointed === card.id;
    const key: TheirHandCardKey = {
      card,
      nth: i,
      of: opponentHand.length,
      slid,
      artUrl,
      onOpponentHand,
      setPointed,
      drawnH: (slid ? handRiseBox(rest, g, "opponent") : rest).h,
    };
    out.push(
      kept(
        `o:${card.id}`,
        key,
        theirHandCard,
        card.id,
        [card.id],
        slid ? handRiseBox(rest, g, "opponent") : rest,
        OPPONENT_HAND_ORIGIN,
      ),
    );
  });
  return out;
}
