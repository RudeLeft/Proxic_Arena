// One card in a hand, yours or the other player's.

import type { ReactNode } from "react";
import cardBack from "../../assets/card-back.webp";
import { costChange } from "../card/ManaCost";
import { PaySign } from "../casting/PaySign";
import { PickGem } from "../casting/PickGem";
import { actHandlers } from "./cardClicks";
import { SeenMark, sigilH } from "../sigils/SigilParts";
import { Breath } from "../motion/Breath";
import type { BoardHandCard, OpponentHandCard } from "./boardTypes";
import { CardFace, figure, lookOf, shortType } from "../card/CardFace";
import { seenClear } from "../card/ReadingCard";
import type { Drawn } from "../motion/drawn";
import { enteredByMoving, reallyMoved } from "./stillPointer";
import type { Marks } from "./tableCard";

type SetPointed = (next: string | null | ((now: string | null) => string | null)) => void;

/** Everything a card in your hand is drawn from (see TableCardKey). */
export interface HandCardKey {
  card: BoardHandCard;
  now: string | null;
  zoomed: boolean;
  act: Marks;
  artUrl: (art: string) => string;
  onPick: ((objectId: string, members?: readonly string[]) => void) | undefined;
  onInspect: ((objectId: string) => void) | undefined;
  setPointed: SetPointed;
  /** Its height as drawn: the seen eye's size (sigilH). */
  drawnH: number;
}

/** A card in your hand, from its key alone. */
export function handCard(k: HandCardKey): { drawn: Drawn; content: ReactNode } {
  const { card, now, zoomed } = k;
  const look = lookOf(card.kind, card.types);
  const pt = figure(card);
  const drawn: Drawn = {
    name: card.name,
    look,
    type: shortType(card.types),
    pt,
    art: card.art ? k.artUrl(card.art) : null,
    crop: card.crop ? k.artUrl(card.crop) : null,
    ...(card.rulesText && !card.art ? { text: card.rulesText } : {}),
    faceDown: false,
    side: "viewer",
    cost: now ?? card.manaCost ?? null,
    costChange: costChange(now, card.manaCost),
    costFirst: true,
    covered: true,
  };
  const handBreathes = k.act.breathing && !k.act.pay && !k.act.still;
  const show = () => k.setPointed(card.id);
  const hide = () => k.setPointed((was) => (was === card.id ? null : was));
  return {
    drawn,
    content: (
      <>
        <button
          type="button"
          className={`bf-card bf-hand bf-look-${look}${k.act.className}${handBreathes ? " bf-breathes" : ""}`}
          {...k.act.data}
          {...actHandlers(k.act.pickId, [card.id], k.onPick, k.onInspect)}
          data-object-id={card.id}
          data-seen={card.seen ? "true" : undefined}
          {...seenClear(!!card.seen && !k.act.pay, k.drawnH, "top-left")}
          data-zone="viewer:hand"
          data-controller="viewer"
          data-face="up"
          data-zoomed={zoomed ? "true" : undefined}
          // The owner's choice: the next card sliding under a still mouse stays small.
          onPointerEnter={(event) => enteredByMoving(event) && show()}
          onPointerMove={() => reallyMoved() && show()}
          onPointerLeave={hide}
          onFocus={show}
          onBlur={hide}
        >
          <CardFace {...drawn} />
        </button>
        {handBreathes && <Breath />}
        {k.act.gem !== undefined && <PickGem n={k.act.gem} corner="top" />}
        {k.act.pay ? (
          <PaySign tone={k.act.pay.tone} corner="top-left" />
        ) : (
          // The other player has seen this card -- the eye on its mark tile,
          // until it leaves your hand.
          card.seen && <SeenMark h={sigilH(k.drawnH)} corner="top-left" />
        )}
      </>
    ),
  };
}

/** Everything a card in the other player's hand is drawn from. */
export interface TheirHandCardKey {
  card: OpponentHandCard;
  nth: number;
  of: number;
  slid: boolean;
  artUrl: (art: string) => string;
  onOpponentHand: (() => void) | undefined;
  setPointed: SetPointed;
  /** Its height as drawn: the seen eye's size (sigilH). */
  drawnH: number;
}

/** A card in the other player's hand, from its key alone. */
export function theirHandCard(k: TheirHandCardKey): { drawn: Drawn; content: ReactNode } {
  const { card, slid } = k;
  const shown = card.shown;
  const show = () => k.setPointed(card.id);
  const hide = () => k.setPointed((was) => (was === card.id ? null : was));
  const drawn: Drawn = shown
    ? {
        name: shown.name,
        look: lookOf(shown.kind, shown.types),
        type: shortType(shown.types),
        pt: figure(shown),
        covered: true,
        art: shown.art ? k.artUrl(shown.art) : null,
        crop: shown.crop ? k.artUrl(shown.crop) : null,
        ...(shown.rulesText && !shown.art ? { text: shown.rulesText } : {}),
        faceDown: false,
        side: "opponent",
        cost: shown.manaCost ?? null,
      }
    : {
        name: "",
        look: "artifact",
        type: "",
        pt: "",
        art: null,
        faceDown: true,
        side: "opponent",
      };
  return {
    drawn,
    content: (
      <>
        <button
          type="button"
          className={`bf-card bf-opp-hand${shown ? ` bf-look-${drawn.look} bf-opp-hand-shown` : ""}`}
          disabled={!k.onOpponentHand}
          onClick={k.onOpponentHand}
          data-object-id={card.id}
          data-zone="opponent:hand"
          data-controller="opponent"
          data-face={shown ? "up" : "down"}
          data-seen={shown?.seen ? "true" : undefined}
          {...seenClear(!!shown?.seen, k.drawnH, "bottom-left")}
          data-zoomed={slid ? "true" : undefined}
          onPointerEnter={shown ? show : undefined}
          onPointerLeave={shown ? hide : undefined}
          onFocus={shown ? show : undefined}
          onBlur={shown ? hide : undefined}
        >
          {shown ? (
            <CardFace {...drawn} />
          ) : (
            // The Proxic card back (docs/assets/brand).
            <img className="bf-opp-back" src={cardBack} alt="" draggable={false} />
          )}
        </button>
        {/* Revealed to you -- it stays shown, with the eye,
          until it leaves their hand. */}
        {shown?.seen && <SeenMark h={sigilH(k.drawnH)} corner="bottom-left" />}
      </>
    ),
  };
}
