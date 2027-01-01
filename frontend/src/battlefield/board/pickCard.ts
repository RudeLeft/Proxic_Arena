// A click on a card, a pile or a player.

import type { Decision, DecisionOption } from "../../match/decision";
import type { Dispatch, RefObject, SetStateAction } from "react";
import { dealClick, dealIds, type Dealing } from "../casting/dealing";
import { type PayMark, paysMana, withoutPick, withPick } from "../casting/payPicks";
import { pileToPay } from "../casting/payPile";
import { clickOn, type Question } from "./interaction";
import {
  type CombatPlan,
  DECLARE_KINDS,
  combatTargets,
  onlyTarget,
  planAnswer,
  planFor,
  toggleSelected,
} from "../casting/combatPlan";
import type { Snapshot } from "../../match/board";
import type { Box } from "./layoutTypes";
import type { MatchState } from "../../match/state";
import {
  isWrongClick,
  missingWords,
  nothingWords,
  targetTakeBack,
  wrongWords,
} from "../casting/choosing";
import { DISCARD_KIND, discardCount, togglePick } from "../casting/discard";
import { nameOf } from "../plate/seats";
import { othersMove, passingOf } from "../plate/steadyAct";

/** What one click means right now. */
export function pickCard({
  decision,
  answered,
  dealing,
  objectId,
  members,
  setDealt,
  dealKey,
  dealClicks,
  setSelected,
  setOffer,
  setWhy,
  wrong,
  setWrong,
  payPicks,
  setHeldPicks,
  answer,
  question,
  setDiscardPick,
  nameCardRef,
  planRef,
  pileRef,
  aimAt,
  refusedWhilePaused,
  marked,
  planHandled,
  setMarked,
  setCombatNote,
  board,
  lastTarget,
  atRef,
  castFrom,
  setInspecting,
  setNothing,
  gameAsking,
}: {
  decision: Decision | null;
  answered: RefObject<number | null>;
  dealing: Dealing | null;
  objectId: string;
  members: readonly string[] | undefined;
  setDealt: Dispatch<SetStateAction<{ key: string; clicks: string[] }>>;
  dealKey: string;
  dealClicks: string[];
  setSelected: (next: SetStateAction<string | null>) => void;
  setOffer: (next: SetStateAction<DecisionOption[] | null>) => void;
  setWhy: Dispatch<SetStateAction<{ objectId: string; text: string } | null>>;
  wrong: { objectId: string; n: number } | null;
  setWrong: Dispatch<SetStateAction<{ objectId: string; text: string; n: number } | null>>;
  payPicks: ReadonlyMap<string, PayMark>;
  setHeldPicks: Dispatch<SetStateAction<ReadonlyMap<string, PayMark>>>;
  answer: (actionId: string | null) => boolean;
  question: Question | null;
  setDiscardPick: Dispatch<SetStateAction<string[]>>;
  nameCardRef: RefObject<(objectId: string) => void>;
  planRef: RefObject<CombatPlan | null>;
  /** The pile of lands paying for what is being cast. */
  pileRef: RefObject<ReadonlySet<string> | null>;
  aimAt: Set<string> | null;
  refusedWhilePaused: () => boolean;
  marked: string[];
  planHandled: RefObject<number | null>;
  setMarked: Dispatch<SetStateAction<string[]>>;
  setCombatNote: Dispatch<SetStateAction<string | null>>;
  board: Snapshot | null;
  lastTarget: RefObject<string | null>;
  atRef: RefObject<((objectId: string) => Box | null) | null>;
  castFrom: RefObject<{ id: string; box: Box } | null>;
  setInspecting: Dispatch<SetStateAction<string | null>>;
  setNothing: Dispatch<SetStateAction<{ objectId: string; n: number; text: string } | null>>;
  gameAsking: MatchState["asking"];
}) {
  // The answer is on its way: the table holds too.
  if (decision && answered.current === decision.decisionId) return;
  // Sends the selected creatures to what they attack or block.
  const sendThere = (creatures: readonly string[], targets: readonly string[]) => {
    // Paused: stay selected.
    if (!decision || refusedWhilePaused()) return;
    const move = planAnswer(decision, planFor(decision, creatures, targets));
    planRef.current = move.plan;
    planHandled.current = move.plan ? decision.decisionId : null;
    setSelected(null);
    setOffer(null);
    setMarked(move.left);
    setCombatNote(
      move.left.length > 0
        ? (move.why ?? `${nameOf(board, move.left[0]!)} can't go there. Still chosen.`)
        : null,
    );
    if (move.answer) answer(move.answer);
  };
  // "Which mana?" is open for this land: another click on it changes nothing.
  if (decision?.kind === "chooseManaAbility" && question?.onBoard.has(objectId)) return;
  // The owner's choice: dealing damage: a blocker, a target or a
  // life total clicked gets 1 more, while any is left.
  if (dealing) {
    const ids = dealIds(dealing);
    const hit = [objectId, ...(members ?? [])].find((id) => ids.has(id));
    if (hit) {
      setDealt({ key: dealKey, clicks: dealClick(dealing, dealClicks, hit) });
      setSelected(null);
      setOffer(null);
      setWhy(null);
      setWrong(null);
      return;
    }
  }
  // A card picked to pay a cost, clicked again: taken back.
  const back = payPicks.get(objectId);
  if (back) {
    setSelected(null);
    setOffer(null);
    setWhy(null);
    if (answer(back.actionId)) setHeldPicks(withoutPick(payPicks, objectId));
    return;
  }
  // The owner's choice: a chosen target clicked again: taken back.
  const untarget = targetTakeBack(decision, members && members.length > 0 ? members : [objectId]);
  if (untarget) {
    setSelected(null);
    setOffer(null);
    setWhy(null);
    setWrong(null);
    answer(untarget);
    return;
  }
  // Discarding to hand size: a click only picks
  // the card (red outline); the act button discards it.
  if (decision?.kind === DISCARD_KIND && question?.onBoard.has(objectId)) {
    setDiscardPick((picked) => togglePick(picked, objectId, discardCount(decision)));
    setSelected(null);
    setOffer(null);
    setWhy(null);
    return;
  }
  if (decision?.kind === "chooseCardName" && decision.arrange?.name) {
    nameCardRef.current(objectId);
    return;
  }
  if (decision && DECLARE_KINDS.has(decision.kind) && !planRef.current) {
    const ids = members && members.length > 0 ? members : [objectId];
    // Pointed at a target: the selection goes there. An attacker none of them can block does not
    // glow; clicked anyway, the game says why.
    const targets = aimAt && board ? combatTargets(decision, board) : null;
    const there = ids.filter((id) => aimAt?.has(id));
    const pointed = there.length > 0 ? there : ids.filter((id) => targets?.has(id));
    if (pointed.length > 0) {
      sendThere(marked, pointed);
      return;
    }
    const next = toggleSelected(decision, ids, marked);
    const only = onlyTarget(decision, board);
    if (next && only && next.length > marked.length) {
      sendThere(next, [only]);
      return;
    }
    if (next) {
      setMarked(next);
      setCombatNote(null);
      setSelected(null);
      setOffer(null);
      setWhy(null);
      return;
    }
  }
  // A cost asked right after a target (Wirewood
  // Symbiote: untap a creature, then return an Elf): a click on a pile
  // takes another of its cards than the one just targeted, when it can.
  if (
    decision?.kind.startsWith("Cost") &&
    members &&
    members.length > 1 &&
    objectId === lastTarget.current
  ) {
    const other = members.find((id) => id !== objectId && question?.onBoard.has(id));
    if (other) objectId = other;
  }
  if (decision?.kind === "chooseTargetsFor") lastTarget.current = objectId;
  // The second click of a double click on a card just played: the game is already asking about it,
  // and its modes are chosen in their own window.
  if (
    decision?.kind !== "chooseSpellAbilityToPlay" &&
    objectId === castFrom.current?.id &&
    (decision?.kind === "chooseModeForAbility" || !question?.onBoard.has(objectId))
  )
    return;
  // The owner's choice: a hand card you can't pay for shakes and says how much mana is missing;
  // clicked again while it says so, it is tried anyway (it may be paid in another way).
  const offered = question?.onBoard.get(objectId) ?? [];
  if (
    decision?.kind === "chooseSpellAbilityToPlay" &&
    offered.length > 0 &&
    offered.every((o) => !o.payable) &&
    wrong?.objectId !== objectId &&
    board?.hand.some((c) => c.id === objectId)
  ) {
    setSelected(null);
    setOffer(null);
    setWhy(null);
    setNothing(null);
    setWrong({ objectId, text: missingWords(offered), n: (wrong?.n ?? 0) + 1 });
    return;
  }
  const result = clickOn(question, objectId, decision?.notNow?.[objectId]?.length ?? 0);
  // Where a card rose from, if this click casts it.
  const box = result.kind === "select" ? null : atRef.current?.(objectId);
  if (box) castFrom.current = { id: objectId, box };
  const reason = result.kind === "select" ? decision?.unavailable[objectId] : undefined;
  setWhy(reason ? { objectId, text: reason } : null);
  if (result.kind === "answer") {
    setWrong(null);
    // The card picked is marked at once, before the game asks again.
    const pickedId = decision?.options.find((o) => o.actionId === result.actionId)?.objectId;
    pileRef.current = decision ? pileToPay(decision, members, board) : null;
    if (answer(result.actionId) && decision?.picking && pickedId)
      setHeldPicks(withPick(payPicks, decision.picking, pickedId, paysMana(decision)));
    return;
  }
  // The owner's choice: a card on the stack or on the battlefield with nothing to do, and no reason
  // or greyed ability to show, opens its close look.
  if (
    result.kind === "select" &&
    (objectId.startsWith("stack:") ||
      (!reason &&
        !decision?.notNow?.[objectId]?.length &&
        !isWrongClick(decision, question?.onBoard, objectId) &&
        board?.battlefield.some((c) => c.id === objectId)))
  ) {
    setSelected(null);
    setInspecting(objectId);
    return;
  }
  // The owner's choice: the game is asking for a choice and this
  // is not one: a shake, then the game's reason at the card; the picks
  // so far are kept and nothing is answered.
  if (result.kind === "select" && isWrongClick(decision, question?.onBoard, objectId)) {
    setSelected(null);
    setOffer(null);
    setWhy(null);
    setNothing(null);
    setWrong((previous) => ({
      objectId,
      text: wrongWords(decision, objectId),
      n: (previous?.n ?? 0) + 1,
    }));
    return;
  }
  // A card with nothing to do is only highlighted: no window
  // . Right-click is the close look.
  setSelected(objectId);
  setOffer(result.kind === "offer" ? result.options : null);
  // And says so, briefly, when nothing else will
  // (no reason to show, no greyed abilities).
  // The owner's choice: its words say whose move it is: the
  // other player's when nothing is asked of you and your own turn is not
  // passing for you (the act button's "Bob's move", ActBar `waiting`).
  const theirMove =
    !decision &&
    !!board &&
    !board.spectator &&
    !(passingOf(board, board.seat) && !othersMove(board, board.seat, gameAsking));
  setNothing(
    result.kind === "select" && !reason && (decision?.notNow?.[objectId]?.length ?? 0) === 0
      ? (previous) => ({
          objectId,
          n: (previous?.n ?? 0) + 1,
          text: nothingWords(decision, objectId, theirMove),
        })
      : null,
  );
}
