// The reading card: a hand card pointed at, large enough to read.

import type { Reading } from "../card/ReadingCard";
import type { Layout } from "./layoutTypes";
import type { BoardHandCard, OpponentHandCard } from "./boardTypes";
import type { PayMark } from "../casting/payPicks";
import type { Side } from "./sizes";
import { costChange } from "../card/ManaCost";
import { handReadBox } from "../motion/motion";
import { handKeep } from "./companion";
import { figure, lookOf, shortType } from "../card/CardFace";

/** Spec 0094 -- how much higher 0061's discard pick lifts a hand card (game.css `.bf-picked`). */
const PICK_LIFT = 0.08;

/** The hand card being read, and where its reading card goes. */
export function readingOf({
  result,
  pointed,
  hand,
  castFromHand,
  act,
  handCosts,
  keepRight,
  artUrl,
  opponentHand,
}: {
  result: Layout | null;
  pointed: string | null;
  hand: readonly BoardHandCard[];
  castFromHand: string | null;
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
  handCosts: ReadonlyMap<string, string> | undefined;
  keepRight: Record<Side, number> | undefined;
  artUrl: (art: string) => string;
  opponentHand: readonly OpponentHandCard[];
}): Reading | null {
  if (!result || !pointed) return null;
  const g = result.geometry;
  // Spec 0174 (E0 0.4) -- not for the hand card shown as the big casting card.
  const mine = hand.find((card) => card.id === pointed && card.id !== castFromHand);
  if (mine) {
    const rest = result.boxes.get(mine.id);
    if (!rest) return null;
    const a = act([mine.id], true);
    const now = handCosts?.get(mine.id) ?? null;
    const change = costChange(now, mine.manaCost);
    return {
      id: mine.id,
      side: "viewer",
      box: handReadBox(
        rest,
        g,
        "viewer",
        handKeep(g, "viewer", keepRight?.viewer),
        a.data["data-picked"] ? PICK_LIFT : 0,
      ),
      cardH: g.cardH,
      cardW: g.cardW,
      name: mine.name,
      art: mine.art ? artUrl(mine.art) : null,
      cost: change && now ? now : null,
      change,
      className: a.className,
      breathes: a.breathing && !a.pay && !a.still,
      pay: a.pay ? a.pay.tone : null,
      seen: !!mine.seen,
      face: {
        name: mine.name,
        look: lookOf(mine.kind, mine.types),
        type: shortType(mine.types),
        pt: figure(mine),
        art: mine.art ? artUrl(mine.art) : null,
        crop: mine.crop ? artUrl(mine.crop) : null,
        faceDown: false,
        side: "viewer",
        cost: now ?? mine.manaCost ?? null,
        costChange: change,
        costFirst: true,
      },
    };
  }
  const theirs = opponentHand.find((card) => card.id === pointed && card.shown);
  const shown = theirs?.shown;
  const rest = theirs && result.boxes.get(theirs.id);
  if (!theirs || !shown || !rest) return null;
  return {
    id: theirs.id,
    side: "opponent",
    box: handReadBox(rest, g, "opponent", handKeep(g, "opponent", keepRight?.opponent)),
    cardH: g.cardH,
    cardW: g.cardW,
    name: shown.name,
    art: shown.art ? artUrl(shown.art) : null,
    cost: null,
    change: null,
    className: "",
    breathes: false,
    pay: null,
    seen: !!shown.seen,
    face: {
      name: shown.name,
      look: lookOf(shown.kind, shown.types),
      type: shortType(shown.types),
      pt: figure(shown),
      art: shown.art ? artUrl(shown.art) : null,
      crop: shown.crop ? artUrl(shown.crop) : null,
      faceDown: false,
      side: "opponent",
      cost: shown.manaCost ?? null,
    },
  };
}
