// The cards usable from a pile, fanned beside it.

import type { FanCard } from "./pileFan";
import type { Box } from "./layoutTypes";
import type { PayMark } from "../casting/payPicks";
import { FanCardView } from "./FanCards";
import { CardFace, figure, lookOf, shortType } from "../card/CardFace";

/** Each card of the fans. */
export function fanViews({
  fans,
  fanBoxesNow,
  act,
  artUrl,
}: {
  fans: readonly FanCard[];
  fanBoxesNow: Map<string, Box>;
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
  artUrl: (art: string) => string;
}) {
  return fans.map((card) => {
    const box = fanBoxesNow.get(card.id);
    if (!box) return null;
    const a = act([card.id], true);
    return (
      <FanCardView
        key={`fan:${card.id}`}
        card={card}
        box={box}
        className={a.className}
        covered={[...fanBoxesNow.values()].some(
          (b) => b.y === box.y && b.x > box.x && b.x < box.x + box.w,
        )}
        breathes={a.breathing && !a.pay && !a.still}
        sight={a.targeted ? (a.theirs ? "theirs" : "mine") : null}
        gem={a.gem}
        data={a.data}
        handlers={a.handlers}
        face={
          <CardFace
            name={card.name}
            look={lookOf(card.kind, card.types)}
            type={shortType(card.types)}
            pt={card.known ? figure(card) : ""}
            covered
            art={card.art ? artUrl(card.art) : null}
            crop={card.crop ? artUrl(card.crop) : null}
            faceDown={card.faceDown}
            known={card.known}
            // ("drop the cost") the whole name, no mana cost (the close-up and the cast
            // show it); smaller until it fits, as a stack card's.
            fit
          />
        }
      />
    );
  });
}
