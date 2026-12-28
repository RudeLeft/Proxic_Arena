// What each card on the table can do right now: choosable, dimmed, glowing, picked.

import type { PayMark } from "../casting/payPicks";
import { actHandlers } from "./cardClicks";

/** How a card stands and answers, by its ids. */
export function cardActs({
  choosable,
  unpayable,
  selected,
  targeted,
  lifted,
  liftedTheirs,
  sourceTheirs,
  chosenTargets,
  lit,
  pointedPair,
  marked,
  picked,
  payPicks,
  gems,
  shake,
  focusTheirs,
  targetShares,
  onPick,
  onInspect,
}: {
  choosable: ReadonlySet<string> | undefined;
  unpayable: ReadonlySet<string> | undefined;
  selected: string | null | undefined;
  targeted: Set<string>;
  lifted: Set<string>;
  liftedTheirs: string | null;
  sourceTheirs: Set<string>;
  chosenTargets: ReadonlySet<string> | undefined;
  lit: ReadonlySet<string> | undefined;
  pointedPair: string | null;
  marked: readonly string[] | undefined;
  picked: ReadonlySet<string> | undefined;
  payPicks: ReadonlyMap<string, PayMark> | undefined;
  gems: ReadonlyMap<string, number> | undefined;
  shake: { objectId: string; n: number } | null;
  focusTheirs: boolean;
  targetShares: Map<string, number>;
  onPick: ((objectId: string, members?: readonly string[]) => void) | undefined;
  onInspect: ((objectId: string) => void) | undefined;
}) {
  const pickOf = (ids: readonly string[]) => ids.find((id) => choosable?.has(id)) ?? ids[0]!;
  return (ids: readonly string[], inHand = false) => {
    const id = pickOf(ids);
    const canChoose = ids.some((one) => choosable?.has(one));
    // §7.54, owner 2026-11-05 ("dimmed, no glow"): a hand card Forge
    // says cannot be paid for right now is dimmed and does not breathe,
    // but stays clickable -- Forge has the last word. It used to be
    // dimmed only when NOT choosable, which a hand card never is, so the
    // mark never showed. Elsewhere on the board the old rule stands.
    const dim = inHand
      ? canChoose &&
        ids.some((one) => unpayable?.has(one)) &&
        !ids.some((one) => choosable?.has(one) && !unpayable?.has(one))
      : !canChoose && ids.some((one) => unpayable?.has(one));
    const isSelected = ids.some((one) => one === selected);
    const isTargeted = ids.some((one) => targeted.has(one));
    const isLifted = ids.some((one) => lifted.has(one));
    const liftedTheirsHere =
      (liftedTheirs !== null && ids.includes(liftedTheirs)) ||
      ids.some((one) => sourceTheirs.has(one));
    const isChosen = ids.some((one) => chosenTargets?.has(one));
    const isLit = ids.some((one) => lit?.has(one));
    const isPairPointed = pointedPair !== null && ids.includes(pointedPair);
    // W-14: how many of these are selected for the attack or block.
    const marks = marked ? ids.filter((one) => marked.includes(one)).length : 0;
    const isPicked = ids.some((one) => picked?.has(one));
    const pay = ids.map((one) => payPicks?.get(one)).find((mark) => mark !== undefined);
    // Spec 0175 (Decision 36) -- chosen: a gold edge and the gold gem.
    const gem = ids.map((one) => gems?.get(one)).find((n) => n !== undefined);
    // Spec 0176 -- an attacker or blocker selected keeps combat's own ring:
    // its gem, no gold edge. A wrong click shakes the card.
    const shaking = shake && ids.includes(shake.objectId) ? ` bf-shake-${shake.n % 2}` : "";
    return {
      className: `${shaking}${gem !== undefined && !marks ? " bf-gem-chosen" : ""}${canChoose && !dim ? " bf-choosable" : ""}${isSelected ? " bf-selected" : ""}${dim ? " bf-unpayable" : ""}${isTargeted ? " bf-targeted" : ""}${isLifted ? " bf-lifted" : ""}${liftedTheirsHere ? " bf-lifted-theirs" : ""}${isChosen ? " bf-chosen-target" : ""}${marks ? " bf-marked" : ""}${isLit ? " bf-lit" : ""}${isPicked ? " bf-picked" : ""}${pay ? ` bf-pay-picked bf-pay-${pay.tone}` : ""}`,
      marks,
      chosen: isChosen,
      gem,
      // Spec 0190 (Decision 62) -- the pointer goes on it: a target of the
      // stack item in focus, or one you have chosen for your own spell.
      targeted: isTargeted || isChosen,
      // Spec 0100, item 7 / 0190 -- in the other player's red (one
      // you chose is yours: gold).
      theirs: isTargeted && !isChosen && focusTheirs,
      // Spec 0100, item 4 -- its share of divided damage, beside the pointer.
      share:
        isTargeted && !isChosen
          ? ids.map((one) => targetShares.get(one)).find((n) => n !== undefined)
          : undefined,
      pay,
      // Spec 0090 (2) -- it breathes "you can pick this" (the soft layer,
      // Breath): choosable and not dimmed (a tab, always then). A card
      // picked to pay holds still, and one picked or marked -- except a
      // flyer, whose hover and breath went on: as the CSS before 0090 had it.
      breathing: canChoose && !dim,
      still: marks > 0 || isPicked,
      data: {
        "data-choosable": canChoose ? "true" : undefined,
        "data-selected": isSelected ? "true" : undefined,
        "data-marked": marks ? String(marks) : undefined,
        "data-unpayable": dim ? "true" : undefined,
        "data-chosen-target": isChosen ? "true" : undefined,
        "data-gem": gem !== undefined ? String(gem) : undefined,
        "data-lit": isLit ? "true" : undefined,
        "data-picked": isPicked ? "true" : undefined,
        "data-pay-picked": pay ? pay.word : undefined,
        "data-lifted": isLifted ? "true" : undefined,
        "data-lifted-tone": liftedTheirsHere ? "theirs" : undefined,
        "data-pair-pointed": isPairPointed ? "true" : undefined,
      },
      /** Spec 0096 -- the one a click picks (a pile's first choosable member, else its lead). */
      pickId: id,
      handlers: actHandlers(id, ids, onPick, onInspect),
    };
  };
}
